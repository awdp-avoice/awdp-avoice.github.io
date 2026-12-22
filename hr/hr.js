// AWDPI 人事工作台 (awdpi.org/hr/). Microsoft sign-in (UK tenant, authorization code + PKCE, no library), then the
// backend tools/hr-desk does everything. Tokens live in sessionStorage only and go away when the tab closes.
// All page text is built with DOM nodes, never innerHTML, because it shows applicants' own words.
"use strict";

(() => {
  const root = document.getElementById("app");
  const CFG = {
    tenant: root.dataset.tenant,
    client: root.dataset.client,
    scope: `api://${root.dataset.apiClient}/access_as_user`,
    api: root.dataset.api.replace(/\/$/, ""),
    redirect: location.origin + "/hr/",
  };
  const AUTH = `https://login.microsoftonline.com/${CFG.tenant}/oauth2/v2.0`;
  const view = document.getElementById("view");

  // ------------------------------------------------------------ DOM helper
  // replaceChildren() does not flatten arrays or skip null, so lists and results are filled through this.
  const fill = (node, ...kids) => node.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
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
  // 16px outline icons for the sidebar.
  const ICONS = {
    home: ["M3 10.5 12 3l9 7.5", "M5.5 9v11.5h13V9", "M10 20.5v-6h4v6"],
    jobs: ["M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z", "M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7", "M3 12.5h18"],
    apps: ["M6.5 3h7.5l4.5 4.5V20a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z", "M14 3v4.5h4.5", "M9 12.5h6M9 16.5h6"],
    people: ["M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z", "M2.5 20c.9-3.3 3.3-5 6.5-5s5.6 1.7 6.5 5", "M15.5 4.3a3.5 3.5 0 0 1 0 6.4", "M18 14.6c1.7.8 2.8 2.6 3.3 5.4"],
    roles: ["M9 6h11", "M9 12h11", "M9 18h11", "M4.5 6h.01", "M4.5 12h.01", "M4.5 18h.01"],
    desk: ["M4 4h7v7H4z", "M13 4h7v7h-7z", "M4 13h7v7H4z", "M13 13h7v7h-7z"],
    out: ["M7 17 17 7", "M8.5 7H17v8.5"],
  };
  function icon(name) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("class", "i"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
    for (const d of ICONS[name] || []) { const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d); s.append(p); }
    return s;
  }
  // A redraw that only refreshes data already on screen (after saving, or new data behind a cached page) keeps the
  // scroll position (QUIET). Once someone has typed or clicked on a page, a background refresh no longer redraws it.
  let QUIET = false; let DIRTY = false;
  const show = (...nodes) => {
    view.replaceChildren(...nodes.flat(Infinity).filter((n) => n != null && n !== false));
    view.removeAttribute("aria-busy");
    DIRTY = false;
    if (!QUIET) window.scrollTo(0, 0);
  };
  for (const t of ["input", "pointerdown", "keydown"]) view.addEventListener(t, () => { DIRTY = true; }, true);
  const head = (title, ...right) => el("div", { class: "head" }, el("h1", {}, title), ...right);
  const h2c = (text, n, tools) => el("h2", {}, text, n != null ? el("span", { class: "count" }, String(n)) : null, tools ? el("span", { class: "tools" }, tools) : null);
  const card = (title, ...kids) => el("section", { class: "card" }, typeof title === "string" ? el("h2", {}, title) : title, ...kids);
  const stack = (...kids) => el("div", { class: "stack" }, ...kids);
  const empty = (...t) => el("p", { class: "empty" }, ...t);
  // A table that becomes a list of two-line rows on a phone. cols: [header, kind ("id", "st", "date", "act"), label it on a phone]
  function tbl(cols, rows, cls) {
    return el("div", { class: "tbl-wrap" }, el("table", { class: cls ? `tbl ${cls}` : "tbl" },
      el("thead", {}, el("tr", {}, cols.map(([h, k]) => el("th", { class: k || null }, h)))),
      el("tbody", {}, rows.map((r) => el("tr", {
        class: r.href ? "link" : null,
        onclick: r.href ? (e) => { if (!e.target.closest("a,button,input,select,textarea,label")) location.hash = r.href; } : null,
      }, r.cells.map((v, i) => el("td", { class: cols[i][1] || null, "data-label": cols[i][2] ? cols[i][0] : null }, v)))))));
  }
  const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/London" });
  const day = (v) => (v ? String(v).slice(0, 10) : "");
  const fmtTime = (v) => (v ? new Date(v).toLocaleString("zh-CN", { timeZone: "Europe/London", dateStyle: "short", timeStyle: "short" }) : "");
  const who = (p) => (p ? p.name || p.email : "—");
  // Interview times in the reader's own time zone, with the zone shown.
  const offset = (d) => { const m = -d.getTimezoneOffset(); const a = Math.abs(m); return `GMT${m >= 0 ? "+" : "−"}${Math.floor(a / 60)}${a % 60 ? ":" + String(a % 60).padStart(2, "0") : ""}`; };
  const fmtLocal = (v) => {
    if (!v) return "";
    const d = new Date(v);
    return `${d.toLocaleDateString("zh-CN")} ${d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })}（${offset(d)}）`;
  };
  const toLocalInput = (v) => { if (!v) return ""; const d = new Date(v); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const fileToB64 = (file) => new Promise((ok, no) => {
    const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, "")); r.onerror = () => no(new Error("读不了这个文件。")); r.readAsDataURL(file);
  });
  // Opens a file the API returned as base64: PDFs in a new tab, anything else as a download.
  function openFile(r) {
    const bytes = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: r.contentType }));
    if (/pdf/i.test(r.contentType)) window.open(url, "_blank", "noopener");
    else { const l = el("a", { href: url, download: r.name }); document.body.append(l); l.click(); l.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function fileButton(label, path, cls) {
    const b = el("button", { class: `btn${cls ? " " + cls : ""}`, type: "button", onclick: async () => {
      b.disabled = true; const old = b.textContent; b.textContent = "正在打开……";
      try { openFile(await api(path, { nocache: true })); } catch (e) { alert(e.message); } finally { b.disabled = false; b.textContent = old; }
    } }, label);
    return b;
  }
  const msgLine = () => {
    const m = el("p", { class: "msg", role: "status" });
    m.say = (t, bad) => { m.textContent = t; m.className = `msg ${bad ? "bad" : "ok"}`; };
    return m;
  };

  // ------------------------------------------------------------ sign-in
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
    sessionStorage.setItem("hr.pkce", JSON.stringify({ verifier, state, back: location.hash || "#/" }));
    const q = new URLSearchParams({
      client_id: CFG.client, response_type: "code", redirect_uri: CFG.redirect, response_mode: "query",
      scope: `${CFG.scope} openid profile offline_access`, code_challenge: challenge, code_challenge_method: "S256", state,
      ...(hint ? { login_hint: hint } : { prompt: "select_account" }),
    });
    location.assign(`${AUTH}/authorize?${q}`);
  }

  async function tokenCall(params) {
    const r = await fetch(`${AUTH}/token`, { method: "POST", body: new URLSearchParams({ client_id: CFG.client, scope: `${CFG.scope} openid profile offline_access`, ...params }) });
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
    const saved = JSON.parse(sessionStorage.getItem("hr.pkce") || "null");
    sessionStorage.removeItem("hr.pkce");
    history.replaceState(null, "", "/hr/" + (saved?.back || "#/"));
    if (q.has("error")) throw new Error(q.get("error_description") || q.get("error"));
    if (!saved || saved.state !== q.get("state")) throw new Error("登录状态不一致，请重新登录。");
    return tokenCall({ grant_type: "authorization_code", code: q.get("code"), redirect_uri: CFG.redirect, code_verifier: saved.verifier });
  }

  async function accessToken() {
    let t = store.get();
    if (t && t.exp > Date.now()) return t.access;
    if (t && t.refresh) { try { t = await tokenCall({ grant_type: "refresh_token", refresh_token: t.refresh }); return t.access; } catch { store.clear(); } }
    await login();
    return new Promise(() => {});
  }

  const switchAccount = () => { store.clear(); login(true); };
  function logout() {
    store.clear(); LAST.clear();
    location.assign(`${AUTH}/logout?post_logout_redirect_uri=${encodeURIComponent(CFG.redirect)}`);
  }

  // ------------------------------------------------------------ API
  const ERR = {
    left: "你已离任，工作台不再开放。需要证明或资料，请联系人力资源部。",
    forbidden: "你没有权限做这件事。", not_found: "找不到这条记录，或者你没有权限看。", invalid: "有内容没填或填得不对，请看标红的地方。",
    person_not_found: "找不到这个账号。请填英国租户里的工作邮箱；其他租户的同事要先被邀请为访客。", sharepoint_unavailable: "SharePoint 暂时连不上，请稍后再试。",
    not_confirmable: "现在这个阶段还不能确认录用。", contract_sent: "合同已经发出，不能再改确认。", code_taken: "岗位编号冲突，请再保存一次。",
    file_too_large: "文件太大（笔试题目和参考答案最多 2.5 MB，答卷最多 4 MB）。", file_type: "只能传 PDF 或 Word（.docx）文件。", internal: "出错了，请稍后再试。",
    not_markable: "现在这个阶段不能阅卷。", no_test: "还没有笔试记录。笔试记录在申请进入「安排笔试中」后由系统自动建立。",
    not_extendable: "现在这个阶段不能延期。", not_open: "现在这个阶段不能交卷。", not_interviewing: "现在这个阶段不能改面试。",
    formal_not_allowed: "只有带薪人员和不领薪高层可以开正式账号（微软公益许可只给这两类人），其他人请选访客。",
    no_tenant: "这个实体还没有自己的微软租户，请选访客。", tenant_not_ready: "这个实体的租户还没同意「AWDPI 人事开号」应用，暂时不能开正式账号。",
    account_check_failed: "暂时查不了用户名，请稍后再试。", alias_taken: "这个用户名已经有人用了，请换一个。",
    no_free_license: "这个实体没有空余的许可了，请联系 IT 或选访客。", accounts_unavailable: "开号服务暂时连不上，请稍后再试。",
    already_done: "账号已经开通。", not_confirmed: "要先完成人力确认录用（实体、账号方式等）。", not_ready: "现在这个阶段还不能开号。",
    already_left: "这个人已经离任。", change_open: "这个人还有一条没办完的人员变动，办完再发起新的。",
    dept_not_confirmed: "部门还没确认录用。", not_click_sign: "带薪和实习人员不走官网签署：请把签好的合同传到协议库，再标记已签署协议。",
    start_missing: "要先在「确认录用」里填开始日期（点「更新人力确认」）。", no_email: "申请里没有有效的邮箱。", already_signed: "协议已经签好了。",
    agreements_unavailable: "协议服务暂时连不上，请稍后再试。", mail_failed: "邮件没发出去，请稍后再试。", sign_pending: "已发出官网签署链接，等申请人签署后系统会自动开号。", not_next_choice: "当前志愿不是第二或第三志愿。",
    not_adjusted: "当前志愿不是调剂。", not_rejectable: "现在这个阶段不能发未获录用邮件。",
    calendar_no_tenant: "约面试的人的邮箱不属于组织的租户，要用 uk.、hr.、us.、hq. 等工作邮箱。", calendar_not_set_up: "约面试的人所在的租户还没开通面试日历（美国、比利时待设置），请先由英国租户的同事约。",
    calendar_not_in_group: "约面试的人不在本租户的「面试官」组里，请联系 IT 加进去。", calendar_no_mailbox: "约面试的人的账号没有邮箱，不能建会议。",
    calendar_unavailable: "日历暂时连不上，请稍后再试。", booking_off: "这个岗位还没开放勾时间。", too_few: "勾的时间不够：至少 3 个（群面第二位至少 1 个）。",
    slot_range: "只能勾 24 小时以后、4 周以内的时间。", slot_overlap: "勾的时间有重叠。", already_booked: "申请人已经选好时间了，要改请先点「取消会议并重新勾时间」。",
    round_done: "这一轮已经有结果了。", no_scheduler: "这一轮还没有约面试的人。",
    certificate_unavailable: "证明服务暂时连不上，请稍后再试。", certificate_void: "这份证明已作废。",
    mgmt_admin_only: "「管理层」岗位会自动得到管理层权限，只有超级管理员能新增、改类型和确认任职。", mgmt_self: "不能确认自己的「管理层」岗位，请另一位超级管理员确认。",
    not_pending: "这份档案已经确认或处理过了。", nothing_to_cancel: "现在没有可以取消的补签。", no_request: "没有待处理的姓名更正申请。", record_unconfirmed: "这份档案还没确认，确认后才能开证明。",
  };
  class ApiError extends Error { constructor(status, code, fields) { super(ERR[code] || code); this.status = status; this.code = code; this.fields = fields || []; } }

  async function call(path, { method = "GET", body } = {}) {
    const t = await accessToken();
    const r = await fetch(CFG.api + path, {
      method, headers: { Authorization: `Bearer ${t}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 401) { store.clear(); await login(); return new Promise(() => {}); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(r.status, j.error || "internal", j.fields);
    return j;
  }

  // Memory cache of what the pages read, so going back to a page is instant. It lives only in this tab's memory:
  // nothing goes to sessionStorage or localStorage, and it is gone when the tab closes. A read from the last 15 seconds
  // is used as it is; one from the last 5 minutes is shown at once and read again behind it (the page redraws if it
  // changed and nobody has touched the page yet). Any change (POST, PATCH) empties it. Files are never kept.
  const CACHE = new Map(); const INFLIGHT = new Map();
  const FRESH = 15000; const KEEP = 300000;
  const STALE = new Error("stale");   // thrown into a page that was left before its data came back
  let GEN = 0; let SEQ = 0; let USED = new Set();
  function load(path) {
    if (INFLIGHT.has(path)) return INFLIGHT.get(path);
    const gen = GEN;
    const p = call(path).then((j) => { const s = JSON.stringify(j); if (gen === GEN) CACHE.set(path, { at: Date.now(), s }); return s; })
      .finally(() => { if (INFLIGHT.get(path) === p) INFLIGHT.delete(path); });
    INFLIGHT.set(path, p);
    return p;
  }
  const forget = () => { GEN++; CACHE.clear(); INFLIGHT.clear(); };
  // fresh: a copy older than FRESH is not used even while it is revalidated (the form lists, 12-20).
  async function api(path, { method = "GET", body, nocache, fresh } = {}) {
    if (method !== "GET" || nocache) {
      if (method !== "GET") forget();
      try { return await call(path, { method, body }); } finally { if (method !== "GET") forget(); }
    }
    const seq = SEQ; USED.add(path);
    const hit = CACHE.get(path); const age = hit ? Date.now() - hit.at : Infinity;
    let s;
    if (age < (fresh ? FRESH : KEEP)) { s = hit.s; if (age > FRESH) revalidate(path, s); }
    else { try { s = await load(path); } catch (e) { if (seq !== SEQ) throw STALE; throw e; } }
    if (seq !== SEQ) throw STALE;
    return JSON.parse(s);
  }
  function revalidate(path, old) {
    const seq = SEQ;
    load(path).then((s) => { if (s !== old && seq === SEQ && !DIRTY && USED.has(path)) route({ quiet: true }); }).catch(() => {});
  }
  // Records that arrive seconds after a change (12-20: the 笔试记录 and first 面试记录 from flow 人事-02, the test email):
  // the page's data is read again every few seconds, up to FOLLOW_MAX times, and the page redrawn once it changes.
  const FOLLOW_MAX = 40;
  let FOLLOW = { key: "", n: 0 };
  function followUp(path, ms = 3000) {
    const key = location.hash;
    if (FOLLOW.key !== key) FOLLOW = { key, n: 0 };
    if (++FOLLOW.n > FOLLOW_MAX) return;
    const old = CACHE.get(path)?.s;
    setTimeout(() => {
      if (location.hash !== key) return;
      load(path).then((s) => {
        if (location.hash !== key) return;
        if (s !== old && !DIRTY) route({ quiet: true }); else followUp(path, ms);
      }).catch(() => followUp(path, ms));
    }, ms);
  }
  const prefetch = (paths) => paths.forEach((p) => { const h = CACHE.get(p); if (!(h && Date.now() - h.at < FRESH)) load(p).catch(() => {}); });
  async function warm(paths) { for (const p of paths) { if (CACHE.has(p) || INFLIGHT.has(p)) continue; await load(p).catch(() => {}); } }

  // ------------------------------------------------------------ shared state
  // ME (GET /v1/me, 12-19): isHR = 人事 · 招募 (the recruitment pages), hrPeople = 人事 · 档案与变动, hrRoster = 人事 · 名册,
  // hrAll = 人事 · 全部 (岗位清单 edits).
  let ME = null;
  // Units and roles for the forms (12-20): at most FRESH old, so a role added in another tab is in the list.
  const getOptions = () => api("/v1/options", { fresh: true });
  // Role lists in an open form follow 岗位清单 (12-20): back on this tab, the roles are read again and each list is
  // refilled, keeping what was picked, so a role added in another tab can be picked without leaving the form.
  const ROLE_LISTS = new Set();
  const followRoles = (opts, sel, refill) => ROLE_LISTS.add({ opts, sel, refill });
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden) return;
    for (const f of [...ROLE_LISTS]) if (!f.sel.isConnected) ROLE_LISTS.delete(f);
    if (!ROLE_LISTS.size) return;
    let o; try { o = await getOptions(); } catch { return; }
    for (const f of ROLE_LISTS) { f.opts.roles = o.roles || {}; f.refill(); }
  });
  let TITLE = "人事工作台";

  const STATUS_TONE = {
    等待筛选: "new", 简历已过初筛: "go", 调剂中: "wait", 安排笔试中: "go", 已提交笔试: "go", 笔试超期: "warn", 未过笔试: "stop", 安排面试中: "go",
    已过面试: "ok", 未过面试: "stop", 已发送录用通知: "ok", 已签署协议: "ok", 已加入志愿者社群: "ok", 已开通账号: "ok", 申请人放弃: "stop",
    撤回入职: "stop", 已发拒信: "stop", 本记录失效: "stop", 招募中: "ok", 草稿: "wait", 暂停: "warn", 已关闭: "stop",
  };
  const tag = (s) => el("span", { class: `tag t-${STATUS_TONE[s] || "wait"}` }, s || "—");
  const CLOSED = new Set(["未过笔试", "未过面试", "申请人放弃", "撤回入职", "已发拒信", "本记录失效", "已加入志愿者社群", "已开通账号"]);

  function dueOf(a) {
    if (a.RecruitStatus === "等待筛选") return day(a.ScreenDue);
    if (a.RecruitStatus === "安排笔试中" || a.RecruitStatus === "已提交笔试") return day(a.TestDue);
    if (a.RecruitStatus === "安排面试中") return day(a.InterviewDue);
    return "";
  }
  const dueCell = (d) => {
    if (!d) return null;
    const t = today();
    return el("span", { class: d < t ? "due over" : d === t ? "due today" : "due" }, d < t ? `${d} 已超期` : d === t ? `${d} 今天` : d);
  };

  function fail(e) {
    show(head(TITLE), el("section", { class: "card error" }, el("h2", {}, "这一页没有读出来"), el("p", {}, e.message || String(e)),
      el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: () => { forget(); route(); } }, "重试"), el("a", { class: "btn", href: "#/" }, "回首页"))));
  }
  // Pages no longer blank themselves while reading: the router shows the layout in grey after 150 ms if the data is not back.
  const loading = () => {};
  function skeleton() {
    const rows = Array.from({ length: 6 }, () => el("div", {}, el("span", { class: "sk" }), el("span", { class: "sk" }), el("span", { class: "sk" }), el("span", { class: "sk" })));
    view.replaceChildren(head(TITLE), el("p", { class: "sub" }, el("span", { class: "sk sk-sub" })), el("section", { class: "card sk-rows" }, rows));
    view.setAttribute("aria-busy", "true");
  }

  // ------------------------------------------------------------ home
  async function home() {
    loading();
    const [{ jobs }, { applications }] = await Promise.all([api("/v1/jobs"), api("/v1/applications")]);
    const t = today();
    const open = applications.filter((a) => !CLOSED.has(a.RecruitStatus));
    const overdue = open.filter((a) => { const d = dueOf(a); return d && d < t; });
    const dueToday = open.filter((a) => dueOf(a) === t);
    const confirm = open.filter((a) => (a.RecruitStatus === "已过面试" || a.HRConfirmed || a.DeptConfirmed) && a.ContractStatus === "未发" && !(a.HRConfirmed && a.DeptConfirmed));
    const ready = open.filter((a) => a.HRConfirmed && a.DeptConfirmed && a.ContractStatus === "未发");
    const fresh = open.filter((a) => a.RecruitStatus === "等待筛选");
    const live = jobs.filter((j) => j.status === "招募中");
    const needMaterials = live.filter((j) => j.settings?.hasTest && j.settings?.testMaterialStatus !== "已上传");
    const toMark = open.filter((a) => a.RecruitStatus === "已提交笔试");
    const toInterview = open.filter((a) => a.RecruitStatus === "安排面试中");

    setCount("apps", overdue.length + dueToday.length);

    const stat = (n, label, href, tone) => el("a", { class: `stat ${tone || ""}`, href }, el("b", {}, String(n)), el("span", {}, label));
    const block = (title, list, href, note) => el("section", { class: "card" }, h2c(title, list.length),
      note ? el("p", { class: "muted small" }, note) : null, appTable(list.slice(0, 8)),
      list.length > 8 ? el("p", { class: "more" }, el("a", { href }, `还有 ${list.length - 8} 条，看全部 →`)) : null);
    const blocks = [
      overdue.length ? block("已超期", overdue, "#/apps?due=over", "截止日期已过，申请人在等回复。") : null,
      dueToday.length ? block("今天到期", dueToday, "#/apps?due=today") : null,
      toMark.length ? block("待阅卷", toMark, `#/apps?status=${encodeURIComponent("已提交笔试")}`) : null,
      toInterview.length ? block("面试安排中", toInterview, `#/apps?status=${encodeURIComponent("安排面试中")}`) : null,
      confirm.length ? block("待确认录用", confirm, "#/apps?due=confirm", "人力和部门都确认后，才能发录用通知。") : null,
      ready.length ? block("两边都已确认，可以发录用通知", ready, "#/apps") : null,
    ].filter(Boolean);
    const date = new Date().toLocaleDateString("zh-CN", { timeZone: "Europe/London", month: "long", day: "numeric", weekday: "short" });

    show(
      head(ME.isHR ? "今天要处理的" : "我负责的岗位", ME.isHR ? el("a", { class: "btn primary", href: "#/jobs/new" }, "发布岗位") : null),
      el("p", { class: "sub" }, `${date} · ${ME.name || ""}${ME.isHR ? " · 人力资源部" : ""}`),
      el("div", { class: "stats" },
        stat(overdue.length, "已超期", "#/apps?due=over", overdue.length ? "bad" : ""),
        stat(dueToday.length, "今天到期", "#/apps?due=today", dueToday.length ? "warn" : ""),
        stat(fresh.length, "等待筛选", `#/apps?status=${encodeURIComponent("等待筛选")}`),
        stat(confirm.length, "待确认录用", "#/apps?due=confirm"),
        stat(live.length, "招募中的岗位", "#/jobs")),
      needMaterials.length ? el("section", { class: "card accent" }, h2c("待上传笔试题", needMaterials.length),
        el("p", { class: "muted small" }, "题目和参考答案传齐之前，进入笔试的申请人收不到题目。"),
        el("ul", { class: "plain" }, needMaterials.map((j) => el("li", {}, el("a", { href: `#/jobs/${encodeURIComponent(j.code)}` }, `${j.code} ${j.name}`))))) : null,
      blocks.length ? blocks : card("都处理完了", empty(!ME.isHR && !jobs.length
        ? "目前没有你负责的岗位。人力资源部在岗位里把你设为「部门笔试/面试负责人」后，这里就会出现。"
        : "没有超期、今天到期、待阅卷、待面试或待确认录用的申请。新的申请在「申请」里。")),
    );
  }

  // ------------------------------------------------------------ application table
  function appTable(list) {
    return tbl([["申请人", "id"], ["当前岗位"], ["状态", "st"], ["截止", null, true], ["提交时间", null, true], ["录用确认"]], list.map((a) => ({
      href: `#/apps/${a.id}`,
      cells: [[el("a", { href: `#/apps/${a.id}` }, a.ApplicantName || "（未填姓名）"), el("span", { class: "sub2 num" }, a.Title || "")],
        [a.CurrentRole || "—", a.CurrentChoice && a.CurrentChoice !== "第一志愿" ? el("span", { class: "sub2" }, a.CurrentChoice) : null],
        tag(a.RecruitStatus), dueCell(dueOf(a)), fmtTime(a.SubmittedAt),
        [a.HRConfirmed ? el("span", { class: "tag t-ok" }, "人力") : null, a.HRConfirmed && a.DeptConfirmed ? " " : null, a.DeptConfirmed ? el("span", { class: "tag t-ok" }, "部门") : null]],
    })), "apps");
  }

  // ------------------------------------------------------------ applications list
  async function apps(params) {
    loading();
    const [{ jobs }, { applications }] = await Promise.all([api("/v1/jobs"), api("/v1/applications")]);
    const t = today();
    const f = { job: params.get("job") || "", status: params.get("status") || "", due: params.get("due") || "", q: params.get("q") || "", all: params.get("all") === "1" };
    const pick = () => applications.filter((a) =>
      (!f.job || a.CurrentRole === f.job) && (!f.status || a.RecruitStatus === f.status) && (f.all || f.status || !CLOSED.has(a.RecruitStatus))
      && (!f.q || `${a.Title} ${a.ApplicantName}`.toLowerCase().includes(f.q.toLowerCase()))
      && (!f.due || (f.due === "over" ? (dueOf(a) && dueOf(a) < t) : f.due === "today" ? dueOf(a) === t
        : (a.RecruitStatus === "已过面试" || a.HRConfirmed || a.DeptConfirmed) && a.ContractStatus === "未发" && !(a.HRConfirmed && a.DeptConfirmed))));
    const go = () => {
      const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v && v !== false).map(([k, v]) => [k, v === true ? "1" : v]));
      location.hash = `#/apps${q.toString() ? "?" + q : ""}`;
    };
    const statuses = (await getOptions()).choices.recruitStatus;
    const list = pick();
    const filtered = f.job || f.status || f.q || f.due || f.all;
    show(
      head("申请", el("span", { class: "count" }, String(list.length))),
      el("section", { class: "card" }, el("div", { class: "filters" },
        el("label", {}, "岗位", el("select", { onchange: (e) => { f.job = e.target.value; go(); } },
          el("option", { value: "" }, "全部岗位"), jobs.map((j) => el("option", { value: j.code, selected: j.code === f.job }, `${j.code} ${j.name}`)))),
        el("label", {}, "状态", el("select", { onchange: (e) => { f.status = e.target.value; go(); } },
          el("option", { value: "" }, "进行中的"), statuses.map((s) => el("option", { value: s, selected: s === f.status }, s)))),
        el("label", {}, "搜索", el("input", { type: "search", value: f.q, placeholder: "姓名或申请编号", onchange: (e) => { f.q = e.target.value.trim(); go(); } })),
        el("label", { class: "check" }, el("input", { type: "checkbox", checked: f.all, onchange: (e) => { f.all = e.target.checked; go(); } }), el("span", {}, "包括已结束的")),
        f.due ? el("span", { class: "chip" }, { over: "只看已超期", today: "只看今天到期", confirm: "只看待确认录用" }[f.due], el("button", { class: "x", type: "button", "aria-label": "取消这个筛选", onclick: () => { f.due = ""; go(); } }, "×")) : null),
      list.length ? appTable(list) : empty("没有符合条件的申请。", filtered ? [" ", el("a", { href: "#/apps" }, "清除筛选")] : null)),
    );
  }

  // ------------------------------------------------------------ application detail
  const kv = (rows, cls) => el("dl", { class: cls ? `kv ${cls}` : "kv" }, rows.filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [el("dt", {}, k), el("dd", {}, v)]));
  const yes = (v) => (v ? "是" : "否");
  const pre = (v) => (v ? el("div", { class: "pre" }, v) : null);
  // Logs are lines of "2026-12-17 10:00 谁：做了什么" (appendLog in the backend); other lines are shown as they are.
  function logList(text) {
    const item = (line) => {
      const m = line.match(/^(\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?)\s+(.+)$/);
      return m ? el("li", {}, el("time", {}, m[1].replace("T", " ").slice(0, 16)), el("span", {}, m[2])) : el("li", { class: "plain-line" }, el("span", {}, line));
    };
    const lines = String(text || "").split(/\n+/).map((x) => x.trim()).filter(Boolean).reverse();
    const head8 = lines.slice(0, 8); const rest = lines.slice(8);
    return [el("ul", { class: "log" }, head8.map(item)),
      rest.length ? el("details", {}, el("summary", {}, `更早的 ${rest.length} 条`), el("ul", { class: "log" }, rest.map(item))) : null];
  }

  async function appDetail(id) {
    loading();
    const d = await api(`/v1/applications/${encodeURIComponent(id)}`);
    const a = d.application; const job = d.job; const s = job?.settings;
    const opts = ME.isHR || d.can.choice ? await getOptions() : null;

    const msg = el("p", { class: "msg", role: "status" });
    const say = (t, bad) => { msg.textContent = t; msg.className = `msg ${bad ? "bad" : "ok"}`; };

    // --- handling
    let handle = null;
    if (d.can.moves.length || ME.isHR) {
      const status = el("select", {}, el("option", { value: a.RecruitStatus }, `${a.RecruitStatus}（现在）`),
        d.can.moves.filter((m) => m !== a.RecruitStatus).map((m) => el("option", { value: m }, m)));
      const note = el("textarea", { rows: 3 }, a.ScreenNote || "");
      let choice = null; let adjust = null;
      if (d.can.choice) {
        const { jobs } = await api("/v1/jobs");
        adjust = el("select", { hidden: a.CurrentChoice !== "调剂" }, jobs.map((j) => el("option", { value: j.code, selected: j.code === a.CurrentRole }, `${j.code} ${j.name}`)));
        choice = el("select", { onchange: () => { adjust.hidden = choice.value !== "调剂"; notifyBox.hidden = choice.value === a.CurrentChoice || choice.value === "第一志愿"; } },
          opts.choices.currentChoice.map((c) => el("option", { value: c, selected: c === a.CurrentChoice, disabled: (c === "第二志愿" && !a.Pref2) || (c === "第三志愿" && !a.Pref3) },
            c === "第一志愿" ? `第一志愿 ${a.Pref1 || ""}` : c === "第二志愿" ? `第二志愿 ${a.Pref2 || "（没填）"}` : c === "第三志愿" ? `第三志愿 ${a.Pref3 || "（没填）"}` : "调剂到其他岗位")));
      }
      const notify = el("input", { type: "checkbox", checked: true });
      const notifyBox = el("label", { class: "check wide", hidden: true }, notify, el("span", {}, "同时给申请人发邮件（转到第二、第三志愿发第 6 封；调剂发第 7 封调剂邀请）"));
      const save = el("button", { class: "btn primary", onclick: async () => {
        save.disabled = true;
        try {
          const body = { screenNote: note.value };
          if (status.value !== a.RecruitStatus) body.status = status.value;
          if (choice) { body.currentChoice = choice.value; if (choice.value === "调剂") body.adjustTo = adjust.value; body.notify = !notifyBox.hidden && notify.checked; }
          const r = await api(`/v1/applications/${a.id}`, { method: "PATCH", body });
          say(r.changed ? (r.mailed ? `已保存，已发第 ${r.mailed} 封邮件。` : r.mailed === 0 ? "已保存，但邮件没发出去，可以在「给申请人发邮件」里重发。" : "已保存。") : "没有改动。");
          if (r.changed) setTimeout(() => route({ quiet: true }), 600);
        } catch (e) { say(e.message, true); } finally { save.disabled = false; }
      } }, "保存");
      handle = el("section", { class: "card" }, el("h2", {}, "处理"),
        el("div", { class: "form" },
          el("label", {}, "招募状态", status, el("small", {}, ME.isHR ? "改状态后，相应的通知邮件由人事流程自动发出。" : d.can.lead ? "这个岗位由部门主导招募：筛选到面试结果都由你决定，相应的通知邮件自动发出。确认录用后由人力资源部接手。" : "你可以在这个阶段做的改动。")),
          choice ? el("label", {}, "当前志愿", choice, adjust) : null,
          choice ? notifyBox : null,
          el("label", { class: "wide" }, "简历筛选备注", note)),
        el("div", { class: "actions" }, save, msg));
    }

    // --- hire confirmation
    let confirmBox = null;
    if (d.can.confirm || a.HRConfirmed || a.DeptConfirmed) {
      const cmsg = el("p", { class: "msg", role: "status" });
      const csay = (t, bad) => { cmsg.textContent = t; cmsg.className = `msg ${bad ? "bad" : "ok"}`; };
      const post = async (body, btn) => {
        btn.disabled = true;
        try { await api(`/v1/applications/${a.id}/confirm`, { method: "POST", body }); csay("已保存。"); setTimeout(() => route({ quiet: true }), 600); }
        catch (e) { csay(e.message + (e.fields.length ? `（${e.fields.map((f) => FIELD_ZH[f] || f).join("、")}）` : ""), true); btn.disabled = false; }
      };
      const state = el("p", { class: "statusbar" }, el("span", { class: `tag t-${a.HRConfirmed ? "ok" : "wait"}` }, `人力${a.HRConfirmed ? "已确认" : "未确认"}`),
        el("span", { class: `tag t-${a.DeptConfirmed ? "ok" : "wait"}` }, `部门${a.DeptConfirmed ? "已确认" : "未确认"}`),
        a.HRConfirmed && a.DeptConfirmed && a.ContractStatus !== "已签" ? el("span", {}, "两边都已确认，可以在下面发录用通知。") : null);
      let body;
      if (ME.isHR && d.can.confirm) {
        const entity = el("select", {}, el("option", { value: "" }, "请选择"), opts.choices.entity.map((x) => el("option", { value: x, selected: x === a.HireEntity }, `AWDPI ${x}`)));
        const prob = el("select", {}, opts.choices.probation.map((x) => el("option", { value: x, selected: x === (a.HireProbation || job?.probation) }, x)));
        const term = el("input", { type: "date", value: day(a.HireTermEnd), min: today() });
        const acct = el("select", {}, el("option", { value: "" }, "请选择"), opts.choices.accountMode.map((x) => el("option", { value: x, selected: x === a.AccountMode }, x)));
        const ptype = el("select", {}, el("option", { value: "" }, "请选择"), opts.choices.personType.map((x) => el("option", { value: x, selected: x === a.PersonType }, x)));
        const alias = el("input", { value: a.AccountName || suggestAlias(a), maxlength: 40, autocomplete: "off", spellcheck: "false" });
        const start = el("input", { type: "date", value: day(a.StartDate), min: today() });
        const psychDefault = a.Psych != null && a.HRConfirmed ? !!a.Psych : /心理支持/.test(job?.department?.name || "");
        const psych = el("input", { type: "checkbox", checked: psychDefault });
        const qual = el("input", { value: a.Qualification || "", maxlength: 250, placeholder: "没有就留空（协议里写「无」）" });
        const qualBox = el("label", { hidden: !psychDefault }, "专业资质", qual, el("small", {}, "资质名称、注册或执照编号、发证地；写进《心理支持志愿者服务协议》。"));
        psych.addEventListener("change", () => { qualBox.hidden = !psych.checked; });
        const hint = el("small", {}, "");
        const aliasBox = el("label", {}, "账号用户名", alias, hint);
        const refresh = async () => {
          const formal = acct.value === "开正式账号";
          aliasBox.hidden = !formal;
          if (!formal) { hint.textContent = ""; return; }
          if (!["英国", "美国", "比利时"].includes(entity.value)) { hint.textContent = entity.value ? "这个实体还没有自己的租户，只能选访客。" : "先选隶属实体。"; hint.className = "err"; return; }
          hint.textContent = "正在检查……"; hint.className = "";
          try {
            const r = await api(`/v1/accounts/check?entity=${encodeURIComponent(entity.value)}&alias=${encodeURIComponent(alias.value.trim().toLowerCase())}`, { nocache: true });
            const q = r.quota[entity.value];
            const parts = [];
            if (!q?.ok) parts.push("这个租户还没同意开号应用");
            else parts.push(`空余许可 ${q.free} 个`);
            if (r.check?.upn) parts.push(r.check.available ? `${r.check.upn} 可以用` : `${r.check.upn} 已被占用`);
            else if (alias.value.trim()) parts.push("用户名只能用小写字母、数字，中间可用点或短横线");
            hint.textContent = parts.join("；");
            hint.className = !q?.ok || q.free < 1 || (r.check && !r.check.available) || !r.check ? "err" : "";
          } catch (e) { hint.textContent = e.message; hint.className = "err"; }
        };
        acct.addEventListener("change", refresh); entity.addEventListener("change", refresh); alias.addEventListener("change", refresh);
        setTimeout(refresh, 0);
        const b1 = el("button", { class: "btn primary", onclick: () => post({ entity: entity.value, probation: prob.value, termEnd: term.value, accountMode: acct.value,
          personType: ptype.value, accountName: alias.value.trim().toLowerCase(), startDate: start.value, psych: psych.checked, qualification: qual.value }, b1) }, a.HRConfirmed ? "更新人力确认" : "人力确认录用");
        const b2 = a.HRConfirmed ? el("button", { class: "btn", onclick: () => post({ undo: true }, b2) }, "撤回人力确认") : null;
        body = [el("div", { class: "form" },
          el("label", {}, "隶属实体", entity, el("small", {}, "合同和工作账号都按这个实体办。")),
          el("label", {}, "开始日期", start, el("small", {}, "写进协议和录用邮件。")),
          el("label", {}, "考核期", prob, el("small", {}, "协议里叫「适应期」。")),
          el("label", {}, "任期结束日期", term),
          el("label", {}, "人员类型", ptype, el("small", {}, "带薪和不领薪高层才能开正式账号。")),
          el("label", {}, "工作账号", acct, el("small", {}, "开正式账号：在该实体的租户自动开号；访客：用本人邮箱邀请进英国中央系统。")),
          aliasBox,
          el("label", { class: "check wide" }, psych, el("span", {}, "心理支持岗：另签《心理支持志愿者服务协议》（部门是心理支持处时默认勾上）")),
          qualBox),
          el("div", { class: "actions" }, b1, b2, cmsg)];
      } else if (!ME.isHR && d.can.confirm) {
        const b = el("button", { class: a.DeptConfirmed ? "btn" : "btn primary", onclick: () => post({ undo: !!a.DeptConfirmed }, b) }, a.DeptConfirmed ? "撤回部门确认" : "部门确认录用");
        body = [d.can.lead && !a.DeptConfirmed ? el("p", { class: "muted small" }, "确认后，系统发邮件给人力跟进人接手：人力确认、录用通知、签署和开号。") : null, el("div", { class: "actions" }, b, cmsg)];
      } else {
        body = [kv([["隶属实体", a.HireEntity], ["人员类型", a.PersonType], ["开始日期", day(a.StartDate)], ["考核期", a.HireProbation], ["任期结束", day(a.HireTermEnd)],
          ["心理支持岗", a.HRConfirmed ? yes(a.Psych) : ""], ["工作账号", a.AccountMode], ["账号用户名", a.AccountName], ["协议", a.ContractStatus]])];
      }
      confirmBox = el("section", { class: "card accent" }, el("h2", {}, "确认录用"), state, body);
    }

    // --- CV
    const cvFiles = d.files.filter((f) => f.type !== "笔试附件");
    const answerFiles = d.files.filter((f) => f.type === "笔试附件");
    const files = cvFiles.length ? el("div", { class: "files" }, cvFiles.map((f) => fileButton(`${f.type || "文件"}：${f.name}`, `/v1/applications/${a.id}/files/${f.id}`)))
      : empty("没有找到简历文件。");
    const tests = testCard(a, d, s, answerFiles);
    const ivs = interviewCard(a, d, s);
    if (waitingRound(a, d, s) || waitingTest(a, d, s)) followUp(`/v1/applications/${encodeURIComponent(id)}`);

    show(
      el("p", { class: "crumb" }, el("a", { href: "#/apps" }, "申请"), " / ", a.Title || ""),
      el("div", { class: "head" }, el("h1", {}, a.ApplicantName || "（未填姓名）"), tag(a.RecruitStatus)),
      el("p", { class: "sub" }, [a.Title, `当前岗位 ${a.CurrentRole || "—"}${job ? " " + job.name : ""}${a.CurrentChoice ? `（${a.CurrentChoice}）` : ""}`, `提交于 ${fmtTime(a.SubmittedAt)}`].filter(Boolean).join(" · ")),
      el("div", { class: "grid2" },
        stack(
          handle, confirmBox, offerCard(a, d), accountCard(a, d), mailCard(a, d),
          el("section", { class: "card" }, el("h2", {}, "申请内容"), kv([
            ["意向岗位", [a.Pref1, a.Pref2, a.Pref3].filter(Boolean).join("、")], ["接受调剂", yes(a.AcceptAdjust)], ["招募批次", a.Batch], ["岗位类型", a.RoleType],
            ["每周可工作", a.WeeklyHours != null ? `${a.WeeklyHours} 小时` : ""], ["计划工作", a.CommitMonths != null ? `${a.CommitMonths} 个月` : ""],
            ["动机说明", pre(a.Motivation)], ["作品集", a.Portfolio], ["申请备注", pre(a.Remarks)]])),
          el("section", { class: "card" }, el("h2", {}, "AI 整理的简历要点"),
            a.NoAI ? empty("申请人选择不使用 AI。") : pre(a.AIExtract) || empty("没有。"),
            a.AIExtract ? el("p", { class: "muted small" }, `申请人${a.ApplicantConfirmed ? "已核对" : "未核对"}${a.ApplicantEdited ? "，并改过" : ""}。以简历原件为准。`) : null),
          el("section", { class: "card" }, el("h2", {}, "简历"), files),
          tests, ivs),
        el("aside", { class: "stack" },
          el("section", { class: "card" }, el("h2", {}, "申请人"), kv([
            ["邮箱", a.Email], ["微信", a.WeChat], ["电话", a.Phone], ["常驻地", a.Location], ["年满 18 岁", a.Adult != null ? yes(a.Adult) : ""],
            ["学校", a.School], ["专业", a.Major], ["年级", a.Grade], ["职业", a.Occupation], ["单位", a.Employer], ["工作年限", a.WorkYears],
            ["曾在 AWDPI/Avoice", a.FormerMember ? `是${a.PastRole ? "，" + a.PastRole : ""}` : ""], ["社团", a.Club], ["来源", a.Channel], ["内推人", a.Referrer],
            ["进人才库", a.TalentConsent != null ? yes(a.TalentConsent) : ""]])),
          el("section", { class: "card" }, el("h2", {}, "跟进"), kv([
            ["人力跟进人", who(a.HRLead)], ["部门笔试/面试负责人", who(a.Assessor)], ["简历筛选截止", day(a.ScreenDue)], ["笔试截止", day(a.TestDue)],
            ["面试安排截止", day(a.InterviewDue)], ["状态日期", day(a.StatusDate)]])),
          a.NoticeLog ? el("section", { class: "card" }, el("h2", {}, "通知记录"), logList(a.NoticeLog)) : null,
          a.OpLog ? el("section", { class: "card" }, el("h2", {}, "操作记录"), logList(a.OpLog)) : null)),
    );
  }

  // What the page is still waiting for after a status change (12-20); see followUp.
  const waitingRound = (a, d, s) => !!s?.hasInterview && a.RecruitStatus === "安排面试中" && !d.interviews.some((x) => x.JobCode === a.CurrentRole);
  const waitingTest = (a, d, s) => !!s?.hasTest && a.RecruitStatus === "安排笔试中"
    && (!d.tests.some((x) => x.TestRole === a.CurrentRole) || (!a.TestSent && s.testMaterialStatus === "已上传"));

  // ------------------------------------------------------------ written test of one application
  function testCard(a, d, s, answerFiles) {
    const reload = () => setTimeout(() => route({ quiet: true }), 600);
    const t = d.tests.filter((x) => x.TestRole === a.CurrentRole).pop() || d.tests[d.tests.length - 1];
    const parts = [];
    if (!t) {
      parts.push(empty(!s?.hasTest ? "这个岗位没有笔试。"
        : waitingTest(a, d, s) ? "正在建笔试记录，几秒后自动出现。"
        : "申请进入「安排笔试中」后，系统自动建笔试记录，并在题目上传后把题目发给申请人。"));
    } else {
      parts.push(kv([["笔试岗位", t.TestRole], ["发题日期", day(a.TestSent) || (a.RecruitStatus !== "安排笔试中" ? "" : s?.testMaterialStatus === "已上传" ? "正在发送，几秒后更新" : "等待发送（题目上传后自动发）")],
        ["交卷截止", day(a.TestDue)], ["交卷时间", fmtTime(t.SubmittedOn)], ["交卷说明", t.SubmitNote], ["答案", pre(t.Answer)],
        ["结果", t.TestResult], ["阅卷人", who(t.Marker)], ["阅卷截止", day(t.MarkDue)], ["技能点", pre(t.MarkSkills)], ["阅卷备注", pre(t.MarkNote)]]));
      if (answerFiles.length) parts.push(el("div", { class: "files" }, answerFiles.map((f) => fileButton(`答卷：${f.name}`, `/v1/applications/${a.id}/files/${f.id}`))));
      if (d.can.mark) {
        const m = msgLine();
        const result = el("select", {}, el("option", { value: "" }, "请选择"), ["通过", "未通过"].map((x) => el("option", { value: x, selected: x === t.TestResult }, x)));
        const skills = el("textarea", { rows: 3 }, t.MarkSkills || "");
        const note = el("textarea", { rows: 3 }, t.MarkNote || "");
        const b = el("button", { class: "btn primary", onclick: async () => {
          b.disabled = true;
          try { const r = await api(`/v1/applications/${a.id}/test`, { method: "POST", body: { result: result.value, skills: skills.value, note: note.value } }); m.say(`已保存，申请状态：${r.status}。`); reload(); }
          catch (e) { m.say(e.message, true); b.disabled = false; }
        } }, "保存阅卷结果");
        parts.push(el("h3", {}, "阅卷"), el("div", { class: "form" },
          el("label", {}, "结果", result, el("small", {}, s?.hasInterview ? "通过后自动进入「安排面试中」；未通过改为「未过笔试」，由人力跟进人发拒信。" : "通过后可以确认录用；未通过改为「未过笔试」。")),
          el("label", { class: "wide" }, "归纳技能点", skills), el("label", { class: "wide" }, "阅卷备注", note)),
          el("div", { class: "actions" }, b, m));
      }
      if (d.can.extend) {
        const m = msgLine();
        const days = el("select", {}, [2, 3, 5, 7].map((n) => el("option", { value: n }, `${n} 天`)));
        const b = el("button", { class: "btn", onclick: async () => {
          b.disabled = true;
          try { const r = await api(`/v1/applications/${a.id}/test/extend`, { method: "POST", body: { days: Number(days.value) } }); m.say(`截止延到 ${r.due}，系统会把题目和新截止日期再发给申请人。`); reload(); }
          catch (e) { m.say(e.message, true); b.disabled = false; }
        } }, "延后截止");
        parts.push(el("h3", {}, "延期"), el("div", { class: "actions" }, days, b, m));
      }
      if (d.can.answer) {
        const m = msgLine();
        const file = el("input", { type: "file", accept: ".pdf,.docx" });
        const txt = el("textarea", { rows: 4, placeholder: "也可以把邮件里的答案粘贴在这里" });
        const b = el("button", { class: "btn", onclick: async () => {
          b.disabled = true;
          try {
            const f = file.files[0];
            await api(`/v1/applications/${a.id}/test/answer`, { method: "POST", body: { text: txt.value, ...(f ? { file: { name: f.name, data: await fileToB64(f) } } : {}) } });
            m.say("已上传，状态改为「已提交笔试」，系统会通知部门负责人阅卷。"); reload();
          } catch (e) { m.say(e.message, true); b.disabled = false; }
        } }, "上传答卷");
        parts.push(el("h3", {}, "代申请人上传答卷"), el("p", { class: "muted small" }, "申请人用邮件交卷时，在这里上传答卷文件或粘贴答案。"),
          el("div", { class: "form" }, el("label", {}, "答卷文件（PDF 或 Word）", file), el("label", { class: "wide" }, "答案文字", txt)), el("div", { class: "actions" }, b, m));
      }
    }
    return el("section", { class: "card" }, el("h2", {}, "笔试"), parts);
  }

  // ------------------------------------------------------------ interview booking (12-17)
  // The person who picks the times ticks them on a week calendar; for a group interview the department's assessor then
  // ticks those that suit them too. The applicant chooses one on awdpi.org/interview/ and the backend creates the Teams
  // meeting in the organiser's own tenant.
  const BOOK_HINT = {
    "": "还没勾时间。", "待第二位勾": "", "待申请人选": "", "已约": "",
    "没有重合时间": "上次勾的时间部门负责人都不合适，请商量后重新勾。", "已过期": "申请人 7 天内没有选时间，预约链接已失效。",
    "申请人取消": "申请人取消了面试。还要面试就重新勾时间；对方放弃的话，把招募状态改成「申请人放弃」。",
    "面试官取消": "会议在 Outlook 里被取消了，勾的时间都已过去或被占用，请重新勾。",
  };
  const zoneName = () => `你的时区 ${offset(new Date())}`;
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hm = (d) => d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
  const dayLabel = (d) => d.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric", weekday: "short" });
  const isoMin = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, "Z");

  function bookingPanel(a, r) {
    const reload = () => setTimeout(() => route({ quiet: true }), 600);
    const stage = r.BookStage || "";
    const wrap = el("div", { class: "booking" });
    const m = msgLine();
    const offered = (() => { try { return JSON.parse(r.SlotsOffered || "[]"); } catch { return []; } })();
    const list = (xs) => el("ul", { class: "plain" }, xs.map((x) => el("li", {}, fmtLocal(x))));
    const resetBtn = (label, confirmText) => {
      const b = el("button", { class: "btn", onclick: async () => {
        if (confirmText && !confirm(confirmText)) return;
        b.disabled = true;
        try { await api(`/v1/applications/${a.id}/interviews/${r.id}/reset`, { method: "POST", body: {} }); m.say("已清空，可以重新勾时间。"); reload(); }
        catch (e) { m.say(e.message, true); b.disabled = false; }
      } }, label);
      return b;
    };
    const openBtn = (label) => el("button", { class: "btn primary", onclick: (ev) => { ev.target.disabled = true; openCalendar(a, r, wrap, m).finally(() => { ev.target.disabled = false; }); } }, label);

    if (stage === "已约") {
      wrap.append(el("p", {}, el("b", {}, "已约好："), fmtLocal(r.InterviewAt), "。Teams 会议已建在 ", r.EventTenant || "", "租户，组织者 ", r.Organizer || "",
        "，邀请已发给申请人", r.SecondInterviewer ? `和 ${r.SecondInterviewer}` : "", "。"),
      el("p", { class: "muted small" }, `申请人可以在面试前 24 小时以外自己改一次或取消${r.Reschedules ? "（已改过 1 次）" : ""}。在 Outlook 里改时间或取消，系统 15 分钟内会同步并通知申请人。`),
      el("div", { class: "actions" }, resetBtn("取消会议并重新勾时间", "会取消已经建好的 Teams 会议，并通知申请人和面试官。确定吗？"), m));
    } else if (stage === "待申请人选") {
      wrap.append(el("p", {}, el("b", {}, "已发给申请人选："), `${day(r.BookDue)} 前有效，每场 ${r.Minutes || 30} 分钟。`), list(offered),
        el("div", { class: "actions" }, resetBtn("撤回，重新勾时间", "申请人手上的预约链接会失效。确定吗？"), m));
    } else if (stage === "待第二位勾") {
      wrap.append(el("p", {}, el("b", {}, "群面："), `${r.Organizer || "人力跟进人"} 已勾好时间，等 ${r.SecondInterviewer || "部门负责人"} 从中勾出自己也可以的。`),
        el("div", { class: "actions" }, openBtn("打开日历勾时间"), resetBtn("撤回，重新勾时间"), m));
    } else {
      wrap.append(el("p", {}, BOOK_HINT[stage] ?? ""),
        el("p", { class: "muted small" }, "在日历上勾出你可以的时间（至少 3 个），系统发邮件请申请人选一个；选好后自动在你的 Outlook 建 Teams 会议并邀请申请人。"),
        el("div", { class: "actions" }, openBtn("勾时间"), m));
    }
    return el("div", { class: "round-booking" }, el("h3", {}, "约时间"), wrap);
  }

  async function openCalendar(a, r, wrap, m) {
    const minutesSel = el("select", {}, [30, 45, 60].map((n) => el("option", { value: n, selected: n === (r.Minutes || 30) }, `${n} 分钟`)));
    const box = el("div", { class: "wk-box" });
    const picked = new Set();
    let weekStart = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; })();
    const first = new Date(weekStart);
    let info = null;
    const count = el("span", { class: "muted" });
    const send = el("button", { class: "btn primary", type: "button" }, "发给申请人");
    const none = el("button", { class: "btn", type: "button" }, "这些时间我都不行");
    const prev = el("button", { class: "btn", type: "button" }, "← 上一周");
    const next = el("button", { class: "btn", type: "button" }, "下一周 →");
    const title = el("b", {});
    const grid = el("div", { class: "wk" });

    async function load() {
      grid.replaceChildren(el("p", { class: "muted" }, "正在读日历……"));
      try {
        info = await api(`/v1/applications/${a.id}/interviews/${r.id}/calendar?from=${encodeURIComponent(isoMin(weekStart))}&days=7`, { nocache: true });
      } catch (e) { grid.replaceChildren(el("p", { class: "msg bad" }, e.message)); return; }
      if (info.role === "second") {
        minutesSel.disabled = true;
        if (!picked.size) for (const x of info.firstSlots) picked.add(x);
      }
      draw();
    }

    function draw() {
      const minutes = info.role === "second" ? (info.minutes || 30) : Number(minutesSel.value);
      const end = new Date(weekStart); end.setDate(end.getDate() + 6);
      title.textContent = `${ymd(weekStart)} 到 ${ymd(end)}（${zoneName()}）`;
      prev.disabled = weekStart <= first;
      next.disabled = (weekStart - first) / 86400000 >= 21;
      const notes = [];
      if (!info.mayPick) notes.push(el("p", { class: "msg bad" }, `现在应由 ${info.picker ? who(info.picker) : "约面试的人"} 勾时间。`));
      if (!info.ready) notes.push(el("p", { class: "msg bad" }, ERR[info.error] || info.error));
      if (info.busyError && info.ready) notes.push(el("p", { class: "muted small" }, `读不到 ${who(info.picker)} 的 Outlook 忙闲（${ERR[info.busyError] || info.busyError}），请自己避开已有安排。`));
      if (info.role === "second") notes.push(el("p", { class: "muted small" }, `这是群面：只能在 ${who(info.organizer)} 勾的时间（橙色框）里选，把你不行的点掉。`));
      const busy = info.busy.map((b) => [Date.parse(b.start), Date.parse(b.end)]);
      const minStart = Date.now() + 24 * 3600 * 1000;
      const firstSet = new Set(info.firstSlots);
      const cols = [el("div", { class: "wk-h" })];
      for (let h = 7; h < 23; h++) for (const mm of [0, 30]) cols.push(el("div", { class: "wk-t" }, mm ? "" : `${String(h).padStart(2, "0")}:00`));
      const head = el("div", { class: "wk-col" }, cols);
      const days = [head];
      for (let i = 0; i < 7; i++) {
        const d0 = new Date(weekStart); d0.setDate(d0.getDate() + i);
        const cells = [el("div", { class: "wk-h" }, dayLabel(d0))];
        for (let h = 7; h < 23; h++) for (const mm of [0, 30]) {
          const t = new Date(d0); t.setHours(h, mm, 0, 0);
          const iso = isoMin(t); const st = t.getTime(); const en = st + 30 * 60000;
          const isBusy = busy.some(([b0, b1]) => b0 < en && b1 > st);
          const allowed = info.mayPick && st >= minStart && (info.role !== "second" || firstSet.has(iso));
          const on = picked.has(iso);
          const c = el("button", { type: "button", class: `wk-c${isBusy ? " busy" : ""}${on ? " on" : ""}${info.role === "second" && firstSet.has(iso) ? " cand" : ""}`,
            disabled: !allowed, title: `${dayLabel(t)} ${hm(t)}${isBusy ? "（已有安排）" : ""}`, onclick: () => {
              if (picked.has(iso)) picked.delete(iso);
              else {
                const clash = [...picked].find((x) => Math.abs(Date.parse(x) - st) < minutes * 60000);
                if (clash) { m.say(`和已勾的 ${fmtLocal(clash)} 重叠（每场 ${minutes} 分钟）。`, true); return; }
                picked.add(iso);
              }
              m.say("");
              draw();
            } }, on ? hm(t) : "");
          cells.push(c);
        }
        days.push(el("div", { class: "wk-col" }, cells));
      }
      grid.replaceChildren(...notes, el("div", { class: "wk-grid" }, days));
      const need = info.role === "second" ? 1 : 3;
      count.textContent = `已勾 ${picked.size} 个${picked.size < need ? `，至少 ${need} 个` : ""}。灰色是你 Outlook 里已有的安排；24 小时以内的时间不能勾。`;
      send.disabled = !info.mayPick || !info.ready || picked.size < need;
      none.hidden = info.role !== "second";
    }

    minutesSel.onchange = () => { picked.clear(); if (info) draw(); };
    prev.onclick = () => { weekStart.setDate(weekStart.getDate() - 7); load(); };
    next.onclick = () => { weekStart.setDate(weekStart.getDate() + 7); load(); };
    const submit = async (body) => {
      send.disabled = true; none.disabled = true;
      try {
        const x = await api(`/v1/applications/${a.id}/interviews/${r.id}/slots`, { method: "POST", body });
        m.say(x.stage === "待第二位勾" ? "已保存，系统已发邮件请部门负责人勾时间。" : x.stage === "没有重合时间" ? "已告诉人力跟进人重新勾时间。" : "已发给申请人选时间。");
        setTimeout(() => route({ quiet: true }), 900);
      } catch (e) { m.say(e.message, true); send.disabled = false; none.disabled = false; }
    };
    send.onclick = () => submit({ minutes: Number(minutesSel.value), slots: [...picked].sort() });
    none.onclick = () => { if (confirm("告诉人力跟进人这些时间你都不行、请重新勾？")) submit({ none: true }); };
    box.append(el("div", { class: "wk-bar" }, prev, title, next, el("label", { class: "inline" }, "每场", minutesSel)), grid,
      el("div", { class: "actions" }, send, none, count));
    wrap.replaceChildren(box, m);
    await load();
  }

  // ------------------------------------------------------------ interviews of one application
  function interviewCard(a, d, s) {
    const reload = () => setTimeout(() => route({ quiet: true }), 600);
    const rounds = d.interviews.filter((x) => x.JobCode === a.CurrentRole);
    const others = d.interviews.filter((x) => x.JobCode !== a.CurrentRole);
    const parts = [];
    if (!rounds.length) parts.push(empty(!s?.hasInterview ? "这个岗位没有面试。"
      : waitingRound(a, d, s) ? "正在建第 1 轮面试记录，几秒后自动出现。"
      : "申请进入「安排面试中」后，系统自动建第 1 轮面试记录，并提醒约面试的人。"));
    rounds.forEach((r) => {
      const box = el("div", { class: "round" }, el("h3", {}, `第 ${r.Round || 1} 轮`, el("span", { class: "muted small" }, ` · 约面试的人：${who(r.Scheduler)}`)));
      // With booking, the time and Teams link are filled in by the system when the applicant chooses.
      const booking = d.can.booking && (r.InterviewResult || "待面试") === "待面试";
      if (booking) box.append(bookingPanel(a, r));
      if (d.can.interview) {
        const m = msgLine();
        const at = el("input", { type: "datetime-local", value: toLocalInput(r.InterviewAt), disabled: booking });
        const link = el("input", { type: "url", value: r.InterviewLink || "", placeholder: booking ? "申请人选好时间后自动填写" : "https://teams.microsoft.com/…", disabled: booking });
        const result = el("select", {}, ["待面试", "通过", "未通过"].map((x) => el("option", { value: x, selected: x === (r.InterviewResult || "待面试") }, x)));
        const note = el("textarea", { rows: 3 }, r.InterviewNote || "");
        const skills = el("textarea", { rows: 3 }, r.InterviewSkills || "");
        const b = el("button", { class: "btn primary", onclick: async () => {
          b.disabled = true;
          try {
            const body = { at: at.value ? new Date(at.value).toISOString() : "", link: link.value.trim(), result: result.value, note: note.value, skills: skills.value };
            const x = await api(`/v1/applications/${a.id}/interviews/${r.id}`, { method: "PATCH", body });
            m.say(x.changed ? `已保存${x.status && x.status !== a.RecruitStatus ? `，申请状态：${x.status}` : ""}。时间和链接填好后，系统会通知申请人。` : "没有改动。");
            if (x.changed) reload();
          } catch (e) { m.say(e.message, true); } finally { b.disabled = false; }
        } }, "保存");
        box.append(el("div", { class: "form" },
          el("label", {}, "面试时间", at, el("small", {}, `按你电脑的时区填写${r.InterviewAt ? `；现在是 ${fmtLocal(r.InterviewAt)}` : ""}。`)),
          el("label", {}, "面试链接", link),
          el("label", {}, "面试结果", result, el("small", {}, "最后一轮的结果决定申请状态：通过＝已过面试，未通过＝未过面试。")),
          el("label", { class: "wide" }, "面试官备注", note), el("label", { class: "wide" }, "归纳技能点", skills)),
          el("p", { class: "muted small" }, r.Interviewer ? `面试官：${who(r.Interviewer)}` : ""),
          el("div", { class: "actions" }, b, m));
      } else {
        box.append(kv([["时间", fmtLocal(r.InterviewAt)], ["链接", r.InterviewLink], ["面试官", who(r.Interviewer)], ["结果", r.InterviewResult],
          ["备注", pre(r.InterviewNote)], ["技能点", pre(r.InterviewSkills)]]));
      }
      parts.push(box);
    });
    if (d.can.addRound && rounds.length) {
      const m = msgLine();
      const b = el("button", { class: "btn", onclick: async () => {
        b.disabled = true;
        try { const x = await api(`/v1/applications/${a.id}/interviews`, { method: "POST" }); m.say(`已加第 ${x.round} 轮。`); reload(); }
        catch (e) { m.say(e.message, true); b.disabled = false; }
      } }, "加一轮面试");
      parts.push(el("div", { class: "actions" }, b, m));
    }
    if (others.length) parts.push(el("details", {}, el("summary", {}, `其他岗位的面试记录（${others.length}）`),
      others.map((r) => kv([["岗位", r.JobCode], ["轮次", r.Round], ["时间", fmtLocal(r.InterviewAt)], ["结果", r.InterviewResult], ["备注", pre(r.InterviewNote)]]))));
    return el("section", { class: "card" }, el("h2", {}, "面试"), parts);
  }

  // ------------------------------------------------------------ written-test materials of one job
  function materialsCard(j) {
    const card = el("section", { class: "card" }, el("h2", {}, "笔试材料"), el("span", { class: "sk sk-sub" }));
    (async () => {
      try {
        const { files } = await api(`/v1/jobs/${encodeURIComponent(j.code)}/materials`);
        // One upload at a time (12-20); the card is redrawn once the last one is done.
        let queue = Promise.resolve(); let pending = 0;
        const rows = ["笔试题目", "参考答案"].map((type) => {
          const f = files.find((x) => x.type === type);
          const m = msgLine();
          const input = el("input", { type: "file", accept: ".pdf,.docx" });
          const b = el("button", { class: "btn", onclick: () => {
            const file = input.files[0];
            if (!file) { m.say("请先选文件。", true); return; }
            b.disabled = true; pending++; m.say(pending > 1 ? "排队中，上一个文件传完就传……" : "正在上传……");
            queue = queue.then(async () => {
              try {
                m.say("正在上传……");
                const r = await api(`/v1/jobs/${encodeURIComponent(j.code)}/materials`, { method: "POST", body: { type, file: { name: file.name, data: await fileToB64(file) } } });
                m.say(r.ready ? "已上传。题目和答案都齐了，正在等题目的申请人马上会收到题目。" : "已上传。");
              } catch (e) { m.say(e.message, true); b.disabled = false; }
              if (--pending === 0) setTimeout(() => route({ quiet: true }), 900);
            });
          } }, f ? "替换" : "上传");
          return el("div", { class: "material" },
            el("h3", {}, type, type === "参考答案" ? el("small", { class: "muted" }, "　只有人力资源部和你能看到，不会发给申请人") : el("small", { class: "muted" }, "　会作为附件发给申请人")),
            f ? el("p", {}, fileButton(f.name, `/v1/jobs/${encodeURIComponent(j.code)}/materials/${f.id}`), el("span", { class: "muted small" }, `　更新于 ${fmtTime(f.modified)}`))
              : empty("还没有上传。"),
            el("div", { class: "actions" }, input, b, m));
        });
        card.replaceChildren(el("h2", {}, "笔试材料", " ", tag(j.settings?.testMaterialStatus === "已上传" ? "已上传" : "待上传")),
          el("p", { class: "muted small" }, "PDF 或 Word（.docx），每个文件最多 2.5 MB（题目会作为邮件附件发给申请人）。题目和参考答案分两个文件传。"), ...rows);
      } catch (e) { card.replaceChildren(el("h2", {}, "笔试材料"), el("p", { class: "msg bad" }, e.message)); }
    })();
    return card;
  }

  // ------------------------------------------------------------ jobs
  async function jobs() {
    loading();
    const { jobs: list } = await api("/v1/jobs");
    show(
      head(ME.isHR ? "招聘" : "我负责的招聘", el("span", { class: "count" }, String(list.length)), ME.isHR ? el("a", { class: "btn primary", href: "#/jobs/new" }, "发布岗位") : null),
      list.length ? card(null, tbl([["岗位", "id"], ["部门"], ["状态", "st"], ["截止日期", null, true], ["进行中的申请", "num", true], ["人力跟进人", null, true], ["部门负责人", null, true]],
        list.map((j) => {
          const active = Object.entries(j.counts.byStatus).filter(([s]) => !CLOSED.has(s)).reduce((n, [, c]) => n + c, 0);
          const href = `#/jobs/${encodeURIComponent(j.code)}`;
          return { href, cells: [[el("a", { href }, j.name), el("span", { class: "sub2" }, j.code)], j.department?.name || "—", tag(j.status), j.deadline || "不限",
            el("a", { href: `#/apps?job=${encodeURIComponent(j.code)}` }, `${active} / 共 ${j.counts.total}`), who(j.settings?.hrLead), who(j.settings?.assessor)] };
        })))
        : card(null, empty(ME.isHR ? "还没有岗位。点「发布岗位」新建一个。" : "目前没有你负责的岗位。")),
    );
  }

  const FIELD_ZH = {
    name: "岗位名称", departmentId: "部门", roleType: "岗位类型", description: "职位描述", requirements: "任职要求", probation: "考核期", deadline: "截止日期",
    screenMethod: "简历筛选方式", leadBy: "招募主导", interviewMethod: "面试方式", targetCount: "目标人数", bookingLink: "面试预约链接", hrLeadEmail: "人力跟进人",
    assessorEmail: "部门笔试/面试负责人", start: "任期开始", end: "任期结束（要晚于开始）", entity: "隶属实体", termEnd: "任期结束日期", startDate: "开始日期", makeHead: "登记为负责人（单位已有负责人，或岗位不是负责人类）", template: "邮件", accountMode: "工作账号", status: "状态",
    personType: "人员类型", accountName: "账号用户名", type: "变动类型", effectiveDate: "生效日期", reason: "原因", toDeptId: "新部门",
    toRole: "新岗位", newTermEnd: "新任期结束日期", opinion: "意见", roleId: "岗位",
    legalNameZh: "中文法定姓名", givenNameEn: "英文名", familyNameEn: "英文姓", deptId: "部门", role: "岗位", note: "说明", no_change: "没有改动",
  };

  // 人力跟进人 / 部门笔试/面试负责人 (12-19): type part of a name or address, pick from the UK directory and 人员档案.
  // An address typed in full is checked as well. The input's value stays the work address, which is what is saved.
  // interview(): "" when this person holds no interviews for the job, else what they do ("约面试", "一起面试"); then
  // the check also says whether their calendar can take the Teams meeting.
  let PICKER_SEQ = 0;
  const CAL_HINT = {
    ok: "", calendar_not_in_group: "不在本租户的「面试官」组里，申请人约面试时会建不了会议。请 IT 加进组。",
    calendar_no_mailbox: "这个账号没有邮箱（没有 Exchange 许可），建不了 Teams 会议。", calendar_no_tenant: "这个地址不属于英国、美国或比利时租户，建不了面试会议。",
    calendar_not_set_up: "这个租户还没开通面试日历，请联系 IT。", calendar_unavailable: "日历暂时查不到；保存没问题，约面试时会再检查。",
  };
  // The second interviewer of a 群面 is only invited: the meeting is in the HR lead's calendar.
  const CAL_HINT_SECOND = {
    ok: "", calendar_not_in_group: "读不到这个人的日历（不在「面试官」组），给申请人的时间不会避开他的忙碌时段；会议邀请照常发给他。",
    calendar_no_mailbox: "这个账号没有邮箱，收不到会议邀请。", calendar_no_tenant: "", calendar_not_set_up: "", calendar_unavailable: "",
  };
  function personPicker({ value = "", name = "", prefer = () => "", interview = () => "", local = [] }) {
    const id = `picker${++PICKER_SEQ}`;
    const input = el("input", { type: "text", value, autocomplete: "off", spellcheck: "false", role: "combobox", "aria-autocomplete": "list",
      "aria-expanded": "false", "aria-controls": id, placeholder: "输入姓名或邮箱，从列表里选" });
    const list = el("ul", { class: "picker-list", id, role: "listbox", hidden: true });
    const who = el("small", { class: "picker-who", "aria-live": "polite" });
    let items = []; let active = -1; let timer = 0; let seq = 0; let checked = "";
    const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); active = -1; };
    const label = (p) => [p.name, p.nameZh ? `（${p.nameZh}）` : ""].join("");
    const mark = (i) => {
      active = i;
      [...list.children].forEach((li, k) => li.setAttribute("aria-selected", k === i ? "true" : "false"));
      if (i >= 0 && list.children[i]) { input.setAttribute("aria-activedescendant", list.children[i].id); list.children[i].scrollIntoView({ block: "nearest" }); }
    };
    const show = (people, note) => {
      items = people;
      fill(list, people.map((p, i) => el("li", { id: `${id}-${i}`, role: "option", "aria-selected": "false",
        onmousedown: (e) => { e.preventDefault(); pick(p); } },
        el("span", { class: "picker-name" }, label(p) || p.email, p.guest ? el("em", {}, "访客") : null),
        el("span", { class: "picker-sub" }, [p.email, p.department].filter(Boolean).join(" · ")))),
        !people.length && note ? el("li", { class: "picker-none", role: "presentation" }, note) : null);
      list.hidden = !people.length && !note;
      input.setAttribute("aria-expanded", list.hidden ? "false" : "true");
      mark(people.length ? 0 : -1);
    };
    const localHits = (q) => {
      const ql = q.toLowerCase();
      return local.filter((p) => [p.name, p.email].some((x) => String(x || "").toLowerCase().includes(ql))).slice(0, 6);
    };
    const search = (q) => {
      clearTimeout(timer);
      if (q.length < 2 || EMAIL_FULL.test(q) && items.some((p) => p.email === q.toLowerCase())) { close(); return; }
      const quick = localHits(q); if (quick.length) show(quick);
      const mine = ++seq;
      timer = setTimeout(async () => {
        try {
          const r = await api(`/v1/accounts/people?q=${encodeURIComponent(q)}&prefer=${encodeURIComponent(prefer() || "")}`, { nocache: true });
          if (mine !== seq || document.activeElement !== input) return;
          show(r.people || [], r.people?.length ? "" : (r.partial ? "通讯录暂时查不到，请直接填完整的工作邮箱。" : "没有找到。可以换个写法，或直接填完整的工作邮箱。"));
        } catch { if (mine === seq) show([], "搜索暂时不可用，请直接填完整的工作邮箱。"); }
      }, 250);
    };
    const say = (text, bad) => { fill(who, text); who.className = `picker-who${bad === "warn" ? " warn" : bad ? " bad" : ""}`; };
    // Who the address in the box is, and (for an interviewer) whether the calendar works.
    const check = async (force) => {
      const v = input.value.trim().toLowerCase(); const role = interview();
      const key = `${v}|${role}`;
      if (!force && key === checked) return;
      checked = key; input.classList.remove("bad-field");
      if (!v) { say(""); return; }
      if (!EMAIL_FULL.test(v)) { say("请从列表里选一个人，或填完整的工作邮箱。", true); return; }
      say("正在核对……");
      try {
        const r = await api(`/v1/accounts/person?email=${encodeURIComponent(v)}${role ? "&interview=1" : ""}`, { nocache: true });
        if (checked !== key) return;
        if (!r.found) { say("找不到这个账号。请填英国租户里的工作邮箱；其他租户的同事要先被邀请为访客。", true); input.classList.add("bad-field"); return; }
        const second = role === "一起面试";
        const hint = role ? ((second ? CAL_HINT_SECOND : CAL_HINT)[r.calendar] ?? (second ? "" : CAL_HINT.calendar_unavailable)) : "";
        const fine = !hint && (r.calendar === "ok" || second);
        say(`${r.name || v}${role && fine ? `，可以${role}${r.calendar === "ok" ? "（日历正常）" : ""}` : ""}${hint ? `。${role}：${hint}` : ""}`,
          !hint ? false : r.calendar === "calendar_unavailable" || (second && r.calendar === "calendar_not_in_group") ? "warn" : true);
      } catch { if (checked === key) say(""); }
    };
    const pick = (p) => { input.value = p.email; close(); checked = ""; check(); };
    input.addEventListener("input", () => { checked = ""; say(""); search(input.value.trim()); });
    input.addEventListener("keydown", (e) => {
      if (list.hidden || !items.length) { if (e.key === "ArrowDown" && input.value.trim().length >= 2) search(input.value.trim()); return; }
      if (e.key === "ArrowDown") { e.preventDefault(); mark((active + 1) % items.length); }
      else if (e.key === "ArrowUp") { e.preventDefault(); mark((active - 1 + items.length) % items.length); }
      else if (e.key === "Enter") { e.preventDefault(); if (items[active]) pick(items[active]); }
      else if (e.key === "Escape") { e.preventDefault(); close(); }
    });
    input.addEventListener("blur", () => { setTimeout(() => { close(); check(); }, 120); });
    if (value) say(name || "");
    if (value && interview()) check();
    return {
      node: el("div", { class: "picker" }, input, list, who), input,
      set(email, nm) { input.value = email || ""; checked = ""; say(nm || ""); if (email) check(); },
      recheck() { if (input.value.trim()) check(); },
    };
  }
  const EMAIL_FULL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

  async function jobForm(code) {
    loading();
    const [opts, jl] = await Promise.all([ME.isHR ? getOptions() : Promise.resolve(null), api("/v1/jobs")]);
    const j = code ? jl.jobs.find((x) => x.code === code) : null;
    if (code && !j) throw new ApiError(404, "not_found");
    if (!ME.isHR) { if (!j) throw new ApiError(403, "forbidden"); return jobView(j); }
    const s = j?.settings || {};
    const C = opts.choices;
    const field = {};
    const errs = {};
    const fld = (key, label, input, help, wide) => {
      field[key] = input; errs[key] = el("small", { class: "err" });
      return el("label", { class: wide ? "wide" : "" }, label, input, help ? el("small", {}, help) : null, errs[key]);
    };
    const sel = (list, value, blank) => el("select", {}, blank ? el("option", { value: "" }, blank) : null, list.map((x) => el("option", { value: x, selected: x === value }, x)));
    const dept = el("select", { onchange: () => {
      const d = opts.departments.find((x) => x.id === dept.value);
      if (d?.head?.email && !field.assessorEmail.value) assessorPick.set(d.head.email, d.head.name);
      fillRoles();
    } }, el("option", { value: "" }, "请选择"), opts.departments.map((d) => el("option", { value: d.id, selected: d.id === j?.department?.id }, d.name)));
    // 岗位 (12-18): picked from the department's 岗位清单; the name, English name and type come with it. A job from
    // before then may keep its own name ("legacy") until it is changed.
    const legacy = j && !j.roleId ? j : null;
    const rolesOf = (id) => (opts.roles || {})[id] || [];
    const roleSel = el("select", { onchange: () => roleNote() });
    const roleInfo = el("small", {});
    const roleNote = () => {
      const r = rolesOf(dept.value).find((x) => x.id === roleSel.value);
      fill(roleInfo, r ? `英文名：${r.nameEn || "（未填）"}；岗位类型：${r.kind}。` : roleSel.value === "legacy" ? "保留原来的名称。要改名称，请改选岗位清单里的岗位。" : "",
        "清单里没有合适的岗位？", el("a", { href: "#/roles" }, "先去岗位清单添加"), "。");
    };
    const fillRoles = () => {
      const list = rolesOf(dept.value); const keep = roleSel.value || j?.roleId || "";
      const old = legacy && dept.value === legacy.department?.id;
      fill(roleSel, el("option", { value: "" }, !dept.value ? "先选部门" : list.length ? "请选择" : "这个部门还没有岗位"),
        old ? el("option", { value: "legacy" }, `${legacy.name}（原名称）`) : null, list.map((r) => el("option", { value: r.id }, r.name)));
      // A job from before the list keeps its name; when the list has a role of that name, that role is picked instead.
      const same = old ? list.find((r) => r.name === legacy.name) : null;
      roleSel.value = keep && [...roleSel.options].some((o) => o.value === keep) ? keep : same ? same.id : old ? "legacy" : list.length === 1 ? list[0].id : "";
      roleNote();
    };
    const hasTest = el("input", { type: "checkbox", checked: code ? s.hasTest : true });
    const hasIv = el("input", { type: "checkbox", checked: code ? s.hasInterview : true, onchange: () => { ivWrap.hidden = !hasIv.checked; recheckPickers(); } });
    // Who holds the interviews (as the booking in index.mjs does): 人力面试 and 群面 are booked in the HR lead's calendar,
    // 负责人面试 in the assessor's; 群面 invites the assessor as well.
    const ivMethod = () => (hasIv.checked && field.interviewMethod ? field.interviewMethod.value : "");
    const hrPick = personPicker({ value: s.hrLead?.email || ME.email, name: s.hrLead?.name || (s.hrLead ? "" : ME.name), prefer: () => "hr", local: opts.people,
      interview: () => (/人力面试|群面/.test(ivMethod()) ? "约面试" : "") });
    const assessorPick = personPicker({ value: s.assessor?.email || "", name: s.assessor?.name || "", prefer: () => dept.value, local: opts.people,
      interview: () => (/负责人面试/.test(ivMethod()) ? "约面试" : /群面/.test(ivMethod()) ? "一起面试" : "") });
    const recheckPickers = () => { hrPick.recheck(); assessorPick.recheck(); };
    const needLetter = el("input", { type: "checkbox", checked: !!s.needLetter });
    const msg = el("p", { class: "msg", role: "status" });

    const roleField = fld("roleId", "岗位 *", roleSel); roleField.append(roleInfo); fillRoles(); followRoles(opts, roleSel, fillRoles);
    const pub = el("section", { class: "card" }, el("h2", {}, "公开信息", el("small", {}, "官网申请页上看得到，不要写内部信息")),
      el("div", { class: "form" },
        code ? el("label", {}, "岗位编号", el("input", { value: j.code, disabled: true })) : el("label", {}, "岗位编号", el("input", { value: "保存时自动生成", disabled: true }), el("small", {}, "按部门的编号前缀顺序编号，例如 HR-101。")),
        fld("departmentId", "部门 *", dept),
        roleField,
        fld("probation", "岗位考核期 *", sel(C.probation, j?.probation || "三个月")),
        fld("weeklyHours", "每周时长", el("input", { value: j?.weeklyHours || "", placeholder: "例如 每周 5–8 小时", maxlength: 60 })),
        fld("location", "地点或远程", el("input", { value: j?.location || "", placeholder: "例如 远程", maxlength: 160 })),
        fld("languages", "语言要求", el("input", { value: j?.languages || "", maxlength: 200 })),
        fld("deadline", "截止日期", el("input", { type: "date", value: j?.deadline || "" }), "过了截止日期，官网上自动不再显示。不填就一直开放。"),
        fld("description", "职位描述 *", el("textarea", { rows: 6 }, j?.description || ""), null, true),
        fld("requirements", "任职要求 *", el("textarea", { rows: 5 }, j?.requirements || ""), null, true),
        fld("plus", "加分项", el("textarea", { rows: 3 }, j?.plus || ""), null, true)));

    const ivWrap = el("div", { class: "form", hidden: !(code ? s.hasInterview : true) },
      fld("interviewMethod", "面试方式 *", el("select", { onchange: () => recheckPickers() }, el("option", { value: "" }, "请选择"), C.interviewMethod.map((x) => el("option", { value: x, selected: x === s.interviewMethod }, x))),
        "负责人面试：由部门笔试/面试负责人约时间；人力面试：由人力跟进人约时间；群面：人力跟进人约时间，部门负责人一起面试。"),
      fld("bookingLink", "面试预约链接", el("input", { type: "url", value: s.bookingLink || "", placeholder: "https://…" }), "有预约页面就填，通知里会带上。"));

    const internal = el("section", { class: "card" }, el("h2", {}, "内部设置", el("small", {}, "只在人事受限站点，申请人看不到")),
      el("div", { class: "form" },
        fld("hrLeadEmail", "人力跟进人 *", hrPick.node, "之后这个岗位的申请都由这个人跟进。输入姓名或邮箱的开头，从列表里选。"),
        fld("assessorEmail", "部门笔试/面试负责人 *", assessorPick.node, "选部门后默认填部门负责人，可以改。负责出笔试题、看申请、面试。"),
        fld("leadBy", "招募主导 *", sel(C.leadBy || ["人力主导", "部门主导"], s.leadBy || "人力主导"), "部门主导：部门笔试/面试负责人从申请进来起就能看到（含电话、微信），筛选到面试结果都由他决定，也能发第 6–8 封；部门确认录用后由人力接手。"),
        fld("screenMethod", "简历筛选方式 *", sel(C.screenMethod, s.screenMethod || "人力筛选"), "含「部门」时，部门负责人从申请进来起就能看到。"),
        fld("targetCount", "目标招募人数", el("input", { type: "number", min: 0, max: 999, value: s.targetCount ?? "" })),
        el("label", { class: "check" }, hasTest, el("span", {}, "有笔试"), el("small", {}, "部门负责人会收到邮件，上传笔试题和参考答案。")),
        el("label", { class: "check" }, hasIv, el("span", {}, "有面试")),
        el("label", { class: "check" }, needLetter, el("span", {}, "需要聘书")),
        fld("persona", "合适人选画像", el("textarea", { rows: 3 }, s.persona || ""), null, true)),
      ivWrap);
    field.hrLeadEmail = hrPick.input; field.assessorEmail = assessorPick.input;
    recheckPickers();

    const collect = (status) => ({
      job: {
        roleId: roleSel.value === "legacy" ? "" : roleSel.value, name: roleSel.value === "legacy" ? legacy.name : "", nameEn: legacy?.nameEn || "",
        roleType: legacy?.roleType || "成员", departmentId: dept.value, probation: field.probation.value,
        weeklyHours: field.weeklyHours.value, location: field.location.value, languages: field.languages.value, deadline: field.deadline.value,
        description: field.description.value, requirements: field.requirements.value, plus: field.plus.value, status,
      },
      settings: {
        hrLeadEmail: field.hrLeadEmail.value, assessorEmail: field.assessorEmail.value, screenMethod: field.screenMethod.value, leadBy: field.leadBy.value,
        targetCount: field.targetCount.value, hasTest: hasTest.checked, hasInterview: hasIv.checked, needLetter: needLetter.checked,
        interviewMethod: field.interviewMethod.value, bookingLink: field.bookingLink.value, persona: field.persona.value,
      },
    });
    const submit = async (status, btn) => {
      Object.values(errs).forEach((e) => { e.textContent = ""; });
      document.querySelectorAll(".bad-field").forEach((n) => n.classList.remove("bad-field"));
      btns.forEach((b) => { b.disabled = true; });
      msg.textContent = "正在保存……"; msg.className = "msg";
      try {
        const body = collect(status);
        const r = code ? await api(`/v1/jobs/${encodeURIComponent(code)}`, { method: "PATCH", body }) : await api("/v1/jobs", { method: "POST", body });
        msg.textContent = code ? "已保存。" : `已建好：${r.code}`; msg.className = "msg ok";
        setTimeout(() => { location.hash = `#/jobs/${encodeURIComponent(code || r.code)}`; if (code) route({ quiet: true }); }, 700);
      } catch (e) {
        msg.textContent = e.message; msg.className = "msg bad";
        for (const f of e.fields || []) { if (errs[f]) { errs[f].textContent = e.code === "person_not_found" ? "找不到这个账号" : "请检查"; field[f].classList.add("bad-field"); } }
        const first = (e.fields || []).map((f) => field[f]).find(Boolean);
        if (first) first.focus();
      } finally { btns.forEach((b) => { b.disabled = false; }); }
    };
    const btns = code
      ? [el("button", { class: "btn primary", onclick: (e) => submit(j.status, e.target) }, "保存修改")]
      : [el("button", { class: "btn primary", onclick: (e) => submit("招募中", e.target) }, "保存并发布到官网"), el("button", { class: "btn", onclick: (e) => submit("草稿", e.target) }, "存为草稿")];

    let statusBar = null;
    if (code) {
      const smsg = el("span", { class: "msg" });
      statusBar = el("div", { class: "card statusbar" }, el("span", {}, "状态：", tag(j.status)),
        C.jobStatus.filter((x) => x !== j.status).map((x) => el("button", { class: "btn small", onclick: async (e) => {
          e.target.disabled = true;
          try { await api(`/v1/jobs/${encodeURIComponent(code)}`, { method: "PATCH", body: { statusOnly: true, status: x } }); route({ quiet: true }); }
          catch (err) { smsg.textContent = err.message; smsg.className = "msg bad"; e.target.disabled = false; }
        } }, { 招募中: "发布到官网", 暂停: "暂停招募", 已关闭: "关闭岗位", 草稿: "改回草稿" }[x])),
        el("a", { class: "btn small", href: `#/apps?job=${encodeURIComponent(code)}` }, `看申请（${j.counts.total}）`), smsg);
    }

    show(
      el("p", { class: "crumb" }, el("a", { href: "#/jobs" }, "招聘"), " / ", code || "发布岗位"),
      el("div", { class: "head" }, el("h1", {}, code ? `${j.code} ${j.name}` : "发布岗位")),
      statusBar, code && j.settings?.hasTest ? materialsCard(j) : null, pub, internal,
      el("div", { class: "actions sticky" }, btns, msg),
    );
  }

  function jobView(j) {
    const s = j.settings || {};
    show(
      el("p", { class: "crumb" }, el("a", { href: "#/jobs" }, "招聘"), " / ", j.code),
      head(`${j.code} ${j.name}`, tag(j.status), el("a", { class: "btn primary", href: `#/apps?job=${encodeURIComponent(j.code)}` }, `看申请（${j.counts.total}）`)),
      el("section", { class: "card" }, el("h2", {}, "岗位"), kv([["部门", j.department?.name], ["岗位类型", j.roleType], ["考核期", j.probation], ["每周时长", j.weeklyHours],
        ["地点", j.location], ["截止日期", j.deadline || "不限"], ["职位描述", pre(j.description)], ["任职要求", pre(j.requirements)], ["加分项", pre(j.plus)]])),
      el("section", { class: "card" }, el("h2", {}, "招募设置"), kv([["人力跟进人", who(s.hrLead)], ["部门笔试/面试负责人", who(s.assessor)], ["招募主导", s.leadBy], ["简历筛选方式", s.screenMethod],
        ["有笔试", yes(s.hasTest)], ["笔试材料", s.hasTest ? s.testMaterialStatus : ""], ["有面试", yes(s.hasInterview)], ["面试方式", s.interviewMethod],
        ["合适人选画像", pre(s.persona)]])),
      s.hasTest ? materialsCard(j) : null,
      el("p", { class: "muted small" }, "岗位内容由人力资源部维护，要改请联系人力跟进人。"),
    );
  }

  // ------------------------------------------------------------ offer, signing link and applicant emails (batch 4)
  // Email previews come back as HTML from our own templates (values escaped by the backend). They are never inserted
  // into this page: they go by postMessage to /hr/preview.html, whose own policy allows the templates' inline styles and
  // awdpi.org images but no script except its own (by hash). The frame needs allow-same-origin for that script to run;
  // no other script can run there, and the email HTML is parsed with DOMParser, which never runs scripts.
  const preview = (html) => {
    const f = el("iframe", { class: "mail-preview", sandbox: "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox", title: "邮件预览", src: "/hr/preview.html" });
    f.addEventListener("load", () => f.contentWindow.postMessage(html, "*"));
    return f;
  };

  function offerCard(a, d) {
    if (!ME.isHR || !a.HRConfirmed) return null;
    const signed = a.ContractStatus === "已签";
    if (!d.can.offer && !signed) return null;
    const m = el("p", { class: "msg", role: "status" });
    const say = (t, bad) => { m.textContent = t; m.className = `msg ${bad ? "bad" : "ok"}`; };
    const out = el("div", {});
    const parts = [];
    if (!d.can.clickSign) {
      parts.push(el("p", { class: "muted" }, "带薪和实习人员不走官网签署：劳动合同或实习协议由律师单独起草。签好后传到协议库，再在「入职和账号」里点「标记已签署协议并开号」。"));
      return el("section", { class: "card" }, el("h2", {}, "录用通知和协议"), parts);
    }
    if (signed) {
      parts.push(kv([["签署日期", day(a.ContractSignedAt)], ["协议 PDF 邮件", a.AgreementsMailed ? `已发（${fmtTime(a.AgreementsMailed)}）` : "正在生成，几分钟内发出"]]));
      const list = el("div", { class: "files" }, el("span", { class: "muted" }, "正在读取协议文件……"));
      parts.push(list);
      const isPdf = (f) => /\.pdf$/i.test(f.name);
      api(`/v1/applications/${a.id}/agreements`).then((r) => {
        const files = [...r.files.filter(isPdf), ...r.files.filter((f) => !isPdf(f))];
        list.replaceChildren(...(files.length
          ? files.map((f) => fileButton(`${f.type || "协议"}${isPdf(f) ? "（PDF）" : "（签署记录 HTML）"}`, `/v1/applications/${a.id}/agreements/${f.id}`))
          : [el("span", { class: "muted" }, "协议库里还没有这份申请的协议文件。")]));
      }).catch((e) => list.replaceChildren(el("span", { class: "msg bad" }, e.message)));
      return el("section", { class: "card" }, el("h2", {}, "录用通知和协议 ", tag("已签署协议")), parts);
    }
    const sent = a.ContractStatus === "已发"; const expired = a.ContractStatus === "已过期";
    if (sent || expired) {
      parts.push(kv([["发出时间", fmtTime(a.SignSentAt)], ["签署截止", fmtTime(a.SignDue)], ["打开过签署页", a.SignOpenedAt ? fmtTime(a.SignOpenedAt) : "还没有"],
        ["提醒邮件", a.SignRemindedAt ? fmtTime(a.SignRemindedAt) : "第 7 天自动发"]]));
      if (expired) parts.push(el("p", { class: "msg bad" }, "签署链接已过期。本人仍想加入的话，点「重发签署链接」。"));
    }
    const go = async (send, btn) => {
      btn.disabled = true; say(send ? "正在发出……" : "正在准备预览……");
      try {
        const r = await api(`/v1/applications/${a.id}/offer`, { method: "POST", body: send ? {} : { preview: true } });
        if (send) { say(`已发出，签署链接到 ${fmtTime(r.due)} 有效。`); setTimeout(() => route({ quiet: true }), 1200); return; }
        say("");
        const warn = [];
        if (r.problems.length) warn.push(`协议模板不全：${r.problems.join("；")}`);
        if (r.drafts.length) warn.push(r.test ? `测试岗位，用草稿文本：${r.drafts.join("、")}` : `这些协议还没有「生效」的版本：${r.drafts.join("、")}`);
        if (r.missing.length) warn.push(`${r.test ? "测试中会显示【待填】" : "还缺"}：${r.missing.join("、")}（签约实体的资料在 awdpi-hr-agreements 的 entities.json，个人的在确认录用里填）`);
        const sendBtn = el("button", { class: "btn primary", disabled: !r.ok, onclick: () => go(true, sendBtn) }, r.resend ? "确认重发签署链接" : "确认发出录用通知");
        fill(out,
          el("h3", {}, "要签的协议"),
          el("ul", { class: "plain" }, r.agreements.map((x) => el("li", {}, `《${x.key}》${x.version ? " " + x.version : ""}（${x.langs.join("、") || "没有文本"}）`, x.draft ? el("span", { class: "tag t-warn" }, "草稿") : null))),
          warn.length ? el("ul", { class: r.ok ? "plain warn" : "plain bad" }, warn.map((w) => el("li", {}, w))) : null,
          r.email ? [el("h3", {}, `邮件预览：${r.email.subject}`), preview(r.email.html)] : null,
          el("div", { class: "actions" }, sendBtn, r.ok ? el("small", { class: "muted" }, `发到 ${a.Email}，签署链接 14 天有效。`) : el("small", { class: "err" }, "上面的问题解决后才能发出。")));
      } catch (e) { say(e.message, true); } finally { btn.disabled = false; }
    };
    const b = el("button", { class: "btn primary", onclick: () => go(false, b) }, sent || expired ? "重发签署链接（先预览）" : "预览录用通知");
    parts.push(el("div", { class: "actions" }, b, m), out);
    return el("section", { class: "card accent" }, el("h2", {}, "录用通知和协议 ", sent ? tag("已发送录用通知") : null), parts);
  }

  function mailCard(a, d) {
    const kinds = [d.can.mail6 && [6, "转入下一志愿（第 6 封）"], d.can.mail7 && [7, "调剂邀请（第 7 封）"], d.can.mail8 && [8, "未获录用（第 8 封）"]].filter(Boolean);
    if (!kinds.length) return null;
    const m = el("p", { class: "msg", role: "status" });
    const say = (t, bad) => { m.textContent = t; m.className = `msg ${bad ? "bad" : "ok"}`; };
    const out = el("div", {});
    const open = async (template, label, btn) => {
      btn.disabled = true; say("正在准备预览……");
      const reason = template === 8 ? el("textarea", { rows: 2, maxlength: 500, placeholder: "可以不填。填了会原样写进邮件，请写给申请人看的话。" }) : null;
      const box = el("div", {});
      const refresh = async () => {
        const r = await api(`/v1/applications/${a.id}/mail`, { method: "POST", body: { template, preview: true, reason: reason?.value || "" } });
        fill(box, el("h3", {}, `预览：${r.subject}`), preview(r.html));
      };
      try {
        await refresh(); say("");
        const send = el("button", { class: "btn primary", onclick: async () => {
          send.disabled = true;
          try { await api(`/v1/applications/${a.id}/mail`, { method: "POST", body: { template, reason: reason?.value || "" } }); say(`已发出：${label}。`); setTimeout(() => route({ quiet: true }), 1200); }
          catch (e) { say(e.message, true); send.disabled = false; }
        } }, template === 8 ? "发出，并把状态改为「已发拒信」" : "发出");
        fill(out,
          reason ? el("div", { class: "form" }, el("label", { class: "wide" }, "一句理由（可选）", reason, el("small", {}, "改完点「刷新预览」看效果。"))) : null,
          reason ? el("div", { class: "actions" }, el("button", { class: "btn small", onclick: () => refresh().catch((e) => say(e.message, true)) }, "刷新预览")) : null,
          box, el("div", { class: "actions" }, send, el("small", { class: "muted" }, `发到 ${a.Email}`)));
      } catch (e) { say(e.message, true); } finally { btn.disabled = false; }
    };
    const btns = kinds.map(([n, label]) => { const b = el("button", { class: "btn", onclick: () => open(n, label, b) }, label); return b; });
    return el("section", { class: "card" }, el("h2", {}, "给申请人发邮件"),
      el("p", { class: "muted small" }, "先预览，确认后再发。邮件从 recruit@hr.awdpi.org 发出，发件箱留有副本，通知记录里也会记一笔。"),
      el("div", { class: "actions" }, btns, m), out);
  }

  // ------------------------------------------------------------ accounts (batch 5)
  // A default user name: Latin letters of the name (first.last), else the start of the email address. HR checks it.
  function suggestAlias(a) {
    const n = String(a.ApplicantName || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const latin = n.match(/[a-z]+/g);
    const raw = latin && latin.length ? latin.join(".") : String(a.Email || "").split("@")[0].toLowerCase();
    return raw.replace(/[^a-z0-9.-]/g, "").replace(/^[^a-z]+/, "").replace(/[.-]{2,}/g, ".").replace(/[.-]+$/, "").slice(0, 40);
  }
  const parseJson = (v) => { try { return JSON.parse(v || "{}") || {}; } catch { return {}; } };

  function accountCard(a, d) {
    if (!ME.isHR || !a.HRConfirmed) return null;
    const st = parseJson(a.AccountSteps); const acct = st.acct || {};
    const formal = a.AccountMode === "开正式账号";
    const done = a.RecruitStatus === "已开通账号";
    const tick = (ok, label) => el("li", { class: ok ? "done" : null }, el("span", { class: "step-dot", "aria-label": ok ? "已完成" : "未完成" }), el("span", {}, label));
    const steps = el("ul", { class: "plain steps" },
      tick(!!st.person, "人员档案"), tick(!!st.register, "中央岗位登记表"),
      formal ? [tick(!!acct.user, `建账号${acct.user?.upn ? "：" + acct.user.upn : ""}`), tick(acct.mail === true, "初始密码发到本人邮箱"),
        tick(!!acct.license, "分配许可"), a.HireEntity !== "英国" ? tick(!!acct.ukGuest, "邀请进英国中央系统") : null]
        : tick(!!acct.ukGuest, "访客邀请"),
      tick(!!acct.team, "加入部门 Team（部门表填了才加）"));
    const parts = [steps];
    if (a.AccountError) parts.push(el("p", { class: "msg bad" }, a.AccountError));
    if (!done && !d.can.onboard && a.ContractStatus === "已发") parts.push(el("p", { class: "muted small" }, "已发出官网签署链接。申请人签署后，系统 15 分钟内自动开号。要改成线下或纸质签署，请先联系 IT 停用签署链接。"));
    if (!done && d.can.onboard) {
      const m = el("p", { class: "msg", role: "status" });
      const alias = formal && !acct.user ? el("input", { value: a.AccountName || "", maxlength: 40, spellcheck: "false" }) : null;
      const label = st.person ? "重试开号" : a.RecruitStatus === "已签署协议" ? "开号" : "标记已签署协议并开号";
      const b = el("button", { class: "btn primary", onclick: async () => {
        b.disabled = true; m.textContent = "正在办理，最多半分钟……"; m.className = "msg";
        try {
          const r = await api(`/v1/applications/${a.id}/onboard`, { method: "POST", body: alias ? { accountName: alias.value.trim().toLowerCase() } : {} });
          m.textContent = r.ok ? `已开通：${r.account}` : `没开成：${r.error}`; m.className = `msg ${r.ok ? "ok" : "bad"}`;
          setTimeout(() => route({ quiet: true }), 1500);
        } catch (e) { m.textContent = e.message; m.className = "msg bad"; b.disabled = false; }
      } }, label);
      if (alias) parts.push(el("div", { class: "form" }, el("label", {}, "账号用户名", alias, el("small", {}, "用户名被占用时在这里改，再点重试。"))));
      parts.push(el("div", { class: "actions" }, b, m));
      if (!st.person) parts.push(el("p", { class: "muted small" }, a.RecruitStatus === "已签署协议" ? "申请人已签署，系统 15 分钟内会自动开号；等不及可以点这里。"
        : "官网签署后系统会自动开号。只有不走官网签署的（带薪、实习、纸质签署）才点这里：先把签好的文件传到协议库。"));
    }
    return el("section", { class: "card" }, el("h2", {}, "入职和账号", done ? tag("已开通账号") : null), parts);
  }

  // ------------------------------------------------------------ people and changes (batch 6)
  const PROGRESS_TONE = { 已提交: "new", 待原负责人审批: "go", 待新负责人审批: "go", 待人力负责人审批: "go", 待办理账号: "warn", 已完成: "ok", 驳回: "stop" };
  const ptag = (s) => el("span", { class: `tag t-${PROGRESS_TONE[s] || "wait"}` }, s || "—");
  const PERSON_TONE = { 在职: "ok", 休假: "warn", 离任: "stop", 已开通: "ok", 待开通: "warn", 已停用: "stop" };
  const stag = (s) => (s ? el("span", { class: `tag t-${PERSON_TONE[s] || "wait"}` }, s) : el("span", { class: "muted" }, "—"));

  function changeSummary(c) {
    const what = c.ChangeType === "调岗" ? `调到 ${c.ToDept} ${c.ToRole}` : c.ChangeType === "兼任" ? `兼任 ${c.ToDept} ${c.ToRole}`
      : c.ChangeType === "结束兼任" ? `结束兼任 ${c.FromDept}`
      : c.ChangeType === "续约" ? `续约到 ${day(c.NewTermEnd)}` : c.ChangeType === "新任负责人" ? `任 ${c.FromDept} 负责人${c.ToRole ? "（" + c.ToRole + "）" : ""}` : c.ChangeType;
    return `${what}，${day(c.EffectiveDate)} 生效`;
  }

  function decideBox(c) {
    const note = el("input", { placeholder: "意见说明（可不填）", maxlength: 1000 });
    const m = el("span", { class: "msg", role: "status" });
    const go = (opinion, btn) => async () => {
      btn.disabled = true;
      try { const r = await api(`/v1/changes/${c.id}/decision`, { method: "POST", body: { opinion, note: note.value } }); m.textContent = `已提交，进度：${r.progress}`; m.className = "msg ok"; setTimeout(() => route({ quiet: true }), 900); }
      catch (e) { m.textContent = e.message; m.className = "msg bad"; btn.disabled = false; }
    };
    const y = el("button", { class: "btn primary small" }, "同意"); y.addEventListener("click", go("同意", y));
    const n = el("button", { class: "btn small" }, "不同意"); n.addEventListener("click", go("不同意", n));
    return el("div", { class: "actions" }, note, y, n, m);
  }

  function changeItem(c, withPerson) {
    return el("div", { class: "round" },
      el("p", { class: "statusbar" }, withPerson ? el("a", { href: `#/people/${c.personId}` }, c.personName || "（未知）") : null, el("b", {}, c.ChangeType), ptag(c.Progress)),
      el("p", { class: "muted small" }, changeSummary(c), c.Reason ? `。原因：${c.Reason}` : ""),
      c.mine ? decideBox(c) : null,
      c.OpLog ? el("details", {}, el("summary", {}, "办理记录"), logList(c.OpLog)) : null);
  }

  async function people(params) {
    loading();
    const [{ people: list }, { changes }] = await Promise.all([api("/v1/people"), api("/v1/changes")]);
    const all = params.get("all") === "1"; const q = (params.get("q") || "").trim(); const ql = q.toLowerCase();
    const hay = (p) => [p.name, p.WorkAccount, p.Department, p.netId, p.legal?.zh, `${p.legal?.given || ""} ${p.legal?.family || ""}`];
    const shown = list.filter((p) => (all || p.PersonStatus !== "离任") && (!q || hay(p).some((x) => String(x || "").toLowerCase().includes(ql))));
    // A 超级管理员 outside HR gets the records filed for 管理层 positions: only they confirm those (12-22).
    const filed = list.filter((p) => p.unconfirmed && p.PersonStatus !== "离任" && (ME.hrPeople || (ME.isOrgAdmin && p.RoleType === "管理层")));
    const fixes = ME.hrPeople ? list.filter((p) => p.nameFix) : [];
    const nm = el("span", { class: "msg", role: "status" });
    const netBtn = el("button", { class: "btn small", type: "button", onclick: async () => {
      netBtn.disabled = true;
      try {
        const r = await api("/v1/people/netids", { method: "POST", body: {} });
        nm.textContent = `发了 ${r.made} 个 NetID。${r.missing ? `${r.missing} 人还没有英文姓名，填好后再补发。` : ""}${r.failed ? `${r.failed} 个没发成，请再点一次。` : ""}`;
        nm.className = "msg ok"; setTimeout(() => route({ quiet: true }), 1500);
      } catch (e) { nm.textContent = e.message; nm.className = "msg bad"; netBtn.disabled = false; }
    } }, "补发 NetID");
    const mine = changes.filter((c) => c.mine);
    const open = changes.filter((c) => !c.mine && !["已完成", "驳回"].includes(c.Progress));
    const t = today(); const soon = new Date(Date.now() + 30 * 864e5).toLocaleDateString("sv-SE");
    const nav = (k, v) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); location.hash = `#/people${p.toString() ? "?" + p : ""}`; };
    setCount("people", mine.length + filed.length + fixes.length);
    const recRow = (p, what) => el("li", {}, el("div", { class: "l1" }, el("a", { href: `#/people/${p.id}` }, p.name || "（未填）"), p.netId ? el("span", { class: "sub2" }, p.netId) : null),
      el("div", { class: "l2" }, what));
    show(
      head(ME.hrPeople || ME.hrRoster ? "人员" : "我部门的人员", el("span", { class: "count" }, String(shown.length))),
      !(ME.hrPeople || ME.hrRoster) && ME.headOf?.length ? el("p", { class: "sub" }, ME.headOf.join("、")) : ME.hrRoster && !ME.hrPeople ? el("p", { class: "sub" }, "人员名册（只读，不含私人联系方式）") : null,
      filed.length || fixes.length ? el("section", { class: "card accent" }, h2c("档案待处理", filed.length + fixes.length),
        el("ul", { class: "rows" },
          filed.map((p) => recRow(p, `本人在工作台建档，待确认 · ${[p.Department, p.Role, p.WorkAccount].filter(Boolean).join(" · ")}`)),
          fixes.map((p) => recRow(p, `申请更正法定姓名 · ${fmtTime(p.nameFix.at)}`)))) : null,
      mine.length ? el("section", { class: "card accent" }, h2c("待我审批", mine.length), mine.map((c) => changeItem(c, true))) : null,
      open.length ? el("section", { class: "card" }, h2c("办理中的人员变动", open.length), open.map((c) => changeItem(c, true))) : null,
      el("section", { class: "card" },
        el("div", { class: "filters" },
          el("label", {}, "搜索", el("input", { type: "search", value: q, placeholder: "姓名、NetID、账号或部门", onchange: (e) => nav("q", e.target.value.trim()) })),
          ME.hrPeople ? el("label", { class: "check" }, el("input", { type: "checkbox", checked: all, onchange: (e) => nav("all", e.target.checked ? "1" : "") }), el("span", {}, "包括已离任")) : null,
          ME.hrPeople ? el("div", { class: "actions" }, netBtn, nm) : null),
        shown.length ? tbl([["姓名", "id"], ["部门"], ["岗位"], ["人员类型", null, true], ["签约实体", null, true], ["任期结束", "date", true], ["账号", null, true], ["状态", "st"]],
          shown.map((p) => {
            const te = day(p.TermEnd);
            const sub = [p.netId, p.WorkAccount].filter(Boolean).join(" · ");
            return { href: `#/people/${p.id}`, cells: [[el("a", { href: `#/people/${p.id}` }, p.name || "（未填）"), sub ? el("span", { class: "sub2" }, sub) : null],
              p.Department || "—", p.Role || "—", p.PersonType || "—", p.Entity || "—",
              te ? el("span", { class: te < t ? "due over" : te <= soon ? "due today" : "" }, te) : "—", stag(p.AccountStatus), p.unconfirmed ? el("span", { class: "tag t-warn" }, "待确认") : stag(p.PersonStatus)] };
          }))
          : empty("没有符合条件的人员。", q || all ? [" ", el("a", { href: "#/people" }, "清除筛选")] : null)));
  }

  // ------------------------------------------------------------ 本人建档、法定姓名、NetID (12-18)
  const choose = (list, value, first = "请选择") => el("select", {}, first ? el("option", { value: "" }, first) : null,
    list.map((x) => { const [v, t] = Array.isArray(x) ? x : [x, x]; return el("option", { value: v, selected: String(v) === String(value || "") }, t); }));
  const errText = (e) => e.message + (e.fields?.length ? `（${e.fields.map((f) => FIELD_ZH[f] || f).join("、")}）` : "");
  const postThen = (btn, m, path, body, ok) => async () => {
    btn.disabled = true;
    try { const r = await api(path, { method: "POST", body: body() }); m.textContent = typeof ok === "function" ? ok(r) : ok; m.className = "msg ok"; setTimeout(() => route({ quiet: true }), 900); }
    catch (e) { m.textContent = errText(e); m.className = "msg bad"; btn.disabled = false; }
  };
  // A <select> of a unit's roles in 岗位清单 (12-18); refill(unitId) when the unit changes.
  function roleSelect(opts, unitId, current, blank = "请选择") {
    const s = el("select", {});
    s.refill = (id, keep = s.value, blankText = blank) => {
      s.unit = id; s.blankText = blankText;
      const list = (opts.roles || {})[id] || [];
      fill(s, el("option", { value: "" }, !id ? "先选部门" : list.length ? blankText : "这个部门还没有岗位"), list.map((r) => el("option", { value: r.id }, r.name)));
      const byName = list.find((r) => r.name === keep);
      s.value = list.some((r) => r.id === keep) ? keep : byName ? byName.id : (list.length === 1 && blankText === "请选择" ? list[0].id : "");
    };
    s.refill(unitId, current);
    followRoles(opts, s, () => { const was = s.value; s.refill(s.unit, was, s.blankText); if (s.value !== was) s.dispatchEvent(new Event("change")); });
    return s;
  }
  const legalLine = (x) => [x.zh, `${x.given || ""} ${x.family || ""}`.trim()].filter(Boolean).join(" / ") || "（空）";

  // A record the person filed themselves: HR sets entity, type, department and role as confirmed, dates; or declines it.
  function confirmCard(p, opts) {
    const ch = opts.choices;
    const entity = choose(ch.entity, p.Entity); const type = choose(ch.personType, p.PersonType);
    const role = roleSelect(opts, p.deptId, p.RoleId || p.Role);
    const dept = choose((opts.departments || []).map((x) => [x.id, x.name]), p.deptId);
    // 「同时登记为本单位负责人」: shown for a 负责人-type role; ticked when the unit has no head yet. A unit with another head
    // keeps it (换人 is a 新任负责人 change).
    const headBox = el("input", { type: "checkbox" }); const headHint = el("small", {});
    const headRow = el("label", { class: "check wide" }, headBox, el("span", {}, "同时登记为本单位负责人"), headHint);
    const mgmtHint = el("p", { class: "note", hidden: true }, ME.isOrgAdmin
      ? "这是「管理层」岗位。确认后系统自动给「管理层成员」（只读）和对应的审批权，并发邮件告诉各位超级管理员；不签《负责人入职协议》。"
      : "这是「管理层」岗位，要由超级管理员确认。");
    const syncHead = () => {
      const u = (opts.departments || []).find((x) => x.id === dept.value);
      const r = ((opts.roles || {})[dept.value] || []).find((x) => x.id === role.value);
      const cur = String(u?.head?.email || "").toLowerCase(); const me = String(p.WorkAccount || "").toLowerCase();
      mgmtHint.hidden = r?.kind !== "管理层";
      headRow.hidden = !(r && r.kind === "负责人" && u);
      if (headRow.hidden) { headBox.checked = false; return; }
      headBox.disabled = !!cur; headBox.checked = !cur;
      headHint.textContent = cur === me ? `ta 已经是「${u.name}」的负责人。`
        : cur ? `「${u.name}」已有负责人 ${u.head.name || u.head.email}。要换人，确认档案后走人员变动「新任负责人」。`
        : `勾上后 ta 写进部门表，成为「${u.name}」的负责人：审批本单位的人员变动、提议单位协理，显示在组织架构里。岗位只管单位里的一块（比如某个团队负责人）的，请取消勾选。`;
    };
    dept.addEventListener("change", () => { role.refill(dept.value); syncHead(); });
    role.addEventListener("change", syncHead);
    syncHead();
    const start = el("input", { type: "date", value: day(p.StartDate) || today() }); const prob = choose(ch.probation, p.ProbationTerm, "不设考核期");
    const term = el("input", { type: "date", value: day(p.TermEnd) }); const note = el("input", { maxlength: 500, placeholder: "不予确认时写明原因" });
    const m = el("p", { class: "msg", role: "status" });
    const ok = el("button", { class: "btn primary", type: "button" }, "确认档案");
    ok.addEventListener("click", postThen(ok, m, `/v1/people/${p.id}/confirm`, () => ({ decision: "confirm", entity: entity.value, personType: type.value,
      deptId: dept.value, roleId: role.value, startDate: start.value, probation: prob.value, termEnd: term.value, makeHead: !headRow.hidden && !headBox.disabled && headBox.checked }),
      (r) => (r.head ? "已确认，并登记为本单位负责人。账号会在几分钟内加进部门 Team。" : "已确认。账号会在几分钟内加进部门 Team。")
        + (r.lead?.state === "已发" ? "《负责人入职协议》的签署链接已发给本人。" : r.lead?.state === "待发" ? `《负责人入职协议》暂未发出：${r.lead.errorText || r.lead.error}，见「协议」。` : "")));
    const no = el("button", { class: "btn danger", type: "button" }, "不予确认");
    no.addEventListener("click", (e) => { if (!note.value.trim()) { m.textContent = "不予确认要写明原因。"; m.className = "msg bad"; return; } if (confirm("不予确认后，本人会看到「没有通过确认」，不能再自己建档。继续？")) postThen(no, m, `/v1/people/${p.id}/confirm`, () => ({ decision: "reject", note: note.value }), "已标记为不予确认。")(e); });
    return el("section", { class: "card accent" }, el("h2", {}, "本人建档，待确认"),
      el("p", { class: "muted small" }, `${p.name} 用 ${p.WorkAccount || "工作账号"} 在工作台自己建了档案。部门和岗位是本人填的，请核对；签约实体、人员类型和任期由人力填写。确认后进入名册，加入部门 Team，可以开证明。`),
      el("div", { class: "form" }, el("label", {}, "签约实体", entity), el("label", {}, "人员类型", type), el("label", {}, "部门", dept),
        el("label", {}, "岗位", role, el("small", {}, "从部门的岗位清单里选，岗位类型跟着岗位。没有合适的，", el("a", { href: "#/roles" }, "先去岗位清单添加"), "。")), headRow, mgmtHint, el("label", {}, "开始日期", start), el("label", {}, "考核期", prob), el("label", {}, "任期结束（可不填）", term),
        el("label", { class: "wide" }, "不予确认的原因", note)),
      el("div", { class: "actions" }, ok, no, m));
  }

  function nameFixCard(p) {
    const fx = p.nameFix; const cur = p.legal || {};
    const to = { zh: fx.zh || cur.zh, given: fx.given || cur.given, family: fx.family || cur.family };
    const note = el("input", { maxlength: 300, placeholder: "不同意时写明原因，本人会看到" });
    const m = el("p", { class: "msg", role: "status" });
    const y = el("button", { class: "btn primary small", type: "button" }, "同意并更正");
    y.addEventListener("click", postThen(y, m, `/v1/people/${p.id}/name-fix`, () => ({ decision: "approve" }), "已更正。NetID 不变。"));
    const n = el("button", { class: "btn small", type: "button" }, "不同意");
    n.addEventListener("click", postThen(n, m, `/v1/people/${p.id}/name-fix`, () => ({ decision: "decline", note: note.value }), "已回复本人。"));
    return el("section", { class: "card accent" }, el("h2", {}, "姓名更正申请"),
      kv([["现在", legalLine(cur)], ["申请改为", legalLine(to)], ["原因", fx.reason], ["提交时间", fmtTime(fx.at)]]),
      el("p", { class: "muted small" }, "请核对证件后再同意。同意后证明和协议都用新的姓名，NetID 不变。"),
      el("div", { class: "actions" }, note, y, n, m));
  }

  function identityCard(p) {
    const l = p.legal || {};
    const facts = kv([["中文法定姓名", l.zh], ["英文名", l.given], ["英文姓", l.family], ["NetID", p.netId ? el("b", {}, p.netId) : "填好英文名和英文姓后生成"],
      ["建档方式", p.RecordSource || "人力建档"]], "cols2");
    if (!ME.hrPeople) return el("section", { class: "card" }, el("h2", {}, "法定姓名和 NetID"), facts);
    const zh = el("input", { maxlength: 40, value: l.zh || "" }); const given = el("input", { maxlength: 60, value: l.given || "" });
    const family = el("input", { maxlength: 60, value: l.family || "" }); const reason = el("input", { maxlength: 300, placeholder: "例如：本人提供了护照，拼写有误" });
    const m = el("p", { class: "msg", role: "status" });
    const b = el("button", { class: "btn primary small", type: "button" }, "保存");
    b.addEventListener("click", postThen(b, m, `/v1/people/${p.id}/names`, () => ({ legalNameZh: zh.value, givenNameEn: given.value, familyNameEn: family.value, reason: reason.value }),
      (r) => (r.netId && !p.netId ? `已保存，NetID ${r.netId}。` : "已保存。NetID 不变。")));
    return el("section", { class: "card" }, el("h2", {}, "法定姓名和 NetID"), facts,
      el("details", {}, el("summary", {}, "修改法定姓名"),
        el("div", { class: "form" }, el("label", { class: "wide" }, "中文法定姓名", zh), el("label", {}, "英文名（Given name）", given), el("label", {}, "英文姓（Family name）", family),
          el("label", { class: "wide" }, "修改原因（记入操作记录）", reason)),
        el("div", { class: "actions" }, b, m)),
      el("p", { class: "muted small" }, "本人只能填一次空着的姓名；改错的要在这里改，或由本人在工作台申请更正。证明用法定姓名，NetID 一旦生成不再改变。"));
  }

  async function personDetail(id) {
    loading();
    const [d, opts] = await Promise.all([api(`/v1/people/${encodeURIComponent(id)}`), getOptions()]);
    const p = d.person;
    let form = null;
    if (d.can.change && p.PersonStatus !== "离任" && !p.unconfirmed) {
      const m = el("p", { class: "msg", role: "status" });
      const conc = p.concurrent || [];
      // A concurrent department's head may only end that concurrency; 结束兼任 only when there is one.
      const types = opts.choices.changeType.filter((x) => (d.can.allTypes || x === "结束兼任") && (x !== "结束兼任" || conc.length));
      const type = el("select", {}, el("option", { value: "" }, "请选择"), types.map((x) => el("option", { value: x }, x)));
      const eff = el("input", { type: "date", value: t0() });
      const deptOpt = (list) => [el("option", { value: "" }, "请选择"), ...list.map((x) => el("option", { value: x.id }, x.name))];
      const dept = el("select", {}, deptOpt(opts.departments || []));
      const role = roleSelect(opts, "", "");
      const term = el("input", { type: "date", min: t0() });
      const reason = el("textarea", { rows: 3, maxlength: 2000 });
      const fDept = el("label", {}, "新部门", dept); const fRole = el("label", {}, "新岗位", role); const fTerm = el("label", {}, "新任期结束日期", term);
      const sync = () => {
        const v = type.value;
        const list = v === "结束兼任" ? conc : v === "兼任" ? (opts.departments || []).filter((x) => x.id !== p.deptId && !conc.some((c) => c.id === x.id)) : (opts.departments || []);
        const keep = dept.value; dept.replaceChildren(...deptOpt(list)); dept.value = list.some((x) => x.id === keep) ? keep : "";
        fDept.firstChild.textContent = v === "结束兼任" ? "结束哪个部门的兼任" : "新部门";
        fDept.hidden = !["调岗", "兼任", "结束兼任"].includes(v); fRole.hidden = !["调岗", "兼任", "新任负责人"].includes(v); fTerm.hidden = v !== "续约";
        fRole.firstChild.textContent = v === "新任负责人" ? "改成哪个岗位（可不改）" : "新岗位";
        // 调岗 / 兼任: a role of the new unit. 新任负责人: optionally a role of the person's own unit.
        if (v === "新任负责人") role.refill(p.deptId, "", "不改岗位"); else role.refill(v === "调岗" || v === "兼任" ? dept.value : "", "");
      };
      type.addEventListener("change", sync); sync();
      dept.addEventListener("change", () => { if (type.value === "调岗" || type.value === "兼任") role.refill(dept.value, ""); });
      const b = el("button", { class: "btn primary", onclick: async () => {
        b.disabled = true;
        try {
          const r = await api(`/v1/people/${p.id}/changes`, { method: "POST", body: { type: type.value, effectiveDate: eff.value, toDeptId: dept.value, toRoleId: role.value, newTermEnd: term.value, reason: reason.value } });
          m.textContent = `已发起，进度：${r.progress}`; m.className = "msg ok"; setTimeout(() => route({ quiet: true }), 900);
        } catch (e) { m.textContent = e.message + (e.fields.length ? `（${e.fields.map((f) => FIELD_ZH[f] || f).join("、")}）` : ""); m.className = "msg bad"; b.disabled = false; }
      } }, "发起");
      form = el("section", { class: "card" }, el("h2", {}, "发起人员变动"),
        el("div", { class: "form" }, el("label", {}, "变动类型", type), el("label", {}, "生效日期", eff, el("small", {}, "离任和清退：这一天系统自动停号或删除访客。")),
          fDept, fRole, fTerm, el("label", { class: "wide" }, "原因", reason)),
        el("p", { class: "muted small" }, "审批顺序：原部门负责人 → 新部门负责人（调岗、兼任到别的部门时）→ 人力负责人。结束兼任：兼任部门负责人 → 人力负责人。批准后，部门 Team 自动跟着换。"),
        el("div", { class: "actions" }, b, m));
    }
    show(
      el("p", { class: "crumb" }, el("a", { href: "#/people" }, "人员"), " / ", p.name),
      head(p.name || "（未填）", p.unconfirmed ? el("span", { class: "tag t-warn" }, "待确认") : stag(p.PersonStatus)),
      el("p", { class: "sub" }, [p.netId, p.Department, p.Role, p.WorkAccount].filter(Boolean).join(" · ") || "—"),
      el("div", { class: "grid2" },
        stack(
          p.unconfirmed && (d.can.confirm ?? ME.hrPeople) ? confirmCard(p, opts) : null,
          ME.hrPeople && p.nameFix ? nameFixCard(p) : null,
          identityCard(p),
          el("section", { class: "card" }, el("h2", {}, "任职"), kv([["部门", p.Department], ["兼任部门", (p.concurrent || []).map((x) => x.name).join("、")], ["岗位", p.Role], ["岗位类型", p.RoleType], ["人员类型", p.PersonType],
            ["签约实体", p.Entity], ["入职日期", day(p.StartDate)], ["考核期", p.ProbationTerm], ["任期结束", day(p.TermEnd)], ["人力跟进人", who(p.HRLead)]], "cols2")),
          el("section", { class: "card" }, el("h2", {}, "账号", p.AccountStatus ? stag(p.AccountStatus) : null), kv([["工作账号", p.WorkAccount], ["账号方式", p.AccountMode], ["所在租户", p.AccountTenant],
            ["停用日期", day(p.DisabledOn)], ["许可已收回", p.AccountStatus === "已停用" ? yes(p.LicenseRemoved) : ""]], "cols2"),
            p.AccountError ? el("p", { class: "note bad" }, p.AccountError) : null),
          ME.hrPeople ? el("section", { class: "card" }, el("h2", {}, "联系方式"), kv([["常用名", p.PreferredName], ["私人邮箱", p.PersonalEmail], ["电话", p.Phone], ["微信", p.WeChat], ["常驻地", p.Location],
            ["紧急联系人", p.EmergencyContact], ["本人上次更新", p.ContactUpdated ? fmtTime(p.ContactUpdated) : ""], ["来源申请", p.SourceApp]], "cols2"),
            el("p", { class: "muted small" }, "电话、微信、常驻地、紧急联系人和私人邮箱由本人在工作台（awdpi.org/desk/）更新。")) : null,
          form),
        el("aside", { class: "stack" },
          el("section", { class: "card" }, h2c("人员变动", d.changes.length), d.changes.length ? d.changes.map((c) => changeItem({ ...c, mine: false }, false)) : empty("没有人员变动记录。")),
          ME.hrPeople && !p.unconfirmed ? agreementCard(p) : null,
          ME.hrPeople && !p.unconfirmed ? certCard(p) : null,
          p.OpLog ? el("section", { class: "card" }, el("h2", {}, "操作记录"), logList(p.OpLog)) : null)));
  }
  const t0 = today;

  // 协议 (12-20): the person's signed agreements (from their application and 补签), and the lead agreement 《负责人入职协议》
  // for someone who became a head after joining: sent automatically when a 新任负责人 change is approved or a 负责人-type
  // record is confirmed; HR sends, resends (other dates) or cancels it here.
  const SIGN_TONE = { 待发: "warn", 已发: "go", 已签: "ok", 已过期: "bad", 已取消: "stop" };
  function agreementCard(p) {
    const box = el("section", { class: "card" }, el("h2", {}, "协议"), el("span", { class: "sk sk-sub" }));
    const g = p.signing;
    const m = el("p", { class: "msg", role: "status" });
    const lead = () => {
      if (!g && p.RoleType !== "负责人") return null;
      const rows = g ? [
        ["状态", el("span", { class: `tag t-${SIGN_TONE[g.state] || "wait"}` }, g.state)],
        ["职务", [g.unit, g.role].filter(Boolean).join(" ")], ["任期", g.start ? `${g.start} 至 ${g.end}` : ""], ["原因", g.reason],
        ["发到", g.state === "已发" || g.state === "已签" ? g.email : ""], ["签署截止", g.state === "已发" ? fmtTime(g.due) : ""],
        ["本人打开", g.state === "已发" && g.openedAt ? fmtTime(g.openedAt) : ""], ["已提醒", g.state === "已发" && g.remindedAt ? fmtTime(g.remindedAt) : ""],
        ["签署时间", g.signedAt ? fmtTime(g.signedAt) : ""], ["PDF", g.state === "已签" ? (g.mailedAt ? `${fmtTime(g.mailedAt)} 已发到本人邮箱` : "正在生成，几分钟内发出") : ""],
        ["编号", g.no],
      ] : [];
      const note = !g ? "岗位类型是负责人，还没有通过系统补签《负责人入职协议》（招聘时作为负责人录用的人，已在录用时签过）。"
        : g.state === "待发" ? `暂未发出：${g.error}。系统每 6 小时自动重试；问题解决后也可以直接点「发送」。`
        : g.state === "已过期" ? "本人没在期限内签署。需要的话重发签署链接。" : "";
      const open = p.PersonStatus !== "离任";
      const start = el("input", { type: "date", value: g?.start && g.state !== "已签" ? g.start : t0() });
      const end = el("input", { type: "date", value: g?.end && g.state !== "已签" ? g.end : "" });
      const label = !g || g.state === "已取消" ? "发送签署链接" : g.state === "已签" ? "再签一份" : g.state === "待发" ? "发送" : "重发签署链接";
      const send = el("button", { class: "btn primary small", type: "button", onclick: async () => {
        if (g?.state === "已签" && !confirm("此人已签过《负责人入职协议》。再发一份新的签署链接？")) return;
        if (g?.state === "已发" && !confirm("重发后，之前那封邮件里的链接失效。继续？")) return;
        send.disabled = true;
        try {
          const r = await api(`/v1/people/${p.id}/signing`, { method: "POST", body: { action: "send", start: start.value, end: end.value } });
          m.textContent = r.state === "已发" ? "已发出签署链接。" : `暂未发出：${r.errorText || r.error}`; m.className = `msg ${r.state === "已发" ? "ok" : "bad"}`;
          setTimeout(() => route({ quiet: true }), 1200);
        } catch (e) { m.textContent = errText(e); m.className = "msg bad"; send.disabled = false; }
      } }, label);
      const cancel = g && ["待发", "已发", "已过期"].includes(g.state) ? el("button", { class: "btn small danger", type: "button", onclick: async (e) => {
        if (!confirm("取消这次补签？签署链接会失效，系统也不再自动重试。")) return;
        e.currentTarget.disabled = true;
        try { await api(`/v1/people/${p.id}/signing`, { method: "POST", body: { action: "cancel" } }); route({ quiet: true }); } catch (er) { m.textContent = errText(er); m.className = "msg bad"; }
      } }, "取消") : null;
      return el("div", { class: "stack" },
        el("h3", {}, "《负责人入职协议》补签"),
        rows.length ? kv(rows, "cols2") : null,
        note ? el("p", { class: `note${g?.state === "待发" || g?.state === "已过期" ? " bad" : ""}` }, note) : null,
        open ? el("div", { class: "form" }, el("label", {}, "任期开始", start), el("label", {}, "任期结束", end, el("small", {}, "空着：开始日期起一年。"))) : null,
        open ? el("div", { class: "actions" }, send, cancel, m) : null);
    };
    const load = async () => {
      try {
        const r = await api(`/v1/people/${p.id}/agreements`);
        const pdf = r.files.filter((f) => /\.pdf$/i.test(f.name));
        const shown = pdf.length ? pdf : r.files;
        box.replaceChildren(h2c("协议", shown.length),
          shown.length ? el("ul", { class: "rows" }, shown.map((f) => el("li", {},
            el("div", { class: "l1" }, el("b", {}, f.type || f.name)), el("div", { class: "l2" }, [f.signedAt ? `${fmtTime(f.signedAt)} 签署` : "", f.version, f.method].filter(Boolean).join(" · ")),
            el("div", { class: "actions" }, fileButton("打开", `/v1/people/${p.id}/agreements/${f.id}`, "small"))))) : empty("系统里还没有此人签署的协议。"),
          lead());
      } catch (er) { box.replaceChildren(el("h2", {}, "协议"), el("p", { class: "msg bad" }, er.message), lead()); }
    };
    load();
    return box;
  }

  // 在任证明 / 志愿服务证明 (workbench, 12-17): HR can also issue them for people who have left, and withdraw one.
  function certCard(p) {
    const box = el("section", { class: "card" }, el("h2", {}, "证明"), el("span", { class: "sk sk-sub" }));
    const m = el("p", { class: "msg", role: "status" });
    const issue = (type) => el("button", { class: "btn small", type: "button", onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { openFile(await api(`/v1/people/${p.id}/certificates`, { method: "POST", body: { type } })); m.textContent = "已开具。"; m.className = "msg ok"; setTimeout(load, 600); }
      catch (er) { m.textContent = er.message; m.className = "msg bad"; } finally { b.disabled = false; }
    } }, `开${type}`);
    const load = async () => {
      try {
        const r = await api(`/v1/people/${p.id}/certificates`);
        box.replaceChildren(h2c("证明", r.certificates.length),
          r.certificates.length ? el("ul", { class: "rows" }, r.certificates.map((c) => el("li", {},
            el("div", { class: "l1" }, el("span", { class: "num" }, c.number), el("span", { class: `tag t-${c.status === "有效" ? "ok" : "stop"}` }, c.status === "有效" ? "有效" : "已作废")),
            el("div", { class: "l2" }, [c.type, day(c.issuedOn), c.issuedBy].filter(Boolean).join(" · ")),
            c.status === "有效" ? el("div", { class: "actions" }, fileButton("打开", `/v1/desk/certificates/${c.id}`, "small"), el("button", { class: "btn small danger", type: "button", onclick: async (e) => {
              if (!confirm(`作废 ${c.number}？作废后官网核验会显示「已作废」。`)) return;
              e.currentTarget.disabled = true;
              try { await api(`/v1/certificates/${c.id}/void`, { method: "POST", body: {} }); load(); } catch (er) { alert(er.message); }
            } }, "作废")) : null))) : empty("还没有开过证明。"),
          el("div", { class: "actions" }, p.PersonStatus !== "离任" ? issue("在任证明") : null, issue("志愿服务证明"), m),
          el("p", { class: "muted small" }, "本人也可以在工作台「我的」里自己开。证明内容取自人员档案；措辞可在协议模板库放「证明-在任证明.md」「证明-志愿服务证明.md」修改。"));
      } catch (er) { box.replaceChildren(el("h2", {}, "证明"), el("p", { class: "msg bad" }, er.message)); }
    };
    load();
    return box;
  }

  // ------------------------------------------------------------ 岗位清单 (12-18)
  // Every unit's roles. HR changes them here (organisation admins in the workbench's 组织架构); a unit's head proposes.
  let ROLES_SEL = null; let ROLES_Q = ""; let ROLES_EMPTY = false;
  async function rolesPage() {
    const data = await api("/v1/roles");
    const h = { el, api, refresh: () => route({ quiet: true }), me: ME.email };
    const byId = new Map(data.units.map((u) => [u.id, u]));
    const kids = new Map();
    for (const u of data.units.filter((x) => x.active)) { const k = byId.has(u.parentId) ? u.parentId : ""; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(u); }
    const order = [];
    const walk = (u, d) => { order.push([u, d]); (kids.get(u.id) || []).forEach((k) => walk(k, d + 1)); };
    (kids.get("") || []).forEach((u) => walk(u, 0));
    const inUse = (id) => data.roles.filter((r) => r.deptId === id && r.status === "启用").length;
    const asks = AWDPIRoles.waiting(data);
    const waitingIn = new Set(asks.map((x) => x.role.deptId));
    setCount("roles", roleAsks(data));
    if (!byId.has(ROLES_SEL)) ROLES_SEL = asks[0]?.role.deptId || order[0]?.[0].id || null;

    const listBox = el("div", { class: "unit-list", role: "list" });
    const panel = el("div", { class: "stack" });
    const search = el("input", { type: "search", placeholder: "找单位", value: ROLES_Q, "aria-label": "找单位" });
    const emptyOnly = el("input", { type: "checkbox", checked: ROLES_EMPTY });
    const pick = (id) => {
      ROLES_SEL = id; drawList(); drawPanel();
      const top = panel.getBoundingClientRect().top;
      if (top < 0 || top > innerHeight * 0.6) panel.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    };
    const drawList = () => {
      const q = ROLES_Q.toLowerCase();
      const rows = order.filter(([u]) => (!q || u.label.toLowerCase().includes(q)) && (!ROLES_EMPTY || !inUse(u.id)));
      listBox.replaceChildren(...(rows.length ? rows.map(([u, d]) => el("button", {
        type: "button", role: "listitem", class: `unit d${q ? 0 : Math.min(d, 3)}${u.id === ROLES_SEL ? " on" : ""}`, "aria-current": u.id === ROLES_SEL ? "true" : null, onclick: () => pick(u.id),
      }, el("span", { class: "nm" }, q ? u.label : u.name), waitingIn.has(u.id) ? el("span", { class: "tag t-warn" }, "待确认") : null,
      el("span", { class: inUse(u.id) ? "n" : "n none" }, inUse(u.id) ? `${inUse(u.id)} 个岗位` : "无岗位"))) : [el("p", { class: "muted small" }, "没有找到。")]));
    };
    const drawPanel = () => {
      const u = byId.get(ROLES_SEL);
      if (!u) { panel.replaceChildren(card(null, empty("选一个单位。"))); return; }
      panel.replaceChildren(el("section", { class: "card" }, el("h2", {}, u.label, el("span", { class: "tag t-stop" }, u.kind)), AWDPIRoles.block(h, data, u.id)));
    };
    search.addEventListener("input", () => { ROLES_Q = search.value.trim(); drawList(); });
    emptyOnly.addEventListener("change", () => { ROLES_EMPTY = emptyOnly.checked; drawList(); });
    drawList(); drawPanel();
    const total = data.roles.filter((r) => r.status === "启用").length;
    const noRoles = order.filter(([u]) => !inUse(u.id)).length;
    show(
      head("岗位清单", el("span", { class: "count" }, String(total))),
      el("p", { class: "sub" }, `每个单位有哪些岗位。本人建档、确认档案、人员变动和发布招聘岗位时，岗位都只能从这里选。${noRoles ? `还有 ${noRoles} 个单位没有岗位。` : ""}`),
      asks.length ? el("section", { class: "card accent" }, el("h2", {}, data.can.edit ? "等你确认的提议" : "你的提议", el("span", { class: "count" }, String(asks.length))),
        el("ul", { class: "rows" }, asks.map((x) => el("li", {}, el("div", { class: "l1" }, el("span", {}, x.what), el("button", { class: "btn small", type: "button", onclick: () => pick(x.role.deptId) }, "查看")),
          el("div", { class: "l2" }, x.unit?.label || ""))))) : null,
      el("div", { class: "roles-page" },
        el("section", { class: "card unit-card", "aria-label": "单位" }, el("div", { class: "unit-tools" }, search, el("label", { class: "check" }, emptyOnly, el("span", {}, "只看还没有岗位的单位"))), listBox),
        panel));
  }

  // ------------------------------------------------------------ sidebar and phone menu
  // key, link, label, icon, who sees it
  const NAV = [
    ["home", "#/", "首页", "home", () => ME.isHR || ME.isAssessor],
    ["jobs", "#/jobs", "招聘", "jobs", () => ME.isHR || ME.isAssessor],
    ["apps", "#/apps", "申请", "apps", () => ME.isHR || ME.isAssessor],
    ["people", "#/people", "人员", "people", () => ME.hrPeople || ME.hrRoster || ME.isHead],
    ["roles", "#/roles", "岗位清单", "roles", () => ME.hrAll || ME.isHR || ME.isHead],
  ];
  const PAGE_DATA = {
    home: ["/v1/jobs", "/v1/applications"], jobs: ["/v1/jobs"], apps: ["/v1/jobs", "/v1/applications", "/v1/options"], people: ["/v1/people", "/v1/changes"],
    roles: ["/v1/roles"],
  };
  const navEl = document.getElementById("nav");
  const COUNTS = {};
  function drawNav() {
    const items = NAV.filter((n) => n[4]());
    navEl.replaceChildren(
      el("div", { class: "nav-group" }, items.map(([key, href, label, ic]) => el("a", { href, "data-nav": key }, icon(ic), el("span", {}, label), COUNTS[key] ? el("span", { class: "n" }, String(COUNTS[key])) : null))),
      el("div", { class: "nav-group" }, el("p", {}, "其他"), el("a", { href: "/desk/" }, icon("desk"), el("span", {}, "工作台"), el("span", { class: "ext" }, icon("out")))));
    navEl.hidden = false;
  }
  // Role proposals I can confirm (HR, admins); a head's own proposals wait on someone else, so they don't count.
  const roleAsks = (data) => (data.can?.edit ? AWDPIRoles.waiting(data).length : 0);
  // Counts that need action: overdue and due-today applications, changes waiting for my approval, role proposals to confirm.
  function setCount(key, n) {
    if (COUNTS[key] === n) return;
    COUNTS[key] = n;
    if (!navEl.hidden) { drawNav(); setNav(CUR); }
  }
  let CUR = "home";
  function setNav(key) {
    CUR = key;
    const item = NAV.find((n) => n[0] === key);
    TITLE = item ? item[2] : "人事工作台";
    navEl.querySelectorAll("a[data-nav]").forEach((a) => {
      a.classList.toggle("on", a.dataset.nav === key);
      if (a.dataset.nav === key) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    document.getElementById("topTitle").textContent = TITLE;
    document.title = `${TITLE} | AWDPI 人事工作台`;
  }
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
  const hover = (e) => { const a = e.target.closest && e.target.closest("a[data-nav]"); if (a && ME) prefetch(PAGE_DATA[a.dataset.nav] || []); };
  navEl.addEventListener("mouseover", hover); navEl.addEventListener("focusin", hover); navEl.addEventListener("touchstart", hover, { passive: true });

  // ------------------------------------------------------------ router
  const homeKey = () => (ME.isHR || ME.isAssessor ? "home" : "people");
  let WARMED = false;
  async function route(opt = {}) {
    const seq = ++SEQ; USED = new Set(); QUIET = !!opt.quiet;
    closeMenu();
    const [path, qs] = (location.hash.slice(1) || "/").split("?");
    const params = new URLSearchParams(qs || "");
    const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
    setNav(parts[0] || homeKey());
    view.className = "page";
    const timer = QUIET ? null : setTimeout(() => { if (seq === SEQ) skeleton(); }, 150);
    try {
      if (!parts.length) await (ME.isHR || ME.isAssessor ? home() : people(params));
      else if (parts[0] === "people" && parts[1]) await personDetail(parts[1]);
      else if (parts[0] === "people") await people(params);
      else if (parts[0] === "jobs" && parts[1] === "new") await jobForm(null);
      else if (parts[0] === "jobs" && parts[1]) await jobForm(parts[1]);
      else if (parts[0] === "jobs") await jobs();
      else if (parts[0] === "apps" && parts[1]) await appDetail(parts[1]);
      else if (parts[0] === "apps") await apps(params);
      else if (parts[0] === "roles") await rolesPage();
      else await home();
      // After the first page, the pages most people open next are read one at a time in the background.
      if (!WARMED) {
        WARMED = true;
        const next = [...(ME.isHR || ME.isAssessor ? ["/v1/jobs", "/v1/applications", "/v1/options"] : []), ...(ME.hrPeople || ME.hrRoster || ME.isHead ? ["/v1/people", "/v1/changes", "/v1/options"] : [])];
        setTimeout(() => warm([...new Set(next)]), 800);
      }
    } catch (e) {
      if (e !== STALE) fail(e);
    } finally { clearTimeout(timer); QUIET = false; }
  }

  async function start() {
    try {
      if (/_ID$|^API_ENDPOINT$/.test(CFG.client) || CFG.api === "API_ENDPOINT") throw new Error("工作台还没有配置好。");
      await handleRedirect();
      await accessToken();
      // The first page's data is read at the same time as who I am.
      const first = (location.hash.slice(1) || "/").split("?")[0].split("/").filter(Boolean)[0] || "home";
      prefetch(PAGE_DATA[first] || []);
      ME = await api("/v1/me");
      const t = store.get();
      document.getElementById("who").replaceChildren(
        el("b", {}, ME.name || t?.name || ""), el("span", {}, ME.isHR || ME.hrPeople || ME.hrRoster ? "人力资源部" : ME.isHead ? "部门负责人" : ME.isAssessor ? "笔试/面试负责人" : ME.email || ""),
        el("div", { class: "who-actions" }, el("button", { class: "btn small text", type: "button", onclick: switchAccount }, "换账号"), el("button", { class: "btn small text", type: "button", onclick: logout }, "退出"),
          window.AWDPI_I18N ? window.AWDPI_I18N.button((to) => api("/v1/desk/me/language", { method: "POST", body: { lang: to } }), "btn small text") : null));
      window.AWDPI_I18N?.names(() => api("/v1/desk/names")).catch(() => {});
      if (!ME.isHR && !ME.isAssessor && !ME.isHead && !ME.hrPeople && !ME.hrRoster) {
        show(head("人事工作台"), card("你还没有可以处理的内容",
          el("p", {}, "已用 ", el("b", {}, ME.email || ""), " 登录。人事工作台给人力资源部、部门负责人和各岗位的笔试/面试负责人使用。"),
          el("p", { class: "muted" }, "如果你应该能看到某个岗位，请联系人力资源部把你设为这个岗位的负责人。"),
          el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: switchAccount }, "换一个账号登录"), el("a", { class: "btn", href: "/desk/" }, "去工作台"))));
        return;
      }
      drawNav();
      // The menu shows waiting role proposals from the start, not only after the role list was opened.
      if (ME.hrAll) api("/v1/roles").then((d) => setCount("roles", roleAsks(d))).catch(() => {});
      window.addEventListener("hashchange", () => route());
      await route();
    } catch (e) {
      show(head("无法登录"), el("section", { class: "card error" }, el("h2", {}, "登录没有完成"), el("p", {}, e.message || String(e)),
        el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: () => { store.clear(); login(); } }, "重新登录"))));
    }
  }
  start();
})();
