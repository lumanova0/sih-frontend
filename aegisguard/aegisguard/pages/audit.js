(function () {
  "use strict";
  const root = AegisUI.renderShell("Audit Logs");

  root.innerHTML = `
    <div class="card">
      <div class="card__head"><div class="card__title">System Audit Trail</div><div class="eyebrow" id="log-count"></div></div>
      <table>
        <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Detail</th></tr></thead>
        <tbody id="audit-rows"></tbody>
      </table>
    </div>
  `;

  function render(st) {
    document.getElementById("log-count").textContent = `${st.auditLog.length} entries`;
    const tbody = document.getElementById("audit-rows");
    tbody.innerHTML = st.auditLog.length
      ? st.auditLog.slice(0, 80).map((l) => `
          <tr class="log-row">
            <td>${AegisUI.hhmmss(l.ts)}</td>
            <td class="log-actor">${l.actor}</td>
            <td>${l.action}</td>
            <td>${l.detail}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="4" class="empty">No audit entries yet.</td></tr>`;
  }

  render(Aegis.state);
  AegisUI.updateChrome();
  Aegis.subscribe((st) => { AegisUI.updateChrome(); render(st); });
  AegisUI.startBackgroundTraffic();
})();
