(function () {
  "use strict";
  const root = AegisUI.renderShell("Attack Simulator");

  const STAGES = ["Request", "Environment", "Behavior", "Context", "Risk Engine", "Decision"];

  const SCENARIOS = [
    {
      id: "scalper-bot",
      title: "Scalper / Slot-Hoarding Bot",
      severity: "HIGH SEVERITY",
      desc: "Automated script rapidly reserves appointment slots faster than any human could click.",
      path: "/api/appointments",
      signals: { requestVelocity: 22, headless: true, automationFlag: true, mouseMovement: false, repeatIdentity: true },
    },
    {
      id: "form-spam",
      title: "Instant Form Submission",
      severity: "MEDIUM SEVERITY",
      desc: "A citizen portal form is submitted 200ms after page load — no time to have read it.",
      path: "/forms/submit",
      signals: { formFillMs: 180, mouseMovement: false, emptyRequiredFields: true },
    },
    {
      id: "credential-stuffing",
      title: "Credential Stuffing",
      severity: "HIGH SEVERITY",
      desc: "Thousands of login attempts against /auth/login using a known-bad user agent list.",
      path: "/auth/login",
      signals: { requestVelocity: 30, knownBadUA: true, automationFlag: true, repeatIdentity: true },
    },
    {
      id: "headless-scrape",
      title: "Headless Document Scraper",
      severity: "MEDIUM SEVERITY",
      desc: "A headless Chrome instance walks every /api/documents endpoint sequentially.",
      path: "/api/documents",
      signals: { headless: true, requestVelocity: 11, mouseMovement: false },
    },
    {
      id: "geo-spoof",
      title: "Geo-Spoofed Payment Fraud",
      severity: "HIGH SEVERITY",
      desc: "A payment request claims a local IP but geolocation and billing region don't match.",
      path: "/api/payments",
      signals: { geoMismatch: true, repeatIdentity: true, requestVelocity: 5 },
    },
    {
      id: "genuine-citizen",
      title: "Genuine Citizen Visit (control)",
      severity: "BASELINE — SHOULD PASS",
      desc: "A normal person browsing and filling a form at a believable pace, for contrast.",
      path: "/api/search",
      signals: { requestVelocity: 1, mouseMovement: true, formFillMs: 4200 },
    },
  ];

  root.innerHTML = `
    <div class="grid grid-3" id="scenario-grid" style="margin-bottom:20px;"></div>
    <div class="card">
      <div class="card__head"><div class="card__title">Detection Pipeline</div><div class="eyebrow" id="pipeline-status">idle</div></div>
      <div class="pipeline" id="pipeline"></div>
      <div id="result-area"></div>
    </div>
  `;

  document.getElementById("scenario-grid").innerHTML = SCENARIOS.map((s) => `
    <div class="scenario-card">
      <div>
        <div class="eyebrow">${s.severity}</div>
        <div class="scenario-card__title">${s.title}</div>
      </div>
      <div class="scenario-card__desc">${s.desc}</div>
      <button class="btn btn--block" data-run="${s.id}">Run Scenario</button>
    </div>
  `).join("");

  document.getElementById("pipeline").innerHTML = STAGES.map((s, i) =>
    `<div class="pstage" id="stage-${i}">${s}</div>`
  ).join("");

  let running = false;

  function setStage(i, cls) {
    const el = document.getElementById(`stage-${i}`);
    if (el) el.classList.add(cls);
  }
  function resetStages() {
    STAGES.forEach((_, i) => {
      const el = document.getElementById(`stage-${i}`);
      el.classList.remove("is-active", "is-done");
    });
  }

  function runScenario(scenario) {
    if (running) return;
    running = true;
    resetStages();
    document.querySelectorAll("[data-run]").forEach((b) => (b.disabled = true));
    document.getElementById("pipeline-status").textContent = "running…";
    document.getElementById("result-area").innerHTML = "";

    let i = 0;
    const stepDelay = 380;
    const timer = setInterval(() => {
      if (i > 0) setStage(i - 1, "is-done");
      if (i < STAGES.length) {
        setStage(i, "is-active");
        i++;
      } else {
        clearInterval(timer);
        finish(scenario);
      }
    }, stepDelay);
  }

  function finish(scenario) {
    const event = Aegis.processSecurityEvent({
      source: "simulator",
      path: scenario.path,
      type: "attack-simulation",
      signals: scenario.signals,
    });

    document.getElementById("pipeline-status").textContent = "complete";
    document.querySelectorAll("[data-run]").forEach((b) => (b.disabled = false));
    running = false;

    document.getElementById("result-area").innerHTML = `
      <div class="result-banner result-banner--${event.decision}">
        <div><strong>${scenario.title}</strong> → risk score <strong>${event.score}</strong> / 100</div>
        <div>${AegisUI.decisionTag(event.decision)}</div>
      </div>
      <div class="factor-list">
        ${event.factors.length
          ? event.factors.map((f) => `<div class="factor-row"><span>${f.label}</span><span>+${f.pts}</span></div>`).join("")
          : `<div class="factor-row"><span>No risk factors triggered</span><span>+0</span></div>`}
      </div>
    `;
    AegisUI.toast(`${scenario.title}: ${event.decision.toUpperCase()} (score ${event.score})`, event.decision === "block" ? "red" : event.decision === "allow" ? "green" : undefined);
  }

  root.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-run]");
    if (!btn) return;
    const scenario = SCENARIOS.find((s) => s.id === btn.dataset.run);
    if (scenario) runScenario(scenario);
  });

  AegisUI.updateChrome();
  Aegis.subscribe(() => AegisUI.updateChrome());
  AegisUI.startBackgroundTraffic();
})();
