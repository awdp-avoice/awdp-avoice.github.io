// 部门文件 (12-21, redesigned 12-23): a department and its three places, 文件 (SharePoint), 文档 (Outline) and 表格 (Teable),
// from the HR desk's public list (/v1/units/links: names and links only, no sign-in).
//   ?u=18 or ?u=18,30   these departments: how the workbench opens it (a person's own ones) and the tab in a department Team
//   nothing             the department chosen here before, else a list to choose from: the Teams app in the left rail,
//                       where nobody is signed in to this page and it cannot tell who is looking
// Links open outside the page: Outline and Teable are not meant to run inside Teams.
"use strict";
(() => {
  const API = document.getElementById("app").dataset.api.replace(/\/$/, "");
  const out = document.getElementById("out");
  const I = window.AWDPI_I18N;
  const q = new URLSearchParams(location.search);
  const framed = window.top !== window;
  const KEY = "awdpi.deptfiles";
  const saved = { get: () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } }, set: (v) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* storage blocked */ } } };
  const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) if (v != null) n.setAttribute(k, v); for (const c of kids.flat()) if (c != null) n.append(c); return n; };
  const OUT = ["M7 17 17 7", "M8.5 7H17v8.5"];
  const PLACES = [ // key, name, what it is, colour, icon (as on the workbench home page)
    ["files", "文件", "Word、PDF 等正式文件", "amber", ["M3.5 7.5V18a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2V9.5a2 2 0 0 0-2-2h-7l-2-2.5h-4a2 2 0 0 0-2 2.5Z"]],
    ["docs", "文档", "多人在线编写", "teal", ["M6.5 3h7l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3Z", "M13.5 3v5h5", "M8.5 12.5h7M8.5 16h5"]],
    ["table", "表格", "多维表格", "green", ["M5 4h14a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 5 4Z", "M3.5 9.5h17M3.5 14.7h17M10 9.5V20"]],
  ];
  const icon = (paths) => {
    const S = "http://www.w3.org/2000/svg"; const s = document.createElementNS(S, "svg");
    for (const [k, v] of [["class", "i"], ["viewBox", "0 0 24 24"], ["aria-hidden", "true"]]) s.setAttribute(k, v);
    for (const d of paths) { const p = document.createElementNS(S, "path"); p.setAttribute("d", d); s.append(p); }
    return s;
  };
  // A Teams notice opens the app with ?sub=…: d.<document>, c.<unit's collection> or h (several units). The address is put
  // together here, so nothing but docs.awdpi.org can ever be opened. Teams leaves the placeholder as it is otherwise.
  const DOCS = "https://docs.awdpi.org";
  function notice() {
    const sub = q.get("sub") || ""; const m = /^([dc])\.([\w.%-]{1,200})$/.exec(sub);
    if (!m && sub !== "h") return null;
    const [label, url] = !m ? ["查看最近更新", `${DOCS}/home/recent`] : m[1] === "d" ? ["查看文档", `${DOCS}/doc/${m[2]}`] : ["查看更新", `${DOCS}/collection/${m[2]}/updated`];
    return el("div", { class: "notice" }, el("b", {}, "文档有更新"), el("a", { class: "btn primary", href: url, target: "_blank", rel: "noopener" }, label));
  }
  const place = (u, [key, name, what, tone, paths]) => {
    const ic = el("span", { class: `ic c-${tone}` }, icon(paths));
    if (u[key]) return el("li", {}, el("a", { class: "place", href: u[key], target: "_blank", rel: "noopener" }, ic, icon(OUT), el("span", { class: "tx" }, el("b", {}, name), el("small", {}, what))));
    const why = key === "files" && u.team && u.tenant !== "英国" ? `在${u.tenant}账号的 Teams 中` : "尚未创建";
    return el("li", {}, el("span", { class: "place" }, ic, el("span", { class: "tx" }, el("b", {}, name), el("small", {}, why))));
  };
  const places = (u) => el("ul", { class: "places" }, PLACES.map((p) => place(u, p)));
  // 「项目质量部 · IT信息处」: the department's own name, and the one above it.
  const own = (u) => u.name.split(" · ").at(-1); const above = (u) => u.name.split(" · ").slice(0, -1).join(" · ");
  const foot = () => el("p", { class: "foot" }, el("span", {}, "文档和表格中请勿存放个人信息 ", el("a", { href: `https://support.awdpi.org/${I?.lang === "en" ? "?lang=en" : ""}#/what-not-to-store`, target: "_blank", rel: "noopener" }, I?.lang === "en" ? "Help" : "说明")), el("span", {}, "无法访问？ ", el("a", { href: "/desk/#/requests/new/it", target: "_blank", rel: "noopener" }, "联系 IT 支持")));
  const show = (...nodes) => { out.removeAttribute("aria-busy"); out.replaceChildren(...[notice(), ...nodes].filter(Boolean)); };

  function draw(list, chosen) {
    const change = chosen ? el("button", { class: "btn small text", type: "button" }, "更换部门") : null;
    if (change) change.addEventListener("click", () => { saved.set(""); choose(); out.querySelector("select").focus(); });
    const one = list.length === 1 ? list[0] : null;
    show(el("div", { class: "top" }, el("div", {}, el("h1", {}, one ? own(one) : "我的部门"), one && above(one) ? el("p", {}, above(one)) : null), change),
      ...(one ? [el("section", {}, places(one))] : list.map((u) => el("section", {}, el("h2", {}, own(u), above(u) ? el("small", {}, above(u)) : null), places(u)))), foot());
  }
  let units = [];
  function choose(msg) {
    const s = el("select", { "aria-labelledby": "ask" }, el("option", { value: "" }, "请选择"), units.filter((u) => !/测试/.test(u.name)).map((u) => el("option", { value: u.id }, own(u))));
    s.addEventListener("change", () => { const u = units.find((x) => x.id === s.value); if (u) { saved.set(u.id); draw([u], true); } });
    show(el("div", { class: "top" }, el("div", {}, el("h1", { id: "ask" }, "选择你的部门"))), el("div", { class: "pick" }, s), msg ? el("p", { class: "msg bad" }, msg) : null);
  }
  const pick = (v) => [...new Set(String(v || "").split(","))].map((id) => units.find((u) => u.id === id)).filter(Boolean);

  async function load() {
    out.setAttribute("aria-busy", "true");
    out.replaceChildren(el("div", { class: "top" }, el("div", {}, el("span", { class: "sk sk-title" }))), el("ul", { class: "places", "aria-label": "加载中" }, [1, 2, 3].map(() => el("li", {}, el("span", { class: "place" }, el("span", { class: "sk" }), el("span", { class: "sk" }))))));
    try {
      const r = await fetch(`${API}/v1/units/links`);
      if (!r.ok) throw new Error();
      units = ((await r.json()).units || []).sort((a, b) => (a.sort - b.sort) || a.name.localeCompare(b.name, "zh"));
    } catch {
      const again = el("button", { class: "btn", type: "button" }, "重试"); again.addEventListener("click", load);
      return show(el("div", { class: "top" }, el("div", {}, el("h1", {}, "页面加载失败"), el("p", {}, "请稍后重试"))), el("div", { class: "actions" }, again));
    }
    if (I) I.add(Object.fromEntries(units.filter((u) => u.nameEn).map((u) => [own(u), u.nameEn])));
    const asked = q.get("u");
    if (asked) {
      const list = pick(asked);
      if (!list.length) return choose("未找到该部门，请重新选择");
      if (!framed) saved.set(list.map((u) => u.id).join(",")); // next time without ?u=, on this browser
      return draw(list, false);
    }
    const list = pick(saved.get());
    return list.length ? draw(list, true) : choose();
  }
  if (framed) document.querySelector(".brand").setAttribute("target", "_blank"); // never load the workbench inside Teams
  if (I) document.querySelector(".bar").append(I.button(null, "btn small text lang"));
  load();
})();
