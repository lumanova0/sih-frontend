(function () {
  "use strict";
  const root = AegisUI.renderShell("Citizen Portal");

  root.innerHTML = `
    <div class="grid portal-layout">
      <div class="card">
        <div class="card__head"><div class="card__title">Appointment Request Form</div></div>
        <form id="portal-form" novalidate>
          <div class="field"><label>Full name</label><input type="text" id="f-name" placeholder="e.g. Priya Sharma" /></div>
          <div class="field"><label>Email</label><input type="email" id="f-email" placeholder="you@example.com" /></div>
          <div class="field">
            <label>Service</label>
            <select id="f-service">
              <option value="">Select a service…</option>
              <option>Passport renewal</option>
              <option>Driving license</option>
              <option>Property tax</option>
              <option>Birth certificate</option>
            </select>
          </div>
          <div class="field"><label>Preferred date</label><input type="text" id="f-date" placeholder="DD/MM/YYYY" /></div>
          <button class="btn btn--primary btn--block" type="submit">Submit Request</button>
        </form>
        <div class="portal-note">This form is wired to the same risk engine as the rest of AegisGuard — timing is measured from your first click/keystroke in any field to submit. Try submitting instantly vs. filling it normally.</div>
        <div id="submit-result"></div>
      </div>

      <div class="card">
        <div class="card__head"><div class="card__title">Recent Portal Submissions</div></div>
        <table>
          <thead><tr><th>Time</th><th>Service</th><th class="mono">Fill Time</th><th>Decision</th><th class="mono">Score</th></tr></thead>
          <tbody id="submission-rows"></tbody>
        </table>
      </div>
    </div>
  `;

  let firstInteraction = null;
  const form = document.getElementById("portal-form");
  form.addEventListener("focusin", () => { if (firstInteraction === null) firstInteraction = Date.now(); });

  function renderRows(st) {
    const rows = st.events.filter((e) => e.source === "citizen-portal").slice(0, 10);
    const tbody = document.getElementById("submission-rows");
    if (!rows.length) { tbody.innerHTML = `<tr><td colspan="5" class="empty">No submissions yet.</td></tr>`; return; }
    tbody.innerHTML = rows.map((e) => `
      <tr>
        <td>${AegisUI.hhmmss(e.ts)}</td>
        <td>${e.meta && e.meta.service ? e.meta.service : "—"}</td>
        <td class="mono">${e.meta && e.meta.fillMs !== undefined ? e.meta.fillMs + "ms" : "—"}</td>
        <td>${AegisUI.decisionTag(e.decision)}</td>
        <td class="mono">${e.score}</td>
      </tr>
    `).join("");
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("f-name").value.trim();
    const email = document.getElementById("f-email").value.trim();
    const service = document.getElementById("f-service").value;
    const fillMs = firstInteraction ? Date.now() - firstInteraction : 0;

    const signals = {
      formFillMs: fillMs,
      emptyRequiredFields: !name || !email || !service,
      mouseMovement: true,
      requestVelocity: 1,
    };

    const event = Aegis.processSecurityEvent({ source: "citizen-portal", path: "/forms/submit", type: "portal-submission", signals });
    event.meta = { service: service || "(none selected)", fillMs };
    // stash meta back onto the stored copy so the table can show it
    Aegis.state.events[0].meta = event.meta;

    const box = document.getElementById("submit-result");
    box.innerHTML = `
      <div class="submit-result submit-result--${event.decision}">
        ${event.decision === "allow"
          ? `Request received — score ${event.score}. A confirmation would normally be emailed.`
          : event.decision === "watch"
          ? `Request accepted but flagged for review — score ${event.score}.`
          : `Request blocked — score ${event.score}. Filled in ${fillMs}ms, which reads as automated.`}
      </div>
    `;
    AegisUI.toast(`Portal submission: ${event.decision.toUpperCase()}`, event.decision === "block" ? "red" : event.decision === "allow" ? "green" : undefined);

    form.reset();
    firstInteraction = null;
    renderRows(Aegis.state);
  });

  renderRows(Aegis.state);
  AegisUI.updateChrome();
  Aegis.subscribe((st, reason) => { AegisUI.updateChrome(); if (reason !== "portal-local") renderRows(st); });
  AegisUI.startBackgroundTraffic();
})();
