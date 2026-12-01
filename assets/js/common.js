// Shared by every page: theme toggle, footer year, offline support (service worker).
const THEME_KEY = "keyforge:theme";
const $ = (id) => document.getElementById(id);

const btn = $("themeToggle");
if (btn) {
  const effective = () => document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  btn.addEventListener("click", () => {
    const next = effective() === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem(THEME_KEY, next); } catch { /* storage unavailable */ }
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.content = next === "dark" ? "#0a0f1e" : "#f5f6fb";
  });
}

const year = $("year");
if (year) year.textContent = String(new Date().getFullYear());

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").then(() => {
      const o = $("offline");
      if (o) o.textContent = "Works offline after your first visit";
    }).catch(() => { /* offline support is optional */ });
  });
}
