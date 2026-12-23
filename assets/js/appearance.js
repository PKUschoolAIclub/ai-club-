// 在加载样式前确定主题与封面，避免暗色模式或直达详情时闪屏。
(function () {
  "use strict";
  const root = document.documentElement;
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  const key = "pkus-theme";
  let preference;
  function apply() {
    const dark = preference ? preference === "dark" : scheme.matches;
    root.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#0b1120" : "#f8faff";
    const button = document.querySelector(".theme-toggle");
    if (button) {
      const label = dark ? "切换到亮色模式" : "切换到暗色模式";
      button.title = label;
      button.setAttribute("aria-label", label);
    }
  }
  function restore() {
    try { preference = localStorage.getItem(key); } catch (_) { /* 本次访问仍可切换 */ }
    apply();
  }
  function setView() {
    root.dataset.view = location.hash && location.hash !== "#main" ? "details" : "cover";
  }
  restore();
  setView();
  window.addEventListener("hashchange", setView);
  window.addEventListener("pageshow", () => { restore(); setView(); });
  window.addEventListener("storage", event => {
    if (!event.key || event.key === key) restore();
  });
  scheme.addEventListener("change", apply);
  document.addEventListener("DOMContentLoaded", () => {
    apply();
    const cover = document.querySelector(".cover");
    if (!cover) return;
    const control = document.createElement("button");
    control.className = "motion-toggle";
    control.type = "button";
    control.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true">' +
      '<path class="pause" d="M5 4h3v12H5zM12 4h3v12h-3z"/>' +
      '<path class="play" d="M5 3l12 7-12 7z"/></svg>';
    function label() {
      control.title = cover.classList.contains("paused") ? "播放封面动画" : "暂停封面动画";
      control.setAttribute("aria-label", control.title);
    }
    control.addEventListener("click", () => {
      cover.classList.toggle("paused");
      label();
    });
    label();
    cover.querySelector(".cover-foot nav").after(control);
  });
  document.addEventListener("click", event => {
    if (!event.target.closest(".theme-toggle")) return;
    preference = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem(key, preference); } catch (_) {}
    apply();
  });
})();
