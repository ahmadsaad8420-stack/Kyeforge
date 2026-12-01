/* Runs in <head> before first paint: applies a saved theme (no flash) and refuses to render inside a frame
   (best-effort clickjacking defence — real header-based protection needs a host that can set headers; see _headers). */
(function () {
  try { if (window.top !== window.self) document.documentElement.style.display = "none"; }
  catch (e) { document.documentElement.style.display = "none"; }
  try {
    var t = localStorage.getItem("keyforge:theme");
    if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t);
  } catch (e) { /* storage unavailable: fall back to the system theme */ }
})();
