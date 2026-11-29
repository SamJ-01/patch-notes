VIEWS.securityBuilder = () => {
  main.innerHTML = '<div class="view"><a class="link-btn" href="#build">← Build</a><div class="empty">Loading Security Builder…</div></div>';
  import("./js/build/security.js").then(mod => {
    if (parseRoute().path !== "build/security-builder") return;
    mod.mount(main);
  }).catch(() => {
    if (parseRoute().path === "build/security-builder") main.innerHTML = '<div class="view"><a class="link-btn" href="#build">← Build</a><div class="empty">Security Builder could not load. Refresh the page and try again.</div></div>';
  });
};
