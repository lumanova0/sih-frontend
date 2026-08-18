/**
 * =========================================================
 * AEGISGUARD — SHARED UI
 * Depends on core/middleware.js being loaded first (uses window.Aegis).
 * Injects the sidebar + topbar shell every page shares, runs the
 * background traffic tick, and exposes small render/format helpers
 * pages reuse instead of re-writing markup each time.
 * =========================================================
 */
(function (global) {
  "use strict";

  const NAV = [
    { href: "dashboard.html",  icon: "◈", label: "Dashboard" },
    { href: "traffic.html",    icon: "≋", label: "Live Traffic" },
    { href: "simulator.html",  icon: "▶", label: "Attack Simulator" },
    { href: "risk.html",       icon: "◇", label: "Risk Analysis" },
    { href: "portal.html",     icon: "▣", label: "Citizen Portal" },
    { href: "blocked.html",    icon: "⛔", label: "Blocked Requests" },
    { href: "audit.html",      icon: "☰", label: "Audit Logs" },
    { href: "settings.html",   icon: "⚙", label: "Settings" },
  ];

  function currentPage() {
    return location.pathname.split("/").pop() || "dashboard.html";
  }

  function renderShell(pageTitle) {
    const active = currentPage();
    const navHtml = NAV.map(
      (n) => `<a class="navlink ${n.href === active ? "is-active" : ""}" href="${n.href}">
                <span class="navlink__icon">${n.icon}</span>${n.label}
              </a>`
    ).join("");

    const shell = document.createElement("div");
    shell.className = "shell";
    shell.innerHTML = `
      <aside class="sidebar">
        <div class="sidebar__brand">
          <div class="sidebar__brand-mark"></div>
          <div class="sidebar__brand-text">AEGIS<span>GUARD</span></div>
        </div>
        <div class="sidebar__section-label">Console</div>
        <nav class="sidebar__nav">${navHtml}</nav>
        <div class="sidebar__status" id="aegis-protection-status">
          <span class="dot"></span>PROTECTION: <span id="aegis-protection-text">ACTIVE</span>
        </div>
      </aside>
      <div class="main">
        <div class="topbar">
          <div class="topbar__title">${pageTitle}</div>
          <div class="topbar__meta">
            <div class="pill pill--live"><span class="dot"></span>LIVE</div>
            <div class="pill" id="aegis-inspected-pill">0 inspected</div>
          </div>
        </div>
        <div class="page" id="aegis-page-root"></div>
      </div>
      <div class="toast-stack" id="aegis-toast-stack"></div>
    `;
    document.body.innerHTML = "";
    document.body.appendChild(shell);
    return document.getElementById("aegis-page-root");
  }

  function updateChrome() {
    const st = global.Aegis.state;
    const statusEl = document.getElementById("aegis-protection-status");
    const textEl = document.getElementById("aegis-protection-text");
    const pillEl = document.getElementById("aegis-inspected-pill");
    if (statusEl && textEl) {
      statusEl.classList.toggle("is-off", !st.settings.protectionMode);
      textEl.textContent = st.settings.protectionMode ? "ACTIVE" : "DISABLED";
    }
    if (pillEl) pillEl.textContent = `${st.stats.inspected.toLocaleString()} inspected`;
  }

  /* ---------------- Toasts ---------------- */
  function toast(message, kind) {
    const stack = document.getElementById("aegis-toast-stack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = `toast ${kind ? "toast--" + kind : ""}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.transition = "opacity .3s";
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 300);
    }, 3200);
  }

  /* ---------------- Format helpers ---------------- */
  function timeAgo(ts) {
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return s + "s ago";
    const m = Math.round(s / 60);
    if (m < 60) return m + "m ago";
    return Math.round(m / 60) + "h ago";
  }
  function hhmmss(ts) {
    return new Date(ts).toLocaleTimeString("en-GB");
  }
  function decisionTag(decision) {
    const map = { allow: ["ALLOW", "allow"], block: ["BLOCK", "block"], watch: ["WATCH", "watch"] };
    const [label, cls] = map[decision] || ["—", "info"];
    return `<span class="tag tag--${cls}">${label}</span>`;
  }

  /* ---------------- Background synthetic traffic ----------------
   * Gives the dashboard / traffic chart something to react to even
   * when nobody is clicking the simulator. Runs on whichever page
   * is open; every tick is a real Aegis.processSecurityEvent call,
   * not a fake animation, so it also updates counters + feed + log.
   * ---------------------------------------------------------- */
  const SAMPLE_PATHS = ["/api/appointments", "/api/documents", "/auth/login", "/api/payments", "/api/search", "/forms/submit"];
  function backgroundTick() {
    const benign = Math.random() > 0.22;
    const signals = benign
      ? { requestVelocity: Math.random() * 4, mouseMovement: true }
      : {
          requestVelocity: 8 + Math.random() * 14,
          headless: Math.random() > 0.5,
          automationFlag: Math.random() > 0.6,
          mouseMovement: false,
          formFillMs: Math.random() > 0.5 ? Math.round(Math.random() * 400) : undefined,
        };
    global.Aegis.processSecurityEvent({
      source: "synthetic",
      path: SAMPLE_PATHS[Math.floor(Math.random() * SAMPLE_PATHS.length)],
      type: "background-traffic",
      signals,
    });
  }
  let tickHandle = null;
  function startBackgroundTraffic() {
    if (tickHandle) return;
    tickHandle = setInterval(backgroundTick, 3800);
  }

  global.AegisUI = {
    renderShell,
    updateChrome,
    toast,
    timeAgo,
    hhmmss,
    decisionTag,
    startBackgroundTraffic,
  };
})(window);
