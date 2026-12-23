// AWDPI 工作台 / 人事工作台 / 部门入口: Chinese or English (12-22).
// The pages are written in Chinese. In English mode this script swaps every Chinese text node and the few attributes
// people read (placeholder, title, aria-label, alt) for its English from /desk/i18n-en.js, and keeps doing so as the
// pages redraw. Sentences built from a template (`共 ${n} 人`) match by pattern, and what fills them is translated too.
// Names of units and roles come from the backend (AWDPI_I18N.add). Text it does not know stays as it is.
// The choice lives in localStorage ("awdpi.lang"); ?lang=en|zh sets it.
"use strict";

(() => {
  const KEY = "awdpi.lang";
  let lang = "zh";
  try {
    const q = new URLSearchParams(location.search).get("lang");
    if (q === "en" || q === "zh") localStorage.setItem(KEY, q);
    lang = localStorage.getItem(KEY) === "en" ? "en" : "zh";
  } catch { /* storage blocked: Chinese */ }
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";

  const CJK = /[\u3000-\u303f\u3400-\u9fff\uff01-\uff5e]/; // Chinese text, punctuation included
  const HAN = /[\u3400-\u9fff]/;
  const exact = new Map();
  const cache = new Map();
  const patterns = []; // { re, parts, map }
  const I = {
    lang,
    // Saves the choice and reloads; the pages draw again in the other language.
    set(l) { try { localStorage.setItem(KEY, l === "en" ? "en" : "zh"); } catch { /* ignore */ } location.reload(); },
    add(map) {
      for (const [k, v] of Object.entries(map || {})) if (k && v && CJK.test(k)) exact.set(k.trim(), v);
      if (lang === "en") { cache.clear(); done = new WeakMap(); doneAttr = new WeakMap(); if (started) sweep(document.body); }
    },
    t: (s) => (lang === "en" ? tr(String(s ?? "")) : String(s ?? "")),
    // The switch button. onSwitch(to) may tell the backend (Microsoft account, Outline); its answer is kept for the
    // 「我的」 page, and the page reloads in the other language whatever it says.
    button(onSwitch, cls) {
      const b = document.createElement("button");
      b.type = "button"; b.className = cls || "btn small text"; b.setAttribute("translate", "no");
      b.setAttribute("lang", lang === "en" ? "zh-CN" : "en");
      b.textContent = lang === "en" ? "中文" : "English";
      b.addEventListener("click", async () => {
        const to = lang === "en" ? "zh" : "en";
        b.disabled = true; b.textContent = lang === "en" ? "切换中…" : "Switching…";
        let r = null;
        try { if (onSwitch) r = await Promise.race([onSwitch(to), new Promise((ok) => setTimeout(ok, 12000))]); } catch { r = { failed: true }; }
        try { sessionStorage.setItem("awdpi.langResult", JSON.stringify({ to, at: Date.now(), r: onSwitch ? r : null })); sessionStorage.removeItem("awdpi.names"); } catch { /* ignore */ }
        I.set(to);
      });
      return b;
    },
    lastResult() { try { const x = JSON.parse(sessionStorage.getItem("awdpi.langResult") || "null"); return x && x.to === lang && x.r && Date.now() - x.at < 3600e3 ? x : null; } catch { return null; } },
    // English names of units and roles, read once per browser session.
    async names(get) {
      if (lang !== "en") return;
      let m = null; try { m = JSON.parse(sessionStorage.getItem("awdpi.names") || "null"); } catch { /* ignore */ }
      if (!m) { m = (await get())?.names || {}; try { sessionStorage.setItem("awdpi.names", JSON.stringify(m)); } catch { /* ignore */ } }
      I.add(m);
    },
  };
  window.AWDPI_I18N = I;
  if (lang !== "en") return;

  // ------------------------------------------------------------ dictionary
  const PH = /\$\{((?:[^{}]|\{[^{}]*\})*)\}/g;
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  function load(dict) {
    for (const [zh, en] of Object.entries(dict || {})) {
      if (!en) continue;
      if (!zh.includes("${")) { exact.set(zh.trim(), en); continue; }
      // A template: its fixed text must hold some Chinese, else it would match anything.
      const fixed = zh.split(PH).filter((_, i) => i % 2 === 0);
      if (!HAN.test(fixed.join(""))) continue;
      const names = [...zh.matchAll(PH)].map((m) => m[1]);
      let src = "^"; let i = 0;
      for (const m of zh.trim().matchAll(new RegExp(PH.source, "g"))) { src += esc(zh.trim().slice(i, m.index)) + "([\\s\\S]*?)"; i = m.index + m[0].length; }
      src += esc(zh.trim().slice(i)) + "$";
      let re; try { re = new RegExp(src); } catch { continue; }
      // English text split around its placeholders; each placeholder points at the group of the same expression.
      const used = new Map();
      const parts = []; let j = 0;
      for (const m of en.matchAll(new RegExp(PH.source, "g"))) {
        parts.push(en.slice(j, m.index));
        const n = used.get(m[1]) || 0; used.set(m[1], n + 1);
        let k = -1, seen = 0; for (let x = 0; x < names.length; x++) if (names[x] === m[1] && seen++ === n) { k = x; break; }
        if (k < 0) k = names.indexOf(m[1]);
        parts.push(k);
        j = m.index + m[0].length;
      }
      parts.push(en.slice(j));
      patterns.push({ re, parts, lit: fixed.join("").replace(/\s+/g, "").length, seps: ["、", "；", "。"].filter((c) => fixed.join("").includes(c)) });
    }
    patterns.sort((a, b) => b.lit - a.lit); // the most specific pattern first
  }
  load(window.AWDPI_I18N_EN);

  // Lists and labels joined with Chinese separators.
  const SEPS = [["、", ", "], ["；", "; "], [" · ", " · "], ["，", ", "], ["：", ": "], ["／", " / "], [" / ", " / "]];
  function tr(s, depth = 0) {
    if (!s || !CJK.test(s)) return s;
    const lead = s.match(/^\s*/)[0]; const tail = s.slice(lead.length).match(/\s*$/)[0];
    const core = s.slice(lead.length, s.length - tail.length);
    if (cache.has(core)) return lead + cache.get(core) + tail;
    let out = exact.get(core);
    if (out == null) for (const p of patterns) {
      const m = p.re.exec(core); if (!m) continue;
      // A filled-in part never spans a list the template itself does not have ("已${x}" must not eat "已确认、未确认").
      if (m.slice(1).some((g) => g && /[、；。]/.test(g) && !p.seps.some((c) => g.includes(c)))) continue;
      out = p.parts.map((x) => (typeof x === "number" ? (depth < 3 ? tr(m[x + 1] ?? "", depth + 1) : m[x + 1] ?? "") : x)).join("");
      break;
    }
    if (out == null) out = brackets(core, depth);
    if (out == null && depth < 3) {
      for (const [a, b] of SEPS) {
        if (!core.includes(a)) continue;
        const bits = core.split(a);
        const tb = bits.map((x) => tr(x, depth + 1));
        if (tb.some((x, i) => x !== bits[i])) { out = tb.join(b); break; }
      }
    }
    if (out == null) out = core;
    if (cache.size > 5000) cache.clear();
    cache.set(core, out);
    return lead + out + tail;
  }
  // "名称（说明）" / "【待填】": translate the parts around full-width brackets.
  function brackets(core, depth) {
    if (depth >= 3) return null;
    const m = core.match(/^(.*?)（(.*)）(.*)$/) || null;
    if (m) {
      const whole = exact.get(`（${m[2]}）`);
      const a = tr(m[1], depth + 1), b = whole ? whole.replace(/^\(|\)$/g, "") : tr(m[2], depth + 1), c = tr(m[3], depth + 1);
      if (a !== m[1] || b !== m[2] || c !== m[3]) return `${a}${a ? " " : ""}(${b})${c ? " " + c : ""}`;
    }
    const n = core.match(/^(.*?)【(.*)】(.*)$/);
    if (n) { const a = tr(n[1], depth + 1), b = tr(n[2], depth + 1), c = tr(n[3], depth + 1); if (a !== n[1] || b !== n[2] || c !== n[3]) return `${a}[${b}]${c}`; }
    return null;
  }

  // ------------------------------------------------------------ the page
  const ATTRS = ["placeholder", "title", "aria-label", "alt", "data-label"];
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE"]);
  const skip = (n) => { for (let e = n.nodeType === 1 ? n : n.parentElement; e; e = e.parentElement) { if (SKIP.has(e.tagName) || e.isContentEditable || e.getAttribute("translate") === "no") return true; } return false; };
  let done = new WeakMap();
  function text(n) {
    const v = n.nodeValue; if (!v || done.get(n) === v || !CJK.test(v) || skip(n)) return;
    const t = tr(v); done.set(n, t); if (t !== v) n.nodeValue = t;
  }
  // What an attribute was set to is remembered, like text above: a sentence only partly known in English changes again
  // each time it is translated, and setting it calls the observer, so without this the page never gets free (12-22).
  let doneAttr = new WeakMap();
  function attrs(e) {
    for (const a of ATTRS) {
      const v = e.getAttribute(a); if (!v || !CJK.test(v)) continue;
      const had = doneAttr.get(e) || {}; if (had[a] === v) continue;
      const t = tr(v); had[a] = t; doneAttr.set(e, had); if (t !== v) e.setAttribute(a, t);
    }
    if (e.tagName === "INPUT" && /^(button|submit|reset)$/.test(e.type) && CJK.test(e.value)) e.value = tr(e.value);
    if (e.tagName === "OPTION" && CJK.test(e.label || "") && e.label !== e.text) e.label = tr(e.label);
  }
  function sweep(root) {
    if (!root) return;
    if (root.nodeType === 3) return text(root);
    if (root.nodeType !== 1 || skip(root)) return;
    attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) text(n); else if (n.tagName === "TEXTAREA" || !SKIP.has(n.tagName)) attrs(n); }
  }
  // Writing the title calls its observer even when the text is the same, so a title with no English yet used to hang the
  // page (12-22, 发文面板): written only when it changes, and never translated twice.
  let doneTitle = "";
  function title() { const v = document.title; if (v === doneTitle || !CJK.test(v)) return; doneTitle = tr(v); if (doneTitle !== v) document.title = doneTitle; }
  let started = false;
  function start() {
    started = true;
    sweep(document.body);
    title();
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "childList") m.addedNodes.forEach(sweep);
        else if (m.type === "characterData") text(m.target);
        else if (m.type === "attributes" && m.target.nodeType === 1) attrs(m.target);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    const tt = document.querySelector("title");
    if (tt) new MutationObserver(title).observe(tt, { childList: true, characterData: true, subtree: true });
  }
  window.AWDPI_TR = tr; // for files made in the page (审批记录 as Excel)
  // Dialogs the pages open with alert/confirm/prompt.
  for (const f of ["alert", "confirm", "prompt"]) {
    const orig = window[f].bind(window);
    window[f] = (msg, def) => (f === "prompt" ? orig(tr(String(msg ?? "")), def) : orig(tr(String(msg ?? ""))));
  }
  // Dates the pages format with toLocale*("zh-CN") read as English.
  for (const [proto, names] of [[Date.prototype, ["toLocaleDateString", "toLocaleString", "toLocaleTimeString"]], [Number.prototype, ["toLocaleString"]]]) {
    for (const n of names) { const o = proto[n]; proto[n] = function (loc, opt) { return o.call(this, typeof loc === "string" && /^zh/i.test(loc) ? "en-GB" : loc, opt); }; }
  }
  const oDTF = Intl.DateTimeFormat;
  Intl.DateTimeFormat = function (loc, opt) { return new oDTF(typeof loc === "string" && /^zh/i.test(loc) ? "en-GB" : loc, opt); };
  Intl.DateTimeFormat.prototype = oDTF.prototype; Intl.DateTimeFormat.supportedLocalesOf = oDTF.supportedLocalesOf;
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
