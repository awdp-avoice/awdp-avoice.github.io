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
    pool: ["M4 13h4.5l1.5 2.5h4l1.5-2.5H20", "M4 13 6.5 5h11L20 13v6H4v-6Z"],
    alumni: ["M12 4 2.5 8.7 12 13.4l9.5-4.7L12 4Z", "M6.5 11v5c1.6 1.4 3.4 2 5.5 2s3.9-.6 5.5-2v-5", "M21.5 8.9v5.6"],
    people: ["M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z", "M2.5 20c.9-3.3 3.3-5 6.5-5s5.6 1.7 6.5 5", "M15.5 4.3a3.5 3.5 0 0 1 0 6.4", "M18 14.6c1.7.8 2.8 2.6 3.3 5.4"],
    roles: ["M9 6h11", "M9 12h11", "M9 18h11", "M4.5 6h.01", "M4.5 12h.01", "M4.5 18h.01"],
    desk: ["M4 4h7v7H4z", "M13 4h7v7h-7z", "M4 13h7v7H4z", "M13 13h7v7h-7z"],
    out: ["M7 17 17 7", "M8.5 7H17v8.5"],
    help: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M9.6 9.3a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.6", "M12 16.8v.2"],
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
    DIRTY = false; EDITED.clear();
    if (!QUIET) window.scrollTo(0, 0);
  };
  for (const t of ["input", "pointerdown", "keydown"]) view.addEventListener(t, () => { DIRTY = true; }, true);
  // After an action the page is drawn anew: only the page it was done on, and not over something typed in another card
  // of it that is not saved yet, such as interview notes (12-28).
  const EDITED = new Set(); let LASTCARD = null; let EDITS = new WeakSet();
  view.addEventListener("input", (e) => { EDITS.add(e.target); const c = e.target.closest?.(".card"); if (c && !e.target.matches("input[type=search]") && !e.target.closest(".filters")) EDITED.add(c); }, true);
  view.addEventListener("click", (e) => { LASTCARD = e.target.closest?.(".card") || null; }, true);
  function notice(text) { document.getElementById("noticeBar")?.remove(); const b = el("p", { id: "noticeBar", class: "busy-bar", role: "status" }, text); document.body.append(b); setTimeout(() => b.remove(), 7000); }
  function later(ms) {
    const seq = SEQ, own = LASTCARD;
    setTimeout(() => {
      if (seq !== SEQ) return; EDITED.delete(own);
      if ([...EDITED].some((c) => c.isConnected)) return notice("已完成。本页还有没保存的内容，保存后请刷新页面");
      route({ quiet: true });
    }, ms);
  }
  // 说明 (12-25): the article of 支持中心 (support.awdpi.org) for the page that is open, as on the workbench.
  const SUPPORT = `https://support.awdpi.org/${window.AWDPI_I18N?.lang === "en" ? "?lang=en" : ""}`;
  const HELP = { "": "workbench-pages", home: "hiring", jobs: "hiring", apps: "hiring", pool: "hiring", people: "head-duties", alumni: "alumni" }; const HELP_HR = { home: "handling-applications", apps: "handling-applications", pool: "handling-applications", people: "hr-changes" };
  const helpFor = (title) => (title === "登录失败" ? "cannot-sign-in" : title === "人事工作台" ? HELP[""] : ((ME?.isHR || (CUR === "people" ? ME?.hrPeople : ME?.hrRecruit)) && HELP_HR[CUR]) || HELP[CUR] || HELP[""]);
  const helpLink = (slug) => el("a", { class: "help", href: `${SUPPORT}#/${slug}`, target: "_blank", rel: "noopener" }, icon("help"), el("span", {}, window.AWDPI_I18N?.lang === "en" ? "Help" : "说明"));
  const head = (title, ...right) => el("div", { class: "head" }, el("h1", {}, title), helpLink(helpFor(title)), ...right);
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
  // 人力跟进人 and 笔试、面试负责人 may be a position (12-30): 「职位（姓名）」, 「职位（待定）」 while nobody holds it.
  const inPost = (name) => (window.AWDPI_I18N?.lang === "en" ? ` (${name || "to be confirmed"})` : `（${name || "待定"}）`);
  // In English piece by piece: unit, unit below, position.
  const postText = (post) => { const I = window.AWDPI_I18N; if (I?.lang !== "en") return post; const head = post.endsWith("负责人"); const t = (head ? post.slice(0, -3) : post).split(" · ").map((x) => I.t(x)).join(" · "); return head ? `Head of ${t}` : t; };
  const seat = (p) => (p?.post ? el("span", {}, el("span", {}, postText(p.post)), el("span", {}, inPost(p.name))) : who(p));
  // Interview times in the reader's own time zone, with the zone shown.
  const offset = (d) => { const m = -d.getTimezoneOffset(); const a = Math.abs(m); return `GMT${m >= 0 ? "+" : "−"}${Math.floor(a / 60)}${a % 60 ? ":" + String(a % 60).padStart(2, "0") : ""}`; };
  const fmtLocal = (v) => {
    if (!v) return "";
    const d = new Date(v);
    return `${d.toLocaleDateString("zh-CN")} ${d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })}（${offset(d)}）`;
  };
  const toLocalInput = (v) => { if (!v) return ""; const d = new Date(v); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const fileToB64 = (file) => new Promise((ok, no) => {
    const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, "")); r.onerror = () => no(new Error("无法读取该文件，请重新选择。")); r.readAsDataURL(file);
  });
  // Opens a file the API returned as base64: PDFs in a new tab, anything else as a download.
  // The tab is opened by the tap itself, before the file is asked for: Safari and WeChat refuse one opened later (12-28).
  const openTab = () => { const w = window.open("", "_blank"); if (w) { try { w.opener = null; w.document.title = "AWDPI"; w.document.body.textContent = window.AWDPI_I18N?.lang === "en" ? "Opening…" : "正在打开…"; } catch { /* some browsers keep the new tab to themselves */ } } return w; };
  function openFile(r, tab) {
    const bytes = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: r.contentType }));
    if (/pdf/i.test(r.contentType)) { if (tab && !tab.closed) tab.location.replace(url); else if (!window.open(url, "_blank")) { const l = el("a", { href: url, download: r.name || "AWDPI.pdf" }); document.body.append(l); l.click(); l.remove(); } }
    else { tab?.close(); const l = el("a", { href: url, download: r.name }); document.body.append(l); l.click(); l.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function fileButton(label, path, cls) {
    const b = el("button", { class: `btn${cls ? " " + cls : ""}`, type: "button", onclick: async () => {
      b.disabled = true; const old = b.textContent; b.textContent = "打开中…"; const tab = openTab();
      try { openFile(await api(path, { nocache: true }), tab); } catch (e) { tab?.close(); alert(e.message); } finally { b.disabled = false; b.textContent = old; }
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
    const saved = JSON.parse(sessionStorage.getItem("hr.pkce") || "null");
    sessionStorage.removeItem("hr.pkce");
    history.replaceState(null, "", "/hr/" + (saved?.back || "#/"));
    if (q.has("error")) throw new Error(q.get("error_description") || q.get("error"));
    if (!saved || saved.state !== q.get("state")) throw new Error("登录状态不一致，请重新登录。");
    return tokenCall({ grant_type: "authorization_code", code: q.get("code"), redirect_uri: CFG.redirect, code_verifier: saved.verifier });
  }

  // As in desk.js (12-28): one renewal at a time, a lost connection signs nobody out, and nobody is sent to Microsoft over
  // something typed or by a read in the background.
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
    if (bg || (!LEAVING && [...view.querySelectorAll("input,select,textarea")].some((x) => EDITS.has(x)) && !confirm("登录已过期，要重新登录。本页没保存的内容会丢失，可以先复制。现在登录？"))) throw new ApiError(401, "signin");
    LEAVING ??= Promise.resolve(store.clear()).then(() => login());
    return new Promise(() => {});
  }

  const switchAccount = () => { store.clear(); login(true); };
  function logout() {
    store.clear(); LAST.clear();
    location.assign(`${AUTH}/logout?post_logout_redirect_uri=${encodeURIComponent(CFG.redirect)}`);
  }

  // ------------------------------------------------------------ API
  const ERR = {
    onboard_running: "账号正在开通，请 1 分钟后刷新页面。", changed: "该记录刚被其他人修改，你的内容尚未保存。请先复制，再刷新页面重试。", offline: "网络连接失败，请检查网络后重试。", sharepoint_busy: "当前访问人数较多，请 1 分钟后重试。",
    left: "你已离任，工作台已关闭。如需证明，请联系人力资源与行政部。", signin: "登录已过期。请先复制没保存的内容，再刷新页面重新登录。",
    forbidden: "没有权限，请联系人力资源与行政部。", not_found: "记录不存在，或你没有查看权限。", invalid: "请检查标红的字段。",
    person_not_found: "未找到该账号，请检查工作邮箱或联系 IT。", sharepoint_unavailable: "SharePoint 暂时无法连接，请稍后重试。",
    side_pending: "副岗位尚未确认，暂不能发送录用通知。", not_confirmable: "当前阶段不能确认录用。", contract_sent: "录用通知已发送，不能修改确认信息。", code_taken: "岗位编号重复，请重新保存。",
    file_too_large: "文件过大。笔试材料不超过 2.5 MB，答卷不超过 4 MB。", file_type: "仅支持 PDF 和 Word（.docx）。", internal: "操作失败，请稍后重试。",
    not_markable: "当前阶段不能阅卷。", no_test: "暂无笔试记录。状态改为「安排笔试中」后自动生成。",
    not_extendable: "当前阶段不能延期。", not_open: "当前阶段不能上传答卷。", not_interviewing: "当前阶段不能修改面试。",
    formal_not_allowed: "正式账号仅限带薪人员和不领薪高层，其他人员请选择访客账号。",
    no_tenant: "该机构暂无正式账号，请选择访客账号。", tenant_not_ready: "该机构尚未启用账号自动开通，请联系 IT 或选择访客账号。",
    account_check_failed: "暂时无法检查用户名，请稍后重试。", alias_taken: "用户名已被占用，请更换。",
    no_free_license: "该机构许可证已用完，请联系 IT 或选择访客账号。", accounts_unavailable: "账号服务暂时无法连接，请稍后重试。",
    already_done: "账号已开通。", not_confirmed: "请先由人力资源与行政部确认录用。", not_ready: "当前阶段不能开通账号。",
    already_left: "该成员已离任。", alumni_handover: "负责人交接尚未完成，完成后才能确认入会。", alumni_ours: "离任后 AWDPI 邮箱会停用，请填写其他邮箱。", record_pending: "人员档案尚未通过审批。", person_no_email: "人员档案没有可用邮箱。", change_open: "已有一条进行中的人员变动，完成后可再次发起。",
    dept_not_confirmed: "部门尚未确认录用。", not_click_sign: "带薪和实习人员线下签署，请将协议上传至协议库后标记已签署。",
    start_missing: "请先在「确认录用」中填写开始日期。", no_email: "申请中没有有效邮箱。", already_signed: "协议已签署。",
    agreements_unavailable: "协议服务暂时无法连接，请稍后重试。", mail_failed: "邮件发送失败，请稍后重试。", sign_pending: "签署链接已发送，申请人签署后自动开通账号。", not_next_choice: "当前志愿不是第二或第三志愿。",
    not_adjusted: "当前志愿不是调剂。", not_rejectable: "当前阶段不能发送未录用通知。", in_pool: "该申请已在人才库，请在「人才库」中办理。", no_talent_consent: "申请人未同意加入人才库。",
    calendar_no_tenant: "面试安排人须使用 AWDPI 工作邮箱。", calendar_not_set_up: "面试安排人的账号地区尚未启用面试日历，请更换为英国账号的同事。",
    calendar_not_in_group: "系统无法使用面试安排人的日历，请联系 IT。", calendar_no_mailbox: "面试安排人的账号没有邮箱，无法创建会议。",
    calendar_unavailable: "日历暂时无法连接，请稍后重试。", booking_off: "该岗位尚未启用在线预约。", too_few: "请至少选择 3 个时间（群面的第二位面试官至少 1 个）。",
    slot_range: "请选择 24 小时后、4 周内的时间。", slot_overlap: "所选时间有重叠。", already_booked: "申请人已选定时间，如需修改请先取消会议。",
    round_done: "该轮面试已有结果。", no_scheduler: "该轮面试尚未指定安排人。",
    certificate_unavailable: "证明服务暂时无法连接，请稍后重试。", certificate_void: "该证明已作废。",
    mgmt_admin_only: "「管理层」岗位只能由超级管理员新建、修改或审批。",
    incomplete: "资料不全，请补充标红的字段。", after_publish: "岗位已发布，笔试和面试安排由人力资源与行政部修改。", job_exists: "该岗位已有一份招募，请刷新页面。", job_closed: "招募已关闭，不能修改。", job_full: "已招满，请先调高招募人数，再恢复招募。",
    job_in_use: "该招募已发布过或已有申请，不能删除，可以关闭。", no_earlier: "没有更早的版本。",
    not_pending: "该档案已处理。", nothing_to_cancel: "没有可取消的签署。", no_request: "没有待处理的更正申请。", record_unconfirmed: "人员档案通过审批后可生成证明。",
  };
  class ApiError extends Error { constructor(status, code, fields) { super(ERR[code] || `操作失败，请稍后重试。（${code}）`); this.status = status; this.code = code; this.fields = fields || []; } }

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
  function load(path, bg) {
    if (INFLIGHT.has(path)) { const p0 = INFLIGHT.get(path); return bg ? p0 : p0.catch((e) => { if (e.code === "signin") return load(path); throw e; }); }
    const gen = GEN;
    const p = call(path, { bg }).then((j) => { const s = JSON.stringify(j); if (gen === GEN) CACHE.set(path, { at: Date.now(), s }); return s; })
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
    load(path, true).then((s) => { if (s !== old && seq === SEQ && !DIRTY && USED.has(path)) route({ quiet: true }); }).catch(() => {});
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
      load(path, true).then((s) => {
        if (location.hash !== key) return;
        if (s !== old && !DIRTY) route({ quiet: true }); else followUp(path, ms);
      }).catch(() => followUp(path, ms));
    }, ms);
  }
  const prefetch = (paths) => paths.forEach((p) => { const h = CACHE.get(p); if (!(h && Date.now() - h.at < FRESH)) load(p, true).catch(() => {}); });
  async function warm(paths) { for (const p of paths) { if (CACHE.has(p) || INFLIGHT.has(p)) continue; await load(p, true).catch(() => {}); } }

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
    撤回入职: "stop", 已发拒信: "stop", 本记录失效: "stop", 人才库: "wait", 招募中: "ok", 草稿: "wait", 待发布: "warn", 暂停: "warn", 已关闭: "stop", 停用: "stop", 待审批: "warn", 未招募: "wait", 已上传: "ok", 待上传: "warn",
  };
  // What a stored state is called on the page (12-22, same words as the workbench); the lists keep the stored value.
  const SHOWN = {
    待原负责人审批: "待原部门审批", 待新负责人审批: "待新部门审批", 待人力负责人审批: "待人力资源与行政部审批", 待办理账号: "待办理", 驳回: "已拒绝", 离任: "已离任",
    开正式账号: "正式账号", 访客: "访客账号", 未发: "未发送", 待发: "待发送", 已发: "已发送", 已签: "已签署", 暂停: "已暂停", 停用: "已停用",
  };
  const CHANGE = { 兼任: "增加副岗位", 结束兼任: "结束副岗位", 主副互换: "主副岗位互换" }; const changeName = (v) => CHANGE[v] || v;
  // 「协调员；兼 传播部 编辑」 is how 人员档案 keeps several positions.
  const roleShown = (v) => String(v || "").replace(/；兼 /g, "；副岗位：");
  const shown = (v) => SHOWN[v] || v || "";
  const tag = (s) => el("span", { class: `tag t-${STATUS_TONE[s] || "wait"}` }, shown(s) || "—");
  const CLOSED = new Set(["未过笔试", "未过面试", "申请人放弃", "撤回入职", "已发拒信", "本记录失效", "已加入志愿者社群", "已开通账号", "人才库"]);

  function dueOf(a) {
    if (a.RecruitStatus === "等待筛选") return day(a.ScreenDue);
    if (a.RecruitStatus === "安排笔试中" || a.RecruitStatus === "已提交笔试") return day(a.TestDue);
    if (a.RecruitStatus === "安排面试中") return day(a.InterviewDue);
    return "";
  }
  const dueCell = (d) => {
    if (!d) return null;
    const t = today();
    return el("span", { class: d < t ? "due over" : d === t ? "due today" : "due" }, d < t ? `${d} 已超期` : d === t ? `${d} 今天到期` : d);
  };

  function fail(e) {
    show(head(TITLE), el("section", { class: "card error" }, el("h2", {}, "页面加载失败"), el("p", {}, e.message || String(e)),
      el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: () => { forget(); route(); } }, "重试"), el("a", { class: "btn", href: "#/" }, "返回首页"))));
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
    const live = jobs.filter((j) => j.status === "招募中" && j.own); const waiting = ME.isHR ? jobs.filter((j) => j.status === "待发布") : []; const back = jobs.filter((j) => j.right === "dept" && j.own && j.returnNote);
    const needMaterials = live.filter((j) => j.own && needsTask(j));
    const toMark = open.filter((a) => a.RecruitStatus === "已提交笔试");
    const toInterview = open.filter((a) => a.RecruitStatus === "安排面试中");

    setCount("apps", overdue.length + dueToday.length);

    const stat = (n, label, href, tone) => el("a", { class: `stat ${tone || ""}`, href }, el("b", {}, String(n)), el("span", {}, label));
    const block = (title, list, href, note) => el("section", { class: "card" }, h2c(title, list.length),
      note ? el("p", { class: "muted small" }, note) : null, appTable(list.slice(0, 8)),
      list.length > 8 ? el("p", { class: "more" }, el("a", { href }, `查看全部（${list.length}）`)) : null);
    const jobList = (title, list, f, note) => (list.length ? el("section", { class: "card accent" }, h2c(title, list.length), note ? el("p", { class: "muted small" }, note) : null,
      el("ul", { class: "rows" }, list.slice(0, 8).map((j) => el("li", {}, el("a", { class: "l1", href: `#/jobs/${encodeURIComponent(j.code)}` }, el("span", {}, j.name)), el("div", { class: "l2" }, [j.department?.name, j.submitted?.by].filter(Boolean).map((x, i) => [i ? " · " : null, el("span", {}, x)]))))),
      list.length > 8 ? el("p", { class: "more" }, el("a", { href: `#/jobs?f=${f}` }, `查看全部（${list.length}）`)) : null) : null);
    const blocks = [
      overdue.length ? block("已超期", overdue, "#/apps?due=over") : null,
      dueToday.length ? block("今天到期", dueToday, "#/apps?due=today") : null,
      toMark.length ? block("待阅卷", toMark, `#/apps?status=${encodeURIComponent("已提交笔试")}`) : null,
      toInterview.length ? block("待面试", toInterview, `#/apps?status=${encodeURIComponent("安排面试中")}`) : null,
      confirm.length ? block("待确认录用", confirm, "#/apps?due=confirm") : null,
      ready.length ? block("待发送录用通知", ready, "#/apps") : null,
    ].filter(Boolean);
    const date = new Date().toLocaleDateString("zh-CN", { timeZone: "Europe/London", month: "long", day: "numeric", weekday: "short" });

    show(
      head("首页"),
      el("p", { class: "sub" }, date),
      el("div", { class: "stats" },
        stat(overdue.length, "已超期", "#/apps?due=over", overdue.length ? "bad" : ""),
        stat(dueToday.length, "今天到期", "#/apps?due=today", dueToday.length ? "warn" : ""),
        stat(fresh.length, "等待筛选", `#/apps?status=${encodeURIComponent("等待筛选")}`),
        stat(confirm.length, "待确认录用", "#/apps?due=confirm"),
        stat(live.length, "招募中岗位", "#/jobs?f=live")),
      jobList("待发布岗位", waiting, "wait"), jobList("被退回的岗位", back, "back"),
      jobList("待上传笔试题", needMaterials, "test", "上传题目后才会发送笔试邮件"),
      blocks.length ? blocks : waiting.length || back.length || needMaterials.length ? null : card(null, empty(!ME.isHR && !jobs.length ? "暂无你负责的岗位" : "暂无待办")),
    );
  }

  // ------------------------------------------------------------ application table
  function appTable(list) {
    return tbl([["申请人", "id"], ["当前岗位"], ["状态", "st"], ["截止日期", null, true], ["提交时间", null, true], ["录用确认"]], list.map((a) => ({
      href: `#/apps/${a.id}`,
      cells: [[el("a", { href: `#/apps/${a.id}` }, a.ApplicantName || "未填写姓名"), el("span", { class: "sub2 num" }, a.Title || "")],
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
    const statuses = (await getOptions()).choices.recruitStatus.filter((s) => s !== "人才库"); // they have a page of their own
    const list = pick();
    const filtered = f.job || f.status || f.q || f.due || f.all;
    show(
      head("应聘申请", el("span", { class: "count" }, String(list.length))),
      el("section", { class: "card" }, el("div", { class: "filters" },
        el("label", {}, "岗位", el("select", { onchange: (e) => { f.job = e.target.value; go(); } },
          el("option", { value: "" }, "全部岗位"), jobs.map((j) => el("option", { value: j.code, selected: j.code === f.job }, `${j.code} ${j.name}`)))),
        el("label", {}, "状态", el("select", { onchange: (e) => { f.status = e.target.value; go(); } },
          el("option", { value: "" }, "进行中"), statuses.map((s) => el("option", { value: s, selected: s === f.status }, s)))),
        el("label", {}, "搜索", el("input", { type: "search", value: f.q, placeholder: "姓名或申请编号", onchange: (e) => { f.q = e.target.value.trim(); go(); } })),
        el("label", { class: "check" }, el("input", { type: "checkbox", checked: f.all, onchange: (e) => { f.all = e.target.checked; go(); } }), el("span", {}, "包含已结束")),
        f.due ? el("span", { class: "chip" }, { over: "已超期", today: "今天到期", confirm: "待确认录用" }[f.due], el("button", { class: "x", type: "button", "aria-label": "清除筛选", onclick: () => { f.due = ""; go(); } }, "×")) : null),
      list.length ? appTable(list) : empty("暂无符合条件的申请", filtered ? [" ", el("a", { href: "#/apps" }, "清除筛选")] : null)),
    );
  }

  // ------------------------------------------------------------ 人才库 (12-28): HR all of it, a head those suggested for a position of theirs
  const POOL_NONE = { soon: "AI 正在匹配岗位，约需几分钟", noai: "申请人不使用 AI，请人工选择岗位", none: "没有合适的推荐，请人工选择岗位" };
  const inUnit = (p) => `${p.name}${p.unit && !p.name.includes(p.unit) ? ` · ${p.unit}` : ""}`;
  async function poolPage(params) {
    const { people, all } = await api("/v1/pool");
    const f = { unit: params.get("unit") || "", role: params.get("role") || "", q: params.get("q") || "" };
    const mine = (p) => all || p.own;
    const units = [...new Map(people.flatMap((x) => x.roles.filter(mine)).map((p) => [p.deptId, p.unit])).entries()].filter(([id]) => id).sort((x, y) => x[1].localeCompare(y[1], "zh"));
    const list = people.filter((x) => (!f.unit || x.roles.some((p) => p.deptId === f.unit)) && (!f.role || x.roles.some((p) => p.roleId === f.role)) && (!f.q || `${x.no} ${x.name} ${x.school} ${x.major} ${x.occupation} ${x.location}`.toLowerCase().includes(f.q.toLowerCase())));
    const go = () => { const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v)); location.hash = `#/pool${q.toString() ? "?" + q : ""}`; };
    const roleName = f.role ? people.flatMap((x) => x.roles).find((p) => p.roleId === f.role)?.name || "已选岗位" : "";
    show(head("人才库", el("span", { class: "count" }, String(list.length))),
      el("p", { class: "sub" }, all ? "岗位由 AI 根据简历推荐，仅供参考，可人工修改。资料保存 12 个月" : "推荐到本部门岗位的人，推荐仅供参考。如需招募，请联系人力资源与行政部"),
      el("section", { class: "card" }, el("div", { class: "filters" },
        el("label", {}, "部门", el("select", { onchange: (e) => { f.unit = e.target.value; go(); } }, el("option", { value: "" }, "全部部门"), units.map(([id, name]) => el("option", { value: id, selected: id === f.unit }, name)))),
        el("label", {}, "搜索", el("input", { type: "search", value: f.q, placeholder: "姓名、学校、专业或职业", onchange: (e) => { f.q = e.target.value.trim(); go(); } })),
        f.role ? el("span", { class: "chip" }, roleName, el("button", { class: "x", type: "button", "aria-label": "清除筛选", onclick: () => { f.role = ""; go(); } }, "×")) : null),
      list.length ? tbl([["姓名", "id"], ["推荐岗位"], ["背景"], ["每周时间", null, true], ["保存至", null, true]], list.map((x) => ({ href: `#/apps/${x.id}`, cells: [
        [el("a", { href: `#/apps/${x.id}` }, x.name || "未填写姓名"), el("span", { class: "sub2 num" }, x.no)],
        x.roles.length ? x.roles.map((p) => el("span", { class: "sub2" }, inUnit(p), p.open ? [" ", el("span", { class: "tag t-ok" }, "招募中")] : null)) : el("span", { class: "sub2" }, x.state === "soon" ? "匹配中" : "待人工选择"),
        [[x.degree, x.school, x.major].filter(Boolean).join(" · ") || x.occupation || "—", el("span", { class: "sub2" }, x.location)],
        x.weeklyHours != null ? `${x.weeklyHours} 小时` : "—", x.until]
      })), "pool") : empty(people.length ? "暂无符合条件的人" : "人才库暂无人员", f.unit || f.role || f.q ? [" ", el("a", { href: "#/pool" }, "清除筛选")] : null)));
  }
  const poolSend = (a, m) => async (b, body, ok, to) => { b.disabled = true; try { await api(`/v1/applications/${a.id}/pool`, { method: "POST", body: { ver: a.ver, ...body } }); m.say(ok); setTimeout(() => { if (to) location.hash = to; else route({ quiet: true }); }, 700); } catch (e) { m.say(errText(e), true); b.disabled = false; } };
  // On the page of one person: the positions suggested, which HR can change.
  function poolRoles(a, pool, opts) {
    const box = el("section", { class: "card accent" }, el("h2", {}, "推荐岗位"),
      pool.roles.length ? el("ul", { class: "rows" }, pool.roles.map((p) => el("li", {}, el("div", { class: "l1" }, el("span", {}, inUnit(p)), p.open ? el("span", { class: "tag t-ok" }, "招募中") : null), p.why ? el("div", { class: "l2" }, p.why) : null)))
        : empty(opts ? POOL_NONE[pool.state] || POOL_NONE.none : "暂无推荐岗位"),
      pool.roles.length ? el("p", { class: "muted small pool-by" }, pool.state === "ai" ? "AI 根据简历推荐，仅供参考，是否合适由人判断" : `由 ${pool.by} 选择`) : null);
    if (opts) {
      const m = msgLine(), send = poolSend(a, m), pick = AWDPIRoles.posts(el, { max: 3, labels: ["部门", "岗位", "添加岗位"], units: (opts.departments || []).filter((u) => (opts.roles?.[u.id] || []).length), rolesOf: (x) => opts.roles?.[x], value: pool.roles.map((p) => ({ deptId: p.deptId, roleId: p.roleId })) });
      const save = el("button", { class: "btn", type: "button", onclick: () => (pick.check() ? send(save, { action: "roles", roles: pick.value().map((x) => x.roleId) }, "已保存") : m.say("请选择部门和岗位，且不能重复", true)) }, "保存");
      box.append(el("details", {}, el("summary", {}, "修改推荐岗位"), el("p", { class: "muted small" }, "最多 3 个。岗位所在部门的负责人能看到这个人"), pick.el, el("div", { class: "actions" }, save, m)));
    }
    return box;
  }
  function poolCard(a, pool) {
    const m = msgLine(), send = poolSend(a, m), want = new Set(pool.roles.map((p) => p.roleId).filter(Boolean)), jobs = [...pool.jobs].sort((x, y) => want.has(y.roleId) - want.has(x.roleId));
    const job = el("select", {}, el("option", { value: "" }, jobs.length ? "请选择" : "暂无招募中的岗位"), jobs.map((j) => el("option", { value: j.code }, `${j.name} · ${j.unit}${want.has(j.roleId) ? "（推荐）" : ""}`)));
    const go = el("button", { class: "btn primary", type: "button", disabled: !jobs.length, onclick: () => (job.value ? send(go, { action: "recruit", job: job.value }, "已转入应聘申请") : m.say("请选择岗位", true)) }, "转入招募");
    const del = el("button", { class: "btn danger", type: "button", onclick: () => { if (confirm(`删除 ${a.ApplicantName || a.Title} 的资料？申请和简历会在当晚彻底删除，不能恢复`)) send(del, { action: "delete" }, "已移出，资料当晚删除", "#/pool"); } }, "删除资料");
    return el("section", { class: "card" }, el("h2", {}, "办理"), el("div", { class: "form" }, el("label", { class: "wide" }, "招募中的岗位", job, el("small", {}, "请先与本人确认意愿。转入后从「等待筛选」开始"))), el("div", { class: "actions" }, go, del, m));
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
      rest.length ? el("details", {}, el("summary", {}, `更早记录（${rest.length}）`), el("ul", { class: "log" }, rest.map(item))) : null];
  }

  async function appDetail(id) {
    loading();
    const d = await api(`/v1/applications/${encodeURIComponent(id)}`);
    const a = d.application; const job = d.job; const s = job?.settings; const pool = d.pool;
    // The job's position, unless the application still has somebody else.
    const onJob = (p, k) => (s?.[k]?.post && (!p || !p.email || p.email === s[k].email) ? s[k] : p);
    if (pool) setNav("pool");
    const opts = ME.isHR || d.can.choice ? await getOptions() : null;

    const msg = el("p", { class: "msg", role: "status" });
    const say = (t, bad) => { msg.textContent = t; msg.className = `msg ${bad ? "bad" : "ok"}`; };

    // --- handling
    let handle = null;
    if (!pool && (d.can.moves.length || ME.isHR)) {
      const status = el("select", {}, el("option", { value: a.RecruitStatus }, `${a.RecruitStatus}（当前）`),
        d.can.moves.filter((m) => m !== a.RecruitStatus && (m !== "人才库" || a.TalentConsent)).map((m) => el("option", { value: m }, m)));
      const note = el("textarea", { rows: 3 }, a.ScreenNote || "");
      let choice = null; let adjust = null;
      if (d.can.choice) {
        const { jobs } = await api("/v1/jobs");
        adjust = el("select", { hidden: a.CurrentChoice !== "调剂" }, jobs.map((j) => el("option", { value: j.code, selected: j.code === a.CurrentRole }, `${j.code} ${j.name}`)));
        choice = el("select", { onchange: () => { adjust.hidden = choice.value !== "调剂"; notifyBox.hidden = choice.value === a.CurrentChoice || choice.value === "第一志愿"; } },
          opts.choices.currentChoice.map((c) => el("option", { value: c, selected: c === a.CurrentChoice, disabled: (c === "第二志愿" && !a.Pref2) || (c === "第三志愿" && !a.Pref3) },
            c === "第一志愿" ? `第一志愿 ${a.Pref1 || ""}` : c === "第二志愿" ? `第二志愿 ${a.Pref2 || "（未填写）"}` : c === "第三志愿" ? `第三志愿 ${a.Pref3 || "（未填写）"}` : "调剂到其他岗位")));
      }
      const notify = el("input", { type: "checkbox", checked: true });
      const notifyBox = el("label", { class: "check wide", hidden: true }, notify, el("span", {}, "邮件通知申请人"));
      const save = el("button", { class: "btn primary", onclick: async () => {
        save.disabled = true;
        try {
          const body = { ver: a.ver, screenNote: note.value };
          if (status.value !== a.RecruitStatus) body.status = status.value;
          if (choice) { body.currentChoice = choice.value; if (choice.value === "调剂") body.adjustTo = adjust.value; body.notify = !notifyBox.hidden && notify.checked; }
          const r = await api(`/v1/applications/${a.id}`, { method: "PATCH", body });
          say(r.changed ? (r.mailed ? "已保存，邮件已发送" : r.mailed === 0 ? "已保存，邮件发送失败，请在「发送邮件」中重试" : "已保存") : "未作修改", r.changed && r.mailed === 0);
          if (r.changed) later(600);
        } catch (e) { say(e.message, true); } finally { save.disabled = false; }
      } }, "保存");
      handle = el("section", { class: "card" }, el("h2", {}, "处理申请"),
        el("div", { class: "form" },
          el("label", {}, "招募状态", status, ME.isHR || d.can.lead ? el("small", {}, "修改后自动发送对应邮件") : null),
          choice ? el("label", {}, "当前志愿", choice, adjust) : null,
          choice ? notifyBox : null,
          el("label", { class: "wide" }, "简历筛选备注", note)),
        el("div", { class: "actions" }, save, msg));
    }

    // --- hire confirmation
    let confirmBox = null;
    if (!pool && (d.can.confirm || a.HRConfirmed || a.DeptConfirmed)) {
      const cmsg = el("p", { class: "msg", role: "status" });
      const csay = (t, bad) => { cmsg.textContent = t; cmsg.className = `msg ${bad ? "bad" : "ok"}`; };
      const post = async (body, btn) => {
        btn.disabled = true;
        try { await api(`/v1/applications/${a.id}/confirm`, { method: "POST", body }); csay("已保存"); later(600); }
        catch (e) { csay(e.message + (e.fields.length ? `（${e.fields.map((f) => FIELD_ZH[f] || f).join("、")}）` : ""), true); btn.disabled = false; }
      };
      const state = el("p", { class: "statusbar" }, el("span", { class: `tag t-${a.HRConfirmed ? "ok" : "wait"}` }, `人力资源与行政部${a.HRConfirmed ? "已确认" : "未确认"}`),
        el("span", { class: `tag t-${a.DeptConfirmed ? "ok" : "wait"}` }, `部门${a.DeptConfirmed ? "已确认" : "未确认"}`),
        d.side ? el("span", { class: `tag t-${d.side.ok ? "ok" : "warn"}` }, `副岗位${d.side.ok ? "已确认" : "待确认"}`) : null,
        a.HRConfirmed && a.DeptConfirmed && d.side?.ok !== false && !["已发", "已签"].includes(a.ContractStatus) ? el("span", {}, "可发送录用通知") : null);
      let body;
      if (ME.isHR && d.can.confirm) {
        const entity = el("select", {}, el("option", { value: "" }, "请选择"), opts.choices.entity.map((x) => el("option", { value: x, selected: x === a.HireEntity }, x)));
        const prob = el("select", {}, opts.choices.probation.map((x) => el("option", { value: x, selected: x === (a.HireProbation || job?.probation) }, x)));
        const term = el("input", { type: "date", value: day(a.HireTermEnd), min: today() });
        const acct = el("select", {}, el("option", { value: "" }, "请选择"), opts.choices.accountMode.map((x) => el("option", { value: x, selected: x === a.AccountMode }, shown(x))));
        const ptype = el("select", {}, el("option", { value: "" }, "请选择"), opts.choices.personType.map((x) => el("option", { value: x, selected: x === a.PersonType }, x)));
        const alias = el("input", { value: a.AccountName || suggestAlias(a), maxlength: 40, autocomplete: "off", spellcheck: "false" });
        const start = el("input", { type: "date", value: day(a.StartDate), min: today() });
        const psychDefault = a.Psych != null && a.HRConfirmed ? !!a.Psych : /心理支持/.test(job?.department?.name || "");
        const psych = el("input", { type: "checkbox", checked: psychDefault });
        const qual = el("input", { value: a.Qualification || "", maxlength: 250, placeholder: "如无请留空" });
        const qualBox = el("label", { hidden: !psychDefault }, "专业资质", qual, el("small", {}, "填写资质名称、编号和发证地"));
        psych.addEventListener("change", () => { qualBox.hidden = !psych.checked; });
        const hint = el("small", {}, "");
        const aliasBox = el("label", {}, "账号用户名", alias, hint);
        const refresh = async () => {
          const formal = acct.value === "开正式账号";
          aliasBox.hidden = !formal;
          if (!formal) { hint.textContent = ""; return; }
          if (!["英国", "美国", "比利时"].includes(entity.value)) { hint.textContent = entity.value ? "该机构暂无正式账号，请选择访客账号" : "请先选择签约机构"; hint.className = "err"; return; }
          hint.textContent = "检查中…"; hint.className = "";
          try {
            const r = await api(`/v1/accounts/check?entity=${encodeURIComponent(entity.value)}&alias=${encodeURIComponent(alias.value.trim().toLowerCase())}`, { nocache: true });
            const q = r.quota[entity.value];
            const parts = [];
            if (!q?.ok) parts.push("该机构尚未启用账号自动开通");
            else parts.push(`剩余许可证 ${q.free} 个`);
            if (r.check?.upn) parts.push(r.check.available ? `${r.check.upn} 可用` : `${r.check.upn} 已被占用`);
            else if (alias.value.trim()) parts.push("用户名仅支持小写字母、数字、点和短横线");
            hint.textContent = parts.join("；");
            hint.className = !q?.ok || q.free < 1 || (r.check && !r.check.available) || !r.check ? "err" : "";
          } catch (e) { hint.textContent = e.message; hint.className = "err"; }
        };
        acct.addEventListener("change", refresh); entity.addEventListener("change", refresh); alias.addEventListener("change", refresh);
        setTimeout(refresh, 0);
        // 副岗位 (12-26): one at most, from any department; the applicant's other choices are one click away.
        const known = (deptId, roleId) => (opts.roles?.[deptId] || []).some((x) => x.id === roleId);
        const askNote = el("small", {}, "");
        const sayAsk = () => { const v = side.value()[0]; const u = v && opts.departments.find((x) => x.id === v.deptId); const same = v && d.side && v.deptId === d.side.unitId && v.roleId === d.side.roleId;
          askNote.textContent = !v ? "选填。由副岗位所在部门的负责人确认" : same && d.side.ok ? `${d.side.okBy || ""} 已确认` : u ? `保存后，由「${u.name}」的负责人确认` : ""; };
        const side = AWDPIRoles.posts(el, { max: 1, units: (opts.departments || []).filter((u) => (opts.roles?.[u.id] || []).length), rolesOf: (x) => opts.roles?.[x], value: d.side ? [{ deptId: d.side.unitId, roleId: d.side.roleId }] : [], onChange: () => sayAsk() });
        sayAsk();
        const wishes = (d.prefs || []).filter((x) => known(x.deptId, x.roleId));
        const sideBox = el("div", { class: "wide side-post" }, el("span", { class: "lbl" }, "副岗位"),
          wishes.length ? el("p", { class: "small" }, "申请人的其他志愿：", wishes.map((x) => el("button", { class: "btn small", type: "button", onclick: () => side.put({ deptId: x.deptId, roleId: x.roleId }) }, `${x.unit} ${x.name}`))) : null,
          side.el, askNote);
        const b1 = el("button", { class: "btn primary", onclick: () => !side.check(job?.roleId) ? csay("副岗位须选择部门和岗位，不能与主岗位相同", true) : post({ sideRole: side.value()[0] || null, ver: a.hireVer, entity: entity.value, probation: prob.value, termEnd: term.value, accountMode: acct.value,
          personType: ptype.value, accountName: alias.value.trim().toLowerCase(), startDate: start.value, psych: psych.checked, qualification: qual.value }, b1) }, a.HRConfirmed ? "更新确认" : "确认录用");
        const b2 = a.HRConfirmed ? el("button", { class: "btn", onclick: () => post({ ver: a.hireVer, undo: true }, b2) }, "撤回确认") : null;
        body = [d.can.both ? el("p", { class: "muted small" }, "你也负责这个岗位的笔试和面试，确认后部门一并确认") : null, el("div", { class: "form" },
          el("label", {}, "签约机构", entity),
          el("label", {}, "开始日期", start, el("small", {}, "用于协议和录用通知")),
          el("label", {}, "适应期", prob),
          el("label", {}, "任期结束日期", term),
          el("label", {}, "人员类型", ptype),
          el("label", {}, "工作账号", acct, el("small", {}, "正式账号仅限带薪人员和不领薪高层")),
          aliasBox,
          el("label", { class: "check wide" }, psych, el("span", {}, "心理支持岗位，需签署《心理支持志愿者服务协议》")),
          qualBox, sideBox),
          el("div", { class: "actions" }, b1, b2, cmsg)];
      } else if (!ME.isHR && d.can.confirm) {
        const b = el("button", { class: a.DeptConfirmed ? "btn" : "btn primary", onclick: () => post({ undo: !!a.DeptConfirmed }, b) }, a.DeptConfirmed ? "撤回确认" : "确认录用");
        body = [d.can.lead && !a.DeptConfirmed ? el("p", { class: "muted small" }, "确认后由人力资源与行政部办理录用手续") : null, el("div", { class: "actions" }, b, cmsg)];
      } else {
        body = [kv([["签约机构", a.HireEntity], ["人员类型", a.PersonType], ["开始日期", day(a.StartDate)], ["适应期", a.HireProbation], ["任期结束日期", day(a.HireTermEnd)],
          ["心理支持岗位", a.HRConfirmed ? yes(a.Psych) : ""], ["工作账号", shown(a.AccountMode)], ["账号用户名", a.AccountName], ["副岗位", d.side ? `${d.side.unit} ${d.side.name}` : ""], ["协议状态", shown(a.ContractStatus)]])];
      }
      confirmBox = el("section", { class: "card accent" }, el("h2", {}, "确认录用"), state, body);
    }

    // --- 副岗位: its department's head says yes or no (12-26)
    let sideCard = null;
    if (d.can.side) {
      const m = el("p", { class: "msg", role: "status" }), why = el("input", { maxlength: 500, placeholder: "不同意时必填" });
      const answer = async (btn, side) => {
        if (side === "decline" && !why.value.trim()) { m.textContent = "请填写不同意的原因"; m.className = "msg bad"; return; }
        btn.disabled = true;
        try { await api(`/v1/applications/${a.id}/confirm`, { method: "POST", body: { side, note: why.value } }); m.textContent = side === "confirm" ? "已确认" : "已提交"; m.className = "msg ok"; setTimeout(() => (ME.isHR || d.can.confirm || side === "confirm" ? route({ quiet: true }) : (location.hash = "#/")), 700); }
        catch (e) { m.textContent = e.message; m.className = "msg bad"; btn.disabled = false; }
      };
      const y = el("button", { class: "btn primary", type: "button", onclick: () => answer(y, "confirm") }, "同意"), n = el("button", { class: "btn danger", type: "button", onclick: () => answer(n, "decline") }, "不同意");
      sideCard = el("section", { class: "card accent" }, el("h2", {}, "待确认副岗位"),
        kv([["副岗位", `${d.side.unit} ${d.side.name}`], ["主岗位", [job?.department?.name, job?.name].filter(Boolean).join(" ")], ["提出人", d.side.by]]),
        el("div", { class: "form" }, el("label", { class: "wide" }, "说明", why)), el("div", { class: "actions" }, y, n, m));
    }

    // --- CV
    const cvFiles = d.files.filter((f) => f.type !== "笔试附件");
    const answerFiles = d.files.filter((f) => f.type === "笔试附件");
    const files = cvFiles.length ? el("div", { class: "files" }, cvFiles.map((f) => fileButton(`${f.type || "文件"}：${f.name}`, `/v1/applications/${a.id}/files/${f.id}`)))
      : empty("暂无简历");
    const tests = pool ? null : testCard(a, d, s, answerFiles);
    const ivs = pool ? null : interviewCard(a, d, s);
    if (waitingRound(a, d, s) || waitingTest(a, d, s)) followUp(`/v1/applications/${encodeURIComponent(id)}`);

    show(
      el("p", { class: "crumb" }, pool ? el("a", { href: "#/pool" }, "人才库") : el("a", { href: "#/apps" }, "应聘申请"), " / ", a.Title || ""),
      head(a.ApplicantName || "未填写姓名", tag(a.RecruitStatus)),
      el("p", { class: "sub" }, [a.Title, ...(pool ? [] : [a.CurrentRole, job?.name, a.CurrentChoice]), `提交于 ${fmtTime(a.SubmittedAt)}`, pool ? `保存至 ${pool.until}` : ""].filter(Boolean).map((x, i) => [i ? " · " : null, el("span", {}, x)])),
      el("div", { class: "grid2" },
        stack(
          ...(pool ? [poolRoles(a, pool, d.can.pool ? opts : null), d.can.pool ? poolCard(a, pool) : null] : [sideCard, handle, confirmBox, offerCard(a, d), accountCard(a, d), mailCard(a, d)]),
          el("section", { class: "card" }, el("h2", {}, "申请内容"), kv([
            [pool ? "曾申请岗位" : "意向岗位", pool ? pool.applied.map(inUnit).join("、") : [a.Pref1, a.Pref2, a.Pref3].filter(Boolean).join("、")], ["接受调剂", pool ? "" : yes(a.AcceptAdjust)], ["招募批次", a.Batch], ["岗位类型", a.RoleType],
            ["每周可投入时间", a.WeeklyHours != null ? `${a.WeeklyHours} 小时` : ""], ["计划服务时长", stay(a.CommitMonths)],
            ["申请动机", pre(a.Motivation)], ["作品集", a.Portfolio], ["申请备注", pre(a.Remarks)]])),
          el("section", { class: "card" }, el("h2", {}, "简历要点（AI 整理）"),
            a.NoAI ? empty("申请人未同意使用 AI") : pre(a.AIExtract) || empty("暂无内容"),
            a.AIExtract ? el("p", { class: "muted small" }, `申请人${a.ApplicantConfirmed ? "已核对" : "未核对"}${a.ApplicantEdited ? "并修改" : ""}，以简历原件为准`) : null),
          el("section", { class: "card" }, el("h2", {}, "简历"), files),
          tests, ivs),
        el("aside", { class: "stack" },
          el("section", { class: "card" }, el("h2", {}, "申请人"), kv([
            ["邮箱", a.Email], ["微信", a.WeChat], ["电话", a.Phone], ["常驻地", a.Location], ["年满 18 岁", a.Adult != null ? yes(a.Adult) : ""],
            ["最高学历", a.Degree], ["入学年份", a.Grade], ["学校", a.School], ["专业", a.Major], ["职业", a.Occupation], ["工作单位", a.Employer], ["工作年限", a.WorkYears],
            ["曾任职 AWDPI/Avoice", a.FormerMember ? `是${a.PastRole ? "，" + a.PastRole : ""}` : ""], ["过往参与和贡献", pre(a.PastWork)], ["社团", a.Club], ["来源", a.Channel], ["内部或合作方推荐", a.Referred], ["推荐人", a.Referrer],
            ["加入人才库", a.TalentConsent != null ? yes(a.TalentConsent) : ""]]),
            // 12-26: a referral with enough time skips the CV review; HR checks the referrer and moves the application on.
            a.Referred === "是" && a.WeeklyHours >= 7 && a.CommitMonths >= 6 && a.RecruitStatus === "等待筛选" ? el("p", { class: "note" }, "符合内推条件，可跳过简历筛选。请先向推荐人核实") : null,
            a.BirthDate || a.Gender || a.Hometown ? el("details", {}, el("summary", {}, "出生日期、性别和籍贯"), kv([["出生日期", day(a.BirthDate)], ["性别", a.Gender], ["籍贯", a.Hometown]]),
              el("p", { class: "muted small" }, "仅人力资源与行政部可见，不得用于筛选")) : null),
          pool ? null : el("section", { class: "card" }, el("h2", {}, "进度"), kv([
            ["人力跟进人", seat(onJob(a.HRLead, "hrLead"))], ["笔试、面试负责人", seat(onJob(a.Assessor, "assessor"))], ["简历筛选截止", day(a.ScreenDue)], ["笔试截止", day(a.TestDue)],
            ["面试安排截止", day(a.InterviewDue)], ["状态更新日期", day(a.StatusDate)]])),
          a.NoticeLog ? el("section", { class: "card" }, el("h2", {}, "通知记录"), logList(a.NoticeLog)) : null,
          a.OpLog ? el("section", { class: "card" }, el("h2", {}, "操作记录"), logList(a.OpLog)) : null)),
    );
  }

  // What the page is still waiting for after a status change (12-20); see followUp.
  const waitingRound = (a, d, s) => !!s?.hasInterview && a.RecruitStatus === "安排面试中" && !d.interviews.some((x) => x.JobCode === a.CurrentRole);
  const waitingTest = (a, d, s) => !!s?.hasTest && a.RecruitStatus === "安排笔试中"
    && (!d.tests.some((x) => x.TestRole === a.CurrentRole) || (!a.TestSent && s.testMaterialStatus === "已上传"));

  // Less than six months is short-term (the form asks for the months only).
  const stay = (n) => (n == null || n === "" ? "" : n >= 6 ? `${n} 个月（长期）` : `${n} 个月（短期）`);

  // ------------------------------------------------------------ written test of one application
  function testCard(a, d, s, answerFiles) {
    const reload = () => later(600);
    const t = d.tests.filter((x) => x.TestRole === a.CurrentRole).pop() || d.tests[d.tests.length - 1];
    const parts = [];
    if (!t) {
      parts.push(empty(!s?.hasTest ? "该岗位无笔试"
        : waitingTest(a, d, s) ? "笔试记录生成中…"
        : "状态改为「安排笔试中」后开始笔试"));
    } else {
      parts.push(kv([["笔试岗位", t.TestRole], ["题目发送日期", day(a.TestSent) || (a.RecruitStatus !== "安排笔试中" ? "" : s?.testMaterialStatus === "已上传" ? "发送中…" : "待上传题目")],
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
          try { const r = await api(`/v1/applications/${a.id}/test`, { method: "POST", body: { ver: t.ver, result: result.value, skills: skills.value, note: note.value } }); m.say(`已提交，申请状态：${r.status}`); reload(); }
          catch (e) { m.say(errText(e), true); b.disabled = false; }
        } }, "提交结果");
        parts.push(el("h3", {}, "阅卷"), el("div", { class: "form" },
          el("label", {}, "结果", result, el("small", {}, s?.hasInterview ? "通过后进入「安排面试中」" : "通过后可确认录用")),
          el("label", { class: "wide" }, "技能点", skills), el("label", { class: "wide" }, "阅卷备注", note)),
          el("div", { class: "actions" }, b, m));
      }
      if (d.can.extend) {
        const m = msgLine();
        const days = el("select", {}, [2, 3, 5, 7].map((n) => el("option", { value: n }, `${n} 天`)));
        const b = el("button", { class: "btn", onclick: async () => {
          b.disabled = true;
          try { const r = await api(`/v1/applications/${a.id}/test/extend`, { method: "POST", body: { days: Number(days.value) } }); m.say(`截止日期已延至 ${r.due}，系统将邮件通知申请人`); reload(); }
          catch (e) { m.say(errText(e), true); b.disabled = false; }
        } }, "延长截止日期");
        parts.push(el("h3", {}, "延期"), el("div", { class: "actions" }, days, b, m));
      }
      if (d.can.answer) {
        const m = msgLine();
        const file = el("input", { type: "file", accept: ".pdf,.docx" });
        const txt = el("textarea", { rows: 4, placeholder: "粘贴答案文字" });
        const b = el("button", { class: "btn", onclick: async () => {
          b.disabled = true;
          try {
            const f = file.files[0];
            await api(`/v1/applications/${a.id}/test/answer`, { method: "POST", body: { text: txt.value, ...(f ? { file: { name: f.name, data: await fileToB64(f) } } : {}) } });
            m.say("已上传，状态已改为「已提交笔试」"); reload();
          } catch (e) { m.say(errText(e), true); b.disabled = false; }
        } }, "上传");
        parts.push(el("h3", {}, "上传答卷"), el("p", { class: "muted small" }, "申请人通过邮件交卷时使用"),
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
    "": "尚未选择面试时间", "待第二位勾": "", "待申请人选": "", "已约": "",
    "没有重合时间": "双方无共同可用时间，请重新选择", "已过期": "申请人 7 天内未选择时间，预约链接已失效",
    "申请人取消": "申请人已取消面试。如需继续，请重新选择时间", "面试官取消": "会议已在 Outlook 中取消，请重新选择时间",
  };
  const zoneName = () => `时区 ${offset(new Date())}`;
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hm = (d) => d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
  const dayLabel = (d) => d.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric", weekday: "short" });
  const isoMin = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, "Z");

  function bookingPanel(a, r) {
    const reload = () => later(600);
    const stage = r.BookStage || "";
    const wrap = el("div", { class: "booking" });
    const m = msgLine();
    const offered = (() => { try { return JSON.parse(r.SlotsOffered || "[]"); } catch { return []; } })();
    const list = (xs) => el("ul", { class: "plain" }, xs.map((x) => el("li", {}, fmtLocal(x))));
    const resetBtn = (label, confirmText) => {
      const b = el("button", { class: "btn", onclick: async () => {
        if (confirmText && !confirm(confirmText)) return;
        b.disabled = true;
        try { await api(`/v1/applications/${a.id}/interviews/${r.id}/reset`, { method: "POST", body: {} }); m.say("已撤回，请重新选择时间"); reload(); }
        catch (e) { m.say(errText(e), true); b.disabled = false; }
      } }, label);
      return b;
    };
    const openBtn = (label) => el("button", { class: "btn primary", onclick: (ev) => { ev.target.disabled = true; openCalendar(a, r, wrap, m).finally(() => { ev.target.disabled = false; }); } }, label);

    if (stage === "已约") {
      wrap.append(kv([["面试时间", fmtLocal(r.InterviewAt)], ["组织者", r.Organizer], ["共同面试官", r.SecondInterviewer], ["改期次数", r.Reschedules ? String(r.Reschedules) : ""]]),
      el("p", { class: "muted small" }, "申请人可在面试 24 小时前改期一次或取消"),
      el("div", { class: "actions" }, resetBtn("取消会议", "取消该 Teams 会议？系统会通知申请人和面试官。取消后可重新选择时间。"), m));
    } else if (stage === "待申请人选") {
      wrap.append(kv([["状态", "待申请人选择"], ["有效期至", day(r.BookDue)], ["每场时长", `${r.Minutes || 30} 分钟`]]), list(offered),
        el("div", { class: "actions" }, resetBtn("撤回", "撤回后，申请人收到的预约链接将失效。确认撤回？"), m));
    } else if (stage === "待第二位勾") {
      wrap.append(kv([["状态", "待第二位面试官选择"], ["第二位面试官", r.SecondInterviewer || "部门负责人"]]),
        el("div", { class: "actions" }, openBtn("选择时间"), resetBtn("撤回"), m));
    } else {
      wrap.append(el("p", {}, BOOK_HINT[stage] ?? ""),
        el("p", { class: "muted small" }, "选择至少 3 个时间，由申请人确认其中一个"),
        el("div", { class: "actions" }, openBtn(stage ? "重新选择时间" : "选择时间"), m));
    }
    return el("div", { class: "round-booking" }, el("h3", {}, "面试时间"), wrap);
  }

  async function openCalendar(a, r, wrap, m) {
    const minutesSel = el("select", {}, [30, 45, 60].map((n) => el("option", { value: n, selected: n === (r.Minutes || 30) }, `${n} 分钟`)));
    const box = el("div", { class: "wk-box" });
    const picked = new Set();
    let weekStart = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; })();
    const first = new Date(weekStart);
    let info = null;
    const count = el("span", { class: "muted" });
    const send = el("button", { class: "btn primary", type: "button" }, "发送给申请人");
    const none = el("button", { class: "btn", type: "button" }, "均不可用");
    const prev = el("button", { class: "btn", type: "button" }, "← 上一周");
    const next = el("button", { class: "btn", type: "button" }, "下一周 →");
    const title = el("b", {});
    const grid = el("div", { class: "wk" });

    async function load() {
      grid.replaceChildren(el("p", { class: "muted" }, "加载中…"));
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
      title.textContent = `${ymd(weekStart)} 至 ${ymd(end)}（${zoneName()}）`;
      prev.disabled = weekStart <= first;
      next.disabled = (weekStart - first) / 86400000 >= 21;
      const notes = [];
      if (info.standIn) notes.push(el("p", { class: "note" }, "该职位待定，本轮面试由你安排并主持，会议将建在你的 Outlook 日历中"));
      if (!info.mayPick) notes.push(el("p", { class: "msg bad" }, `待 ${info.picker ? who(info.picker) : "面试安排人"} 选择时间`));
      if (!info.ready) notes.push(el("p", { class: "msg bad" }, ERR[info.error] || info.error));
      if (info.busyError && info.ready) notes.push(el("p", { class: "muted small" }, `无法读取 ${who(info.picker)} 的 Outlook 日历，请自行避开已有安排`));
      if (info.role === "second") notes.push(el("p", { class: "muted small" }, `请在 ${who(info.organizer)} 提供的时间（橙色框）中，取消你不可用的时间`));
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
                if (clash) { m.say(`与已选的 ${fmtLocal(clash)} 重叠（每场 ${minutes} 分钟）`, true); return; }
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
      count.textContent = `已选 ${picked.size} 个${picked.size < need ? `，至少 ${need} 个` : ""}。灰色为已有安排`;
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
        m.say(x.stage === "待第二位勾" ? "已发送给第二位面试官" : x.stage === "没有重合时间" ? "已通知人力跟进人重新选择时间" : "已发送给申请人");
        later(900);
      } catch (e) { m.say(errText(e), true); send.disabled = false; none.disabled = false; }
    };
    send.onclick = () => submit({ minutes: Number(minutesSel.value), slots: [...picked].sort() });
    none.onclick = () => { if (confirm("确认这些时间均不可用？系统会通知人力跟进人重新选择。")) submit({ none: true }); };
    box.append(el("div", { class: "wk-bar" }, prev, title, next, el("label", { class: "inline" }, "每场时长", minutesSel)), grid,
      el("div", { class: "actions" }, send, none, count));
    wrap.replaceChildren(box, m);
    await load();
  }

  // ------------------------------------------------------------ interviews of one application
  function interviewCard(a, d, s) {
    const reload = () => later(600);
    const rounds = d.interviews.filter((x) => x.JobCode === a.CurrentRole);
    const others = d.interviews.filter((x) => x.JobCode !== a.CurrentRole);
    const parts = [];
    if (!rounds.length) parts.push(empty(!s?.hasInterview ? "该岗位无面试"
      : waitingRound(a, d, s) ? "面试记录生成中…"
      : "状态改为「安排面试中」后开始面试"));
    rounds.forEach((r) => {
      const box = el("div", { class: "round" }, el("h3", {}, `第 ${r.Round || 1} 轮`, el("span", { class: "muted small" }, ` · 安排人：${who(r.Scheduler)}`)));
      // With booking, the time and Teams link are filled in by the system when the applicant chooses.
      const booking = d.can.booking && (r.InterviewResult || "待面试") === "待面试";
      if (booking) box.append(bookingPanel(a, r));
      if (d.can.interview) {
        const m = msgLine();
        const at = el("input", { type: "datetime-local", value: toLocalInput(r.InterviewAt), disabled: booking });
        const link = el("input", { type: "url", value: r.InterviewLink || "", placeholder: booking ? "申请人选定时间后自动生成" : "https://teams.microsoft.com/…", disabled: booking });
        const result = el("select", {}, ["待面试", "通过", "未通过"].map((x) => el("option", { value: x, selected: x === (r.InterviewResult || "待面试") }, x)));
        const note = el("textarea", { rows: 3 }, r.InterviewNote || "");
        const skills = el("textarea", { rows: 3 }, r.InterviewSkills || "");
        const b = el("button", { class: "btn primary", onclick: async () => {
          b.disabled = true;
          try {
            const body = { ver: r.ver, at: at.value ? new Date(at.value).toISOString() : "", link: link.value.trim(), result: result.value, note: note.value, skills: skills.value };
            const x = await api(`/v1/applications/${a.id}/interviews/${r.id}`, { method: "PATCH", body });
            m.say(x.changed ? (x.status && x.status !== a.RecruitStatus ? `已保存，申请状态：${x.status}` : "已保存") : "未作修改");
            if (x.changed) reload();
          } catch (e) { m.say(errText(e), true); } finally { b.disabled = false; }
        } }, "保存");
        box.append(el("div", { class: "form" },
          el("label", {}, "面试时间", at, el("small", {}, `按本机时区填写（${offset(new Date())}）`)),
          el("label", {}, "面试链接", link),
          el("label", {}, "面试结果", result, el("small", {}, "申请状态以最后一轮结果为准")),
          el("label", { class: "wide" }, "面试备注", note), el("label", { class: "wide" }, "技能点", skills)),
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
        try { const x = await api(`/v1/applications/${a.id}/interviews`, { method: "POST" }); m.say(`已添加第 ${x.round} 轮`); reload(); }
        catch (e) { m.say(errText(e), true); b.disabled = false; }
      } }, "添加一轮面试");
      parts.push(el("div", { class: "actions" }, b, m));
    }
    if (others.length) parts.push(el("details", {}, el("summary", {}, `其他岗位的面试记录（${others.length}）`),
      others.map((r) => kv([["岗位", r.JobCode], ["轮次", r.Round], ["时间", fmtLocal(r.InterviewAt)], ["结果", r.InterviewResult], ["备注", pre(r.InterviewNote)]]))));
    return el("section", { class: "card" }, el("h2", {}, "面试"), parts);
  }

  // ------------------------------------------------------------ written-test files of one job
  // Redraws itself after an upload, so what is typed elsewhere on the page stays.
  function materialsBox(j) {
    const box = el("div", { class: "stack-s" }, el("span", { class: "sk sk-sub" }));
    const base = `/v1/jobs/${encodeURIComponent(j.code)}/materials`;
    const HINT = { 笔试题目: "以邮件附件发送给申请人", 参考答案: "不会发送给申请人" };
    let queue = Promise.resolve(); // one upload at a time (12-20)
    async function draw(done = {}) {
      let files; try { ({ files } = await api(base, { nocache: true })); } catch (e) { box.replaceChildren(el("p", { class: "msg bad" }, e.message)); return; }
      box.hasTask = files.some((x) => x.type === "笔试题目");
      const rows = ["笔试题目", "参考答案"].map((type) => {
        const f = files.find((x) => x.type === type); const m = msgLine(); if (done[type]) m.say(done[type]);
        const input = el("input", { type: "file", accept: ".pdf,.docx", hidden: true, "aria-label": type, onchange: () => {
          const file = input.files[0]; if (!file) return;
          up.disabled = true; m.say("上传中…");
          queue = queue.then(async () => {
            try {
              const r = await api(base, { method: "POST", body: { type, file: { name: file.name, data: await fileToB64(file) } } });
              await draw({ [type]: type === "笔试题目" && r.ready ? "已上传，等待笔试的申请人将收到题目" : "已上传" });
            } catch (e) { m.say(errText(e), true); up.disabled = false; input.value = ""; }
          });
        } });
        const up = el("button", { class: `btn small${f || type === "参考答案" ? "" : " primary"}`, type: "button", onclick: () => input.click() }, f ? "替换" : "上传");
        const back = f?.earlier ? el("button", { class: "btn small", type: "button", onclick: async () => {
          if (!confirm(`将「${type}」恢复为上一版？`)) return;
          back.disabled = true;
          try { await api(`${base}/${encodeURIComponent(f.id)}/restore`, { method: "POST", body: {} }); await draw({ [type]: "已恢复上一版" }); } catch (e) { m.say(errText(e), true); back.disabled = false; }
        } }, "恢复上一版") : null;
        return el("div", { class: "material" },
          el("div", { class: "file-row" }, el("div", {}, el("b", {}, type === "参考答案" ? "参考答案（选填）" : type), el("small", { class: "muted" }, HINT[type]),
            f ? el("small", {}, f.name, el("span", { class: "muted" }, ` · 更新于 ${fmtTime(f.modified)}`)) : null),
          el("div", { class: "actions" }, f ? fileButton("查看", `${base}/${f.id}`, "small") : null, up, back)), input, m);
      });
      box.replaceChildren(...rows, el("p", { class: "muted small" }, "支持 PDF 和 Word（.docx），单个文件不超过 2.5 MB"));
    }
    draw();
    return box;
  }

  // ------------------------------------------------------------ 岗位 (12-25: 招募岗位 and 岗位设置 in one)
  // One row per position with its recruitment. HR has all of them, a unit's head those of the units they keep, and whoever
  // marks a job's tests has that job. The backend decides the same again (jobs.mjs, roles.mjs).
  const LACK = {
    description: "职位描述", requirements: "任职要求", probation: "适应期", hrLeadEmail: "人力跟进人", screenMethod: "简历筛选方式", interviewMethod: "面试方式", assessorEmail: "笔试、面试负责人",
    deadline_past: "有效的截止日期", role_stopped: "启用中的岗位", unit_stopped: "启用中的部门",
  };
  const needsTask = (j) => !!j.settings?.hasTest && j.settings.testMaterialStatus !== "已上传";
  const dash = () => el("span", { class: "dash" }, "—");
  const testTag = (j) => (!j ? dash() : !j.settings?.hasTest ? "不需要" : tag(needsTask(j) ? "待上传" : "已上传"));
  const keeps = (data, deptId) => !!data.can.edit || (data.can.propose || []).includes(deptId);
  const isOff = (r) => r.role?.status === "停用" || r.unit?.active === false; // a stopped unit takes its positions with it
  const POS_TABS = [
    ["all", "全部", (r) => !isOff(r)],
    ["wait", "待发布", (r) => r.job?.status === "待发布"],
    ["back", "已退回", (r) => !!r.job?.returnNote],
    ["live", "招募中", (r) => r.job?.status === "招募中"],
    ["test", "待上传笔试题", (r) => r.job?.status === "招募中" && needsTask(r.job)],
    ["paused", "已暂停", (r) => r.job?.status === "暂停"],
    ["draft", "草稿", (r) => r.job?.status === "草稿" && !isOff(r)],
    ["lack", "资料不全", (r) => ["草稿", "待发布"].includes(r.job?.status) && !isOff(r) && !!r.job.right && r.job.missing.some((x) => x === "description" || x === "requirements")],
    ["none", "未招募", (r) => !isOff(r) && r.role?.status === "启用" && (!r.job || r.job.status === "已关闭")],
    ["off", "已停用", isOff],
  ];
  function posRows(data, jobs) {
    const units = new Map(data.units.map((u) => [u.id, u])); const byRole = new Map();
    for (const j of jobs) { if (!byRole.has(j.roleId)) byRole.set(j.roleId, []); byRole.get(j.roleId).push(j); }
    const rows = [];
    for (const r of data.roles) {
      const all = byRole.get(r.id) || []; byRole.delete(r.id);
      if (!all.length && !keeps(data, r.deptId)) continue;
      const open = all.filter((j) => j.status !== "已关闭"); const list = open.length ? open : all.slice(0, 1);
      const unit = units.get(r.deptId);
      (list.length ? list : [null]).forEach((j) => rows.push({ role: r, unit, job: j, twin: open.length > 1 }));
    }
    for (const j of [...byRole.values()].flat()) rows.push({ role: null, unit: units.get(j.department?.id), job: j });
    return rows;
  }
  // What waits for me on this page: HR publishes and confirms positions, a department corrects and uploads.
  const posCount = (data, jobs) => (ME.isHR ? jobs.filter((j) => j.status === "待发布").length : jobs.filter((j) => j.right && j.own && (j.returnNote || (j.status === "招募中" && needsTask(j)))).length) + roleAsks(data);

  // The units somebody heads. A 超级管理员 who also heads one may keep every position but starts with their own (12-25);
  // 全部部门 is one choice away. One unit: that unit in the list; several: 我负责的部门.
  function ownUnits(data) {
    if (ME.isHR || !ME.isHead) return [];
    const mine = new Set(data.can.propose || []); return data.units.filter((u) => u.active && mine.has(u.id) && !mine.has(u.parentId));
  }
  async function positions(params, creating) {
    const [{ jobs }, data] = await Promise.all([api("/v1/jobs"), api("/v1/roles")]);
    const h = { el, api, refresh: () => route({ quiet: true }), me: ME.email };
    const rows = posRows(data, jobs); const tops = data.can.edit ? ownUnits(data) : []; const first = tops.length > 1 ? "mine" : tops[0]?.id || "";
    const st = { f: params.get("f") || "all", dept: params.get("dept") || first, q: params.get("q") || "" }; if (st.dept === "all" || (st.dept === "mine" && tops.length < 2)) st.dept = "";
    if (!POS_TABS.some(([k]) => k === st.f)) st.f = "all";
    setCount("jobs", posCount(data, jobs));
    // Units as the tree draws them: in use, and with something in them or below.
    const byId = new Map(data.units.map((u) => [u.id, u])); const kids = new Map();
    for (const u of data.units) { const k = byId.has(u.parentId) ? u.parentId : ""; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(u); }
    const below = (id) => [id, ...(kids.get(id) || []).flatMap((k) => below(k.id))];
    const has = new Set(rows.map((r) => r.unit?.id)); const order = [];
    const walk = (u, d) => { if (u.active && below(u.id).some((x) => has.has(x))) order.push([u, d]); (kids.get(u.id) || []).forEach((k) => walk(k, d + 1)); };
    (kids.get("") || []).forEach((u) => walk(u, 0));
    const place = new Map(order.map(([u], i) => [u.id, i])); rows.sort((a, b) => (place.get(a.unit?.id) ?? 999) - (place.get(b.unit?.id) ?? 999)); // unit by unit, as in 组织架构

    const total = el("span", { class: "count" }); const tabs = el("div", { class: "tabs", role: "tablist", "aria-label": "按状态筛选" }); const out = el("div", {});
    const keep = () => { const q = new URLSearchParams(Object.entries({ ...st, dept: st.dept === first ? "" : st.dept || "all" }).filter(([k, v]) => v && !(k === "f" && v === "all"))); history.replaceState(null, "", `#/jobs${q.toString() ? `?${q}` : ""}`); };
    const draw = () => {
      const inDept = st.dept === "mine" ? new Set(tops.flatMap((u) => below(u.id))) : st.dept ? new Set(below(st.dept)) : null; const q = st.q.toLowerCase();
      const base = rows.filter((r) => (!inDept || inDept.has(r.unit?.id)) && (!q || [r.role?.name, r.role?.nameEn, r.job?.name, r.job?.nameEn, r.job?.code, r.unit?.label].some((x) => String(x || "").toLowerCase().includes(q))));
      fill(tabs, POS_TABS.map(([k, label, test]) => {
        const n = base.filter(test).length; if (!n && k !== st.f && !["all", "live", "draft"].includes(k)) return null;
        return el("button", { type: "button", role: "tab", class: k === st.f ? "on" : null, "aria-selected": k === st.f ? "true" : "false", onclick: () => { st.f = k; keep(); draw(); } }, el("span", {}, label), el("span", { class: "muted num" }, String(n)));
      }));
      const list = base.filter(POS_TABS.find(([k]) => k === st.f)[2]);
      total.textContent = String((inDept ? rows.filter((r) => inDept.has(r.unit?.id)) : rows).filter((r) => !isOff(r)).length);
      const apps = list.some((r) => r.job?.seesApps);
      const cols = [["岗位", "id"], ["部门"], ["在任", null, true], ["笔试", null, true], ...(apps ? [["进行中申请", null, true]] : []), ["状态", "st"]];
      fill(out, card(null, list.length ? tbl(cols, list.map((r) => {
        const j = r.job; const href = j ? `#/jobs/${encodeURIComponent(j.code)}` : `#/roles/${r.role.id}`; const ask = r.role?.proposal || r.role?.pending;
        const sub = [j?.code, ...(j?.submitted ? [j.submitted.by, `提交于 ${day(j.submitted.on).slice(5)}`] : []), j?.returnNote ? "已退回" : "", j?.deptChanged ? "部门有修改" : "", r.twin ? "有多份招募内容" : ""].filter(Boolean);
        return { href, cells: [[el("a", { href }, r.role?.name || j.name), sub.length ? el("span", { class: "sub2" }, sub.map((x, i) => [i ? " · " : null, el("span", {}, x)])) : null], r.unit?.label || "—",
          r.role && r.role.status !== "待确认" ? String(r.role.people + r.role.concurrent) : dash(), testTag(j), ...(apps ? [j?.seesApps ? `${j.counts.active} / 共 ${j.counts.total}` : dash()] : []),
          isOff(r) ? tag("停用") : ask ? tag("待审批") : j ? tag(j.status) : el("span", { class: "muted" }, "未招募")] };
      })) : empty(rows.length ? "暂无符合条件的岗位" : "暂无你负责的岗位", rows.length && (st.q || st.dept !== first || st.f !== "all") ? [" ", el("a", { href: "#/jobs" }, "清除筛选")] : null)));
    };

    // New position: the unit first, then name and type; then straight to its recruitment.
    const own = order.filter(([u]) => u.active && keeps(data, u.id)); const canAdd = data.units.some((u) => u.active && keeps(data, u.id));
    const slot = el("div", {}); let timer = 0;
    const openNew = () => {
      const units = [...(own.length ? own : []), ...data.units.filter((u) => u.active && keeps(data, u.id) && !own.some(([x]) => x.id === u.id)).map((u) => [u, 0])];
      const form = el("div", {}); const close = () => slot.replaceChildren();
      const dept = el("select", { onchange: () => put() }, el("option", { value: "" }, "请选择"), units.map(([u]) => el("option", { value: u.id, selected: u.id === st.dept || units.length === 1 }, u.label)));
      const put = () => fill(form, dept.value ? AWDPIRoles.block(h, data, dept.value, { create: { onCancel: close, onDone: (x) => { if (x.status === "启用") location.hash = `#/roles/${x.id}`; } } })
        : el("div", { class: "actions" }, el("button", { class: "btn small", type: "button", onclick: close }, "取消")));
      fill(slot, card("新建岗位", el("div", { class: "form" }, el("label", {}, "部门", dept)), form)); put();
    };

    const asks = AWDPIRoles.waiting(data);
    show(
      head("岗位", total, canAdd ? el("button", { class: "btn primary", type: "button", onclick: openNew }, "新建岗位") : null),
      slot,
      asks.length ? el("section", { class: "card accent" }, el("h2", {}, data.can.edit ? "待审批" : "我的申请", el("span", { class: "count" }, String(asks.length))),
        el("ul", { class: "rows" }, asks.map((x) => el("li", {}, el("a", { class: "l1", href: `#/roles/${x.role.id}` }, el("span", {}, x.what)), el("div", { class: "l2" }, x.unit?.label || ""))))) : null,
      el("div", { class: "filters" },
        order.length > 1 ? el("label", {}, "部门", el("select", { onchange: (e) => { st.dept = e.target.value; keep(); draw(); } }, el("option", { value: "" }, "全部部门"), tops.length > 1 ? el("option", { value: "mine", selected: st.dept === "mine" }, "我负责的部门") : null,
          order.map(([u, d]) => el("option", { value: u.id, selected: u.id === st.dept }, `${"　".repeat(Math.min(d, 3))}${u.name}`)))) : null,
        el("label", {}, "搜索", el("input", { type: "search", value: st.q, placeholder: "岗位名称或编号", oninput: (e) => { clearTimeout(timer); timer = setTimeout(() => { st.q = e.target.value.trim(); keep(); draw(); }, 200); } }))),
      tabs, out,
    );
    draw(); if (creating && canAdd) openNew();
  }

  const FIELD_ZH = {
    result: "请选择结果", days: "延期天数", file: "请选择文件", note: "原因",
    name: "岗位名称", departmentId: "部门", roleType: "岗位类型", description: "职位描述", requirements: "任职要求", probation: "适应期", deadline: "截止日期",
    screenMethod: "简历筛选方式", leadBy: "招募主导方", interviewMethod: "面试方式", targetCount: "招募人数", bookingLink: "面试预约链接", hrLeadEmail: "人力跟进人",
    assessorEmail: "笔试、面试负责人", start: "任期开始日期", end: "任期结束日期须晚于开始日期", entity: "签约机构", termEnd: "任期结束日期", startDate: "开始日期", makeHead: "该部门已有负责人，或岗位类型不是负责人", template: "邮件", accountMode: "工作账号", status: "状态",
    personType: "人员类型", accountName: "账号用户名", type: "变动类型", effectiveDate: "生效日期", reason: "原因", toDeptId: "新部门",
    recommend: "是否推荐加入校友会", recommendNote: "不推荐的原因", handedOver: "交接已完成", alumniEmail: "联系邮箱",
    toRole: "新岗位", role_held: "已担任该岗位", extra: "副岗位有误或超过 5 个", sideRole: "副岗位", newTermEnd: "新任期结束日期", opinion: "意见", roleId: "岗位",
    legalNameZh: "中文法定姓名", givenNameEn: "英文名", familyNameEn: "英文姓", deptId: "部门", role: "岗位", note: "说明", no_change: "未作修改",
  };

  // 人力跟进人 / 笔试、面试负责人: a position from the list (12-30: every unit's head, every position in HR), held by somebody
  // or 待定; or a person, by name or work address, from the UK directory and 人员档案 (12-19).
  // interview(): "" when this person holds no interviews for the job, else what they do ("约面试", "一起面试"); then
  // the check also says whether their calendar can take the Teams meeting.
  let PICKER_SEQ = 0;
  const CAL_HINT = {
    ok: "", calendar_not_in_group: "系统无法使用该账号的日历，请联系 IT",
    calendar_no_mailbox: "该账号没有邮箱，无法创建面试会议", calendar_no_tenant: "该邮箱不是 AWDPI 工作邮箱，无法创建面试会议",
    calendar_not_set_up: "该账号地区尚未启用面试日历，请联系 IT", calendar_unavailable: "暂时无法查询日历，不影响保存",
  };
  // The second interviewer of a 群面 is only invited: the meeting is in the HR lead's calendar.
  const CAL_HINT_SECOND = {
    ok: "", calendar_not_in_group: "无法读取该成员的日历，请自行确认其空闲时间",
    calendar_no_mailbox: "该账号没有邮箱，无法接收会议邀请", calendar_no_tenant: "", calendar_not_set_up: "", calendar_unavailable: "",
  };
  // value: as the backend shows it ({ value, post, name, email }) or null. seats: the positions to choose from. unitId: whose come first.
  function seatPicker({ value = null, seats = [], unitId = "", interview = () => "", prefer = "" }) {
    const id = `picker${++PICKER_SEQ}`;
    const input = el("input", { type: "text", autocomplete: "off", spellcheck: "false", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": id, placeholder: "选择职位，或输入部门、职位、姓名" });
    const list = el("ul", { class: "picker-list", id, role: "listbox", hidden: true });
    const note = el("small", { class: "picker-who", "aria-live": "polite" });
    let cur = null; let items = []; let nodes = []; let active = -1; let timer = 0; let seq = 0; let checked = "";
    const label = (p) => (p.post ? `${postText(p.post)}${inPost(p.name)}` : [p.name || p.email, p.nameZh ? `（${p.nameZh}）` : ""].join(""));
    const put = (p) => { cur = p; input.value = p ? label(p) : ""; checked = ""; };
    const typed = () => input.value.trim();
    const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); active = -1; };
    const mark = (i, scroll = true) => {
      active = i; nodes.forEach((li, k) => li.setAttribute("aria-selected", k === i ? "true" : "false"));
      if (nodes[i]) { input.setAttribute("aria-activedescendant", nodes[i].id); if (scroll) nodes[i].scrollIntoView({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant");
    };
    const hay = new Map(seats.map((x) => [x, [x.post, postText(x.post), x.name, x.email, x.name ? "" : "待定 to be confirmed"].join(" ").toLowerCase()]));
    const groups = (q) => {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean); const hit = seats.filter((x) => words.every((w) => hay.get(x).includes(w)));
      const own = hit.filter((x) => x.unitId === unitId), rest = hit.filter((x) => x.unitId !== unitId);
      return [["本部门", own], ["人力资源与行政部", rest.filter((x) => x.hr)], ["各部门负责人", rest.filter((x) => !x.hr)]];
    };
    const show = (gs, more = "") => {
      items = []; nodes = []; const out = [];
      for (const [title, ps] of gs) {
        if (!ps.length) continue; out.push(el("li", { class: "picker-group", role: "presentation" }, title));
        for (const p of ps) {
          const li = el("li", { id: `${id}-${items.length}`, role: "option", "aria-selected": "false", onmousedown: (e) => { e.preventDefault(); pick(p); } },
            el("span", { class: "picker-name" }, p.post ? [el("span", {}, postText(p.post)), el("span", { class: p.name ? "" : "vacant" }, inPost(p.name))] : [label(p), p.guest ? el("em", {}, "访客") : null]),
            p.post ? null : el("span", { class: "picker-sub" }, [p.email, p.department].filter(Boolean).join(" · ")));
          items.push(p); nodes.push(li); out.push(li);
        }
      }
      if (!items.length || more) out.push(el("li", { class: "picker-none", role: "presentation" }, more || "未找到，请填写完整工作邮箱"));
      fill(list, out); list.hidden = false; input.setAttribute("aria-expanded", "true");
    };
    const open = (all) => {
      if (input.disabled) return; clearTimeout(timer); const q = all ? "" : typed(), mine = ++seq; const gs = groups(q);
      const wide = q.length >= 2; show(gs, wide ? "正在查找其他成员…" : ""); const at = cur ? items.findIndex((x) => (x.value && x.value === cur.value) || (!cur.post && x.email === cur.email)) : -1;
      if (all) { mark(at, at >= 0); if (at < 0) list.scrollTop = 0; } else mark(items.length ? 0 : -1);
      if (!wide) return;
      timer = setTimeout(async () => {
        let people = [], failed = false;
        try { const r = await api(`/v1/accounts/people?q=${encodeURIComponent(q)}&prefer=${encodeURIComponent(prefer || unitId || "")}`, { nocache: true }); people = r.people || []; failed = !!r.partial && !people.length; } catch { failed = true; }
        if (mine !== seq || list.hidden) return;
        const has = new Set(gs.flatMap(([, ps]) => ps.map((x) => x.email)).filter(Boolean)); const keep = active;
        show([...gs, ["其他成员", people.filter((p) => !has.has(p.email))]], failed ? "暂时无法搜索，请填写完整工作邮箱" : ""); mark(keep >= 0 ? keep : items.length ? 0 : -1);
      }, 250);
    };
    const say = (text, bad) => { fill(note, text); note.className = `picker-who${bad === "warn" ? " warn" : bad ? " bad" : ""}`; };
    // Who that is, and (for an interviewer) whether the calendar works.
    const check = async (force) => {
      const t = typed(); if (!t) cur = null; const role = interview(); const key = `${cur?.value || cur?.email || t}|${role}`;
      if (!force && key === checked) return; checked = key; input.classList.remove("bad-field");
      if (!t) { say(""); return; }
      if (cur?.post && !cur.email) { say("待定：到位前由人力资源与行政部代为处理，到位后自动转交", "warn"); return; }
      const v = cur?.email || t.toLowerCase();
      if (!EMAIL_FULL.test(v)) { say("请从列表中选择，或填写完整工作邮箱", true); return; }
      say("检查中…");
      try {
        const r = await api(`/v1/accounts/person?email=${encodeURIComponent(v)}${role ? "&interview=1" : ""}`, { nocache: true });
        if (checked !== key) return;
        if (!r.found) { say("未找到该账号，请检查工作邮箱或联系 IT", true); if (!cur?.post) input.classList.add("bad-field"); return; }
        if (!cur) put({ value: v, name: r.name || v, email: v }); checked = `${cur.value || cur.email}|${role}`;
        const second = role === "一起面试"; const hint = role ? ((second ? CAL_HINT_SECOND : CAL_HINT)[r.calendar] ?? (second ? "" : CAL_HINT.calendar_unavailable)) : "";
        say([el("span", {}, v), role && r.calendar === "ok" ? [" · ", el("span", {}, "日历可用")] : null, hint ? [" · ", el("span", {}, hint)] : null],
          !hint ? false : r.calendar === "calendar_unavailable" || (second && r.calendar === "calendar_not_in_group") ? "warn" : true);
      } catch { if (checked === key) say(""); }
    };
    const pick = (p) => { put(p.post ? p : { ...p, value: p.email }); close(); check(); input.dispatchEvent(new Event("change", { bubbles: true })); };
    input.addEventListener("input", () => { cur = null; checked = ""; say(""); open(false); });
    input.addEventListener("focus", () => { input.select(); open(true); });
    input.addEventListener("mousedown", () => { if (document.activeElement === input && list.hidden) open(true); });
    input.addEventListener("keydown", (e) => {
      if (list.hidden) { if (e.key === "ArrowDown") { e.preventDefault(); open(true); } return; }
      if (e.key === "ArrowDown" && items.length) { e.preventDefault(); mark((active + 1) % items.length); }
      else if (e.key === "ArrowUp" && items.length) { e.preventDefault(); mark((active - 1 + items.length) % items.length); }
      else if (e.key === "Enter") { e.preventDefault(); if (items[active]) pick(items[active]); }
      else if (e.key === "Escape") { e.preventDefault(); close(); }
    });
    input.addEventListener("blur", () => { setTimeout(() => { seq++; close(); check(); }, 120); });
    if (value) { put(value); if (value.post && !value.email) check(); else if (interview()) check(); else if (value.post) say(value.email); }
    return {
      node: el("div", { class: "picker" }, input, list, note), input,
      // What is saved: 「unit:18|address」, an address, or what was typed and is neither (the backend refuses it).
      value: () => (cur ? cur.value || cur.email : typed().toLowerCase()),
      recheck() { if (typed()) check(); },
    };
  }
  const EMAIL_FULL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

  // ------------------------------------------------------------ one position: its recruitment, tests, process and record
  // code = a recruitment, or roleId = a position that has none open. A page with something unsaved asks before a link leaves it.
  let UNSAVED = null;
  view.ownerDocument.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[href]"); if (!a || !UNSAVED?.() || a.target === "_blank" || e.metaKey || e.ctrlKey) return;
    if (confirm("有未保存的修改，确认离开？")) UNSAVED = null; else { e.preventDefault(); e.stopPropagation(); }
  }, true);
  window.addEventListener("beforeunload", (e) => { if (UNSAVED?.()) e.preventDefault(); });

  async function positionPage(code, roleId) {
    const [jl, data, opts, posts] = await Promise.all([api("/v1/jobs"), api("/v1/roles"), ME.isHR ? getOptions() : null, api("/v1/accounts/seats").then((x) => x.seats || [], () => [])]);
    const j = code ? jl.jobs.find((x) => x.code === code) : null;
    if (code && !j) throw new ApiError(404, "not_found");
    if (j && !j.right) return jobView(j);
    const r = data.roles.find((x) => x.id === (j ? j.roleId : roleId)) || null;
    if (!j) {
      const open = r && jl.jobs.find((x) => x.roleId === r.id && x.status !== "已关闭");
      if (open) { location.replace(`#/jobs/${encodeURIComponent(open.code)}`); return; }
      if (!r || !keeps(data, r.deptId)) throw new ApiError(404, "not_found");
    }
    const unit = data.units.find((u) => u.id === (r?.deptId || j?.department?.id)); const status = j?.status || "草稿"; const hr = ME.isHR; const s = j?.settings || {};
    const title = r?.name || j.name; const live = status === "招募中" || status === "暂停"; const closed = status === "已关闭";
    // A position that is only proposed, stopped, or 管理层 for somebody else has no recruitment to write.
    const mayWrite = !closed && (j ? true : r.status === "启用" && !!unit?.active && (r.kind !== "管理层" || ME.isOrgAdmin));
    const mgmtLocked = r?.kind === "管理层" && !ME.isOrgAdmin; const canEdit = mayWrite && !mgmtLocked;
    const roleBox = r && keeps(data, r.deptId) ? card(h2c("岗位"), AWDPIRoles.block({ el, api, me: ME.email, refresh: () => { if (!UNSAVED?.()) route({ quiet: true }); } }, data, r.deptId, { only: r.id })) : null;
    const crumb = el("p", { class: "crumb" }, el("a", { href: "#/jobs" }, "岗位"), " / ", unit ? el("a", { href: `#/jobs?dept=${unit.id}` }, unit.label) : j?.code || "");
    const older = r ? jl.jobs.filter((x) => x.roleId === r.id && x.code !== j?.code) : [];
    const olderCard = older.length ? card(h2c("其他招募", older.length), el("ul", { class: "rows" }, older.map((x) => el("li", {}, el("a", { class: "l1", href: `#/jobs/${encodeURIComponent(x.code)}` }, el("span", {}, x.code), tag(x.status)))))) : null;
    if (!j && !canEdit) { show(crumb, head(title, r.status === "停用" ? tag("停用") : r.proposal || r.pending ? tag("待审批") : null), roleBox, olderCard); return; }

    const F = {}; const errs = {};
    const fld = (key, label, input, help, wide) => {
      F[key] = input; errs[key] = el("small", { class: "err" }); if (!canEdit) { input.disabled = true; input.removeAttribute("placeholder"); }
      return el("label", { class: wide ? "wide" : "" }, label, input, help ? el("small", {}, help) : null, errs[key]);
    };
    const inp = (v, max, x = {}) => el("input", { value: v ?? "", maxlength: max, ...x }); const area = (rows, v) => el("textarea", { rows }, v || "");
    const sel = (list, value, blank) => el("select", {}, blank ? el("option", { value: "" }, blank) : null, list.map((x) => el("option", { value: x, selected: x === value }, x)));
    const picked = (key, p) => { F[key] = p.input; if (!canEdit) p.input.disabled = true; return p; };
    const box = (checked, locked, onchange) => el("input", { type: "checkbox", checked: !!checked, disabled: !canEdit || locked, onchange });

    // ---- 公开信息
    const pub = card(el("h2", {}, "公开信息", el("small", {}, "显示在官网申请页")), el("div", { class: "form" },
      fld("weeklyHours", "每周时长", inp(j?.weeklyHours, 60, { placeholder: "如：每周 5–8 小时" })), fld("location", "工作地点", inp(j?.location, 160, { placeholder: "如：远程" })),
      fld("languages", "语言要求", inp(j?.languages, 200), null, true),
      fld("description", "职位描述 *", area(6, j?.description), null, true), fld("requirements", "任职要求 *", area(5, j?.requirements), null, true), fld("plus", "加分项", area(3, j?.plus), null, true)));

    // ---- 笔试与面试. Once published it is HR's to change (it changes what applicants go through).
    const locked = !hr && live; const ivMethod = () => (F.hasInterview.checked && F.interviewMethod ? F.interviewMethod.value : s.interviewMethod || "");
    const dflt = s.assessorDefault || (!j && (posts.find((x) => x.key === `unit:${unit?.id}`) || unit?.head)) || null;
    F.hasTest = box(j ? s.hasTest : false, locked, () => drawTest()); F.hasInterview = box(j ? s.hasInterview : true, locked, () => { drawFlow(); repick(); });
    const assessorPick = picked("assessorEmail", seatPicker({ value: s.assessor, seats: posts, unitId: unit?.id || "",
      interview: () => (!F.hasInterview.checked ? "" : /负责人面试/.test(ivMethod()) ? "约面试" : /群面/.test(ivMethod()) ? "一起面试" : "") }));
    if (locked) assessorPick.input.disabled = true;
    const testBox = el("div", { class: "wide" });
    const drawTest = () => fill(testBox, !F.hasTest.checked ? null : j ? (testBox.files ||= materialsBox(j)) : el("p", { class: "muted small" }, "保存后可上传笔试题"));
    errs.assessorEmail = el("small", { class: "err" });
    const tests = card(el("h2", {}, "笔试与面试", el("small", {}, "申请人不可见")), el("div", { class: "form" },
      el("label", { class: "check" }, F.hasTest, el("span", {}, "需要笔试")), el("label", { class: "check" }, F.hasInterview, el("span", {}, "需要面试")),
      testBox,
      el("label", {}, "笔试、面试负责人", assessorPick.node, el("small", {}, dflt ? ["未填写时为：", seat(dflt)] : "负责阅卷和面试，可查看进入笔试、面试的申请"), errs.assessorEmail),
      fld("targetCount", "招募人数", el("input", { type: "number", min: 0, max: 999, value: s.targetCount ?? "" }),
        [live && j.counts.signed ? el("span", {}, `已签协议 ${j.counts.signed} 人。`) : null, el("span", {}, "签协议的人数达到后，自动暂停招募；留空则不自动暂停")]),
      fld("persona", "人选要求", area(3, s.persona), null, true)),
      locked ? el("p", { class: "muted small" }, "岗位已发布，笔试和面试安排由人力资源与行政部修改") : null);
    if (locked) { F.hasTest.disabled = true; F.hasInterview.disabled = true; }

    // ---- 流程设置
    let drawFlow = () => {}; let repick = () => assessorPick.recheck(); let flowCard; let hrPick;
    if (hr) {
      const C = opts.choices; const mePost = posts.find((x) => x.hr && x.email === ME.email);
      hrPick = picked("hrLeadEmail", seatPicker({ value: s.hrLead || (canEdit ? mePost || { value: ME.email, name: ME.name, email: ME.email } : null), seats: posts.filter((x) => x.hr), prefer: "hr",
        interview: () => (F.hasInterview.checked && /人力面试|群面/.test(ivMethod()) ? "约面试" : "") }));
      repick = () => { hrPick.recheck(); assessorPick.recheck(); };
      F.needLetter = box(s.needLetter); errs.hrLeadEmail = el("small", { class: "err" });
      const iv = el("div", { class: "form" }, fld("interviewMethod", "面试方式 *", sel(C.interviewMethod, s.interviewMethod, "请选择"), "负责人面试由笔试、面试负责人安排，其余由人力跟进人安排"),
        fld("bookingLink", "面试预约链接", el("input", { type: "url", value: s.bookingLink || "", placeholder: "https://…" }), "选填，写入面试通知"));
      F.interviewMethod.addEventListener("change", () => repick());
      flowCard = card(el("h2", {}, "流程设置", el("small", {}, "由人力资源与行政部填写")), el("div", { class: "form" },
        el("label", {}, "人力跟进人 *", hrPick.node, el("small", {}, "跟进该岗位的全部申请"), errs.hrLeadEmail),
        fld("screenMethod", "简历筛选方式 *", sel(C.screenMethod, s.screenMethod, "请选择"), "含「部门」时，笔试、面试负责人可查看全部申请"),
        fld("leadBy", "招募主导方 *", sel(C.leadBy || ["人力主导", "部门主导"], s.leadBy || "人力主导"), "部门主导时，笔试、面试负责人可查看全部申请信息（含联系方式），并决定筛选和面试结果"),
        fld("probation", "适应期 *", sel(C.probation, j?.probation || "三个月")),
        fld("deadline", "截止日期", el("input", { type: "date", value: j?.deadline || "" }), "到期后自动下架，留空则长期有效"),
        el("label", { class: "check" }, F.needLetter, el("span", {}, "需要聘书"))), iv);
      drawFlow = () => { iv.hidden = !F.hasInterview.checked; };
    } else {
      const none = (v) => v || el("span", { class: "muted" }, "未设置");
      flowCard = card(el("h2", {}, "流程设置", el("small", {}, "由人力资源与行政部填写")), kv([["人力跟进人", none(s.hrLead ? seat(s.hrLead) : "")], ["简历筛选方式", none(s.screenMethod)], ["招募主导方", none(s.leadBy)],
        ["面试方式", s.hasInterview ? none(s.interviewMethod) : ""], ["适应期", none(j?.probation)], ["截止日期", j?.deadline || "不限"], ["需要聘书", yes(s.needLetter)]]));
    }
    drawTest(); drawFlow();

    // ---- saving. The department's part and HR's part go with a version each, so one never overwrites the other.
    const content = () => ({ weeklyHours: F.weeklyHours.value.trim(), location: F.location.value.trim(), languages: F.languages.value.trim(), description: F.description.value.trim(), requirements: F.requirements.value.trim(),
      plus: F.plus.value.trim(), persona: F.persona.value.trim(), targetCount: F.targetCount.value, hasTest: F.hasTest.checked, hasInterview: F.hasInterview.checked, assessorEmail: assessorPick.value() });
    const flow = () => (hr ? { hrLeadEmail: hrPick.value(), screenMethod: F.screenMethod.value, leadBy: F.leadBy.value, interviewMethod: F.interviewMethod.value, probation: F.probation.value,
      deadline: F.deadline.value, needLetter: F.needLetter.checked, bookingLink: F.bookingLink.value.trim() } : null);
    const c0 = JSON.stringify(content()), f0 = JSON.stringify(flow());
    // What HR's part looks like as stored: values the page filled in by itself are saved with the next save.
    const filled = hr && canEdit && (!j || !s.hrLead || !j.probation);
    UNSAVED = () => view.contains(pub) && canEdit && (JSON.stringify(content()) !== c0 || JSON.stringify(flow()) !== f0);
    const lack = () => {
      const c = content(), f = flow(); const out = (["description", "requirements"]).filter((k) => !c[k]);
      if (hr) { for (const k of ["hrLeadEmail", "screenMethod", "probation"]) if (!f[k]) out.push(k); if (c.hasInterview && !f.interviewMethod) out.push("interviewMethod"); if ((c.hasTest || c.hasInterview) && !c.assessorEmail && !dflt) out.push("assessorEmail"); }
      return [...out, ...(j?.missing || []).filter((x) => /_stopped$/.test(x) || (hr && x === "deadline_past" && f.deadline === (j?.deadline || "")))];
    };
    async function save() {
      if (!canEdit) return j.code;
      if (!j) { const x = await api("/v1/jobs", { method: "POST", body: { roleId: r.id, content: content(), ...(hr ? { flow: flow() } : {}) } }); return x.code; }
      const body = {};
      if (JSON.stringify(content()) !== c0) { body.content = content(); body.contentVer = j.contentVer; }
      if (hr && (filled || JSON.stringify(flow()) !== f0)) { body.flow = flow(); body.flowVer = j.flowVer; }
      if (body.content || body.flow) await api(`/v1/jobs/${encodeURIComponent(j.code)}`, { method: "PATCH", body });
      return j.code;
    }
    const msg = el("p", { class: "msg", role: "status", "aria-live": "polite" }); const say = (t, bad) => { msg.textContent = t; msg.className = `msg ${bad ? "bad" : "ok"}`; };
    const mark = (e) => {
      Object.values(errs).forEach((n) => { n.textContent = ""; }); view.querySelectorAll(".bad-field").forEach((n) => n.classList.remove("bad-field"));
      let first = null;
      for (const k of e?.fields || []) if (errs[k]) { errs[k].textContent = e.code === "person_not_found" ? "未找到该账号" : e.code === "incomplete" ? "请填写" : "请检查"; F[k].classList.add("bad-field"); first ||= F[k]; }
      first?.focus();
    };
    const buttons = [];
    // action: "" only saves. ok: what the page says afterwards.
    const run = async (action, ok, { body = {}, ask = "", skip = false } = {}) => {
      if (ask && !confirm(ask)) return;
      buttons.forEach((b) => { b.disabled = true; }); mark(null); msg.textContent = "处理中…"; msg.className = "msg"; let c = j?.code;
      try {
        if (!skip) c = await save();
        UNSAVED = null;
        if (action) await api(`/v1/jobs/${encodeURIComponent(c)}/act`, { method: "POST", body: { action, from: status, ...body } });
        say(ok);
        setTimeout(() => { const to = action === "delete" ? (r ? `#/roles/${r.id}` : "#/jobs") : `#/jobs/${encodeURIComponent(c)}`; if (location.hash === to) route({ quiet: true }); else location.replace(to); }, 700);
      } catch (e) {
        if (c && c !== j?.code) { UNSAVED = null; say(`已保存。${e.message}`, true); setTimeout(() => location.replace(`#/jobs/${encodeURIComponent(c)}`), 1800); return; } // the draft is there, only the step after it failed
        say(e.code === "incomplete" ? `还缺：${e.fields.map((x) => LACK[x] || x).join("、")}` : e.message, true); mark(e); buttons.forEach((b) => { b.disabled = false; });
      }
    };
    const button = (label, on, cls = "") => { const b = el("button", { class: `btn ${cls}`, type: "button", onclick: on }, label); buttons.push(b); return b; };
    // A step that needs a reason: the box opens above the buttons.
    const reasonBox = el("div", {});
    const withReason = (label, hint, go) => {
      const t = el("textarea", { rows: 3, maxlength: 500, "aria-label": hint });
      fill(reasonBox, card(label, el("label", { class: "field" }, hint, t), el("div", { class: "actions" }, button(label, () => { if (!t.value.trim()) { t.classList.add("bad-field"); t.focus(); return; } go(t.value.trim()); }, "primary"), el("button", { class: "btn", type: "button", onclick: () => reasonBox.replaceChildren() }, "取消"))));
      t.focus();
    };
    const publish = (label) => button(label, () => {
      const m = lack(); if (m.length) { say(`还缺：${m.map((x) => LACK[x] || x).join("、")}`, true); mark({ code: "incomplete", fields: m }); return; }
      const task = F.hasTest.checked && !testBox.files?.hasTask;
      run("publish", "已发布", { ask: task ? "笔试题尚未上传，申请人须等上传后才能收到题目。确认发布到官网？" : status === "草稿" || status === "待发布" ? "确认发布到官网？" : "" });
    }, "primary");
    const submit = () => button("提交发布", () => {
      const m = lack().filter((x) => x === "description" || x === "requirements" || /_stopped$/.test(x)); if (m.length) { say(`还缺：${m.map((x) => LACK[x] || x).join("、")}`, true); mark({ code: "incomplete", fields: m }); return; }
      run("submit", "已提交，待人力资源与行政部发布");
    }, "primary");
    const saveBtn = (label = "保存", cls = "") => button(label, () => run("", "已保存"), cls);
    const del = j?.canDelete ? button(closed ? "删除" : "删除草稿", () => run("delete", "已删除", { skip: true, ask: `删除「${title}」的招募内容？删除后可在 SharePoint 回收站恢复` }), "danger") : null;
    const close = () => button("关闭招募", () => run("close", "已关闭", { ask: live ? `关闭「${title}」的招募？官网将下架该岗位，已收到的申请不受影响` : `关闭「${title}」的招募？` }), "danger");
    const askFor = (want) => button(`申请${want}`, () => withReason(`申请${want}招募`, "原因", (note) => run("ask", "已提交，待人力资源与行政部处理", { body: { want, note } })));
    const again = () => button("重新招募", () => run("reopen", "已转为草稿", { skip: true }), "primary");
    const bar = mgmtLocked ? [] : closed ? [r?.status === "启用" && unit?.active ? again() : null, del].filter(Boolean)
      : hr ? {
        草稿: [publish("发布到官网"), saveBtn("保存草稿"), del], 待发布: [publish("发布到官网"), saveBtn(), button("退回修改", () => withReason("退回修改", "退回原因", (note) => run("return", "已退回", { body: { note } })))],
        招募中: [saveBtn("保存", "primary"), button("暂停招募", () => run("pause", "已暂停", { ask: `暂停「${title}」的招募？官网将暂时下架该岗位` })), close()], 暂停: [publish("恢复招募"), saveBtn(), close()],
      }[status]
        : { 草稿: [submit(), saveBtn("保存草稿"), del], 待发布: [saveBtn("保存", "primary"), button("撤回提交", () => run("withdraw", "已撤回"))], 招募中: [saveBtn("保存", "primary"), askFor("暂停"), askFor("关闭")], 暂停: [saveBtn("保存", "primary"), askFor("关闭")] }[status];

    // ---- what is still missing, as it is typed
    const need = el("span", { class: "muted small" });
    const drawNeed = () => {
      if (!canEdit || live) { need.textContent = ""; return; }
      const m = lack().map((x) => LACK[x] || x); need.textContent = m.length ? `还缺：${m.join("、")}` : "";
    };
    for (const c of [pub, tests, flowCard]) for (const t of ["input", "change", "focusout"]) c.addEventListener(t, drawNeed);
    const note = [
      j?.returnNote ? el("p", { class: "note bad" }, el("b", {}, "已退回："), el("span", {}, j.returnNote)) : null,
      j?.submitted ? el("p", { class: "note" }, `${j.submitted.by} 于 ${fmtTime(j.submitted.on)} 提交，待人力资源与行政部发布`) : null,
      status === "暂停" && s.targetCount > 0 && j.counts.signed >= s.targetCount ? el("p", { class: "note" }, el("b", {}, "已招满："), el("span", {}, `已签协议 ${j.counts.signed} 人，招募人数 ${s.targetCount} 人。`), el("span", {}, hr ? "如需继续招募，请先调高招募人数，再点「恢复招募」" : "如需继续招募，请先调高招募人数，再请人力资源与行政部恢复")) : null,
      older.some((x) => x.status !== "已关闭") && !closed ? el("p", { class: "note" }, "该岗位有多份未关闭的招募，请保留一份") : null,
    ];
    show(crumb,
      head(title, tag(j ? status : "未招募"), j?.seesApps && (live || j.counts.total) ? el("a", { class: "btn", href: `#/apps?job=${encodeURIComponent(j.code)}` }, `查看申请（${j.counts.total}）`) : null,
        j?.counts.pool ? el("a", { class: "btn", href: `#/pool?role=${encodeURIComponent(j.roleId)}` }, `人才库（${j.counts.pool}）`) : null),
      j ? el("p", { class: "sub" }, el("span", {}, j.code), j.publicName !== title ? [" · ", el("span", {}, `官网显示为「${j.publicName}」`)] : null) : null,
      note, pub, tests, flowCard, roleBox, j ? historyCard(j) : null, olderCard, reasonBox,
      bar.length ? el("div", { class: "actions sticky" }, bar, msg, need) : null);
    drawNeed();
  }

  // 修改记录: who changed what, with the text before and after. Read when it is opened.
  function historyCard(j) {
    const body = el("div", {}); let read = false;
    const long = (f) => (f.from + f.to).length > 60 || /\n/.test(f.from + f.to);
    const d = el("details", { ontoggle: async () => {
      if (!d.open || read) return; read = true; fill(body, el("span", { class: "sk sk-sub" }));
      try {
        const x = await api(`/v1/jobs/${encodeURIComponent(j.code)}/history`, { nocache: true });
        const london = (at) => new Date(at).toLocaleString("sv-SE", { timeZone: "Europe/London" }).slice(0, 16); const first = x.history.length ? london(x.history[x.history.length - 1].at) : "";
        // The log has every line; those older than the first full entry are shown as they are.
        const old = first ? String(x.log || "").split(/\n+/).filter((l) => !(l.slice(0, 16) >= first)).join("\n") : x.log;
        fill(body, x.history.length ? el("ul", { class: "log" }, x.history.map((e) => el("li", {}, el("time", {}, london(e.at)), el("div", {},
          el("span", {}, el("span", {}, e.by), e.side ? [" · ", el("span", {}, e.side === "hr" ? "人力资源与行政部" : "部门")] : null, " · ", el("span", {}, e.what), (e.fields || []).map((f, i) => [i ? el("span", {}, "、") : " ", el("span", {}, f.label)])), e.note ? el("div", { class: "muted" }, e.note) : null,
          (e.fields || []).map((f) => (long(f) ? el("details", {}, el("summary", {}, `查看${f.label}的修改`), el("small", { class: "muted" }, "修改前"), pre(f.from || "（空）"), el("small", { class: "muted" }, "修改后"), pre(f.to || "（空）"))
            : el("div", { class: "muted" }, `${f.label}：${f.from || "（空）"} → ${f.to || "（空）"}`))))))) : null,
        old ? logList(old) : null, !x.history.length && !old ? empty("暂无记录") : null);
      } catch (e) { read = false; fill(body, el("p", { class: "msg bad" }, e.message)); }
    } }, el("summary", {}, "修改记录"), body);
    return card(null, d);
  }

  function jobView(j) {
    const s = j.settings || {};
    show(
      el("p", { class: "crumb" }, el("a", { href: "#/jobs" }, "岗位"), " / ", j.code),
      head(`${j.code} ${j.name}`, tag(j.status), el("a", { class: "btn primary", href: `#/apps?job=${encodeURIComponent(j.code)}` }, `查看申请（${j.counts.total}）`)),
      el("section", { class: "card" }, el("h2", {}, "岗位信息"), kv([["部门", j.department?.name], ["岗位类型", j.roleType], ["适应期", j.probation], ["每周时长", j.weeklyHours],
        ["工作地点", j.location], ["截止日期", j.deadline || "不限"], ["职位描述", pre(j.description)], ["任职要求", pre(j.requirements)], ["加分项", pre(j.plus)]])),
      el("section", { class: "card" }, el("h2", {}, "招募设置"), kv([["人力跟进人", seat(s.hrLead)], ["笔试、面试负责人", seat(s.assessor)], ["招募主导方", s.leadBy], ["简历筛选方式", s.screenMethod],
        ["需要笔试", yes(s.hasTest)], ["笔试材料", s.hasTest ? s.testMaterialStatus : ""], ["需要面试", yes(s.hasInterview)], ["面试方式", s.interviewMethod],
        ["人选要求", pre(s.persona)]])),
      s.hasTest ? card("笔试材料", materialsBox(j)) : null,
      el("p", { class: "muted small" }, "如需修改，请联系人力跟进人"),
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
      parts.push(el("p", { class: "muted" }, "带薪和实习人员线下签署。请将已签署的协议上传至协议库，再在「入职办理」中标记已签署。"));
      return el("section", { class: "card" }, el("h2", {}, "录用通知与协议"), parts);
    }
    if (signed) {
      parts.push(kv([["签署日期", day(a.ContractSignedAt)], ["协议 PDF", a.AgreementsMailed ? `已发送（${fmtTime(a.AgreementsMailed)}）` : "生成中…"]]));
      const list = el("div", { class: "files" }, el("span", { class: "muted" }, "加载中…"));
      parts.push(list);
      const isPdf = (f) => /\.pdf$/i.test(f.name);
      api(`/v1/applications/${a.id}/agreements`).then((r) => {
        const files = [...r.files.filter(isPdf), ...r.files.filter((f) => !isPdf(f))];
        list.replaceChildren(...(files.length
          ? files.map((f) => fileButton(`${f.type || "协议"}${isPdf(f) ? "（PDF）" : "（签署记录）"}`, `/v1/applications/${a.id}/agreements/${f.id}`))
          : [el("span", { class: "muted" }, "暂无协议文件")]));
      }).catch((e) => list.replaceChildren(el("span", { class: "msg bad" }, e.message)));
      return el("section", { class: "card" }, el("h2", {}, "录用通知与协议", " ", tag("已签署协议")), parts);
    }
    const sent = a.ContractStatus === "已发"; const expired = a.ContractStatus === "已过期";
    if (sent || expired) {
      parts.push(kv([["发送时间", fmtTime(a.SignSentAt)], ["签署截止", fmtTime(a.SignDue)], ["查看时间", a.SignOpenedAt ? fmtTime(a.SignOpenedAt) : "未查看"],
        ["提醒邮件", a.SignRemindedAt ? fmtTime(a.SignRemindedAt) : "第 7 天自动发送"]]));
      if (expired) parts.push(el("p", { class: "msg bad" }, "签署链接已过期，可重新发送"));
    }
    const go = async (send, btn) => {
      btn.disabled = true; say(send ? "发送中…" : "加载中…");
      try {
        const r = await api(`/v1/applications/${a.id}/offer`, { method: "POST", body: send ? {} : { preview: true } });
        if (send) { say(`已发送，签署链接有效期至 ${fmtTime(r.due)}`); later(1200); return; }
        say("");
        const warn = [];
        const why = (p) => { const [k, v = ""] = String(p).split(":"); return k === "no_template" ? `《${v}》暂无文本` : k === "duplicate" ? `《${v.split("/")[0]}》有多个生效版本` : p; };
        if (r.problems.length) warn.push(`协议模板不完整，请联系 IT：${r.problems.map(why).join("；")}`);
        if (r.drafts.length) warn.push(r.test ? `测试岗位，使用草稿版本：${r.drafts.join("、")}` : `协议尚未定稿，将发送临时版本，正式版本生效后需重新签署：${r.drafts.map((k) => `《${k}》`).join("")}`);
        if ((r.pending || []).length) warn.push(`协议中标为「待定」的内容：${r.pending.join("、")}`);
        if (r.missing.length) warn.push(`缺少信息：${r.missing.join("、")}。个人信息请在「确认录用」中补充，机构信息请联系 IT`);
        const sendBtn = el("button", { class: "btn primary", disabled: !r.ok, onclick: () => go(true, sendBtn) }, r.resend ? "重发签署链接" : "发送录用通知");
        fill(out,
          el("h3", {}, "待签署协议"),
          el("ul", { class: "plain" }, r.agreements.map((x) => el("li", {}, `《${x.key}》${x.version ? " " + x.version : ""}（${x.langs.join("、") || "暂无文本"}）`, x.draft ? el("span", { class: "tag t-warn" }, r.test ? "草稿" : "临时版本") : null))),
          warn.length ? el("ul", { class: r.ok ? "plain warn" : "plain bad" }, warn.map((w) => el("li", {}, w))) : null,
          r.email ? [el("h3", {}, `邮件预览：${r.email.subject}`), preview(r.email.html)] : null,
          el("div", { class: "actions" }, sendBtn, r.ok ? el("small", { class: "muted" }, `收件人：${a.Email}，签署链接 14 天内有效`) : el("small", { class: "err" }, "请先处理以上问题")));
      } catch (e) { say(e.message, true); } finally { btn.disabled = false; }
    };
    const b = el("button", { class: "btn primary", onclick: () => go(false, b) }, sent || expired ? "预览并重发" : "预览录用通知");
    parts.push(el("div", { class: "actions" }, b, m), out);
    return el("section", { class: "card accent" }, el("h2", {}, "录用通知与协议", " ", sent ? tag("已发送录用通知") : null), parts);
  }

  function mailCard(a, d) {
    const kinds = [d.can.mail6 && [6, "转入下一志愿"], d.can.mail7 && [7, "调剂邀请"], d.can.mail8 && [8, "未录用通知"]].filter(Boolean);
    if (!kinds.length) return null;
    const m = el("p", { class: "msg", role: "status" });
    const say = (t, bad) => { m.textContent = t; m.className = `msg ${bad ? "bad" : "ok"}`; };
    const out = el("div", {});
    const open = async (template, label, btn) => {
      btn.disabled = true; say("加载中…");
      const reason = template === 8 ? el("textarea", { rows: 2, maxlength: 500, placeholder: "将原文写入邮件" }) : null;
      const box = el("div", {});
      const refresh = async () => {
        const r = await api(`/v1/applications/${a.id}/mail`, { method: "POST", body: { template, preview: true, reason: reason?.value || "" } });
        fill(box, el("h3", {}, `预览：${r.subject}`), preview(r.html));
      };
      try {
        await refresh(); say("");
        const send = el("button", { class: "btn primary", onclick: async () => {
          send.disabled = true;
          try { await api(`/v1/applications/${a.id}/mail`, { method: "POST", body: { template, reason: reason?.value || "" } }); say(`已发送：${label}`); later(1200); }
          catch (e) { say(e.message, true); send.disabled = false; }
        } }, "发送");
        fill(out,
          reason ? el("div", { class: "form" }, el("label", { class: "wide" }, "原因（选填）", reason)) : null,
          reason ? el("div", { class: "actions" }, el("button", { class: "btn small", onclick: () => refresh().catch((e) => say(e.message, true)) }, "刷新预览")) : null,
          box, el("div", { class: "actions" }, send, el("small", { class: "muted" }, `收件人：${a.Email}${template === 8 ? a.TalentConsent ? "。发送后转入人才库" : "。发送后状态改为「已发拒信」" : ""}`)));
      } catch (e) { say(e.message, true); } finally { btn.disabled = false; }
    };
    const btns = kinds.map(([n, label]) => { const b = el("button", { class: "btn", onclick: () => open(n, label, b) }, label); return b; });
    return el("section", { class: "card" }, el("h2", {}, "发送邮件"),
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
      tick(!!st.person, "创建人员档案"), tick(!!st.register, "登记任职信息"),
      formal ? [tick(!!acct.user, `创建账号${acct.user?.upn ? "：" + acct.user.upn : ""}`), tick(acct.mail === true, "发送初始密码"),
        tick(!!acct.license, "分配许可证"), a.HireEntity !== "英国" ? tick(!!acct.ukGuest, "开通英国系统访问") : null]
        : tick(!!acct.ukGuest, "发送访客邀请"),
      tick(!!acct.team, "加入部门 Team"));
    const parts = [steps];
    if (a.AccountError) parts.push(el("p", { class: "msg bad" }, a.AccountError));
    if (!done && !d.can.onboard && a.ContractStatus === "已发") parts.push(el("p", { class: "muted small" }, "申请人签署后自动开通账号。如需改为线下签署，请联系 IT。"));
    if (!done && d.can.onboard) {
      const m = el("p", { class: "msg", role: "status" });
      const alias = formal && !acct.user ? el("input", { value: a.AccountName || "", maxlength: 40, spellcheck: "false" }) : null;
      const label = st.person ? "重试开通" : a.RecruitStatus === "已签署协议" ? "开通账号" : "标记已签署并开通账号";
      const b = el("button", { class: "btn primary", onclick: async () => {
        b.disabled = true; m.textContent = "处理中…"; m.className = "msg"; const began = Date.now();
        try {
          const r = await api(`/v1/applications/${a.id}/onboard`, { method: "POST", body: { ...(alias ? { accountName: alias.value.trim().toLowerCase() } : {}), ...(acct.mail === "failed" ? { passwordGiven: given.checked } : {}) } });
          m.textContent = r.ok ? `已开通：${r.account}` : `开通失败：${r.error}`; m.className = `msg ${r.ok ? "ok" : "bad"}`;
          later(1500);
        } catch (e) {
          if (e.fields?.includes("passwordGiven")) { m.textContent = "请先由 IT 重置密码并交给本人，再勾选确认"; m.className = "msg bad"; b.disabled = false; return; }
          // API Gateway stops waiting after 30 s; the account is still being made.
          const slow = Date.now() - began > 25000;
          m.textContent = slow ? "仍在处理，请 1 分钟后刷新页面查看结果" : e.message; m.className = slow ? "msg" : "msg bad"; b.disabled = slow;
        }
      } }, label);
      const given = acct.mail === "failed" ? el("input", { type: "checkbox" }) : null;
      if (given) parts.push(el("div", { class: "form" }, el("label", { class: "check wide" }, given, el("span", {}, "IT 已重置密码并交给本人"))));
      if (alias) parts.push(el("div", { class: "form" }, el("label", {}, "账号用户名", alias, el("small", {}, "如用户名被占用，请修改后重试"))));
      parts.push(el("div", { class: "actions" }, b, m));
      if (!st.person) parts.push(el("p", { class: "muted small" }, a.RecruitStatus === "已签署协议" ? "系统将在 15 分钟内自动开通，也可手动开通"
        : "仅用于线下签署。请先将已签署的协议上传至协议库。"));
    }
    return el("section", { class: "card" }, el("h2", {}, "入职办理", done ? tag("已开通账号") : null), parts);
  }

  // ------------------------------------------------------------ people and changes (batch 6)
  const PROGRESS_TONE = { 已提交: "new", 待原负责人审批: "go", 待新负责人审批: "go", 待人力负责人审批: "go", 待办理账号: "warn", 待生效: "go", 已完成: "ok", 驳回: "stop" };
  const ptag = (s) => el("span", { class: `tag t-${PROGRESS_TONE[s] || "wait"}` }, shown(s) || "—");
  const PERSON_TONE = { 在职: "ok", 休假: "warn", 离任: "stop", 已开通: "ok", 待开通: "warn", 已停用: "stop" };
  const stag = (s) => (s ? el("span", { class: `tag t-${PERSON_TONE[s] || "wait"}` }, shown(s)) : el("span", { class: "muted" }, "—"));

  function changeSummary(c) {
    const what = c.ChangeType === "调岗" ? `调至 ${c.ToDept} ${c.ToRole}` : c.ChangeType === "兼任" ? `增加副岗位 ${c.ToDept} ${c.ToRole}`
      : c.ChangeType === "主副互换" ? `主岗位改为 ${c.ToDept} ${c.ToRole}`
      : c.ChangeType === "结束兼任" ? `结束副岗位 ${String(c.FromRole || "").startsWith("兼 ") ? c.FromRole.slice(2) : c.FromDept}`
      : c.ChangeType === "续约" ? `续约至 ${day(c.NewTermEnd)}` : c.ChangeType === "新任负责人" ? `担任 ${c.FromDept} 负责人${c.ToRole ? "（" + c.ToRole + "）" : ""}` : c.ChangeType;
    return `${what}，${day(c.EffectiveDate)} 生效`;
  }

  function decideBox(c) {
    const note = el("input", { placeholder: "审批意见（选填）", maxlength: 1000 });
    const m = el("span", { class: "msg", role: "status" });
    // 校友会 (12-27): whoever leaves and wants to stay in touch needs the head's word, given together with 同意.
    const word = c.alumni && c.Progress === "待原负责人审批" ? { as: el("select", {}, el("option", { value: "" }, "请选择"), ["推荐", "不推荐"].map((x) => el("option", {}, x))), note: el("input", { maxlength: 500 }) } : null;
    const go = (opinion, btn) => async () => {
      btn.disabled = true;
      try { const r = await api(`/v1/changes/${c.id}/decision`, { method: "POST", body: { stage: c.Progress, opinion, note: note.value, ...(word ? { recommend: word.as.value, recommendNote: word.note.value } : {}) } }); fill(m, "已提交 · ", el("span", {}, shown(r.progress))); m.className = "msg ok"; later(900); }
      catch (e) { m.textContent = word && e.fields?.length ? errText(e) : e.message; m.className = "msg bad"; btn.disabled = false; }
    };
    const y = el("button", { class: "btn primary small" }, "同意"); y.addEventListener("click", go("同意", y));
    const n = el("button", { class: "btn small" }, "拒绝"); n.addEventListener("click", go("不同意", n));
    const bar = el("div", { class: "actions" }, note, y, n, m);
    return word ? el("div", {}, el("div", { class: "form" }, el("label", {}, "是否推荐加入校友会", word.as), el("label", {}, "推荐意见（不推荐的必填）", word.note)), bar) : bar;
  }

  // Agreed, and waiting for its date: HR can still call it off (12-25).
  function cancelBox(c) {
    const m = el("span", { class: "msg", role: "status" });
    const b = el("button", { class: "btn small", type: "button", onclick: async () => {
      if (!confirm("取消这项变动？取消后到期不会生效")) return;
      b.disabled = true;
      try { await api(`/v1/changes/${c.id}/decision`, { method: "POST", body: { opinion: "取消" } }); m.textContent = "已取消"; m.className = "msg ok"; later(900); }
      catch (e) { m.textContent = e.message; m.className = "msg bad"; b.disabled = false; }
    } }, "取消变动");
    return el("div", { class: "actions" }, b, m);
  }

  function changeItem(c, withPerson) {
    return el("div", { class: "round" },
      el("p", { class: "statusbar" }, withPerson ? el("a", { href: `#/people/${c.personId}` }, c.personName || "（未知）") : null, el("b", {}, changeName(c.ChangeType)), ptag(c.Progress)),
      el("p", { class: "muted small" }, changeSummary(c), c.Reason ? `。原因：${c.Reason}` : ""),
      c.alumni ? el("p", { class: "muted small" }, `已申请加入校友会：已确认时长 ${c.alumni.hours} 小时，服务满 ${c.alumni.months} 个月${c.alumni.rec ? `，部门意见：${c.alumni.rec}` : ""}`) : null,
      c.mine ? decideBox(c) : null, (c.Progress === "待生效" || (c.Progress === "待办理账号" && !c.AccountDone && day(c.EffectiveDate) > t0())) && ME.hrPeople ? cancelBox(c) : null,
      c.OpLog ? el("details", {}, el("summary", {}, "操作记录"), logList(c.OpLog)) : null);
  }

  // 校友会 (12-27): who asked to join, who is in it. HR decides after the last day; the email goes out by itself.
  const AL_TONE = { 待确认: "warn", 未到离任日期: "go", 已入会: "ok", 未入会: "stop", 已退出: "stop" };
  async function alumni() {
    const d = await api("/v1/alumni");
    if (!d.ready) { show(head("校友会"), el("section", { class: "card" }, empty("功能暂不可用"))); return; }
    const of = (...s) => d.rows.filter((r) => s.includes(r.stage)), wait = of("待确认"), soon = of("未到离任日期"), members = of("已入会"), past = of("未入会", "已退出");
    const about = (r) => el("a", { href: `#/people/${r.personId}` }, r.name || "未填写姓名");
    const facts = (r) => `已确认时长 ${r.hours} 小时，服务满 ${r.months} 个月`;
    const send = (r, b, m, body, ok) => async () => {
      b.disabled = true;
      try { const x = await api(`/v1/alumni/${r.id}`, { method: "POST", body: { ver: r.ver, ...body() } }); m.say(x.sent === false ? "已保存，邮件发送失败，系统将自动重试" : ok, x.sent === false); later(1200); }
      catch (e) { m.say(errText(e), true); b.disabled = false; }
    };
    const decide = (r) => {
      const m = msgLine(), handed = el("input", { type: "checkbox" }), note = el("textarea", { rows: 2, maxlength: 500 });
      const y = el("button", { class: "btn primary small", type: "button" }, "确认入会"), n = el("button", { class: "btn small", type: "button" }, "不予入会");
      y.addEventListener("click", send(r, y, m, () => ({ action: "confirm", handedOver: handed.checked, note: note.value }), "已确认，欢迎邮件已发送"));
      n.addEventListener("click", () => { if (!note.value.trim()) { m.say("请填写原因，邮件中会告知本人", true); return; } if (confirm("不予入会？结果和原因会以邮件告知本人")) send(r, n, m, () => ({ action: "decline", note: note.value }), "已处理，邮件已发送")(); });
      return el("div", { class: "round" }, el("p", { class: "statusbar" }, about(r), r.unit ? el("span", {}, r.unit) : null, el("span", { class: `tag t-${r.meets ? "ok" : "warn"}` }, r.meets ? "符合时长条件" : "时长待核对")),
        kv([["离任日期", r.leave], ["服务情况", facts(r)], ["部门意见", r.rec ? `${r.rec.as}（${r.rec.by}）${r.rec.note ? `：${r.rec.note}` : ""}` : "未填写"], ["负责人交接", r.handover ? "进行中" : r.handover === null ? "暂时读取不到" : ""], ["联系邮箱", r.email], ["校友邮箱", r.mailbox ? "已申请" : "未申请"]], "cols2"),
        el("div", { class: "form" }, el("label", { class: "wide" }, r.meets ? "说明（不予入会时必填，会告知本人）" : "说明（必填。确认入会写明核对依据；不予入会写明原因，会告知本人）", note), el("label", { class: "check wide" }, handed, el("span", {}, "工作交接已完成"))), el("div", { class: "actions" }, y, n, m));
    };
    const member = (r) => {
      const m = msgLine(), mail = el("input", { type: "email", value: r.email, maxlength: 254 }), s = el("button", { class: "btn small", type: "button" }, "保存邮箱"), out = el("button", { class: "btn small", type: "button" }, "退出校友会");
      s.addEventListener("click", send(r, s, m, () => ({ action: "email", email: mail.value }), "已保存"));
      out.addEventListener("click", () => { if (confirm(`将 ${r.name} 移出校友会？联系邮箱会删除`)) send(r, out, m, () => ({ action: "leave" }), "已退出")(); });
      return el("li", {}, el("div", { class: "l1" }, about(r), r.mailbox ? el("span", { class: "tag t-wait" }, "校友邮箱待开通") : null, r.mail && r.mail !== "已发" ? el("span", { class: "tag t-warn" }, "欢迎邮件未发出") : null), el("div", { class: "l2" }, [r.unit, r.email, r.on ? `入会日期 ${r.on}` : ""].filter(Boolean).join(" · ")),
        el("details", {}, el("summary", {}, "修改"), el("div", { class: "form" }, el("label", {}, "联系邮箱", mail)), el("div", { class: "actions" }, s, out, m), r.log ? logList(r.log) : null));
    };
    show(head("校友会"),
      el("section", { class: "card" }, h2c("待确认", wait.length), el("p", { class: "muted small" }, `条件：满 ${d.minHours} 小时或满 ${d.minMonths} 个月，交接已完成。工作台启用前的时长不在系统里，请人工核对`), wait.length ? wait.map(decide) : empty("暂无待确认的申请")),
      soon.length ? el("section", { class: "card" }, h2c("即将离任", soon.length), el("ul", { class: "rows" }, soon.map((r) => el("li", {}, el("div", { class: "l1" }, about(r)), el("div", { class: "l2" }, [r.unit, facts(r), r.rec ? `部门意见：${r.rec.as}` : "部门意见未填写"].filter(Boolean).join(" · ")))))) : null,
      el("section", { class: "card" }, h2c("校友", members.length), members.length ? el("ul", { class: "rows" }, members.map(member)) : empty("暂无校友")),
      past.length ? el("section", { class: "card" }, h2c("未入会和已退出", past.length), el("ul", { class: "rows" }, past.map((r) => el("li", {}, el("div", { class: "l1" }, about(r), el("span", { class: `tag t-${AL_TONE[r.stage]}` }, r.stage)), el("div", { class: "l2" }, [r.unit, r.on, r.note].filter(Boolean).join(" · ")))))) : null);
  }

  async function people(params) {
    loading();
    const [{ people: list }, { changes }] = await Promise.all([api("/v1/people"), api("/v1/changes")]);
    const all = params.get("all") === "1"; const noInfo = ME.hrPeople && params.get("info") === "0"; const q = (params.get("q") || "").trim(); const ql = q.toLowerCase();
    const hay = (p) => [p.name, p.WorkAccount, p.Department, p.netId, p.legal?.zh, `${p.legal?.given || ""} ${p.legal?.family || ""}`];
    const hits = list.filter((p) => (all || p.PersonStatus !== "离任") && (!noInfo || p.InfoState !== "已填") && (!q || hay(p).some((x) => String(x || "").toLowerCase().includes(ql))));
    // A 超级管理员 outside HR gets the records filed for 管理层 positions: only they confirm those (12-22).
    const filed = list.filter((p) => p.unconfirmed && p.PersonStatus !== "离任" && (ME.hrPeople || (ME.isOrgAdmin && p.RoleType === "管理层")));
    const fixes = ME.hrPeople ? list.filter((p) => p.nameFix) : []; const starts = ME.hrPeople ? list.filter((p) => p.startFix) : [];
    const nm = el("span", { class: "msg", role: "status" });
    const netBtn = el("button", { class: "btn small", type: "button", onclick: async () => {
      netBtn.disabled = true;
      try {
        const r = await api("/v1/people/netids", { method: "POST", body: {} });
        fill(nm, [`已生成 ${r.made} 个`, r.missing ? `${r.missing} 人缺少英文姓名` : "", r.failed ? `${r.failed} 个失败，请重试` : ""].filter(Boolean).map((x, i) => [i ? " · " : null, el("span", {}, x)]));
        nm.className = `msg ${r.failed ? "bad" : "ok"}`; later(1500);
      } catch (e) { nm.textContent = e.message; nm.className = "msg bad"; netBtn.disabled = false; }
    } }, "生成 NetID");
    const mine = changes.filter((c) => c.mine);
    const open = changes.filter((c) => !c.mine && !["已完成", "驳回"].includes(c.Progress));
    const t = today(); const soon = new Date(Date.now() + 30 * 864e5).toLocaleDateString("sv-SE");
    const nav = (k, v) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); location.hash = `#/people${p.toString() ? "?" + p : ""}`; };
    setCount("people", mine.length + filed.length + fixes.length + starts.length);
    const recRow = (p, what) => el("li", {}, el("div", { class: "l1" }, el("a", { href: `#/people/${p.id}` }, p.name || "未填写姓名"), p.netId ? el("span", { class: "sub2" }, p.netId) : null),
      el("div", { class: "l2" }, what));
    show(
      head("人员", el("span", { class: "count" }, String(hits.length))),
      !(ME.hrPeople || ME.hrRoster) && ME.headOf?.length ? el("p", { class: "sub" }, ME.headOf.join("、")) : ME.hrRoster && !ME.hrPeople ? el("p", { class: "sub" }, "仅供查看，不含个人联系方式") : null,
      filed.length || fixes.length || starts.length ? el("section", { class: "card accent" }, h2c("待审批档案", filed.length + fixes.length + starts.length),
        el("ul", { class: "rows" },
          filed.map((p) => recRow(p, ["新建档案", p.Department, roleShown(p.Role), p.WorkAccount].filter(Boolean).map((x, i) => [i ? " · " : null, el("span", {}, x)]))),
          fixes.map((p) => recRow(p, [el("span", {}, "姓名更正"), " · ", fmtTime(p.nameFix.at)])),
          starts.map((p) => recRow(p, [el("span", {}, "开始日期更正"), " · ", fmtTime(p.startFix.at)])))) : null,
      mine.length ? el("section", { class: "card accent" }, h2c("待我审批", mine.length), mine.map((c) => changeItem(c, true))) : null,
      open.length ? el("section", { class: "card" }, h2c("进行中的人员变动", open.length), open.map((c) => changeItem(c, true))) : null,
      el("section", { class: "card" },
        el("div", { class: "filters" },
          el("label", {}, "搜索", el("input", { type: "search", value: q, placeholder: "姓名、NetID、账号或部门", onchange: (e) => nav("q", e.target.value.trim()) })),
          ME.hrPeople ? el("label", { class: "check" }, el("input", { type: "checkbox", checked: all, onchange: (e) => nav("all", e.target.checked ? "1" : "") }), el("span", {}, "包含已离任")) : null,
          ME.hrPeople ? el("label", { class: "check" }, el("input", { type: "checkbox", checked: noInfo, onchange: (e) => nav("info", e.target.checked ? "0" : "") }), el("span", {}, "仅显示未填成员信息")) : null,
          ME.hrPeople ? el("div", { class: "actions" }, netBtn, nm) : null),
        hits.length ? tbl([["姓名", "id"], ["部门"], ["岗位"], ["人员类型", null, true], ["签约机构", null, true], ["任期结束", "date", true], ["账号", null, true], ["状态", "st"]],
          hits.map((p) => {
            const te = day(p.TermEnd);
            const sub = [p.netId, p.WorkAccount].filter(Boolean).join(" · ");
            return { href: `#/people/${p.id}`, cells: [[el("a", { href: `#/people/${p.id}` }, p.name || "未填写姓名"), sub ? el("span", { class: "sub2" }, sub) : null],
              p.Department || "—", roleShown(p.Role) || "—", p.PersonType || "—", p.Entity || "—",
              te ? el("span", { class: te < t ? "due over" : te <= soon ? "due today" : "" }, te) : "—", stag(p.AccountStatus), p.unconfirmed ? el("span", { class: "tag t-warn" }, "待审批") : p.declined ? el("span", { class: "tag t-stop" }, "建档未通过") : stag(p.PersonStatus)] };
          }))
          : empty("暂无符合条件的人员", q || all || noInfo ? [" ", el("a", { href: "#/people" }, "清除筛选")] : null)));
  }

  // ------------------------------------------------------------ 本人建档、法定姓名、NetID (12-18)
  const choose = (list, value, first = "请选择") => el("select", {}, first ? el("option", { value: "" }, first) : null,
    list.map((x) => { const [v, t] = Array.isArray(x) ? x : [x, x]; return el("option", { value: v, selected: String(v) === String(value || "") }, t); }));
  const errText = (e) => e.message + (e.fields?.length ? `（${e.fields.map((f) => FIELD_ZH[f] || f).join("、")}）` : "");
  const postThen = (btn, m, path, body, ok, after = () => route({ quiet: true })) => async () => {
    btn.disabled = true;
    try { const r = await api(path, { method: "POST", body: body() }); m.textContent = typeof ok === "function" ? ok(r) : ok; m.className = "msg ok"; setTimeout(after, 900); }
    catch (e) { m.textContent = errText(e); m.className = "msg bad"; btn.disabled = false; }
  };
  // A <select> of a unit's roles in 岗位清单 (12-18); refill(unitId) when the unit changes.
  function roleSelect(opts, unitId, current, blank = "请选择") {
    const s = el("select", {});
    s.refill = (id, keep = s.value, blankText = blank) => {
      s.unit = id; s.blankText = blankText;
      const list = (opts.roles || {})[id] || [];
      fill(s, el("option", { value: "" }, !id ? "请先选择部门" : list.length ? blankText : "该部门暂无岗位"), list.map((r) => el("option", { value: r.id }, r.name)));
      const byName = list.find((r) => r.name === keep);
      s.value = list.some((r) => r.id === keep) ? keep : byName ? byName.id : (list.length === 1 && blankText === "请选择" ? list[0].id : "");
    };
    s.refill(unitId, current);
    followRoles(opts, s, () => { const was = s.value; s.refill(s.unit, was, s.blankText); if (s.value !== was) s.dispatchEvent(new Event("change")); });
    return s;
  }
  const legalLine = (x) => [x.zh, `${x.given || ""} ${x.family || ""}`.trim()].filter(Boolean).join(" / ") || "未填写";

  // A record the person filed themselves: HR sets entity, type, department and role as confirmed, dates; or declines it.
  function confirmCard(p, opts) {
    const ch = opts.choices;
    const entity = choose(ch.entity, p.Entity); const type = choose(ch.personType, p.PersonType);
    const role = roleSelect(opts, p.deptId, p.RoleId || p.Role);
    const dept = choose((opts.departments || []).map((x) => [x.id, x.name]), p.deptId);
    // 「同时登记为本单位负责人」: shown for a 负责人-type role; ticked when the unit has no head yet. A unit with another head
    // keeps it (换人 is a 新任负责人 change).
    const headBox = el("input", { type: "checkbox" }); const headHint = el("small", {});
    const headRow = el("label", { class: "check wide" }, headBox, el("span", {}, "设为部门负责人"), headHint);
    // A 副岗位 can be the head of another unit as well: a tick of its own for each (12-28).
    const sideHeads = el("div", { class: "wide", hidden: true }); const sideTicks = new Map();
    const syncSides = () => {
      const kindOf = (x) => ((opts.roles || {})[x.deptId] || []).find((y) => y.id === x.roleId)?.kind;
      const rows = posts.value().filter((x) => x.deptId !== dept.value && kindOf(x) === "负责人").map((x) => (opts.departments || []).find((u) => u.id === x.deptId)).filter(Boolean);
      for (const k of [...sideTicks.keys()]) if (!rows.some((u) => u.id === k)) sideTicks.delete(k);
      sideHeads.hidden = !rows.length;
      fill(sideHeads, ...rows.map((u) => {
        const has = u.head?.email; if (!sideTicks.has(u.id)) sideTicks.set(u.id, !has);
        return el("label", { class: "check" }, el("input", { type: "checkbox", checked: sideTicks.get(u.id), disabled: !!has, onchange: (e) => sideTicks.set(u.id, e.target.checked) }), el("span", {}, "设为部门负责人：", el("b", {}, u.name)), has ? el("small", {}, `现任负责人：${u.head.name || u.head.email}`) : null);
      }));
    };
    const mgmtHint = el("p", { class: "note", hidden: true }, ME.isOrgAdmin
      ? "管理层岗位：同意后自动获得「管理层成员」权限"
      : "「管理层」岗位须由超级管理员审批");
    const syncHead = () => {
      syncSides();
      const u = (opts.departments || []).find((x) => x.id === dept.value);
      const r = ((opts.roles || {})[dept.value] || []).find((x) => x.id === role.value);
      const cur = String(u?.head?.email || "").toLowerCase(); const me = String(p.WorkAccount || "").toLowerCase();
      const kindOf = (x) => ((opts.roles || {})[x.deptId] || []).find((y) => y.id === x.roleId)?.kind;
      mgmtHint.hidden = r?.kind !== "管理层" && !posts.value().some((x) => kindOf(x) === "管理层");
      headRow.hidden = !(r && r.kind === "负责人" && u);
      if (headRow.hidden) { headBox.checked = false; return; }
      headBox.disabled = !!cur; headBox.checked = !cur;
      headHint.textContent = cur === me ? `已是「${u.name}」负责人`
        : cur ? `现任负责人：${u.head.name || u.head.email}。如需更换，请在审批后发起「新任负责人」变动`
        : "可审批本部门的人员变动。仅负责部门内某个团队的，请取消勾选";
    };
    // 副岗位 (12-24), as the person filed them.
    const posts = AWDPIRoles.posts(el, { units: (opts.departments || []).filter((u) => ((opts.roles || {})[u.id] || []).length), rolesOf: (id) => (opts.roles || {})[id], value: p.posts || [], onChange: () => syncHead() });
    dept.addEventListener("change", () => { role.refill(dept.value); syncHead(); });
    role.addEventListener("change", syncHead);
    syncHead();
    const start = el("input", { type: "date", value: day(p.StartDate) || today() }); const prob = choose(ch.probation, p.ProbationTerm, "无适应期");
    const term = el("input", { type: "date", value: day(p.TermEnd) }); const note = el("input", { maxlength: 500, placeholder: "拒绝时必填" });
    const m = el("p", { class: "msg", role: "status" });
    const ok = el("button", { class: "btn primary", type: "button" }, "同意");
    ok.addEventListener("click", (e) => { if (!posts.check(role.value)) { m.textContent = "副岗位须选择部门和岗位，不能重复"; m.className = "msg bad"; return; } return send(e); });
    // A 超级管理员 outside HR no longer sees the record once it is decided: back to the list.
    const decided = () => { if (ME.hrPeople) route({ quiet: true }); else location.hash = "#/people"; };
    const send = postThen(ok, m, `/v1/people/${p.id}/confirm`, () => ({ decision: "confirm", entity: entity.value, personType: type.value,
      deptId: dept.value, roleId: role.value, extra: posts.value(), startDate: start.value, probation: prob.value, termEnd: term.value, makeHead: !headRow.hidden && !headBox.disabled && headBox.checked, makeHeadOf: [...sideTicks].filter(([, v]) => v).map(([k]) => k) }),
      (r) => (r.lead?.state === "待发" ? "已同意，《负责人入职协议》暂未发送，请在「协议」中查看" : r.lead?.state === "已发" ? "已同意，《负责人入职协议》已发送给本人" : "已同意"), decided);
    const no = el("button", { class: "btn danger", type: "button" }, "拒绝");
    no.addEventListener("click", (e) => { if (!note.value.trim()) { m.textContent = "请填写拒绝原因"; m.className = "msg bad"; return; } if (confirm("确认拒绝？拒绝后，本人不能再次提交人员档案。")) postThen(no, m, `/v1/people/${p.id}/confirm`, () => ({ decision: "reject", note: note.value }), "已拒绝", decided)(e); });
    return el("section", { class: "card accent" }, el("h2", {}, "待审批档案"),
      el("p", { class: "muted small" }, "由本人提交。请核对部门和岗位，并补充以下信息。"),
      el("div", { class: "form" }, el("label", {}, "签约机构", entity), el("label", {}, "人员类型", type), el("label", {}, "部门", dept),
        el("label", {}, "岗位", role, el("small", {}, el("a", { href: "#/jobs" }, "前往岗位页"))), headRow, posts.el, sideHeads, mgmtHint, el("label", {}, "开始日期", start), el("label", {}, "适应期", prob), el("label", {}, "任期结束日期（选填）", term),
        el("label", { class: "wide" }, "拒绝原因", note)),
      el("div", { class: "actions" }, ok, no, m));
  }

  // 开始日期 corrected by the person (12-26)
  function startFixCard(p) {
    const fx = p.startFix, note = el("input", { maxlength: 300, placeholder: "拒绝时填写原因，本人可见" }), m = el("p", { class: "msg", role: "status" });
    const y = el("button", { class: "btn primary small", type: "button" }, "同意"), n = el("button", { class: "btn small", type: "button" }, "拒绝");
    y.addEventListener("click", postThen(y, m, `/v1/people/${p.id}/start-date`, () => ({ decision: "approve" }), "已同意，开始日期已更正"));
    n.addEventListener("click", postThen(n, m, `/v1/people/${p.id}/start-date`, () => ({ decision: "decline", note: note.value }), "已拒绝"));
    return el("section", { class: "card accent" }, el("h2", {}, "开始日期更正申请"), kv([["当前日期", day(p.StartDate) || "未填写"], ["更正为", fx.to], ["说明", fx.note], ["提交时间", fmtTime(fx.at)]]),
      el("p", { class: "muted small" }, "开始日期会写进以后开具的证明"), el("div", { class: "actions" }, note, y, n, m));
  }
  function nameFixCard(p) {
    const fx = p.nameFix; const cur = p.legal || {};
    const to = { zh: fx.zh || cur.zh, given: fx.given || cur.given, family: fx.family || cur.family };
    const note = el("input", { maxlength: 300, placeholder: "拒绝时填写原因，本人可见" });
    const m = el("p", { class: "msg", role: "status" });
    const y = el("button", { class: "btn primary small", type: "button" }, "同意");
    y.addEventListener("click", postThen(y, m, `/v1/people/${p.id}/name-fix`, () => ({ decision: "approve" }), "已同意，姓名已更正"));
    const n = el("button", { class: "btn small", type: "button" }, "拒绝");
    n.addEventListener("click", postThen(n, m, `/v1/people/${p.id}/name-fix`, () => ({ decision: "decline", note: note.value }), "已拒绝"));
    return el("section", { class: "card accent" }, el("h2", {}, "姓名更正申请"),
      kv([["当前姓名", legalLine(cur)], ["更正为", legalLine(to)], ["原因", fx.reason], ["提交时间", fmtTime(fx.at)]]),
      el("p", { class: "muted small" }, "同意前请核对证件"),
      el("div", { class: "actions" }, note, y, n, m));
  }

  function identityCard(p) {
    const l = p.legal || {};
    const facts = kv([["中文法定姓名", l.zh], ["英文名", l.given], ["英文姓", l.family], ["NetID", p.netId ? el("b", {}, p.netId) : l.given && l.family ? "未生成" : "填写英文姓名后生成"],
      ["建档方式", p.RecordSource || "人力建档"]], "cols2");
    if (!ME.hrPeople) return el("section", { class: "card" }, el("h2", {}, "法定姓名与 NetID"), facts);
    const zh = el("input", { maxlength: 40, value: l.zh || "" }); const given = el("input", { maxlength: 60, value: l.given || "" });
    const family = el("input", { maxlength: 60, value: l.family || "" }); const reason = el("input", { maxlength: 300, placeholder: "如：与护照拼写不一致" });
    const m = el("p", { class: "msg", role: "status" });
    const b = el("button", { class: "btn primary small", type: "button" }, "保存");
    b.addEventListener("click", postThen(b, m, `/v1/people/${p.id}/names`, () => ({ ver: p.ver, legalNameZh: zh.value, givenNameEn: given.value, familyNameEn: family.value, reason: reason.value }),
      (r) => (r.netId && !p.netId ? `已保存，NetID：${r.netId}` : "已保存")));
    return el("section", { class: "card" }, el("h2", {}, "法定姓名与 NetID"), facts,
      el("details", {}, el("summary", {}, "修改法定姓名"),
        el("div", { class: "form" }, el("label", { class: "wide" }, "中文法定姓名", zh), el("label", {}, "英文名（Given name）", given), el("label", {}, "英文姓（Family name）", family),
          el("label", { class: "wide" }, "修改原因", reason)),
        el("div", { class: "actions" }, b, m)),
      el("p", { class: "muted small" }, "法定姓名用于协议和证明。NetID 生成后不可修改。"));
  }

  async function personDetail(id) {
    loading();
    const [d, opts] = await Promise.all([api(`/v1/people/${encodeURIComponent(id)}`), getOptions()]);
    const p = d.person;
    let form = null;
    if (d.can.change && p.PersonStatus !== "离任" && !p.unconfirmed) {
      const m = el("p", { class: "msg", role: "status" });
      const held = p.posts || []; // held: every 副岗位, also one in the main unit (12-24)
      // The head of a 副岗位's department may only end it; 结束兼任 and 主副互换 only when there is one.
      const types = opts.choices.changeType.filter((x) => (d.can.allTypes || x === "结束兼任") && (!["结束兼任", "主副互换"].includes(x) || held.length));
      const type = el("select", {}, el("option", { value: "" }, "请选择"), types.map((x) => el("option", { value: x }, changeName(x))));
      const eff = el("input", { type: "date", value: t0() });
      const deptOpt = (list) => [el("option", { value: "" }, "请选择"), ...list.map((x) => el("option", { value: x.id }, x.name))];
      const dept = el("select", {}, deptOpt(opts.departments || []));
      const role = roleSelect(opts, "", "");
      const term = el("input", { type: "date", min: t0() });
      const reason = el("textarea", { rows: 3, maxlength: 2000 });
      const ending = el("select", {}, held.length === 1 ? null : el("option", { value: "" }, "请选择"), held.map((x, i) => el("option", { value: String(i) }, [x.unit, x.role].filter(Boolean).join(" · "))));
      const fEnd = el("label", {}, "结束哪个副岗位", ending);
      const fDept = el("label", {}, "新部门", dept); const fRole = el("label", {}, "新岗位", role); const fTerm = el("label", {}, "新任期结束日期", term);
      const sync = () => {
        const v = type.value;
        const list = opts.departments || [];
        const keep = dept.value; dept.replaceChildren(...deptOpt(list)); dept.value = list.some((x) => x.id === keep) ? keep : "";
        fDept.firstChild.textContent = v === "兼任" ? "副岗位部门" : "新部门"; fEnd.hidden = !["结束兼任", "主副互换"].includes(v); fEnd.firstChild.textContent = v === "主副互换" ? "改为主岗位的副岗位" : "结束哪个副岗位";
        fDept.hidden = !["调岗", "兼任"].includes(v); fRole.hidden = !["调岗", "兼任", "新任负责人"].includes(v); fTerm.hidden = v !== "续约";
        fRole.firstChild.textContent = v === "新任负责人" ? "新岗位（选填）" : v === "兼任" ? "副岗位" : "新岗位";
        // 调岗 / 兼任: a role of the new unit. 新任负责人: optionally a role of the person's own unit.
        if (v === "新任负责人") role.refill(p.deptId, "", "保持不变"); else role.refill(v === "调岗" || v === "兼任" ? dept.value : "", "");
      };
      type.addEventListener("change", sync); sync();
      dept.addEventListener("change", () => { if (type.value === "调岗" || type.value === "兼任") role.refill(dept.value, ""); });
      const b = el("button", { class: "btn primary", onclick: async () => {
        b.disabled = true;
        try {
          const r = await api(`/v1/people/${p.id}/changes`, { method: "POST", body: { type: type.value, effectiveDate: eff.value, ...(["结束兼任", "主副互换"].includes(type.value) ? { toDeptId: held[ending.value]?.deptId || "", endRole: held[ending.value]?.role || "" } : { toDeptId: dept.value, toRoleId: role.value }), newTermEnd: term.value, reason: reason.value } });
          fill(m, "已提交 · ", el("span", {}, shown(r.progress))); m.className = "msg ok"; later(900);
        } catch (e) { m.textContent = e.message + (e.fields.length ? `（${e.fields.map((f) => FIELD_ZH[f] || f).join("、")}）` : ""); m.className = "msg bad"; b.disabled = false; }
      } }, "提交");
      form = el("section", { class: "card" }, el("h2", {}, "发起人员变动"),
        el("div", { class: "form" }, el("label", {}, "变动类型", type), el("label", {}, "生效日期", eff, el("small", {}, "到当天生效；离任和清退当天停用账号，负责人离任后账号保留 60 天")),
          fEnd, fDept, fRole, fTerm, el("label", { class: "wide" }, "原因", reason)),
        el("p", { class: "muted small" }, "审批顺序：原部门 → 新部门（如有）→ 人力资源与行政部。负责人本人的变动，由上级负责人代替原部门审批"),
        el("div", { class: "actions" }, b, m));
    }
    show(
      el("p", { class: "crumb" }, el("a", { href: "#/people" }, "人员"), " / ", p.name),
      head(p.name || "未填写姓名", p.unconfirmed ? el("span", { class: "tag t-warn" }, "待审批") : p.declined ? el("span", { class: "tag t-stop" }, "建档未通过") : stag(p.PersonStatus)),
      el("p", { class: "sub" }, [p.netId, p.Department, roleShown(p.Role), p.WorkAccount].filter(Boolean).join(" · ") || "—"),
      el("div", { class: "grid2" },
        stack(
          p.unconfirmed && (d.can.confirm ?? ME.hrPeople) ? confirmCard(p, opts) : null,
          ME.hrPeople && p.nameFix ? nameFixCard(p) : null,
          ME.hrPeople && p.startFix ? startFixCard(p) : null,
          identityCard(p),
          el("section", { class: "card" }, el("h2", {}, "任职"), kv([["部门", p.Department], ["主岗位", p.mainRole || p.Role], ["副岗位", (p.posts || []).map((x) => [x.unit, x.role].filter(Boolean).join(" · ")).join("、")], ["岗位类型", p.RoleType], ["人员类型", p.PersonType],
            ["签约机构", p.Entity], ["开始日期", day(p.StartDate)], ["适应期", p.ProbationTerm], ["任期结束日期", day(p.TermEnd)], ["人力跟进人", who(p.HRLead)]], "cols2")),
          el("section", { class: "card" }, el("h2", {}, "账号", p.AccountStatus ? stag(p.AccountStatus) : null), kv([["工作账号", p.WorkAccount], ["账号类型", shown(p.AccountMode)], ["账号地区", p.AccountTenant],
            [p.AccountStatus === "已停用" ? "停用日期" : "离任日期", day(p.DisabledOn)], ["许可证已收回", p.AccountStatus === "已停用" ? yes(p.LicenseRemoved) : ""]], "cols2"),
            p.AccountError ? el("p", { class: "note bad" }, p.AccountError) : null, retryAccount(p)),
          ME.hrPeople ? el("section", { class: "card" }, el("h2", {}, "联系方式"), kv([["常用名", p.PreferredName], ["个人邮箱", p.PersonalEmail], ["电话", p.Phone], ["微信", p.WeChat], ["常驻地", p.Location],
            ["紧急联系人", p.EmergencyContact], ["更新时间", p.ContactUpdated ? fmtTime(p.ContactUpdated) : ""], ["申请编号", p.SourceApp]], "cols2"),
            el("p", { class: "muted small" }, "由本人在工作台「个人中心」更新")) : null,
          infoCard(p),
          form),
        el("aside", { class: "stack" },
          el("section", { class: "card" }, h2c("人员变动", d.changes.length), d.changes.length ? d.changes.map((c) => changeItem({ ...c, mine: false }, false)) : empty("暂无人员变动")),
          ME.hrPeople && !p.unconfirmed ? agreementCard(p) : null,
          ME.hrPeople && !p.unconfirmed ? certCard(p) : null, ME.hrPeople && !p.unconfirmed ? letterCard(p) : null,
          p.OpLog ? el("section", { class: "card" }, el("h2", {}, "操作记录"), logList(p.OpLog)) : null)));
  }
  const t0 = today;
  // The account that follows a signed onboarding, when it has not come (12-23).
  function retryAccount(p) {
    const g = p.signing; const c = g?.account;
    if (!ME.hrPeople || !c || c.done || g.state !== "已签") return null;
    const m = msgLine();
    const alias = c.mode !== "访客" && !c.made ? el("input", { value: c.alias, maxlength: 40, spellcheck: "false", autocomplete: "off" }) : null;
    const given = c.noPassword ? el("input", { type: "checkbox" }) : null;
    const b = el("button", { class: "btn primary small", type: "button", onclick: async () => {
      if (given && !given.checked) { m.say("请先由 IT 重置密码并交给本人，再勾选确认", true); return; }
      b.disabled = true;
      try {
        await api(`/v1/people/${p.id}/signing`, { method: "POST", body: { action: "account", ...(alias ? { alias: alias.value.trim().toLowerCase() } : {}), ...(given ? { passwordGiven: true } : {}) } });
        m.textContent = "处理中，约 1 分钟后自动更新"; m.className = "msg";
        const path = `/v1/people/${p.id}`; await api(path).catch(() => {}); DIRTY = false; followUp(path);
      } catch (e) { m.say(errText(e), true); b.disabled = false; }
    } }, "重试开通");
    return el("div", {}, alias || given ? el("div", { class: "form" }, alias ? el("label", {}, "账号用户名", alias) : null, given ? el("label", { class: "check wide" }, given, el("span", {}, "IT 已重置密码并交给本人")) : null) : null,
      el("div", { class: "actions" }, b, m));
  }

  // 成员信息表 (12-26): the application form's questions, answered afterwards by whoever joined without applying. Goes out by
  // itself with 添加成员; HR can send it to anyone in post. Recruits' answers come from their application.
  const INFO_TONE = { 待发: "warn", 待填: "go", 已填: "ok", 已停止: "stop" };
  function infoCard(p) {
    const f = p.info;
    if (!ME.hrPeople || p.unconfirmed || !f || (p.PersonStatus === "离任" && !f.state)) return null;
    const a = f.answers; const m = msgLine(); const done = f.state === "已填";
    const act = (action, ok) => async (e) => {
      if (action === "stop" && !confirm("停止提醒？已发出的链接将失效。")) return;
      if (action === "send" && done && !confirm("本人已填写。确认再次通知？新填写的内容会覆盖现有内容。")) return;
      if (action === "send" && f.state === "待填" && !confirm("确认重新通知？原链接将失效。")) return;
      const b = e.currentTarget; b.disabled = true;
      try {
        const r = await api(`/v1/people/${p.id}/info`, { method: "POST", body: { action } });
        m.say(r.state === "待发" ? "邮件发送失败，系统将自动重试" : ok, r.state === "待发"); later(1200);
      } catch (er) { m.say(errText(er), true); b.disabled = false; }
    };
    const open = p.PersonStatus !== "离任";
    return el("section", { class: "card" }, el("h2", {}, "成员信息", f.state ? el("span", { class: `tag t-${INFO_TONE[f.state] || "wait"}` }, shown(f.state)) : null),
      f.state && !done ? kv([["收件邮箱", f.email], ["发送时间", f.sentAt ? fmtTime(f.sentAt) : ""], ["提醒次数", f.chases || ""], ["最近提醒", f.chasedAt ? fmtTime(f.chasedAt) : ""]], "cols2") : null,
      !f.state ? el("p", { class: "muted" }, "尚未填写。已有账号的，本人在「个人中心」填写；没有账号的，通过邮件里的链接填写") : null,
      a.Degree || a.School || done ? el("div", {}, kv([["出生日期", day(a.BirthDate)], ["性别", a.Gender], ["籍贯", a.Hometown], ["最高学历", a.Degree], ["入学年份", a.Grade], ["学校", a.School], ["专业", a.Major],
        ["职业", a.Occupation], ["工作单位", a.Employer], ["工作年限", a.WorkYears], ["每周可投入时间", a.WeeklyHours !== "" ? `${a.WeeklyHours} 小时` : ""], ["计划服务时长", stay(a.CommitMonths)],
        ["来源", a.Channel], ["内部或合作方推荐", a.Referred], ["推荐人", a.Referrer], ["其他常驻地", f.location], ["其他电话", f.phone]], "cols2"),
      kv([["曾任职 AWDPI/Avoice", a.FormerMember === true ? `是${a.PastRole ? "，" + a.PastRole : ""}` : a.FormerMember === false ? "否" : ""], ["过往参与和贡献", pre(a.PastWork)], ["作品集", a.Portfolio], ["补充说明", pre(a.InfoNote)],
        ["填写时间", f.filledAt ? fmtTime(f.filledAt) : ""], ["更新时间", f.updatedAt ? fmtTime(f.updatedAt) : ""], ["资料来源", f.from ? "招募申请" : ""]]),
      el("p", { class: "muted small" }, "仅人力资源与行政部可见")) : null,
      el("div", { class: "actions" }, f.hasCv ? fileButton("查看简历", `/v1/people/${p.id}/info/cv`, "small") : null,
        open ? el("button", { class: `btn small${f.state ? "" : " primary"}`, type: "button", onclick: act("send", "已通知") }, f.state ? "重新通知" : "通知本人填写") : null,
        ["待发", "待填"].includes(f.state) ? el("button", { class: "btn small danger", type: "button", onclick: act("stop", "已停止") }, "停止提醒") : null, m));
  }

  // 协议 (12-20): the person's signed agreements (from their application and 补签), and the lead agreement 《负责人入职协议》
  // for someone who became a head after joining: sent automatically when a 新任负责人 change is approved or a 负责人-type
  // record is confirmed; HR sends, resends (other dates) or cancels it here.
  const SIGN_TONE = { 待发: "warn", 已发: "go", 已签: "ok", 已过期: "bad", 已取消: "stop" };
  function agreementCard(p) {
    const box = el("section", { class: "card" }, el("h2", {}, "协议"), el("span", { class: "sk sk-sub" }));
    const g = p.signing;
    const m = el("p", { class: "msg", role: "status" });
    const keys = g?.keys?.length ? g.keys : ["负责人入职协议"], named = keys.map((k) => `《${k}》`).join(""); // what the link holds (12-28)
    const lead = () => {
      if (!g && p.RoleType !== "负责人") return null;
      const rows = g ? [
        ["状态", el("span", { class: `tag t-${SIGN_TONE[g.state] || "wait"}` }, shown(g.state))],
        ["职务", [g.unit, g.role].filter(Boolean).join(" ")], ["任期", g.start ? `${g.start} 至 ${g.end}` : ""], ["原因", g.reason],
        ["收件邮箱", g.state === "已发" || g.state === "已签" ? g.email : ""], ["签署截止", g.state === "已发" ? fmtTime(g.due) : ""],
        ["查看时间", g.state === "已发" && g.openedAt ? fmtTime(g.openedAt) : ""], ["提醒时间", g.state === "已发" && g.remindedAt ? fmtTime(g.remindedAt) : ""],
        ["签署时间", g.signedAt ? fmtTime(g.signedAt) : ""], ["协议 PDF", g.state === "已签" ? (g.mailedAt ? `已发送（${fmtTime(g.mailedAt)}）` : "生成中…") : ""],
        ["编号", g.no],
      ] : [];
      const note = !g ? "录用时已签署的无需重复发送"
        : g.state === "待发" ? `暂未发送：${g.error}`
        : g.state === "已过期" ? "本人未在期限内签署，可重新发送" : "";
      const open = p.PersonStatus !== "离任";
      const start = el("input", { type: "date", value: g?.start && g.state !== "已签" ? g.start : t0() });
      const end = el("input", { type: "date", value: g?.end && g.state !== "已签" ? g.end : "" });
      const label = !g || g.state === "已取消" ? "发送签署链接" : g.state === "已签" ? "重新签署" : g.state === "待发" ? "发送签署链接" : "重发签署链接";
      const send = el("button", { class: "btn primary small", type: "button", onclick: async () => {
        if (g?.state === "已签" && !confirm(`该成员已签署${named}。确认重新发送签署链接？`)) return;
        if (g?.state === "已发" && !confirm("确认重发？原签署链接将失效。")) return;
        send.disabled = true;
        try {
          const r = await api(`/v1/people/${p.id}/signing`, { method: "POST", body: { action: "send", start: start.value, end: end.value } });
          m.textContent = r.state === "已发" ? "签署链接已发送" : `暂未发送：${r.errorText || r.error}`; m.className = `msg ${r.state === "已发" ? "ok" : "bad"}`;
          later(1200);
        } catch (e) { m.textContent = errText(e); m.className = "msg bad"; send.disabled = false; }
      } }, label);
      const cancel = g && ["待发", "已发", "已过期"].includes(g.state) ? el("button", { class: "btn small danger", type: "button", onclick: async (e) => {
        if (!confirm("确认取消签署？签署链接将失效。")) return;
        e.currentTarget.disabled = true;
        try { await api(`/v1/people/${p.id}/signing`, { method: "POST", body: { action: "cancel" } }); route({ quiet: true }); } catch (er) { m.textContent = errText(er); m.className = "msg bad"; }
      } }, "取消签署") : null;
      return el("div", { class: "stack" },
        el("h3", {}, named),
        rows.length ? kv(rows, "cols2") : null,
        note ? el("p", { class: `note${g?.state === "待发" || g?.state === "已过期" ? " bad" : ""}` }, note) : null,
        open ? el("div", { class: "form" }, el("label", {}, "任期开始日期", start), el("label", {}, "任期结束日期", end, el("small", {}, "留空则为一年"))) : null,
        open ? el("div", { class: "actions" }, send, cancel, m) : null);
    };
    const load = async () => {
      try {
        const r = await api(`/v1/people/${p.id}/agreements`);
        const pdf = r.files.filter((f) => /\.pdf$/i.test(f.name));
        const list = pdf.length ? pdf : r.files;
        fill(box, h2c("协议", list.length),
          list.length ? el("ul", { class: "rows" }, list.map((f) => el("li", {},
            el("div", { class: "l1" }, el("b", {}, f.type || f.name)), el("div", { class: "l2" }, [f.signedAt ? `签署于 ${fmtTime(f.signedAt)}` : "", f.version, f.method].filter(Boolean).join(" · ")),
            el("div", { class: "actions" }, fileButton("查看", `/v1/people/${p.id}/agreements/${f.id}`, "small"))))) : empty("暂无协议"),
          lead());
      } catch (er) { fill(box, el("h2", {}, "协议"), el("p", { class: "msg bad" }, er.message), lead()); }
    };
    load();
    return box;
  }

  // 在任证明 / 志愿服务证明 (workbench, 12-17): HR can also issue them for people who have left, and withdraw one.
  // 推荐信 (12-26): that there is one, by whom and when; what it says is for the two of them.
  function letterCard(p) {
    const box = el("section", { class: "card", hidden: true });
    const load = async () => {
      try {
        const { letters: l } = await api(`/v1/people/${p.id}/letters`); box.hidden = !l.length;
        box.replaceChildren(h2c("推荐信", l.length), el("ul", { class: "rows" }, l.map((c) => el("li", {},
          el("div", { class: "l1" }, el("span", { class: "num" }, c.no), el("span", { class: `tag t-${c.status === "已完成" ? "ok" : "stop"}` }, c.status === "已完成" ? "有效" : "已作废")),
          el("div", { class: "l2" }, [`推荐人 ${c.referee}`, c.lang, c.issued].filter(Boolean).join(" · ")),
          c.status === "已完成" ? el("div", { class: "actions" }, el("button", { class: "btn small danger", type: "button", onclick: async (e) => {
            const btn = e.currentTarget, reason = prompt(`作废 ${c.no}？两人都会收到通知，官网核验将显示「已作废」。请填写原因`); if (!reason?.trim()) return;
            btn.disabled = true; try { await api(`/v1/letters/${c.id}/void`, { method: "POST", body: { reason } }); load(); } catch (er) { alert(er.message); btn.disabled = false; }
          } }, "作废")) : null))));
      } catch { box.hidden = true; }
    };
    load(); return box;
  }
  function certCard(p) {
    const box = el("section", { class: "card" }, el("h2", {}, "证明"), el("span", { class: "sk sk-sub" }));
    const m = el("p", { class: "msg", role: "status" });
    const issue = (type) => el("button", { class: "btn small", type: "button", onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true;
      const tab = openTab();
      try { openFile(await api(`/v1/people/${p.id}/certificates`, { method: "POST", body: { type } }).catch((x) => { tab?.close(); throw x; }), tab); m.textContent = "已生成"; m.className = "msg ok"; setTimeout(load, 600); }
      catch (er) { m.textContent = er.message; m.className = "msg bad"; } finally { b.disabled = false; }
    } }, `生成${type}`);
    const load = async () => {
      try {
        const r = await api(`/v1/people/${p.id}/certificates`);
        box.replaceChildren(h2c("证明", r.certificates.length),
          r.certificates.length ? el("ul", { class: "rows" }, r.certificates.map((c) => el("li", {},
            el("div", { class: "l1" }, el("span", { class: "num" }, c.number), el("span", { class: `tag t-${c.status === "有效" ? "ok" : "stop"}` }, c.status === "有效" ? "有效" : "已作废")),
            el("div", { class: "l2" }, [c.type, day(c.issuedOn), c.issuedBy].filter(Boolean).join(" · ")),
            c.status === "有效" ? el("div", { class: "actions" }, fileButton("查看", `/v1/desk/certificates/${c.id}`, "small"), el("button", { class: "btn small danger", type: "button", onclick: async (e) => {
              if (!confirm(`确认作废 ${c.number}？作废后官网核验将显示「已作废」。`)) return;
              e.currentTarget.disabled = true;
              try { await api(`/v1/certificates/${c.id}/void`, { method: "POST", body: {} }); load(); } catch (er) { alert(er.message); }
            } }, "作废")) : null))) : empty("暂无证明"),
          el("div", { class: "actions" }, p.PersonStatus !== "离任" ? issue("在任证明") : null, issue("志愿服务证明"), m));
      } catch (er) { box.replaceChildren(el("h2", {}, "证明"), el("p", { class: "msg bad" }, er.message)); }
    };
    load();
    return box;
  }

  // ------------------------------------------------------------ sidebar and phone menu
  // key, link, label, icon, who sees it
  const NAV = [
    ["home", "#/", "首页", "home", () => ME.isHR || ME.isAssessor],
    ["jobs", "#/jobs", "岗位", "jobs", () => ME.keepsJobs || ME.isAssessor],
    ["apps", "#/apps", "应聘申请", "apps", () => ME.isHR || ME.isAssessor],
    ["pool", "#/pool", "人才库", "pool", () => ME.isHR || ME.isHead],
    ["people", "#/people", "人员", "people", () => ME.hrPeople || ME.hrRoster || ME.isHead],
    ["alumni", "#/alumni", "校友会", "alumni", () => ME.hrPeople],
  ];
  const PAGE_DATA = {
    home: ["/v1/jobs", "/v1/applications"], jobs: ["/v1/jobs", "/v1/roles"], apps: ["/v1/jobs", "/v1/applications", "/v1/options"], people: ["/v1/people", "/v1/changes"], alumni: ["/v1/alumni"], pool: ["/v1/pool"],
    roles: ["/v1/jobs", "/v1/roles"],
  };
  const navEl = document.getElementById("nav");
  const COUNTS = {};
  function drawNav() {
    const items = NAV.filter((n) => n[4]());
    navEl.replaceChildren(
      el("div", { class: "nav-group" }, items.map(([key, href, label, ic]) => el("a", { href, "data-nav": key }, icon(ic), el("span", {}, label), COUNTS[key] ? el("span", { class: "n" }, String(COUNTS[key])) : null))),
      el("div", { class: "nav-group" }, el("p", {}, "其他"), el("a", { href: "/desk/" }, icon("desk"), el("span", {}, "工作台"), el("span", { class: "ext" }, icon("out"))),
        el("a", { href: SUPPORT, target: "_blank", rel: "noopener" }, icon("help"), el("span", {}, "支持中心"), el("span", { class: "ext" }, icon("out")))));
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
  // The first page: 首页 for whoever has applications to look at, 岗位 for a department's head, else 人员.
  const homeKey = () => (ME.isHR || ME.isAssessor ? "home" : ME.keepsJobs ? "jobs" : "people");
  let WARMED = false;
  async function route(opt = {}) {
    const seq = ++SEQ; USED = new Set(); QUIET = !!opt.quiet; UNSAVED = null;
    closeMenu();
    const [path, qs] = (location.hash.slice(1) || "/").split("?");
    const params = new URLSearchParams(qs || "");
    const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
    setNav(parts[0] === "roles" ? "jobs" : parts[0] || homeKey());
    view.className = "page";
    const timer = QUIET ? null : setTimeout(() => { if (seq === SEQ) skeleton(); }, 150);
    try {
      if (!parts.length) await { home, jobs: () => positions(params), people: () => people(params) }[homeKey()]();
      else if (parts[0] === "people" && parts[1]) await personDetail(parts[1]);
      else if (parts[0] === "people") await people(params);
      else if (parts[0] === "alumni") await alumni();
      else if (parts[0] === "jobs" && parts[1] && parts[1] !== "new") await positionPage(parts[1], "");
      else if (parts[0] === "roles" && parts[1]) await positionPage("", parts[1]);
      else if (parts[0] === "jobs" || parts[0] === "roles") await positions(params, parts[1] === "new"); // #/roles was a page of its own until 12-25
      else if (parts[0] === "pool") await poolPage(params);
      else if (parts[0] === "apps" && parts[1]) await appDetail(parts[1]);
      else if (parts[0] === "apps") await apps(params);
      else await home();
      // After the first page, the pages most people open next are read one at a time in the background.
      if (!WARMED) {
        WARMED = true;
        const next = [...(ME.keepsJobs || ME.isAssessor ? ["/v1/jobs", "/v1/roles"] : []), ...(ME.isHR || ME.isAssessor ? ["/v1/applications", "/v1/options"] : []), ...(ME.hrPeople || ME.hrRoster || ME.isHead ? ["/v1/people", "/v1/changes", "/v1/options"] : [])];
        setTimeout(() => warm([...new Set(next)]), 800);
      }
    } catch (e) {
      if (e !== STALE) fail(e);
    } finally { clearTimeout(timer); QUIET = false; }
  }

  async function start() {
    try {
      if (/_ID$|^API_ENDPOINT$/.test(CFG.client) || CFG.api === "API_ENDPOINT") throw new Error("工作台配置不完整，请联系 IT。");
      await handleRedirect();
      await accessToken();
      // The first page's data is read at the same time as who I am.
      const first = (location.hash.slice(1) || "/").split("?")[0].split("/").filter(Boolean)[0] || "home";
      prefetch(PAGE_DATA[first] || []);
      ME = await api("/v1/me");
      const t = store.get();
      document.getElementById("who").replaceChildren(
        el("b", {}, ME.name || t?.name || ""), el("span", {}, ME.isHR || ME.hrPeople || ME.hrRoster ? "人力资源与行政部" : ME.isHead ? "部门负责人" : ME.isAssessor ? "笔试、面试负责人" : ME.email || ""),
        el("div", { class: "who-actions" }, el("button", { class: "btn small text", type: "button", onclick: switchAccount }, "切换账号"), el("button", { class: "btn small text", type: "button", onclick: logout }, "退出"),
          window.AWDPI_I18N ? window.AWDPI_I18N.button((to) => api("/v1/desk/me/language", { method: "POST", body: { lang: to } }), "btn small text") : null));
      window.AWDPI_I18N?.names(() => api("/v1/desk/names")).catch(() => {});
      if (!ME.isHR && !ME.isAssessor && !ME.isHead && !ME.keepsJobs && !ME.hrPeople && !ME.hrRoster) {
        show(head("人事工作台"), card("暂无访问权限",
          kv([["当前账号", ME.email]]),
          el("p", { class: "muted" }, "如需访问，请联系人力资源与行政部。"),
          el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: switchAccount }, "切换账号"), el("a", { class: "btn", href: "/desk/" }, "返回工作台"))));
        return;
      }
      drawNav();
      // The menu shows what waits from the start, not only after the list was opened.
      if (ME.keepsJobs) Promise.all([load("/v1/jobs"), load("/v1/roles")]).then(([a, b]) => setCount("jobs", posCount(JSON.parse(b), JSON.parse(a).jobs))).catch(() => {});
      window.addEventListener("hashchange", () => route());
      window.addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });
      await route();
    } catch (e) {
      show(head("登录失败"), el("section", { class: "card error" }, el("h2", {}, "请重新登录"), el("p", {}, e.message || String(e)),
        el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: () => { store.clear(); login(); } }, "重新登录"))));
    }
  }
  start();
})();
