(function () {
  "use strict";
  const root = AegisUI.renderShell("Settings");

  root.innerHTML = `
    <div class="grid settings-layout">
      <div class="card">
        <div class="card__head"><div class="card__title">Protection Controls</div><div class="eyebrow">these gate the real risk engine</div></div>

        <div class="switch">
          <div><div class="switch__label">Protection Mode</div><div class="switch__desc">Master switch — off makes every request score 0</div></div>
          <div class="switch__toggle" id="s-protectionMode"></div>
        </div>
        <div class="switch">
          <div><div class="switch__label">Bot Detection</div><div class="switch__desc">Headless / automation / bad-UA factors</div></div>
          <div class="switch__toggle" id="s-botDetection"></div>
        </div>
        <div class="switch">
          <div><div class="switch__label">Behavior Analysis</div><div class="switch__desc">Form timing, velocity, pointer-movement factors</div></div>
          <div class="switch__toggle" id="s-behaviorAnalysis"></div>
        </div>
        <div class="switch">
          <div><div class="switch__label">Geo-Fencing</div><div class="switch__desc">Score geo/IP mismatch signals</div></div>
          <div class="switch__toggle" id="s-geoFencing"></div>
        </div>
        <div class="switch">
          <div><div class="switch__label">Strict Mode</div><div class="switch__desc">Lower the auto-block threshold by 20 points</div></div>
          <div class="switch__toggle" id="s-strictMode"></div>
        </div>

        <div class="field" style="margin-top:16px;">
          <label>Auto-block threshold — <span id="v-threshold">75</span></label>
          <input type="range" id="s-threshold" min="30" max="95" step="5" value="75" />
        </div>

        <div class="danger-zone">
          <button class="btn btn--danger btn--block" id="btn-reset">Reset All Data</button>
        </div>
      </div>

      <div class="card">
        <div class="card__head"><div class="card__title">System Health</div><div class="eyebrow">component uptime score</div></div>
        <div id="health-bars"></div>
      </div>
    </div>
  `;

  function wireSwitch(key) {
    const el = document.getElementById("s-" + key);
    function paint() { el.classList.toggle("is-on", !!Aegis.state.settings[key]); }
    paint();
    el.addEventListener("click", () => {
      Aegis.updateSetting(key, !Aegis.state.settings[key]);
      AegisUI.toast(`${key} ${Aegis.state.settings[key] ? "enabled" : "disabled"}`);
    });
    return paint;
  }
  const paints = ["protectionMode", "botDetection", "behaviorAnalysis", "geoFencing", "strictMode"].map(wireSwitch);

  const thresholdEl = document.getElementById("s-threshold");
  thresholdEl.value = Aegis.state.settings.autoBlockThreshold;
  document.getElementById("v-threshold").textContent = thresholdEl.value;
  thresholdEl.addEventListener("input", () => {
    document.getElementById("v-threshold").textContent = thresholdEl.value;
  });
  thresholdEl.addEventListener("change", () => {
    Aegis.updateSetting("autoBlockThreshold", Number(thresholdEl.value));
  });

  function renderHealth(st) {
    const h = st.health;
    const labels = { riskEngine: "Risk Engine", botDetector: "Bot Detector", rateLimiter: "Rate Limiter", geoService: "Geo Service" };
    document.getElementById("health-bars").innerHTML = Object.keys(h).map((k) => `
      <div class="healthbar-wrap">
        <div class="healthbar-label"><span>${labels[k] || k}</span><span>${h[k]}%</span></div>
        <div class="healthbar-track"><div class="healthbar-fill" style="width:${h[k]}%"></div></div>
      </div>
    `).join("");
  }

  document.getElementById("btn-reset").addEventListener("click", () => {
    if (!confirm("Reset all AegisGuard data? This clears stats, events, and logs.")) return;
    Aegis.resetAll();
    AegisUI.toast("All data reset", "red");
  });

  function renderAll(st) {
    paints.forEach((p) => p());
    renderHealth(st);
    AegisUI.updateChrome();
  }

  renderAll(Aegis.state);
  Aegis.subscribe(renderAll);
  AegisUI.startBackgroundTraffic();

  // gentle health jitter so the bars feel alive
  setInterval(() => {
    const h = Aegis.state.health;
    Object.keys(h).forEach((k) => {
      h[k] = Math.max(85, Math.min(100, h[k] + (Math.random() * 2 - 1)));
      h[k] = Math.round(h[k] * 10) / 10;
    });
    localStorage.setItem(Aegis.STORAGE_KEY, JSON.stringify(Aegis.state));
    renderHealth(Aegis.state);
  }, 5000);
})();
