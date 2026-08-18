(function () {
  "use strict";
  const root = AegisUI.renderShell("Dashboard");

  root.innerHTML = `
    <div class="grid grid-4 dash-top" id="stat-cards"></div>
    <div class="grid dash-mid">
      <div class="card">
        <div class="card__head"><div class="card__title">Live Traffic</div><div class="eyebrow" id="chart-window">last 60 ticks</div></div>
        <div class="chart-wrap"><canvas id="dash-chart"></canvas></div>
      </div>
      <div class="card">
        <div class="card__head"><div class="card__title">Threat Feed</div><div class="eyebrow">newest first</div></div>
        <div class="feed" id="threat-feed"></div>
      </div>
    </div>
  `;

  function renderStats(st) {
    const s = st.stats;
    document.getElementById("stat-cards").innerHTML = `
      <div class="stat"><div class="stat__label">Inspected</div><div class="stat__value" id="v-inspected">${s.inspected.toLocaleString()}</div><div class="stat__delta">requests analyzed</div></div>
      <div class="stat stat--amber"><div class="stat__label">Threats Caught</div><div class="stat__value" id="v-threats">${s.threatsCaught.toLocaleString()}</div><div class="stat__delta">flagged by risk engine</div></div>
      <div class="stat stat--red"><div class="stat__label">Blocked</div><div class="stat__value" id="v-blocked">${s.blocked.toLocaleString()}</div><div class="stat__delta">auto-blocked</div></div>
      <div class="stat stat--green"><div class="stat__label">Avg Latency</div><div class="stat__value" id="v-latency">${s.avgLatencyMs}ms</div><div class="stat__delta">per inspection</div></div>
    `;
  }

  function renderFeed(st) {
    const list = st.events.slice(0, 14);
    const feed = document.getElementById("threat-feed");
    if (!list.length) { feed.innerHTML = `<div class="empty">No events yet — traffic will appear within seconds.</div>`; return; }
    feed.innerHTML = list.map((e) => `
      <div class="feed__row feed__row--${e.decision}">
        <div class="feed__time">${AegisUI.hhmmss(e.ts)}</div>
        <div>${AegisUI.decisionTag(e.decision)}</div>
        <div class="feed__path">${e.path}</div>
        <div class="feed__score">${e.score}</div>
      </div>
    `).join("");
  }

  function drawChart(st) {
    const canvas = document.getElementById("dash-chart");
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const w = rect.width, h = rect.height;
    ctx.clearRect(0, 0, w, h);

    const series = st.traffic.series.slice(-40);
    if (series.length < 2) return;

    // bucket into 24 columns
    const buckets = 24;
    const bucketed = [];
    const chunk = Math.max(1, Math.ceil(series.length / buckets));
    for (let i = 0; i < series.length; i += chunk) {
      const slice = series.slice(i, i + chunk);
      bucketed.push({
        requests: slice.reduce((a, b) => a + b.requests, 0),
        threats: slice.reduce((a, b) => a + b.threats, 0),
      });
    }
    const maxV = Math.max(1, ...bucketed.map((b) => b.requests));
    const barW = w / bucketed.length;

    bucketed.forEach((b, i) => {
      const x = i * barW;
      const rH = (b.requests / maxV) * (h - 20);
      const tH = (b.threats / maxV) * (h - 20);
      ctx.fillStyle = "rgba(76,125,255,0.35)";
      ctx.fillRect(x + barW * 0.2, h - rH, barW * 0.6, rH);
      if (tH > 0) {
        ctx.fillStyle = "#ff4c6a";
        ctx.fillRect(x + barW * 0.2, h - tH, barW * 0.6, Math.max(2, tH));
      }
    });

    // baseline
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.beginPath(); ctx.moveTo(0, h - 0.5); ctx.lineTo(w, h - 0.5); ctx.stroke();
  }

  function flash(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick");
  }

  function renderAll(st, reason) {
    renderStats(st);
    renderFeed(st);
    drawChart(st);
    AegisUI.updateChrome();
    if (reason === "security-event") { flash("v-inspected"); flash("v-threats"); flash("v-blocked"); }
  }

  renderAll(Aegis.state);
  Aegis.subscribe(renderAll);
  AegisUI.startBackgroundTraffic();
  window.addEventListener("resize", () => drawChart(Aegis.state));
})();
