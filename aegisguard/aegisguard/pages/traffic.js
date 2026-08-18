(function () {
  "use strict";
  const root = AegisUI.renderShell("Live Traffic");

  root.innerHTML = `
    <div class="grid grid-3" style="margin-bottom:16px;">
      <div class="stat"><div class="stat__label">Requests / tick</div><div class="stat__value" id="v-rps">0</div></div>
      <div class="stat stat--amber"><div class="stat__label">Threat Ratio</div><div class="stat__value" id="v-ratio">0%</div></div>
      <div class="stat stat--green"><div class="stat__label">Series Length</div><div class="stat__value" id="v-len">0</div></div>
    </div>
    <div class="card">
      <div class="card__head">
        <div class="card__title">Request / Threat Volume</div>
        <div class="legend">
          <span><span class="legend__swatch" style="background:#4c7dff"></span>requests</span>
          <span><span class="legend__swatch" style="background:#ff4c6a"></span>threats</span>
        </div>
      </div>
      <div class="traffic-chart-wrap"><canvas id="traffic-chart"></canvas></div>
    </div>
  `;

  function draw(st) {
    const canvas = document.getElementById("traffic-chart");
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const w = rect.width, h = rect.height, pad = 24;
    ctx.clearRect(0, 0, w, h);

    const series = st.traffic.series;
    if (series.length < 2) return;

    const maxV = Math.max(2, ...series.map((p) => p.requests));
    const stepX = (w - pad * 2) / Math.max(1, series.length - 1);

    function pathFor(key, color, fillAlpha) {
      ctx.beginPath();
      series.forEach((p, i) => {
        const x = pad + i * stepX;
        const y = h - pad - (p[key] / maxV) * (h - pad * 2);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      if (fillAlpha) {
        ctx.lineTo(pad + (series.length - 1) * stepX, h - pad);
        ctx.lineTo(pad, h - pad);
        ctx.closePath();
        ctx.fillStyle = color.replace("1)", fillAlpha + ")");
        ctx.fill();
      }
    }

    // gridlines
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    for (let i = 0; i <= 4; i++) {
      const y = pad + ((h - pad * 2) / 4) * i;
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(w - pad, y); ctx.stroke();
    }

    pathFor("requests", "rgba(76,125,255,1)", "0.12");
    pathFor("threats", "rgba(255,76,106,1)", "0.15");
  }

  function renderStats(st) {
    const series = st.traffic.series;
    const last = series[series.length - 1];
    const totalReq = series.reduce((a, b) => a + b.requests, 0);
    const totalThreat = series.reduce((a, b) => a + b.threats, 0);
    document.getElementById("v-rps").textContent = last ? last.requests : 0;
    document.getElementById("v-ratio").textContent = totalReq ? Math.round((totalThreat / totalReq) * 100) + "%" : "0%";
    document.getElementById("v-len").textContent = series.length;
  }

  function renderAll(st) {
    renderStats(st);
    draw(st);
    AegisUI.updateChrome();
  }

  renderAll(Aegis.state);
  Aegis.subscribe(renderAll);
  AegisUI.startBackgroundTraffic();
  window.addEventListener("resize", () => draw(Aegis.state));
})();
