/**
 * =========================================================
 * AEGISGUARD MIDDLEWARE
 * =========================================================
 * This is the one file every page depends on. It behaves like a
 * middleware layer sitting between "pages" and "data": pages never
 * touch localStorage directly, they only call Aegis.* functions.
 *
 * Why this exists at all:
 * Each page (dashboard.html, simulator.html, ...) is a REAL, SEPARATE
 * HTML document. Opening one throws away any JS variables held by the
 * last one — that's how browsers work with no framework/bundler.
 * So state can't just live in memory. Aegis solves that by keeping
 * the single source of truth in localStorage and giving every page
 * the same read/write API, plus a same-tab pub/sub so widgets on the
 * *current* page update live without a reload.
 *
 * Load order on every page:
 *   <script src="../core/middleware.js"></script>   <-- this file, always first
 *   <script src="../core/ui-shared.js"></script>     <-- sidebar/topbar/toasts, needs Aegis
 *   <script src="./pagename.js"></script>            <-- page-specific logic, needs both
 * =========================================================
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "aegisguard.state.v1";

  /* ---------------------------------------------------------
   * 1. DEFAULT STATE
   * Shape of everything the app tracks. First page ever opened
   * seeds localStorage with this; every later page reads it back.
   * --------------------------------------------------------- */
  function defaultState() {
    return {
      meta: { bootedAt: Date.now(), tick: 0 },

      settings: {
        protectionMode: true,     // master switch — off disables all engine scoring
        botDetection: true,       // removes automation/headless factors when off
        behaviorAnalysis: true,   // removes velocity/timing factors when off
        geoFencing: false,        // adds geo-mismatch factor when on
        strictMode: false,        // lowers the block threshold when on
        autoBlockThreshold: 75,   // score >= this => auto block
      },

      stats: {
        inspected: 18420,
        threatsCaught: 342,
        blocked: 289,
        avgLatencyMs: 14,
      },

      // rolling feed of everything the engine has scored, newest first
      events: [],       // { id, ts, source, path, type, score, decision, factors }
      blockedRequests: [],  // subset of events with decision === 'block'
      auditLog: [],     // { id, ts, actor, action, detail }

      traffic: {
        // small ring buffer for the live chart: {t, requests, threats}
        series: [],
      },

      health: {
        riskEngine: 98,
        botDetector: 95,
        rateLimiter: 99,
        geoService: 91,
      },
    };
  }

  /* ---------------------------------------------------------
   * 2. LOAD / SAVE
   * --------------------------------------------------------- */
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = defaultState();
        save(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw);
      // shallow-merge so new fields added later don't break old saved state
      const fresh = defaultState();
      return {
        ...fresh,
        ...parsed,
        settings: { ...fresh.settings, ...(parsed.settings || {}) },
        stats: { ...fresh.stats, ...(parsed.stats || {}) },
        health: { ...fresh.health, ...(parsed.health || {}) },
        traffic: { ...fresh.traffic, ...(parsed.traffic || {}) },
      };
    } catch (e) {
      console.warn("[Aegis] corrupt state, resetting", e);
      const fresh = defaultState();
      save(fresh);
      return fresh;
    }
  }

  function save(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  let STATE = load();

  /* ---------------------------------------------------------
   * 3. SAME-TAB PUB/SUB
   * localStorage's own "storage" event only fires in OTHER tabs,
   * not the one that wrote it — so widgets on this page subscribe
   * here to re-render immediately after a local mutation.
   * Cross-tab sync is also wired below via the storage event.
   * --------------------------------------------------------- */
  const listeners = new Set();
  function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  function emit(reason) { listeners.forEach((fn) => { try { fn(STATE, reason); } catch (e) { console.error(e); } }); }

  global.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY) {
      STATE = load();
      emit("external-sync");
    }
  });

  function commit(mutator, reason) {
    mutator(STATE);
    save(STATE);
    emit(reason || "commit");
  }

  /* ---------------------------------------------------------
   * 4. RISK ENGINE
   * Pure-ish function: takes a signal bundle, returns a score 0-100
   * and the list of factors that contributed, gated by settings.
   * --------------------------------------------------------- */
  function calculateRisk(signals) {
    const s = STATE.settings;
    const factors = [];
    let score = 0;

    if (!s.protectionMode) {
      return { score: 0, decision: "allow", factors: [{ label: "Protection mode disabled", pts: 0 }] };
    }

    // --- Behavioral timing ---
    if (s.behaviorAnalysis) {
      if (signals.formFillMs !== undefined) {
        if (signals.formFillMs < 600) {
          factors.push({ label: "Form filled implausibly fast", pts: 28 });
          score += 28;
        } else if (signals.formFillMs < 1500) {
          factors.push({ label: "Fast form completion", pts: 12 });
          score += 12;
        }
      }
      if (signals.requestVelocity !== undefined && signals.requestVelocity > 8) {
        const pts = Math.min(30, Math.round((signals.requestVelocity - 8) * 3));
        factors.push({ label: `High request velocity (${signals.requestVelocity}/s)`, pts });
        score += pts;
      }
      if (signals.mouseMovement === false) {
        factors.push({ label: "No pointer movement recorded", pts: 14 });
        score += 14;
      }
    }

    // --- Bot / automation ---
    if (s.botDetection) {
      if (signals.headless) {
        factors.push({ label: "Headless browser signature", pts: 32 });
        score += 32;
      }
      if (signals.automationFlag) {
        factors.push({ label: "Automation framework detected", pts: 24 });
        score += 24;
      }
      if (signals.knownBadUA) {
        factors.push({ label: "Known malicious user-agent", pts: 20 });
        score += 20;
      }
    }

    // --- Contextual ---
    if (signals.emptyRequiredFields) {
      factors.push({ label: "Required fields left empty", pts: 10 });
      score += 10;
    }
    if (signals.repeatIdentity) {
      factors.push({ label: "Identity reused across sessions", pts: 15 });
      score += 15;
    }
    if (s.geoFencing && signals.geoMismatch) {
      factors.push({ label: "Geo / IP mismatch", pts: 18 });
      score += 18;
    }

    score = Math.max(0, Math.min(100, score));
    const threshold = s.strictMode ? Math.max(40, s.autoBlockThreshold - 20) : s.autoBlockThreshold;
    let decision = "allow";
    if (score >= threshold) decision = "block";
    else if (score >= threshold - 25) decision = "watch";

    return { score, decision, factors };
  }

  /* ---------------------------------------------------------
   * 5. EVENT PROCESSOR
   * The single entry point pages call when "something happened"
   * (a portal submit, a simulator scenario, synthetic background
   * traffic). It scores it, files it everywhere it needs to go,
   * and commits once.
   * --------------------------------------------------------- */
  function processSecurityEvent(input) {
    const result = calculateRisk(input.signals || {});
    const event = {
      id: "evt_" + Math.random().toString(36).slice(2, 10),
      ts: Date.now(),
      source: input.source || "unknown",
      path: input.path || "/",
      type: input.type || "request",
      score: result.score,
      decision: result.decision,
      factors: result.factors,
    };

    commit((st) => {
      st.stats.inspected += 1;
      if (event.decision === "block") {
        st.stats.blocked += 1;
        st.stats.threatsCaught += 1;
        st.blockedRequests.unshift(event);
        if (st.blockedRequests.length > 200) st.blockedRequests.length = 200;
      } else if (event.decision === "watch") {
        st.stats.threatsCaught += 1;
      }
      st.stats.avgLatencyMs = Math.max(6, Math.round((st.stats.avgLatencyMs * 0.85) + (Math.random() * 10 + 6) * 0.15));

      st.events.unshift(event);
      if (st.events.length > 300) st.events.length = 300;

      st.auditLog.unshift({
        id: "log_" + Math.random().toString(36).slice(2, 10),
        ts: event.ts,
        actor: input.source || "system",
        action: `${event.type} → ${event.decision}`,
        detail: `${event.path} scored ${event.score}`,
      });
      if (st.auditLog.length > 400) st.auditLog.length = 400;

      st.traffic.series.push({ t: event.ts, requests: 1, threats: event.decision !== "allow" ? 1 : 0 });
      if (st.traffic.series.length > 60) st.traffic.series.shift();
    }, "security-event");

    return event;
  }

  /* ---------------------------------------------------------
   * 6. SETTINGS / TOGGLES
   * --------------------------------------------------------- */
  function updateSetting(key, value) {
    commit((st) => { st.settings[key] = value; }, "settings-changed");
  }

  function resetAll() {
    STATE = defaultState();
    save(STATE);
    emit("reset");
  }

  /* ---------------------------------------------------------
   * 7. PUBLIC API
   * --------------------------------------------------------- */
  global.Aegis = {
    get state() { return STATE; },
    subscribe,
    calculateRisk,
    processSecurityEvent,
    updateSetting,
    resetAll,
    STORAGE_KEY,
  };
})(window);
