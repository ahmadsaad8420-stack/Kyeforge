// KeyForge UI. Generated secrets live only in JS variables; localStorage holds non-secret preferences only.
import { generate, GeneratorError, CLASSES } from "./generator.js";
import { rate, crackSeconds, formatDuration } from "./strength.js";
import "./common.js";

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = "keyforge:settings:v2";
const CLIPBOARD_CLEAR_MS = 30_000;
const HISTORY_MAX = 5;

const defaults = {
  mode: "password",
  pwLength: 20, upper: true, lower: true, digits: true, symbols: true, ambiguous: false, exclude: "",
  words: 7, separator: "-", capitalize: false, number: true,
  pinLength: 6,
  tokenFormat: "hex", tokenBytes: 32,
  clipClear: false,
};

let settings = { ...defaults };
try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
  if (saved && typeof saved === "object") {
    for (const k of Object.keys(defaults)) if (typeof saved[k] === typeof defaults[k]) settings[k] = saved[k];
  }
} catch { /* ignore corrupt or unavailable storage */ }
const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ } };

let current = "";          // the value on screen (never persisted)
let hidden = false;
let history = [];          // in-memory only, opt-in
let clipTimer = null;

/* ---------- helpers ---------- */
function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), 2600);
}
const announce = (message) => { $("status").textContent = ""; setTimeout(() => { $("status").textContent = message; }, 30); };
const clamp = (v, min, max, fallback) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; };

function renderValue() {
  const out = $("result");
  out.replaceChildren();
  out.classList.toggle("masked", hidden);
  if (hidden) { out.textContent = "•".repeat(Math.min(current.length, 40)); return; }
  const frag = document.createDocumentFragment();
  for (const ch of current) {
    if (/[0-9]/.test(ch)) { const s = document.createElement("span"); s.className = "d"; s.textContent = ch; frag.append(s); }
    else if (!/[A-Za-z]/.test(ch) && ch !== " ") { const s = document.createElement("span"); s.className = "s"; s.textContent = ch; frag.append(s); }
    else frag.append(document.createTextNode(ch));
  }
  out.append(frag);
}

function renderMeter(result) {
  const r = rate(result.bits, result.kind);
  $("meter").dataset.level = String(r.level);
  $("meterLabel").textContent = r.label;
  const detail = $("meterDetail");
  detail.replaceChildren();
  const bits = document.createElement("strong"); bits.textContent = `${Math.round(result.bits)} bits`;
  detail.append(bits, ` of entropy · estimated time to crack: `);
  const t = document.createElement("strong"); t.textContent = r.time; detail.append(t, "*");

  const tip = $("tip");
  let message = "";
  if (result.kind === "pin") message = "PINs are only safe where the device or service locks you out after a few wrong tries. Don't use one as an account password.";
  else if (result.kind === "password" && result.bits < 70) message = "For important accounts (email, banking, password manager) use at least 16 characters or a 7-word passphrase.";
  else if (result.kind === "passphrase" && result.bits < 70) message = "Add more words — 7 or more is recommended for important accounts.";
  tip.textContent = message;
  tip.hidden = !message;
}

function currentOptions() {
  switch (settings.mode) {
    case "password": return { length: settings.pwLength, upper: settings.upper, lower: settings.lower, digits: settings.digits, symbols: settings.symbols, avoidAmbiguous: settings.ambiguous, exclude: settings.exclude };
    case "passphrase": return { words: settings.words, separator: settings.separator, capitalize: settings.capitalize, number: settings.number };
    case "pin": return { length: settings.pinLength };
    default: return { format: settings.tokenFormat, bytes: settings.tokenBytes };
  }
}

function run({ record = false } = {}) {
  try {
    const result = generate(settings.mode, currentOptions());
    current = result.value;
    renderValue();
    renderMeter(result);
    $("copyLabel").textContent = "Copy";
    if (record && $("opt-history").checked) {
      history.unshift(current);
      history = history.slice(0, HISTORY_MAX);
      renderHistory();
    }
  } catch (error) {
    current = "";
    $("result").textContent = "";
    $("tip").textContent = error instanceof GeneratorError ? error.message : "Something went wrong generating a value.";
    $("tip").hidden = false;
    $("meter").dataset.level = "0";
    $("meterLabel").textContent = "—";
    $("meterDetail").textContent = "";
  }
}

async function copyText(value, button) {
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    toast(settings.clipClear ? "Copied — clipboard will be cleared in 30 s" : "Copied to clipboard");
    announce("Copied to clipboard");
    if (button) { const l = button.querySelector("[data-label]"); if (l) { const old = l.textContent; l.textContent = "Copied"; setTimeout(() => { l.textContent = old; }, 1600); } }
    clearTimeout(clipTimer);
    if (settings.clipClear) {
      clipTimer = setTimeout(() => { navigator.clipboard.writeText("").catch(() => {}); }, CLIPBOARD_CLEAR_MS);
    }
  } catch {
    toast("Couldn't access the clipboard — click the value and copy it manually");
  }
}

/* ---------- history (opt-in, in memory, masked) ---------- */
function renderHistory() {
  const box = $("history");
  box.hidden = !$("opt-history").checked || history.length === 0;
  const list = $("historyList");
  list.replaceChildren();
  history.forEach((value, i) => {
    const li = document.createElement("li");
    const code = document.createElement("code");
    let shown = false;
    const paint = () => { code.textContent = shown ? value : "•".repeat(Math.min(value.length, 24)); };
    paint();
    const reveal = document.createElement("button");
    reveal.type = "button"; reveal.className = "btn ghost"; reveal.textContent = "Show";
    reveal.setAttribute("aria-label", `Show or hide recent value ${i + 1}`);
    reveal.addEventListener("click", () => { shown = !shown; reveal.textContent = shown ? "Hide" : "Show"; paint(); });
    const copy = document.createElement("button");
    copy.type = "button"; copy.className = "btn ghost"; copy.textContent = "Copy";
    copy.setAttribute("aria-label", `Copy recent value ${i + 1}`);
    copy.addEventListener("click", () => copyText(value));
    li.append(code, reveal, copy);
    list.append(li);
  });
}

/* ---------- wiring ---------- */
function bindPair(rangeId, numId, key, min, max) {
  const range = $(rangeId), num = $(numId);
  const set = (v, regenerate = true) => {
    const n = clamp(v, min, max, settings[key]);
    settings[key] = n; range.value = String(n); num.value = String(n); saveSettings();
    if (regenerate) run();
  };
  range.min = num.min = String(min); range.max = num.max = String(max);
  range.value = num.value = String(settings[key]);
  range.addEventListener("input", () => set(range.value));
  num.addEventListener("change", () => set(num.value));
}
function bindCheck(id, key, afterChange) {
  const el = $(id);
  el.checked = Boolean(settings[key]);
  el.addEventListener("change", () => {
    settings[key] = el.checked; saveSettings();
    if (afterChange) afterChange(el);
    run();
  });
}

function setMode(mode, focus = false) {
  settings.mode = mode; saveSettings();
  for (const tab of document.querySelectorAll(".tab")) {
    const on = tab.dataset.mode === mode;
    tab.setAttribute("aria-selected", String(on));
    tab.tabIndex = on ? 0 : -1;
    $(`panel-${tab.dataset.mode}`).hidden = !on;
    if (on && focus) tab.focus();
  }
  run();
}

function init() {
  // tabs (roving tabindex, arrow-key navigation)
  const tabs = [...document.querySelectorAll(".tab")];
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode));
    tab.addEventListener("keydown", (e) => {
      const key = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (key) { e.preventDefault(); setMode(tabs[(i + key + tabs.length) % tabs.length].dataset.mode, true); }
      if (e.key === "Home") { e.preventDefault(); setMode(tabs[0].dataset.mode, true); }
      if (e.key === "End") { e.preventDefault(); setMode(tabs[tabs.length - 1].dataset.mode, true); }
    });
  });

  bindPair("pw-length", "pw-length-num", "pwLength", 8, 128);
  bindPair("pp-words", "pp-words-num", "words", 3, 12);
  bindPair("pin-length", "pin-length-num", "pinLength", 4, 12);

  // character types: at least one must stay selected
  const typeIds = { "t-upper": "upper", "t-lower": "lower", "t-digits": "digits", "t-symbols": "symbols" };
  for (const [id, key] of Object.entries(typeIds)) {
    bindCheck(id, key, (el) => {
      if (!Object.values(typeIds).some((k) => settings[k])) {
        el.checked = true; settings[typeIds[id]] = true; saveSettings();
        toast("Keep at least one character type selected");
      }
    });
  }
  bindCheck("pw-ambig", "ambiguous");
  const ex = $("pw-exclude");
  ex.value = settings.exclude;
  ex.addEventListener("input", () => { settings.exclude = ex.value.slice(0, 32); saveSettings(); run(); });

  const sep = $("pp-sep"); sep.value = settings.separator;
  sep.addEventListener("change", () => { settings.separator = sep.value; saveSettings(); run(); });
  bindCheck("pp-cap", "capitalize");
  bindCheck("pp-num", "number");
  const fmt = $("tk-format"); fmt.value = settings.tokenFormat;
  fmt.addEventListener("change", () => { settings.tokenFormat = fmt.value; saveSettings(); run(); });
  const bytes = $("tk-bytes"); bytes.value = String(settings.tokenBytes);
  bytes.addEventListener("change", () => { settings.tokenBytes = clamp(bytes.value, 8, 128, 32); saveSettings(); run(); });

  bindCheck("opt-clipclear", "clipClear");
  const hist = $("opt-history");
  hist.addEventListener("change", () => { if (!hist.checked) history = []; renderHistory(); });
  $("historyClear").addEventListener("click", () => { history = []; renderHistory(); toast("History cleared"); });

  $("generate").addEventListener("click", () => { run({ record: true }); announce("New value generated"); });
  $("regen").addEventListener("click", () => { run({ record: true }); announce("New value generated"); });
  $("copy").addEventListener("click", (e) => copyText(current, e.currentTarget));
  $("toggleVisible").addEventListener("click", (e) => {
    hidden = !hidden; renderValue();
    e.currentTarget.setAttribute("aria-pressed", String(hidden));
    e.currentTarget.setAttribute("aria-label", hidden ? "Show value" : "Hide value");
  });

  // never keep secrets around when the tab goes to the background for a while
  let hideTimer = null;
  document.addEventListener("visibilitychange", () => {
    clearTimeout(hideTimer);
    if (document.hidden) hideTimer = setTimeout(() => { if (history.length) { history = []; renderHistory(); } }, 5 * 60_000);
  });

  setMode(settings.mode);
  buildCrackTable();
}

/* ---------- educational table (computed with the same estimator the generator uses) ---------- */
function buildCrackTable() {
  const body = document.querySelector("#crackTable tbody");
  if (!body) return;
  const poolSize = Object.values(CLASSES).reduce((n, s) => n + s.length, 0);
  const rows = [
    ...[8, 10, 12, 14, 16, 20].map((n) => [`Random password, ${n} characters`, n * Math.log2(poolSize)]),
    ...[4, 5, 6, 7, 8].map((n) => [`Passphrase, ${n} words`, n * 10]),
  ];
  for (const [label, bits] of rows) {
    const r = rate(bits);
    const tr = document.createElement("tr");
    const a = document.createElement("td"); a.textContent = label;
    const b = document.createElement("td"); b.className = "num-col"; b.textContent = `${Math.round(bits)} bits`;
    const c = document.createElement("td"); c.textContent = formatDuration(crackSeconds(bits));
    const d = document.createElement("td"); const pill = document.createElement("span"); pill.className = `pill l${r.level}`; pill.textContent = r.label; d.append(pill);
    tr.append(a, b, c, d); body.append(tr);
  }
}

init();
