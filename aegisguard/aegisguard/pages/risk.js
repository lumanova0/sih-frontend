(function () {
  "use strict";
  const root = AegisUI.renderShell("Risk Analysis");

  root.innerHTML = `
    <div class="grid risk-layout">
      <div class="card">
        <div class="card__head"><div class="card__title">Signal Inputs</div><div class="eyebrow">feeds calculateRisk() live</div></div>

        <div class="field">
          <label>Form fill time (ms) — lower = more suspicious</label>
          <div class="range-row"><input type="range" id="in-formFillMs" min="0" max="6000" value="3000" step="50"><span class="rv" id="v-formFillMs">3000</span></div>
        </div>
        <div class="field">
          <label>Request velocity (req/sec)</label>
          <div class="range-row"><input type="range" id="in-requestVelocity" min="0" max="40" value="2" step="1"><span class="rv" id="v-requestVelocity">2</span></div>
        </div>

        <div class="switch"><div><div class="switch__label">Headless browser signature</div><div class="switch__desc">navigator.webdriver / missing plugins</div></div><div class="switch__toggle" id="in-headless"></div></div>
        <div class="switch"><div><div class="switch__label">Automation framework detected</div><div class="switch__desc">Selenium / Puppeteer fingerprint</div></div><div class="switch__toggle" id="in-automationFlag"></div></div>
        <div class="switch"><div><div class="switch__label">Known malicious user-agent</div></div><div class="switch__toggle" id="in-knownBadUA"></div></div>
        <div class="switch"><div><div class="switch__label">Pointer movement recorded</div><div class="switch__desc">off = no mouse/touch activity seen</div></div><div class="switch__toggle" id="in-mouseMovement"></div></div>
        <div class="switch"><div><div class="switch__label">Required fields left empty</div></div><div class="switch__toggle" id="in-emptyRequiredFields"></div></div>
        <div class="switch"><div><div class="switch__label">Identity reused across sessions</div></div><div class="switch__toggle" id="in-repeatIdentity"></div></div>
        <div class="switch"><div><div class="switch__label">Geo / IP mismatch</div><div class="switch__desc">ignored unless Geo-Fencing is on in Settings</div></div><div class="switch__toggle" id="in-geoMismatch"></div></div>

        <div style="margin-top:16px;">
          <button class="btn btn--primary btn--block" id="btn-commit">Analyze &amp; Log Event</button>
        </div>
      </div>

      <div class="card">
        <div class="card__head"><div class="card__title">Live Score</div><div class="eyebrow" id="engine-state">engine: active</div></div>
        <div class="gauge-wrap">
          <div class="eyebrow">RISK SCORE</div>
          <div class="gauge-score" id="gauge-score">0</div>
          <div class="gauge-decision" id="gauge-decision"></div>
        </div>
        <div class="factor-list" id="factor-list" style="margin-top:18px;"></div>
      </div>
    </div>
  `;

  const TOGGLE_KEYS = ["headless", "automationFlag", "knownBadUA", "emptyRequiredFields", "repeatIdentity", "geoMismatch"];
  const toggleState = { mouseMovement: true }; // default: movement present (benign)
  TOGGLE_KEYS.forEach((k) => (toggleState[k] = false));

  function wireToggle(key) {
    const el = document.getElementById("in-" + key);
    const isOn = key === "mouseMovement" ? toggleState.mouseMovement : toggleState[key];
    el.classList.toggle("is-on", isOn);
    el.addEventListener("click", () => {
      toggleState[key] = !toggleState[key];
      el.classList.toggle("is-on", toggleState[key]);
      recompute();
    });
  }
  ["headless", "automationFlag", "knownBadUA", "mouseMovement", "emptyRequiredFields", "repeatIdentity", "geoMismatch"].forEach(wireToggle);

  const formFillEl = document.getElementById("in-formFillMs");
  const velocityEl = document.getElementById("in-requestVelocity");
  formFillEl.addEventListener("input", () => { document.getElementById("v-formFillMs").textContent = formFillEl.value; recompute(); });
  velocityEl.addEventListener("input", () => { document.getElementById("v-requestVelocity").textContent = velocityEl.value; recompute(); });

  function currentSignals() {
    return {
      formFillMs: Number(formFillEl.value),
      requestVelocity: Number(velocityEl.value),
      headless: toggleState.headless,
      automationFlag: toggleState.automationFlag,
      knownBadUA: toggleState.knownBadUA,
      mouseMovement: toggleState.mouseMovement,
      emptyRequiredFields: toggleState.emptyRequiredFields,
      repeatIdentity: toggleState.repeatIdentity,
      geoMismatch: toggleState.geoMismatch,
    };
  }

  function recompute() {
    const result = Aegis.calculateRisk(currentSignals());
    document.getElementById("gauge-score").textContent = result.score;
    document.getElementById("gauge-score").style.color =
      result.decision === "block" ? "var(--red)" : result.decision === "watch" ? "var(--amber)" : "var(--green)";
    document.getElementById("gauge-decision").innerHTML = AegisUI.decisionTag(result.decision);
    document.getElementById("factor-list").innerHTML = result.factors.length
      ? result.factors.map((f) => `<div class="factor-row"><span>${f.label}</span><span>+${f.pts}</span></div>`).join("")
      : `<div class="factor-row"><span>No risk factors triggered</span><span>+0</span></div>`;
    document.getElementById("engine-state").textContent = Aegis.state.settings.protectionMode ? "engine: active" : "engine: disabled";
  }

  document.getElementById("btn-commit").addEventListener("click", () => {
    const event = Aegis.processSecurityEvent({ source: "risk-analysis", path: "/manual/analysis", type: "manual-analysis", signals: currentSignals() });
    AegisUI.toast(`Logged as ${event.decision.toUpperCase()} (score ${event.score})`, event.decision === "block" ? "red" : event.decision === "allow" ? "green" : undefined);
  });

  recompute();
  AegisUI.updateChrome();
  Aegis.subscribe(() => { AegisUI.updateChrome(); recompute(); });
  AegisUI.startBackgroundTraffic();
})();
