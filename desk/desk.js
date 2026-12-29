// AWDPI 工作台 (awdpi.org/desk/). Same sign-in as the HR desk (UK tenant, authorization code + PKCE, no library);
// the backend tools/hr-desk decides what each person may see and do. Tokens live in sessionStorage only.
// All page text is built with DOM nodes, never innerHTML, because it shows people's own words.
"use strict";

(() => {
  const root = document.getElementById("app");
  const CFG = {
    tenant: root.dataset.tenant,
    client: root.dataset.client,
    scope: `api://${root.dataset.apiClient}/access_as_user`,
    api: root.dataset.api.replace(/\/$/, ""),
    redirect: location.origin + "/desk/",
  };
  const AUTH = `https://login.microsoftonline.com/${CFG.tenant}/oauth2/v2.0`;
  const view = document.getElementById("view");

  // ------------------------------------------------------------ DOM helpers
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (k === "value") n.value = v;
      else if (v === true) n.setAttribute(k, "");
      else n.setAttribute(k, v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) n.append(c instanceof Node ? c : String(c));
    return n;
  }
  // 16px outline icons, one set: nav, external links.
  const ICONS = {
    home: ["M3 10.5 12 3l9 7.5", "M5.5 9v11.5h13V9", "M10 20.5v-6h4v6"],
    me: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", "M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5"],
    people: ["M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z", "M2.5 20c.9-3.3 3.3-5 6.5-5s5.6 1.7 6.5 5", "M15.5 4.3a3.5 3.5 0 0 1 0 6.4", "M18 14.6c1.7.8 2.8 2.6 3.3 5.4"],
    org: ["M9.5 3h5v5h-5z", "M3 16h5v5H3z", "M16 16h5v5h-5z", "M12 8v4", "M5.5 16v-4h13v4"],
    it: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M9.6 9.3a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.6", "M12 16.8v.2"],
    requests: ["M7 4h10a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z", "M9 3h6v3H9z", "m9 13.5 2 2 4-4.5"],
    handover: ["M4 8h13", "m13 4 4 4-4 4", "M20 16H7", "m11 12-4 4 4 4"],
    reviews: ["M12 3 4.5 6v5.5c0 4.4 3.1 8.1 7.5 9.5 4.4-1.4 7.5-5.1 7.5-9.5V6L12 3Z", "m9 12 2 2 4-4"],
    tenants: ["M5 21V4.5A1.5 1.5 0 0 1 6.5 3h11A1.5 1.5 0 0 1 19 4.5V21", "M3 21h18", "M9 7h1.5M13.5 7H15M9 11h1.5M13.5 11H15M9 15h1.5M13.5 15H15"],
    news: ["M4 9.5v5h3l7 4.5v-14L7 9.5H4Z", "M17.5 9a4.5 4.5 0 0 1 0 6"],
    hr: ["M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z", "M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7", "M3 12.5h18"],
    out: ["M7 17 17 7", "M8.5 7H17v8.5"],
    go: ["m9.5 5.5 6.5 6.5-6.5 6.5"],
    links: ["M4.5 4.5h6v6h-6z", "M13.5 4.5h6v6h-6z", "M4.5 13.5h6v6h-6z", "M13.5 13.5h6v6h-6z"],
    voice: ["M4.5 5h15a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H12l-4.5 3.5V17h-3A1.5 1.5 0 0 1 3 15.5v-9A1.5 1.5 0 0 1 4.5 5Z", "M12 8v3.5", "M12 14h.01"],
    calendar: ["M5.5 5h13a2 2 0 0 1 2 2v11.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z", "M3.5 10h17", "M8 3v4", "M16 3v4"],
    report: ["M6 3h12a1.500 1.500 0 0 1 1.500 1.500v15A1.500 1.500 0 0 1 18 21H6a1.500 1.500 0 0 1-1.500-1.500v-15A1.500 1.500 0 0 1 6 3Z", "M8 16.500l2.800-3.500 2.200 2 3-4.500", "M8 7h5"],
    goal: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9Z", "M12 12h.01"],
    board: ["M4 20h16", "M7 16v-5", "M12 16V6", "M17 16v-8"],
    groups: ["M9 11.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z", "M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6", "M16 8.5h5", "M18.5 6v5"],
    hours: ["M7 3.5h10", "M7 20.5h10", "M8 3.5c0 5 8 5.5 8 8.5s-8 3.5-8 8.5", "M16 3.5c0 5-8 5.5-8 8.5s8 3.5 8 8.5"],
    assets: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 7v5.2l3.4 2"],
    survey: ["M6 3.500h12A1.500 1.500 0 0 1 19.500 5v14a1.500 1.500 0 0 1-1.500 1.500H6A1.500 1.500 0 0 1 4.500 19V5A1.500 1.500 0 0 1 6 3.500Z", "m7.800 8.700 1 1 1.700-1.900", "M13 9h3.500", "m7.800 14.700 1 1 1.700-1.900", "M13 15h3.500"],
    files: ["M3.5 7.5V18a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2V9.5a2 2 0 0 0-2-2h-7l-2-2.5h-4a2 2 0 0 0-2 2.5Z"],
    access: ["M14.5 9.5a4 4 0 1 0-3.6 4L5 19.5V21h3v-2h2v-2h2l1.2-1.2", "M16 8h.01"],
    mail: ["M4.5 5.5h15a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17V7a1.5 1.5 0 0 1 1.5-1.5Z", "m3.5 7 8.5 6 8.5-6"],
    chat: ["M5 4.5h14a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2h-7l-4.5 3.5V17H5a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2Z", "M7.5 9h9M7.5 12.5h5.5"],
    cloud: ["M7 18.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.2A3.9 3.9 0 0 1 17.6 18.5H7Z"],
    doc: ["M6.5 3h7l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3Z", "M13.5 3v5h5", "M8.5 12.5h7M8.5 16h5"],
    table: ["M5 4h14a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 5 4Z", "M3.5 9.5h17M3.5 14.7h17M10 9.5V20"],
    lock: ["M6.5 10.5h11A1.5 1.5 0 0 1 19 12v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5Z", "M8 10.5V7.7a4 4 0 0 1 8 0v2.8", "M12 14.5v2.3"],
    globe: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M3.5 12h17", "M12 3c2.6 2.5 3.8 5.5 3.8 9s-1.2 6.500-3.800 9c-2.600-2.500-3.800-5.500-3.800-9S9.400 5.500 12 3Z"],
    training: ["m12 4.5 9.500 4.500-9.500 4.500L2.500 9 12 4.500Z", "M6.500 11.200v4.600c0 1.500 2.500 2.700 5.500 2.700s5.500-1.200 5.500-2.700v-4.600", "M21.500 9v5.500"],
    policy: ["M6 4.500A1.500 1.500 0 0 1 7.500 3H19v18H7.500A1.500 1.500 0 0 1 6 19.500v-15Z", "M6 18.500A1.500 1.500 0 0 1 7.500 17H19", "M9.500 7.500h6M9.500 11h4"],
    app: ["M12 4v10", "m8 10.5 4 4 4-4", "M5 19.500h14"],
    cake: ["M4 20.5h16", "M5.5 20.5v-7a1.500 1.500 0 0 1 1.500-1.500h10a1.500 1.500 0 0 1 1.500 1.500v7", "M5.500 16c1.100 1 2.200 1 3.250 0s2.150-1 3.250 0 2.200 1 3.250 0 2.150-1 3.250 0", "M12 12V8.500", "M12 6.300c-1.300-1-.900-2.300 0-3.300.900 1 1.300 2.300 0 3.300Z"],
    bloom: ["M12 14.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400Z", "M12 9.800c-2.400-2-2.400-5 0-6.800 2.400 1.800 2.400 4.800 0 6.800Z", "M12 14.200c-2.400 2-2.400 5 0 6.800 2.400-1.800 2.400-4.800 0-6.800Z", "M9.800 12c-2-2.400-5-2.400-6.800 0 1.800 2.400 4.800 2.400 6.800 0Z", "M14.200 12c2-2.400 5-2.400 6.800 0-1.800 2.400-4.800 2.400-6.800 0Z"],
    audit: ["M12 7v5l3 2", "M12 21a9 9 0 1 0-9-9", "M3 12v-4M3 12h4"],
  };
  function icon(name) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("class", "i"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
    for (const d of ICONS[name] || []) { const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d); s.append(p); }
    return s;
  }
  // A redraw that only refreshes data already on screen keeps the scroll position (QUIET).
  let QUIET = false; let DIRTY = false; let SKEL = null;
  // Whether the next page wants the whole window (the form editor, a form being filled in). The menu goes and comes back
  // together with the page itself, never before it: what is on screen would jump to the full width first.
  let WIDE = false; const frame = () => { document.body.classList.toggle("fe-on", WIDE); document.body.classList.remove("opening"); };
  const show = (...nodes) => {
    clearTimeout(SKEL); frame();
    view.replaceChildren(...nodes.flat(Infinity).filter((n) => n != null && n !== false));
    view.removeAttribute("aria-busy");
    DIRTY = false;
    if (!QUIET) window.scrollTo(0, 0);
  };
  // Once someone has typed or clicked on a page, a background refresh no longer redraws it under them.
  for (const t of ["input", "pointerdown", "keydown"]) view.addEventListener(t, () => { DIRTY = true; }, true);
  // Forms marked data-keep stand on a page next to other buttons (个人中心): while something typed there is not saved, another
  // button's success does not redraw the page over it (12-28).
  let EDITS = new WeakSet(); for (const t of ["input", "change"]) view.addEventListener(t, (e) => { EDITS.add(e.target); }, true);
  const inputsOf = (f) => [...f.querySelectorAll("input,select,textarea")];
  const unsavedForms = () => [...view.querySelectorAll("[data-keep]")].some((f) => inputsOf(f).some((x) => EDITS.has(x)));
  const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/London" });
  const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const fmtTime = (v) => (v ? new Date(v).toLocaleString("zh-CN", { timeZone: "Europe/London", dateStyle: "short", timeStyle: "short" }) : "");
  const fmtDay = (v) => (v ? String(v).slice(0, 10) : "");
  // PDFs in a tab of their own. It is opened by the tap itself, before the file is asked for: Safari and WeChat refuse one
  // opened later (12-28). tab: from openTab(); without one, or where even that is refused, the file is shown in this tab's place.
  const openTab = () => { const w = window.open("", "_blank"); if (w) { try { w.opener = null; w.document.title = "AWDPI"; w.document.body.textContent = window.AWDPI_I18N?.lang === "en" ? "Opening…" : "正在打开…"; } catch { /* some browsers keep the new tab to themselves */ } } return w; };
  function openFile(r, tab) {
    const bytes = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: r.contentType || "application/pdf" }));
    if (/pdf/i.test(r.contentType || "pdf")) { if (tab && !tab.closed) tab.location.replace(url); else if (!window.open(url, "_blank")) { const l = el("a", { href: url, download: r.name || "AWDPI.pdf" }); document.body.append(l); l.click(); l.remove(); } }
    else { tab?.close(); const l = el("a", { href: url, download: r.name }); document.body.append(l); l.click(); l.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const msgLine = () => {
    const m = el("p", { class: "msg", role: "status" });
    m.say = (t, bad) => { m.textContent = t; m.className = `msg ${bad ? "bad" : "ok"}`; };
    return m;
  };
  const field = (label, input, hint) => el("label", null, label, input, hint ? el("small", null, hint) : null);
  const wide = (label, input, hint) => el("label", { class: "wide" }, label, input, hint ? el("small", null, hint) : null);
  const check = (input, text, cls) => el("label", { class: `check${cls ? " " + cls : ""}` }, input, el("span", null, text));
  const sel = (name, opts, value) => el("select", { name }, opts.map((o) => {
    const [v, t] = Array.isArray(o) ? o : [o, o];
    return el("option", { value: v, selected: String(v) === String(value ?? "") }, t);
  }));
  const h2 = (text, n, tools) => el("h2", null, text, n != null ? el("span", { class: "count" }, n) : null, tools ? el("span", { class: "tools" }, tools) : null);
  const card = (title, ...kids) => el("section", { class: "card" }, typeof title === "string" ? el("h2", null, title) : title, ...kids);
  const empty = (t, ...more) => el("p", { class: "empty" }, t, ...more);
  const stack = (cls, ...kids) => el("div", { class: `stack ${cls || ""}` }, ...kids);
  // 说明 (12-25): the article of 支持中心 (support.awdpi.org, tools/support) for the page that is open, next to its title.
  // By the tab's key, or by the title where one page serves many things; every other page: what each page does.
  const SUPPORT = `https://support.awdpi.org/${window.AWDPI_I18N?.lang === "en" ? "?lang=en" : ""}`; // it keeps the language
  const HELP = { "": "workbench-pages", reports: "reports", review: "monitoring", "review-todo": "monitoring", "review-summary": "monitoring", "review-settings": "monitoring", requests: "requests-overview", "requests-mine": "requests-overview", "requests-todo": "approving", "requests-done": "approving", "requests-records": "finance", hours: "hours", "hours-team": "hours", surveys: "surveys",
    "me-info": "member-info", adds: "referrals", "me-job": "leaving", handover: "head-handover", training: "training", "training-dept": "training", "training-progress": "training", "me-docs": "certificates", "me-access": "permissions", "me-account": "new-phone", voice: "complaints", "voice-cases": "complaints", groups: "chat-or-team", "groups-lists": "mail", reviews: "member-review", "publish-board": "publishing", "publish-social": "social-numbers", files: "where-files-go", assets: "it-desk", access: "permissions" };
  const HELP_TITLE = [[/^(生日祝福|周年回顾)$/, "wishes"], [/^报销/, "expenses"], [/^用印/, "seal"], [/^发文需求$/, "publishing"], [/^推荐信/, "recommendation"], [/^休假/, "time-off"], [/^密码库$/, "vault"], [/^外部访客$/, "guests"], [/^新建 Team$/, "chat-or-team"], [/^(共享邮箱|软件|许可证|站点访问)$/, "access-requests"], [/^(添加成员|核对信息|可能重复)$/, "adding-people"], [/^登录失败$/, "cannot-sign-in"]];
  const helpFor = (title) => HELP_TITLE.find(([re]) => re.test(String(title)))?.[1] || (CUR === "org" && HOME?.roles.unitHead ? "org-changes" : HELP[CUR]) || HELP[""];
  const helpLink = (slug, text = "说明") => el("a", { class: "help", href: `${SUPPORT}#/${slug}`, target: "_blank", rel: "noopener" }, icon("it"), el("span", null, I18N_EN && text === "说明" ? "Help" : text)); // 「说明」 is a column elsewhere, with another English word
  const head = (title, ...right) => el("div", { class: "head" }, el("h1", null, title), helpLink(helpFor(title)), ...right);
  const kv = (rows, cls) => el("dl", { class: cls ? `kv ${cls}` : "kv" },
    rows.filter(([, v]) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)).flatMap(([k, v]) => [el("dt", null, k), el("dd", null, v)]));
  // A table that becomes a list of two-line rows on a phone. cols: [header, kind ("id", "st", "date", "act"), label it on a phone: true, or the words]
  function tbl(cols, rows) {
    return el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" },
      el("thead", null, el("tr", null, cols.map(([h, k]) => el("th", { class: k || null }, h)))),
      el("tbody", null, rows.map((r) => el("tr", {
        class: r.href ? "link" : null,
        onclick: r.href ? (e) => { if (!e.target.closest("a,button,input,select,textarea,label")) location.hash = r.href; } : null,
      }, r.cells.map((v, i) => el("td", { class: cols[i][1] || null, "data-label": cols[i][2] === true ? cols[i][0] : cols[i][2] || null }, v)))))));
  }
  const TONE = {
    草稿: "wait", 待发布: "warn", 收集中: "ok", 已截止: "stop",
    待审核: "warn", 已排期: "go", 已发布: "ok", 不发布: "stop",
    待批准: "warn", 已批准: "ok", 未批准: "stop",
    新建: "new", 处理中: "go", 等待提问人: "warn", 已解决: "ok", 已关闭: "ok",
    待审批: "warn", "待 IT 审核": "warn", "待 IT 执行": "go", 执行中: "go", 已生效: "ok", 已拒绝: "stop", 已撤回: "stop", 已到期收回: "stop", 失败: "bad",
    待确认: "warn", 待生效: "go", 已执行: "ok", 待复查: "warn", 保留: "ok", 移出: "stop", 有效: "ok", 作废: "stop",
    已提交: "new", 待原负责人审批: "go", 待新负责人审批: "go", 待人力负责人审批: "go", 待办理账号: "warn", 已完成: "ok", 驳回: "stop",
    在职: "ok", 休假: "warn", 离任: "stop", 待人力确认: "warn", 发布: "ok", 已撤下: "stop", 置顶: "new", 紧急: "warn",
    治理机构: "stop", 执行机构: "go", 部门: "go", 办公室: "new", 处: "wait",
    "等 IT 加组": "warn", 生效: "ok", 已到期: "stop", 已撤销: "stop", 代理: "new", 已由规则接替: "stop", 规则: "go", 手动: "new", 临时例外: "warn",
    启用: "ok", 停用: "stop", 待启用: "warn", 待撰写: "warn", 已婉拒: "stop", 待处理: "warn", 已结案: "ok", 有新回复: "new", 新: "new",
    审批中: "go", 待办理: "warn", 已办结: "ok", 已退回: "warn", 进行中: "warn", 没到: "wait", 同意: "ok", 拒绝: "bad", 退回: "warn", 跳过: "stop", 已付款: "ok", 已盖章或签字: "ok", 已发出: "ok",
    建立中: "go", 已确认: "ok", 所有者: "new", 已过期: "bad", 已停用: "stop", 已取消: "stop", 已下线: "stop", 该复核了: "warn",
    待上传: "warn", 待复核: "warn", 已上传: "ok", 暂不需要: "stop", 用上级部门的: "ok", 待定接任人: "warn", 交接中: "go", 待人事确认: "warn", 待交: "warn", 已交: "go", 已收到: "ok",
    未开始: "wait", 填写中: "go", 已通过: "ok", 免填: "stop", 按时: "ok", 补交: "warn", 逾期: "bad", 开放中: "go", 汇总中: "warn", 已定稿: "ok",
    未登记: "warn", L1: "ok", L2: "go", L3: "warn", L4: "bad",
    未接入: "warn", 已授权应用: "go", 已加只读组: "ok", 出错: "bad",
  };
  // Stored states keep their words in the lists; these are the ones people read (12-23).
  const SHOWN = {
    "待 IT 审核": "待审批", "待 IT 执行": "待办理", 执行中: "办理中", 已生效: "生效中", 已到期收回: "已过期", 失败: "办理失败",
    待确认: "待审批", 待人力确认: "待审批", 已确认: "已同意", 已执行: "已完成", 已办结: "已完成", 审批中: "待审批", 没到: "未开始", 同意: "已同意", 拒绝: "已拒绝", 退回: "已退回", 跳过: "已跳过",
    新建: "待处理", 等待提问人: "待回复", 已关闭: "已解决", 生效: "生效中", 已到期: "已过期", 已撤销: "已收回", 驳回: "已拒绝", 作废: "已作废", 离任: "已离任", 已下线: "已停用", 该复核了: "待复核",
    待原负责人审批: "待原部门审批", 待新负责人审批: "待新部门审批", 待人力负责人审批: "待人力资源与行政部审批", 待办理账号: "待办理", "等 IT 加组": "待办理", 临时例外: "临时权限", 启用: "已启用", 停用: "已停用", 规则: "岗位自动", 手动: "手动添加", 已由规则接替: "已转为自动",
    待复查: "待复查", 保留: "已保留", 移出: "已移除", 发布: "已发布", 已撤下: "未发布", 未接入: "待接入", 已授权应用: "接入中", 已加只读组: "已接入", 出错: "接入失败", 建立中: "新建中", 待启用: "待启用",
    待交: "待交出", 已交: "待核对", 待人事确认: "待确认完成",
    单位协理: "部门协理", 单位负责人: "部门负责人", 主体负责人: "机构负责人",
  };
  const shown = (s) => SHOWN[s] || s;
  // Facts in one line with dots between them, each its own piece of text (so each is translated by itself).
  const dots = (...xs) => xs.flat().filter(Boolean).flatMap((x, i) => (i ? [" · ", el("span", null, x)] : [el("span", null, x)]));
  const loading = () => el("p", { class: "muted" }, "加载中…");
  const tag = (s) => el("span", { class: `tag t-${TONE[s] || "wait"}` }, shown(s) || "—");
  function markBad(form, fields) {
    form.querySelectorAll(".bad-field").forEach((n) => n.classList.remove("bad-field"));
    for (const f of fields || []) {
      const n = form.querySelector(`[name="${f}"]`); if (!n) continue;
      // A picker keeps its value in a hidden input: mark the boxes the person sees.
      (n.type === "hidden" ? n.closest(".field")?.querySelectorAll("input:not([type=hidden])") || [] : [n]).forEach((x) => x.classList.add("bad-field"));
    }
  }
  // Runs an API action from a button, with a status line; refreshes the page on success unless told otherwise.
  // saves: the data-keep forms this button saves. The button stays off once it has worked, until the page is drawn anew.
  async function act(btn, msg, fn, { reload = true, ok, saves } = {}) {
    const seq = SEQ; let done = false;
    btn.disabled = true;
    msg.say("");
    const slow = setTimeout(() => msg.say("处理中…"), 1500); // Teams and Entra take up to half a minute
    try {
      const r = await fn();
      done = true;
      for (const x of [saves || []].flat().flatMap(inputsOf)) EDITS.delete(x);
      const said = typeof ok === "function" ? ok(r) : ok; if (said) msg.say(said);
      // Only the page the button was on: by now something else may be open, with a form half filled in (12-28).
      if (reload) setTimeout(() => {
        if (seq !== SEQ) return;
        if (unsavedForms()) { msg.say([said, "本页还有没保存的内容，保存后请刷新页面"].filter(Boolean).map((x) => window.AWDPI_I18N?.t?.(x) || x).join(" ")); return; }
        route({ quiet: true });
      }, ok ? 900 : 0);
      return r;
    } catch (e) {
      clearTimeout(slow);
      msg.say(e.message, true);
      if (e.form) markBad(e.form, e.fields);
    } finally { clearTimeout(slow); if (!done || !reload) btn.disabled = false; }
  }
  const formData = (form) => Object.fromEntries([...new FormData(form).entries()].map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
  function fileBtn(label, path, cls) {
    const b = el("button", { class: `btn${cls ? " " + cls : ""}`, type: "button", onclick: async () => {
      b.disabled = true; const tab = openTab();
      try { openFile(await api(path, { nocache: true }), tab); } catch (e) { tab?.close(); alert(e.message); } finally { b.disabled = false; }
    } }, label);
    return b;
  }

  // ------------------------------------------------------------ sign-in (shared with /hr/)
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const rand = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));
  const store = {
    get: () => { try { return JSON.parse(sessionStorage.getItem("hr.tok") || "null"); } catch { return null; } },
    set: (t) => sessionStorage.setItem("hr.tok", JSON.stringify(t)),
    clear: () => sessionStorage.removeItem("hr.tok"),
  };
  // The account used last time on this device, so the next visit goes straight in. 退出 forgets it.
  const LAST = {
    get: () => { try { return localStorage.getItem("awdpi.account") || ""; } catch { return ""; } },
    set: (v) => { try { if (v) localStorage.setItem("awdpi.account", v); } catch { /* storage blocked */ } },
    clear: () => { try { localStorage.removeItem("awdpi.account"); } catch { /* storage blocked */ } },
  };
  // pick = show Microsoft's account list. It also shows when the last sign-in was under a minute ago, so an account the
  // API keeps refusing can never loop.
  async function login(pick) {
    const hint = pick === true || Date.now() - Number(sessionStorage.getItem("awdpi.signin") || 0) < 60000 ? "" : LAST.get();
    sessionStorage.setItem("awdpi.signin", String(Date.now()));
    const verifier = rand(48);
    const challenge = b64u(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    const state = rand(16);
    sessionStorage.setItem("desk.pkce", JSON.stringify({ verifier, state, back: location.hash || "#/" }));
    const q = new URLSearchParams({
      client_id: CFG.client, response_type: "code", redirect_uri: CFG.redirect, response_mode: "query",
      scope: `${CFG.scope} openid profile offline_access`, code_challenge: challenge, code_challenge_method: "S256", state, ...(hint ? { login_hint: hint } : { prompt: "select_account" }),
    });
    location.assign(`${AUTH}/authorize?${q}`);
  }
  async function tokenCall(params) {
    const off = () => Object.assign(new Error("offline"), { net: true }); // no answer from Microsoft says nothing about the sign-in
    const r = await fetch(`${AUTH}/token`, { method: "POST", body: new URLSearchParams({ client_id: CFG.client, scope: `${CFG.scope} openid profile offline_access`, ...params }) }).catch(() => { throw off(); });
    if (r.status === 429 || r.status >= 500) throw off();
    const j = await r.json().catch(() => ({}));
    if (!j.access_token) throw new Error(j.error_description || j.error || "token");
    let claims = {};
    try { claims = JSON.parse(atob(j.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch {}
    const old = store.get() || {};
    const t = { access: j.access_token, refresh: j.refresh_token || old.refresh, exp: Date.now() + (Number(j.expires_in) - 120) * 1000, name: claims.name || old.name, user: claims.preferred_username || old.user };
    store.set(t); LAST.set(t.user);
    return t;
  }
  async function handleRedirect() {
    const q = new URLSearchParams(location.search);
    if (!q.has("code") && !q.has("error")) return null;
    const saved = JSON.parse(sessionStorage.getItem("desk.pkce") || "null");
    sessionStorage.removeItem("desk.pkce");
    history.replaceState(null, "", "/desk/" + (saved?.back || "#/"));
    if (q.has("error")) throw new Error(q.get("error_description") || q.get("error"));
    if (!saved || saved.state !== q.get("state")) throw new Error("登录状态不一致，请重新登录。");
    return tokenCall({ grant_type: "authorization_code", code: q.get("code"), redirect_uri: CFG.redirect, code_verifier: saved.verifier });
  }
  // One renewal and one sign-in at a time, however many reads ask for it. A lost connection does not sign anybody out, and
  // nobody is sent to Microsoft over something typed, or by a read in the background (12-28).
  let RENEW = null, LEAVING = null;
  async function accessToken(bg) {
    const t = store.get();
    if (t && t.exp > Date.now()) return t.access;
    if (t && t.refresh) {
      try { return (await (RENEW ??= tokenCall({ grant_type: "refresh_token", refresh_token: t.refresh }).finally(() => { RENEW = null; }))).access; }
      catch (e) { if (e.net) throw new ApiError(0, "offline"); }
    }
    return signInAgain(bg);
  }
  function signInAgain(bg) {
    if (bg || (!LEAVING && DIRTY && inputsOf(view).some((x) => EDITS.has(x)) && !confirm("登录已过期，要重新登录。本页没保存的内容会丢失，可以先复制。现在登录？"))) throw new ApiError(401, "signin");
    LEAVING ??= Promise.resolve(store.clear()).then(() => login());
    return new Promise(() => {});
  }
  const forgetFiles = () => sessionStorage.removeItem("awdpi.files"); // filesearch.js
  const switchAccount = () => { store.clear(); forgetFiles(); login(true); };
  function logout() { store.clear(); forgetFiles(); LAST.clear(); location.assign(`${AUTH}/logout?post_logout_redirect_uri=${encodeURIComponent(CFG.redirect)}`); }

  // ------------------------------------------------------------ API
  const ERR = {
    left: "你已离任，工作台已关闭。如需证明，请联系人力资源与行政部。", signin: "登录已过期。请先复制没保存的内容，再刷新页面重新登录。",
    no_request: "没有待处理的申请，可能已经办完。请刷新页面。", rule_covers: "系统规则已经自动给了这个角色，不用再加。", bad_state: "状态已变化，请刷新页面。", rules_off: "自动权限尚未启用。", no_change: "没有修改内容。",
    forbidden: "没有权限，请联系部门负责人。", not_found: "记录不存在，或你没有查看权限。", invalid: "请检查标红的字段。",
    changed: "该记录刚被其他人修改，你的内容尚未保存。请先复制，再刷新页面重试。", offline: "网络连接失败，请检查网络后重试。", sharepoint_busy: "当前访问人数较多，请 1 分钟后重试。",
    internal: "操作失败，请稍后重试。", sharepoint_unavailable: "SharePoint 暂时无法连接，请稍后重试。",
    desk_not_open: "工作台试运行中，暂未对你开放。",
    too_soon: "发送过于频繁，请 1 分钟后重试。", code_expired: "验证码已过期，请重新获取。", code_locked: "验证码错误次数过多，请重新获取。",
    group_owner: "不能移除所有者。", hours_decided: "该记录已处理，不能修改。", register_not_ready: "功能暂不可用，请稍后重试。", publish_unavailable: "提交失败，请稍后重试。",
    certificate_unavailable: "证明服务暂时无法连接，请稍后重试。", certificate_void: "该证明已作废。", already_left: "离任后只能生成志愿服务证明。",
    alumni_no_leave: "提交离任申请后，才能申请加入校友会。", alumni_ours: "离任后 AWDPI 邮箱会停用，请填写其他邮箱。",
    agreements_unavailable: "协议服务暂时无法连接，请稍后重试。", change_open: "已有一条进行中的人员变动，完成后可再次申请。",
    teams_unavailable: "Teams 暂时无法连接，请稍后重试。", report_unavailable: "租户数据暂时无法读取，请稍后重试。", org_blocked: "该部门仍有成员、进行中的应聘申请、人员变动或下级部门，请先处理。",
    not_open: "该记录已处理。", accounts_unavailable: "账号服务暂时无法连接，请稍后重试。",
    record_exists: "人员档案已存在，请刷新页面。", possible_duplicate: "已有同名人员档案，请联系人力资源与行政部关联账号。",
    record_unconfirmed: "人员档案通过审批后可用。",
    roles_not_on: "角色管理尚未启用。", duplicate: "此人在该范围内已有此角色。", last_org_admin: "至少保留一位超级管理员。", no_uk_account: "没有找到此人的英国账号，请先请其登录一次工作台。", group_failed: "没能加入安全组，请稍后再点一次。",
    mgmt_admin_only: "「管理层」岗位只能由超级管理员新建、修改或审批。",
    vault_unavailable: "密码库暂时无法连接，请稍后重试。", approvals_not_ready: "审批功能尚未启用。", surveys_not_ready: "问卷功能尚未启用。",
    voice_not_ready: "投诉建议尚未启用。", handover_not_ready: "负责人交接尚未启用。", training_not_ready: "培训材料尚未启用。", reports_not_ready: "月报功能尚未启用。", report_closed: "报告已提交或本期已结束，不能修改。", report_final: "本期已定稿，不能修改。", report_missing: "还有必填内容没有完成。", report_open: "上一期还没有定稿。", report_unread: "还有报告没有审阅，请先通过或退回。", report_later: "已有更新的一期，不能重新打开。", report_settings: "设置没有保存，请先修改。", training_cut: "文件没有传完整，请重新上传。", letters_not_ready: "推荐信功能尚未启用。", letter_unavailable: "PDF 生成失败，请稍后重试。", letter_void: "这封推荐信已作废。", letters_many: "同时最多 10 份待写的申请。",
    file_too_large: "文件超过 4 MB，请压缩后重试。", file_type: "仅支持 PDF、JPG、PNG、Word、Excel、PPT。", too_many_files: "每个申请最多 10 个附件。", file_gone: "部分附件已失效，请移除后重新上传。", site_readers_unavailable: "站点服务暂时无法连接，请稍后重试。",
  };
  const FIELD = {
    email: "邮箱格式有误，或和当前邮箱相同。", code: "验证码有误，请重新输入。", ids: "请先选择要处理的记录。", file: "请选择文件。", keepUntil: "保留日期有误。",
    gender: "请选择性别。", birthDate: "请填写正确的出生日期。", adult: "须年满 18 岁。", degree: "请选择最高学历。", enrolYear: "请填写四位数的入学年份。", school: "请填写学校。", major: "请填写专业。",
    occupation: "请选择目前身份。", profession: "请填写职业。", employer: "请填写工作单位。", workYears: "请填写工作年限，0 到 60。", weeklyHours: "每周可投入时间须为 1 到 80 小时。", commitMonths: "计划服务时长须为 1 到 120 个月。", portfolio: "作品集链接须以 http:// 或 https:// 开头。",
    name_taken: "同级已有此名称。", parentId: "上级部门无效。", unitKind: "只能在「部」和「执行机构」之间更改。", decision: "请填写决议编号或日期。",
    no_change: "没有修改内容。", intoId: "合并目标无效。", effectiveDate: "生效日期不能早于今天。", already: "状态未变化。", parent_inactive: "上级部门已停用，请先启用。",
    personId: "请选择接任人。", same_person: "已经是这位接任人。", contact_name: "每位联系人至少填姓名或机构。", contacts_many: "联系人过多，最多 200 位。", handover_many: "事项过多或内容过长，请写进文件夹里的文件。",
    no_owner: "该资源未设置负责人，请联系 IT。", card: "请勿填写完整卡号，填写尾号即可。", expireOn: "请填写到期日期；长期有效的，续订方式请选「没有到期」。", renewal: "请选择续订方式。", ownerEmail: "负责人邮箱格式有误。", url: "链接须以 https:// 开头。", category: "请选择分类。", audience: "请选择可见范围。", ownerUnit: "请选择你负责的部门。",
    coOwner: "请选择第二位所有者。", coOwner_guest: "所有者须有 AWDPI 正式账号，请更换。", prefix: "地址只能包含小写字母、数字和连字符，以字母开头，3 到 32 位。", name_used: "名称已被使用，请更换。", endOn: "结束日期须晚于今天，最长 3 年。", members: "请选择成员，且不超过上限。",
    expected: "期望发布时间须在今天起 1 年内。", poster: "请选择是否提供海报。", wantRed: "请选择是否发布小红书。", wantOa: "请选择是否发布公众号。", wantIns: "请选择是否发布 INS。", wantLi: "请选择是否发布 LinkedIn。",
    workDate: "日期须在最近 180 天内。", hours: "时长须为 0.5 到 24，最小单位 0.5。", hoursDay: "当天合计超过 24 小时。", activity: "请填写工作内容。",
    alumniEmail: "请填写离任后长期使用的邮箱。", alumniAgree: "加入校友会需要勾选同意。", alumniMailbox: "申请校友邮箱需要勾选同意。",
    note: "请填写原因。", purpose: "请填写用途。", title: "请填写标题。", eventStart: "请填写开始时间。", eventEnd: "结束时间须晚于开始时间，最长 60 天。", reviewOn: "复核日期有误。", other_tenant: "你的账号无法使用此共享邮箱。", team_unit_name: "与部门名称重复，请更换。", until: "有效期须晚于今天，且不超过最长期限。", acknowledged: "请勾选离任须知。",
    closeOn: "截止日期须在今天起 1 年内。", max: "名额须为 1 到 5000。", editors: "协作人须为在职成员的工作邮箱。", questions: "至少添加一道题目。", questions_long: "题目和选项过多，请精简或分成两份。", sensitive: "公开表单不能收集证件、银行、密码、健康或受害经历信息。", survey_state: "状态已变化，请刷新页面。",
    url: "请填写完整的链接，以 https:// 开头。", training_type: "只能上传 PDF、Word、PPT、Excel 和图片，文件内容要和格式一致。", training_big: "文件超过 100 MB。", training_many: "一个部门最多 200 份材料。", leave_from: "开始日期不能早于今天。", leave_to: "结束日期不能早于开始日期。", leave_long: "单次休假最长 1 年。", leave_self: "代理人或交接人不能是自己。", leave_fields: "开始日期、结束日期、代理人或交接人为必填字段，不能移除或更改类型。",
    voice_type: "请选择类型。", voice_text: "请填写内容，至少 10 个字。", voice_long: "内容过长，最多 5000 字。", voice_photo: "照片无法读取，请重新选择。", voice_photos: "最多 5 张照片。", voice_nobody: "所有能处理的人都被排除了。", voice_hide: "人员名单有变化，请刷新页面。", voice_named: "内容里有提交人的姓名，请删去。",
    rp_num_name: "指标名称不能为空或重复。", rp_num_from: "「由其他指标相加」的指标，请至少选一个相加的指标。", rp_ask: "单选和多选至少两个选项。", rp_block: "自定义的问题和清单要有标题，说明文字要有内容。", rp_cols: "清单至少一列，每列要有名称，单选列至少两个选项。", rp_form_empty: "每份表单至少一个要填写的栏目。", rp_num_ref: "「表单里的自定义问题或清单」的指标，请选择取哪一项。", rp_form_name: "表单名称不能为空或重复。", rp_unit_form: "需要填写的单位都要选择表单。", rp_round_name: "每一期都要有名称。", rp_round_dates: "日期顺序有误：开放、OKR 截止、截止、汇总完成要依次往后，结束月份不能早于开始月份。", rp_round_twice: "有两期的月份重叠。", rp_round_past: "新一期的开放日期要晚于当前这一期。", rp_long: "内容过长，请精简。",
    referee: "请选择推荐人。", lang: "请选择语言。", delivery: "请选择交付方式。", letter_due: "希望完成日期须在今天起 1 年内。", signature: "请先签名。", letter_short: "正文太短，至少 50 个字符。", letter_long: "正文过长，最多 6000 个字符。", letter_empty: "请先写正文。",
    form_in_use: "该表单已启用，请先停用。", table: "请填写能查看多维表格的成员邮箱。", steps_all_when: "至少一个步骤的触发条件须为「始终」。", need_entity: "使用「机构负责人」时，表单须包含「机构」字段。", form_name_taken: "已有同名表单。", fields: "至少添加一个字段。", steps: "至少添加一个步骤。",
    legalNameZh: "中文法定姓名不能包含数字或符号。", givenNameEn: "英文名格式有误，请使用拉丁字母。",
    familyNameEn: "英文姓格式有误，请使用拉丁字母。", deptId: "请选择部门。", role: "请选择岗位。", extra: "副岗位须选择部门和岗位，不能重复，最多 5 个。", startDate: "开始日期不能晚于今天。", joinDate: "请选择正确的开始日期，不能晚于今天。",
    location: "请从列表中选择国家和城市。", phone: "请选择国家或地区，并填写正确的手机号，最多 5 个。",
    confirmed: "请勾选确认姓名。", reason: "请填写原因。", what: "请填写申请内容。", description: "请填写问题描述。", resourceId: "请选择申请对象。",
    guestName: "请填写访客姓名。", guestEmail: "访客邮箱有误，请填写外部邮箱。",
    scopeKind: "请选择范围。", units: "请选择你负责的部门。", entity: "请选择机构。", end: "结束日期须晚于今天，角色最长 24 个月，代理最长 3 个月。",
    basis: "请填写决议编号或链接。", person: "请选择成员，或填写工作邮箱。", self: "不能选择自己。",
    person_no_account: "请选择有 AWDPI 账号的成员。", caps: "请至少选择一项审批。", start: "开始日期不能早于今天。",
    vaultGroup: "请选择密码分组。", level: "请选择密级。", kind: "请选择类型。", platform: "请选择平台。", link: "链接须以 https:// 开头。",
    mgmt_kind: "「管理层成员」只适用于「管理层」岗位。",
    unitId: "请选择部门。", name: "请填写名称。", backupEmail: "备份联系人邮箱格式有误。",
  };
  class ApiError extends Error {
    constructor(status, code, fields) {
      const list = Array.isArray(fields) ? fields : [];
      const extra = list.map((f) => FIELD[f]).filter(Boolean);
      super(code === "group_failed" && list.length ? list.join(" ") : [ERR[code] || (extra.length ? "" : `操作失败，请稍后重试。（${code}）`), ...extra].filter(Boolean).join(" "));
      // fields: the field names to mark; data: anything else the API sent there (e.g. the possible duplicates).
      this.status = status; this.code = code; this.fields = list; this.data = Array.isArray(fields) ? null : fields || null;
    }
  }
  async function call(path, { method = "GET", body, bg } = {}) {
    const t = await accessToken(bg);
    for (let i = 0; ; i++) {
      const began = Date.now(); let r = null;
      try {
        r = await fetch(CFG.api + path, {
          method, headers: { Authorization: `Bearer ${t}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined,
        });
      } catch { /* no answer: the network, or the gateway turned it away */ }
      if (r?.status === 401) { const cur = store.get(); if (cur && cur.access === t) store.set({ ...cur, exp: 0, refresh: "" }); return signInAgain(bg); }
      const j = r ? await r.json().catch(() => ({})) : {};
      if (r?.ok) return j;
      // Many people at once (12-23): what was turned away before anything ran is asked again, a little later each time.
      // A read may always be repeated; a change only when the gateway itself refused it (then the answer has no `error`).
      const refused = r && !j.error && (r.status === 429 || (r.status === 503 && Date.now() - began < 5000));
      if (i < 4 && (refused || (method === "GET" && (!r || [429, 503].includes(r.status))))) {
        const ms = 700 * 2 ** i * (0.75 + Math.random() * 0.5);
        busy(1); try { await new Promise((ok) => setTimeout(ok, ms)); } finally { busy(-1); }
        continue;
      }
      if (!r) throw new ApiError(0, "offline");
      throw new ApiError(r.status, j.error || (refused ? "sharepoint_busy" : "internal"), j.fields);
    }
  }
  // Shown while a refused request waits for its next try, once the wait is long enough to notice.
  let WAITING = 0; let waitTimer = 0;
  function busy(n) {
    WAITING += n; clearTimeout(waitTimer);
    let bar = document.getElementById("busyBar");
    if (WAITING <= 0) { waitTimer = setTimeout(() => { if (WAITING <= 0) bar?.remove(); }, 400); return; }
    if (!bar) waitTimer = setTimeout(() => { if (WAITING > 0 && !document.getElementById("busyBar")) { bar = el("p", { id: "busyBar", class: "busy-bar", role: "status" }, "访问人数较多，正在重试…"); document.body.append(bar); } }, 900);
  }

  // Memory cache of what the pages read, so going back to a page is instant. It lives only in this tab's memory:
  // nothing goes to sessionStorage or localStorage, and it is gone when the tab closes. A read from the last 15 seconds
  // is used as it is; one from the last 5 minutes is shown at once and read again behind it (the page redraws if it
  // changed and nobody has touched the page yet). Any change (POST, PATCH) empties it. Files are never kept.
  const CACHE = new Map(); const INFLIGHT = new Map();
  const FRESH = 15000; const KEEP = 300000;
  const STALE = new Error("stale");   // thrown into a page that was left before its data came back
  let GEN = 0; let SEQ = 0; let USED = new Set();
  // bg: nobody waits for it. Somebody who does, and finds such a read under way that stopped at the sign-in, asks again.
  function load(path, bg) {
    if (INFLIGHT.has(path)) { const p0 = INFLIGHT.get(path); return bg ? p0 : p0.catch((e) => { if (e.code === "signin") return load(path); throw e; }); }
    const gen = GEN;
    const p = call(path, { bg }).then((j) => { const s = JSON.stringify(j); if (gen === GEN) CACHE.set(path, { at: Date.now(), s }); return s; })
      .finally(() => { if (INFLIGHT.get(path) === p) INFLIGHT.delete(path); });
    INFLIGHT.set(path, p);
    return p;
  }
  const forget = () => { GEN++; CACHE.clear(); INFLIGHT.clear(); };
  async function api(path, { method = "GET", body, form, nocache } = {}) {
    if (method !== "GET" || nocache) {
      if (method !== "GET") forget();
      try { return await call(path, { method, body }); } catch (e) { e.form = form; throw e; } finally { if (method !== "GET") { forget(); refreshHome(); } }
    }
    const seq = SEQ; USED.add(path);
    const hit = CACHE.get(path); const age = hit ? Date.now() - hit.at : Infinity;
    let s;
    if (age < KEEP) { s = hit.s; if (age > FRESH) revalidate(path, s); }
    else { try { s = await load(path); } catch (e) { if (seq !== SEQ) throw STALE; throw e; } }
    if (seq !== SEQ) throw STALE;
    return JSON.parse(s);
  }
  function revalidate(path, old) {
    const seq = SEQ;
    load(path, true).then((s) => { if (s !== old && seq === SEQ && !DIRTY && USED.has(path)) route({ quiet: true }); }).catch(() => {});
  }
  const prefetch = (paths) => paths.forEach((p) => { const h = CACHE.get(p); if (!(h && Date.now() - h.at < FRESH)) load(p, true).catch(() => {}); });
  async function warm(paths) { for (const p of paths) { if (CACHE.has(p) || INFLIGHT.has(p)) continue; await load(p, true).catch(() => {}); } }
  // After a change, the to-do counts in the sidebar are read again.
  let homeTimer = null;
  function refreshHome() {
    clearTimeout(homeTimer);
    homeTimer = setTimeout(() => load("/v1/desk/home", true).then((s) => { HOME = JSON.parse(s); drawShell(); }).catch(() => {}), 1500);
  }

  // ------------------------------------------------------------ shell: sidebar, phone menu
  let HOME = null; let CUR = "home"; let TITLE = "工作台"; let DETAIL = false;
  // The menu (12-23: 20 items became 13, words after 方案设计/AWDPI_工作台_文字和结构修改方案.md). Pages that belong together
  // are the tabs of one item. A tab: key, link, label, who sees it, its English where the dictionary has another. Its number counts the to-dos that link to it.
  const isOpen = (h) => h.roles.open;
  const has = (h, ...caps) => h.roles.open && (h.roles.caps || []).some((c) => caps.some((x) => (x.endsWith(".") ? c.startsWith(x) : c === x)));
  const isStaffIT = (h) => h.roles.it || h.roles.entity.length > 0;
  const directAdd = (h) => h.roles.hr || h.roles.hrPeople || h.roles.it; // others who may add somebody: heads, whose additions HR or IT approves (12-29)
  const mayOnboard = (h) => h.roles.open && (directAdd(h) || (h.roles.adds && h.roles.head));
  const mayGroup = (h) => h.roles.open && (h.roles.unitHead || h.roles.orgAdmin);
  const MENU = [
    { label: "首页", icon: "home", tabs: [["home", "#/", "首页", () => true]] },
    { label: "申请审批", icon: "requests", tabs: [["requests", "#/requests", "发起申请", isOpen], ["requests-todo", "#/requests/todo", "待处理", isOpen], ["requests-done", "#/requests/done", "已处理", isOpen], ["requests-mine", "#/requests/mine", "我发起的", isOpen], ["requests-records", "#/requests/records", "审批记录", (h) => h.roles.open && h.roles.records]] },
    { label: "通讯录", icon: "people", tabs: [["people", "#/people", "成员", isOpen, "Members"], ["org", "#/org", "组织架构", (h) => !h.leaving], ["adds", "#/adds", "内推与添加", (h) => h.roles.open && h.roles.adds]] },
    { label: "机构日程", icon: "calendar", tabs: [["calendar", "#/calendar", "即将开始", isOpen], ["calendar-past", "#/calendar/past", "已结束", isOpen]] },
    { label: "培训材料", icon: "training", tabs: [["training", "#/training", "组织培训", (h) => h.roles.open && h.roles.training], ["training-dept", "#/training/dept", "部门培训", (h) => h.roles.open && h.roles.training], ["training-progress", "#/training/progress", "部门进度", (h) => h.roles.open && h.roles.training && (h.roles.hr || h.roles.hrPeople)]] },
    { label: "月报与 OKR", icon: "report", tabs: [["reports", "#/reports", "月报与 OKR", (h) => h.roles.open && h.roles.reports]] },
    { label: "志愿时长", icon: "hours", tabs: [["hours", "#/hours", "我的时长", isOpen], ["hours-team", "#/hours/team", "部门汇总", (h) => h.roles.open && h.roles.unitHead]] },
    { label: "问卷和报名", icon: "survey", tabs: [["surveys", "#/surveys", "问卷和报名", (h) => h.roles.open && h.roles.surveys]] },
    { label: "投诉建议", icon: "voice", tabs: [["voice", "#/voice", "提交", (h) => h.roles.open && h.roles.voice, "Submit"], ["voice-cases", "#/voice/cases", "处理", (h) => h.roles.open && h.roles.voiceReader, "Cases"]] },
    { label: "个人中心", icon: "me", tabs: [["me", "#/me", "个人信息", isOpen], ["me-info", "#/me/info", "成员信息", isOpen], ["me-job", "#/me/job", "任职", isOpen], ["me-docs", "#/me/docs", "协议与证明", isOpen], ["me-access", "#/me/access", "权限", isOpen], ["me-account", "#/me/account", "账号设置", isOpen]] },
    { label: "人事工作台", icon: "hr", admin: true, href: "/hr/", see: (h) => h.roles.hr || h.roles.hrRecruit || h.roles.hrPeople || h.roles.hrRoster || h.roles.head },
    { label: "负责人交接", icon: "handover", admin: true, tabs: [["handover", "#/handover", "负责人交接", (h) => !!h.roles.handover]] },
    { label: "团队与群组", icon: "groups", admin: true, tabs: [["groups", "#/groups", "项目组", mayGroup], ["groups-lists", "#/groups/lists", "群发邮箱", mayGroup], ["reviews", "#/reviews", "成员复查", (h) => h.roles.open && (h.roles.reviews ?? (h.roles.head || h.roles.it))]] },
    { label: "内容发布", icon: "news", admin: true, tabs: [["news", "#/news", "公告", (h) => h.roles.open && (h.roles.post ?? (h.roles.hr || h.roles.orgAdmin || h.roles.it))], ["publish-board", "#/publish/board", "发文需求", (h) => h.roles.open && h.roles.publish], ["publish-social", "#/publish/social", "社媒数据", (h) => h.roles.open && h.roles.publish]] },
    { label: "文件搜索", icon: "files", admin: true, tabs: [["files", "#/files", "文件搜索", (h) => has(h, "readers")]] },
    { label: "监测评估", icon: "goal", admin: true, tabs: [["review", "#/review", "本期进度", (h) => h.roles.open && h.roles.review], ["review-todo", "#/review/todo", "待审阅", (h) => h.roles.open && h.roles.review], ["review-summary", "#/review/summary", "汇总", (h) => h.roles.open && h.roles.review], ["review-settings", "#/review/settings", "设置", (h) => h.roles.open && h.roles.reviewSet]] },
    { label: "数据概览", icon: "board", admin: true, tabs: [["board", "#/board", "数据概览", (h) => has(h, "dashboard.view")]] },
    { label: "资产管理", icon: "assets", admin: true, tabs: [["assets", "#/assets", "资产管理", (h) => has(h, "assets.")]] },
    { label: "系统管理", icon: "access", admin: true, tabs: [["access", "#/access", "角色与权限", (h) => h.roles.open && h.roles.access], ["tenants", "#/tenants", "Microsoft 365", (h) => h.roles.open && isStaffIT(h)], ["forms", "#/approvals/forms", "审批表单", (h) => h.roles.open && h.roles.orgAdmin], ["audit", "#/audit", "操作日志", (h) => h.roles.open && h.roles.audit]] },
  ];
  const itemOf = (key) => MENU.find((m) => m.tabs?.some((t) => t[0] === key)) || MENU[0];
  const tabsOf = (m) => m.tabs.filter((t) => t[3](HOME));
  const seesTab = (key) => itemOf(key).tabs.find((t) => t[0] === key)?.[3](HOME);
  const todoCount = (hit) => HOME.todos.filter((t) => hit(t.link)).reduce((n, t) => n + (Number(t.n) || 1), 0);
  const badge = (n) => (n ? el("span", { class: "n" }, n) : null);
  const navEl = document.getElementById("nav");
  function drawShell() {
    const link = (m) => {
      const tabs = m.tabs ? tabsOf(m) : null; if (tabs ? !tabs.length : !m.see(HOME)) return null;
      const n = todoCount((l) => (tabs ? tabs.some((t) => t[1] === l || (t[0] === "handover" && l.startsWith(`${t[1]}/`))) : l.startsWith(m.href)));
      return el("a", { href: tabs ? tabs[0][1] : m.href, "data-nav": m.tabs ? m.tabs[0][0] : null }, icon(m.icon), el("span", null, m.label), badge(n));
    };
    const admin = MENU.filter((m) => m.admin).map(link).filter(Boolean);
    navEl.replaceChildren(...[el("div", { class: "nav-group" }, MENU.filter((m) => !m.admin).map(link)), admin.length ? el("div", { class: "nav-group" }, el("p", null, "管理"), admin) : null,
      el("div", { class: "nav-group" }, el("a", { href: SUPPORT, target: "_blank", rel: "noopener" }, icon("it"), el("span", null, "支持中心"), el("span", { class: "ext" }, icon("out"))))].filter(Boolean));
    navEl.hidden = false;
    document.getElementById("who").replaceChildren(el("b", null, HOME.name), el("span", null, HOME.email),
      el("div", { class: "who-actions" }, el("button", { class: "btn small text", type: "button", onclick: switchAccount }, "切换账号"), el("button", { class: "btn small text", type: "button", onclick: logout }, "退出"), langButton()));
    window.AWDPI_I18N?.names(() => api("/v1/desk/names")).catch(() => {});
    setNav(CUR);
    view.querySelector(":scope > .tabs")?.replaceWith(tabBar() || "");
  }
  function setNav(key) {
    CUR = key;
    const item = itemOf(key);
    TITLE = item.label;
    navEl.querySelectorAll("a[data-nav]").forEach((a) => {
      const on = a.dataset.nav === item.tabs[0][0]; a.classList.toggle("on", on);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    document.getElementById("topTitle").textContent = TITLE;
    document.title = `${TITLE} | AWDPI 工作台`;
  }
  // The head of a page that has a menu item: the item's name, the page's main button, and the tabs when there are several.
  const tabBar = () => {
    const item = itemOf(CUR); const tabs = tabsOf(item); if (tabs.length < 2) return null;
    const nav = el("nav", { class: "tabs", "aria-label": item.label }, tabs.map(([k, href, label, , en]) => el("a", { href, class: k === CUR ? "on" : null, "aria-current": k === CUR ? "page" : null }, I18N_EN && en ? en : label, badge(todoCount((l) => l === href)))));
    // On a phone the tabs scroll sideways: the one that is open is brought into view.
    requestAnimationFrame(() => { const on = nav.querySelector(".on"); if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft += on.getBoundingClientRect().right - nav.getBoundingClientRect().right + 1; });
    return nav;
  };
  const top = (...right) => [head(TITLE, ...right), HOME ? tabBar() : null];
  const menuBtn = document.getElementById("menuBtn");
  function closeMenu() {
    if (!document.body.classList.contains("menu-open")) return;
    document.body.classList.remove("menu-open"); menuBtn.setAttribute("aria-expanded", "false");
  }
  menuBtn.addEventListener("click", () => {
    document.body.classList.add("menu-open"); menuBtn.setAttribute("aria-expanded", "true");
    setTimeout(() => document.getElementById("menuClose").focus(), 50);
  });
  document.getElementById("menuClose").addEventListener("click", () => { closeMenu(); menuBtn.focus(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("menu-open")) { closeMenu(); menuBtn.focus(); } });
  document.getElementById("side").addEventListener("click", (e) => { if (e.target.closest("a")) closeMenu(); });
  // Pointing at a menu item starts reading that page.
  const PAGE_DATA = {
    home: ["/v1/desk/home"], me: ["/v1/desk/me"], people: ["/v1/desk/directory"], org: ["/v1/org"], adds: ["/v1/desk/adds"],
    requests: ["/v1/desk/requests", "/v1/desk/requests/options", "/v1/desk/approvals", "/v1/desk/tickets"], reviews: ["/v1/desk/reviews"], tenants: ["/v1/desk/tenants?basic=1", "/v1/desk/tenants"], news: ["/v1/desk/announcements"],
    files: ["/v1/files"], access: ["/v1/access"], calendar: ["/v1/desk/events"], assets: ["/v1/desk/assets"], "requests-records": ["/v1/desk/approval-records"], groups: ["/v1/desk/groups"], board: ["/v1/desk/board"], "publish-board": ["/v1/desk/publish/board?range=all"], "publish-social": ["/v1/desk/publish/social?range=28"], hours: ["/v1/desk/hours"], surveys: ["/v1/desk/surveys"], handover: ["/v1/desk/handovers"], training: ["/v1/desk/training"],
  };
  const hover = (e) => { const a = e.target.closest && e.target.closest("a[data-nav]"); if (a && HOME?.roles.open) prefetch(PAGE_DATA[a.dataset.nav] || []); };
  navEl.addEventListener("mouseover", hover); navEl.addEventListener("focusin", hover); navEl.addEventListener("touchstart", hover, { passive: true });

  function skeleton() {
    const rows = Array.from({ length: 6 }, () => el("div", null, el("span", { class: "sk" }), el("span", { class: "sk" }), el("span", { class: "sk" }), el("span", { class: "sk" })));
    frame(); view.replaceChildren(...(DETAIL ? [head(TITLE)] : top()).filter(Boolean), el("section", { class: "card sk-rows" }, rows));
    view.setAttribute("aria-busy", "true");
  }
  function fail(e) {
    show(DETAIL ? head(TITLE) : top(), el("section", { class: "card error" }, el("h2", null, "页面加载失败"), el("p", null, e.message || String(e)),
      el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: () => { forget(); route(); } }, "重试"), el("a", { class: "btn", href: "#/" }, "返回首页"))));
  }

  // ------------------------------------------------------------ 首页
  // 应用 (12-22): a tile each, icon and name. 「编辑」 opens the same card for editing.
  let MANAGE = false;
  const GROUP_OF = { 应用: "办公", 链接: "机构", 制度: "制度" }; const MANY = 15;
  // Icon and colour of a tile: the built-in ones by key, the others by where they lead.
  const TILE = { outlook: ["mail", "blue"], teams: ["chat", "violet"], teams_uk: ["people", "violet"], teams_own: ["chat", "violet"], onedrive: ["cloud", "blue"], deptfiles: ["files", "amber"] };
  const TILE_BY_URL = [[/^https:\/\/docs\.awdpi\.org/, "doc", "teal"], [/^https:\/\/table\.awdpi\.org/, "table", "green"], [/^https:\/\/vault\.awdpi\.org/, "lock", "ink"],
    [/^https:\/\/awdpi\.org\/verify/, "reviews", "teal"], [/^https:\/\/(www\.)?awdpi\.org\/?((en|zh-cn)\/)?$/, "globe", "coral"]];
  const tileLink = (label, href, ic, tone, out) => el("li", null, el("a", { class: "tile", href, target: out ? "_blank" : null, rel: out ? "noopener" : null }, el("span", { class: `tile-ic c-${tone}` }, icon(ic)), el("b", null, label)));
  const tileBox = (...kids) => el("div", { class: "tile-groups" }, el("section", { class: "wide" }, ...kids));
  function tile(l) {
    const hit = TILE_BY_URL.find(([re]) => re.test(l.url));
    const [ic, tone] = TILE[l.key] || (l.group === "制度" ? ["policy", "amber"] : hit ? hit.slice(1) : l.group === "机构" ? ["globe", "coral"] : ["links", "ink"]);
    return tileLink(l.label, l.url, ic, tone, true);
  }
  function entryCard(h) {
    const body = el("div");
    const xs = Object.values(GROUP_OF).flatMap((g) => h.links.filter((l) => l.group === g));
    const list = () => tileBox(el("ul", { class: "tiles" }, xs.slice(0, MANY).map(tile)),
      xs.length > MANY ? el("details", null, el("summary", null, "更多应用"), el("ul", { class: "tiles" }, xs.slice(MANY).map(tile))) : null);
    const b = h.roles.links ? el("button", { class: "btn small text", type: "button", onclick: () => { MANAGE = !MANAGE; draw(); } }) : null;
    const draw = () => {
      if (b) { b.textContent = MANAGE ? "完成" : "编辑"; b.setAttribute("aria-pressed", String(MANAGE)); }
      if (!MANAGE || !b) return body.replaceChildren(list());
      body.replaceChildren(loading());
      api("/v1/desk/links").then((r) => { if (MANAGE) body.replaceChildren(...manageEntries(r)); }).catch((e) => { if (e !== STALE) body.replaceChildren(el("p", { class: "msg bad" }, e.message)); });
    };
    draw();
    return card(h2("应用", null, b), body);
  }
  function manageEntries(r) {
    const form = (x) => {
      const kind = sel("kind", Object.entries(GROUP_OF), x?.kind || "应用");
      const review = field("复核日期（选填）", el("input", { type: "date", name: "reviewOn", value: x?.reviewOn || "" }), "到期后在首页提醒");
      const draw = () => { review.hidden = kind.value !== "制度"; }; kind.addEventListener("change", draw); draw();
      const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() }, field("名称", el("input", { name: "name", maxlength: 120, value: x?.name || "" })),
        field("链接", el("input", { name: "url", maxlength: 1000, value: x?.url || "", placeholder: "https://" })), field("类型", kind), ...audienceFields(r, x), review,
        field("排序（选填）", el("input", { name: "sort", inputmode: "numeric", value: x?.sort || "" })));
      return editor("/v1/desk/links", f, () => formData(f), x, { status: "已下线", back: "在用", label: "停用", undo: "启用" });
    };
    const mine = r.links.filter((x) => x.edit);
    const row = (x) => {
      const o = opener("编辑", () => form(x));
      return el("li", null, el("div", { class: "l1" }, el("span", null, x.name), x.status === "已下线" ? tag("已下线") : x.reviewOn && x.reviewOn <= r.today ? tag("该复核了") : null, o.b),
        el("div", { class: "l2" }, [GROUP_OF[x.kind], x.forWhom !== "全体" ? `可见范围：${x.forWhom}` : null].filter(Boolean).join(" · ")), o.box);
    };
    const add = opener("新建应用入口", () => form(null), "btn small");
    return [el("div", { class: "actions entries-add" }, add.b), add.box, mine.length ? el("ul", { class: "rows" }, mine.map(row)) : empty("暂无可编辑的应用")];
  }

  const firstName = (n) => (/^[\u0020-\u024f]+$/.test(n) ? n.split(" ")[0] : n);
  const TODO_SHOWN = 5;
  async function pageHome() {
    HOME = await api("/v1/desk/home");
    drawShell();
    const h = HOME; const on = h.roles.open; const n = h.todos.length;
    if (h.leaving) return homeLeaving(h);
    const date = new Date().toLocaleDateString("zh-CN", { timeZone: "Europe/London", month: "long", day: "numeric", weekday: "short" });
    const greet = el("div", { class: "greet" }, head(`你好，${firstName(h.name)}`), el("p", { class: "sub" }, date));
    const quick = on ? el("div", { class: "quick" }, [...(h.forms || []).slice(0, 3).map((f) => [f.name, `#/approvals/new/${f.id}`, formIcon(f.name)[0]]), ["IT 支持", "#/requests/new/it", "it"], ["登记时长", "#/hours/new", "hours"], ["全部申请", "#/requests", null]]
      .map(([label, href, ic]) => el("a", { class: "btn", href }, ic ? icon(ic) : null, label))) : null;
    const row = (t) => el("li", null, el("a", { href: t.link }, el("span", null, t.text), el("span", null, "处理")));
    const todo = on
      ? card(h2("待办", n || null), n ? el("ul", { class: "todo" }, h.todos.slice(0, TODO_SHOWN).map(row)) : empty("暂无待办"),
        n > TODO_SHOWN ? el("details", null, el("summary", null, `查看全部（${n}）`), el("ul", { class: "todo" }, h.todos.slice(TODO_SHOWN).map(row))) : null)
      : card(h2("工作台试运行中"), el("p", null, ERR.desk_not_open), el("p", { class: "muted" }, "IT 支持：", el("a", { href: "mailto:it@hq.awdpi.org" }, "it@hq.awdpi.org")));
    const ann = (a) => el("li", null, el("details", { open: a.pinned }, el("summary", null, a.title, a.pinned ? tag("置顶") : null), el("p", { class: "pre-line" }, a.body)),
      el("div", { class: "l2" }, [a.publishOn, a.author].filter(Boolean).join(" · ")));
    const anns = h.announcements?.length ? card(h2("公告"), el("ul", { class: "rows anns" }, h.announcements.map(ann))) : null;
    const events = h.events?.length ? card(h2("近期日程"), el("ul", { class: "rows" }, h.events.map((x) => el("li", null, el("div", { class: "l1" }, el("a", { href: "#/calendar" }, x.title)), el("div", { class: "l2" }, [eventWhen(x), x.place].filter(Boolean).join(" · ")))))) : null;
    if (location.hash.includes("manage=1") && h.roles.links) { MANAGE = true; history.replaceState(null, "", "#/"); }
    const side = anns || events;
    show(greet, wishCards(h.wishes), quick, el("div", { class: "grid" }, stack(side ? "s8" : "s12", todo, entryCard(h), on ? null : accountCard()), side ? stack("s4", anns, events) : null));
  }

  // ------------------------------------------------------------ 生日和加入周年的祝福 (12-26)
  // The film is drawn by celebrate.js, which is only fetched when there is one to show. Nobody but the person gets any of this.
  let FILM = null; let PLAYER = null;
  const filmCode = () => (FILM ||= new Promise((ok, no) => { document.head.append(el("link", { rel: "stylesheet", href: "/desk/celebrate.css?v=1" }), el("script", { src: "/desk/celebrate.js?v=1", onload: () => ok(window.Celebrate), onerror: () => { FILM = null; no(new Error(ERR.network || "网络异常，请稍后重试。")); } })); }));
  const inEnglish = () => window.AWDPI_I18N?.lang === "en";
  const wishTitle = (w) => (w.kind === "birthday" ? `${w.name}，生日快乐` : `${w.name}，加入 AWDPI ${w.years} 周年`);
  const wishCards = (list) => (list?.length ? el("div", { class: "wishes" }, list.map((x) => {
    const w = { ...x, name: inEnglish() ? x.nameEn : x.name };
    return el("a", { class: `wish w-${w.kind}`, href: `#/wish/${w.kind}` }, el("span", { class: "wish-art", "aria-hidden": "true" }, icon(w.kind === "birthday" ? "cake" : "bloom")),
      el("span", { class: "wish-t" }, el("b", null, wishTitle(w)), el("span", null, w.kind === "birthday" ? "AWDPI 全体同事送你一段动画" : "谢谢你。这里有一段给你的回顾")), el("span", { class: "wish-go" }, "观看"));
  })) : null);
  async function pageWish(kind) {
    const seq = SEQ, box = el("div", { class: "wish-film" }, el("span", { class: "sk sk-sub" }));
    const [d, C] = await Promise.all([api(`/v1/desk/wishes/${kind}`, { nocache: true }), filmCode()]); if (seq !== SEQ) throw STALE;
    const en = inEnglish(), T = (s) => window.AWDPI_I18N?.t(s) || s, portrait = innerWidth < 640, y = d.year || {}; let counts = {};
    if (kind === "anniversary") counts = await fetch("/desk/site-counts.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    // Articles of the twelve months up to the day, by month.
    const from = `${Number(d.on.slice(0, 4)) - 1}${d.on.slice(4, 7)}`, articles = Object.entries(counts.articles || {}).filter(([m]) => m > from && m <= d.on.slice(0, 7)).reduce((n, [, v]) => n + v, 0);
    const data = { name: en ? d.nameEn : d.name, joined: d.joined, today: d.on, unit: T(d.unit || ""), role: T(d.role || ""), hours: d.hours, members: d.members, countries: d.countries,
      year: [{ n: articles, zh: "篇文章发布在官网", en: "articles on our website" }, { n: y.hours, zh: "小时志愿服务", en: "hours volunteered" }, { n: y.joined, zh: "位新同事加入", en: "new colleagues" }] };
    show(back("首页", "#/"), head(kind === "birthday" ? "生日祝福" : "周年回顾"), box, el("p", { class: "muted small" }, "只有你能看到。不想收到，可以在", el("a", { href: "#/me/info" }, "「成员信息」"), "里关闭"));
    const p = await C.mount(box, { kind, lang: en ? "en" : "zh", portrait, data, autoplay: true, words: en ? C.WORDS_EN : null }); if (seq !== SEQ) p.close(); else PLAYER = p;
  }
  // 成员信息: what one wants to get, and the last ones again.
  function wishSection(p) {
    if (!p.wish) return null; const m = msgLine(), box = (k, label) => check(el("input", { type: "checkbox", checked: p.wish.on[k], onchange: (e) => { const i = e.currentTarget; act(i, m, () => api("/v1/desk/me/wishes", { method: "POST", body: { [k]: i.checked } }), { reload: false, ok: "已保存" }); } }), label, "");
    return section("生日和周年祝福", "当天发一封邮件，并在首页显示 7 天。只有你自己能看到", el("div", { class: "form" }, box("birthday", "生日"), box("anniversary", "加入周年")),
      p.wish.watch.length ? el("div", { class: "actions" }, p.wish.watch.map((k) => el("a", { class: "btn small", href: `#/wish/${k}` }, k === "birthday" ? "再看生日祝福" : "再看周年回顾"))) : null, m);
  }
  // 任职: the day somebody joined was optional when people filed their own record. HR agrees to a change.
  function startSection(p) {
    if (!p.wish || p.unconfirmed || p.status === "离任") return null; const j = p.wish.join, m = msgLine(), send = (b, body, ok) => act(b, m, () => api("/v1/desk/me/start-date", { method: "POST", body }), { ok });
    if (j?.status === "待处理") { const b = el("button", { class: "btn small", type: "button", onclick: () => send(b, { cancel: true }, "已撤回") }, "撤回申请"); return el("div", { class: "note" }, `开始日期更正待审批：${j.to}`, el("div", { class: "actions" }, b, m)); }
    const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() }, field("开始日期", el("input", { name: "date", type: "date", max: today(), value: p.startDate || "" }), "你加入 AWDPI 的那天"), field("说明（选填）", el("input", { name: "note", maxlength: 300 })));
    const b = el("button", { class: "btn primary", type: "button", onclick: () => send(b, formData(f), "已提交") }, "提交");
    return [j?.status === "未通过" ? el("p", { class: "note bad" }, `开始日期更正已拒绝：${j.reply || ""}`) : null, el("details", { open: !p.startDate }, el("summary", null, p.startDate ? "更正开始日期" : "填写开始日期"), f, el("p", { class: "muted small" }, "由人力资源与行政部审批，用于证明和周年祝福"), el("div", { class: "actions" }, b, m))];
  }

  // ------------------------------------------------------------ 个人中心
  const section = (title, desc, ...body) => el("section", { class: "set-row" },
    el("div", { class: "set-label" }, el("h2", null, title), desc ? el("p", null, desc) : null), el("div", { class: "card" }, ...body));
  // ------------------------------------------------------------ 法定姓名、NetID (12-18)
  // Legal names are filled once by the person; after that only HR changes them. Before anything is sent the names are
  // shown large with a tick box, because they cannot be taken back.
  const LATIN = /^[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F' .-]*$/;
  const nameErrors = (d, needEn) => {
    const bad = [];
    if (d.legalNameZh !== undefined && (/\d/.test(d.legalNameZh) || /[|<>{}\\;@]/.test(d.legalNameZh))) bad.push("legalNameZh");
    for (const k of ["givenNameEn", "familyNameEn"]) if (d[k] !== undefined && ((needEn && !d[k]) || (d[k] && !LATIN.test(d[k])))) bad.push(k);
    return [...new Set(bad)];
  };
  const enName = (given, family) => `${given || ""} ${family || ""}`.trim();
  function markForms(forms, fields) { for (const f of forms) markBad(f, fields); }
  // The check step: names as they will be kept and printed, a tick box, back and submit. send() makes the request.
  function nameCheck({ zh, given, family }, send, back, okText) {
    const tick = el("input", { type: "checkbox" });
    const m = msgLine();
    const go = el("button", { class: "btn primary", type: "button", onclick: () => {
      if (!tick.checked) return m.say(FIELD.confirmed, true);
      return act(go, m, send, { ok: okText });
    } }, "提交");
    return el("div", { class: "name-check" },
      el("p", { class: "note" }, "提交后不可自行修改，请与证件核对"),
      el("dl", { class: "kv names" }, [["中文法定姓名", zh || "未填写"], ["英文名", given], ["英文姓", family], ["英文全名", enName(given, family)]]
        .filter(([, v]) => v).flatMap(([k, v]) => [el("dt", null, k), el("dd", null, v)])),
      check(tick, "以上姓名与证件一致"),
      el("div", { class: "actions" }, go, el("button", { class: "btn", type: "button", onclick: back }, "上一步"), m));
  }

  // ------------------------------------------------------------ 所在地、电话 (12-18)
  // Both are picked, not typed: country and city from lists you can search (GeoNames), the phone as country + mobile
  // number checked against that country's rules (Google libphonenumber). Saved as "City, 国家" and "+<code><number>".
  // The data sits next to this page (/desk/data/) and is read once per tab.
  const DATA = {};
  const getJson = (path) => (DATA[path] ??= fetch(path).then((r) => { if (!r.ok) throw new Error("data"); return r.json(); }).catch((e) => { delete DATA[path]; throw e; }));
  // In English, the Chinese names of countries and cities read as their English ones (12-22).
  const I18N_EN = window.AWDPI_I18N?.lang === "en";
  const countries = () => getJson("/desk/data/countries.json?v=1").then((list) => { if (I18N_EN) window.AWDPI_I18N.add(Object.fromEntries(list.filter((x) => x.zh && x.en).map((x) => [x.zh, x.en]))); return list; });
  const cities = (c) => getJson(`/desk/data/cities/${c}.json?v=1`).then((list) => { if (I18N_EN) window.AWDPI_I18N.add(Object.fromEntries(list.filter((x) => x[1]).map((x) => [x[1], x[0]]))); return list; });
  const reCache = new Map();
  const mobileOk = (x, n) => { if (!reCache.has(x.c)) reCache.set(x.c, new RegExp(`^(?:${x.re})$`)); return x.len.includes(n.length) && reCache.get(x.c).test(n); };
  const norm = (t) => t.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

  // A search box with a list under it (combobox). search(q) gives [{ v, label, hint }]; the chosen v goes into a hidden
  // input named `name` when there is one. Arrow keys move, Enter picks, Esc closes.
  let pickN = 0;
  function picker({ name, label, placeholder, search, value = "", text = "", onPick }) {
    const id = `pk${++pickN}`;
    const hidden = name ? el("input", { type: "hidden", name, value }) : null;
    const input = el("input", { type: "text", role: "combobox", "aria-label": label, "aria-autocomplete": "list", "aria-expanded": "false",
      "aria-controls": `${id}l`, autocomplete: "off", spellcheck: "false", placeholder, value: text });
    const list = el("ul", { class: "pick-list", role: "listbox", id: `${id}l`, "aria-label": label, hidden: true });
    let items = []; let active = -1; let shown = text; let seq = 0; let loading = false; let enterLater = false;
    const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
    const mark = () => {
      [...list.children].forEach((li, i) => li.setAttribute("aria-selected", String(i === active)));
      if (active >= 0) { input.setAttribute("aria-activedescendant", `${id}o${active}`); list.children[active]?.scrollIntoView({ block: "nearest" }); }
    };
    const choose = (i) => {
      const it = items[i]; if (!it) return;
      if (hidden) hidden.value = it.v;
      input.value = shown = it.text || it.label; input.classList.remove("bad-field"); close(); onPick?.(it);
    };
    const draw = async () => {
      const n = ++seq; let found; loading = true;
      try { found = await search(input.value.trim()); } catch { found = null; }
      if (n !== seq) return;
      loading = false;
      if (document.activeElement !== input) return;
      items = found || []; active = items.length ? 0 : -1;
      list.replaceChildren(...(found === null ? [el("li", { class: "none" }, "列表加载失败，请刷新页面")]
        : items.length ? items.map((it, i) => el("li", { id: `${id}o${i}`, role: "option", onmousedown: (e) => { e.preventDefault(); choose(i); } },
          el("span", null, it.label), it.hint ? el("small", null, it.hint) : null))
          : [el("li", { class: "none" }, "未找到结果")]));
      list.hidden = false; input.setAttribute("aria-expanded", "true"); mark();
      if (enterLater) { enterLater = false; if (items.length) choose(0); }
    };
    input.addEventListener("focus", draw);
    input.addEventListener("input", () => { if (hidden) hidden.value = ""; shown = ""; enterLater = false; draw(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (list.hidden) return draw(); if (items.length) { active = (active + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length; mark(); } }
      else if (e.key === "Enter") {
        if (loading) { e.preventDefault(); enterLater = true; } // Enter before the list arrived: take its first line
        else if (!list.hidden && active >= 0) { e.preventDefault(); choose(active); }
      }
      else if (e.key === "Escape") close();
    });
    input.addEventListener("blur", () => {
      close();
      if (input.value === shown) return;
      const i = items.findIndex((it) => (it.text || it.label) === input.value.trim()); // typed it exactly: take it
      if (i >= 0) return choose(i);
      input.value = ""; shown = ""; if (hidden) hidden.value = ""; onPick?.(null);
    });
    return { el: el("div", { class: "pick" }, hidden, input, list), input, hidden,
      set(v, t) { if (hidden) hidden.value = v; input.value = shown = t; }, disable(b) { input.disabled = b; } };
  }
  const group = (label, body, hint, cls) => el("div", { class: `field${cls ? " " + cls : ""}`, role: "group", "aria-label": label }, el("span", null, label), body, hint || null);

  const countryHits = (C, q, phone) => {
    const n = norm(q).replace(/^\+/, "");
    const hits = C.filter((x) => (!phone || x.cc) && (!n || x.zh.includes(q) || norm(x.en).includes(n) || x.c.toLowerCase() === n || (phone && x.cc && x.cc.startsWith(n))));
    return hits.slice(0, 60).map((x) => ({ v: x.c, x, label: phone ? `${x.zh} +${x.cc}` : x.zh, text: phone ? `${x.zh} +${x.cc}` : x.zh, hint: x.en }));
  };
  // "City, 国家" → { country, city } (the city is checked once its list is read); null for an old free-text value.
  const splitLoc = (v, C) => { const s = String(v || ""); const i = s.lastIndexOf(", "); const x = i > 0 && C.find((y) => y.zh === s.slice(i + 2)); return x ? { x, city: s.slice(0, i) } : null; };

  function locationField(current, C) {
    const hidden = el("input", { type: "hidden", name: "location", value: current || "" });
    const old = current && splitLoc(current, C);
    let country = old ? old.x : null;
    const city = picker({ label: "城市", placeholder: "城市", search: async (q) => {
      if (!country) return [];
      const list = await cities(country.c); const n = norm(q); const out = [];
      for (const [name, alias = ""] of list) {
        if (!n) { out.push({ v: name, label: name }); } else if (norm(name).includes(n)) out.push({ v: name, label: name });
        else { const a = alias.split("|").find((y) => y.includes(q) || norm(y).includes(n)); if (a) out.push({ v: name, label: name, hint: a }); }
        if (out.length >= 60) break;
      }
      return out;
    }, onPick: (it) => { hidden.value = it ? `${it.v}, ${country.zh}` : country ? "?" : ""; } });
    const ctry = picker({ label: "国家或地区", placeholder: "国家或地区", search: async (q) => countryHits(C, q, false), onPick: (it) => {
      country = it ? it.x : null; city.set("", ""); hidden.value = country ? "?" : ""; city.disable(!country);
      if (country) setTimeout(() => city.input.focus(), 0);
    } });
    if (old) { ctry.set(old.x.c, old.x.zh); city.set(old.city, old.city); } else city.disable(true);
    const hint = current && !old ? el("small", null, `原内容「${current}」格式有误，请重新选择`) : el("small", null, "未列出时请选择最近的城市。数据来源：GeoNames（CC BY 4.0）");
    return group("所在地（选填）", el("div", { class: "pair" }, hidden, ctry.el, city.el), hint, "wide");
  }

  // Phones: up to MAX_PHONES numbers (12-24), one row each; saved in one text, joined with 「；」. "?" stands for a row that
  // is not right yet, so the form does not send it.
  const MAX_PHONES = 5;
  function phoneField(current, C) {
    const hidden = el("input", { type: "hidden", name: "phone", value: current || "" });
    const rows = []; const list = el("div", { class: "phone-rows" });
    const sum = () => { const v = rows.map((r) => r.value).filter(Boolean); hidden.value = v.includes("?") ? "?" : [...new Set(v)].join("；"); };
    const sync = () => { add.hidden = rows.length >= MAX_PHONES; rows.forEach((r) => { r.gone.hidden = rows.length < 2; }); };
    const row = (v, focus) => {
      const r = phoneRow(v, C, sum); rows.push(r);
      r.gone = el("button", { class: "btn small", type: "button", "aria-label": "移除手机号", onclick: () => { rows.splice(rows.indexOf(r), 1); r.el.remove(); sum(); sync(); add.focus(); } }, "移除");
      r.line.append(r.gone); list.append(r.el); sync(); if (focus) r.first.focus();
    };
    const add = el("button", { class: "btn small", type: "button", onclick: () => row("", true) }, "添加手机号");
    const old = String(current || "").split("；").map((x) => x.trim()).filter(Boolean);
    (old.length ? old : [""]).forEach((v) => row(v)); // hidden keeps the saved text until something changes
    return group("手机（选填）", el("div", { class: "phones" }, hidden, list, add), null, "wide");
  }
  // One number: country (its calling code) + the mobile number. A leading trunk 0 (UK 07…) or the code typed again is
  // dropped. value: "" (empty), "+…" (valid), "?" (wrong, with the reason under it) or an old text nobody touched.
  function phoneRow(current, C, changed) {
    const out = { value: current || "" };
    const note = el("small", null, "");
    let x = null;
    const num = el("input", { type: "tel", inputmode: "tel", autocomplete: "tel-national", "aria-label": "手机号", placeholder: "手机号", maxlength: 20 });
    const parse = (e164) => { const d = String(e164 || "").replace(/^\+/, ""); if (!/^\d{6,15}$/.test(d)) return null;
      for (const y of C) if (y.cc && d.startsWith(y.cc) && mobileOk(y, d.slice(y.cc.length))) return { y, n: d.slice(y.cc.length) }; return null; };
    const old = parse(current);
    const code = picker({ label: "国家或地区（国家号）", placeholder: "国家或地区", search: async (q) => countryHits(C, q, true), onPick: (it) => { x = it ? it.x : null; update(true); if (x) setTimeout(() => num.focus(), 0); } });
    if (old) { x = old.y; code.set(x.c, `${x.zh} +${x.cc}`); num.value = old.n; }
    const want = (y) => `${y.zh}手机号为 ${y.len.join(" 或 ")} 位${y.np ? `（不含开头的 ${y.np}）` : ""}`;
    // → { v } or { err }
    const read = () => {
      let d = num.value.replace(/[\s\-().]/g, "");
      if (!d) return { v: "" };
      if (d.startsWith("00")) d = `+${d.slice(2)}`;
      if (d.startsWith("+")) { const p = parse(d); return p ? { v: `+${p.y.cc}${p.n}`, y: p.y } : { err: "手机号格式有误" }; }
      if (!x) return { err: "请先选择国家或地区" };
      if (!/^\d+$/.test(d)) return { err: "手机号只能包含数字" };
      let n = d;
      if (!mobileOk(x, n) && x.np && n.startsWith(x.np) && mobileOk(x, n.slice(x.np.length))) n = n.slice(x.np.length);
      if (!mobileOk(x, n) && n.startsWith(x.cc) && mobileOk(x, n.slice(x.cc.length))) n = n.slice(x.cc.length);
      if (mobileOk(x, n)) return { v: `+${x.cc}${n}`, y: x };
      if (x.np && n.startsWith(x.np)) n = n.slice(x.np.length);
      return { err: x.len.includes(n.length) ? `与${x.zh}手机号格式不符` : `${want(x)}，当前 ${n.length} 位`, short: n.length < Math.max(...x.len) };
    };
    // While typing a number that is still too short, only say how long it should be; the red line comes on leaving the box.
    const update = (live) => {
      const r = read();
      if (r.err) { out.value = "?"; const soft = live && r.short && x; note.textContent = soft ? want(x) : r.err; note.className = soft ? "" : "err"; }
      else { out.value = r.v; note.className = ""; note.textContent = r.v || (x ? want(x) : ""); }
      if (live !== null) changed();
    };
    num.addEventListener("input", () => { num.classList.remove("bad-field"); update(true); });
    num.addEventListener("blur", () => update(false));
    // An old free-text number that fits no rule stays as it is until the person changes it.
    if (current && !old) { num.value = current; note.textContent = `原内容「${current}」格式有误，请重新填写`; }
    else if (old) update(null);
    out.line = el("div", { class: "pair phone" }, code.el, num); out.first = code.input;
    out.el = el("div", { class: "phone-row" }, out.line, note);
    return out;
  }
  // Before sending: "?" marks a country picked without a city, or a phone number that does not fit.
  const contactErrors = (d) => [d.location === "?" ? "location" : null, d.phone === "?" ? "phone" : null].filter(Boolean);

  // ------------------------------------------------------------ 成员信息 (12-26)
  // The questions applicants answer on the website, for people already here; the rules are the backend's memberPart
  // (tools/hr-desk/src/person.mjs). Seen by the person and HR only. Used by 个人中心 → 成员信息 and by filing a record.
  const OCC_JOB = ["在职", "自由职业"];
  function infoFields(a = {}) {
    const occ = sel("occupation", [["", "请选择"], "学生", ["在职", "在职工作"], "自由职业", "求职中", "其他"], a.occupation);
    const job = field("职业", el("input", { name: "profession", maxlength: 50, value: a.profession || "", placeholder: "如：律师、市场、教师" }));
    const employer = field("工作单位", el("input", { name: "employer", maxlength: 120, value: a.employer || "" }));
    const years = field("工作年限（年）", el("input", { name: "workYears", type: "number", min: 0, max: 60, step: 0.5, value: a.workYears ?? "" }));
    const sync = () => { job.hidden = !OCC_JOB.includes(occ.value); employer.hidden = occ.value !== "在职"; years.hidden = !occ.value || occ.value === "学生"; };
    occ.addEventListener("change", sync); sync();
    const lastYear = new Date().getFullYear() - 18;
    const personal = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
      field("出生日期", el("input", { name: "birthDate", type: "date", min: "1920-01-01", max: `${lastYear}${today().slice(4)}`, value: a.birthDate || "" }), "用于志愿者福利"),
      field("性别", sel("gender", [["", "请选择"], "女", "男", "非二元或其他", "不便透露"], a.gender)),
      wide("籍贯（选填）", el("input", { name: "hometown", maxlength: 100, value: a.hometown || "", placeholder: "如：中国安徽" })));
    const work = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
      field("最高学历（包括在读）", sel("degree", [["", "请选择"], "高中及以下", "专科", "本科", "硕士", "博士", "其他"], a.degree)),
      field("入学年份", el("input", { name: "enrolYear", inputmode: "numeric", maxlength: 4, value: a.enrolYear || "", placeholder: "如：2019" })),
      field("学校", el("input", { name: "school", maxlength: 120, value: a.school || "" })),
      field("专业", el("input", { name: "major", maxlength: 120, value: a.major || "" })),
      field("目前身份", occ), job, employer, years);
    const time = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
      field("每周可投入时间（小时）", el("input", { name: "weeklyHours", type: "number", min: 1, max: 80, step: 1, value: a.weeklyHours ?? "" })),
      field("计划服务时长（月）", el("input", { name: "commitMonths", type: "number", min: 1, max: 120, step: 1, value: a.commitMonths ?? "" }), "从现在起"),
      wide("过往参与和贡献（选填）", el("textarea", { name: "pastWork", rows: 3, maxlength: 2000 }, a.pastWork || "")),
      wide("作品集链接（选填）", el("input", { name: "portfolio", type: "url", maxlength: 245, value: a.portfolio || "", placeholder: "https://" })));
    const forms = [personal, work, time];
    const value = () => { const d = Object.assign({}, ...forms.map(formData)); if (!OCC_JOB.includes(d.occupation)) d.profession = ""; if (d.occupation !== "在职") d.employer = ""; if (d.occupation === "学生") d.workYears = "0"; return d; };
    // The backend decides; this only saves a round trip for what is plainly missing.
    const errors = (d) => [...["gender", "birthDate", "degree", "school", "major", "occupation", "weeklyHours", "commitMonths"].filter((k) => !d[k]), /^(19|20)\d{2}$/.test(d.enrolYear) ? null : "enrolYear",
      OCC_JOB.includes(d.occupation) && !d.profession ? "profession" : null, d.occupation === "在职" && !d.employer ? "employer" : null, d.occupation && d.workYears === "" ? "workYears" : null].filter(Boolean);
    return { forms, value, errors, parts: [section("个人情况", "仅本人和人力资源与行政部可见", personal), section("学习和工作", null, work), section("时间和经历", null, time)] };
  }
  async function meInfo(p, pending) {
    const r = await api("/v1/desk/me/info", { nocache: true });
    const F = infoFields(r.answers); const m = msgLine(); const cm = msgLine(); for (const f of F.forms) f.dataset.keep = "1";
    const save = el("button", { class: "btn primary", type: "button", onclick: () => {
      const d = F.value(); const bad = F.errors(d);
      markForms(F.forms, bad);
      if (bad.length) return m.say(bad.map((k) => FIELD[k]).filter(Boolean).join(" "), true);
      return act(save, m, () => api("/v1/desk/me/info", { method: "POST", body: d }).catch((e) => { markForms(F.forms, e.fields); throw e; }), { saves: F.forms, ok: (x) => (x.changed ? "已保存" : "没有修改内容") });
    } }, "保存");
    const pick = el("input", { type: "file", accept: ".pdf,.docx", "aria-label": "简历" });
    const send = el("button", { class: "btn", type: "button", onclick: () => {
      const f = pick.files[0];
      if (!f) return cm.say("请先选择文件", true);
      return act(send, cm, async () => api("/v1/desk/me/info/cv", { method: "POST", body: { file: await readUpload(f) } }), { ok: "已上传" });
    } }, r.hasCv ? "更换简历" : "上传简历");
    show(top(), pending, r.pending ? el("p", { class: "note" }, "请补填以下信息") : null, ...F.parts,
      el("div", { class: "actions end" }, r.filledAt ? el("span", { class: "muted small" }, `更新于 ${fmtTime(r.updatedAt || r.filledAt)}`) : null, save, m),
      section("简历（选填）", "PDF 或 Word，不超过 4 MB", r.hasCv ? el("div", { class: "actions" }, fileBtn("查看简历", "/v1/desk/me/info/cv")) : null, el("div", { class: "actions" }, pick, send, cm)), wishSection(p));
  }

  // No record yet: someone with an AWDPI work account files their own (HR approves it).
  function pageMeCreate(r, C) {
    const s = r.suggest || {};
    const fa = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
      wide("中文法定姓名（选填）", el("input", { name: "legalNameZh", maxlength: 40 })),
      field("英文名（Given name）", el("input", { name: "givenNameEn", maxlength: 60, value: s.given || "", autocomplete: "given-name", placeholder: "Zihan" })),
      field("英文姓（Family name）", el("input", { name: "familyNameEn", maxlength: 60, value: s.family || "", autocomplete: "family-name", placeholder: "Liang" })));
    // The role comes from the unit's roles in 岗位清单 (sent by id); units without any are not offered.
    const roleSel = sel("role", [["", "请先选择部门"]]); roleSel.disabled = true;
    const deptSel = sel("deptId", [["", "请选择"], ...r.units.map((u) => [u.id, u.label])]);
    deptSel.addEventListener("change", () => {
      const u = r.units.find((y) => y.id === deptSel.value); const roles = u?.roles || [];
      roleSel.replaceChildren(...(roles.length === 1 ? [] : [el("option", { value: "" }, roles.length ? "请选择" : "请先选择部门")]), ...roles.map((x) => el("option", { value: x.id }, x.name)));
      roleSel.disabled = !roles.length;
    });
    const posts = AWDPIRoles.posts(el, { units: r.units.map((u) => ({ id: u.id, name: u.label })), rolesOf: (id) => r.units.find((u) => u.id === id)?.roles });
    const fb = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
      field("部门", deptSel, "列表中没有时，请联系人力资源与行政部"),
      field("岗位", roleSel, "有多个岗位时，这里选主岗"),
      posts.el,
      field("开始日期（选填）", el("input", { name: "startDate", type: "date", max: today() })));
    const fc = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
      field("常用名（选填）", el("input", { name: "preferredName", maxlength: 60 })),
      field("微信（选填）", el("input", { name: "wechat", maxlength: 60 })),
      locationField("", C),
      phoneField("", C));
    const F = infoFields();
    const forms = [fa, fb, fc, ...F.forms];
    const m = msgLine();
    const page = [
      top(), el("p", { class: "sub" }, "填写后由人力资源与行政部审批"),
      section("账号", null, kv([["登录邮箱", r.email], ["账号地区", r.tenant]])),
      section("法定姓名", "与证件一致，提交后不可自行修改", fa),
      section("任职信息", null, fb),
      section("联系方式", null, fc),
      ...F.parts,
    ];
    let next;
    const back = () => { show(...page, el("div", { class: "actions end" }, next, m)); };
    next = el("button", { class: "btn primary", type: "button", onclick: () => {
      const d = Object.assign({}, ...forms.map(formData));
      const bad = nameErrors(d, true);
      if (!d.deptId) bad.push("deptId");
      if (!d.role) bad.push("role");
      if (!posts.check(d.role)) bad.push("extra");
      const inf = F.value();
      bad.push(...contactErrors(d), ...F.errors(inf));
      markForms(forms, bad); posts.check(d.role); // marks its own rows, after the form's marks are cleared
      if (bad.length) return m.say(bad.map((f) => FIELD[f]).filter(Boolean).join(" ") || ERR.invalid, true);
      m.say("");
      show(top(), card(h2("核对法定姓名"),
        nameCheck({ zh: d.legalNameZh, given: d.givenNameEn, family: d.familyNameEn },
          () => api("/v1/desk/me/profile", { method: "POST", body: { ...d, roleId: d.role, role: undefined, extra: posts.value(), info: inf, confirmed: true } }).catch((e) => { markForms(forms, e.fields); throw e; }),
          back, (x) => `已提交，待人力资源与行政部审批。你的 NetID：${x.netId}`)));
    } }, "下一步");
    back();
  }

  // Legal names and NetID for someone with a record: fill what is still empty (once), or ask HR to correct them.
  function identitySection(p) {
    const box = el("div");
    const missing = { legalNameZh: !p.legalNameZh, givenNameEn: !p.givenNameEn, familyNameEn: !p.familyNameEn };
    const facts = kv([["中文法定姓名", p.legalNameZh || "未填写"], ["英文名", p.givenNameEn || "未填写"], ["英文姓", p.familyNameEn || "未填写"],
      ["NetID", p.netId ? el("b", null, p.netId) : "填写英文姓名后生成"], ["登录邮箱", p.workAccount]], "cols2");
    const done = () => section("姓名", "用于协议和证明", box);
    const fix = p.nameFix;
    let body;
    if (missing.givenNameEn || missing.familyNameEn || (missing.legalNameZh && !p.givenNameEn)) {
      const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
        missing.legalNameZh ? wide("中文法定姓名（选填）", el("input", { name: "legalNameZh", maxlength: 40 })) : null,
        missing.givenNameEn ? field("英文名（Given name）", el("input", { name: "givenNameEn", maxlength: 60, autocomplete: "given-name" }), "与护照一致") : null,
        missing.familyNameEn ? field("英文姓（Family name）", el("input", { name: "familyNameEn", maxlength: 60, autocomplete: "family-name" }), "与护照一致") : null);
      const m = msgLine();
      const draw = () => box.replaceChildren(facts, el("h3", null, "填写法定姓名"), f, el("div", { class: "actions" }, nb, m));
      const nb = el("button", { class: "btn primary", type: "button", onclick: () => {
        const d = formData(f);
        const bad = nameErrors(d, missing.givenNameEn || missing.familyNameEn ? !!(d.givenNameEn || d.familyNameEn) : false);
        if (missing.givenNameEn && missing.familyNameEn && !!d.givenNameEn !== !!d.familyNameEn && !bad.length) bad.push(d.givenNameEn ? "familyNameEn" : "givenNameEn");
        markBad(f, bad);
        if (bad.length) return m.say(bad.map((k) => FIELD[k]).filter(Boolean).join(" ") || ERR.invalid, true);
        if (!Object.values(d).some(Boolean)) return m.say("请至少填写一项。", true);
        box.replaceChildren(nameCheck({ zh: d.legalNameZh || p.legalNameZh, given: d.givenNameEn || p.givenNameEn, family: d.familyNameEn || p.familyNameEn },
          () => api("/v1/desk/me/names", { method: "POST", body: { ...d, confirmed: true } }), draw,
          (x) => (x.netId && !p.netId ? `已保存。你的 NetID：${x.netId}` : "已保存")));
      } }, "下一步");
      draw();
      return done();
    }
    if (fix && fix.status === "待处理") {
      const m = msgLine();
      const wb = el("button", { class: "btn small", type: "button", onclick: () => act(wb, m, () => api("/v1/desk/me/name-fix", { method: "POST", body: { cancel: true } }), { ok: "已撤回" }) }, "撤回申请");
      body = el("div", { class: "note" }, `更正申请待审批：${[fix.zh || p.legalNameZh, enName(fix.given || p.givenNameEn, fix.family || p.familyNameEn)].filter(Boolean).join(" / ")}`,
        el("div", { class: "actions" }, wb, m));
    } else {
      const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
        wide("中文法定姓名（选填）", el("input", { name: "legalNameZh", maxlength: 40, value: p.legalNameZh })),
        field("英文名（Given name）", el("input", { name: "givenNameEn", maxlength: 60, value: p.givenNameEn })),
        field("英文姓（Family name）", el("input", { name: "familyNameEn", maxlength: 60, value: p.familyNameEn })),
        wide("原因", el("textarea", { name: "reason", rows: 2, maxlength: 500 }), "可能需要提供证件"));
      const m = msgLine();
      const b = el("button", { class: "btn primary", type: "button", onclick: () => act(b, m, () => api("/v1/desk/me/name-fix", { method: "POST", body: formData(f), form: f }), { ok: "已提交" }) }, "提交");
      body = [fix && fix.status === "未通过" ? el("p", { class: "note bad" }, `更正申请已拒绝：${fix.note || ""}`) : null,
        el("details", null, el("summary", null, "申请更正"), f, el("div", { class: "actions" }, b, m))];
    }
    box.replaceChildren(facts, ...[body].flat().filter(Boolean));
    return done();
  }

  // ------------------------------------------------------------ language (12-22)
  // The pages switch at once (i18n.js); the person's Microsoft account and Outline follow through the backend.
  const LANG_SWITCH = (to) => api("/v1/desk/me/language", { method: "POST", body: { lang: to } });
  const langButton = () => window.AWDPI_I18N ? window.AWDPI_I18N.button(LANG_SWITCH, "btn small text") : null;
  // Microsoft's own pages for the account: password, two-step verification.
  const accountButtons = () => el("div", { class: "actions" }, (HOME?.accountLinks || []).map((l) => el("a", { class: "btn", href: l.url, target: "_blank", rel: "noopener" }, l.label, icon("out"))));
  const accountCard = () => card(h2("登录与安全"), accountButtons());
  function langSection() {
    const I = window.AWDPI_I18N; if (!I) return null;
    const en = I.lang === "en";
    const r = I.lastResult();
    const ms = r && r.r && r.r.microsoft ? Object.values(r.r.microsoft) : null;
    const bad = r ? [ms && ms.some((v) => v === "set" || v === "same") ? null : "Microsoft 账号", r.r && r.r.docs === "queued" ? null : "文档"].filter(Boolean) : [];
    const step = (where, how, name) => el("li", null, el("b", null, where), how, name ? el("b", { translate: "no" }, name) : null);
    const zh = "简体中文";
    return section("语言", "同时更新 Microsoft 账号和文档的语言",
      kv([["当前语言", el("b", { translate: "no" }, en ? "English" : "中文")]]),
      r ? el("p", { class: "note" }, bad.length ? `以下项目未更新，请联系 IT：${bad.join("、")}` : "已切换，Outlook 和 Office 约 30 分钟后更新") : null,
      el("div", { class: "actions" }, I.button(LANG_SWITCH, "btn")),
      el("details", null, el("summary", null, "Teams 和表格需单独设置"),
        el("ul", { class: "plain" },
          step("Teams 电脑版：", "设置 → 常规 → 应用语言，保存后重启", null),
          step("Teams 网页版：", "右上角“…” → 设置 → 常规 → 语言，选择 ", en ? "English" : "中文（简体）"),
          step("Teams 手机版：", "设置 → 常规 → 应用语言", null),
          step("表格：", "左下角头像 → 设置 → 语言，选择 ", en ? "English" : zh))));
  }

  // 个人中心: five tabs over one record.
  async function pageMe(sub) {
    if (sub === "account") return show(top(), section("登录与安全", null, accountButtons()), langSection());
    if (sub === "access") return show(top(), myAccessSection());
    const seq = SEQ, [r, C] = await Promise.all([api("/v1/desk/me"), sub && sub !== "info" ? [] : countries().catch(() => [])]);
    if (seq !== SEQ) throw STALE;
    const p = r.person;
    if (!p) {
      if (r.canCreate && (!sub || sub === "info")) return pageMeCreate(r, C);
      return show(top(), r.canCreate ? card(null, empty("填写人员档案后可用"), el("div", { class: "actions" }, el("a", { class: "btn primary", href: "#/me" }, "填写人员档案")))
        : card(h2(r.rejected ? "人员档案未通过" : "暂无人员档案"),
          el("p", null, r.rejected ? "如需了解原因，请联系人力资源与行政部。" : "有 AWDPI 工作账号时，请切换到该账号填写；使用个人邮箱时，请联系人力资源与行政部建立。"),
          el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: switchAccount }, "切换账号"), helpLink("cannot-sign-in", "登录说明"))));
    }
    const pending = p.unconfirmed ? el("p", { class: "note" }, "人员档案待人力资源与行政部审批") : null;
    if (sub === "info") return meInfo(p, pending);
    if (sub === "job") return meJob(r, p, pending);
    if (sub === "docs") return meDocs(r, p, pending);

    const cf = el("form", { class: "form", "data-keep": "1", onsubmit: (e) => e.preventDefault() },
      field("常用名（选填）", el("input", { name: "preferredName", value: p.preferredName, maxlength: 60 })),
      field("微信（选填）", el("input", { name: "wechat", value: p.wechat, maxlength: 60 })),
      locationField(p.location, C),
      phoneField(p.phone, C),
      wide("紧急联系人（选填）", el("input", { name: "emergencyContact", value: p.emergencyContact, maxlength: 200, placeholder: "姓名、关系、电话" }), "仅人力资源与行政部可见"));
    const cm = msgLine();
    const cb = el("button", { class: "btn primary", type: "button", onclick: () => {
      const d = formData(cf);
      // An old value nobody touched may stay as it was; a changed one must be complete.
      const bad = contactErrors(d).filter((k) => d[k] !== (p[k] || ""));
      markBad(cf, bad);
      if (bad.length) return cm.say(bad.map((k) => FIELD[k]).join(" "), true);
      return act(cb, cm, () => api("/v1/desk/me", { method: "PATCH", body: d, form: cf }), { reload: false, saves: cf, ok: "已保存" });
    } }, "保存");
    const contact = section("联系方式", null, cf, el("div", { class: "actions" }, cb, cm));

    const em = msgLine();
    const emailIn = el("input", { name: "email", type: "email", placeholder: "新邮箱", maxlength: 200, autocomplete: "email", "aria-label": "新邮箱" });
    const codeIn = el("input", { name: "code", inputmode: "numeric", maxlength: 6, placeholder: "6 位验证码", "aria-label": "验证码" });
    const codeRow = el("div", { class: "actions", hidden: !p.emailChange }, codeIn,
      el("button", { class: "btn primary", type: "button", onclick: (e) => act(e.currentTarget, em, () => api("/v1/desk/me/email/verify", { method: "POST", body: { code: codeIn.value } }), { ok: "已更新" }) }, "验证"));
    const sendBtn = el("button", { class: "btn", type: "button", onclick: () => act(sendBtn, em, async () => { const x = await api("/v1/desk/me/email", { method: "POST", body: { email: emailIn.value } }); codeRow.hidden = false; return x; }, { reload: false, ok: (x) => `验证码已发送至 ${x.to}，15 分钟内有效` }) }, "发送验证码");
    const email = section("个人邮箱", "用于接收通知",
      kv([["当前邮箱", p.personalEmail || "未设置"]]), el("div", { class: "actions" }, emailIn, sendBtn),
      p.emailChange ? el("p", { class: "muted small" }, `验证码已发送至 ${p.emailChange.to}`) : null, codeRow, em);

    show(top(), pending, identitySection(p), contact, email);
  }

  // 校友会 (12-27): asked in the 离任 form, or in a card of its own while that leave is open. x: GET /v1/desk/me/alumni.
  function alumniFields(x, asked) {
    const months = (to) => { if (!x.start || !to || to < x.start) return 0; const [a, b, c] = x.start.split("-").map(Number), [d, e, f] = to.split("-").map(Number); return Math.max(0, (d - a) * 12 + e - b - (f < c ? 1 : 0)); };
    const email = el("input", { type: "email", maxlength: 254, value: asked?.email || x.email || "", autocomplete: "email" });
    const agree = el("input", { type: "checkbox" }), box = el("input", { type: "checkbox", checked: !!asked?.mailbox }), boxAgree = el("input", { type: "checkbox" });
    const stand = el("p", { class: "muted small wide" }), boxText = check(boxAgree, "同意将姓名和联系邮箱提供给 AWDPI 美国主体及 Google，用于开设校友邮箱，并遵守使用规定", "wide");
    const sync = (on) => {
      const m = months(on), ok = x.hours >= x.minHours || m >= x.minMonths; boxText.hidden = !box.checked;
      stand.textContent = `已确认时长 ${x.hours} 小时，到生效日期服务满 ${m} 个月。${ok ? "符合时长条件" : `条件为满 ${x.minHours} 小时或满 ${x.minMonths} 个月，记录不全的可以申请，由人事核对`}`;
    };
    box.addEventListener("change", () => { boxText.hidden = !box.checked; });
    return { sync, value: () => ({ email: email.value, agree: agree.checked, mailbox: box.checked, mailboxAgree: boxAgree.checked }),
      parts: [stand, field("联系邮箱", email, "离任后长期使用的邮箱"), check(agree, "同意 AWDPI 保存姓名、任职信息和联系邮箱，用于发送活动和招募消息。可随时退出", "wide"),
        check(box, "申请校友邮箱（@alumni.awdpi.org）。尚未开通，开通后邮件通知。中国大陆通常无法打开", "wide"), boxText,
        el("p", { class: "small wide" }, el("a", { href: "https://alumni.awdpi.org/zh-cn/", target: "_blank", rel: "noopener" }, "校友会说明和邮箱使用规定"))] };
  }
  function alumniCard(x) {
    const m = msgLine(), f = alumniFields(x, x.asked); f.sync(x.leaving.on);
    const b = el("button", { class: "btn primary", type: "button", onclick: () => act(b, m, () => api("/v1/desk/me/alumni", { method: "POST", body: f.value() }), { ok: "已提交" }) }, x.asked ? "保存" : "提交");
    const undo = x.asked ? el("button", { class: "btn", type: "button", onclick: () => { if (confirm("撤回校友会申请？")) act(undo, m, () => api("/v1/desk/me/alumni", { method: "POST", body: { action: "withdraw" } }), { ok: "已撤回" }); } }, "撤回申请") : null;
    const form = [el("form", { class: "form", onsubmit: (e) => e.preventDefault() }, f.parts), el("div", { class: "actions" }, b, undo, m)];
    return section("校友会", x.asked ? null : `${x.leaving.on} 离任生效前可以申请`, x.asked ? kv([["状态", tag("已申请")], ["联系邮箱", x.asked.email], ["校友邮箱", x.asked.mailbox ? "已申请，尚未开通" : "未申请"]]) : null,
      x.asked ? el("p", { class: "muted small" }, "离任后由人力资源与行政部确认，结果发送到联系邮箱") : null, x.asked ? el("details", null, el("summary", null, "修改或撤回"), form) : form);
  }

  // 任职: what HR keeps, and 续约 / 离任.
  function meJob(r, p, pending) {
    const info = section("任职信息", "如有错误，请联系人力资源与行政部",
      kv([["状态", tag(p.unconfirmed ? "待人力确认" : p.status)], ["部门", p.department], ["副岗位", p.concurrent.join("、")], ["岗位", p.role], ["岗位类型", p.roleType],
        ["人员类型", p.personType], ["签约机构", p.entity], ["开始日期", p.startDate], ["适应期", p.probation], ["任期结束", p.termEnd],
        ["账号", p.workAccount || (p.accountMode === "访客" ? "英国访客账号" : "")]], "cols2"), startSection(p));
    // Only the fields that matter for the chosen type.
    const sm = msgLine();
    const sType = sel("type", ["续约", "离任"]);
    const effHint = el("small");
    const fTerm = field("新任期结束", el("input", { name: "newTermEnd", type: "date", min: today() }));
    const fHand = field("交接人", el("input", { name: "handover", maxlength: 200 }));
    const leadNote = el("p", { class: "note wide", hidden: true }, "由上级负责人和人力资源与行政部审批。批准后系统建立交接清单，由人事指定接任人。离任后账号保留 60 天，只能用邮箱、Teams 聊天、自己的 OneDrive 和交接页");
    const fAck = check(el("input", { type: "checkbox", name: "acknowledged" }), "离任时交还账号和资料，离任后账号停用", "wide");
    // 校友会: read when the page opens; without an answer the form is simply as before.
    const joinBox = el("div", { class: "wide", hidden: true }), alBox = el("div"); let al = null, AL = null;
    const alWant = el("input", { type: "checkbox" }), effIn = el("input", { name: "effectiveDate", type: "date", min: today() });
    api("/v1/desk/me/alumni").then((x) => {
      if (!x.ready) return; AL = x; if (x.leaving) { alBox.replaceChildren(alumniCard(x)); return; }
      al = alumniFields(x, null); const inner = el("div", { class: "form", hidden: true }, al.parts); alWant.addEventListener("change", () => { inner.hidden = !alWant.checked; al.sync(effIn.value); }); effIn.addEventListener("change", () => al.sync(effIn.value));
      joinBox.replaceChildren(check(alWant, "申请加入校友会，继续接收机构消息"), inner); syncType();
    }).catch(() => {});
    const sf = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
      field("申请类型", sType), el("label", null, "生效日期", effIn, effHint), fTerm, fHand,
      wide("原因（选填）", el("textarea", { name: "reason", rows: 3, maxlength: 2000 })), leadNote, fAck, joinBox);
    const syncType = () => {
      const quit = sType.value === "离任";
      fTerm.hidden = quit; fHand.hidden = !quit; fAck.hidden = !quit; joinBox.hidden = !quit || !al;
      const lead = quit && HOME?.roles.unitHead && HOME.roles.handoverOn;
      effHint.textContent = lead ? "最后工作日的次日。负责人请尽量提前 4 周提出" : quit ? "最后工作日的次日" : "新任期的第一天，当天生效";
      leadNote.hidden = !lead; fHand.firstChild.textContent = lead ? "推荐的接任人（选填）" : "交接人";
      fAck.lastChild.textContent = lead ? "离任时交还账号和资料，账号保留期满后停用" : "离任时交还账号和资料，离任后账号停用";
    };
    sType.addEventListener("change", syncType); syncType();
    const sb = el("button", { class: "btn primary", type: "button", onclick: () => act(sb, sm, () => { const d = formData(sf); d.acknowledged = !!sf.acknowledged.checked; if (al && alWant.checked && sType.value === "离任") d.alumni = al.value(); return api("/v1/desk/me/changes", { method: "POST", body: d, form: sf }); }, { ok: "已提交" }) }, "提交");
    const changes = section("续约与离任", null,
      r.changes.length ? el("ul", { class: "rows" }, r.changes.map((c) => el("li", null, el("div", { class: "l1" }, el("span", null, c.type), tag(c.progress)),
        el("div", { class: "l2" }, [c.effectiveDate ? `生效日期 ${c.effectiveDate}` : null, c.newTermEnd ? `任期至 ${c.newTermEnd}` : null, c.created ? `提交于 ${fmtDay(c.created)}` : null].filter(Boolean).join(" · ")))))
        : empty("暂无记录"),
      p.status !== "离任" && !p.unconfirmed ? el("details", null, el("summary", null, "申请续约或离任"), sf, el("div", { class: "actions" }, sb, sm)) : null);
    show(top(), pending, info, alBox, changes);
  }

  // 协议与证明.
  function meDocs(r, p, pending) {
    const agrBox = el("div", null, el("span", { class: "sk sk-sub" }));
    const agr = section("协议", null, agrBox);
    api("/v1/desk/me/agreements").then((x) => agrBox.replaceChildren(x.files.length
      ? el("div", { class: "files" }, x.files.map((f) => fileBtn(`${f.type || f.name}${f.signedAt ? `（${fmtDay(f.signedAt)}）` : ""}`, `/v1/desk/me/agreements/${f.id}`)))
      : empty("暂无协议"))).catch((e) => { if (e !== STALE) agrBox.replaceChildren(el("p", { class: "msg bad" }, e.message)); });

    const cm = msgLine();
    const certType = sel("type", r.canCertify ? ["在任证明", "志愿服务证明"] : ["志愿服务证明"]);
    certType.setAttribute("aria-label", "证明类型");
    const certBtn = el("button", { class: "btn primary", type: "button", onclick: () => { const tab = openTab(); return act(certBtn, cm, async () => { try { const x = await api("/v1/desk/me/certificates", { method: "POST", body: { type: certType.value } }); openFile(x, tab); return x; } catch (e) { tab?.close(); throw e; } }, { ok: "已生成" }); } }, "生成证明");
    const certs = section("证明", null,
      p.unconfirmed ? empty("人员档案通过后可用") : el("div", { class: "actions" }, certType, certBtn, cm),
      r.certificates.length ? tbl([["编号", "id"], ["类型"], ["生成时间", "date"], ["状态", "st"], ["", "act"]], r.certificates.map((c) => ({
        cells: [el("span", { class: "num" }, c.number), c.type, fmtTime(c.issuedOn), tag(c.status), c.status === "有效" ? fileBtn("查看", `/v1/desk/certificates/${c.id}`, "small") : null],
      }))) : empty("暂无证明"));
    // 推荐信: a list of its own, added when it has come.
    const ltr = el("div", { hidden: true });
    quietApi(LTR).then((x) => { if (!x?.ready) return; ltr.hidden = false; ltr.replaceChildren(section("推荐信", null, x.canAsk ? el("div", { class: "actions" }, el("a", { class: "btn primary", href: "#/letters/new" }, "申请推荐信")) : empty("人员档案通过后可用"), x.mine.length ? el("ul", { class: "rows" }, x.mine.map((y) => letterRow(y, true))) : null)); }).catch(() => {});
    show(top(), pending, agr, certs, ltr);
  }

  // ------------------------------------------------------------ 通讯录：成员
  // Drill units (名字含「测试」) are shown to IT and 超级管理员 only.
  const isDrill = (name) => /测试/.test(name || "");
  const seesDrills = () => HOME?.roles.it || HOME?.roles.orgAdmin;
  async function pagePeople() {
    const dir = await api("/v1/desk/directory");
    const all = dir.people.filter((p) => seesDrills() || !isDrill(p.department));
    const q = el("input", { type: "search", placeholder: "姓名、部门、岗位或邮箱" });
    const depts = [...new Set(all.map((p) => p.department).filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh"));
    const d = sel("dept", [["", "全部部门"], ...depts]);
    const box = el("div");
    const draw = () => {
      const s = q.value.trim().toLowerCase();
      const rows = all.filter((p) => (!d.value || p.department === d.value || p.department.startsWith(`${d.value} · `)) && (!s || [p.name, p.department, p.role, p.email].some((x) => String(x).toLowerCase().includes(s))));
      box.replaceChildren(rows.length ? tbl([["姓名", "id"], ["部门"], ["岗位"], ["账号地区", null, true], ["工作邮箱"]], rows.map((p) => ({
        cells: [[p.name, p.awayTo ? [" ", el("span", { class: "tag t-warn" }, `休假至 ${p.awayTo}`)] : null], p.department, [p.role, ["负责人", "管理层"].includes(p.roleType) && !p.role.includes(p.roleType) ? [" ", el("span", { class: "tag t-go" }, p.roleType)] : null], p.tenant,
          p.email ? el("a", { href: `mailto:${p.email}` }, p.email) : el("span", { class: "muted" }, "—")],
      }))) : empty("未找到成员"));
    };
    q.addEventListener("input", draw); d.addEventListener("change", draw);
    draw();
    show(top(mayOnboard(HOME) ? el("a", { class: "btn primary", href: "#/onboard" }, "添加成员") : null),
      el("section", { class: "card" }, el("div", { class: "filters" }, el("label", { class: "grow" }, "搜索", q), el("label", null, "部门", d)), box));
  }

  // ------------------------------------------------------------ 通讯录：组织架构
  // The changes keep the names the backend knows; the page shows these.
  const ORG_ACT = { 新增部门: "新建部门", 新增处: "新建下级部门", 改名: "重命名", 移动: "调整上级", 改设置: "设置", 合并: "合并", 停用: "停用", 恢复: "启用" };
  const ORG_LEVEL = { 部门: "部", 处: "处", 办公室: "办公室", 治理机构: "治理机构", 执行机构: "执行机构" }; // 执行机构 = a 部 under its own name (12-24)
  let ORG_SEL = null; let ORG_Q = ""; let ORG_OFF = false; const ORG_OPEN = new Set();
  async function pageOrg() {
    const [org, roleData] = await Promise.all([api("/v1/org"), api("/v1/roles").catch((e) => { if (e === STALE) throw e; return null; })]);
    if (!seesDrills()) org.units = org.units.filter((u) => !isDrill(u.name));
    const roleHelpers = { el, api, base: "/hr/", refresh: () => route({ quiet: true }), me: HOME?.email || "" };
    const byId = new Map(org.units.map((u) => [u.id, u]));
    const kids = new Map();
    for (const u of org.units) { const k = byId.has(u.parentId) ? u.parentId : ""; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(u); }
    const roots = kids.get("") || [];
    if (!ORG_OPEN.size) roots.forEach((u) => ORG_OPEN.add(u.id));
    if (ORG_SEL === null && byId.has(HOME?.unitId)) ORG_SEL = HOME.unitId; // opens on the person's own department
    for (let y = byId.get(byId.get(ORG_SEL)?.parentId); y; y = byId.get(y.parentId)) ORG_OPEN.add(y.id);
    const showOff = el("input", { type: "checkbox", checked: ORG_OFF });
    const search = el("input", { type: "search", placeholder: "搜索部门", value: ORG_Q, "aria-label": "搜索部门" });
    const treeBox = el("div", { class: "tree" });
    const panel = el("div", { class: "stack" });
    const hl = (s, q) => { const i = q ? s.toLowerCase().indexOf(q) : -1; return i < 0 ? s : [s.slice(0, i), el("mark", null, s.slice(i, i + q.length)), s.slice(i + q.length)]; };
    const drawTree = () => {
      const q = ORG_Q; const on = (u) => u.active || ORG_OFF;
      let keep = null;
      if (q) {
        keep = new Set();
        for (const u of org.units) if (on(u) && (u.name.toLowerCase().includes(q) || String(u.nameEn || "").toLowerCase().includes(q))) for (let y = u; y; y = byId.get(y.parentId)) keep.add(y.id);
      }
      const out = [];
      const walk = (u, depth) => {
        if (!on(u) || (keep && !keep.has(u.id))) return;
        const ch = (kids.get(u.id) || []).filter((k) => on(k) && (!keep || keep.has(k.id)));
        const open = keep ? true : ORG_OPEN.has(u.id);
        const kind = ["治理机构", "执行机构", "办公室"].includes(u.kind) ? u.kind : "";
        out.push(el("div", { class: `node d${Math.min(depth, 6)}${ORG_SEL === u.id ? " on" : ""}${u.active ? "" : " off"}` },
          el("button", { class: `caret${ch.length ? "" : " leaf"}`, type: "button", tabindex: ch.length ? null : "-1", "aria-expanded": ch.length ? String(open) : null, "aria-label": ch.length ? `${open ? "收起" : "展开"} ${u.name}` : null,
            onclick: () => { if (ORG_OPEN.has(u.id)) ORG_OPEN.delete(u.id); else ORG_OPEN.add(u.id); drawTree(); } }),
          el("button", { class: "pick", type: "button", "aria-current": ORG_SEL === u.id ? "true" : null, onclick: () => pick(u.id) },
            el("span", { class: "nm" }, hl(u.name, q)), kind || !u.active ? el("span", { class: "kind" }, [kind, u.active ? "" : "已停用"].filter(Boolean).join(" · ")) : null,
            u.syncError ? el("span", { class: "dot bad", title: "Teams 同步失败" }) : null, u.people ? el("span", { class: "ppl" }, `${u.people} 人`) : null)));
        if (open) ch.forEach((k) => walk(k, depth + 1));
      };
      roots.forEach((u) => walk(u, 0));
      treeBox.replaceChildren(...(out.length ? out : [el("p", { class: "tree-empty" }, "未找到部门")]));
    };
    const pick = (id) => {
      ORG_SEL = id; drawTree(); drawPanel();
      const top = panel.getBoundingClientRect().top;
      if (top < 0 || top > innerHeight * 0.6) panel.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    };
    const drawPanel = () => {
      const u = byId.get(ORG_SEL);
      if (!u) {
        const live = org.units.filter((x) => x.active);
        panel.replaceChildren(card(h2("组织概况"),
          el("div", { class: "overview" }, ["治理机构", "执行机构", "部门", "办公室", "处"].map((k) => el("div", null, el("b", null, live.filter((x) => x.kind === k).length), el("span", null, ORG_LEVEL[k]))))));
        return;
      }
      const parent = byId.get(u.parentId);
      const teamLine = u.kind === "治理机构" ? "" : u.team ? (u.team.id ? u.team.name || `AWDPI · ${u.name}` : HOME?.roles.it && org.mode !== "on" ? "未建立（自动建立未启用）" : "未建立")
        : u.channel ? `「${byId.get(u.channel.host)?.name || ""}」的${u.channel.type}频道${u.channel.made ? "" : "（未建立）"}` : byId.get(u.parentId) ? `使用「${byId.get(u.parentId).name}」的 Team` : "";
      const chg = el("div");
      const act1 = (k) => el("button", { class: `btn small${k === "停用" || k === "合并" ? " danger" : ""}`, type: "button", onclick: () => changeForm(k, u, chg) }, ORG_ACT[k] || k);
      const first = u.canPropose.filter((k) => k === "新增处" || k === "恢复"), rest = u.canPropose.filter((k) => !first.includes(k));
      const acts = u.canPropose.length ? el("div", { class: "actions" }, first.map(act1), rest.length ? el("details", { class: "menu" }, el("summary", { class: "btn small" }, "编辑"), el("div", { class: "actions" }, rest.map(act1))) : null) : null;
      const nRoles = roleData ? roleData.roles.filter((r) => r.deptId === u.id && r.status === "启用").length : 0;
      const rolesCard = roleData ? card(h2("岗位", nRoles, HOME?.roles?.hr ? el("a", { href: `/hr/#/jobs?dept=${u.id}` }, "管理岗位") : null),
        AWDPIRoles.block(roleHelpers, roleData, u.id)) : null;
      const staff = u.canPropose.length > 0 || HOME?.roles.orgAdmin || HOME?.roles.it;
      panel.replaceChildren(card(h2(u.name, null, u.active ? null : tag("停用")),
        kv([["英文名称", u.nameEn], ["层级", ORG_LEVEL[u.kind] || u.kind], ["上级部门", parent?.label], ["负责人", u.head ? [u.head.name || "", u.head.name && u.head.email ? " · " : "", u.head.email ? el("a", { href: `mailto:${u.head.email}` }, u.head.email) : ""] : "未设置"],
          ["人数", u.concurrent ? `${u.people}（另有副岗位 ${u.concurrent}）` : String(u.people)], ["招募岗位", u.openJobs ? String(u.openJobs) : ""], ["Teams", teamLine], ["Team 所在地区", staff && u.kind !== "治理机构" ? u.tenant : ""], ["岗位编号前缀", staff ? u.prefix : ""]]),
        u.syncError ? el("p", { class: "note bad" }, `Teams 同步失败：${u.syncError}`) : null, acts, chg), ...(rolesCard ? [rolesCard] : []));
    };
    // Form for one kind of change.
    const changeForm = (kind, u, box) => {
      const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() });
      const unitOpts = (filter) => org.units.filter((x) => x.active && filter(x)).map((x) => [x.id, x.label]);
      const mine = (x) => x.id === u?.id;
      const below = (x) => { let y = x; while (y) { if (y.id === u?.id) return true; y = byId.get(y.parentId); } return false; };
      if (kind === "新增部门" || kind === "新增处") {
        f.append(field("名称", el("input", { name: "name", maxlength: 60 })), field("英文名称", el("input", { name: "nameEn", maxlength: 120 })));
        if (kind === "新增部门") {
          f.append(field("层级", sel("kind", ["部门", "执行机构", "办公室", "治理机构"].map((k) => [k, ORG_LEVEL[k]]))), field("上级部门", sel("parentId", [["", "无"], ...unitOpts((x) => x.kind !== "处")], u?.id || "")),
            field("Team 所在地区", sel("tenant", ["英国", "美国", "比利时", "澳洲"])), field("岗位编号前缀", el("input", { name: "prefix", maxlength: 8, placeholder: "PQ" }), "大写字母"));
        } else {
          f.append(el("input", { type: "hidden", name: "parentId", value: u.id }), field("频道类型", sel("channelType", ["标准", "私有"]), "标准：上级部门可见；私有：仅本部门可见"),
            check(el("input", { type: "checkbox", name: "ownTeam" }), "建立独立 Team", "wide"));
        }
      } else if (kind === "改名") {
        f.append(field("名称", el("input", { name: "name", value: u.name, maxlength: 60 })), field("英文名称", el("input", { name: "nameEn", value: u.nameEn, maxlength: 120 })));
      } else if (kind === "移动") {
        const topOpt = u.kind !== "处" && u.parentId ? [["top", "无"]] : [];
        f.append(field("新的上级部门", sel("parentId", [...topOpt, ...unitOpts((x) => !below(x) && x.id !== u.parentId && (u.kind !== "处" || x.kind !== "治理机构"))])));
      } else if (kind === "改设置") {
        if (u.kind === "处") f.append(field("频道类型", sel("channelType", ["标准", "私有"], u.channelType)), check(el("input", { type: "checkbox", name: "ownTeam", checked: u.ownTeamFlag }), "建立独立 Team"));
        if (["部门", "执行机构"].includes(u.kind)) f.append(field("层级", sel("kind", ["部门", "执行机构"].map((k) => [k, ORG_LEVEL[k]]), u.kind)));
        if (u.kind !== "治理机构") f.append(field("Team 所在地区", sel("tenant", ["英国", "美国", "比利时", "澳洲"], u.tenant)));
        f.append(field("岗位编号前缀", el("input", { name: "prefix", value: u.prefix, maxlength: 8 })), field("排序", el("input", { name: "sort", type: "number", value: u.sort, min: 0 })));
        if (org.can.admin && u.kind !== "处") f.append(field("Team ID（选填）", el("input", { name: "teamId", value: u.team?.id || "", maxlength: 60 }), "关联已有 Team"));
      } else if (kind === "合并") {
        f.append(field("合并到", sel("intoId", unitOpts((x) => !below(x) && !mine(x)))));
      }
      f.append(field("生效日期", el("input", { name: "effectiveDate", type: "date", value: today(), min: today() })));
      const top = u && u.kind !== "处";
      const needDecision = kind === "新增部门" || ((kind === "停用" || kind === "合并") && top);
      f.append(wide(needDecision ? "决议编号或日期" : "决议编号或日期（选填）", el("input", { name: "decision", maxlength: 1000, placeholder: "例如：2026-12-20 理事会" })));
      const m = msgLine();
      const impactBox = el("div");
      // The recruitments that end with the unit, by status (12-25): 草稿 6 份、待发布 1 份.
      const CLOSING = (list) => [["草稿", "草稿招募"], ["待发布", "待发布招募"], ["招募中", "招募中岗位"], ["暂停", "已暂停招募"]].map(([st, label]) => [label, list.filter((j) => j.status === st).length]).filter(([, k]) => k).map(([label, k], i) => [i ? "、" : null, `${label} ${k} 份`]);
      if ((kind === "停用" || kind === "合并") && u) {
        impactBox.append(loading());
        api(`/v1/org/${u.id}/impact`).then((x) => {
          const lines = [x.below ? `下级部门 ${x.below} 个，将一并${kind === "停用" ? "停用" : "合并"}` : null,
            x.people.length ? `成员 ${x.people.length} 人：${x.people.slice(0, 12).map((p) => p.name + (p.concurrent ? "（副岗位）" : "")).join("、")}${x.people.length > 12 ? "……" : ""}` : null,
            x.jobs.length ? [`有进行中申请的岗位 ${x.jobs.length} 个：`, x.jobs.map((j, i) => [i ? "、" : null, el("a", { href: `/hr/#/apps?job=${encodeURIComponent(j.code)}` }, `${j.title || j.code}（${j.apps}）`)])] : null, x.changes ? `进行中的人员变动 ${x.changes} 条` : null].filter(Boolean);
          impactBox.replaceChildren(el("div", { class: `note${x.blocked && kind === "停用" ? " bad" : ""}` },
            el("b", null, kind === "停用" ? (x.blocked ? "停用前需处理：" : "停用范围：") : "合并范围："), lines.length ? el("ul", null, lines.map((l) => el("li", null, l))) : " 仅本部门",
            kind === "停用" && x.closing?.length ? [el("p", null, el("b", null, "将同时关闭："), CLOSING(x.closing)), x.closing.some((j) => j.status === "招募中") ? el("p", null, "官网将下架招募中的岗位") : null] : null,
            kind === "合并" && x.people.length ? el("p", null, "成员将自动发起调岗审批") : null,
            kind === "停用" && u.team?.id ? el("p", null, "Team 将转为只读") : null));
          if (kind === "停用" && x.blocked) go.disabled = true;
        }).catch((e) => { if (e !== STALE) impactBox.replaceChildren(el("p", { class: "msg bad" }, e.message)); });
      }
      const go = el("button", { class: "btn primary", type: "button", onclick: () => act(go, m, () => {
        const d = formData(f);
        const payload = { ...d }; delete payload.effectiveDate; delete payload.decision;
        if (f.ownTeam) payload.ownTeam = f.ownTeam.checked;
        if (payload.sort !== undefined) payload.sort = Number(payload.sort);
        return api("/v1/org/changes", { method: "POST", form: f, body: { kind, deptId: u && kind !== "新增部门" && kind !== "新增处" ? u.id : undefined, payload, effectiveDate: d.effectiveDate, decision: d.decision } });
      }, { ok: (x) => (x.status === "待确认" ? "已提交，待超级管理员审批" : x.status === "已执行" ? "已生效，Teams 约 15 分钟后更新" : x.status === "待生效" ? "已提交，将于生效日期执行" : `状态：${shown(x.status)}`) }) }, kind === "停用" || kind === "合并" ? kind : "提交");
      box.replaceChildren(el("div", { class: "chg" }, el("h3", null, kind === "新增部门" ? "新建部门" : `${ORG_ACT[kind] || kind}：${u.label}`), impactBox, f,
        el("div", { class: "actions" }, go, el("button", { class: "btn", type: "button", onclick: () => box.replaceChildren() }, "取消"), m)));
      f.querySelector("input:not([type=hidden]),select")?.focus();
    };
    showOff.addEventListener("change", () => { ORG_OFF = showOff.checked; drawTree(); });
    search.addEventListener("input", () => { ORG_Q = search.value.trim().toLowerCase(); drawTree(); });
    drawTree(); drawPanel();
    const changeRows = org.changes.map((c) => {
      const m = msgLine();
      const btn = (label, action, cls) => el("button", { class: `btn small ${cls || ""}`, type: "button", onclick: (e) => {
        const note = action === "退回" ? prompt("退回原因（选填）") : "";
        if (note === null) return;
        act(e.currentTarget, m, () => api(`/v1/org/changes/${c.id}/decision`, { method: "POST", body: { action, note } }), { ok: "已处理" });
      } }, label);
      const open = c.status === "待确认" || c.status === "待生效";
      return { cells: [[c.title.replace(/^(新增部门|新增处|改名|移动|改设置)/, (k) => ORG_ACT[k]), c.decision ? el("span", { class: "sub2" }, `决议：${c.decision}`) : null, c.error ? el("span", { class: "sub2 msg bad" }, c.error) : null],
        tag(c.status), c.effectiveDate, c.requestedBy, [
          org.can.admin && c.status === "待确认" ? [btn("同意", "确认", "primary"), btn("退回", "退回")] : null,
          open && (org.can.admin || c.requestedEmail === HOME?.email) ? btn("撤回", "撤回") : null,
          org.can.admin && c.status === "失败" ? btn("重试", "重试") : null, m]] };
    });
    const addTop = org.can.addTop ? el("button", { class: "btn primary", type: "button", onclick: () => {
      ORG_SEL = null; drawTree(); drawPanel();
      const box = el("div"); panel.firstChild.append(box); changeForm("新增部门", null, box);
    } }, "新建部门") : null;
    show(top(addTop),
      el("div", { class: "org" }, el("section", { class: "card tree-card", "aria-label": "部门" }, el("div", { class: "tree-tools" }, search, org.units.some((u) => !u.active) ? check(showOff, "显示已停用的部门") : null), treeBox), panel),
      org.changes.length ? card(h2("变更记录", null, el("span", { class: "muted small" }, "最近 90 天")), tbl([["变更", "id"], ["状态", "st"], ["生效日期", "date", true], ["提交人", null, true], ["", "act"]], changeRows)) : null);
  }

  // ------------------------------------------------------------ 申请审批
  // One place for everything that is asked for and decided (12-23): the approval forms, the requests to IT (权限、访客、Team),
  // IT 工单, 发文需求 and 志愿时长. Four tabs: 发起申请, 待处理, 已处理, 我发起的.
  // What can be asked of IT: address, stored type, shown name, icon, colour.
  const ASK = [["it", null, "IT 支持", "it", "blue"], ["site", "受限站点", "站点访问", "files", "teal"], ["mailbox", "共享邮箱", "共享邮箱", "mail", "blue"], ["vault", "密码库", "密码库", "lock", "ink"],
    ["guest", "外部访客", "外部访客", "me", "violet"], ["team", "新建 Team", "新建 Team", "people", "violet"], ["software", "软件", "软件", "app", "green"], ["licence", "许可", "许可证", "policy", "amber"]];
  const askName = (type) => (type === "新共享邮箱" ? "共享邮箱" : ASK.find((x) => x[1] === type)?.[2] || type);
  const formIcon = (name) => (/报销|付款|费用/.test(name) ? ["requests", "green"] : /用印|盖章|签/.test(name) ? ["reviews", "amber"] : /休假|请假/.test(name) ? ["calendar", "blue"] : ["doc", "ink"]);
  const REQ_ACT = { 已执行: "标记完成" };
  const vaultName = (s) => String(s || "").replace("主体", "机构");
  const byDate = (a, b) => String(b.at).localeCompare(String(a.at));

  function pageRequests(sub, slug) {
    if (sub === "new") return pageAsk(slug);
    if (sub === "todo") return pageReqTodo();
    if (sub === "done") return pageReqDone();
    if (sub === "mine") return pageReqMine();
    if (sub === "records") return pageRecords(slug);
    return pageReqNew();
  }
  const quietApi = (path) => api(path).catch((e) => { if (e === STALE) throw e; return null; });
  const reqDetail = (x) => { const d = x.details || {}; return [x.type === "密码库" ? vaultName(x.resource) : x.resource, d.guestName ? `${d.guestName}（${d.guestEmail}${d.organisation ? `，${d.organisation}` : ""}）` : null, d.name ? `${d.name}（${d.tenant}，${d.coOwner}）` : null, d.what].filter(Boolean).join("；"); };
  function reqButtons(x, m, it, only) {
    const byHand = !["受限站点", "外部访客", "密码库"].includes(x.type);
    return x.actions.filter((a) => !only || only.includes(a)).map((a) => el("button", { class: `btn small${a === "同意" || a === "已执行" ? " primary" : a === "拒绝" || a === "收回" ? " danger" : ""}`, type: "button", onclick: (e) => {
      const note = a === "收回" && it && byHand ? prompt("请先在 Microsoft 365 移除权限。备注（选填）")
        : a === "拒绝" ? prompt("拒绝原因（选填）") : ["收回", "已执行"].includes(a) ? prompt("备注（选填）") : "";
      if (note === null) return;
      act(e.currentTarget, m, () => api(`/v1/desk/requests/${x.id}/decision`, { method: "POST", body: { action: a, note } }), { ok: (y) => (y.kept ? "已收回；另一条申请仍有效，权限保留" : y.waiting ? "已转 IT 收回" : `状态：${shown(y.status)}`) });
    } }, REQ_ACT[a] || a));
  }
  const reqTable = (list, it) => tbl([["申请", "id"], ["申请人"], ["有效期至", "date", true], ["状态", "st"], ["", "act"]], list.map((x) => {
    const m = msgLine();
    return { cells: [[askName(x.type), el("span", { class: "sub2" }, reqDetail(x)), el("span", { class: "sub2" }, `原因：${x.reason}`), x.error ? el("span", { class: "sub2 msg bad" }, x.error) : null],
      [x.requester, el("span", { class: "sub2" }, x.requesterEmail)], x.until || "—", tag(x.status), [reqButtons(x, m, it), m]] };
  }));
  const apvRow = (x, who) => el("li", null, el("a", { class: "l1", href: `#/approvals/${x.id}` }, el("span", null, x.title), tag(x.status)),
    el("div", { class: "l2" }, [who ? `${x.requester}${x.dept ? `（${x.dept}）` : ""}` : null, x.for ? `代 ${x.for}` : null, fmtDay(x.created), x.no].filter(Boolean).join(" · ")));
  const ticketRow = (t, who) => el("li", null, el("a", { class: "l1", href: `#/it/${t.id}` }, el("span", null, who ? t.title : `IT 支持 · ${t.title}`), t.urgent ? tag("紧急") : null, tag(t.status)),
    el("div", { class: "l2" }, [who ? `${t.requester}（${t.tenant}）` : null, t.category, fmtDay(t.created), `#${t.id}`].filter(Boolean).join(" · ")));
  const rowsCard = (title, rows) => (rows.length ? card(h2(title, rows.length), el("ul", { class: "rows" }, rows)) : null);

  // Everything I asked for, newest first.
  function mineRows(r, v, t, l, brief) {
    const req = (x) => { const m = msgLine();
      return el("li", null, el("div", { class: "l1" }, el("span", null, [askName(x.type), reqDetail(x)].filter(Boolean).join(" · ")), tag(x.status)),
        el("div", { class: "l2" }, [fmtDay(x.created), x.until ? `有效期至 ${x.until}` : null].filter(Boolean).join(" · ")),
        x.error ? el("p", { class: "msg bad" }, x.error) : null, !brief && x.actions.includes("撤回") ? el("div", { class: "actions" }, reqButtons(x, m, false, x.status === "待审批" ? ["同意", "撤回"] : ["撤回"]), m) : null); };
    return [...(v?.mine || []).map((x) => ({ at: x.created, node: () => apvRow(x) })), ...r.mine.map((x) => ({ at: x.created, node: () => req(x) })),
      ...(l?.mine || []).map((x) => ({ at: x.created, node: () => letterRow(x, true) })), ...(t?.tickets || []).map((x) => ({ at: x.created, node: () => ticketRow(x) }))].sort(byDate);
  }

  async function pageReqNew() {
    const [r, o, v, t, l] = await Promise.all([api("/v1/desk/requests"), api("/v1/desk/requests/options"), quietApi(APV), quietApi("/v1/desk/tickets"), quietApi(LTR)]);
    const daily = [...(v?.forms || []).map((f) => tileLink(f.name, `#/approvals/new/${f.id}`, ...formIcon(f.name))), ...(l?.canAsk ? [tileLink("推荐信", "#/letters/new", "doc", "violet")] : []), tileLink("发文需求", "#/publish", "news", "coral")];
    // Left out when there is nothing to ask for: no site registered, no Team of one's own.
    const can = (type) => !type || (o.types.includes(type) && (type !== "受限站点" || o.resources.some((x) => x.kind === type)) && (type !== "外部访客" || o.teams.length > 0));
    const ask = ASK.filter((x) => can(x[1])).map(([slug, , name, ic, tone]) => tileLink(name, `#/requests/new/${slug}`, ic, tone));
    const recent = mineRows(r, v, t, l, true).slice(0, 4);
    const more = v?.canManage && !HOME.roles.orgAdmin ? el("a", { class: "btn", href: "#/approvals/forms" }, "审批表单") : null;
    show(top(more), el("div", { class: "grid" }, stack(recent.length ? "s8" : "s12", card(h2("日常"), tileBox(el("ul", { class: "tiles" }, daily))), card(h2("IT 与账号"), tileBox(el("ul", { class: "tiles" }, ask)))),
      recent.length ? stack("s4", card(h2("最近发起"), el("ul", { class: "rows" }, recent.map((x) => x.node())))) : null));
  }

  async function pageReqMine() {
    const [r, v, t, l] = await Promise.all([api("/v1/desk/requests"), quietApi(APV), quietApi("/v1/desk/tickets"), quietApi(LTR)]);
    const rows = mineRows(r, v, t, l); const pub = el("div", { hidden: true });
    show(top(), card(null, rows.length ? el("ul", { class: "rows" }, rows.map((x) => x.node())) : empty("暂无申请")), pub);
    // 发文需求 come from the table in Tokyo, which may be slow: added below when they arrive.
    quietApi("/v1/desk/publish").then((p) => { if (p?.ready && p.mine.length) { pub.hidden = false; pub.replaceChildren(card(h2("发文需求", p.mine.length), el("ul", { class: "rows" }, p.mine.map(pubRow)))); } }).catch(() => {});
  }

  // Waiting for me, by kind, with a filter once there are several.
  let TODO_KIND = "";
  async function pageReqTodo() {
    const itDesk = HOME.roles.it || HOME.roles.entity.some((e) => e.it);
    const [r, v, t, hrs, l] = await Promise.all([api("/v1/desk/requests"), quietApi(APV), itDesk ? quietApi("/v1/desk/tickets?all=1") : null, HOME.roles.head || HOME.roles.orgAdmin ? quietApi("/v1/desk/hours") : null, quietApi(LTR)]);
    const queue = r.queue.concat(r.toApprove.filter((x) => x.status === "待审批" && !r.queue.some((y) => y.id === x.id)));
    const tickets = (t?.tickets || []).filter((x) => !["已解决", "已关闭"].includes(x.status)); const now = tickets.filter((x) => x.status !== "等待提问人"); const later = tickets.filter((x) => x.status === "等待提问人");
    const kinds = [
      ["审批", v?.todo.length ? rowsCard("审批", v.todo.map((x) => apvRow(x, true))) : null],
      ["权限申请", queue.length ? card(h2("权限申请", queue.length), reqTable(queue, r.it)) : null],
      ["IT 工单", tickets.length ? card(h2("IT 工单", now.length || null), now.length ? el("ul", { class: "rows" }, now.map((x) => ticketRow(x, true))) : null,
        later.length ? el("details", null, el("summary", null, `待回复（${later.length}）`), el("ul", { class: "rows" }, later.map((x) => ticketRow(x, true)))) : null) : null],
      ["推荐信", l?.toWrite.length ? rowsCard("推荐信", l.toWrite.map((x) => letterRow(x))) : null],
      ["志愿时长", hrs?.review.length ? hoursReview(hrs.review) : null],
    ].filter((x) => x[1]);
    if (!kinds.some((x) => x[0] === TODO_KIND)) TODO_KIND = "";
    const box = el("div", { class: "stack" }); const draw = () => box.replaceChildren(...(kinds.length ? kinds.filter((x) => !TODO_KIND || x[0] === TODO_KIND).map((x) => x[1]) : [card(null, empty("暂无待处理"))]));
    const pick = kinds.length > 1 ? sel("kind", [["", "全部类型"], ...kinds.map((x) => x[0])], TODO_KIND) : null;
    pick?.setAttribute("aria-label", "类型"); pick?.addEventListener("change", () => { TODO_KIND = pick.value; draw(); });
    draw();
    show(top(pick ? el("div", { class: "tools" }, pick) : null), box);
  }

  async function pageReqDone() {
    const itDesk = HOME.roles.it || HOME.roles.entity.some((e) => e.it);
    const [r, v, t, l] = await Promise.all([api("/v1/desk/requests"), quietApi(APV), itDesk ? quietApi("/v1/desk/tickets?all=1") : null, quietApi(LTR)]);
    const active = r.active || [];
    const past = r.toApprove.filter((x) => x.status !== "待审批" && ![...r.queue, ...active].some((y) => y.id === x.id));
    const solved = (t?.tickets || []).filter((x) => ["已解决", "已关闭"].includes(x.status));
    const cards = [rowsCard("审批", (v?.past || []).map((x) => apvRow(x, true))), active.length ? card(h2("生效中的权限", active.length), reqTable(active, r.it)) : null,
      past.length ? card(h2("权限申请", past.length), reqTable(past, r.it)) : null, rowsCard("推荐信", (l?.written || []).map((x) => letterRow(x))), rowsCard("IT 工单", solved.map((x) => ticketRow(x, true)))].filter(Boolean);
    show(top(), cards.length ? cards : card(null, empty("暂无记录")));
  }

  // One request form per kind.
  async function pageAsk(slug) {
    const kind = ASK.find((x) => x[0] === slug); if (!kind) { location.replace("#/requests"); return null; }
    if (slug === "it") return pageTicketNew();
    const o = await api("/v1/desk/requests/options"); const t = kind[1];
    const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() }); const extra = el("div", { class: "wide-span" }); let type = t;
    const resource = () => {
      const opts = o.resources.filter((x) => x.kind === t); if (!opts.length) return [];
      const pick = sel("resourceId", opts.map((x) => [x.id, x.name])); const note = el("small", null);
      const say = () => { const x = o.resources.find((y) => y.id === pick.value); note.textContent = [x?.notes, x ? `最长 ${x.maxMonths} 个月` : null].filter(Boolean).join("；"); };
      pick.addEventListener("change", say); say(); const w = field(t === "受限站点" ? "站点" : "邮箱", pick); w.append(note); return [w];
    };
    const what = (label, hint) => wide(label, el("textarea", { name: "what", rows: 2, maxlength: 1000 }), hint);
    let blocked = "";
    const draw = () => {
      blocked = "";
      const kids = [];
      if (t === "受限站点") { const x = resource(); if (x.length) kids.push(...x); else blocked = "暂无可申请的站点"; }
      else if (t === "共享邮箱") { if (type === "新共享邮箱") kids.push(what("邮箱用途和使用人")); else { const x = resource(); if (x.length) kids.push(...x); else blocked = "暂无可申请的共享邮箱"; } }
      else if (t === "密码库") {
        const pick = sel("vaultGroup", o.vault.map((x) => [x.key, vaultName(x.name)])); const say = el("small", null);
        const note = () => { const x = o.vault.find((y) => y.key === pick.value); say.textContent = o.hasVault.includes(x.key) ? "已开通，再次申请可续期" : x.by ? `由${x.by}负责人审批` : "提交后直接开通"; };
        pick.addEventListener("change", note); note(); const w = field("密码分组", pick); w.append(say); kids.push(w);
        if (!o.hasVault.length) kids.push(el("p", { class: "muted small wide" }, "首次开通需设置主密码"));
      } else if (t === "外部访客") {
        if (!o.teams.length) blocked = "你所在的部门暂无 Team";
        else kids.push(field("访客姓名", el("input", { name: "guestName", maxlength: 100 })), field("访客邮箱", el("input", { name: "guestEmail", type: "email", maxlength: 200 })), field("所在机构（选填）", el("input", { name: "organisation", maxlength: 200 })), field("加入的 Team", sel("unitId", o.teams.map((x) => [x.unitId, x.name]))));
      } else if (t === "新建 Team") {
        kids.push(field("Team 名称", el("input", { name: "name", maxlength: 80 }), "自动添加前缀「AWDPI · 」"), field("第二位所有者", el("input", { name: "coOwner", type: "email", placeholder: "工作邮箱" })),
          field("账号地区", sel("tenant", ["英国", "美国", "比利时", "澳洲"])), wide("用途", el("textarea", { name: "purpose", rows: 2, maxlength: 1000 })));
      } else kids.push(what(t === "软件" ? "软件名称" : "许可证类型"));
      if (!["新建 Team", "新共享邮箱"].includes(type)) kids.push(field("有效期至", el("input", { name: "until", type: "date", min: addDays(o.today, 1) }), "到期自动收回"));
      extra.replaceChildren(...(blocked ? [el("p", { class: "empty wide" }, blocked)] : kids));
      reason.hidden = !!blocked; go.disabled = !!blocked;
    };
    const reason = wide("申请原因", el("textarea", { name: "reason", rows: 2, maxlength: 2000 }));
    const m = msgLine();
    const go = el("button", { class: "btn primary", type: "button", onclick: () => act(go, m, async () => {
      const { reason: why, until, resourceId, mode, ...details } = formData(f);
      const x = await api("/v1/desk/requests", { method: "POST", form: f, body: { type, reason: why, until, resourceId, details } });
      setTimeout(() => { location.hash = "#/requests/mine"; }, 700); return x;
    }, { reload: false, ok: "已提交" }) }, "提交");
    if (t === "共享邮箱" && o.types.includes("新共享邮箱")) { const mode = sel("mode", [["共享邮箱", "使用已有邮箱"], ["新共享邮箱", "新建邮箱"]]); mode.addEventListener("change", () => { type = mode.value; draw(); }); f.append(field("申请类型", mode)); }
    f.append(extra, reason); draw();
    show(back(), head(kind[2]), card(null, f, el("div", { class: "actions" }, go, m)));
    return null;
  }

  // ------------------------------------------------------------ IT 支持
  async function pageIT(id) {
    if (id) return ticketPage(id);
    location.replace(location.hash.includes("all=1") ? "#/requests/todo" : "#/requests/new/it"); return null; // old addresses
  }
  async function pageTicketNew() {
    const r = await api("/v1/desk/tickets");
    const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
      field("问题类型", sel("category", r.categories)), field("标题", el("input", { name: "title", maxlength: 200, placeholder: "例如：收不到登录验证码" })),
      wide("问题描述", el("textarea", { name: "description", rows: 5, maxlength: 8000 }), "发生时间、出现位置、报错内容。请勿填写密码或验证码"),
      check(el("input", { type: "checkbox", name: "urgent" }), "紧急：账号被盗、误发敏感资料或无法工作", "wide"));
    const m = msgLine();
    const go = el("button", { class: "btn primary", type: "button", onclick: () => act(go, m, async () => {
      const d = formData(f); d.urgent = f.urgent.checked; const x = await api("/v1/desk/tickets", { method: "POST", body: d, form: f });
      setTimeout(() => { location.hash = `#/it/${x.id}`; }, 900); return x;
    }, { reload: false, ok: (x) => `已提交，编号 #${x.id}` }) }, "提交");
    show(back(), head("IT 支持"), el("div", { class: "grid" }, el("div", { class: "s8" }, card(null, f, el("div", { class: "actions" }, go, m))),
      stack("s4", card(h2("自助办理"), el("ul", { class: "rows" }, el("li", null, el("a", { class: "l1", href: "#/me/account" }, el("span", null, "修改密码或验证方式"), icon("go"))))), IN_CHINA ? chinaTip() : null)));
  }
  async function ticketPage(id) {
    const { ticket: t, it } = await api(`/v1/desk/tickets/${id}`);
    const m = msgLine();
    const reply = el("textarea", { rows: 4, maxlength: 4000 });
    const status = it ? sel("status", [["", "不变"], ...["新建", "处理中", "等待提问人", "已解决"].filter((s) => s !== t.status).map((s) => [s, shown(s)])], "") : null;
    const send = el("button", { class: "btn primary", type: "button", onclick: () => act(send, m, () => api(`/v1/desk/tickets/${id}`, { method: "POST", body: { message: reply.value, status: status?.value || undefined } }), { ok: "已发送" }) }, "发送");
    const close = !it && !["已解决", "已关闭"].includes(t.status) ? el("button", { class: "btn", type: "button", onclick: (e) => act(e.currentTarget, m, () => api(`/v1/desk/tickets/${id}`, { method: "POST", body: { status: "已关闭" } }), { ok: "已更新" }) }, "标记已解决") : null;
    show(back(), head(t.title, tag(t.status), t.urgent ? tag("紧急") : null), el("p", { class: "sub" }, [`#${t.id}`, t.category, fmtTime(t.created)].join(" · ")),
      el("div", { class: "grid2" },
        stack("", card(h2("问题描述"), el("p", { class: "pre-line" }, t.description || "未填写")),
          card(h2("沟通记录"), t.thread.length ? el("div", { class: "thread" }, t.thread.map((x) => el("div", { class: `msg-item${x.it ? " it" : ""}` },
            el("small", null, `${x.name}${x.it ? "（IT）" : ""} · ${fmtTime(x.at)}`), el("p", { class: "pre-line" }, x.text)))) : null,
          el("div", { class: "reply" }, el("label", { class: "field" }, "回复", reply), el("div", { class: "actions" }, status ? el("label", { class: "inline" }, "状态", status) : null, send, close, m)))),
        card(h2("详情"), kv([["提交人", t.requester], ["NetID", t.requesterNetId], ["邮箱", t.requesterEmail], ["账号地区", t.tenant], ["处理人", t.handler]]))));
  }

  // ------------------------------------------------------------ 审批：填单、进度、处理、管理表单 (12-22)
  // Forms and steps are data (tools/hr-desk/src/approvals.mjs); this only draws what it is given.
  const APV = "/v1/desk/approvals";
  // A photo of a receipt is often 5 MB: made smaller here, before it is sent. PDF and Office files go as they are.
  async function readUpload(file) {
    let blob = file; let name = file.name || "附件";
    if (/^image\//.test(file.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(name)) {
      const plain = /^image\/(jpeg|png)$/.test(file.type);
      if (!plain || file.size > 1.2e6) {
        try {
          const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
          const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
          const c = el("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
          const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
          blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85));
          name = name.replace(/\.\w+$/, "") + ".jpg";
        } catch { if (!plain) throw new Error("无法读取图片，请使用 JPG、PNG 或 PDF"); }
      }
    }
    if (blob.size > 4 * 1024 * 1024) throw new Error("文件超过 4 MB，请压缩后重试");
    const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, "")); r.onerror = () => no(new Error("无法读取文件")); r.readAsDataURL(blob); });
    return { name, data };
  }
  // A file field: each file is sent as soon as it is picked; the form then only names them.
  function fileField(f, had) {
    let list = had.map((x) => ({ ...x }));
    const ul = el("ul", { class: "rows" }); const m = msgLine();
    const input = el("input", { type: "file", multiple: true, name: f.key, id: `up-${f.key}`, accept: ".pdf,.jpg,.jpeg,.png,.webp,.heic,.docx,.xlsx,.pptx" });
    const draw = () => ul.replaceChildren(...list.map((x) => el("li", null, el("div", { class: "l1" }, el("span", null, x.name),
      el("button", { class: "btn small text", type: "button", "aria-label": `移除 ${x.name}`, onclick: () => { list = list.filter((y) => y !== x); draw(); } }, "移除")))));
    let busy = Promise.resolve();
    input.addEventListener("change", () => {
      const picked = [...input.files]; input.value = "";
      busy = busy.then(async () => {
        const bad = [];
        for (const file of picked) {
          m.say(`正在上传 ${file.name}…`);
          try { const up = await readUpload(file); const r = await call(`${APV}/files`, { method: "POST", body: up }); list.push({ id: r.id, name: r.name }); draw(); }
          catch (e) { bad.push(`${file.name}：${e.message}`); }
        }
        m.say(bad.join(" "), bad.length > 0);
      });
    });
    draw();
    const box = el("div", { class: "field wide" }, el("label", { for: `up-${f.key}` }, f.label, f.required ? "" : "（选填）"), input,
      el("small", null, `${f.help ? `${f.help} ` : ""}PDF、图片、Word、Excel、PPT，单个不超过 4 MB，最多 10 个`), ul, m);
    return { box, value: async () => { await busy; return list.map((x) => x.id); } };
  }
  // Draws the fields of a form. value() gives { key: value } once the uploads are done.
  async function formFields(fields, entities, old = {}) {
    const f = el("form", { class: "form cols", onsubmit: (e) => e.preventDefault() }); const files = [];
    for (const x of fields) {
      const label = x.required ? x.label : `${x.label}（选填）`; const v = old[x.key] ?? "";
      if (x.type === "file") { const w = fileField(x, Array.isArray(v) ? v : []); files.push([x.key, w]); f.append(w.box); continue; }
      if (x.type === "long") { f.append(wide(label, el("textarea", { name: x.key, rows: 3, maxlength: 4000 }, v), x.help)); continue; }
      if (x.type === "person") { // kept as 「姓名（邮箱）」
        const pick = await personPicker(x.label, { name: x.key, value: String(v).match(/（([^（）\s]+@[^（）\s]+)）$/)?.[1] || "", text: String(v) });
        f.append(group(label, pick.el, x.help ? el("small", null, x.help) : null)); continue;
      }
      const input = x.type === "select" || x.type === "entity" ? sel(x.key, [["", "请选择"], ...(x.type === "entity" ? entities : x.options)], v)
        : x.type === "date" ? el("input", { name: x.key, type: "date", value: v })
        : x.type === "amount" || x.type === "number" ? el("input", { name: x.key, inputmode: "decimal", autocomplete: "off", value: String(v) })
        : el("input", { name: x.key, maxlength: 200, value: v });
      f.append(field(label, input, x.help));
    }
    return { form: f, value: async () => { const d = formData(f); for (const [k, w] of files) d[k] = await w.value(); return d; } };
  }
  const stepLine = (s, i) => el("li", { class: s.result === "进行中" ? "on" : null }, el("div", { class: "l1" }, el("span", null, `${i + 1}. `, shown(s.name)), s.result ? tag(s.result) : null),
    el("div", { class: "l2" }, s.who), s.when ? el("div", { class: "l2" }, s.when) : null,
    s.people?.length ? el("div", { class: "l2" }, s.result === "进行中" ? `待 ${s.people.join("、")} 处理` : s.people.join("、"), s.fallback ? "（代为处理）" : null) : null,
    s.by ? el("div", { class: "l2" }, [s.by, s.for ? `代 ${s.for}` : null, fmtTime(s.at)].filter(Boolean).join(" · ")) : null,
    s.note ? el("p", { class: "pre-line" }, s.note) : null);

  async function pageApprovals(id, sub) {
    if (id === "new") return approvalNew(sub);
    if (id === "forms") return approvalForms(sub);
    return approvalDetail(id);
  }
  let REQ_TAB = "#/requests"; // the tab last looked at, where the detail pages go back to
  const back = (label = "申请审批", href = REQ_TAB) => el("p", { class: "back" }, el("a", { href }, "← ", el("span", null, label)));

  async function approvalNew(fid) {
    const f = await api(`${APV}/forms/${fid}`);
    const w = await formFields(f.fields, f.entities); const m = msgLine();
    const go = el("button", { class: "btn primary", type: "button", onclick: () => act(go, m, async () => {
      const values = await w.value();
      const r = await api(APV, { method: "POST", form: w.form, body: { formId: f.id, values } });
      location.hash = `#/approvals/${r.id}`;
      return r;
    }, { reload: false, ok: "已提交" }) }, "提交");
    show(back(), head(f.name), f.intro ? el("p", { class: "sub pre-line" }, f.intro) : null,
      el("div", { class: "grid" }, el("div", { class: "s8" }, card(null, w.form, el("div", { class: "actions" }, go, m))),
        el("div", { class: "s4" }, card(h2("审批流程"), el("ul", { class: "rows flow" }, f.steps.map(stepLine))))));
  }

  async function approvalDetail(id) {
    const d = await api(`${APV}/${id}`);
    const show1 = (f) => (f.type === "file" ? (f.value.length ? el("div", { class: "actions" }, f.value.map((x) => fileBtn(x.name || "附件", `${APV}/${d.id}/files/${x.id}`, "small"))) : d.filesDeleted ? "已删除" : "")
      : f.type === "long" ? el("span", { class: "pre-line" }, f.value) : f.type === "amount" && f.value !== "" ? Number(f.value).toFixed(2) : f.value === "" ? "" : String(f.value));
    const m = msgLine(); const note = el("textarea", { name: "note", rows: 2, maxlength: 1000 });
    const NEED = ["退回", "拒绝"];
    const send = (a, extra = {}) => (e) => {
      if (NEED.includes(a) && !note.value.trim()) { note.classList.add("bad-field"); note.focus(); return m.say("请填写审批意见", true); }
      if (a === "撤回" && !confirm("撤回申请？撤回后需重新填写")) return null;
      if (a === "取消休假" && !confirm("取消休假？代理权限会立即收回，并通知相关人员")) return null;
      return act(e.currentTarget, m, () => api(`${APV}/${d.id}`, { method: "POST", body: { action: a, step: d.step, round: d.round || undefined, note: note.value.trim(), ...extra } }), { ok: (r) => `状态：${shown(r.status)}` });
    };
    const has = (a) => d.actions.includes(a);
    const decide = has("同意") || has("办好") ? card(h2(has("办好") ? "办理" : "审批"),
      el("div", { class: "form" }, wide(has("办好") ? "备注（选填）" : "审批意见", note, has("办好") ? null : "退回或拒绝时必填")),
      el("div", { class: "actions" }, has("同意") ? el("button", { class: "btn primary", type: "button", onclick: send("同意") }, "同意") : null,
        has("办好") ? el("button", { class: "btn primary", type: "button", onclick: send("办好") }, d.doneLabel) : null,
        has("退回") ? el("button", { class: "btn", type: "button", onclick: send("退回") }, "退回") : null,
        has("拒绝") ? el("button", { class: "btn danger", type: "button", onclick: send("拒绝") }, "拒绝") : null, m)) : null;
    let edit = null;
    if (has("重新提交")) {
      const w = await formFields(d.fields, ["英国", "美国", "比利时", "澳洲"], Object.fromEntries(d.fields.map((f) => [f.key, f.value]))); const m2 = msgLine();
      const go = el("button", { class: "btn primary", type: "button", onclick: () => act(go, m2, async () => { const values = await w.value(); return api(`${APV}/${d.id}`, { method: "POST", form: w.form, body: { action: "重新提交", values } }); }, { ok: "已提交" }) }, "重新提交");
      edit = card(h2("修改申请"), d.returned ? el("p", { class: "note" }, `退回原因：${d.returned.note}（${d.returned.name}）`) : null, w.form, el("div", { class: "actions" }, go, m2));
    }
    const undo = has("撤回") ? el("button", { class: "btn small", type: "button", onclick: send("撤回") }, "撤回申请") : has("取消休假") ? el("button", { class: "btn small", type: "button", onclick: send("取消休假") }, "取消休假") : null;
    show(back(), head(d.title, tag(d.status)), el("p", { class: "sub" }, [d.no, `${d.requester}${d.dept ? `（${d.dept}）` : ""}`, fmtTime(d.created)].filter(Boolean).join(" · ")),
      el("div", { class: "grid" }, stack("s8", decide, edit, card(h2("内容"), kv(d.fields.map((f) => [f.label, show1(f)])), undo ? el("div", { class: "actions" }, undo, decide ? null : m) : null)),
        stack("s4", card(h2("进度"), el("ul", { class: "rows flow" }, d.steps.map(stepLine))),
          d.log ? card(null, el("details", null, el("summary", null, "操作日志"), el("p", { class: "pre-line muted" }, d.log))) : null)));
  }

  // ------------------------------------------------------------ 投诉建议 (12-26)
  // Everybody may say something, with their name here or without it on /feedback/. Only those the server names may read.
  const VC = "/v1/desk/voice";
  async function pageVoice(id) {
    if (id === "cases") return voiceCases();
    if (id) return voiceOne(id);
    const r = await api(VC); if (!r.ready) return show(top(), card(null, empty("投诉建议尚未启用")));
    const V = window.AWDPIVoiceForm, f = V.form({ people: r.people, anon: false }), m = msgLine();
    const go = el("button", { class: "btn primary", type: "button", onclick: () => { const w = f.check(); if (w) return m.say(w, true); return confirm("实名提交？处理人会看到你的姓名和部门") ? act(go, m, async () => { const x = await api(VC, { method: "POST", body: { ...f.value(), lang: I18N_EN ? "en" : "zh" } }); location.hash = `#/voice/${x.id}`; return x; }, { reload: false, ok: "已提交" }) : null; } }, "实名提交");
    show(top(), V.danger(), el("div", { class: "grid" }, stack("s8", card(h2("匿名提交"), el("p", null, "在单独的页面填写，不需要登录，系统不知道是谁写的。提交后会得到一个查询码，凭它看回复。"), el("div", { class: "actions" }, el("a", { class: "btn primary", href: "/feedback/", target: "_blank", rel: "noopener noreferrer", referrerpolicy: "no-referrer" }, "匿名提交", icon("out")))), card(h2("实名提交"), f.el, el("div", { class: "actions" }, go, m))),
      stack("s4", card(h2("谁能看"), el("ul", { class: "rows" }, r.people.map((p) => el("li", null, el("div", { class: "l1" }, p.name), el("div", { class: "l2" }, p.role)))), el("p", { class: "muted small" }, "内容加密保存，超级管理员和 IT 都打不开。3 个工作日内会有初步回应")),
        r.mine.length ? card(h2("我实名提交的", r.mine.length), el("ul", { class: "rows" }, r.mine.map((x) => el("li", null, el("a", { class: "l1", href: `#/voice/${x.id}` }, el("span", null, el("span", null, x.type), ` ${x.no}`), x.unread ? tag("有新回复") : tag(x.state)), el("div", { class: "l2" }, x.day))))) : null)));
  }
  let VC_ALL = false;
  async function voiceCases() {
    const r = await api(`${VC}/cases`); const box = el("div"); const all = el("input", { type: "checkbox", checked: VC_ALL });
    const draw = () => { VC_ALL = all.checked; const l = r.cases.filter((x) => VC_ALL || x.state !== "已结案"); box.replaceChildren(l.length ? tbl([["编号", "id"], ["类型"], ["提交人"], ["日期", "date"], ["初步回应期限", "date"], ["状态", "st"]], l.map((x) => ({ href: `#/voice/${x.id}`, cells: [[el("a", { href: `#/voice/${x.id}` }, x.no), x.unread ? [" ", tag("新")] : null], x.type, x.anon ? "匿名" : x.name, x.day, x.answerBy ? el("span", { class: x.answerBy < r.today ? "msg bad" : null }, x.answerBy) : "—", tag(x.state)] }))) : empty("暂无投诉建议")); };
    all.addEventListener("change", draw); draw(); show(top(), card(null, el("div", { class: "filters" }, check(all, "包含已结案")), box, el("p", { class: "muted small" }, "提交人排除了你的，这里不会显示")));
  }
  const voicePics = (d, ids) => (ids?.length ? el("div", { class: "actions" }, ids.map((f, i) => fileBtn(`照片 ${i + 1}`, `${VC}/${d.id}/photos/${f}`, "small"))) : null);
  async function voiceOne(id) {
    const d = await api(`${VC}/${id}`, { nocache: true }), writer = d.me === "writer", m = msgLine(), has = (a) => d.actions.includes(a); refreshHome();
    const send = (action, body, ok) => api(`${VC}/${d.id}`, { method: "POST", body: { action, ver: d.ver, ...body } }).then((x) => { ok?.(); return x; });
    const thread = d.notes.length ? el("div", { class: "thread" }, d.notes.map((n) => (["状态", "转交"].includes(n.kind) ? el("p", { class: "muted small" }, dots(n.day, n.by, n.kind === "转交" ? "转交" : n.text), n.kind === "转交" ? el("span", { class: "pre-line" }, `：${n.text}`) : null) : el("div", { class: `msg-item${n.kind === "回复" ? " it" : n.kind === "备注" ? " inner" : ""}` }, el("small", null, dots(n.kind === "备注" ? "内部备注" : n.kind === "补充" ? (writer ? "你" : "提交人补充") : "回复", n.by, n.day)), el("p", { class: "pre-line", translate: "no" }, n.text), voicePics(d, n.photos))))) : empty("暂无记录");
    let work = null;
    if (writer) { const f = window.AWDPIVoiceForm.more("补充情况"); const go = el("button", { class: "btn primary", type: "button", onclick: () => { const w = f.check(); return w ? m.say(w, true) : act(go, m, () => send("补充", f.value()), { ok: "已提交" }); } }, "提交补充"); work = card(null, f.el, el("div", { class: "actions" }, go, m)); }
    else {
      const t = el("textarea", { rows: 4, maxlength: 5000, name: "text" }), b = (label, action, cls, ask) => el("button", { class: `btn${cls ? ` ${cls}` : ""}`, type: "button", onclick: (e) => { if (["回复", "备注", "结案"].includes(action) && !t.value.trim()) { t.classList.add("bad-field"); t.focus(); return m.say(action === "结案" ? "请写明处理结果，提交人会看到" : "请填写内容", true); } return ask && !confirm(ask) ? null : act(e.currentTarget, m, () => send(action, { text: t.value }), { ok: "已保存" }); } }, label);
      const unit = sel("unit", [["", "请选择"], ...(d.units || []).map((u) => [u.id, u.name])]), ft = el("textarea", { rows: 3, maxlength: 2000 }), fm = msgLine();
      work = [card(h2("处理"), el("div", { class: "form" }, wide("内容", t, "「回复」和「结案」的内容提交人会看到，「内部备注」只有处理人看到")), el("div", { class: "actions" }, has("回复") ? b("回复", "回复", "primary") : null, has("备注") ? b("内部备注", "备注") : null, has("开始处理") ? b("开始处理", "开始处理") : null, has("结案") ? b("结案", "结案", "", "确认结案？提交人仍可补充，补充后会自动重新打开") : null, has("重新打开") ? b("重新打开", "重新打开") : null, m)),
        has("转交") && d.units.length ? card(null, el("details", null, el("summary", null, "转交给部门"), el("div", { class: "form" }, field("部门", unit), wide("建议内容", ft, "请用自己的话重写，不要写出提交人或能看出是谁的细节")), el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: (e) => (!unit.value || !ft.value.trim() ? fm.say("请选择部门并填写建议内容", true) : act(e.currentTarget, fm, () => send("转交", { unit: unit.value, text: ft.value }), { ok: "已发送给部门负责人" })) }, "转交"), fm))) : null];
    }
    show(back("投诉建议", writer ? "#/voice" : "#/voice/cases"), head(d.no, tag(d.state)), el("p", { class: "sub" }, dots(d.type, `提交于 ${d.day}`, d.answerBy ? `${d.answerBy} 前作出初步回应` : null)),
      el("div", { class: "grid" }, stack("s8", card(h2("内容"), el("p", { class: "pre-line", translate: "no" }, d.text), voicePics(d, d.photos)), card(h2(writer ? "回复" : "处理记录"), thread), work),
        writer ? null : stack("s4", card(h2("提交人"), d.anon ? el("p", null, "匿名，系统没有记录是谁") : kv([["姓名", d.name], ["部门", d.unit], ["邮箱", d.email]])), card(h2("谁能看"), el("p", null, d.readers.join("、")), d.hidden.length ? el("p", { class: "note" }, `提交人要求不给 ${d.hidden.join("、")} 看，请勿告知`) : null),
          card(null, el("details", null, el("summary", null, "打开记录"), el("ul", { class: "rows" }, d.views.map((v) => el("li", null, el("div", { class: "l2" }, `${v.day} · ${v.by}`))))))) ));
  }

  // ------------------------------------------------------------ 负责人交接 (12-26)
  // One page for everybody it concerns; the server says who somebody is in it (d.me) and what they may do (d.actions).
  const HV = "/v1/desk/handovers", HV_KIND = { 离任: "离任", 清退: "清退", 调岗: "调岗", 卸任: "卸任" };
  const hvRow = (x) => ({ href: `#/handover/${x.id}`, cells: [[el("a", { href: `#/handover/${x.id}` }, x.unit), el("span", { class: "sub2" }, HV_KIND[x.kind])], x.out, x.taker ? [x.taker, x.acting ? el("span", { class: "sub2" }, "暂代") : null] : "—", x.effOn, `${x.done} / ${x.total}`, tag(x.stage)] });
  const hvTable = (l) => tbl([["部门", "id"], ["原负责人", null, true], ["接任人", null, true], ["生效日期", "date", true], ["已收到", "num", true], ["状态", "st"]], l.map(hvRow));
  async function pageHandover(id) {
    if (id) return handoverOne(id);
    const r = await api(HV); if (!r.ready) return show(top(), card(null, empty("负责人交接尚未启用")));
    const open = r.rows.filter((x) => !["已完成", "已取消"].includes(x.stage)), old = r.rows.filter((x) => !open.includes(x));
    show(top(), card(h2("进行中", open.length || null), open.length ? hvTable(open) : empty("暂无进行中的交接"), r.hr ? el("p", { class: "muted small" }, "负责人的离任、调岗或换人获批后，这里会自动出现一条") : null), old.length ? card(h2("已结束", old.length), hvTable(old)) : null);
  }
  // Somebody who has left: how long the account is there, what is still to be handed over, Microsoft's own apps.
  const homeLeaving = (h) => show(el("div", { class: "greet" }, head(`你好，${firstName(h.name)}`)), el("div", { class: "grid" }, stack("s8", card(h2("你已离任"), el("p", null, `账号保留到 ${h.leaving.until}，只能用邮箱、Teams 聊天、自己的 OneDrive 和交接页。`), el("p", null, "个人邮件和文件请在停用前自己转走。"), el("div", { class: "actions" }, el("a", { class: "btn primary", href: "#/handover" }, "查看交接"))),
    h.todos.length ? card(h2("待办", h.todos.length), el("ul", { class: "todo" }, h.todos.map((t) => el("li", null, el("a", { href: t.link }, el("span", null, t.text), el("span", null, "处理")))))) : null, entryCard(h))));
  // What is typed and not yet handed over or saved, kept while the page is drawn again: one item at a time goes in.
  const HVD = new Map(); const hvDraft = (id) => { if (!HVD.has(id)) HVD.set(id, { notes: {}, contacts: null }); return HVD.get(id); };
  async function handoverOne(id) {
    const d = await api(`${HV}/${id}`, { nocache: true }); const is = (x) => d.me.includes(x), has = (a) => d.actions.includes(a); const post = (body) => api(`${HV}/${d.id}`, { method: "POST", body }).then((x) => { refreshHome(); return x; });
    const over = ["已完成", "已取消"].includes(d.stage), draft = hvDraft(d.id);
    // ---- the list
    const item = (x) => {
      const m = msgLine(), note = el("textarea", { rows: 2, maxlength: 2000, name: "note", "aria-label": x.text, oninput: (e) => { draft.notes[x.k] = e.target.value; } }, draft.notes[x.k] ?? x.note ?? ""); const go = (action, more = {}, ok = "已保存") => (e) => act(e.currentTarget, m, () => post({ action, item: x.k, ...more }), { ok });
      const needNote = (f, say) => (e) => { if (!note.value.trim()) { note.classList.add("bad-field"); note.focus(); return m.say(say, true); } return f(e); };
      const give = has("交出") && x.st !== "已收到", back = el("textarea", { rows: 2, maxlength: 2000, "aria-label": "退回原因" }), bm = msgLine();
      const where = x.k === "files" && d.folder.url ? el("a", { class: "btn small", href: d.folder.url, target: "_blank", rel: "noopener noreferrer" }, "打开交接文件夹", icon("out")) : null;
      return el("li", null, el("div", { class: "l1" }, x.fixed ? el("span", null, x.text) : own(x.text), tag(x.st)), x.hint && x.st === "待交" ? el("div", { class: "l2" }, x.hint) : null,
        x.back && x.st === "待交" ? el("p", { class: "note bad" }, "退回原因：", own(x.back)) : null,
        x.note && !(give && x.st === "待交") ? el("p", { class: "pre-line", translate: "no" }, x.note) : null,
        x.st !== "待交" ? el("div", { class: "l2" }, dots(x.givenOn ? `${x.givenOn} 交出` : null, x.takenOn ? `${x.takenOn} 收到` : null)) : null,
        give && x.st === "待交" ? el("div", { class: "form" }, wide("说明", note, "没有这一项的，写「无」")) : null,
        give || (has("收到") && (x.st === "已交" || (d.gone && x.st === "待交"))) || where ? el("div", { class: "actions" },
          give && x.st === "待交" ? el("button", { class: "btn small primary", type: "button", onclick: needNote((e) => act(e.currentTarget, m, () => post({ action: "交出", item: x.k, note: note.value }).then((y) => { delete draft.notes[x.k]; return y; }), { ok: "已交出" }), "请写明交接内容") }, "交出") : null,
          give && x.st === "已交" ? el("button", { class: "btn small", type: "button", onclick: go("撤回", {}, "已撤回") }, "撤回修改") : null,
          has("删事项") && !x.fixed && x.st === "待交" ? el("button", { class: "btn small text", type: "button", onclick: (e) => (confirm("删除这一项？") ? go("删事项", {}, "已删除")(e) : null) }, "删除") : null,
          has("收到") && (x.st === "已交" || (d.gone && x.st === "待交")) ? el("button", { class: "btn small primary", type: "button", onclick: go("收到", {}, "已收到") }, "已收到") : null, where, m) : null,
        has("退回") && x.st === "已交" && !d.gone ? el("details", null, el("summary", null, "退回"), el("div", { class: "form" }, wide("缺什么", back, "对方会收到邮件")), el("div", { class: "actions" }, el("button", { class: "btn small", type: "button", onclick: (e) => (back.value.trim() ? act(e.currentTarget, bm, () => post({ action: "退回", item: x.k, note: back.value }), { ok: "已退回" }) : bm.say("请写明缺什么", true)) }, "退回"), bm)) : null);
    };
    const extra = el("input", { maxlength: 120, "aria-label": "其他事项" }), em = msgLine();
    const items = card(h2("交接清单", `${d.done} / ${d.total}`), el("ul", { class: "rows handover-items" }, d.items.map(item)),
      has("加事项") ? el("details", null, el("summary", null, "添加其他事项"), el("div", { class: "form" }, wide("事项", extra)), el("div", { class: "actions" }, el("button", { class: "btn small", type: "button", onclick: (e) => (extra.value.trim() ? act(e.currentTarget, em, () => post({ action: "加事项", text: extra.value }), { ok: "已添加" }) : em.say("请填写事项", true)) }, "添加"), em)) : null);
    // ---- contacts
    const mayC = has("存联系人"); let contacts = null;
    if (d.contacts) {
      const box = el("div", { class: "contacts" }), cm = msgLine(); const KEYS = [["name", "姓名", 120], ["org", "所在机构", 160], ["role", "职务", 120], ["contact", "联系方式", 300], ["note", "关系和进展", 1000]];
      const line1 = (c = {}) => { const n = el("div", { class: "contact" }, KEYS.map(([k, label, max]) => el("label", null, label, k === "note" ? el("textarea", { rows: 1, name: k, maxlength: max }, c[k] || "") : el("input", { name: k, maxlength: max, value: c[k] || "" }))), el("button", { class: "btn small text", type: "button", onclick: () => { n.remove(); draft.contacts = read(); } }, "移除")); return n; };
      const read = () => [...box.children].map((n) => Object.fromEntries(KEYS.map(([k]) => [k, n.querySelector(`[name=${k}]`).value.trim()]))).filter((c) => Object.values(c).some(Boolean));
      const save = el("button", { class: "btn primary", type: "button", onclick: () => { const c = read(), bad = c.findIndex((x) => !x.name && !x.org); return bad >= 0 ? cm.say("每位联系人至少填姓名或机构", true) : act(save, cm, () => post({ action: "存联系人", contacts: c, ver: d.ver }).then((y) => { draft.contacts = null; return y; }), { ok: "已保存" }); } }, "保存联系人");
      box.addEventListener("input", () => { draft.contacts = read(); }); const have = draft.contacts?.length ? draft.contacts : d.contacts; if (draft.contacts && mayC) cm.say("有未保存的修改");
      if (mayC) box.append(...(have.length ? have : [{}]).map(line1));
      contacts = card(h2("外部联系人", d.contacts.length || null), el("p", { class: "muted small" }, "只有原负责人、现任负责人和上级负责人能看。求助者的资料不要写在这里，捐赠人和合作伙伴的详细资料放在所属地区的受限站点"),
        mayC ? [box, el("div", { class: "actions" }, el("button", { class: "btn", type: "button", onclick: () => { const n = line1(); box.append(n); n.querySelector("input").focus(); } }, "添加一位"), save, cm)]
          : d.contacts.length ? tbl(KEYS.map(([, l], i) => [l, i === 4 ? "long" : i === 0 ? "id" : null, true]), d.contacts.map((c) => ({ cells: KEYS.map(([k]) => (c[k] ? own(c[k]) : "—")) }))) : empty("暂无联系人"));
    } else if (d.contactCount && is("hr")) contacts = card(h2("外部联系人", d.contactCount), el("p", { class: "muted small" }, "内容只有原负责人、现任负责人和上级负责人能看"));
    // ---- what the systems still have in the person's name
    const auto = d.auto.length ? card(h2("仍在原负责人名下", d.auto.length), el("p", { class: "muted small" }, "改成接任人后，这里会自动消失"), el("ul", { class: "rows" }, d.auto.map((x) => el("li", null, el("div", { class: "l1" }, el("span", null, `${x.text}（${x.n}）`), x.link ? el("a", { href: x.link }, "去更改") : el("span", { class: "muted small" }, "由 IT 更改")), el("div", { class: "l2" }, own(x.names.join("、"))))))) : null;
    // ---- HR
    const cards = [];
    if (has("定接任人")) {
      const m = msgLine(), who = sel("person", [["", "请选择"], ...d.people.map((p) => [p.id, p.from ? `${p.name}（${p.from} 调入）` : p.in && !p.main ? `${p.name}（副岗位）` : p.name])]), role = sel("role", [...d.roles.map((r) => [r.id, r.name]), ["", "保持现有岗位"]]); const fr = field("新岗位", role); if (d.roles.length) role.value = d.roles[0].id; const look = () => { fr.hidden = !d.roles.length || !d.people.find((p) => p.id === who.value)?.main; }; who.addEventListener("change", look); look();
      const go = el("button", { class: "btn primary", type: "button", onclick: () => (who.value ? act(go, m, () => post({ action: "定接任人", personId: who.value, roleId: fr.hidden ? "" : role.value }), { ok: "已指定，已邮件通知" }) : m.say("请选择接任人", true)) }, "指定接任人");
      const f = d.people.length ? [el("div", { class: "form" }, field("接任人", who, d.suggested ? `本部门在职成员，含已获批调入的。原负责人推荐：${d.suggested}` : "本部门在职成员，含已获批调入的"), fr), el("div", { class: "actions" }, go, m)] : null;
      const none = el("p", { class: f ? "muted small" : null }, "名单里没有合适的人：先办理入职，或把成员调入本部门，再回来指定。", el("a", { href: "/hr/#/people" }, "人事工作台"));
      cards.push(d.takerEmail && !d.acting ? card(null, el("details", null, el("summary", null, "更换接任人"), f, none)) : card(h2("指定接任人"), f, none));
    }
    if (has("确认完成")) {
      const m = msgLine(), left = d.total - d.done, why = el("textarea", { rows: 2, maxlength: 2000 });
      const go = el("button", { class: left ? "btn" : "btn primary", type: "button", onclick: () => (left && !why.value.trim() ? m.say("请写明原因", true) : confirm("确认交接完成？完成后清单不能再改") ? act(go, m, () => post({ action: "确认完成", note: why.value }), { ok: "已完成" }) : null) }, "确认交接完成");
      const inner = [left ? el("div", { class: "form" }, wide("原因", why, `还有 ${left} 项没有收到，仍要结束请写明原因`)) : el("p", null, "接任人已收到全部内容。"), el("div", { class: "actions" }, go, m)];
      cards.push(left ? card(null, el("details", null, el("summary", null, "提前结束交接"), inner)) : card(h2("确认完成"), inner));
    }
    if (has("提前停用")) { const m = msgLine(); cards.push(card(null, el("details", null, el("summary", null, "提前停用账号"), el("p", null, "停用后，本人不能再用邮箱、聊天和 OneDrive，约 15 分钟内生效。"), el("div", { class: "actions" }, el("button", { class: "btn danger", type: "button", onclick: (e) => (confirm(`停用 ${d.out} 的账号？`) ? act(e.currentTarget, m, () => post({ action: "提前停用" }), { ok: "已提交" }) : null) }, "停用账号"), m)))); }
    // ---- the people, the days, the places
    const chatSay = { 已建: null, 建群中: "正在建群", 没有权限: "群聊没有建成，IT 正在处理", 未建成: "群聊没有建成，请手动拉群" }[d.chat.state];
    const places = d.folder.url || d.chat.url || chatSay || d.folder.error ? card(h2("文件夹和群聊"), el("div", { class: "actions" }, d.folder.url ? el("a", { class: "btn", href: d.folder.url, target: "_blank", rel: "noopener noreferrer" }, "交接文件夹", icon("out")) : null, d.chat.url ? el("a", { class: "btn", href: d.chat.url, target: "_blank", rel: "noopener noreferrer" }, "Teams 群聊", icon("out")) : null),
      chatSay ? el("p", { class: "muted small" }, chatSay) : null, d.folder.error ? el("p", { class: "muted small" }, "交接文件夹没有建成，系统每天重试") : null, el("p", { class: "muted small" }, "文件放进文件夹，不要只发在群里：发送人的账号停用后会打不开")) : null;
    const facts = card(h2("交接双方"), kv([["原负责人", d.out], [d.acting ? "暂代负责人" : "接任人", d.taker || "待指定"], ["上级负责人", d.upper?.name], ["人事", d.hrName], ["交接原因", HV_KIND[d.kind]], ["职责转交", d.transferredOn ? `${d.transferredOn}（已转交）` : d.effOn], ["账号保留到", d.closed ? "" : d.graceEnd], ["账号停用", d.closedOn], ["完成日期", over ? d.doneOn : ""]]));
    const say = { out: d.gone ? null : over ? null : `${d.transferredOn ? "" : `${d.effOn} 起职责转给接任人。`}请逐项写明并点「交出」，对方核对后点「已收到」`, taker: over ? null : d.gone ? "原负责人的账号已停用。请自己核对资料，确认后点「已收到」" : "对方交出后，核对无误点「已收到」，缺内容的退回" };
    const hint = is("out") ? say.out : is("taker") ? say.taker : null;
    show(HOME?.leaving ? back("首页", "#/") : back("负责人交接", "#/handover"), head(`负责人交接 · ${d.unit}`, tag(d.stage)), hint ? el("p", { class: "sub" }, hint) : null,
      el("div", { class: "grid" }, stack("s8", is("hr") ? cards : null, items, contacts, auto), stack("s4", facts, places, d.log?.length ? card(null, el("details", null, el("summary", null, "操作日志"), el("p", { class: "pre-line muted", translate: "no" }, d.log.join("\n")))) : null)));
  }

  // ------------------------------------------------------------ 推荐信 (12-26)
  // Asked of one colleague by name. The colleague writes here and signs; the server makes the PDF.
  const LTR = "/v1/desk/letters"; const LTR_LANG = { 中文: "中文", English: "英文" };
  const letterRow = (x, mine) => el("li", null, el("a", { class: "l1", href: `#/letters/${x.id}` }, el("span", null, mine ? `推荐信 · ${x.referee}` : `推荐信 · ${x.applicant}`), tag(x.status)),
    el("div", { class: "l2" }, dots(fmtDay(x.created), x.lang, x.due && x.status === "待撰写" ? `希望 ${x.due} 前完成` : null, x.sent ? `已于 ${x.sent} 发送` : null)));
  const letterFiles = (x) => x.files.map((l) => fileBtn(x.files.length > 1 ? `下载${LTR_LANG[l]}版` : "下载 PDF", `${LTR}/${x.id}/files/${l === "English" ? "en" : "zh"}`, "primary"));
  async function pageLetters(id) {
    if (id === "new") return letterNew();
    if (!id) { location.replace("#/requests/mine"); return null; }
    const d = await api(`${LTR}/${id}`);
    return d.me === "referee" && d.status === "待撰写" ? letterWrite(d) : letterView(d);
  }
  async function letterNew() {
    const r = await api(LTR);
    if (!r.canAsk) return show(back(), head("推荐信"), card(null, empty(r.ready ? "人员档案通过审批后可以申请" : "推荐信功能尚未启用")));
    const pick = await personPicker("推荐人", { name: "referee" }); const m = msgLine();
    const f = el("form", { class: "form cols", onsubmit: (e) => e.preventDefault() }, group("推荐人", pick.el, el("small", null, "共事过的同事，须有 AWDPI 账号")), field("语言", sel("lang", r.langs)),
      wide("用途", el("textarea", { name: "purpose", rows: 2, maxlength: 500, placeholder: "例如：申请伦敦政治经济学院社会政策硕士，2027 年秋季入学" })),
      field("收信人（选填）", el("input", { name: "recipient", maxlength: 120, placeholder: "例如：Admissions Committee" }), "写在信的开头"), field("希望完成日期（选填）", el("input", { name: "due", type: "date", min: r.today })),
      wide("需要推荐人知道的信息（选填）", el("textarea", { name: "note", rows: 5, maxlength: 4000, placeholder: "希望重点写的经历、字数要求、项目链接等" })),
      wide("交付方式", sel("delivery", [["申请人下载", "写好后由我下载"], ["推荐人发送", "保密，由推荐人直接发送给对方"]]), "选保密后，你只能看到是否写好和是否发出，看不到内容"));
    const go = el("button", { class: "btn primary", type: "button", onclick: () => act(go, m, async () => { const x = await api(LTR, { method: "POST", form: f, body: formData(f) }); location.hash = `#/letters/${x.id}`; return x; }, { reload: false, ok: "已提交，已邮件通知推荐人" }) }, "提交");
    show(back(), head("推荐信"), el("div", { class: "grid" }, el("div", { class: "s8" }, card(null, f, el("div", { class: "actions" }, go, m))),
      el("div", { class: "s4" }, card(h2("流程"), el("ul", { class: "rows flow" }, ["推荐人收到邮件和待办", "推荐人写正文、签名", "系统排版，生成 PDF"].map((t, i) => el("li", null, el("div", { class: "l1" }, el("span", null, `${i + 1}. `, t)))))))));
  }
  const letterFacts = (d) => kv([["用途", el("span", { class: "pre-line" }, d.purpose)], ["语言", d.lang], ["收信人", d.recipient], ["希望完成日期", d.due], ["交付方式", d.delivery === "推荐人发送" ? "保密，由推荐人直接发送" : "申请人下载"], ["补充信息", d.note ? el("span", { class: "pre-line" }, d.note) : ""]]);
  function letterView(d) {
    const m = msgLine(); const mine = d.me === "applicant"; const secret = d.delivery === "推荐人发送";
    const send = (action, ask, ok) => (e) => (!ask || confirm(ask) ? act(e.currentTarget, m, () => api(`${LTR}/${d.id}`, { method: "POST", body: { action } }), { ok }) : null);
    const has = (a) => d.actions.includes(a);
    const say = { 待撰写: `等待 ${d.referee} 撰写，超过 3 天系统会提醒`, 已完成: mine ? (secret ? (d.sent ? `${d.referee} 已于 ${d.sent} 直接发送给对方` : `${d.referee} 已写好，将直接发送给对方`) : "推荐信已写好") : secret ? (d.sent ? `已于 ${d.sent} 发送` : "申请人要求保密，请下载后直接发送给对方，不要转给申请人") : "申请人可以下载这封信", 已婉拒: d.reply ? `留言：${d.reply}` : mine ? "推荐人这次不方便，可以另选一位" : "", 已作废: d.reply ? `原因：${d.reply}` : "" }[d.status];
    const buttons = [...letterFiles(d), has("已发送") ? el("button", { class: "btn", type: "button", onclick: send("已发送", null, "已通知申请人") }, "标记已发送") : null,
      has("修改") ? el("button", { class: "btn", type: "button", onclick: send("修改", "修改这封信？现在这一版会立即失效，核验时查不到", "可以修改了") }, "修改") : null,
      has("撤回") ? el("button", { class: "btn", type: "button", onclick: send("撤回", "撤回申请？", "已撤回") }, "撤回申请") : null, mine && d.status === "已婉拒" ? el("a", { class: "btn", href: "#/letters/new" }, "重新申请") : null].filter(Boolean);
    show(back(), head(mine ? `推荐信 · ${d.referee}` : `推荐信 · ${d.applicant}`, tag(d.status)), el("p", { class: "sub" }, dots(d.no, fmtTime(d.created))),
      el("div", { class: "grid" }, stack("s8", say || buttons.length ? card(null, say ? el("p", null, say) : null, buttons.length ? el("div", { class: "actions" }, buttons, m) : null) : null, card(h2("申请内容"), letterFacts(d)))));
  }
  function letterWrite(d) {
    const signing = window.AWDPISign({ el, group, field, check, msgLine, key: `desk.signature.${d.refereeEmail}`, names: [d.need.includes("中文") ? d.signer?.name : "", d.signer?.nameEn, d.signer?.name, d.referee], en: d.need[0] === "English" }); // photo, drawn, or typed (sign.js)
    const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() }); const areas = {}; const state = el("small", { class: "muted", role: "status" }); const m = msgLine();
    const to = el("input", { name: "recipient", maxlength: 120, value: d.recipient, placeholder: "例如：Admissions Committee" });
    f.append(field("收信人（选填）", to, d.need.length > 1 ? "两封信都会用，不填则写通用称呼" : d.need[0] === "English" ? "不填则写 To whom it may concern" : "不填则写「尊敬的老师、同事」"));
    for (const l of d.need) {
      const n = el("small"); const t = areas[l] = el("textarea", { name: `text_${l}`, rows: 16, maxlength: d.max, lang: l === "English" ? "en" : "zh" }, d.draft[l] || "");
      const count = () => { n.textContent = `${t.value.trim().length} 字符，至少 ${d.min}。换行即分段`; }; t.addEventListener("input", count); count(); const w = wide(d.need.length > 1 ? `正文（${LTR_LANG[l]}）` : "正文", t); w.append(n); f.append(w);
    }
    // Saved by itself, one save after the other; a page left open elsewhere is refused instead of overwriting.
    let ver = d.ver, timer = 0, busy = Promise.resolve(), dirty = false, tries = 0, unsure = []; const texts = () => Object.fromEntries(d.need.map((l) => [l, areas[l].value])); const seq = SEQ;
    const save = () => { clearTimeout(timer); busy = busy.then(async () => { if (!dirty) return; dirty = false; state.textContent = "正在保存…"; const body = { texts: texts(), recipient: to.value };
      // No answer: it may have been stored all the same. The next save names what it may be, so that it is not taken for somebody else's (12-28).
      const r = await call(`${LTR}/${d.id}`, { method: "POST", body: { action: "草稿", ver, ...body, ...(unsure.length ? { before: unsure } : {}) } }).catch((e) => { dirty = true; state.textContent = e.message; if (!e.status || e.status >= 500) { unsure = [...unsure, body].slice(-3); if (seq === SEQ) timer = setTimeout(() => save().catch(() => {}), Math.min(30000, 2000 * 2 ** tries++)); } throw e; }); ver = r.ver; tries = 0; unsure = []; forget(`${LTR}/${d.id}`); state.textContent = "草稿已保存"; }); busy.catch(() => {}); const now = busy; busy = busy.catch(() => {}); return now; };
    f.addEventListener("input", () => { dirty = true; clearTimeout(timer); timer = setTimeout(() => save().catch(() => {}), 1500); });
    addEventListener("hashchange", () => { if (dirty && seq !== SEQ) save().catch(() => {}); }, { once: true });
    const signBox = card(h2("签名"), signing.el);
    // looking at it, making it
    const seen = el("div", { class: "actions", hidden: true });
    const view1 = el("button", { class: "btn", type: "button", onclick: () => act(view1, m, async () => {
      const r = await call(`${LTR}/${d.id}`, { method: "POST", body: { action: "预览", texts: texts(), recipient: to.value, signature: signing.value() || undefined } }).catch((e) => { markBad(all, e.fields); throw e; });
      seen.hidden = false; seen.replaceChildren(...r.files.map((x) => el("button", { class: "btn small", type: "button", onclick: () => openFile(x) }, r.files.length > 1 ? `打开${LTR_LANG[x.lang]}预览` : "打开预览"))); if (r.files.length === 1) openFile(r.files[0]); return r;
    }, { reload: false, ok: "预览已生成" }) }, "预览");
    const go = el("button", { class: "btn primary", type: "button", onclick: () => { if (!signing.value()) { signing.missing(); return m.say("请先签名", true); } if (!confirm(d.delivery === "推荐人发送" ? "生成推荐信？生成后由你下载并发送给对方" : `生成推荐信？生成后 ${d.applicant} 会收到通知并可以下载`)) return null;
      return act(go, m, async () => { await save(); return api(`${LTR}/${d.id}`, { method: "POST", form: all, body: { action: "生成", ver, texts: texts(), recipient: to.value, signature: signing.value() } }); }, { ok: "已生成" }); } }, "生成推荐信");
    const why = el("textarea", { rows: 2, maxlength: 1000 }), nm = msgLine(); const no = el("button", { class: "btn danger", type: "button", onclick: () => (confirm("婉拒这份申请？草稿会删除") ? act(no, nm, () => { dirty = false; clearTimeout(timer); return api(`${LTR}/${d.id}`, { method: "POST", body: { action: "婉拒", reply: why.value } }); }, { ok: "已通知申请人" }) : null) }, "婉拒");
    const s = d.signer, en = d.need.includes("English"), zh = d.need.includes("中文"); const lines = (x) => [x.name, x.role, x.unit].filter(Boolean).join("，");
    const all = el("div", { class: "stack s8" }, card(h2("撰写推荐信"), f, state), signBox, card(null, el("div", { class: "actions" }, go, view1, m), seen));
    show(back(), head(`推荐信 · ${d.applicant}`, tag(d.status)), el("p", { class: "sub" }, dots(d.due ? `希望 ${d.due} 前完成` : null, d.lang)),
      el("div", { class: "grid" }, all, stack("s4", card(h2("申请内容"), letterFacts(d)), d.about ? card(h2("申请人"), kv([["姓名", [d.about.name, d.about.nameEn].filter((x, i, l) => x && l.indexOf(x) === i).join(" · ")], ["部门", d.about.unit], ["岗位", d.about.role], ["开始日期", d.about.start]])) : null,
        card(h2("信末署名"), s ? kv([["中文", zh ? lines(s) : ""], ["英文", en ? lines({ name: s.nameEn, role: s.roleEn, unit: s.unitEn }) : ""]]) : el("p", { class: "muted small" }, "你还没有人员档案，信上只写姓名和邮箱"),
          s && en && !s.roleEn ? el("p", { class: "note" }, "岗位没有英文名，英文信不会写职务。可请人力资源与行政部补上") : null,
          s ? el("p", { class: "muted small" }, "取自人员档案，有误请联系人力资源与行政部") : null),
        card(null, el("details", null, el("summary", null, "不方便写"), el("div", { class: "form" }, wide("留言（选填）", why, "会发给申请人")), el("div", { class: "actions" }, no, nm))))));
  }

  // 审批记录 (12-23): all requests of one form as a table. The server sends only the rows this person may see.
  const REC = { form: "", from: "", to: "", entity: "", status: "", q: "" };
  const REC_VOID = ["已拒绝", "已撤回"]; const REC_MAX = 300; // void ones are not counted in the total; the page shows 300, the file has all
  async function pageRecords(fid) {
    const { forms } = await api("/v1/desk/approval-records");
    if (!forms.length) return show(top(), card(null, empty("暂无审批记录")));
    const known = forms.length > 1 ? ["all", ...forms.map((f) => f.id)] : [forms[0].id];
    const id = [fid, REC.form].find((x) => known.includes(x)) || known[0]; const all = id === "all";
    const r = await api(`/v1/desk/approval-records/${id}`); if (REC.form !== id) Object.assign(REC, { form: id, entity: "", status: "", q: "" });
    // Every row knows the table it is from: with 全部表单 there are several, and only what they have in common is a column.
    const tables = all ? r.tables : [r]; const every = tables.flatMap((t) => t.rows.map((x) => ({ ...x, t }))).sort((a, b) => Number(b.id) - Number(a.id));
    const money = (n) => n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const say = (c, v, x) => (v === undefined ? "" : c.type === "amount" ? money(Number(v)) : c.type === "file" ? (x.filesDeleted ? "已删除" : `${v} 个附件`) : v);
    const nowBy = (x) => (x.now ? [x.now.step, x.now.people.join("、")].filter(Boolean).join("：") : "");
    const pick = known.length > 1 ? sel("recForm", [["all", "全部表单"], ...forms.map((f) => [f.id, f.status === "启用" ? f.name : `${f.name}（${shown(f.status)}）`])], id) : null;
    pick?.addEventListener("change", () => { location.hash = `#/requests/records/${pick.value}`; });
    const from = el("input", { type: "date", value: REC.from }), to = el("input", { type: "date", value: REC.to });
    const ents = [...new Set(every.map((x) => x.entity).filter(Boolean))]; const ent = ents.length > 1 ? sel("recEntity", [["", "全部机构"], ...ents], REC.entity) : null;
    const st = sel("recStatus", [["", "全部状态"], ...[...new Set(every.map((x) => x.status))].map((x) => [x, shown(x)])], REC.status);
    const q = el("input", { type: "search", value: REC.q, placeholder: "编号、申请人、部门或内容" });
    const box = el("div"); const sum = el("p", { class: "sub num recsum" }); const m = msgLine(); let rows = [];
    const out = el("button", { class: "btn primary", type: "button", onclick: () => act(out, m, () => saveRecords(id, tables, rows, say), { reload: false, ok: "已导出" }) }, "导出 Excel");
    const clip = (v) => el("span", { class: "clip", title: v, translate: "no" }, v);
    const cash = (x, v, cls) => (v === "" ? "" : x.currency ? [v, el("span", { class: cls }, ` ${x.currency}`)] : v);
    // header, kind, name it on a phone, what a row has there; "x" is left out on a phone
    const middle = all
      ? [["表单", "nowrap", false, (x) => x.t.form.name], ["内容", "long x", false, (x) => clip(x.main)], ["金额", "num", true, (x) => cash(x, x.amount === undefined ? "" : money(x.amount), "")], ["机构", "nowrap x", false, (x) => x.entity]]
      : r.columns.map((c) => { const words = c.type === "long" || c.type === "text"; return [c.label, c.type === "amount" ? "num" : words ? "long x" : "nowrap x", c.type === "amount", (x) => { const v = say(c, x.values[c.key], x); return c.type === "amount" ? cash(x, v, "cur") : words ? clip(v) : v; }]; });
    const cols = [
      ["编号", "id", false, (x) => [el("a", { href: `#/approvals/${x.id}` }, x.no), el("span", { class: "sub2" }, [x.requester, x.dept].filter(Boolean).join(" · "))]],
      ["状态", "st", false, (x) => [tag(x.status), x.now ? el("span", { class: "sub2" }, nowBy(x)) : null]], ["提交日期", "nowrap", false, (x) => fmtDay(x.created)], ...middle,
      ["审批人", "nowrap x", false, (x) => [...new Set(x.steps.filter((s) => s.result !== "退回").map((s) => s.by))].join("、")], ["完成日期", "nowrap x", false, (x) => fmtDay(x.closedAt)]];
    const draw = () => {
      Object.assign(REC, { from: from.value, to: to.value, entity: ent?.value || "", status: st.value, q: q.value }); const t = REC.q.trim().toLowerCase();
      rows = every.filter((x) => { const d = fmtDay(x.created);
        return (!REC.from || d >= REC.from) && (!REC.to || d <= REC.to) && (!REC.entity || x.entity === REC.entity) && (!REC.status || x.status === REC.status)
          && (!t || [x.no, x.requester, x.email, x.dept, x.t.form.name, ...Object.values(x.values)].some((v) => String(v).toLowerCase().includes(t))); });
      const total = new Map(); for (const x of rows) if (x.amount !== undefined && !REC_VOID.includes(x.status)) total.set(x.currency, (total.get(x.currency) || 0) + x.amount);
      sum.replaceChildren(...dots(`共 ${rows.length} 条`, total.size ? "金额合计（不含已拒绝和已撤回）" : null, ...[...total].map(([c, n]) => `${c} ${money(n)}`.trim()), rows.length > REC_MAX ? `显示最近 ${REC_MAX} 条，导出包含全部` : null));
      out.disabled = !rows.length;
      const table = tbl(cols, rows.slice(0, REC_MAX).map((x) => ({ href: `#/approvals/${x.id}`, cells: cols.map((c) => c[3](x)) })));
      table.firstChild.classList.add("rec"); box.replaceChildren(rows.length ? table : empty(every.length ? "没有符合条件的记录" : "暂无审批记录"));
    };
    for (const i of [from, to, ent, st]) i?.addEventListener("change", draw); q.addEventListener("input", draw); draw();
    // 多维表格 of this form, for those who may open it; one per 机构 where the form is split.
    const sheets = (!all && r.sheets) || []; const go = (u) => window.open(u, "_blank", "noopener");
    const sheet = sheets.length === 1 ? el("a", { class: "btn", href: sheets[0].url, target: "_blank", rel: "noopener noreferrer" }, "打开多维表格") : sheets.length ? sel("recSheet", [["", "打开多维表格"], ...sheets.map((s) => [s.url, s.name])], "") : null;
    if (sheets.length > 1) sheet.addEventListener("change", () => { if (sheet.value) go(sheet.value); sheet.value = ""; });
    show(top(m, sheet, out), card(null, el("div", { class: "filters tight" }, pick ? el("label", null, "表单", pick) : null, el("label", null, "提交日期从", from), el("label", null, "到", to), ent ? el("label", null, "机构", ent) : null, el("label", null, "状态", st), el("label", { class: "grow" }, "搜索", q)), sum, box));
  }
  // What is on the page now, one sheet per form.
  async function saveRecords(id, tables, rows, say) {
    const tr = window.AWDPI_TR || ((x) => x); const T = { amount: "money", number: "number", date: "date" }; const W = { long: 40, text: 24, amount: 12, number: 10, date: 12, entity: 10, file: 10, select: 14 };
    const sheets = tables.map((r) => ({
      name: tr(r.form.name),
      cols: [["编号", "text", 14], ["提交日期", "date", 12], ["申请人", "text", 16], ["申请人邮箱", "text", 28], ["部门", "text", 18], ...r.columns.map((c) => [c.label, T[c.type] || "text", W[c.type] || 14]), ["状态", "text", 10], ["当前步骤", "text", 24], ["审批过程", "text", 44], ["完成日期", "date", 12]].map(([label, type, width]) => ({ label: tr(label), type, width })),
      rows: rows.filter((x) => x.t === r).map((x) => [x.no, fmtDay(x.created), x.requester, x.email, x.dept,
        ...r.columns.map((c) => { const v = x.values[c.key]; return ["amount", "number", "date"].includes(c.type) ? v : ["text", "long"].includes(c.type) ? v : tr(String(say(c, v, x))); }), tr(shown(x.status)),
        x.now ? [tr(x.now.step), x.now.people.join("、")].filter(Boolean).join("：") : "", x.steps.map((s) => `${tr(s.step)}：${s.by} ${tr(shown(s.result))} ${fmtDay(s.at)}`).join("\n"), fmtDay(x.closedAt)]),
    })).filter((s) => s.rows.length);
    await api(`/v1/desk/approval-records/${id}`, { method: "POST", body: { n: rows.length } });
    const url = URL.createObjectURL(window.AWDPI_XLSX(sheets)); const a = el("a", { href: url, download: `${tr("审批记录")}_${id === "all" ? tr("全部表单") : sheets[0].name}_${today()}.xlsx` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // 审批表单: everything about a form is edited here; what is already under way keeps the form it started with.
  const TYPE_NAME = [["text", "单行文字"], ["long", "多行文字"], ["amount", "金额"], ["number", "数字"], ["select", "单选"], ["date", "日期"], ["entity", "机构"], ["person", "成员"], ["file", "附件"]];
  const WHO_NAME = [["head", "申请人的部门负责人"], ["upper", "申请人的上级部门负责人"], ["unit", "指定部门的负责人"], ["role", "指定角色"], ["people", "指定成员"]];
  // 多维表格: the same rule as in approvals.mjs (PERSONAL): fields named like this stay out unless somebody ticks them.
  const PERSONAL = /联系方式|电话|手机|微信|邮箱|地址|账号|账户|卡号|证件|护照|身份证|(^|[^发])生日|出生|健康|病/;
  const inTable = (f) => f.type !== "file" && (f.table ?? !PERSONAL.test(f.label || ""));
  const OP_NAME = [[">", "超过"], [">=", "不低于"], ["<", "低于"], ["<=", "不超过"], ["=", "是"], ["!=", "不是"]];
  async function approvalForms(fid) {
    const r = await api("/v1/desk/approval-forms");
    const f = fid === "new" ? null : r.forms.find((x) => x.id === fid);
    if (fid === "new" || f) return approvalFormEdit(r, f);
    const rows = r.forms.map((x) => {
      const m = msgLine(); const next = x.status === "启用" ? "停用" : "启用"; const may = x.status !== "待启用" || r.admin;
      return { cells: [[el("a", { href: `#/approvals/forms/${x.id}` }, x.name), el("span", { class: "sub2" }, `${x.fields.length} 个字段，${x.steps.length} 个审批步骤`)], x.ownerName || "超级管理员", tag(x.status),
        [may ? el("button", { class: "btn small", type: "button", onclick: (e) => act(e.currentTarget, m, () => api(`/v1/desk/approval-forms/${x.id}`, { method: "POST", body: { status: next } }), { ok: `已${next}` }) }, next) : null,
          x.status !== "启用" ? el("button", { class: "btn small danger", type: "button", onclick: (e) => { if (confirm(`删除「${x.name}」？已提交的申请不受影响，删除后可在 SharePoint 回收站恢复`)) act(e.currentTarget, m, () => api(`/v1/desk/approval-forms/${x.id}`, { method: "POST", body: { action: "delete" } }), { ok: "已删除" }); } }, "删除") : null, m]] };
    });
    const add = el("a", { class: "btn primary", href: "#/approvals/forms/new" }, "新建表单");
    show(CUR === "forms" ? top(add) : [back(), head("审批表单", add)], el("p", { class: "sub" }, r.admin ? "修改后对新申请生效" : "修改后对新申请生效，新建的表单需超级管理员启用"),
      card(null, rows.length ? tbl([["表单", "id"], ["管理部门", null, true], ["状态", "st"], ["", "act"]], rows) : empty("暂无表单")));
  }
  function approvalFormEdit(r, old) {
    const F = old ? JSON.parse(JSON.stringify(old)) : { name: "", intro: "", ownerUnit: r.mine?.[0] || "", fields: [{ key: "f1", label: "", type: "text", required: true }], steps: [{ name: "部门负责人", who: { kind: "head" } }], finish: null, sort: 50 };
    F.table = { on: true, edit: false, also: null, ...(F.table || {}) };
    const units = r.mine ? r.units.filter((u) => r.mine.includes(u.id)) : r.units;
    const on = (node, fn, ev = "input") => { node.addEventListener(ev, () => fn(node.type === "checkbox" ? node.checked : node.value)); return node; };
    const move = (list, i, d) => { const [x] = list.splice(i, 1); list.splice(i + d, 0, x); draw(); };
    const tools = (list, i, what) => el("span", { class: "tools" },
      el("button", { class: "btn small text", type: "button", disabled: i === 0, "aria-label": `${what}上移`, onclick: () => move(list, i, -1) }, "上移"),
      el("button", { class: "btn small text", type: "button", disabled: list.length < 2, "aria-label": `移除${what}`, onclick: () => { list.splice(i, 1); draw(); } }, "移除"));
    const fieldBox = el("div"); const stepBox = el("div"); const endBox = el("div"); const sheetBox = el("div"); const m = msgLine();
    let n = F.fields.length;
    const newKey = () => { do n++; while (F.fields.some((x) => x.key === `f${n}`)); return `f${n}`; };
    // Who: the kind, then what it needs.
    const whoInputs = (w, set, extra) => {
      const kinds = extra ? [["requester", "申请人本人"], ...WHO_NAME] : WHO_NAME;
      const out = [field("审批人", on(sel("", kinds, w.kind), (v) => { set(v === "role" ? { kind: v, role: r.roles[0] } : v === "unit" ? { kind: v, unit: r.units[0]?.id } : { kind: v }); draw(); }, "change"))];
      if (w.kind === "unit") out.push(field("部门", on(sel("", r.units.map((u) => [u.id, u.name]), w.unit), (v) => { w.unit = v; }, "change")));
      if (w.kind === "role") out.push(field("角色", on(sel("", r.roles.map((x) => [x, shown(x)]), w.role), (v) => { w.role = v; }, "change"), "机构负责人和财务按表单中的机构确定"));
      if (w.kind === "people") out.push(field("工作邮箱", on(el("input", { value: (w.emails || []).join(", ") }), (v) => { w.emails = v.split(/[;,，；\s]+/).filter(Boolean); }), "多人用逗号分隔，一人审批即可"));
      return out;
    };
    function draw() {
      fieldBox.replaceChildren(...F.fields.map((x, i) => { const tick = F.table.on && x.type !== "file" ? el("input", { type: "checkbox", checked: inTable(x) }) : null; tick?.addEventListener("change", () => { x.table = tick.checked; }); return el("fieldset", { class: "edit-row" }, el("legend", null, `字段 ${i + 1}`), tools(F.fields, i, `字段 ${i + 1}`),
        el("div", { class: "form cols" }, field("名称", on(el("input", { name: `fields.${i}`, maxlength: 40, value: x.label || "" }), (v) => { x.label = v; if (tick && x.table === undefined) tick.checked = inTable(x); })),
          field("类型", on(sel("", TYPE_NAME, x.type), (v) => { x.type = v; draw(); }, "change")),
          x.type === "select" ? wide("选项", on(el("textarea", { rows: 3 }, (x.options || []).join("\n")), (v) => { x.options = v.split("\n").map((t) => t.trim()).filter(Boolean); }), "每行一个") : null,
          field("提示（选填）", on(el("input", { maxlength: 200, value: x.help || "" }), (v) => { x.help = v; })),
          el("div", { class: "ticks" }, check(on(el("input", { type: "checkbox", checked: !!x.required }), (v) => { x.required = v; }, "change"), "必填"), tick ? check(tick, "进多维表格") : null))); }));
      const w8 = F.table.also; const perEntity = w8?.kind === "role" && ["主体负责人", "财务管理员"].includes(w8.role) && F.fields.some((x) => x.type === "entity");
      sheetBox.replaceChildren(check(on(el("input", { type: "checkbox", checked: F.table.on }), (v) => { F.table.on = v; draw(); }, "change"), "自动同步到多维表格"),
        ...(F.table.on ? [el("div", { class: "form cols" },
          field("还有谁能看", on(sel("table", [["", "无"], ["unit", "管理部门成员"], ["role", "指定角色"], ["people", "指定成员"]], w8?.kind || ""), (v) => { F.table.also = !v ? null : v === "role" ? { kind: v, role: r.roles[0] } : { kind: v }; draw(); }, "change"), "管理部门负责人始终能看"),
          w8?.kind === "role" ? field("角色", on(sel("", r.roles.map((x) => [x, shown(x)]), w8.role), (v) => { w8.role = v; draw(); }, "change"), perEntity ? "按机构分表，只看本机构" : null) : null,
          w8?.kind === "people" ? field("工作邮箱", on(el("input", { name: "table", value: (w8.emails || []).join(", ") }), (v) => { w8.emails = v.split(/[;,，；\s]+/).filter(Boolean); }), "多人用逗号分隔") : null,
          field("权限", on(sel("", [["", "只能看"], ["1", "可编辑和加栏"]], F.table.edit ? "1" : ""), (v) => { F.table.edit = !!v; }, "change"), "改动不影响审批"))] : [el("p", { class: "muted small" }, "关闭后无人能打开该表格")]));
      const conds = F.fields.filter((x) => ["amount", "number", "select", "entity"].includes(x.type) && x.label);
      stepBox.replaceChildren(...F.steps.map((s, i) => {
        const w = s.when; const cf = w && conds.find((x) => x.key === w.field); const num = cf && ["amount", "number"].includes(cf.type);
        const choices = cf && !num ? (cf.type === "entity" ? ["英国", "美国", "比利时", "澳洲"] : cf.options || []) : null;
        return el("fieldset", { class: "edit-row" }, el("legend", null, `步骤 ${i + 1}`), tools(F.steps, i, `步骤 ${i + 1}`),
          el("div", { class: "form cols" }, field("名称", on(el("input", { name: `steps.${i}`, maxlength: 40, value: s.name || "" }), (v) => { s.name = v; })), ...whoInputs(s.who, (v) => { s.who = v; }),
            field("触发条件", on(sel("", [["", "始终"], ...conds.map((x) => [x.key, `按「${x.label}」`])], cf ? w.field : ""), (v) => { const c = conds.find((x) => x.key === v); s.when = c ? { field: v, op: ["amount", "number"].includes(c.type) ? ">" : "=", value: "" } : null; draw(); }, "change")),
            cf ? field("比较", on(sel("", num ? OP_NAME : OP_NAME.slice(4), w.op), (v) => { w.op = v; }, "change")) : null,
            cf ? field("值", choices ? on(sel("", [["", "请选择"], ...choices], w.value), (v) => { w.value = v; }, "change") : on(el("input", { inputmode: "decimal", value: String(w.value ?? "") }), (v) => { w.value = v; })) : null));
      }));
      endBox.replaceChildren(check(on(el("input", { type: "checkbox", checked: !!F.finish }), (v) => { F.finish = v ? { name: "办理", done: "已完成", who: { kind: "requester" } } : null; draw(); }, "change"), "审批后需办理，例如付款、盖章"),
        ...(F.finish ? [el("div", { class: "form cols" }, field("步骤名称", on(el("input", { name: "finish", maxlength: 20, value: F.finish.name }), (v) => { F.finish.name = v; })), field("按钮名称", on(el("input", { maxlength: 20, value: F.finish.done }), (v) => { F.finish.done = v; })),
          ...whoInputs(F.finish.who, (v) => { F.finish.who = v; }, true))] : []));
    }
    draw();
    const top = el("div", { class: "form cols" }, field("表单名称", on(el("input", { name: "name", maxlength: 60, value: F.name }), (v) => { F.name = v; })),
      field("管理部门", on(sel("ownerUnit", [...(r.mine ? [] : [["", "超级管理员"]]), ...units.map((u) => [u.id, u.name])], F.ownerUnit), (v) => { F.ownerUnit = v; }, "change"), "部门负责人可编辑此表单"),
      field("附件保留", on(sel("keepFiles", [["", "完成 90 天后删除"], ["长期", "长期保留"]], F.keepFiles || ""), (v) => { F.keepFiles = v; }, "change"), "财务凭证请选长期保留"),
      wide("填写说明（选填）", on(el("textarea", { rows: 3, maxlength: 1000 }, F.intro), (v) => { F.intro = v; }), "请勿收集银行账号、证件号、健康状况或求助者信息"));
    const all = el("form", { onsubmit: (e) => e.preventDefault() }, card(h2("基本信息"), top),
      card(h2("表单内容"), fieldBox, el("div", { class: "actions" }, el("button", { class: "btn small", type: "button", onclick: () => { F.fields.push({ key: newKey(), label: "", type: "text", required: false }); draw(); } }, "添加字段"))),
      card(h2("审批流程"), stepBox, el("div", { class: "actions" }, el("button", { class: "btn small", type: "button", onclick: () => { F.steps.push({ name: "", who: { kind: "head" } }); draw(); } }, "添加步骤"))),
      card(h2("办理"), endBox), card(h2("多维表格"), sheetBox));
    all.classList.add("stack");
    const go = el("button", { class: "btn primary", type: "button", onclick: () => act(go, m, async () => {
      const x = await api(old ? `/v1/desk/approval-forms/${old.id}` : "/v1/desk/approval-forms", { method: "POST", form: all, body: F });
      setTimeout(() => { location.hash = "#/approvals/forms"; }, 700); return x;
    }, { reload: false, ok: (x) => (x.status === "待启用" ? "已保存，待超级管理员启用" : "已保存") }) }, "保存");
    show(back("审批表单", "#/approvals/forms"), head(old ? old.name : "新建表单"), all, el("div", { class: "actions" }, go, m));
  }

  // ------------------------------------------------------------ 成员复查
  async function pageReviews() {
    const r = await api("/v1/desk/reviews");
    const rows = r.reviews.map((x) => {
      const m = msgLine();
      const until = el("input", { type: "date", min: addDays(today(), 1), max: addDays(today(), 366), value: addDays(today(), 90), "aria-label": "有效期至" });
      const decide = (body, ok) => (e) => act(e.currentTarget, m, () => api(`/v1/desk/reviews/${x.id}`, { method: "POST", body: body() }), { ok });
      return { cells: [[x.member, el("span", { class: "sub2" }, x.email)], x.team, x.quarter, [tag(x.decision), x.keepUntil ? el("span", { class: "sub2" }, `有效期至 ${x.keepUntil}`) : null],
        x.decision === "待复查" ? [until, el("button", { class: "btn small primary", type: "button", onclick: decide(() => ({ decision: "保留", keepUntil: until.value }), "已保留") }, "保留"), " ",
          el("button", { class: "btn small danger", type: "button", onclick: (e) => { if (confirm(`从「${x.team}」移除 ${x.member}？`)) decide(() => ({ decision: "移出" }), "已移除")(e); } }, "移除"), m] : null] };
    });
    const m = msgLine();
    const start = HOME?.roles.it ? el("button", { class: "btn", type: "button", onclick: () => act(start, m, () => api("/v1/desk/reviews/start", { method: "POST" }), { ok: (x) => `新增待复查成员：${x.created}` }) }, "立即检查") : null;
    show(top(start), el("p", { class: "sub" }, "手动添加的成员，每季度复查一次"), m,
      card(null, rows.length ? tbl([["成员", "id"], ["Team"], ["季度", null, true], ["结果", "st"], ["", "act"]], rows) : empty("暂无待复查成员")));
  }

  // ------------------------------------------------------------ 系统管理：Microsoft 365
  // The entities at once from 主体表; the numbers read from Microsoft follow. Coming back within 5 minutes shows the
  // last numbers first (see api()).
  async function pageTenants() {
    const full = "/v1/desk/tenants";
    if (!CACHE.has(full)) {
      const rest = api(full); rest.catch(() => {});
      const first = await Promise.race([rest.then(() => null), quietApi("/v1/desk/tenants?basic=1")]);
      if (first) { drawTenants(first); await rest; QUIET = true; }
    }
    const [all, wired, org] = await Promise.all([api(full), HOME?.roles.it ? quietApi("/v1/files/sites") : null, HOME?.roles.it ? quietApi("/v1/org") : null]);
    drawTenants(all, wired, org);
  }
  // IT: department sites the file search of management cannot read yet. The line that connects one is copied, not shown.
  const siteCard = (sites) => card(h2("待接入文件搜索的部门", sites.length),
    tbl([["部门", "id"], ["站点", null, true], ["状态", "st"], ["", "act"]], sites.map((x) => { const m = msgLine();
      return { cells: [x.unit, x.siteUrl ? el("a", { href: x.siteUrl, target: "_blank", rel: "noopener" }, x.siteUrl.replace(/^https:\/\/[^/]+/, "")) : "—",
        [tag(x.state), x.error ? el("span", { class: "sub2 msg bad" }, x.error) : null],
        [el("button", { class: "btn small", type: "button", onclick: () => { navigator.clipboard?.writeText(x.command).then(() => m.say("已复制")); } }, "复制接入命令"), m]] }; })));
  const TEAM_MODE = { on: ["已启用", "ok"], test: ["测试中", "warn"], off: ["已停用", "stop"] };
  function drawTenants(r, wired, org) {
    const mode = org && (TEAM_MODE[org.mode] || TEAM_MODE.off); const waiting = (wired?.sites || []).filter((x) => x.state !== "已加只读组");
    const none = (v) => (v && v.length ? (Array.isArray(v) ? v.join("、") : v) : "未设置");
    show(top(seesTab("assets") ? el("a", { class: "btn", href: "#/assets" }, "编辑到期日期") : null),
      el("div", { class: "tenants" }, r.tenants.map((t) => {
        const o = t.overview;
        return el("section", { class: "card" }, el("h2", null, t.entity, el("small", null, t.domain)),
          o ? [el("div", { class: "stats3" }, el("div", null, el("b", null, o.members), el("span", null, "成员账号")), el("div", null, el("b", null, o.guests), el("span", null, "访客")), el("div", null, el("b", null, o.disabled), el("span", null, "已停用"))),
            kv([["全局管理员", o.globalAdmins.map((g) => el("div", null, `${g.name} `, el("span", { class: "muted small" }, g.upn), g.enabled ? null : [" ", tag("停用")]))],
              ["安全默认设置", o.securityDefaults === true ? "已开启" : o.securityDefaults === false ? el("b", { class: "msg bad" }, "未开启") : "暂无数据"],
              ["许可证", o.licences.map((l) => el("div", null, `${l.name}：${l.used} / ${l.total}`, l.total && l.used / l.total >= 0.9 ? [" ", el("span", { class: "tag t-warn" }, "余量不足")] : null))],
              ["更新时间", fmtTime(o.at)]])] : r.basic && t.tenantId ? loading() : el("p", { class: "note" }, t.error),
          kv([["公益资格到期", none(t.nonprofitRenewal)], ["订阅到期", none(t.subscriptionRenewal)], ["负责人", none(t.heads)], ["财务", none(t.finance)], ["IT", none(t.it)]]),
          t.notes ? el("p", { class: "muted small" }, t.notes) : null);
      })),
      mode ? card(h2("自动建立部门 Team", null, el("span", { class: `tag t-${mode[1]}` }, mode[0])), el("p", { class: "muted" }, org.mode === "test" ? "仅名称含「测试」的部门自动建立" : org.mode === "on" ? "新建部门后自动建立" : "需手动建立")) : null,
      waiting.length ? siteCard(waiting) : null);
  }

  // ------------------------------------------------------------ 内容发布：公告
  const AUDIENCE = (v) => (v === "全体" ? v : `${v}账号`);
  async function pageNews() {
    const r = await api("/v1/desk/announcements");
    const form = (a) => {
      const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
        wide("标题", el("input", { name: "title", value: a?.title || "", maxlength: 200 })),
        wide("正文", el("textarea", { name: "body", rows: 5, maxlength: 6000 }, a?.body || ""), "显示在首页，请勿包含个人信息"),
        field("可见范围", sel("audience", r.audiences.map((v) => [v, AUDIENCE(v)]), a?.audience || "全体")),
        field("发布日期", el("input", { name: "publishOn", type: "date", value: a?.publishOn || today() })),
        field("结束日期（选填）", el("input", { name: "expireOn", type: "date", value: a?.expireOn || "" })),
        check(el("input", { type: "checkbox", name: "pinned", checked: !!a?.pinned }), "置顶"));
      const m = msgLine();
      const go = el("button", { class: "btn primary small", type: "button", onclick: () => act(go, m, () => { const d = formData(f); d.pinned = f.pinned.checked; if (a) d.ver = a.ver; return a ? api(`/v1/desk/announcements/${a.id}`, { method: "PATCH", body: d, form: f }) : api("/v1/desk/announcements", { method: "POST", body: d, form: f }); }, { ok: a ? "已保存" : "已发布" }) }, a ? "保存" : "发布");
      const off = a ? el("button", { class: "btn small", type: "button", onclick: (e) => act(e.currentTarget, m, () => api(`/v1/desk/announcements/${a.id}`, { method: "PATCH", body: { status: a.status === "撤下" ? "发布" : "撤下" } }), { ok: "已更新" }) }, a.status === "撤下" ? "重新发布" : "取消发布") : null;
      return [f, el("div", { class: "actions" }, go, off, m)];
    };
    const row = (a) => { const o = opener("编辑", () => form(a));
      return el("li", null, el("div", { class: "l1" }, el("span", null, a.title), a.pinned && a.status !== "撤下" ? tag("置顶") : null, tag(a.status === "撤下" ? "已撤下" : "发布"), o.b),
        el("div", { class: "l2" }, [a.expireOn ? `${a.publishOn} 至 ${a.expireOn}` : a.publishOn, AUDIENCE(a.audience), a.author].filter(Boolean).join(" · ")), o.box); };
    const add = newCard("新建公告", "新建公告", () => form(null));
    show(top(add.b), add.box, card(null, r.announcements.length ? el("ul", { class: "rows" }, r.announcements.map(row)) : empty("暂无公告")));
  }

  // ------------------------------------------------------------ 系统管理：角色与权限 (12-19)
  // What each role may do, as people read it. The backend's capsOf() is what counts.
  const ROLE_DESC = {
    超级管理员: ["分配角色", "编辑组织架构和岗位", "发布公告", "查看数据概览、资产和操作日志", "搜索全部部门文件"],
    管理层成员: ["查看角色、数据概览、资产和操作日志", "搜索全部部门文件"],
    主体负责人: ["查看本机构的 Microsoft 365、数据概览和操作日志", "发布本机构公告", "搜索全部部门文件"],
    "人事 · 全部": ["管理全部人员、人员变动和招募", "编辑岗位", "发布公告", "查看人事操作日志"],
    "人事 · 档案与变动": ["查看全部人员档案", "审批人员档案和人员变动", "生成证明"],
    "人事 · 招募": ["管理全部招募", "开通账号", "申请新岗位"],
    "人事 · 名册": ["查看人员名单，不含个人联系方式"],
    "IT 支持": ["处理 IT 工单", "办理权限申请", "成员复查", "查看 Microsoft 365", "编辑资产"],
    财务管理员: ["编辑资产"],
    传播管理员: ["发布公告", "编辑机构日程和应用入口"],
    单位协理: ["审批本部门的人员变动和申请", "成员复查", "申请新岗位"],
  };
  const SCOPE_NAME = { 主体: "指定机构", 单位: "指定部门", 本单位: "所在部门" };
  const scopeName = (s) => SCOPE_NAME[s] || s;
  // People to pick: the directory, plus a typed work address.
  async function personPicker(label, { name = "email", value = "", text = "" } = {}) {
    const dir = await api("/v1/desk/directory");
    return picker({ name, label, value, text, placeholder: "姓名或工作邮箱", search: async (q) => {
      const s = q.toLowerCase();
      const hits = dir.people.filter((p) => p.email && (!s || [p.name, p.email, p.department].some((x) => String(x).toLowerCase().includes(s)))).slice(0, 30)
        .map((p) => ({ v: p.email, label: p.name, hint: `${p.department || ""} ${p.email}`.trim(), text: `${p.name}（${p.email}）` }));
      if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(q) && !hits.some((h) => h.v === s)) hits.unshift({ v: s, label: s, hint: "使用此邮箱", text: s });
      return hits;
    } });
  }
  function unitChecks(units, name, allowed) {
    const box = el("div", { class: "checks scroll" });
    const q = el("input", { type: "search", placeholder: "筛选部门", "aria-label": "筛选部门" });
    const rows = units.filter((u) => !allowed || allowed.includes(u.id)).map((u) => el("label", { class: "check", "data-t": u.label.toLowerCase() }, el("input", { type: "checkbox", name, value: u.id }), el("span", null, u.label)));
    q.addEventListener("input", () => { const s = q.value.trim().toLowerCase(); rows.forEach((r) => { r.hidden = !!s && !r.dataset.t.includes(s); }); });
    box.append(...rows);
    return el("div", { class: "unit-pick" }, units.length > 8 ? q : null, box);
  }
  const checked = (form, name) => [...form.querySelectorAll(`input[name="${name}"]:checked`)].map((x) => x.value);
  const ACCESS_ACT = { 确认: "同意", 已加组: "加进安全组", 已移出: "标记完成", 撤销: "收回", 结束: "收回" };
  function accessButtons(x, m) {
    const go = (btn, path, body, ok) => act(btn, m, () => api(path, { method: "POST", body }), { ok });
    return x.actions.map((a) => el("button", { class: `btn small${a === "确认" || a === "已加组" ? " primary" : a === "撤销" || a === "结束" ? " danger" : ""}`, type: "button", onclick: (e) => {
      const b = e.currentTarget;
      if (a === "确认") return go(b, `/v1/access/${x.id}/confirm`, {}, "已同意");
      if (a === "已加组") { if (!confirm(`将 ${x.name} 加入「${shown(x.role)}」安全组？`)) return; return go(b, `/v1/access/${x.id}/group-done`, {}, "已加入"); }
      if (a === "已移出") { if (!confirm(`已将 ${x.name} 从「${shown(x.role)}」安全组移除？`)) return; return go(b, `/v1/access/${x.id}/group-done`, { removed: true }, "已完成"); }
      if (a === "续期") {
        const end = prompt("有效期至（YYYY-MM-DD，最长 24 个月）", addDays(today(), 365)); if (!end) return;
        const basis = x.level >= 3 ? prompt("决议编号或链接", x.basis || "") : "";
        if (basis === null) return;
        return go(b, `/v1/access/${x.id}/renew`, { end, basis }, "已续期");
      }
      const note = prompt(a === "结束" ? `收回 ${x.name} 的代理权限？备注（选填）` : `收回 ${x.name} 的「${shown(x.role)}」？请填写原因`); if (note === null) return;
      return go(b, `/v1/access/${x.id}/${a === "结束" ? "end" : "revoke"}`, { note }, "已收回");
    } }, ACCESS_ACT[a] || a));
  }
  const ruleText = (s) => dots(String(s).replace(/ → .*$/, "").split(" · ")); // the unit and the position a rule is for
  // One line per grant; where it came from and why unfold under 来源.
  const grantRow = (x) => {
    const m = msgLine(); const byRule = x.source === "规则"; const stand = x.kind === "代理";
    const why = [stand ? x.caps.join("、") : null, byRule || stand ? null : x.grantedBy ? `添加人：${x.grantedBy}` : null, x.confirmedBy ? `审批人：${x.confirmedBy.replace(/（.*$/, "")}` : null, x.basis && !byRule ? `原因：${x.basis}` : null, x.basis && byRule ? ruleText(x.basis.replace(/^规则 #\d+：/, "")) : null].filter(Boolean);
    return { cells: [[x.name, el("span", { class: "sub2" }, x.email)], stand ? `${x.delegator} 的代理人` : shown(x.role), x.scope,
      byRule && x.status === "生效" ? el("span", { class: "muted" }, "随岗位") : x.end || "—",
      [tag(x.status), HOME?.roles.it && x.groupState === "等移出" ? [" ", el("span", { class: "tag t-warn" }, "待移出安全组")] : null],
      why.length ? el("details", null, el("summary", null, stand ? "代理审批" : shown(x.source)), why.map((w) => el("span", { class: "sub2" }, w))) : shown(x.source),
      [accessButtons(x, m), m]] };
  };
  const GRANT_COLS = [["成员", "id"], ["角色"], ["范围"], ["有效期至", "date", true], ["状态", "st"], ["来源", null, true], ["", "act"]];

  // 自动规则 (12-19): rules give permissions by unit and position; 超级管理员 add, change and stop them here.
  function rulesCard(rules, units) {
    const MODE = { shadow: "试运行中，规则暂不生效", test: "测试中，仅测试部门的规则生效", off: "自动规则未启用" };
    const ruleButtons = (x, m) => {
      if (!rules.canEdit) return null;
      const next = x.status === "启用" ? "停用" : "启用";
      return el("button", { class: `btn small${next === "停用" ? " danger" : ""}`, type: "button", onclick: async (e) => {
        const b = e.currentTarget;
        let pv;
        try { pv = await api("/v1/access/rules/preview", { method: "POST", body: { id: x.id, status: next } }); } catch (err) { m.say(err.message, true); return; }
        const lines = [...pv.gain.map((t) => `新增：${t}`), ...pv.lose.map((t) => `收回：${t}`)];
        const basis = prompt(`${next}「${shown(x.pkg)}」规则？${lines.length ? `\n\n${lines.slice(0, 20).join("\n")}${lines.length > 20 ? `\n共 ${lines.length} 项` : ""}` : "权限无变化"}\n\n请填写原因`); if (!basis) return;
        return act(b, m, () => api(`/v1/access/rules/${x.id}`, { method: "POST", body: { action: next, basis } }), { ok: `已${next}` });
      } }, next);
    };
    const row = (x) => {
      const m = msgLine();
      return { cells: [
        [shown(x.pkg), el("span", { class: "sub2" }, ruleText(x.text))],
        x.people.length ? el("details", null, el("summary", null, String(x.count)), el("span", { class: "sub2" }, x.people.join("、"))) : String(x.count),
        [tag(x.status), x.status === "启用" && !x.applied ? [" ", el("span", { class: "tag t-wait" }, "试运行")] : null],
        [x.basis, x.notes].some(Boolean) ? el("details", null, el("summary", null, "查看"), el("span", { class: "sub2" }, x.basis), x.notes ? el("span", { class: "sub2" }, x.notes) : null) : "",
        [ruleButtons(x, m), m],
      ] };
    };
    const cols = [["规则", "id"], ["适用人数", null, true], ["状态", "st"], ["原因", null, true], ["", "act"]];
    const used = rules.rules.filter((x) => x.count || x.status !== "启用"), idle = rules.rules.filter((x) => !x.count && x.status === "启用");
    const add = rules.canEdit ? opener("新建规则", () => {
      const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() });
      const pkg = sel("pkg", rules.packages.map((p) => [p, shown(p)]));
      const unit = sel("unitId", [["", "全部部门"], ...units.map((u) => [u.id, u.label])]);
      const kids = el("input", { type: "checkbox", name: "withChildren", checked: true });
      const kind = sel("roleKind", [["", "全部类型"], ...rules.kinds]);
      const posBox = el("div", { class: "wide-span" });
      const scopeBox = el("div", { class: "wide-span" });
      const out = el("div", { class: "note wide", hidden: true });
      const drawPos = () => {
        const under = new Set(unit.value ? [unit.value] : []);
        if (unit.value && kids.checked) { let grew = true; while (grew) { grew = false; for (const u of units) if (under.has(u.parentId) && !under.has(u.id)) { under.add(u.id); grew = true; } } }
        const list = [...under].flatMap((id) => (rules.positions[id] || []).map((p) => ({ ...p, unit: units.find((u) => u.id === id)?.label || "" })));
        posBox.replaceChildren(list.length ? group("岗位（选填）", el("div", { class: "checks scroll" }, list.map((p) => check(el("input", { type: "checkbox", name: "roleIds", value: p.id }), `${p.unit} · ${p.name}`))), el("small", null, "不选则为全部岗位")) : "");
      };
      const drawScope = () => {
        const sc = rules.scopes[pkg.value] || ["全机构"];
        scopeBox.replaceChildren(sc.length > 1 ? field("权限范围", sel("scopeKind", sc.map((x) => [x, scopeName(x)]))) : field("权限范围", el("input", { value: scopeName(sc[0]), disabled: true })),
          sc.includes("主体") ? field("机构", sel("entity", rules.entities)) : "");
        const sk = scopeBox.querySelector('[name="scopeKind"]'); const ent = scopeBox.querySelector('[name="entity"]');
        if (sk && ent) { const sync = () => { ent.closest("label").hidden = sk.value !== "主体"; }; sk.addEventListener("change", sync); sync(); }
      };
      unit.addEventListener("change", drawPos); kids.addEventListener("change", drawPos);
      pkg.addEventListener("change", () => { drawScope(); if (pkg.value === "管理层成员") kind.value = "管理层"; });
      f.append(field("角色", pkg), field("岗位类型", kind), field("部门", unit), check(kids, "包含下级部门"), posBox, scopeBox,
        wide("原因", el("input", { name: "basis", maxlength: 500 })), wide("备注（选填）", el("input", { name: "notes", maxlength: 500 })), out);
      drawPos(); drawScope();
      const body = () => { const d = formData(f); return { pkg: d.pkg, unitId: d.unitId, withChildren: kids.checked, roleKind: d.roleKind, roleIds: checked(f, "roleIds"), scopeKind: d.scopeKind, entity: d.entity, basis: d.basis, notes: d.notes }; };
      const m = msgLine();
      const pv = el("button", { class: "btn small", type: "button", onclick: () => act(pv, m, async () => {
        const x = await api("/v1/access/rules/preview", { method: "POST", body: body(), form: f });
        out.hidden = false;
        out.replaceChildren(el("b", null, `适用人数：${x.count}`), ...(x.gain.length ? [el("p", null, `新增：${x.gain.join("；")}`)] : []), ...(x.lose.length ? [el("p", null, `收回：${x.lose.join("；")}`)] : []), ...(x.gain.length || x.lose.length ? [] : [el("p", null, "权限无变化")]));
        return x;
      }, { reload: false }) }, "预览");
      const go = el("button", { class: "btn primary small", type: "button", onclick: () => act(go, m, () => api("/v1/access/rules", { method: "POST", body: body(), form: f }), { ok: "已新建" }) }, "保存");
      return [f, el("div", { class: "actions" }, go, pv, m)];
    }, "btn small") : null;
    return card(h2("自动规则", null, add?.b), add?.box, MODE[rules.mode] ? el("p", { class: "note" }, MODE[rules.mode]) : null,
      used.length ? tbl(cols, used.map(row)) : idle.length ? null : empty("暂无规则"),
      idle.length ? el("details", null, el("summary", null, `暂无适用成员的规则（${idle.length}）`), tbl(cols, idle.map(row))) : null);
  }

  async function pageAccess() {
    const [r, rules] = await Promise.all([api("/v1/access"), quietApi("/v1/access/rules")]); const admin = HOME?.roles.orgAdmin;
    const pending = r.rows.filter((x) => r.pending.includes(x.id));
    const q = el("input", { type: "search", placeholder: "姓名、邮箱或角色", "aria-label": "搜索成员" });
    const box = el("div");
    const drawList = () => {
      const s = q.value.trim().toLowerCase();
      const order = [...r.catalogue.map((c) => c.name), ""]; const at = (x) => (x.kind === "代理" ? order.length : order.indexOf(x.role));
      const rows = r.rows.filter((x) => !["待确认", "等 IT 加组"].includes(x.status) && (!s || [x.name, x.email, x.role, shown(x.role)].some((v) => String(v).toLowerCase().includes(s)))).sort((a, b) => at(a) - at(b));
      const over = (x) => ["已到期", "已撤销", "已由规则接替"].includes(x.status); const live = rows.filter((x) => !over(x)), ended = rows.filter(over);
      box.replaceChildren(...[live.length ? tbl(GRANT_COLS, live.map(grantRow)) : empty(s ? "未找到成员" : "暂无成员"),
        ended.length ? el("details", { open: !!s && !live.length }, el("summary", null, `已结束（${ended.length}）`), tbl(GRANT_COLS, ended.map(grantRow))) : null].filter(Boolean));
    };
    q.addEventListener("input", drawList); drawList();

    // Hand grants (12-19): 超级管理员, 主体负责人, 管理层成员 (those not in a 管理层 position, 12-22) with a decision; anything else is a 临时例外 (a reason, at most 6 months).
    const manual = r.manualRoles || [];
    let add = null;
    if (r.canGrant && r.grantable.length && r.mode === "on") {
      const who = await personPicker("成员");
      // A head (not an organisation admin) picks among the units they lead and those below.
      const myLed = (() => {
        const out = new Set(r.heads.filter((x) => String(x.email).toLowerCase() === HOME?.email).map((x) => x.unitId)); let grew = true;
        while (grew) { grew = false; for (const u of r.units) if (out.has(u.parentId) && !out.has(u.id)) { out.add(u.id); grew = true; } }
        return [...out];
      })();
      const title = admin ? "添加角色" : "申请部门协理";
      add = newCard(title, title, () => {
        const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() });
        const role = sel("role", [...r.grantable.filter((n) => manual.includes(n)), ...r.grantable.filter((n) => !manual.includes(n))].map((n) => [n, manual.includes(n) ? shown(n) : `${shown(n)}（临时）`]));
        const scopeBox = el("div", { class: "wide-span" });
        const gives = el("div", { class: "note wide" });
        const end = el("input", { name: "end", type: "date", min: addDays(r.today, 1) });
        const endHint = el("small");
        const drawScope = () => {
          const c = r.catalogue.find((x) => x.name === role.value);
          const exception = !manual.includes(c.name);
          const kids = [];
          if (c.scopes.length > 1) kids.push(field("权限范围", sel("scopeKind", c.scopes.map((s) => [s, scopeName(s)]))));
          if (c.scopes.includes("主体")) kids.push(field("机构", sel("entity", r.entities)));
          if (c.scopes.includes("单位")) kids.push(group("部门", unitChecks(r.units, "units", admin ? null : myLed), null, "wide"), check(el("input", { type: "checkbox", name: "withChildren", checked: true }), "包含下级部门"));
          scopeBox.replaceChildren(...kids);
          const sk = scopeBox.querySelector('[name="scopeKind"]'); const ent = scopeBox.querySelector('[name="entity"]');
          if (sk && ent) { const sync = () => { ent.closest("label").hidden = sk.value !== "主体"; }; sk.addEventListener("change", sync); sync(); }
          end.max = exception ? r.exceptionEnd : r.maxEnd;
          end.value = addDays(r.today, exception ? 30 : 365);
          endHint.textContent = exception ? "最长 6 个月" : "最长 24 个月";
          gives.replaceChildren(el("b", null, "权限"), el("ul", null, (ROLE_DESC[c.name] || []).map((x) => el("li", null, x))), ...(c.level === 4 ? [el("p", null, "无需另行审批，系统会邮件通知全体超级管理员")] : []), ...(c.group ? [el("p", null, "系统会自动将成员加入安全组，成员重新登录后生效")] : []));
        };
        role.addEventListener("change", drawScope);
        f.append(field("角色", role), group("成员", who.el), scopeBox, el("label", null, "有效期至", end, endHint), field("原因", el("input", { name: "basis", maxlength: 500 }), "决议编号、日期或链接"), gives);
        drawScope();
        const m = msgLine();
        const go = el("button", { class: "btn primary small", type: "button", onclick: () => act(go, m, () => {
          const d = formData(f);
          const body = { email: d.email, role: d.role, scopeKind: d.scopeKind, entity: d.entity, units: checked(f, "units"), withChildren: !!f.withChildren?.checked, end: d.end, basis: d.basis };
          if (!body.email) { markBad(f, ["email"]); throw Object.assign(new Error(FIELD.person), { fields: [] }); }
          return api("/v1/access", { method: "POST", body, form: f });
        }, { ok: (x) => (x.status === "生效" ? "已生效" : x.status === "待确认" ? "已提交，待超级管理员审批" : "已提交，待 IT 办理") }) }, admin ? "添加" : "提交");
        return [f, el("div", { class: "actions" }, go, m)];
      });
    }
    const heads = r.heads.length ? card(el("details", null, el("summary", null, `部门负责人（${r.heads.length}）`), tbl([["部门", "id"], ["负责人"], ["邮箱", null, true]], r.heads.map((x) => ({ cells: [x.unit, x.name, x.email] }))))) : null;
    const guide = card(el("details", null, el("summary", null, "角色说明"), el("dl", { class: "kv" }, r.catalogue.flatMap((c) => [el("dt", null, shown(c.name)), el("dd", null, el("ul", { class: "plain" }, (ROLE_DESC[c.name] || []).map((x) => el("li", null, x))))]))));
    show(top(add?.b), add?.box, r.mode === "on" ? null : el("p", { class: "note" }, r.mode === "shadow" ? "角色管理试运行中，暂未生效" : "角色管理未启用"),
      pending.length ? card(h2("待处理", pending.length), tbl(GRANT_COLS, pending.map(grantRow))) : null,
      card(h2("成员权限", null, q), box), rules ? rulesCard(rules, r.units) : null, heads, guide);
  }

  // 个人中心 → 权限: what I may do and my stand-ins.
  function myAccessSection() {
    const box = el("div", null, el("span", { class: "sk sk-sub" }));
    const own = el("div", { class: "stack" });
    api("/v1/access/me").then(async (r) => {
      const kids = [];
      kids.push(r.caps.length ? kv(r.caps.map((c) => [c.label, c.scope || "本人"])) : empty("普通成员权限"));
      if (r.grants.length || r.heads.length) kids.push(el("h3", null, "我的角色"), el("ul", { class: "rows" }, r.heads.length ? el("li", null, el("div", { class: "l1" }, el("span", null, "部门负责人")), el("div", { class: "l2" }, r.heads.join("、"))) : null,
        r.grants.map((g) => el("li", null, el("div", { class: "l1" }, el("span", null, shown(g.role)), tag(g.status)),
          el("div", { class: "l2" }, [g.scope, g.source === "规则" ? "随岗位自动获得" : g.end ? `有效期至 ${g.end}` : null].filter(Boolean).join(" · "))))));
      const stand = [];
      if (r.delegatedToMe.length) stand.push(el("h3", null, "我代理的审批"), el("ul", { class: "rows" }, r.delegatedToMe.map((g) => el("li", null,
        el("div", { class: "l1" }, el("span", null, `${g.delegator}：${g.caps.join("、")}`), tag(g.status)), el("div", { class: "l2" }, `${g.scope} · ${g.start} 至 ${g.end}`)))));
      if (r.delegatedByMe.length) stand.push(el("h3", null, "我的代理人"), el("ul", { class: "rows" }, r.delegatedByMe.map((g) => {
        const m = msgLine();
        return el("li", null, el("div", { class: "l1" }, el("span", null, `${g.name}：${g.caps.join("、")}`), accessButtons(g, m)), el("div", { class: "l2" }, `${g.scope} · ${g.start} 至 ${g.end}`), m);
      })));
      if (r.canDelegate) {
        const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() });
        const p = await personPicker("代理人");
        // append() writes a null out as the word (12-26): only what is there goes in.
        f.append(...[group("代理人", p.el, el("small", null, "不能选择外部访客")),
          group("代理范围", el("div", { class: "checks" }, r.delegable.map((c) => check(el("input", { type: "checkbox", name: "caps", value: c, checked: true }), c)))),
          r.myUnits.length > 1 ? group("部门", unitChecks(r.myUnits, "units"), el("small", null, "不选则为全部")) : null,
          field("开始日期", el("input", { name: "start", type: "date", min: r.today, value: r.today })),
          field("结束日期", el("input", { name: "end", type: "date", min: r.today, max: r.maxDelegationEnd, value: addDays(r.today, 14) }), "最长 3 个月")].filter(Boolean));
        const m = msgLine();
        const go = el("button", { class: "btn primary", type: "button", onclick: () => act(go, m, () => {
          const d = formData(f);
          return api("/v1/access/delegate", { method: "POST", form: f, body: { email: d.email, caps: checked(f, "caps"), units: checked(f, "units"), start: d.start, end: d.end } });
        }, { ok: "已设置" }) }, "保存");
        stand.push(el("details", null, el("summary", null, "设置代理人"), f, el("div", { class: "actions" }, go, m)));
      }
      box.replaceChildren(...kids);
      if (stand.length) own.replaceChildren(section("代理审批", null, ...stand));
    }).catch((e) => { if (e !== STALE) box.replaceChildren(el("p", { class: "msg bad" }, e.message)); });
    return [section("我的权限", "如有错误，请联系超级管理员", box), own];
  }

  // ------------------------------------------------------------ 文件 (12-22: management searches every Team's files)
  // The search runs in this browser against Microsoft, as the person who is signed in (filesearch.js); our backend only
  // says which department and level each site has.
  const FILES = { q: "", tenant: "", place: "" };
  async function pageFiles() {
    const S = window.AWDPI_FILES; const r = await api("/v1/files");
    await S.coming();
    const main = r.tenants[0]; const tried = Date.now() - Number(sessionStorage.getItem("awdpi.files.try") || 0) < 60000;
    const connect = (t) => { sessionStorage.setItem("awdpi.files.try", String(Date.now())); return S.signIn(t.id, r.email); };
    if (!S.signedIn(r.email)) {
      if (!tried && !S.failed()) { show(top(), card(null, loading())); return connect(main); }
      const why = { absent: "当前账号无法使用文件搜索，请切换账号", consent: "文件搜索未授权，请联系 IT" }[S.failed()] || "连接已断开，请重新连接";
      return show(top(), card(null, el("p", null, why), el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: () => connect(main) }, "重新连接"))));
    }
    const q = el("input", { type: "search", name: "q", placeholder: "文件名或内容", value: FILES.q, maxlength: 200, autocomplete: "off" });
    const fTenant = sel("tenant", [["", "全部地区"], ...r.tenants.map((t) => t.key)], FILES.tenant);
    const fPlace = el("select", { name: "place" });
    const drawPlaces = () => {
      const xs = r.places.filter((p) => !fTenant.value || p.tenant === fTenant.value);
      fPlace.replaceChildren(...sel("", [["", "全部部门"], ...xs.map((p) => [p.url, p.name])]).childNodes); fPlace.value = FILES.place;
    };
    drawPlaces();
    const foot = el("div", { class: "actions", hidden: true }); const title = el("h2", null, "最近更新"); const notes = el("div", { class: "notes" }); const list = el("div", { "aria-live": "polite" });
    const more = el("button", { class: "btn", type: "button" }, "加载更多"); foot.append(more);
    let run = 0; let hits = []; let next = {}; let busy = false;
    const note = (t, code) => {
      const say = { absent: `你没有${t.key}账号，结果不含${t.key}的文件`, signin: `搜索${t.key}的文件需重新登录`, consent: `${t.key}的文件搜索未授权，请联系 IT`, busy: `${t.key}暂时繁忙，请 1 分钟后重试` }[code] || `${t.key}的文件暂时无法搜索，请稍后重试`;
      return el("p", { class: code === "absent" ? "muted small" : "note" }, say, code === "signin" ? [" ", el("button", { class: "btn small", type: "button", onclick: () => connect(t) }, "登录")] : null);
    };
    const row = (h) => {
      const w = S.where(h, r.places);
      return { cells: [[el("a", { href: h.url, target: "_blank", rel: "noopener", translate: "no" }, h.name), h.summary ? el("span", { class: "sub2", translate: "no" }, h.summary) : null],
        [w.name, w.channel ? `（私有频道：${w.channel}）` : null, h.folder ? el("span", { class: "sub2", translate: "no" }, h.folder) : null], h.tenant, tag(w.level), [fmtTime(h.at), h.by ? el("span", { class: "sub2", translate: "no" }, h.by) : null]] };
    };
    const draw = () => {
      const text = FILES.q;
      title.textContent = text ? "搜索结果" : "最近更新";
      list.replaceChildren(hits.length ? tbl([["文件", "id"], ["部门"], ["地区"], ["密级", "st"], ["更新时间", "date"]], hits.map(row))
        : empty(text ? "未找到文件" : "暂无文件"));
      foot.hidden = !Object.values(next).some((n) => n > 0);
    };
    async function search(again) {
      if (again && busy) return;
      const me = ++run; busy = true;
      if (!again) { FILES.q = q.value.trim(); FILES.tenant = fTenant.value; FILES.place = fPlace.value; hits = []; next = {}; notes.replaceChildren(); foot.hidden = true; list.replaceChildren(loading()); }
      const text = FILES.q; const place = r.places.find((p) => p.url === FILES.place);
      const todo = r.tenants.filter((t) => (again ? next[t.key] > 0 : (!FILES.tenant || t.key === FILES.tenant) && (!place || place.tenant === t.key)));
      more.disabled = true;
      const got = await Promise.all(todo.map((t) => S.searchOne(t, text, { from: again ? next[t.key] : 0, without: r.without, only: place ? [place.url, ...(place.title ? [`${place.url}-*`] : [])] : [] })
        .then((x) => ({ t, ...x }), (e) => ({ t, code: e.code || "error" }))));
      if (me !== run || !list.isConnected) return;
      if (!tried && got.some((g) => g.t === main && g.code === "signin")) return connect(main); // Microsoft ends it after a day
      busy = false; more.disabled = false;
      const fresh = [];
      for (const g of got) {
        if (g.code) { next[g.t.key] = 0; notes.append(note(g.t, g.code)); continue; }
        next[g.t.key] = g.more ? g.next : 0; fresh.push(...g.hits);
      }
      // Newest first without a search word; else Microsoft's own order, the tenants taken in turn.
      fresh.sort(text ? (a, b) => a.rank - b.rank : (a, b) => String(b.at).localeCompare(String(a.at)));
      const had = new Set(hits.map((h) => h.url)); hits.push(...fresh.filter((h) => !had.has(h.url))); draw(); // a later page may repeat a file
    }
    more.addEventListener("click", () => search(true));
    fTenant.addEventListener("change", () => { FILES.place = ""; drawPlaces(); search(); });
    fPlace.addEventListener("change", () => search());
    const form = el("form", { class: "filters", role: "search", onsubmit: (e) => { e.preventDefault(); search(); } },
      el("label", { class: "grow" }, "搜索", q), el("label", null, "地区", fTenant), el("label", null, "部门", fPlace), el("button", { class: "btn primary", type: "submit" }, "搜索"));
    show(top(), el("p", { class: "sub" }, "不含个案、人事、投诉和个人文件"),
      card(null, form), card(title, notes, list, foot));
    search();
  }

  // ------------------------------------------------------------ 资产与到期、应用与制度、日历 (12-22)
  // A button that opens a form in place, built the first time it is needed.
  function opener(label, make, cls = "btn small text", close = "取消") {
    const box = el("div", { hidden: true });
    const b = el("button", { class: cls, type: "button", "aria-expanded": "false", onclick: () => {
      if (!box.childNodes.length) box.append(...[make()].flat());
      box.hidden = !box.hidden; b.setAttribute("aria-expanded", String(!box.hidden)); b.textContent = box.hidden ? label : close;
    } }, label);
    return { b, box };
  }
  // A form with its save button and, for something already there, one that takes it out of use or brings it back.
  function editor(path, f, body, old, off) {
    const m = msgLine(); const send = (extra) => () => api(old ? `${path}/${old.id}` : path, { method: old ? "PATCH" : "POST", body: { ...(old?.ver ? { ver: old.ver } : {}), ...body(), ...extra }, form: f });
    const go = el("button", { class: "btn primary small", type: "button", onclick: () => act(go, m, send({ status: old?.status }), { ok: "已保存" }) }, "保存");
    const flip = old && off ? el("button", { class: "btn small", type: "button", onclick: () => act(flip, m, send({ status: old.status === off.status ? off.back : off.status }), { ok: "已更新" }) }, old.status === off.status ? off.undo : off.label) : null;
    return [f, el("div", { class: "actions" }, go, flip, m)];
  }
  const newCard = (label, title, make) => { // the button for the page head, and the card it opens
    const o = opener(label, () => [h2(title), ...make()].flat(), "btn primary"); o.box.className = "card"; return o;
  };
  // Who sees it: everyone, one 主体, or a unit and the units under it.
  function audienceFields(r, x) {
    const unit = field("部门", sel("ownerUnit", [["", "请选择"], ...r.units.map((u) => [u.id, u.name])], x?.ownerUnit || (r.units.length === 1 ? r.units[0].id : "")), "含下级部门");
    const a = sel("audience", r.audiences.map((v) => [v, v === "单位" ? "指定部门" : v]), x?.audience || r.audiences[0]); const draw = () => { unit.hidden = a.value !== "单位"; };
    a.addEventListener("change", draw); draw();
    return [field("可见范围", a), unit];
  }

  const leftText = (a, now) => {
    if (!a.expireOn) return null;
    const n = Math.round((Date.parse(a.expireOn) - Date.parse(now)) / 864e5);
    return n < 0 ? tag("已过期") : el("span", { class: `tag t-${n <= 30 ? "warn" : n <= 90 ? "go" : "wait"}` }, n === 0 ? "今天到期" : `剩余 ${n} 天`);
  };
  const FOREVER = "没有到期"; // the stored word; people read 长期有效
  let ASSET_FILTER = { q: "", kind: "", entity: "" };
  async function pageAssets() {
    const r = await api("/v1/desk/assets"); const canEdit = r.entities.length > 0;
    const form = (a) => {
      if (a?.dateOnly) { const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() }, field("到期日期", el("input", { type: "date", name: "expireOn", value: a.expireOn }))); return editor("/v1/desk/assets", f, () => formData(f), a); }
      const renewal = sel("renewal", r.renewals.map((x) => [x, x === FOREVER ? "长期有效" : x]), a?.renewal || "手动续订"); const due = field("到期日期", el("input", { type: "date", name: "expireOn", value: a?.expireOn || "" }));
      const sync = () => { due.hidden = renewal.value === FOREVER; }; renewal.addEventListener("change", sync); sync();
      const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
        field("名称", el("input", { name: "name", maxlength: 200, value: a?.name || "", placeholder: "例如：awdpi.org 域名" })), field("类型", sel("kind", r.kinds, a?.kind || r.kinds[0])),
        field("所属机构", sel("entity", r.entities, a?.entity || r.entities[0])), field("服务商（选填）", el("input", { name: "provider", maxlength: 100, value: a?.provider || "" })),
        field("续订方式", renewal), due,
        field("负责人邮箱（选填）", el("input", { type: "email", name: "ownerEmail", maxlength: 200, value: a?.owner || "" }), "到期前邮件提醒；未填写时提醒 IT 和财务"), field("备份联系人邮箱（选填）", el("input", { type: "email", name: "backupEmail", maxlength: 200, value: a?.backup || "" })),
        field("编号或网址（选填）", el("input", { name: "reference", maxlength: 300, value: a?.reference || "" })), field("费用（选填）", el("input", { name: "cost", maxlength: 200, value: a?.cost || "", placeholder: "例如：每年 25 美元" })),
        wide("备注（选填）", el("textarea", { name: "notes", rows: 2, maxlength: 2000 }, a?.notes || ""), "请勿填写密码或卡号"));
      return editor("/v1/desk/assets", f, () => formData(f), a, { status: "已停用", back: "在用", label: "停用", undo: "启用" });
    };
    const row = (a) => {
      const o = a.edit ? opener("编辑", () => form(a)) : null; const forever = a.renewal === FOREVER;
      return el("li", null, el("div", { class: "l1" }, el("span", null, a.name), a.status === "已停用" ? tag("已停用") : forever ? null : leftText(a, r.today), o?.b),
        el("div", { class: "l2" }, dots(forever ? null : a.expireOn || null, a.kind, a.entity, a.provider, a.dateOnly || forever ? null : a.renewal, a.dateOnly ? null : a.ownerName || a.owner || "未设置负责人")),
        a.reference || a.cost ? el("div", { class: "l2" }, [a.reference, a.cost].filter(Boolean).join(" · ")) : null, a.notes ? el("p", { class: "muted small pre-line" }, a.notes) : null, o?.box);
    };
    const F = ASSET_FILTER; const list = el("div", { class: "stack" });
    const q = el("input", { type: "search", value: F.q, placeholder: "名称、服务商或负责人" });
    const kind = sel("kind", [["", "全部类型"], ...r.kinds], F.kind); const ent = sel("entity", [["", "全部机构"], ...new Set(r.assets.map((a) => a.entity))], F.entity);
    const draw = () => {
      Object.assign(F, { q: q.value, kind: kind.value, entity: ent.value }); const t = F.q.trim().toLowerCase();
      const rows = r.assets.filter((a) => (!F.kind || a.kind === F.kind) && (!F.entity || a.entity === F.entity) && (!t || [a.name, a.provider, a.owner, a.ownerName, a.reference, a.notes].some((x) => String(x || "").toLowerCase().includes(t))));
      const live = rows.filter((a) => a.status !== "已停用"); const n = (a) => (Date.parse(a.expireOn) - Date.parse(r.today)) / 864e5;
      const part = (title, xs) => (xs.length ? card(h2(title, xs.length), el("ul", { class: "rows" }, xs.map(row))) : null);
      const stopped = rows.filter((a) => a.status === "已停用"); const dated = live.filter((a) => a.expireOn && a.renewal !== FOREVER);
      list.replaceChildren(...[part("90 天内到期", dated.filter((a) => n(a) <= 90)), part("90 天后到期", dated.filter((a) => n(a) > 90)),
        part("未设置到期日期", live.filter((a) => !a.expireOn && a.renewal !== FOREVER)), part("长期有效", live.filter((a) => a.renewal === FOREVER)),
        stopped.length ? card(el("details", null, el("summary", null, `已停用（${stopped.length}）`), el("ul", { class: "rows" }, stopped.map(row)))) : null].filter(Boolean));
      if (!list.childNodes.length) list.append(card(null, empty("暂无资产")));
    };
    q.addEventListener("input", draw); kind.addEventListener("change", draw); ent.addEventListener("change", draw); draw();
    const add = canEdit ? newCard("新建资产", "新建资产", () => form(null)) : null;
    show(top(add?.b), add?.box, card(null, el("div", { class: "filters" }, el("label", { class: "grow" }, "搜索", q), el("label", null, "类型", kind), el("label", null, "机构", ent))), list);
  }

  // Office on the web is slow from mainland China (measured 12-21); shown only to people whose clock is set there.
  const IN_CHINA = /^Asia\/(Shanghai|Urumqi|Chongqing|Chungking|Harbin|Kashgar)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || "");
  const chinaTip = () => card(h2("在中国大陆使用"), el("ul", { class: "rows" },
    el("li", null, el("div", { class: "l1" }, el("span", null, "多人编辑：使用「文档」")), el("div", { class: "l2" }, el("a", { href: "https://docs.awdpi.org", target: "_blank", rel: "noopener" }, "打开文档"))),
    el("li", null, el("div", { class: "l1" }, el("span", null, "手机：使用 Teams、Word、Excel 应用"))),
    el("li", null, el("div", { class: "l1" }, el("span", null, "电脑：将文件库添加到 OneDrive")), el("div", { class: "l2" }, "求助者和人员资料除外"))));
  // All-day events are dates; the others are shown in the time zone of this computer, which is named after them.
  const zoneName = (t) => { try { return new Intl.DateTimeFormat("en-GB", { timeZoneName: "short" }).formatToParts(t).find((p) => p.type === "timeZoneName")?.value || ""; } catch { return ""; } };
  const eventWhen = (x) => {
    const d = (v) => new Date(`${v.slice(0, 10)}T12:00:00`).toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "short" });
    if (x.allDay) return x.end && x.end.slice(0, 10) !== x.start.slice(0, 10) ? `${d(x.start)} 至 ${d(x.end)}` : d(x.start);
    const s = new Date(x.start), e = new Date(x.end || x.start); const day = (t) => t.toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "short" }), time = (t) => t.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
    return `${day(s)} ${time(s)}${+e > +s ? (day(e) === day(s) ? ` 至 ${time(e)}` : ` 至 ${day(e)} ${time(e)}`) : ""} ${zoneName(s)}`.trim();
  };
  function saveIcs(x) {
    const esc = (v) => String(v || "").replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n"); const z = (v) => new Date(v).toISOString().replace(/[-:]|\.\d+/g, "");
    const plain = (v, add = 0) => new Date(Date.parse(`${v.slice(0, 10)}T12:00:00Z`) + add * 864e5).toISOString().slice(0, 10).replace(/-/g, "");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AWDPI//Workbench//ZH", "BEGIN:VEVENT", `UID:event-${x.id}@awdpi.org`, `DTSTAMP:${z(Date.now())}`,
      ...(x.allDay ? [`DTSTART;VALUE=DATE:${plain(x.start)}`, `DTEND;VALUE=DATE:${plain(x.end || x.start, 1)}`] : [`DTSTART:${z(x.start)}`, `DTEND:${z(x.end || x.start)}`]),
      `SUMMARY:${esc(x.title)}`, x.place ? `LOCATION:${esc(x.place)}` : null, x.link ? `URL:${x.link}` : null, x.body || x.link ? `DESCRIPTION:${esc([x.body, x.link].filter(Boolean).join("\n"))}` : null, "END:VEVENT", "END:VCALENDAR"].filter(Boolean);
    const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" })); const l = el("a", { href: url, download: "awdpi-event.ics" }); document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function pageCalendar(sub) {
    const r = await api(`/v1/desk/events${sub === "past" ? "?past=1" : ""}`);
    const local = (v) => { if (!v) return ""; const t = new Date(v); t.setMinutes(t.getMinutes() - t.getTimezoneOffset()); return t.toISOString().slice(0, 16); };
    const form = (x) => {
      const all = el("input", { type: "checkbox", name: "allDay", checked: !!x?.allDay }); const s = el("input", { name: "eventStart" }), e = el("input", { name: "eventEnd" });
      const draw = () => { for (const [i, v] of [[s, x?.start], [e, x?.end]]) { const keep = i.value || (v ? (x.allDay ? v.slice(0, 10) : local(v)) : ""); i.type = all.checked ? "date" : "datetime-local"; i.value = all.checked ? keep.slice(0, 10) : keep.length === 10 ? `${keep}T09:00` : keep; } };
      all.addEventListener("change", draw); draw();
      const f = el("form", { class: "form", onsubmit: (ev) => ev.preventDefault() }, wide("标题", el("input", { name: "title", maxlength: 200, value: x?.title || "" })), field(`开始（${zoneName(new Date())}）`, s), field("结束（选填）", e), check(all, "全天"),
        field("地点（选填）", el("input", { name: "place", maxlength: 200, value: x?.place || "", placeholder: "例如：Teams 会议" })), field("链接（选填）", el("input", { name: "link", maxlength: 1000, value: x?.link || "", placeholder: "https://" })), ...audienceFields(r, x), wide("说明（选填）", el("textarea", { name: "body", rows: 3, maxlength: 4000 }, x?.body || "")));
      const iso = (v) => (!v ? "" : all.checked ? v : new Date(v).toISOString());
      return editor("/v1/desk/events", f, () => { const d = formData(f); return { ...d, allDay: all.checked, start: iso(s.value), end: iso(e.value) }; }, x, { status: "已取消", back: "正常", label: "取消日程", undo: "恢复日程" });
    };
    const row = (x) => {
      const o = x.edit ? opener("编辑", () => form(x)) : null;
      return el("li", null, el("div", { class: "l1" }, el("span", null, x.title), x.status === "已取消" ? tag("已取消") : null, x.status !== "已取消" && !r.past ? el("button", { class: "btn small text", type: "button", onclick: () => saveIcs(x) }, "下载到日历") : null, o?.b),
        el("div", { class: "l2" }, [eventWhen(x), x.place, x.forWhom !== "全体" ? `可见范围：${x.forWhom}` : null].filter(Boolean).join(" · ")), x.body ? el("p", { class: "small pre-line" }, x.body) : null,
        x.link ? el("div", { class: "l2" }, el("a", { href: x.link, target: "_blank", rel: "noopener" }, "打开链接")) : null, o?.box);
    };
    const months = new Map(); for (const x of r.events) { const d = x.allDay ? new Date(`${x.start.slice(0, 10)}T12:00:00`) : new Date(x.start); const k = d.toLocaleDateString("zh-CN", { year: "numeric", month: "long" }); if (!months.has(k)) months.set(k, []); months.get(k).push(x); }
    const add = r.mayPost && !r.past ? newCard("新建日程", "新建日程", () => form(null)) : null;
    show(top(add?.b), add?.box, months.size ? [...months].map(([k, xs]) => card(h2(k), el("ul", { class: "rows" }, xs.map(row)))) : card(null, empty("暂无日程")));
  }

  // ------------------------------------------------------------ 团队与群组：项目组、群发邮箱；志愿时长 (12-22)
  // 群发邮箱 was called 名单 until 12-22; the list and the API still say 名单.
  const LISTS = "名单";
  // People to tick, with a search box once there are many.
  function peoplePicks(people, name) {
    if (!people.length) return el("p", { class: "muted small" }, "暂无可选成员");
    const rows = people.map((p) => { const l = el("label", { class: "check" }, el("input", { type: "checkbox", name, value: p.id }), el("span", null, p.name, el("span", { class: "muted small" }, ` ${p.email}`))); l.dataset.q = `${p.name} ${p.email}`.toLowerCase(); return l; });
    const q = people.length > 8 ? el("input", { type: "search", placeholder: "搜索姓名或邮箱", "aria-label": "搜索姓名或邮箱", oninput: () => rows.forEach((r) => { r.hidden = !r.dataset.q.includes(q.value.trim().toLowerCase()); }) }) : null;
    return el("div", { class: "picks" }, q, el("div", { class: "picks-list" }, rows));
  }
  const picked = (box, name) => [...box.querySelectorAll(`input[name="${name}"]:checked`)].map((x) => x.value);

  async function pageGroups(sub) {
    const r = await api("/v1/desk/groups"); const kind = sub === "lists" ? LISTS : r.kinds.find((k) => k !== LISTS) || "项目组"; const isList = kind === LISTS; const word = isList ? "群发邮箱" : "项目组";
    const makeForm = () => {
      const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() }); const m = msgLine();
      const unit = sel("unitId", r.units.map((u) => [u.id, u.name])); const co = el("select", { name: "coOwner" }); const picks = el("div");
      const load = async () => { co.replaceChildren(el("option", { value: "" }, "请选择")); picks.replaceChildren(loading()); try { const o = await api(`/v1/desk/groups?unit=${encodeURIComponent(unit.value)}`); co.append(...o.owners.map((x) => el("option", { value: x.email }, x.name))); picks.replaceChildren(peoplePicks(o.members, "member")); } catch (e) { if (e !== STALE) picks.replaceChildren(el("p", { class: "msg bad" }, e.message)); } };
      unit.addEventListener("change", load); load();
      f.append(field("部门", unit), field("名称", el("input", { name: "name", maxlength: 40, placeholder: isList ? "例如：全体编辑" : "例如：年会筹备" }), "自动添加部门名"),
        isList ? field("邮箱地址", el("input", { name: "prefix", maxlength: 32, placeholder: "例如：brand-team" }), "自动添加前缀 list-，仅英国账号可发送") : "",
        field("第二位所有者", co), field("结束日期（选填）", el("input", { type: "date", name: "endOn" }), "到期前两周提醒"), wide("用途", el("textarea", { name: "purpose", rows: 2, maxlength: 500 })),
        el("div", { class: "wide" }, el("p", { class: "lbl" }, "成员"), picks, el("small", null, isList ? "最多 15 人，新建后可继续添加" : "可稍后添加")));
      const go = el("button", { class: "btn primary small", type: "button", onclick: () => act(go, m, () => { const d = formData(f); delete d.member; return api("/v1/desk/groups", { method: "POST", body: { ...d, kind, members: picked(picks, "member") }, form: f }); }, { ok: (x) => (x.address ? `已新建，地址：${x.address}` : "正在新建，约 2 分钟后可用") }) }, "新建");
      return [f, el("div", { class: "actions" }, go, m)];
    };
    const row = (g) => {
      const m = msgLine(); const live = g.status === "在用";
      const btn = (label, action, ask, cls) => { const b = el("button", { class: `btn small${cls ? ` ${cls}` : ""}`, type: "button", onclick: () => { if (ask && !confirm(ask)) return; act(b, m, () => api(`/v1/desk/groups/${g.id}`, { method: "POST", body: { action } }), { ok: "已更新" }); } }, label); return b; };
      const people = async (box) => {
        box.replaceChildren(loading());
        try {
          const x = await api(`/v1/desk/groups/${g.id}`); const pm = msgLine(); const picks = peoplePicks(x.choices, `add-${g.id}`);
          const again = { reload: false, ok: "已更新" }; const then = (p) => p.then((ok) => { if (ok) people(box); });
          const add = el("button", { class: "btn small", type: "button", onclick: () => then(act(add, pm, () => api(`/v1/desk/groups/${g.id}`, { method: "POST", body: { action: "add", people: picked(picks, `add-${g.id}`) } }), again)) }, "添加");
          box.replaceChildren(el("ul", { class: "rows" }, x.members.map((p) => { const b = p.owner ? tag("所有者") : el("button", { class: "btn small text", type: "button", onclick: () => then(act(b, pm, () => api(`/v1/desk/groups/${g.id}`, { method: "POST", body: { action: "remove", uid: p.uid } }), again)) }, "移除"); return el("li", null, el("div", { class: "l1" }, el("span", null, p.name), b), el("div", { class: "l2" }, p.email)); })),
            x.choices.length ? el("details", null, el("summary", null, "添加成员"), picks, el("div", { class: "actions" }, add)) : null, pm);
        } catch (e) { if (e !== STALE) box.replaceChildren(el("p", { class: "msg bad" }, e.message)); }
      };
      const o = live ? opener("成员", () => { const b = el("div"); people(b); return b; }, "btn small text", "收起") : null;
      const ed = live ? opener("编辑", () => {
        const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() }, wide("用途", el("textarea", { name: "purpose", rows: 2, maxlength: 500 }, g.purpose)), field("结束日期（选填）", el("input", { type: "date", name: "endOn", value: g.endOn }))); const em = msgLine();
        const go = el("button", { class: "btn primary small", type: "button", onclick: () => act(go, em, () => api(`/v1/desk/groups/${g.id}`, { method: "POST", body: { action: "edit", ver: g.ver, ...formData(f) }, form: f }), { ok: "已保存" }) }, "保存");
        return [f, el("div", { class: "actions" }, go, btn("停用", "close", `停用「${g.name}」？${isList ? "停用后成员将收不到邮件" : "停用后内容只读"}`, "danger"), em)];
      }) : null;
      return el("li", null, el("div", { class: "l1" }, el("span", null, g.name), live ? null : tag(g.status), o?.b, ed?.b, live || g.status === "建立中" ? null : g.status === "已停用" ? btn("启用", "reopen") : btn("重试", "retry")),
        el("div", { class: "l2" }, [g.unit, `所有者：${g.ownerNames.join("、")}`, g.endOn ? `结束日期 ${g.endOn}` : null].filter(Boolean).join(" · ")),
        g.address ? el("div", { class: "l2" }, el("a", { href: `mailto:${g.address}` }, g.address)) : null, g.purpose ? el("p", { class: "small pre-line" }, g.purpose) : null, g.error ? el("p", { class: "msg bad" }, g.error) : null, m, ed?.box, o?.box);
    };
    const mine = r.groups.filter((g) => (g.kind === LISTS) === isList); const live = mine.filter((g) => g.status !== "已停用"), off = mine.filter((g) => g.status === "已停用");
    const add = r.units.length && r.kinds.includes(kind) ? newCard(`新建${word}`, `新建${word}`, makeForm) : null;
    const teams = HOME?.links?.find((l) => l.key === "teams_uk" || l.key === "teams");
    show(top(add?.b), el("p", { class: "sub" }, isList ? "一个邮箱地址，邮件发给全部成员" : "含频道和文件的 Team"), add?.box, card(null, live.length ? el("ul", { class: "rows" }, live.map(row)) : empty(`暂无${word}`)),
      off.length ? card(el("details", null, el("summary", null, `已停用（${off.length}）`), el("ul", { class: "rows" }, off.map(row)))) : null,
      !isList && teams ? el("p", { class: "muted small" }, "临时沟通可直接在 Teams 新建群聊。", el("a", { href: teams.url, target: "_blank", rel: "noopener" }, "打开 Teams")) : null);
    if (live.some((g) => g.status === "建立中")) { const seq = SEQ; setTimeout(() => { if (seq === SEQ && !view.querySelector("form")) route({ quiet: true }); }, 8000); }
  }

  const hoursOf = (n) => `${n} 小时`;
  // Hours waiting for a head: on 申请审批 → 待处理.
  function hoursReview(list) {
    const m = msgLine(); const box = el("div"); const note = el("input", { maxlength: 250, placeholder: "退回原因", "aria-label": "退回原因" });
    box.append(...list.map((x) => el("label", { class: "check" }, el("input", { type: "checkbox", name: "rv", value: x.id, checked: true }), el("span", null, `${x.person} · ${x.date} · ${hoursOf(x.hours)}`, el("br"), el("span", { class: "muted small" }, `${x.activity}（${x.unit}）`)))));
    const send = (b, ok) => act(b, m, () => api("/v1/desk/hours/decision", { method: "POST", body: { ids: picked(box, "rv"), ok, note: note.value } }), { ok: ok ? "已同意" : "已退回" });
    const yes = el("button", { class: "btn primary small", type: "button", onclick: () => send(yes, true) }, "批量同意"), no = el("button", { class: "btn small", type: "button", onclick: () => send(no, false) }, "批量退回");
    return card(h2("志愿时长", list.length), el("div", { class: "review-list" }, box), el("div", { class: "actions" }, yes, note, no, m));
  }
  async function pageHours(sub) {
    const r = await api("/v1/desk/hours");
    if (sub === "team") return show(top(), card(null, r.team.length ? tbl([["姓名", "id"], ["部门"], ["今年", null, true], ["累计", null, true]], r.team.map((t) => ({ cells: [t.person, t.unit, hoursOf(t.year), hoursOf(t.total)] }))) : empty("暂无记录")));
    const form = (x) => {
      const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() }, field("日期", el("input", { type: "date", name: "date", max: r.today, value: x?.date || r.today })), field("时长（小时）", el("input", { type: "number", name: "hours", min: 0.5, max: 24, step: 0.5, value: x?.hours || "" }), "最小 0.5"),
        r.units.length > 1 ? field("服务部门", sel("unitId", r.units.map((u) => [u.id, u.name]), x?.unitId || r.units[0].id)) : el("input", { type: "hidden", name: "unitId", value: r.units[0]?.id || "" }), wide("工作内容", el("input", { name: "activity", maxlength: 250, value: x?.activity || "", placeholder: "例如：校对公众号文章" }), "请勿填写求助者信息"));
      const m = msgLine(); const go = el("button", { class: "btn primary small", type: "button", onclick: () => act(go, m, () => { const d = formData(f); return api(x ? `/v1/desk/hours/${x.id}` : "/v1/desk/hours", { method: x ? "PATCH" : "POST", body: { ...d, hours: Number(d.hours) }, form: f }); }, { ok: "已提交" }) }, "提交");
      const off = x ? el("button", { class: "btn small", type: "button", onclick: () => act(off, m, () => api(`/v1/desk/hours/${x.id}`, { method: "PATCH", body: { action: "withdraw" } }), { ok: "已撤回" }) }, "撤回") : null;
      return [f, el("div", { class: "actions" }, go, off, m)];
    };
    const row = (x) => { const o = ["待确认", "已退回"].includes(x.status) ? opener("编辑", () => form(x)) : null; return el("li", null, el("div", { class: "l1" }, el("span", null, x.activity), el("span", { class: "num" }, hoursOf(x.hours)), tag(x.status), o?.b), el("div", { class: "l2" }, [x.date, x.unit].filter(Boolean).join(" · ")), x.note ? el("p", { class: "small" }, `原因：${x.note}`) : null, o?.box); };
    const live = r.entries.filter((x) => x.status !== "已撤回");
    const add = r.canAdd ? newCard("登记时长", "登记时长", () => form(null)) : null; if (sub === "new" && add) add.b.click();
    show(top(add?.b), el("p", { class: "sub" }, "审批通过的时长计入志愿服务证明"), add?.box, r.canAdd ? null : el("p", { class: "note" }, "人员档案通过后可登记"),
      live.length ? el("div", { class: "stats two" }, el("div", { class: "stat" }, el("span", null, "已同意"), el("b", null, hoursOf(r.total))), el("div", { class: "stat" }, el("span", null, "待审批"), el("b", null, hoursOf(r.pending)))) : null,
      card(null, live.length ? el("ul", { class: "rows" }, live.map(row)) : empty("暂无记录")));
  }

  // ------------------------------------------------------------ 数据概览 (12-22): numbers only
  async function pageBoard() {
    const r = await api("/v1/desk/board");
    const stat = (n, label, href, sub) => el(href ? "a" : "div", { class: "stat", href }, el("span", null, label), el("b", null, n == null ? "–" : String(n)), sub ? el("small", null, sub) : null);
    const can = (key, href) => (seesTab(key) ? href || `#/${key}` : null);
    const bar = (w) => { const i = el("i"); i.style.width = `${w}%`; return i; }; // set from script: the page's security policy drops style attributes
    const bars = (title, rows, unit = "") => { const max = Math.max(1, ...rows.map((x) => x.n)); const shown10 = rows.slice(0, 10); const rest = rows.slice(10).reduce((n, x) => n + x.n, 0);
      return rows.length ? card(h2(title), el("ul", { class: "bars" }, [...shown10, ...(rest ? [{ name: "其他", n: rest }] : [])].map((x) => el("li", null, el("span", { class: "bl" }, x.name), el("span", { class: "bt", "aria-hidden": "true" }, bar(Math.max(1.5, Math.min(100, (x.n / max) * 100)))), el("b", { class: "num" }, `${x.n}${unit}`))))) : null; };
    const P = r.people, R = r.recruit, A = r.approvals, T = r.tickets, H = r.hours; const month = Number(r.today.slice(5, 7));
    show(top(), el("p", { class: "sub" }, `${r.scope} · 更新于 ${r.today}`),
      el("div", { class: "stats board" }, stat(P?.now, "在职人数", can("people"), P ? `${month} 月入职 ${P.joined}，离任 ${P.left}` : ""), stat(r.units.total, "部门", can("org"), `${r.units.noHead} 个未设负责人`), stat(R?.open, "招募岗位", null, R?.new30 != null ? `30 天内申请 ${R.new30}` : ""), stat(R?.active, "进行中的应聘"),
        stat(H?.year, "今年志愿时长", can("hours"), H ? `本月 ${H.month} 小时` : ""), stat(A?.open, "进行中的审批", can("requests-todo", "#/requests/todo"), A?.days != null ? `平均 ${A.days} 天完成` : ""), stat(T?.open, "未解决工单", null, T ? `30 天内新增 ${T.new30}` : ""), stat(r.assets?.soon, "60 天内到期的资产", can("assets"))),
      el("div", { class: "grid" }, stack("s6", P ? bars("部门人数", P.unit) : null, P ? card(h2("入职与离任"), tbl([["月份", "id"], ["入职", "num", true], ["离任", "num", true]], P.months.map((m) => ({ cells: [m.month, m.joined, m.left] })))) : null),
        stack("s6", P ? bars("签约机构", P.entity) : null, P ? bars("人员类型", P.type) : null, R?.status ? bars("招募进度", R.status) : null, H ? bars("今年各部门志愿时长", H.unit, " 小时") : null, A ? bars("近 90 天审批", A.form) : null)));
  }

  // ------------------------------------------------------------ 发文需求 (12-22): straight into 品牌与社媒处's table, and the panel
  const PUB_YN = [["", "请选择"], "是", "否"];
  const pubRow = (x) => el("li", null, el("div", { class: "l1" }, x.link ? el("a", { href: x.link, target: "_blank", rel: "noopener noreferrer" }, x.title) : el("span", null, x.title), tag(x.state)),
    el("div", { class: "l2" }, [x.no, `期望 ${x.expected || "未填写"}`, ...x.platforms.map((p) => `${p.name}：${p.status}`)].join(" · ")));
  async function pagePublish(sub) {
    if (sub === "board") return pagePublishBoard(); if (sub === "social") return pagePublishSocial();
    const r = await api("/v1/desk/publish");
    const f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
      r.units.length > 1 ? field("提报部门", sel("unitId", r.units.map((u) => [u.id, u.name]))) : field("提报部门", el("input", { value: r.units[0]?.name || "", disabled: true })),
      field("联系人", el("input", { value: r.poc, disabled: true })),
      wide("帖子名称/类别", el("input", { name: "title", maxlength: 200, placeholder: "例如：公益项目志愿者招募" })),
      wide("物料链接", el("input", { name: "link", type: "url", maxlength: 1500, placeholder: "https://" }), "请确认品牌与社媒处可以打开"),
      field("期望发布时间", el("input", { name: "expected", type: "date", min: r.today })), field("提报部门是否提供海报", sel("poster", PUB_YN)),
      field("是否需要发布小红书", sel("wantRed", PUB_YN)), field("是否需要发公众号", sel("wantOa", PUB_YN)), field("是否需要发 INS", sel("wantIns", PUB_YN)), field("是否需要发布 LinkedIn", sel("wantLi", PUB_YN)),
      wide("特殊发布需求（选填）", el("textarea", { name: "special", rows: 3, maxlength: 2000 }), "请勿填写求助者信息"));
    const m = msgLine();
    const go = el("button", { class: "btn primary", type: "button", onclick: () => act(go, m, async () => { const x = await api("/v1/desk/publish", { method: "POST", body: formData(f), form: f }); return x; }, { ok: (x) => `已提交，编号 ${x.no}` }) }, "提交");
    show(back(), head("发文需求", r.canSee ? el("a", { class: "btn", href: "#/publish/board" }, "查看数据") : null, r.table ? el("a", { class: "btn", href: r.table, target: "_blank", rel: "noopener noreferrer" }, "打开多维表格") : null),
      el("div", { class: "grid" }, el("div", { class: "s8" }, card(null, r.canAdd ? [f, el("div", { class: "actions" }, go, m)] : empty("人员档案通过后可用"))),
        el("div", { class: "s4" }, card(h2("我发起的"), !r.ready ? empty("暂时无法读取，请稍后重试") : r.mine.length ? el("ul", { class: "rows" }, r.mine.map(pubRow)) : empty("暂无记录"), r.mine.length ? el("p", { class: "muted small" }, "如需修改，请联系品牌与社媒处") : null))));
  }

  // The panel, drawn after the picture 品牌与社媒处 used in Feishu. Single series use the site's brown; states and dates
  // have their own colours, always with the number written beside them.
  const svg = (name, attrs, ...kids) => { const n = document.createElementNS("http://www.w3.org/2000/svg", name); for (const [k, v] of Object.entries(attrs || {})) if (v != null) n.setAttribute(k, v); n.append(...kids.flat(Infinity).filter((x) => x != null)); return n; };
  const STATE_COLOR = { 待审核: "#257de0", 已排期: "#f47230", 已发布: "#00b894", 不发布: "#f2a600" };
  // parts: [{ name, n, color }]; hole 0 = a pie, 0.62 = a ring
  function wheel(parts, hole) {
    const total = parts.reduce((s, p) => s + p.n, 0); const live = parts.filter((p) => p.n); if (!total) return empty("暂无数据");
    const at = (a, r) => [100 + r * Math.sin(a), 100 - r * Math.cos(a)].map((v) => v.toFixed(2)).join(" "); let a0 = 0; const pct = (n) => `${Math.round((n / total) * 100)}%`;
    const pic = svg("svg", { viewBox: "0 0 200 200", class: "wheel", "aria-hidden": "true" }, live.map((p) => {
      const a1 = a0 + (p.n / total) * Math.PI * 2; const full = live.length === 1; const big = a1 - a0 > Math.PI ? 1 : 0; const R = 92, r = R * hole;
      const d = full ? `M ${at(0, R)} A ${R} ${R} 0 1 1 ${at(Math.PI, R)} A ${R} ${R} 0 1 1 ${at(0, R)} Z${r ? ` M ${at(0, r)} A ${r} ${r} 0 1 0 ${at(Math.PI, r)} A ${r} ${r} 0 1 0 ${at(0, r)} Z` : ""}`
        : r ? `M ${at(a0, R)} A ${R} ${R} 0 ${big} 1 ${at(a1, R)} L ${at(a1, r)} A ${r} ${r} 0 ${big} 0 ${at(a0, r)} Z` : `M 100 100 L ${at(a0, R)} A ${R} ${R} 0 ${big} 1 ${at(a1, R)} Z`;
      a0 = a1; return svg("path", { d, fill: p.color, class: "slice", "fill-rule": "evenodd" }, svg("title", null, `${p.name} ${p.n}（${pct(p.n)}）`));
    }));
    const dot = (c) => svg("svg", { viewBox: "0 0 10 10", class: "dot", "aria-hidden": "true" }, svg("circle", { cx: 5, cy: 5, r: 5, fill: c }));
    return el("div", { class: "wheel-row" }, pic, el("ul", { class: "legend" }, parts.map((p) => el("li", null, dot(p.color), el("span", null, p.name), el("b", { class: "num" }, String(p.n)), el("small", null, pct(p.n))))));
  }
  // A line over days, drawn at the width it gets (so the letters keep their size on a phone).
  function lineBox(days, label) {
    const box = el("div", { class: "line-box", role: "img", "aria-label": label }); const tip = el("div", { class: "tip", hidden: true });
    const draw = () => {
      const W = box.clientWidth; if (!W) return; const H = 220, R = 14, T = 18, B = 26; const max = Math.max(1, ...days.map((d) => d.n)); const top = max < 4 ? max : Math.ceil(max / 4) * 4; const L = Math.max(28, 12 + 8 * String(top).length);
      const x = (i) => (days.length === 1 ? (L + W - R) / 2 : L + (i / (days.length - 1)) * (W - L - R)), y = (n) => T + (1 - n / top) * (H - T - B);
      const ticks = [...new Set((max < 4 ? Array.from({ length: max + 1 }, (_, i) => i) : [0, top / 4, top / 2, (top * 3) / 4, top]).map(Math.round))];
      const every = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor((W - L - R) / 62)))); const cross = svg("line", { y1: T, y2: H - B, class: "cross", visibility: "hidden" }), on = svg("circle", { r: 5, class: "pt on", visibility: "hidden" });
      const pic = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H },
        ticks.map((n) => [svg("line", { x1: L, x2: W - R, y1: y(n), y2: y(n), class: "gridline" }), svg("text", { x: L - 8, y: y(n) + 4, "text-anchor": "end" }, String(n))]),
        days.map((d, i) => (i % every === 0 ? svg("text", { x: x(i), y: H - 6, "text-anchor": i === 0 && days.length > 1 ? "start" : i === days.length - 1 && days.length > 1 ? "end" : "middle" }, d.short) : null)),
        cross, svg("polyline", { points: days.map((d, i) => `${x(i).toFixed(1)},${y(d.n).toFixed(1)}`).join(" "), class: "ln" }), days.length <= 31 ? days.filter((d) => d.n).map((d) => svg("circle", { cx: x(days.indexOf(d)), cy: y(d.n), r: 4, class: "pt" })) : null, on);
      const move = (e) => { const b = pic.getBoundingClientRect(); const px = (e.clientX - b.left) * (W / b.width); const i = days.length === 1 ? 0 : Math.max(0, Math.min(days.length - 1, Math.round(((px - L) / (W - L - R)) * (days.length - 1)))); const d = days[i];
        for (const n of [cross, on]) n.setAttribute("visibility", "visible"); cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); on.setAttribute("cx", x(i)); on.setAttribute("cy", y(d.n));
        tip.textContent = `${d.name}：${d.n}`; tip.hidden = false; tip.style.left = `${Math.max(50, Math.min(W - 50, x(i)))}px`; tip.style.top = `${Math.max(0, y(d.n) - 34)}px`; };
      pic.addEventListener("pointermove", move); pic.addEventListener("pointerdown", move); pic.addEventListener("pointerleave", () => { tip.hidden = true; for (const n of [cross, on]) n.setAttribute("visibility", "hidden"); });
      box.replaceChildren(pic, tip);
    };
    new ResizeObserver(draw).observe(box); return box;
  }
  // Days without a request count as 0; past a month the points are weeks.
  function dayPoints(list) {
    if (!list.length) return []; const m = new Map(list.map((x) => [x.name, x.n])); const first = list[0].name, last = list[list.length - 1].name; const span = Math.round((Date.parse(last) - Date.parse(first)) / 864e5) + 1; const step = span > 31 ? 7 : 1; const out = [];
    for (let d = first; d <= last && out.length < 400; d = addDays(d, step)) { let n = 0; for (let i = 0; i < step; i++) n += m.get(addDays(d, i)) || 0; out.push({ name: step === 7 ? `${d} 起一周` : d, short: `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`, n }); }
    return out;
  }
  let PUB_RANGE = "all";
  async function pagePublishBoard() {
    const r = await api(`/v1/desk/publish/board?range=${PUB_RANGE}`);
    const stat = (n, label) => el("div", { class: "stat" }, el("span", null, label), el("b", null, String(n)));
    const grow = (cls, prop, v) => { const i = el("i", { class: cls || null }); i.style[prop] = `${v}%`; return i; };
    const pick = sel("range", [["all", "全部"], ["month", "本月"], ["90", "近 90 天及以后"]], PUB_RANGE); pick.addEventListener("change", () => { PUB_RANGE = pick.value; route({ quiet: true }); });
    const pm = Math.max(1, ...r.platforms.map((x) => x.n));
    const plats = el("ul", { class: "bars two" }, r.platforms.map((x) => el("li", { title: `${x.name}：需求 ${x.n}，已完成 ${x.done}` }, el("span", { class: "bl" }, x.name), el("span", { class: "bt", "aria-hidden": "true" }, x.done ? grow("", "width", (x.done / pm) * 100) : null, x.n > x.done ? grow("rest", "width", ((x.n - x.done) / pm) * 100) : null), el("b", { class: "num" }, `${x.done} / ${x.n}`))));
    const us = r.units.slice(0, 8), rest = r.units.slice(8).reduce((n, x) => n + x.n, 0); const cols = rest ? [...us, { name: "其他", n: rest }] : us; const um = Math.max(1, ...cols.map((x) => x.n));
    const units = cols.length ? el("ul", { class: "bars" }, cols.map((x) => el("li", null, el("span", { class: "bl" }, x.name), el("span", { class: "bt", "aria-hidden": "true" }, grow("", "width", (x.n / um) * 100)), el("b", { class: "num" }, String(x.n))))) : empty("暂无数据");
    const pts = dayPoints(r.days);
    const best = r.titles.slice(0, 3), more = r.titles.slice(3, 10);
    const rank = best.length ? el("div", null, el("ol", { class: "podium" }, [1, 0, 2].filter((i) => best[i]).map((i) => el("li", { class: `m${i + 1}`, value: i + 1 }, el("b", null, String(i + 1)), el("span", null, best[i].name), el("small", { class: "num" }, String(best[i].n))))),
      more.length ? el("ol", { class: "rank", start: 4 }, more.map((x, i) => el("li", null, el("span", { class: "num" }, String(i + 4)), el("span", null, x.name), el("b", { class: "num" }, String(x.n))))) : null) : empty("暂无数据");
    const done = r.reviews.filter((x) => x.name), none = r.reviews.find((x) => !x.name)?.n || 0; const last = done.slice(-4), early = done.slice(0, -4).reduce((n, x) => n + x.n, 0);
    const blues = ["#9dc8f7", "#519ced", "#2370cd", "#0f4a96"].slice(-last.length || 4);
    const review = [...(early ? [{ name: "更早", n: early, color: "#cce3fd" }] : []), ...last.map((x, i) => ({ name: x.name, n: x.n, color: blues[i] })), ...(none ? [{ name: "待审核", n: none, color: "#c9c5bf" }] : [])];
    const link = (x) => (x.link ? el("a", { href: x.link, target: "_blank", rel: "noopener noreferrer" }, "查看物料") : x.linkText || "未填写");
    const st = [["小红书", "Red"], ["公众号", "Oa"], ["INS", "Ins"], ["LinkedIn", "Li"]];
    const plat = (x) => { const on = st.filter(([, k]) => x[`want${k}`] === "是" || x[`st${k}`] === "已完成"); return on.length ? on.map(([name, k]) => el("span", { class: "sub2" }, `${name}：${x[`st${k}`] || "未开始"}`)) : "无"; };
    show(top(el("a", { class: "btn primary", href: "#/publish" }, "新建发文需求"), r.links?.table ? el("a", { class: "btn", href: r.links.table, target: "_blank", rel: "noopener noreferrer" }, "打开多维表格") : null, r.links?.calendar ? el("a", { class: "btn", href: r.links.calendar, target: "_blank", rel: "noopener noreferrer" }, "发布日历") : null),
      el("div", { class: "head2" }, el("label", { class: "inline" }, "期望发布时间", pick)),
      el("div", { class: "stats board" }, stat(r.total, "需求总数"), stat(r.waiting, "待审核需求数"), stat(r.planned, "已排期需求数"), stat(r.out, "已发布需求数")),
      !r.total ? card(null, empty("暂无发文需求")) : [
        el("div", { class: "grid even" }, el("div", { class: "s4" }, card(h2("需求状态分布"), wheel(r.states.map((x) => ({ ...x, color: STATE_COLOR[x.name] })), 0))),
          el("div", { class: "s4" }, card(h2("各平台发布需求分布"), plats, el("p", { class: "key" }, el("i", null), "已完成", el("i", { class: "rest" }), "未完成"))), el("div", { class: "s4" }, card(h2("责任来源需求分布"), units))),
        el("div", { class: "grid even" }, stack("s8", card(h2("期望发布时间趋势"), pts.length ? lineBox(pts, `期望发布时间从 ${pts[0].name} 到 ${r.days[r.days.length - 1].name}，每天的需求数`) : empty("暂无数据")), card(h2("审核时间分布"), wheel(review, 0.62))), el("div", { class: "s4" }, card(h2("帖子类型排行"), rank))),
        card(h2("发布需求明细", r.rows.length), tbl([["需求", "id"], ["提报部门+POC"], ["期望发布", "date"], ["各平台"], ["海报"], ["特殊发布需求"], ["审核"], ["状态", "st"]], r.rows.slice(0, 200).map((x) => ({
          cells: [[x.title || "未填写", el("span", { class: "sub2" }, x.no, " · ", link(x))], x.dept, x.expected || "—", plat(x), x.poster || "—", x.special || "—", [x.reviewer || "—", x.reviewedOn ? el("span", { class: "sub2" }, x.reviewedOn) : null], tag(x.state)] }))),
          r.rows.length > 200 ? el("p", { class: "muted small" }, "仅显示最新 200 条") : null)]);
  }

  // ------------------------------------------------------------ 内容发布：社媒数据 (12-27)
  // Our own accounts, read once a day (tools/social-stats). Instagram so far; 公众号 comes when the account is verified.
  let SOC_RANGE = "28", SOC_SORT = "d";
  async function pagePublishSocial() {
    const r = await api(`/v1/desk/publish/social?range=${SOC_RANGE}`), g = r.instagram, now = g.now, nr = (n) => (n == null ? "—" : Number(n).toLocaleString("en-GB"));
    const pick = sel("range", Object.entries(r.spans).sort(([a], [b]) => ["28", "90", "month", "last"].indexOf(a) - ["28", "90", "month", "last"].indexOf(b)), SOC_RANGE); pick.addEventListener("change", () => { SOC_RANGE = pick.value; route({ quiet: true }); });
    const bar = [top(el("a", { class: "btn", href: `https://www.instagram.com/${encodeURIComponent(now?.user || "awdpi_global")}/`, target: "_blank", rel: "noopener noreferrer" }, "打开 Instagram")), el("div", { class: "head2" }, el("label", { class: "inline" }, "时间范围", pick), el("p", { class: "sub" }, dots("Instagram", `${r.from} 至 ${r.to}`, g.until ? `数据更新到 ${g.until}` : null)))];
    if (!now || g.views == null) return show(bar, card(null, empty("这段时间没有数据")));
    const stat = (n, label, sub) => el("div", { class: "stat" }, el("span", null, label), el("b", null, nr(n)), sub ? el("small", null, sub) : null);
    const than = (k) => { const b = g.before?.[k]; if (!b) return null; const p = Math.round(((g[k] - b) / b) * 100); return p === 0 ? "与上一时段持平" : p > 0 ? `比上一时段多 ${p}%` : `比上一时段少 ${-p}%`; };
    const change = g.gained == null ? null : g.gained > 0 ? `增加 ${nr(g.gained)}` : g.gained < 0 ? `减少 ${nr(-g.gained)}` : "没有变化";
    const pts = dayPoints(g.series.map((x) => ({ name: x.d, n: x.views })));
    const grow = (v) => { const i = el("i"); i.style.width = `${v}%`; return i; };
    const names = (() => { try { return new Intl.DisplayNames([window.AWDPI_I18N?.lang === "en" ? "en" : "zh-CN"], { type: "region" }); } catch { return null; } })(), land = (k) => { try { return names?.of(k) || k; } catch { return k; } };
    const share = (l, name) => (l?.length ? el("ul", { class: "bars" }, l.map((x) => el("li", null, el("span", { class: "bl", translate: "no" }, name(x.k)), el("span", { class: "bt", "aria-hidden": "true" }, grow((x.p / Math.max(...l.map((y) => y.p))) * 100)), el("b", { class: "num" }, `${x.p}%`)))) : empty("暂无数据"));
    const SORT = { d: "最新发布", views: "浏览量最多", interactions: "互动最多" }, s = sel("sort", Object.entries(SORT), SOC_SORT), box = el("div"); let shown = 10;
    const draw = () => {
      const l = [...g.list].sort((a, b) => (SOC_SORT === "d" ? b.d.localeCompare(a.d) : (b[SOC_SORT] ?? -1) - (a[SOC_SORT] ?? -1)));
      box.replaceChildren(...(l.length ? [tbl([["帖子", "id"], ["浏览量", "num", true], ["触达账号", "num", true], ["点赞", "num", true], ["评论", "num", true], ["收藏", "num", true], ["分享", "num", true]], l.slice(0, shown).map((x) => ({
        cells: [[el("a", { href: x.link, target: "_blank", rel: "noopener noreferrer", translate: "no" }, x.text || "Instagram"), el("span", { class: "sub2" }, dots(x.d, x.kind))], ...["views", "reach", "likes", "comments", "saves", "shares"].map((k) => nr(x[k]))] }))),
        l.length > shown ? el("div", { class: "actions" }, el("button", { class: "btn", type: "button", onclick: () => { shown += 50; draw(); } }, "加载更多")) : ""] : [empty("这段时间没有发布帖子")]));
    };
    s.addEventListener("change", () => { SOC_SORT = s.value; shown = 10; draw(); }); draw();
    const old = Math.round((Date.parse(today()) - Date.parse(now.day)) / 864e5);
    show(bar, old > 3 ? el("p", { class: "note bad" }, `数据已有 ${old} 天没有更新，请联系 IT`) : null,
      el("div", { class: "stats board" }, stat(g.followers ?? now.followers, "粉丝", change), stat(g.views, "浏览量", than("views")), stat(g.interactions, "互动", than("interactions")), stat(g.visits, "主页访问", than("visits"))),
      card(h2("浏览量趋势"), pts.length ? lineBox(pts, `浏览量从 ${pts[0].name} 到 ${g.until}`) : empty("暂无数据")),
      card(h2("帖子", g.list.length), el("div", { class: "filters" }, el("label", null, "排序", s)), box, el("p", { class: "muted small" }, "每条帖子显示发布至今的累计数据，最近两天的数据还会变化")),
      el("div", { class: "grid even" }, stack("s4", card(h2("粉丝所在国家和地区"), share(now.audience.country, land))), stack("s4", card(h2("粉丝所在城市"), share(now.audience.city, (k) => k.split(",")[0]))),
        stack("s4", card(h2("粉丝年龄"), share([...now.audience.age].sort((a, b) => a.k.localeCompare(b.k)), (k) => k)), card(h2("粉丝性别"), share(now.audience.gender, (k) => (window.AWDPI_I18N?.t ?? ((x) => x))({ F: "女性", M: "男性" }[k] || "未知"))))));
  }

  // ------------------------------------------------------------ 系统管理：操作日志 (12-19)
  // The log keeps the words of its time; these are the ones people read now.
  const LOG_MODULE = { 台账: "资产", 目录与日历: "应用、日程与群组", 部门站点: "文件搜索", 角色: "角色与权限" };
  const LOG_ACT = { 发公告: "发布公告", 撤下公告: "取消发布公告", 改公告: "编辑公告", 改组织架构: "编辑组织架构", 提议改组织架构: "申请变更组织架构", 设代理: "设置代理人", 直接入职: "添加成员", 直接开号: "开通账号", 确认志愿时长: "同意志愿时长", 授予: "添加角色", 提议: "申请角色", 自动授予: "自动添加角色", 自动收回: "自动收回角色", 离任撤销: "离任收回角色",
    "加进 Entra 组": "加入安全组", "移出 Entra 组": "移出安全组", 加进管理层只读组: "开通文件搜索", 移出管理层只读组: "关闭文件搜索", 管理层只读组加进站点访问者: "接入文件搜索", 申请已执行: "申请标记完成", 停用项目组或群发邮箱: "停用项目组或群发邮箱" };
  let AUDIT_M = ""; let AUDIT_SINCE = "";
  async function pageAudit() {
    const since = AUDIT_SINCE || addDays(today(), -30);
    const r = await api(`/v1/audit?since=${since}${AUDIT_M ? `&module=${encodeURIComponent(AUDIT_M)}` : ""}`);
    const m = sel("module", [["", "全部模块"], ...r.modules.map((x) => [x, LOG_MODULE[x] || x])], AUDIT_M);
    const s = el("input", { type: "date", value: since, max: today() });
    const q = el("input", { type: "search", placeholder: "操作人或操作内容", "aria-label": "搜索" });
    const box = el("div"); let shownN = 100;
    const draw = () => {
      const t = q.value.trim().toLowerCase();
      const rows = r.entries.filter((e) => !t || [e.actor, e.target, e.action, LOG_ACT[e.action], e.onBehalfOf].some((x) => String(x || "").toLowerCase().includes(t)));
      box.replaceChildren(...(rows.length ? [tbl([["时间", "date"], ["操作人"], ["模块", null, true], ["操作内容"], ["原因", null, true]], rows.slice(0, shownN).map((e) => ({
        cells: [fmtTime(e.at), [e.actor, e.onBehalfOf ? el("span", { class: "sub2" }, `代理 ${e.onBehalfOf}`) : null], LOG_MODULE[e.module] || e.module, [LOG_ACT[e.action] || e.action, el("span", { class: "sub2" }, e.target)], e.basis ? el("span", { translate: "no" }, e.basis) : ""],
      }))), rows.length > shownN ? el("div", { class: "actions" }, el("button", { class: "btn", type: "button", onclick: () => { shownN += 100; draw(); } }, "加载更多")) : ""] : [empty("暂无记录")]));
    };
    q.addEventListener("input", () => { shownN = 100; draw(); });
    m.addEventListener("change", () => { AUDIT_M = m.value; route({ quiet: true }); });
    s.addEventListener("change", () => { AUDIT_SINCE = s.value; route({ quiet: true }); });
    draw();
    show(top(), r.ready === false ? el("p", { class: "note" }, "操作日志未启用") : null,
      card(null, el("div", { class: "filters" }, el("label", { class: "grow" }, "搜索", q), el("label", null, "模块", m), el("label", null, "开始日期", s)), box));
  }

  // ------------------------------------------------------------ 添加成员 (12-22, 直接入职)
  // HR (人事 · 全部 / 档案与变动) and IT put someone on record without an application. No second approval: the
  // onboarding agreements go out at once, and the account opens by itself once the person has signed.
  const OB_FIELD = {
    personalEmail: "个人邮箱格式有误。", entity: "请选择签约机构。", personType: "请选择人员类型。", probation: "请选择适应期。", accountMode: "请选择账号类型。",
    alias: "账号名格式有误，须以小写字母开头，可包含数字、点和连字符。", domain: "该域名不适用于所选地区。",
    reason: "请填写原因。", startDate: "开始日期不能早于 30 天前。", termEnd: "任期结束须晚于开始日期。", deptId: "请选择部门。", roleId: "请选择岗位。",
  };
  const OB_ERR = {
    already_proposed: "你已经提交过这位成员的申请，正在等待批准。", join_decided: "这项申请已经处理过了，请刷新页面。", joins_not_ready: "功能尚未启用，请联系 IT。",
    alias_taken: "账号名已被使用，请更换。", formal_not_allowed: "正式账号仅限带薪人员和不领薪高层，其他人员请选择访客账号。",
    no_tenant: "澳洲暂无正式账号，请选择访客账号。", tenant_not_ready: "账号服务暂时无法连接，请联系 IT。", account_check_failed: "账号名暂时无法核对，请稍后重试。",
    no_free_license: "许可证已用完，请联系 IT。",
  };
  const obMessage = (e) => [OB_ERR[e.code] || (e.code === "invalid" ? ERR.invalid : e.message), ...e.fields.map((f) => OB_FIELD[f] || FIELD[f]).filter(Boolean)].join(" ");

  async function pageOnboard() {
    const r = HOME.roles;
    if (!mayOnboard(HOME)) return show(back("通讯录", "#/people"), head("添加成员"), card(null, el("p", null, ERR.forbidden)));
    const o = await api("/v1/desk/onboard/options");
    const C = o.choices;
    const fa = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
      wide("中文法定姓名（选填）", el("input", { name: "legalNameZh", maxlength: 40 })),
      field("英文名（Given name）", el("input", { name: "givenNameEn", maxlength: 60 })),
      field("英文姓（Family name）", el("input", { name: "familyNameEn", maxlength: 60 })),
      wide("个人邮箱", el("input", { name: "personalEmail", type: "email", maxlength: 200 }), "用于接收协议和初始密码"));
    const roleSel = sel("roleId", [["", "请先选择部门"]]); roleSel.disabled = true;
    const deptSel = sel("deptId", [["", "请选择"], ...o.departments.filter((d) => (o.roles[d.id] || []).length).map((d) => [d.id, d.name])]);
    deptSel.addEventListener("change", () => {
      const list = o.roles[deptSel.value] || [];
      roleSel.replaceChildren(...(list.length === 1 ? [] : [el("option", { value: "" }, list.length ? "请选择" : "请先选择部门")]),
        ...list.map((x) => el("option", { value: x.id }, ["负责人", "管理层"].includes(x.kind) && !x.name.includes(x.kind) ? `${x.name}（${x.kind}）` : x.name)));
      roleSel.disabled = !list.length;
    });
    const posts = AWDPIRoles.posts(el, { units: o.departments.filter((d) => (o.roles[d.id] || []).length), rolesOf: (id) => o.roles[id] });
    const psych = el("input", { type: "checkbox", name: "psych", value: "1" });
    const qual = wide("专业资质", el("input", { name: "qualification", maxlength: 250 }), "执照名称和编号，没有请填写「无」");
    qual.hidden = true;
    psych.addEventListener("change", () => { qual.hidden = !psych.checked; });
    const entitySel = sel("entity", [["", "请选择"], ...C.entity]);
    const typeSel = sel("personType", [["", "请选择"], ...C.personType]);
    const fb = el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
      field("部门", deptSel), field("岗位", roleSel, "有多个岗位时，这里选主岗。负责人岗位须选为主岗，并另签《负责人入职协议》"), posts.el,
      field("签约机构", entitySel), field("人员类型", typeSel),
      field("开始日期", el("input", { name: "startDate", type: "date", value: today(), min: addDays(today(), -30) })),
      field("适应期", sel("probation", C.probation, "三个月")),
      field("任期结束（选填）", el("input", { name: "termEnd", type: "date" }), "默认一年"),
      el("div", { class: "wide" }, check(psych, "心理支持岗位（另签《心理支持志愿者服务协议》）")), qual);
    // The account: a formal one (paid staff and unpaid senior leaders, in UK/US/BE) or a UK guest invitation.
    const modeSel = sel("accountMode", [["开正式账号", "正式账号"], ["访客", "英国访客账号"]]);
    const alias = el("input", { name: "alias", maxlength: 40, autocomplete: "off", spellcheck: "false" });
    const domainSel = sel("domain", [["", "默认域名"]]);
    const aliasF = field("账号名", alias, "邮箱 @ 前的部分");
    const domainF = field("域名", domainSel, "总部人员使用 hq.awdpi.org");
    const quota = el("p", { class: "muted small wide" });
    const fc = el("form", { class: "form", onsubmit: (e) => e.preventDefault() }, field("账号类型", modeSel), aliasF, domainF, quota,
      wide("备注（选填）", el("textarea", { name: "basis", rows: 2, maxlength: 300 })));
    let aliasTouched = false;
    alias.addEventListener("input", () => { aliasTouched = true; });
    const suggest = () => {
      if (aliasTouched) return;
      const d = formData(fa);
      const g = (d.givenNameEn || "").toLowerCase().replace(/[^a-z]/g, ""); const f = (d.familyNameEn || "").toLowerCase().replace(/[^a-z]/g, "");
      alias.value = g && f ? `${g}.${f}` : "";
    };
    fa.addEventListener("input", suggest);
    const sync = () => {
      const formalOk = C.formalTypes.includes(typeSel.value) && C.accountTenants.includes(entitySel.value);
      if (!formalOk && modeSel.value === "开正式账号" && typeSel.value && entitySel.value) modeSel.value = "访客";
      modeSel.querySelector('option[value="开正式账号"]').disabled = !!(typeSel.value && entitySel.value) && !formalOk;
      const formal = modeSel.value === "开正式账号";
      aliasF.hidden = !formal;
      const doms = C.domains[entitySel.value] || [];
      domainSel.replaceChildren(el("option", { value: "" }, "默认域名"), ...doms.map((x) => el("option", { value: x }, x)));
      domainF.hidden = !formal || !doms.length;
      const q = o.quota[entitySel.value];
      quota.textContent = formal ? (q ? (q.ok ? `${entitySel.value}可用许可证：${q.free}` : "许可证数量暂时无法读取") : "正式账号仅限英国、美国、比利时")
        : "使用个人邮箱登录";
    };
    [typeSel, entitySel, modeSel].forEach((x) => x.addEventListener("change", sync));
    sync();
    const forms = [fa, fb, fc];
    const m = msgLine();
    const body = (extra) => {
      const d = Object.assign({}, ...forms.map(formData));
      return { ...d, extra: posts.value(), psych: psych.checked, qualification: psych.checked ? d.qualification : "", termEnd: d.termEnd || "", ...extra };
    };
    const page = [
      back("通讯录", "#/people"), head("添加成员"),
      el("p", { class: "sub" }, o.approval ? "提交后由人事或 IT 批准，批准后系统发送协议，本人签署后自动开通账号" : "签署协议后自动开通账号"),
      section("基本信息", "姓名与证件一致", fa),
      section("任职信息", null, fb),
      section("账号", null, fc),
    ];
    let next; let dupOk = false;
    const again = () => { dupOk = false; show(...page, el("div", { class: "actions end" }, next, m)); };
    const submit = async (btn, mm) => {
      btn.disabled = true; mm.say("处理中…");
      try {
        const x = await api("/v1/desk/onboard", { method: "POST", body: body({ duplicateOk: dupOk }) });
        done(x);
      } catch (e) { btn.disabled = false; markForms(forms, e.fields); mm.say(obMessage(e), true); }
    };
    function done(x) {
      if (x.waiting) return show(back("内推与添加", "#/adds"), head("添加成员"), card("已提交，等待批准", el("p", null, `${x.title}的申请已提交。人事或 IT 批准后，系统会发送协议；结果会邮件通知你。`),
        el("div", { class: "actions" }, el("a", { class: "btn", href: `#/adds/${x.id}` }, "查看申请"), el("a", { class: "btn primary", href: "#/onboard", onclick: () => setTimeout(() => route(), 0) }, "继续添加"))));
      const sg = x.signing || {};
      const sent = sg.state === "已发";
      show(back("通讯录", "#/people"), head("添加成员"), card(sent ? "已建档，协议已发送" : "已建档，协议待发送",
        kv([["姓名", x.title], ["NetID", x.netId || "—"], ["账号", x.account ? `${x.account}（签署后开通）` : "英国访客账号（签署后开通）"],
          ["协议", (sg.keys || []).map((k) => `《${k}》`).join("")], ["签署截止", sent ? fmtDay(sg.due) : ""],
          ["临时版本", (sg.interim || []).length ? (sg.interim || []).map((k) => `《${k}》`).join("") : ""],
          ["待定内容", (sg.pending || []).join("、")],
          ["成员信息表", x.info === "待填" ? "已发送到个人邮箱" : x.info === "待发" ? "邮件发送失败，系统将自动重试" : x.info === "" ? "未发送，可在人员档案中发送" : ""]]),
        sent ? el("p", { class: "muted" }, "签署链接 14 天内有效")
          : el("p", { class: "note" }, sg.error ? `${sg.error}，系统将自动重试` : "系统将自动重试"),
        el("div", { class: "actions" }, r.hr || r.hrPeople ? el("a", { class: "btn", href: `/hr/#/people/${x.personId}` }, "打开人员档案") : null,
          el("a", { class: "btn primary", href: "#/onboard", onclick: () => setTimeout(() => route(), 0) }, "继续添加"))));
    }
    const preview = async () => {
      if (!posts.check(roleSel.value)) return m.say(FIELD.extra, true);
      m.say(""); next.disabled = true;
      try {
        const pv = await api("/v1/desk/onboard", { method: "POST", body: body({ preview: true, duplicateOk: dupOk }) });
        markForms(forms, []);
        const m2 = msgLine();
        const go = el("button", { class: "btn primary", type: "button", onclick: () => submit(go, m2) }, pv.approval ? "提交申请" : "确认并发送协议");
        show(back("通讯录", "#/people"), head("核对信息"), el("p", { class: "sub" }, pv.approval ? "提交后由人事或 IT 批准，批准后发送协议和成员信息表" : "确认后立即发送协议和成员信息表"), card(h2(pv.title),
          kv([["部门", pv.unit], ["岗位", ["负责人", "管理层"].includes(pv.roleKind) && !pv.role.includes(pv.roleKind) ? `${pv.role}（${pv.roleKind}）` : pv.role], ["副岗位", (pv.extra || []).map((x) => `${x.unit} · ${x.role}`).join("、")], ["签约机构", pv.entity], ["人员类型", pv.personType],
            ["账号", pv.account], ["协议", pv.agreements.map((k) => `《${k}》`).join("")],
            ["临时版本", pv.interim.length ? pv.interim.map((k) => `《${k}》`).join("") : ""],
            ["待定内容", pv.pending.join("、")]]),
          pv.textsOk ? null : el("p", { class: "note" }, `协议文本有误（${pv.textsError}），将先建档，协议稍后自动发送`),
          el("div", { class: "actions" }, go, el("button", { class: "btn", type: "button", onclick: again }, "上一步"), m2)));
      } catch (e) {
        next.disabled = false;
        if (e.code === "possible_duplicate") {
          const ppl = e.data?.people || [];
          const m3 = msgLine();
          const go = el("button", { class: "btn", type: "button", onclick: () => { dupOk = true; preview(); } }, "确认不是同一人");
          return show(back("通讯录", "#/people"), head("可能重复"), card("以下成员的姓名或邮箱相同",
            el("ul", null, ppl.map((x) => el("li", null, `${x.name}（${[x.unit, x.role].filter(Boolean).join(" ")}）`))),
            el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: again }, "上一步"), go, m3)));
        }
        markForms(forms, e.fields); m.say(obMessage(e), true);
      } finally { next.disabled = false; }
    };
    next = el("button", { class: "btn primary", type: "button", onclick: preview }, "下一步");
    again();
  }

  // ------------------------------------------------------------ 内推与添加 (12-29)
  // The link to the referral form, and what waits for somebody's word: people a head adds (HR or IT approves) and people who filled
  // in the form (the head of the department approves). Heads, 管理层, HR and IT see the page.
  const ADDS = "/v1/desk/adds"; const ownIf = (v) => (v ? own(v, "pre-line") : "");
  function copyBtn(label, text, m, cls = "btn") {
    return el("button", { class: cls, type: "button", onclick: async () => { try { await navigator.clipboard.writeText(text); m.say("链接已复制"); } catch { window.prompt("请复制链接", text); } } }, label);
  }
  const addRow = (x, extra) => ({ href: `#/adds/${x.id}`, cells: [el("a", { href: `#/adds/${x.id}` }, x.name), x.kind, dots(x.unit, x.role), x.kind === "内推" ? x.referrer : x.by, fmtDay(x.sentOn), extra] });
  const addCols = (last) => [["姓名", "id"], ["方式"], ["部门和岗位"], ["推荐人或提交人", null, true], ["提交日期", "date"], last];
  async function pageAdds(id) {
    if (id) return pageAdd(id);
    const r = await api(ADDS), m = msgLine();
    show(top(r.mayAdd ? el("a", { class: "btn primary", href: "#/onboard" }, "添加成员") : null),
      card("内推申请表", el("p", null, "把链接发给被推荐的人，由对方自己填写并写明推荐人。不需要笔试和面试；部门负责人批准后，系统发送协议，本人签署后自动开通账号。"),
        el("div", { class: "actions" }, copyBtn("复制中文链接", r.form.zh, m, "btn primary"), copyBtn("复制英文链接", r.form.en, m), el("a", { class: "btn", href: r.form.zh, target: "_blank", rel: "noopener" }, "打开"), m)),
      !r.decides ? null : card(h2("待批准", r.todo.length), r.todo.length ? tbl(addCols(["等谁批准", null, true]), r.todo.map((x) => addRow(x, x.mine ? el("span", { class: "tag t-warn" }, "待你批准") : x.waitsFor))) : empty("暂无待批准的新成员")),
      r.sent.length ? card(h2("我提交的", r.sent.length), tbl(addCols(["状态", "st"]), r.sent.map((x) => addRow(x, tag(x.state))))) : null,
      r.done.length ? card(h2("近 90 天已处理", r.done.length), tbl(addCols(["结果", "st"]), r.done.map((x) => addRow(x, tag(x.state))))) : null);
  }
  const ADD_FACTS = [["邮箱", (d) => d.person.email], ["电话", (d) => d.fields.Phone], ["微信", (d) => d.fields.WeChat], ["常驻地", (d) => d.fields.Location], ["性别", (d) => d.fields.Gender], ["出生日期", (d) => String(d.fields.BirthDate || "").slice(0, 10)], ["籍贯", (d) => d.fields.Hometown],
    ["最高学历", (d) => dots(d.fields.Degree, d.fields.School, d.fields.Major, d.fields.Grade ? `${d.fields.Grade} 年入学` : "")], ["职业", (d) => dots(d.fields.Occupation, d.fields.Employer)], ["工作年限", (d) => (d.fields.WorkYears && d.fields.WorkYears !== "0" ? `${d.fields.WorkYears} 年` : "")],
    ["每周可投入", (d) => (d.fields.WeeklyHours ? `${d.fields.WeeklyHours} 小时` : "")], ["计划服务", (d) => (d.fields.CommitMonths ? `${d.fields.CommitMonths} 个月` : "")], ["曾在 AWDPI 工作", (d) => (d.fields.FormerMember ? d.fields.PastRole || "是" : "")], ["当时的贡献", (d) => ownIf(d.fields.PastWork)],
    ["作品链接", (d) => (/^https?:\/\//.test(d.fields.Portfolio || "") ? el("a", { href: d.fields.Portfolio, target: "_blank", rel: "noopener noreferrer" }, d.fields.Portfolio) : "")], ["其他说明", (d) => ownIf(d.fields.Remarks)]];
  async function pageAdd(id) {
    const d = await api(`${ADDS}/${id}`), refer = d.kind === "内推", known = (d.known || []).map((x) => [x.name, x.unit].filter(Boolean).join("，")).join("；"), m = msgLine(), post = (body) => api(`${ADDS}/${id}`, { method: "POST", body });
    const names = d.person ? [d.person.zh, `${d.person.given} ${d.person.family}`.trim()].filter(Boolean).join("，") : d.name, a = d.add;
    const what = card("申请", kv([["姓名", own(names)], ["方式", refer ? "内推" : "部门负责人添加"], ["部门", d.unit], ["岗位", d.role],
      ...(a ? [["副岗位", a.extra.map((x) => `${x.unit} · ${x.role}`).join("、")], ["个人邮箱", d.person.email], ["签约机构", a.entity], ["人员类型", a.personType], ["账号", a.accountMode === "访客" ? "英国访客账号" : dots("正式账号", [a.alias, a.domain].filter(Boolean).join("@"))], ["开始日期", a.startDate], ["任期结束", a.termEnd || "默认一年"], ["适应期", a.probation],
        ["心理支持岗位", a.psych ? dots("是", a.qualification) : ""], ["备注", ownIf(a.basis)]] : []),
      [refer ? "推荐人" : "提交人", refer ? own(d.referrer) : d.by], ["提交时间", fmtTime(d.sentOn)], ["处理人", d.decidedBy], ["处理时间", d.decidedOn ? fmtTime(d.decidedOn) : ""], ["未批准原因", ownIf(d.reason)]]),
      refer && d.can.decide ? el("p", { class: "muted small" }, known ? `通讯录里有叫这个名字的人：${known}` : "通讯录里没有找到叫这个名字的人，批准前请先核实推荐人") : null);
    const about = refer && d.fields ? card("本人填写的信息", kv(ADD_FACTS.map(([k, f]) => [k, f(d)]).filter(([, v]) => !Array.isArray(v) || v.length)), el("h3", null, "申请理由"), own(d.motivation, "pre-line"), el("div", { class: "actions" }, fileBtn("查看简历", `${ADDS}/${id}/cv`))) : null;
    let decide = null;
    if (d.can.decide) {
      let dup = false; const psych = el("input", { type: "checkbox", name: "psych", value: "1" }), qual = wide("专业资质", el("input", { name: "qualification", maxlength: 250 }), "执照名称和编号，没有请填写「无」"); qual.hidden = true; psych.addEventListener("change", () => { qual.hidden = !psych.checked; });
      const f = refer ? el("form", { class: "form", onsubmit: (e) => e.preventDefault() }, field("签约机构", sel("entity", [["", "请选择"], ...d.choices.entity]), "按本人常驻地选择"), field("开始日期", el("input", { name: "startDate", type: "date", value: today(), min: addDays(today(), -30) })), field("适应期", sel("probation", d.choices.probation, "三个月")),
        el("div", { class: "wide" }, check(psych, "心理支持岗位（另签《心理支持志愿者服务协议》）")), qual) : null;
      const yes = el("button", { class: "btn primary", type: "button" }, "批准并发送协议"), box = el("div"), no = el("button", { class: "btn", type: "button" }, "不批准"), why = el("textarea", { name: "reason", rows: 2, maxlength: 500 }), nf = el("form", { class: "form", hidden: true, onsubmit: (e) => e.preventDefault() });
      yes.onclick = async () => {
        yes.disabled = no.disabled = true; m.say("处理中…"); const fd = f ? formData(f) : {};
        try {
          const x = await post({ action: "approve", ...fd, psych: psych.checked, qualification: psych.checked ? fd.qualification : "", duplicateOk: dup });
          forget(ADDS); refreshHome?.(); show(back("内推与添加", "#/adds"), head(x.title), card(x.signing.state === "已发" ? "已批准，协议已发送" : "已批准，协议待发送", el("p", null, x.signing.state === "已发" ? "协议已发到本人邮箱，14 天内有效。签署后系统自动开通账号，并邮件通知。" : "系统将自动重试发送。"), el("div", { class: "actions" }, el("a", { class: "btn primary", href: "#/adds" }, "返回列表"))));
        } catch (e) {
          if (e === STALE) return; yes.disabled = no.disabled = false; if (f) markForms([f], e.fields);
          if (e.code === "possible_duplicate") { dup = true; m.say(""); box.replaceChildren(el("div", { class: "note" }, "以下成员的姓名或邮箱相同，请核对。确认不是同一人后，再点一次「批准并发送协议」", el("ul", null, (e.data?.people || []).map((x) => el("li", null, `${x.name}（${[x.unit, x.role].filter(Boolean).join(" ")}）`))))); return; }
          m.say(obMessage(e), true);
        }
      };
      const send = el("button", { class: "btn danger", type: "button", onclick: () => act(send, m, () => post({ action: "reject", reason: why.value }).then((x) => { forget(ADDS); return x; }), { ok: (x) => (refer && !x.mailed ? "已处理，但通知邮件没有发出，请自行告知本人" : "已处理") }) }, "确认不批准");
      nf.append(wide("原因", why, refer ? "仅内部可见。本人会收到未通过的邮件，不含原因" : "会发给提交人"), el("div", { class: "actions" }, send)); no.onclick = () => { nf.hidden = !nf.hidden; if (!nf.hidden) why.focus(); };
      decide = card("审批", f, box, el("div", { class: "actions" }, yes, no, m), nf);
    } else if (d.can.withdraw) { const b = el("button", { class: "btn", type: "button", onclick: () => confirm("撤回这项申请？") && act(b, m, () => post({ action: "withdraw" }).then((x) => { forget(ADDS); return x; }), { ok: "已撤回" }) }, "撤回申请"); decide = card("等待批准", el("p", null, "由人事或 IT 批准，结果会邮件通知你。"), el("div", { class: "actions" }, b, m)); }
    else if (d.state === "待批准") decide = card("等待批准", el("p", null, `由${d.waitsFor}批准。`));
    show(back("内推与添加", "#/adds"), head(d.name, tag(d.state)), el("div", { class: "grid" }, stack("s8", what, about), stack("s4", decide, d.personId ? card(null, el("a", { class: "btn", href: `/hr/#/people/${d.personId}` }, "打开人员档案")) : null)));
  }

  // ------------------------------------------------------------ 问卷和报名 (12-24)
  // The list and the editor are in forms.js, the drawing of a form in /js/form.js. Both are read only when somebody opens them.
  const own = (v, cls) => el("span", { translate: "no", class: cls || null }, v); // people's words, never translated
  let FORMS = null;
  const asset = (n) => new Promise((ok, no) => { n.addEventListener("load", ok); n.addEventListener("error", () => { n.remove(); no(new Error("页面文件没有加载成功，请检查网络后重试。")); }); document.head.append(n); });
  const forms = () => (FORMS ??= Promise.all([asset(el("link", { rel: "stylesheet", href: "/css/form.css?v=1" })), asset(el("link", { rel: "stylesheet", href: "/desk/forms.css?v=2" })), asset(el("script", { src: "/js/form.js?v=1" }))]).then(() => asset(el("script", { src: "/desk/forms.js?v=2" }))).then(() => window.AWDPIForms({
    el, api, call, forget, refreshHome, show, act, msgLine, fileBtn, own, tag, dots, shown, fmtTime, addDays, top, EN: I18N_EN, route: () => route(), seq: () => SEQ, STALE, narrow: () => { WIDE = false; },
  })).catch((e) => { FORMS = null; throw e; }));
  async function pageSurveys(id, a, b) { const seq = SEQ; const f = await forms(); if (seq !== SEQ) throw STALE; return f.page(id, a, b); }
  async function pageFill(code, mode) { const seq = SEQ; const f = await forms(); if (seq !== SEQ) throw STALE; return f.fill(code || "", mode); }

  // ------------------------------------------------------------ 培训材料 (12-26)
  // Of the whole organisation (HR puts them up) and of a unit (its head does). What somebody sees comes from the server.
  const TM = "/v1/desk/training", TM_CHUNK = 16 * 320 * 1024; // what SharePoint takes: whole multiples of 320 KB
  const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(n >= 10485760 ? 0 : 1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  let TM_URL = ""; const tmFree = () => { if (TM_URL) URL.revokeObjectURL(TM_URL); TM_URL = ""; };
  // The file goes from the browser to SharePoint in pieces; the backend looks at it before it is shown to anybody.
  async function tmUpload(file, body, say) {
    const s = await call(TM, { method: "POST", body: { action: "开始上传", ...body, name: file.name, size: file.size } });
    try {
      for (let at = 0; at < file.size; at += TM_CHUNK) {
        say(`上传中 ${Math.round((at / file.size) * 100)}%`); const end = Math.min(file.size, at + TM_CHUNK);
        for (let i = 0; ; i++) {
          const r = await fetch(s.url, { method: "PUT", headers: { "Content-Range": `bytes ${at}-${end - 1}/${file.size}` }, body: file.slice(at, end) }).catch(() => null); if (r?.ok) break;
          if (i >= 3) throw new Error("上传中断，请检查网络后重试。"); await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
        }
      }
      say("检查文件…"); return await api(`${TM}/${s.id}`, { method: "POST", body: { action: "传完" } });
    } catch (e) { call(`${TM}/${s.id}`, { method: "POST", body: { action: "取消" } }).catch(() => {}); throw e; }
  }
  const tmFileInput = (r) => el("input", { type: "file", name: "file", accept: r.types.map((t) => `.${t}`).join(",") });
  const tmCheck = (f, r) => (!f ? "请选择文件" : f.size > r.max ? "文件超过 100 MB，请压缩，或上传到网盘后添加链接" : !r.types.includes((/\.([a-z0-9]+)$/i.exec(f.name)?.[1] || "").toLowerCase()) ? "只能上传 PDF、Word、PPT、Excel 和图片" : "");
  const TM_WARN = "不要上传求助者个案和个人资料";
  function tmAdd(unit, r) {
    const m = msgLine(), title = el("input", { name: "title", maxlength: 120 }), note = el("textarea", { name: "note", rows: 2, maxlength: 1000 }), file = tmFileInput(r), url = el("input", { name: "url", maxlength: 500, placeholder: "https://" });
    const kind = sel("kind", [["文件", "文件"], ["链接", "链接"]]), fFile = wide("文件", file, "PDF、Word、PPT、Excel 或图片，最大 100 MB"), fUrl = wide("链接", url, "适合视频等大文件。谁能打开由对方网站决定，请先确认成员能打开");
    const sync = () => { fFile.hidden = kind.value !== "文件"; fUrl.hidden = !fFile.hidden; }; kind.addEventListener("change", sync); sync();
    file.addEventListener("change", () => { if (file.files[0] && !title.value.trim()) title.value = file.files[0].name.replace(/\.[^.]+$/, "").slice(0, 120); });
    const form = el("form", { class: "form", onsubmit: (e) => e.preventDefault() }, field("类型", kind), fFile, fUrl, wide("标题", title), wide("简介（选填）", note));
    const go = el("button", { class: "btn primary", type: "button", onclick: () => {
      const f = file.files[0], bad = kind.value === "文件" ? tmCheck(f, r) : !/^https?:\/\/\S{3,}$/i.test(url.value.trim()) ? "请填写完整的链接，以 https:// 开头" : ""; if (bad) return m.say(bad, true); if (!title.value.trim()) return m.say("请填写标题", true);
      const body = { unit, title: title.value, note: note.value };
      return act(go, m, () => (kind.value === "文件" ? tmUpload(f, body, (t) => m.say(t)) : api(TM, { method: "POST", body: { action: "加链接", ...body, url: url.value } })), { ok: "已上传" });
    } }, "上传");
    return el("details", { class: "tm-add" }, el("summary", null, "上传材料"), form, el("p", { class: "note tm-warn" }, TM_WARN), el("div", { class: "actions" }, go, m));
  }
  // What the reminders say about this unit, for whoever looks after it.
  function tmState(b) {
    const m = msgLine(), post = (body, ok) => (e) => act(e.currentTarget, m, () => api(TM, { method: "POST", body: { unit: b.id, ...body } }), { ok });
    if (b.state === "待复核") return el("div", { class: "tm-state" }, el("p", { class: "note" }, "超过 6 个月没有更新，请看一遍。需要改的，替换文件；不用改的，点「仍适用」"), el("div", { class: "actions" }, el("button", { class: "btn small", type: "button", onclick: post({ action: "仍适用" }, "已确认") }, "仍适用"), m));
    if (b.state === "暂不需要") return el("div", { class: "tm-state" }, el("p", { class: "muted small" }, `已标记暂不需要，${b.until} 后再提醒`), el("div", { class: "actions" }, el("button", { class: "btn small", type: "button", onclick: post({ action: "恢复提醒" }, "已恢复") }, "恢复提醒"), m));
    if (b.state !== "待上传") return b.state === "用上级部门的" ? el("p", { class: "muted small" }, "上级部门已有材料，本部门可以不上传") : null;
    const why = el("textarea", { rows: 2, maxlength: 500, name: "why" });
    return el("details", null, el("summary", null, "暂不需要培训材料"), el("div", { class: "form" }, wide("原因", why, "6 个月内不再提醒，之后会再问一次")), el("div", { class: "actions" }, el("button", { class: "btn small", type: "button", onclick: (e) => (why.value.trim() ? post({ action: "暂不需要", note: why.value }, "已保存")(e) : m.say("请填写原因", true)) }, "提交"), m));
  }
  const TM_ORDER = new Set(); // units whose order is being changed
  function tmList(b, find) {
    const rows = b.rows.filter((x) => !find || `${x.title} ${x.note} ${x.file || ""}`.toLowerCase().includes(find)), moving = b.may && TM_ORDER.has(b.id) && !find, m = msgLine();
    if (!rows.length) return empty(find ? "没有找到" : b.may ? "还没有材料" : "暂无材料");
    const move = (i, by) => (e) => { const ids = b.rows.map((x) => x.id); [ids[i], ids[i + by]] = [ids[i + by], ids[i]]; return act(e.currentTarget, m, () => api(TM, { method: "POST", body: { action: "排序", unit: b.id, ids } }), {}); };
    return [el("ul", { class: "rows" }, rows.map((x, i) => el("li", null, el("div", { class: "l1" }, x.kind === "链接" ? el("a", { href: x.url, target: "_blank", rel: "noopener noreferrer" }, own(x.title), icon("out")) : el("a", { href: `#/training/${x.id}` }, own(x.title)),
      moving ? [el("button", { class: "btn small", type: "button", disabled: i === 0, onclick: move(i, -1) }, "上移"), el("button", { class: "btn small", type: "button", disabled: i === rows.length - 1, onclick: move(i, 1) }, "下移")] : x.kind === "链接" && b.may ? el("a", { class: "btn small text", href: `#/training/${x.id}` }, "编辑") : null),
    x.note ? el("p", { class: "pre-line tm-note", translate: "no" }, x.note) : null, el("div", { class: "l2" }, dots(x.kind === "链接" ? "链接" : `${x.ext.toUpperCase()} ${fmtSize(x.size)}`, own(x.by), `${x.changed} 更新`))))), m];
  }
  function tmBlock(b, r, find) {
    const order = b.may && b.rows.length > 1 && !find ? el("button", { class: "btn small text", type: "button", onclick: () => { TM_ORDER.has(b.id) ? TM_ORDER.delete(b.id) : TM_ORDER.add(b.id); route({ quiet: true }); } }, TM_ORDER.has(b.id) ? "完成" : "调整顺序") : null;
    return card(h2(b.id === "org" ? "组织培训材料" : own(b.name), b.rows.length || null, order), tmList(b, find), b.may && !find ? (b.state === "待上传" ? [tmAdd(b.id, r), tmState(b)] : [tmState(b), tmAdd(b.id, r)]) : null);
  }
  let TM_FIND = "";
  async function pageTraining(a) {
    tmFree(); if (/^\d+$/.test(a || "")) return trainingOne(a);
    const r = await api(TM); if (!r.ready) return show(top(), card(null, empty("培训材料尚未启用")));
    if (a === "progress") {
      if (!r.progress) return show(top(), card(null, empty("没有权限")));
      const wait = r.progress.units.filter((u) => u.state === "待上传").length;
      return show(top(), card(h2("部门进度", r.progress.units.length || null), el("p", { class: "muted small" }, `${wait} 个部门待上传。这里只显示进度，材料内容只有本部门能看`),
        r.progress.units.length ? tbl([["部门", "id"], ["负责人", null, true], ["材料", "num", true], ["最近更新", "date", true], ["状态", "st"]], r.progress.units.map((u) => ({ cells: [u.name, u.head, u.n, u.last || "—", [tag(u.state), u.why ? el("span", { class: "sub2" }, own(u.why)) : null]] }))) : empty("还没有部门登记负责人"),
        r.progress.headless ? el("p", { class: "muted small" }, `另有 ${r.progress.headless} 个部门没有登记负责人，登记后开始提醒`) : null));
    }
    const blocks = a === "dept" ? r.units : [r.org], total = blocks.reduce((n, b) => n + b.rows.length, 0), box = el("div", { class: "stack" });
    const draw = () => { const f = total > 5 ? TM_FIND.trim().toLowerCase() : "", l = blocks.map((b) => (f && !b.rows.some((x) => `${x.title} ${x.note} ${x.file || ""}`.toLowerCase().includes(f)) ? null : tmBlock(b, r, f))).filter(Boolean); box.replaceChildren(...(l.length ? l : [card(null, empty("没有找到"))])); };
    if (!blocks.length) return show(top(), card(null, empty("你的部门还没有培训材料")));
    draw(); show(top(), total > 5 ? el("div", { class: "tm-find" }, field("搜索", el("input", { type: "search", value: TM_FIND, placeholder: "标题或简介", oninput: (e) => { TM_FIND = e.target.value; draw(); } }))) : null, box);
  }
  async function trainingOne(id) {
    const seq = SEQ, d = await api(`${TM}/${id}`, { nocache: true }), m = msgLine(), home = d.org ? "#/training" : "#/training/dept"; if (seq !== SEQ) throw STALE;
    const post = (body) => api(`${TM}/${id}`, { method: "POST", body });
    const down = el("button", { class: "btn", type: "button", onclick: () => act(down, m, async () => { const f = await api(`${TM}/${id}/file`, { nocache: true }); const l = el("a", { href: f.url, download: f.name, rel: "noopener" }); document.body.append(l); l.click(); l.remove(); }, { reload: false }) }, "下载");
    const box = d.view ? el("div", { class: "tm-view" }, el("p", { class: "muted" }, "加载中…")) : null;
    let edit = null;
    if (d.may) {
      const em = msgLine(), title = el("input", { name: "title", maxlength: 120, value: d.title }), note = el("textarea", { name: "note", rows: 2, maxlength: 1000 }, d.note), url = d.kind === "链接" ? el("input", { name: "url", maxlength: 500, value: d.url }) : null;
      const save = el("button", { class: "btn primary", type: "button", onclick: () => (title.value.trim() ? act(save, em, () => post({ action: "修改", title: title.value, note: note.value, url: url?.value, ver: d.ver }), { ok: "已保存" }) : em.say("请填写标题", true)) }, "保存");
      const del = el("button", { class: "btn danger", type: "button", onclick: () => (confirm("删除这份材料？成员将无法再查看") ? act(del, em, () => post({ action: "删除" }).then((x) => { location.hash = home; return x; }), { reload: false }) : null) }, "删除");
      let swap = null;
      if (d.kind === "文件") {
        const r = await api(TM), file = tmFileInput(r), sm = msgLine(); if (seq !== SEQ) throw STALE;
        const go = el("button", { class: "btn", type: "button", onclick: () => { const bad = tmCheck(file.files[0], r); return bad ? sm.say(bad, true) : act(go, sm, () => tmUpload(file.files[0], { unit: r.units.concat(r.org).find((b) => b.rows.some((x) => x.id === id))?.id, replace: id }, (t) => sm.say(t)), { ok: "已替换" }); } }, "替换");
        swap = card(null, el("details", null, el("summary", null, "替换文件"), el("div", { class: "form" }, wide("新文件", file, "原文件会删除，标题和链接不变")), el("p", { class: "note tm-warn" }, TM_WARN), el("div", { class: "actions" }, go, sm)));
      }
      edit = [card(null, el("details", { open: d.kind === "链接" }, el("summary", null, "编辑"), el("div", { class: "form" }, wide("标题", title), wide("简介（选填）", note), url ? wide("链接", url) : null), el("div", { class: "actions" }, save, del, em))), swap];
    }
    show(back(d.org ? "组织培训" : "部门培训", home), head(own(d.title)), el("p", { class: "sub" }, dots(d.org ? "全体成员可看" : own(d.unit), d.kind === "链接" ? "链接" : `${d.ext.toUpperCase()} ${fmtSize(d.size)}`, own(d.by), `${d.changed} 更新`)), d.note ? el("p", { class: "pre-line", translate: "no" }, d.note) : null,
      el("div", { class: "actions tm-top" }, d.kind === "链接" ? el("a", { class: "btn primary", href: d.url, target: "_blank", rel: "noopener noreferrer" }, "打开链接", icon("out")) : down, m), box, edit);
    if (!box) return;
    try {
      const n = Math.ceil(d.size / d.part), got = new Array(n); let next = 0, done = 0;
      const one = async () => { while (next < n) { const i = next++, x = await api(`${TM}/${id}/file?part=${i}`, { nocache: true }); if (seq !== SEQ) throw STALE; got[i] = Uint8Array.from(atob(x.data), (c) => c.charCodeAt(0)); got.type = x.contentType; done++; if (n > 1) box.replaceChildren(el("p", { class: "muted" }, `加载中 ${Math.round((done / n) * 100)}%`)); } };
      await Promise.all([one(), one(), one()]); if (seq !== SEQ) return; tmFree(); TM_URL = URL.createObjectURL(new Blob(got, { type: got.type }));
      const open = el("a", { class: "btn", href: TM_URL, target: "_blank" }, "全屏打开"); down.before(open);
      // A phone does not show a PDF inside a page.
      if (d.ext !== "pdf") box.replaceChildren(el("img", { src: TM_URL, alt: d.title })); else if (matchMedia("(max-width: 760px)").matches || navigator.pdfViewerEnabled === false) box.replaceChildren(el("p", { class: "muted" }, "点「全屏打开」查看")); else box.replaceChildren(el("iframe", { src: `${TM_URL}#view=FitH`, title: d.title }));
    } catch (e) { if (e !== STALE) box.replaceChildren(el("p", { class: "note bad" }, `没有加载成功，请重试或下载。${e.message}`)); }
  }

  // ------------------------------------------------------------ 月报与 OKR, 监测评估 (12-27): reports.js, read when one of its pages opens
  let REPORTS = null;
  const reportsApp = () => (REPORTS ??= Promise.all([asset(el("link", { rel: "stylesheet", href: "/desk/reports.css?v=2" })), asset(el("script", { src: "/desk/reports.js?v=7" }))]).then(() => window.AWDPIReports({
    el, api, call, forget, show, act, msgLine, own, tag, dots, top, card, h2, field, wide, sel, tbl, empty, check, back, head, icon, helpLink, kv, fmtTime, t: (x) => window.AWDPI_I18N?.t(x) ?? x, known: (v) => v, route: (o) => route(o), seq: () => SEQ, STALE, from: () => new URLSearchParams(location.hash.split("?")[1] || "").get("from") || "",
  })).catch((e) => { REPORTS = null; throw e; }));
  async function pageReports(id) { const seq = SEQ, r = await reportsApp(); if (seq !== SEQ) throw STALE; return r.page(id); }
  async function pageReview(a, b) { const seq = SEQ, r = await reportsApp(); if (seq !== SEQ) throw STALE; return r.review(a, b); }

  // ------------------------------------------------------------ router
  const PAGES = { "": pageHome, wish: pageWish, me: pageMe, people: pagePeople, org: pageOrg, it: pageIT, requests: pageRequests, approvals: pageApprovals, letters: pageLetters, voice: pageVoice, handover: pageHandover, reviews: pageReviews, tenants: pageTenants, news: pageNews,
    links: () => { location.replace("#/"); }, calendar: pageCalendar, assets: pageAssets, groups: pageGroups, board: pageBoard, hours: pageHours, publish: pagePublish, surveys: pageSurveys, training: pageTraining, reports: pageReports, review: pageReview, fill: pageFill, files: pageFiles, access: pageAccess, audit: pageAudit, onboard: pageOnboard, adds: pageAdds };
  // The tab an address belongs to, and whether it is a page under a tab (a form, one record) rather than the tab itself.
  function whereIs([a = "", b = "", c = ""]) {
    const tab = `${a}-${b}`; const isTab = MENU.some((m) => m.tabs?.some((t) => t[0] === tab));
    if (a === "publish") return ["board", "social"].includes(b) ? [tab, false] : ["requests", true];
    if (a === "approvals") return b === "forms" && HOME?.roles.orgAdmin ? ["forms", !!c] : ["requests", true];
    if (a === "it" || a === "letters") return ["requests", true];
    if (a === "surveys") return ["surveys", !!b];
    if (a === "voice" && b && b !== "cases") return [HOME?.roles.voiceReader ? "voice-cases" : "voice", true];
    if (a === "onboard") return ["people", true];
    if (a === "adds") return ["adds", !!b];
    if (a === "wish") return ["home", true];
    if (a === "handover") return ["handover", !!b];
    if (a === "training" && b && !isTab) return ["training", true];
    if (a === "reports") return [b && /from=review/.test(location.hash) ? "review" : "reports", !!b];
    if (isTab) return [tab, false];
    return [a || "home", a === "requests" && b === "new"];
  }
  let WARMED = false;
  async function route(opt = {}) {
    PLAYER?.close(); PLAYER = null; const seq = ++SEQ; USED = new Set(); QUIET = !!opt.quiet;
    closeMenu(); if (FORMS) FORMS.then((f) => f.leave()).catch(() => {}); if (REPORTS) REPORTS.then((r) => r.leave()).catch(() => {});
    const [path] = (location.hash.replace(/^#/, "") || "/").split("?");
    const parts = path.split("/").filter(Boolean);
    WIDE = parts[0] === "fill" || (parts[0] === "surveys" && !!parts[1]); document.body.classList.remove("opening");
    if (WIDE && !HOME) { frame(); view.replaceChildren(); } // opened by its address: there is no page before it
    let [key, detail] = whereIs(parts); DETAIL = detail;
    if (key.startsWith("requests") && !detail) REQ_TAB = `#${path}`;
    setNav(key);
    const page = PAGES[parts[0] || ""];
    const timer = SKEL = QUIET ? null : setTimeout(() => { if (seq !== SEQ) return; if (WIDE) document.body.classList.add("opening"); else skeleton(); }, 150);
    try {
      if (!page) { DETAIL = true; return show(head("页面不存在"), card(null, el("a", { class: "btn", href: "#/" }, "返回首页"))); }
      if (!HOME && parts[0] && parts[0] !== "fill") {
        prefetch(PAGE_DATA[itemOf(key).tabs[0][0]] || []); HOME = await api("/v1/desk/home"); drawShell();
        [key, DETAIL] = whereIs(parts); if (key !== CUR) setNav(key); // some places depend on what the person may see
      }
      await page(parts[1], parts[2], parts[3]);
      // After the first page, the pages most people open next are read one at a time in the background.
      if (!WARMED && HOME?.roles.open) { WARMED = true; setTimeout(() => warm(["/v1/desk/me", "/v1/org", "/v1/desk/tickets", "/v1/desk/requests", "/v1/desk/requests/options", "/v1/desk/approvals", "/v1/desk/directory"]), 800); }
    } catch (e) {
      if (e !== STALE) { if (parts[0] !== "fill") WIDE = false; fail(e); }
    } finally { clearTimeout(timer); QUIET = false; }
  }

  (async () => {
    try { await handleRedirect(); } catch (e) {
      show(head("登录失败"), card(null, el("p", null, e.message), el("button", { class: "btn primary", type: "button", onclick: switchAccount }, "重新登录")));
      return;
    }
    await accessToken();
    window.addEventListener("hashchange", () => route());
    // Back after 退出 or 切换账号 may bring this page out of the browser's memory, with the last person's data: read anew.
    window.addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });
    route();
  })();
})();
