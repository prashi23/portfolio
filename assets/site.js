// ---- Config: edit these ----------------------------------------------------
const GITHUB_USER = "prashi23"; // used to build every repo link
const LINKS = {
  linkedin: "https://www.linkedin.com/in/prashi-doval",
  email: "prashidoval23@gmail.com",    // e.g. "you@example.com"
};
// ---------------------------------------------------------------------------

(function () {
  "use strict";

  const gh = "https://github.com/" + GITHUB_USER;

  // Contact links. Empty ones are removed so the live page has no dead links.
  document.querySelectorAll("[data-link]").forEach(function (a) {
    const kind = a.dataset.link;
    let href = "";
    if (kind === "github") href = gh;
    else if (kind === "email" && LINKS.email) href = "mailto:" + LINKS.email;
    else if (LINKS[kind]) href = LINKS[kind];

    if (href) a.href = href;
    else a.closest("li").remove();
  });

  // Repo links: data-repo="name" plus an optional data-path ("#anchor" or "/blob/...").
  document.querySelectorAll("[data-repo]").forEach(function (a) {
    a.href = gh + "/" + a.dataset.repo + (a.dataset.path || "");
  });

  // Username inside example outputs.
  document.querySelectorAll("[data-gh-user]").forEach(function (el) {
    el.textContent = GITHUB_USER;
  });

  // The one motion: index rows print one at a time, like command output.
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const rows = document.querySelectorAll(".console__table tbody tr");
    rows.forEach(function (row, i) {
      row.classList.add("is-pending");
      setTimeout(function () { row.classList.remove("is-pending"); }, 250 + i * 150);
    });
  }

  // Tabs: WAI-ARIA tabs pattern with automatic activation.
  document.querySelectorAll("[data-tabs]").forEach(function (root) {
    const tabs = Array.from(root.querySelectorAll('[role="tab"]'));

    function select(tab, focus) {
      tabs.forEach(function (t) {
        const on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      });
      if (focus) tab.focus();
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { select(tab, false); });
      tab.addEventListener("keydown", function (e) {
        let next = null;
        if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
        else if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === "Home") next = tabs[0];
        else if (e.key === "End") next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          select(next, true);
        }
      });
    });
  });
})();
