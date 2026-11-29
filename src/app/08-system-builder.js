VIEWS.systemBuilder = () => {
  main.innerHTML = '<div class="view"><a class="link-btn" href="#build">← Build</a><div class="empty">Loading System Builder…</div></div>';
  import("./js/build/system.js").then(mod => {
    if (parseRoute().path !== "build/system-builder") return;
    mod.mount(main);
  }).catch(() => {
    if (parseRoute().path === "build/system-builder") main.innerHTML = '<div class="view"><a class="link-btn" href="#build">← Build</a><div class="empty">System Builder could not load. Refresh the page and try again.</div></div>';
  });
};
