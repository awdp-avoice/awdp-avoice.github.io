// 部门文件、文档与表格 (12-21): each unit with its own Team and its three places, from the HR desk's public list
// (/v1/units/links: names and links only, no sign-in). ?u=<unit id> shows one unit (the Teams tab of that unit).
// Links open outside the page: Outline and Teable are not meant to run inside Teams.
"use strict";
(() => {
  const API = document.getElementById("app").dataset.api.replace(/\/$/, "");
  const out = document.getElementById("out");
  const q = document.getElementById("q");
  const only = new URLSearchParams(location.search).get("u");
  const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v); for (const c of kids.flat()) if (c != null) n.append(c); return n; };
  const go = (label, url, why) => url
    ? el("a", { class: "btn", href: url, target: "_blank", rel: "noopener" }, label)
    : el("span", { class: "btn", "aria-disabled": "true", title: why }, label);
  // A Teams notice opens the app with ?sub=…: d.<document>, c.<unit's collection> or h (several units). The address is put
  // together here, so nothing but docs.awdpi.org can ever be opened. Teams leaves the placeholder as it is otherwise.
  const DOCS = "https://docs.awdpi.org";
  const m = /^([dc])\.([\w.%-]{1,200})$/.exec(new URLSearchParams(location.search).get("sub") || ""); const home = new URLSearchParams(location.search).get("sub") === "h";
  if (m || home) {
    const [label, url] = home ? ["看最近更新的文档", `${DOCS}/home/recent`] : m[1] === "d" ? ["打开刚更新的文档", `${DOCS}/doc/${m[2]}`] : ["看本部门最近更新的文档", `${DOCS}/collection/${m[2]}/updated`];
    out.before(el("div", { class: "unit hit" }, el("h2", {}, "文档有更新"), el("div", { class: "go" }, go(label, url, ""))));
  }
  let units = [];
  function draw() {
    const s = q.value.trim().toLowerCase();
    const list = units.filter((u) => (only ? u.id === only : !/测试/.test(u.name)) && (!s || `${u.name} ${u.nameEn}`.toLowerCase().includes(s)));
    if (!list.length) { out.replaceChildren(el("p", { class: "muted" }, only ? "没有找到这个部门。" : "没有符合的部门。")); return; }
    out.replaceChildren(...list.map((u) => el("div", { class: `unit${only ? " hit" : ""}` },
      window.AWDPI_I18N?.lang === "en" && u.nameEn ? el("h2", {}, u.nameEn, el("small", {}, u.name)) : el("h2", {}, u.name, u.nameEn ? el("small", {}, u.nameEn) : null),
      el("div", { class: "go" },
        go("本部门文件", u.files, u.tenant === "英国" ? "部门 Team 还没建好" : `在${u.tenant}租户的 Teams 里`),
        go("本部门文档", u.docs, "还没建好"),
        go("本部门表格", u.table, "还没建好")))));
  }
  (async () => {
    try {
      const r = await fetch(`${API}/v1/units/links`);
      if (!r.ok) throw new Error();
      const j = await r.json();
      units = (j.units || []).sort((a, b) => (a.sort - b.sort) || a.name.localeCompare(b.name, "zh"));
      if (only) { document.getElementById("all").hidden = false; q.hidden = true; }
      draw();
    } catch { out.replaceChildren(el("p", { class: "msg bad" }, "暂时读不到部门列表，请稍后刷新。")); }
  })();
  q.addEventListener("input", draw);
  if (window.AWDPI_I18N) document.querySelector(".bar").append(window.AWDPI_I18N.button(null, "btn small text lang"));
})();
