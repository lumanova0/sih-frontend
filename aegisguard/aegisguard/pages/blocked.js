(function () {
  "use strict";
  const root = AegisUI.renderShell("Blocked Requests");

  root.innerHTML = `
    <div class="filter-bar">
      <input type="text" id="f-search" placeholder="Search path…" />
      <select id="f-source">
        <option value="">All sources</option>
        <option value="synthetic">Background traffic</option>
        <option value="simulator">Attack simulator</option>
        <option value="citizen-portal">Citizen portal</option>
        <option value="risk-analysis">Risk analysis</option>
      </select>
      <div class="count-pill" id="result-count"></div>
    </div>
    <div class="card">
      <table>
        <thead><tr><th>Time</th><th>Source</th><th>Path</th><th class="mono">Score</th><th>Decision</th></tr></thead>
        <tbody id="blocked-rows"></tbody>
      </table>
    </div>
  `;

  const searchEl = document.getElementById("f-search");
  const sourceEl = document.getElementById("f-source");

  function render(st) {
    const q = searchEl.value.trim().toLowerCase();
    const src = sourceEl.value;
    const rows = st.blockedRequests.filter((e) => {
      if (src && e.source !== src) return false;
      if (q && !e.path.toLowerCase().includes(q)) return false;
      return true;
    });
    document.getElementById("result-count").textContent = `${rows.length} of ${st.blockedRequests.length} blocked`;
    const tbody = document.getElementById("blocked-rows");
    tbody.innerHTML = rows.length
      ? rows.slice(0, 60).map((e) => `
          <tr>
            <td>${AegisUI.hhmmss(e.ts)} <span class="mono" style="color:var(--text-low)">· ${AegisUI.timeAgo(e.ts)}</span></td>
            <td>${e.source}</td>
            <td class="mono">${e.path}</td>
            <td class="mono">${e.score}</td>
            <td>${AegisUI.decisionTag(e.decision)}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="5" class="empty">No blocked requests match this filter.</td></tr>`;
  }

  searchEl.addEventListener("input", () => render(Aegis.state));
  sourceEl.addEventListener("change", () => render(Aegis.state));

  render(Aegis.state);
  AegisUI.updateChrome();
  Aegis.subscribe((st) => { AegisUI.updateChrome(); render(st); });
  AegisUI.startBackgroundTraffic();
})();
