// 月报与 OKR, 监测评估 on the workbench (12-27). Loaded when one of these pages opens (desk.js, reportsApp).
// #/reports: the reports of the units somebody heads; #/reports/<id>: one report, filled in, read or approved;
// #/review: 监测评估处: this round, what waits for them, the totals, and the settings, which are theirs to change without IT.
// The backend is tools/hr-desk/src/reports.mjs and reportdoc.mjs; it decides what each person may do (`can`) and checks again.
"use strict";

window.AWDPIReports = (H) => {
  const { el, api, call, forget, show, act, msgLine, own, tag, dots, top, card, h2, field, wide, sel, tbl, empty, check, back, head, icon, helpLink, t, fmtTime } = H;
  const RP = "/v1/desk/reports", RV = "/v1/desk/review";
  const copyOf = (x) => JSON.parse(JSON.stringify(x)), key = () => Math.random().toString(36).slice(2, 10);
  const btn = (label, onclick, cls = "") => el("button", { class: `btn ${cls}`.trim(), type: "button", onclick }, label);
  const area = (value, oninput, rows = 3, more = {}) => el("textarea", { rows, oninput: (e) => oninput(e.target.value), ...more }, value || "");
  const input = (value, oninput, more = {}) => el("input", { value: value ?? "", oninput: (e) => oninput(e.target.value), ...more });
  const nr = (n) => (n == null ? "—" : Number(n).toLocaleString("en-GB"));
  const PLATFORMS = ["官网", "公众号", "小红书", "LinkedIn", "Instagram", "微博", "其他"], COUNTED = ["官网", "Instagram"]; // COUNTED as in reportdoc.mjs
  const NAME = { last: "上期 OKR 完成情况", nums: "数据", acts: "活动清单", items: "内容清单", result: "成果", extra: "额外产出", lessons: "经验总结", needs: "困难及需求", year: "年度总结", yearokr: "年度 OKR", next: "下期 OKR" };
  const titleOf = (b) => b.title || NAME[b.t] || "";
  const range = (r) => `${r.open} 至 ${r.due}`;
  const para = (v) => (v ? el("p", { class: "pre-line rp-p", translate: "no" }, v) : el("p", { class: "muted" }, "未填写"));

  // ------------------------------------------------------------ the sections of a report
  // r: a report as the backend gives it. ro: only to be read. changed(): something was typed.
  function sections(r, { ro, changed }) {
    const d = r.data; const hit = () => changed();
    const goalList = (list, render) => el("div", { class: "rp-goals" }, list.map((o, i) => el("div", { class: "rp-o" }, el("p", { class: "rp-ot" }, el("b", null, `O${i + 1}`), own(o.o)), o.krs.map((k, j) => render(k, i, j)))));
    // goals to be written: O and KRs, as many as the form allows
    function goalEdit(list, b, on) {
      const box = el("div", { class: "rp-goals" });
      const draw = () => {
        if (!list.length) list.push({ o: "", krs: [""] });
        box.replaceChildren(...list.map((o, i) => el("div", { class: "rp-o" },
          el("div", { class: "rp-line" }, el("b", null, `O${i + 1}`), input(o.o, (v) => { o.o = v; on(); }, { maxlength: 300, placeholder: "想达成的目标", "aria-label": `O${i + 1}` }), list.length > 1 ? btn("删除", () => { list.splice(i, 1); draw(); on(); }, "small text") : null),
          o.krs.map((k, j) => el("div", { class: "rp-line kr" }, el("b", null, `KR${j + 1}`), input(k, (v) => { o.krs[j] = v; on(); }, { maxlength: 300, placeholder: "可验证的结果，例如：完成 20 个部门的登记", "aria-label": `O${i + 1} KR${j + 1}` }), o.krs.length > 1 ? btn("删除", () => { o.krs.splice(j, 1); draw(); on(); }, "small text") : null)),
          !b.maxKR || o.krs.length < b.maxKR ? btn("添加 KR", () => { o.krs.push(""); draw(); on(); }, "small rp-addkr") : null)),
        !b.maxO || list.length < b.maxO ? btn("添加 O", () => { list.push({ o: "", krs: [""] }); draw(); on(); }, "small") : el("p", { class: "muted small" }, `最多 ${b.maxO} 个 O，每个 O 最多 ${b.maxKR || "不限"} 个 KR`));
      };
      draw(); return box;
    }
    // A made-up question or column: the box for it, and how its answer reads.
    const KIND = { 单行文字: "text", 文字: "text", 数字: "number", 日期: "date", 链接: "url" };
    const box = (type, options, value, set, label, nameIt) => {
      const named = (n) => { if (label) n.setAttribute("aria-label", label); return n; };
      if (type === "多行文字") return named(area(value, set, 3, { maxlength: 8000 }));
      if (type === "单选" || type === "是或否") { const l = type === "是或否" ? ["是", "否"] : options; if (l.length <= 5 && nameIt) { const nm = `o-${key()}`; return el("div", { class: "rp-yns many", role: "radiogroup", "aria-label": label || null }, l.map((o) => el("label", { class: "rp-yn" }, el("input", { type: "radio", name: nm, checked: value === o, onchange: () => set(o) }), own(o)))); } const n = sel("x", [["", "请选择"], ...l], value || ""); n.addEventListener("change", () => set(n.value)); return named(n); }
      if (type === "多选") { let v = Array.isArray(value) ? value : []; return el("div", { class: "checks" }, options.map((o) => check(el("input", { type: "checkbox", checked: v.includes(o), onchange: (e) => { v = e.target.checked ? [...v, o] : v.filter((x) => x !== o); set(v); } }), own(o)))); }
      return named(input(value, set, { type: KIND[type] || "text", ...(type === "数字" ? { min: 0, step: "any", inputmode: "decimal" } : type === "链接" ? { placeholder: "https://", maxlength: 1000 } : { maxlength: 1000 }) }));
    };
    const reads = (type, v) => (Array.isArray(v) ? v.join("、") : type === "数字" && v !== "" && v != null ? nr(v) : v || "");
    const colBoxes = (cols, a) => (cols || []).map((k) => (k.type === "文字" ? wide : field)(el("span", null, own(k.label), k.must ? null : el("small", { class: "rp-opt" }, "选填")), box(k.type, k.options || [], (a.x ??= {})[k.key], (v) => { a.x[k.key] = v; hit(); })));
    const colReads = (cols, a) => (cols || []).filter((k) => a.x?.[k.key]).map((k) => own(`${k.label}：${reads(k.type, a.x[k.key])}`));
    d.own ??= {};
    const DRAW = {
      note: () => null,
      q: (b) => (ro ? para(reads(b.type, d.own[b.id])) : box(b.type, b.options || [], d.own[b.id], (v) => { d.own[b.id] = v; hit(); }, b.title, true)),
      list: (b) => rowsOf(b.id, "添加一条", "本期没有", () => ({ key: key(), x: {} }), (a) => colBoxes(b.cols, a), (a) => colReads(b.cols, a), null, (d.own[b.id] = Array.isArray(d.own[b.id]) ? d.own[b.id] : [])),
      last(b) {
        if (!r.goals.length || r.goals[0].hand) {
          if (ro && !r.goals.length) return el("p", { class: "muted" }, "上期没有 OKR");
          if (!ro) {
            const list = copyOf(r.goals.map(({ o, krs }) => ({ o, krs }))), box = el("div"), none = el("input", { type: "checkbox", checked: d.none.last, onchange: (e) => { d.none.last = e.target.checked; hit(); } });
            const wrap = el("details", { open: !r.goals.length && !d.none.last }, el("summary", null, r.goals.length ? "修改补录的上期 OKR" : "补录上期 OKR"), el("p", { class: "muted small" }, "工作台里没有本单位上期的 OKR。把上期定下的目标填在这里，保存后再填完成情况"), goalEdit(list, { maxO: 0, maxKR: 0 }, () => {}), el("div", { class: "actions" }, btn("保存目标", (e) => { d.none.last = false; return r.saveGoals(e.currentTarget, list.filter((o) => o.o.trim())); }, "small")));
            box.append(r.goals.length ? goalsDone(b) : check(none, "上期没有 OKR"), wrap); return box;
          }
        }
        return goalsDone(b);
      },
      nums: (b) => el("div", { class: "form rp-nums" }, b.nums.map((k) => { const n = r.nums.find((x) => x.key === k) || { name: k }; return ro ? el("div", { class: "field" }, n.name, el("p", { class: "rp-n" }, d.nums[k] === "" || d.nums[k] == null ? "—" : nr(d.nums[k]))) : field(n.name, input(d.nums[k], (v) => { d.nums[k] = v; hit(); }, { type: "number", min: 0, step: 1, inputmode: "numeric" }), n.def); })),
      acts: (b) => rowsOf("acts", "添加活动", "本期没有活动", () => ({ key: key(), date: "", title: "", people: "", with: [] }), (a) => [
        field("日期", input(a.date, (v) => { a.date = v; hit(); }, { type: "date", min: `${r.round.from}-01` })), field("参与人数", input(a.people, (v) => { a.people = v; hit(); }, { type: "number", min: 0, step: 1, inputmode: "numeric" })), wide("名称和主题", input(a.title, (v) => { a.title = v; hit(); }, { maxlength: 200 })),
        r.units.length ? el("div", { class: "wide" }, el("details", { open: false }, el("summary", null, a.with.length ? `联合单位：${a.with.map((x) => r.units.find((u) => u.id === x)?.name).filter(Boolean).join("、")}` : "联合单位（选填）"), el("div", { class: "checks scroll" }, r.units.map((u) => check(el("input", { type: "checkbox", checked: a.with.includes(u.id), onchange: (e) => { a.with = e.target.checked ? [...a.with, u.id] : a.with.filter((x) => x !== u.id); hit(); } }), u.name))))) : null, colBoxes(b.cols, a),
      ], (a) => [a.date, own(a.title), `${nr(a.people)} 人`, a.with.length ? `联合：${a.with.map((x) => r.units.find((u) => u.id === x)?.name).filter(Boolean).join("、")}` : null, colReads(b.cols, a)], r.shared.length ? el("div", { class: "note" }, el("b", null, "已由其他单位登记，不用再填："), r.shared.map((s) => el("p", null, dots(s.date, own(s.title), s.by)))) : null),
      items: (b) => rowsOf("items", "添加内容", "本期没有内容产出", () => ({ key: key(), title: "", platform: "官网", reads: "" }), (a) => {
        const n = input(a.reads, (v) => { a.reads = v; hit(); }, { type: "number", min: 0, step: 1, inputmode: "numeric" }), note = el("small", null, "官网和 Instagram 的阅读量自动统计，不用填"), box1 = field("阅读量", n), sync = () => { const web = COUNTED.includes(a.platform); n.hidden = web; note.hidden = !web; }; box1.append(note);
        const p = sel("platform", PLATFORMS, a.platform); p.addEventListener("change", () => { a.platform = p.value; if (COUNTED.includes(a.platform)) { a.reads = ""; n.value = ""; } sync(); hit(); }); sync(); return [wide("名称", input(a.title, (v) => { a.title = v; hit(); }, { maxlength: 200 })), field("平台", p), box1, colBoxes(b.cols, a)];
      }, (a) => [own(a.title), a.platform, COUNTED.includes(a.platform) ? "阅读量自动统计" : `阅读量 ${nr(a.reads)}`, colReads(b.cols, a)]),
      year: () => [r.year.length ? el("details", { class: "rp-year" }, el("summary", null, "查看这一年各期的 OKR"), r.year.map((y) => [el("h3", null, y.name), goalList(y.goals, (k, i, j) => el("p", { class: "rp-krline" }, el("b", null, `KR${j + 1}`), own(k), doneTag(y.last?.[i]?.[j]?.done)))])) : null, ro ? para(d.year) : area(d.year, (v) => { d.year = v; hit(); }, 8, { maxlength: 12000, "aria-label": "年度总结" })],
      yearokr: (b) => (ro ? goalsRead(d.yearokr) : goalEdit(d.yearokr, b, hit)), next: (b) => (ro ? goalsRead(d.next) : goalEdit(d.next, b, hit)),
    };
    const doneTag = (v) => (v ? el("span", { class: `tag t-${v === "是" ? "ok" : "warn"}` }, v === "是" ? "已完成" : "未完成") : null);
    const goalsRead = (l) => { const x = l.filter((o) => o.o || o.krs.some(Boolean)); return x.length ? goalList(x, (k, i, j) => el("p", { class: "rp-krline" }, el("b", null, `KR${j + 1}`), own(k))) : el("p", { class: "muted" }, "未填写"); };
    function goalsDone(b = {}) {
      const lResult = b.result ? own(b.result) : "核心成果和证据数据", lWhy = b.why ? own(b.why) : "未完成原因和进展";
      return goalList(r.goals, (k, i, j) => {
        const row = (d.last[i] ??= []), a = (row[j] ??= { done: "", result: "", why: "" }); for (let n = 0; n < j; n++) row[n] ??= { done: "", result: "", why: "" };
        const title = el("p", { class: "rp-krline" }, el("b", null, `KR${j + 1}`), own(k), ro ? doneTag(a.done) : null);
        if (ro) return el("div", { class: "rp-kr" }, title, para(a.result), a.why ? [el("p", { class: "rp-sub" }, lWhy), para(a.why)] : null);
        const why = wide(lWhy, area(a.why, (v) => { a.why = v; hit(); }, 2, { maxlength: 3000 })), nm = `d-${i}-${j}-${key()}`; const sync = () => { why.hidden = a.done !== "否"; }; sync();
        const pick = (v) => el("label", { class: "rp-yn" }, el("input", { type: "radio", name: nm, checked: a.done === v, onchange: () => { a.done = v; sync(); hit(); } }), el("span", null, v === "是" ? "已完成" : "未完成"));
        return el("div", { class: "rp-kr" }, title, el("div", { class: "rp-yns", role: "radiogroup", "aria-label": `O${i + 1} KR${j + 1} 是否完成` }, pick("是"), pick("否")), el("div", { class: "form" }, wide(lResult, area(a.result, (v) => { a.result = v; hit(); }, 2, { maxlength: 3000, placeholder: "例如：办了 2 场培训，共 35 人参加" })), why));
      });
    }
    function rowsOf(k, add, noneText, fresh, edit, read, before, rows = d[k]) {
      const box = el("div", { class: "rp-list" });
      if (ro) return [before, rows.length ? el("ul", { class: "rows" }, rows.map((a) => el("li", null, el("div", { class: "l2" }, dots(read(a).flat()))))) : el("p", { class: "muted" }, d.none[k] ? noneText : "未填写")];
      const draw = () => box.replaceChildren(...rows.map((a, i) => el("div", { class: "item" }, el("div", { class: "rp-itemhead" }, el("b", null, i + 1), btn("删除", () => { rows.splice(i, 1); draw(); hit(); }, "small text")), el("div", { class: "form" }, edit(a)))),
        el("div", { class: "actions rp-add" }, btn(add, () => { rows.push(fresh()); d.none[k] = false; draw(); hit(); box.querySelector(".item:last-of-type input")?.focus(); }, "small"), rows.length ? null : check(el("input", { type: "checkbox", checked: d.none[k], onchange: (e) => { d.none[k] = e.target.checked; hit(); } }), noneText)));
      draw(); return [before, box];
    }
    const head1 = (b) => (b.title ? own(b.title) : b.t === "next" ? (r.nextName ? `下期 OKR（${r.nextName}）` : "下期 OKR") : b.t === "yearokr" ? "下一年度 OKR" : NAME[b.t]);
    return r.form.blocks.map((b) => b.t === "note" ? el("section", { class: "rp-block rp-text", id: `b-${b.id}` }, b.title ? el("h2", null, own(b.title)) : null, el("p", { class: "pre-line", translate: "no" }, b.help)) : el("section", { class: "card rp-block", id: `b-${b.id}` }, el("h2", null, head1(b), b.must ? null : el("small", null, "选填")), b.help && !ro ? el("p", { class: "muted rp-help" }, H.known(b.help)) : null,
      DRAW[b.t] ? DRAW[b.t](b) : ro ? para(d[b.t]) : area(d[b.t], (v) => { d[b.t] = v; hit(); }, 4, { maxlength: 8000, "aria-label": titleOf(b) })));
  }

  // ------------------------------------------------------------ one report
  let PROXY = ""; // the report somebody of 监测评估处 chose to fill in for a unit
  let FLUSH = null; // what was typed last, on its way out of the page
  const HELD = new Map(); // what could not be saved before the page was left: put back when the report is opened again (12-28)
  let FLYING = null; // the save that started when the page was left
  async function one(id) {
    const seq = H.seq(); if (FLYING) await FLYING; const r = await api(`${RP}/${id}`, { nocache: true }); if (seq !== H.seq()) throw H.STALE;
    const ro = !r.can.fill || (r.can.proxy && PROXY !== id), m = msgLine(), saved = el("span", { class: "muted small", role: "status" }), side = el("div"); let ver = r.ver, timer = 0, busy = null, dead = false;
    const jump = (at) => () => { const n = document.getElementById(`b-${at}`); n?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); };
    const listOf = (l) => el("ul", { class: "rp-todo" }, l.slice(0, 30).map((x) => el("li", null, el("button", { type: "button", onclick: jump(x.at) }, el("small", null, H.known(x.name)), el("span", null, H.known(x.text))))));
    // One save after the other. Nothing typed is given up: a save that fails is tried again, with everything typed since.
    // No answer: it may have been stored all the same; the next save then says what that would be (before), so that the
    // backend does not take it for somebody else's.
    let dirty = false, tries = 0, unsure = [], goalsNext = null, left = false; const root = el("div", { class: "rp-grid" });
    const held = !ro && HELD.get(id); if (held) { HELD.delete(id); if (held.ver === r.ver || held.unsure.length) { r.data = held.data; ver = held.ver; unsure = held.unsure; dirty = true; } }
    function stop() {
      dead = true; for (const n of root.querySelectorAll("input,textarea,select")) if (n.matches("textarea,input:not([type=radio]):not([type=checkbox]):not([type=date])")) n.readOnly = true; else n.disabled = true;
      root.before(el("p", { class: "note bad rp-stop", role: "alert" }, "这份报告刚在别处被修改，最近输入的内容没有保存。请先复制需要的内容，再刷新页面。")); saved.textContent = "";
    }
    async function save(goals) {
      clearTimeout(timer); timer = 0; if (goals) goalsNext = goals; if (dead) throw new Error("报告已在别处修改，请刷新页面");
      if (busy) { await busy.catch(() => {}); return dirty || goalsNext ? save() : null; }
      const data = copyOf(r.data), g = goalsNext; dirty = false; goalsNext = null; saved.textContent = "保存中…";
      busy = (async () => {
        try { const x = await call(`${RP}/${id}`, { method: "PATCH", body: { data, ver, ...(unsure.length ? { before: unsure } : {}), ...(g ? { goals: g } : {}) } }); ver = x.ver; unsure = []; tries = 0; r.check = x.check; forget(); m.say(""); saved.textContent = dirty ? "有修改未保存" : "已保存"; drawSide(); return x; }
        catch (e) {
          dirty = true; if (g && !goalsNext) goalsNext = g; saved.textContent = "尚未保存"; m.say(e.message, true);
          if (e.status === 409) { stop(); throw e; }
          if (!e.status || e.status >= 500) unsure = [...unsure, data].slice(-3);
          if (left) HELD.set(id, { data: r.data, ver, unsure }); else timer = setTimeout(() => save().catch(() => {}), Math.min(30000, 2000 * 2 ** tries++));
          throw e;
        } finally { busy = null; }
      })();
      return busy;
    }
    const guard = (e) => { if (dirty && !dead && root.isConnected) e.preventDefault(); else if (!root.isConnected) removeEventListener("beforeunload", guard); }; if (!ro) addEventListener("beforeunload", guard);
    FLUSH = ro ? null : () => { left = true; if (dirty && !dead) FLYING = save().catch(() => {}).finally(() => { FLYING = null; }); };
    const changed = () => { dirty = true; if (dead) return; saved.textContent = "有修改未保存"; clearTimeout(timer); timer = setTimeout(() => save().catch(() => {}), 900); };
    r.saveGoals = (b, list) => (list.length && list.every((o) => o.krs.some((k) => k.trim())) ? act(b, m, () => save(list), {}) : m.say("每个 O 至少填写一个 KR", true));
    const post = (action, more = {}) => api(`${RP}/${id}`, { method: "POST", body: { action, ...more } });
    const go = (label, action, cls, ok) => btn(label, (e) => act(e.currentTarget, m, async () => { if (!ro) { do await save(); while (dirty); if (r.check.miss.some((x) => action === "提交" || x.at === "next")) throw new Error("还有必填内容没有完成"); } return post(action); }, { ok }), cls);
    const why = (label, action, cls, hint) => { const n = el("textarea", { rows: 3, maxlength: 1000, name: "note" }), b = btn(label, () => (n.value.trim() ? act(b, m, () => post(action, { note: n.value }), { ok: "已保存" }) : m.say("请填写原因", true)), cls); return el("details", null, el("summary", null, label), el("div", { class: "form" }, wide("原因", n, hint)), el("div", { class: "actions" }, b)); };
    function drawSide() {
      const miss = r.check.miss, hints = r.check.hints;
      side.replaceChildren(card(null, el("div", { class: "statusbar" }, tag(r.state), r.timing && r.timing !== r.state ? tag(r.timing) : null, r.proxy ? el("span", { class: "tag t-wait" }, "代填") : null),
        H.kv([["截止日期", r.round.due], ["OKR 截止日期", r.round.okrDue < r.round.due ? r.round.okrDue : ""], ["负责人", r.head ? own(r.head) : "未登记"], ["对接人", r.contact ? own(r.contact.name) : "未指定"], ["提交", r.submitted ? [own(r.submitted.by), ` ${r.submitted.on}`] : ""], ["审阅", r.reviewed ? own(r.reviewed) : ""], ["OKR 完成率", r.rate && ro ? `${r.rate.pct}%（${r.rate.done}/${r.rate.all}）` : ""], ["免填原因", r.why ? own(r.why) : ""]]),
        ro ? null : [miss.length ? [el("h3", null, `还需填写（${miss.length}）`), listOf(miss)] : el("p", { class: "rp-ready" }, "必填内容已完成")],
        hints.length && (!ro || r.can.approve || r.can.back) ? [el("h3", null, `建议检查（${hints.length}）`), listOf(hints)] : null,
        el("div", { class: "actions" }, r.can.proxy && ro ? btn("代为填写", () => { PROXY = id; H.route(); }) : null, !ro ? go("提交", "提交", "primary", "已提交") : null, r.can.okr && !ro ? go("先提交下期 OKR", "提交 OKR", "", "OKR 已提交") : null, r.can.approve ? go("通过", "通过", "primary", "已通过") : null, r.can.undo ? go("撤回修改", "撤回", "", "已撤回") : null, r.can.unskip ? go("恢复填写", "恢复填写", "", "已恢复") : null), saved, m,
        r.can.back ? why("退回修改", "退回", "", "会发邮件给提交人和单位负责人") : null, r.can.skip ? why("本期免填", "免填", "", "只对本期有效，下期自动恢复") : null,
        r.log.length ? el("details", null, el("summary", null, "操作记录"), el("ul", { class: "rp-log" }, r.log.map((l) => el("li", { translate: "no" }, l.replace("T", " "))))) : null));
    }
    drawSide();
    // What the members of the unit wrote in these months (工作记录, 12-29), to put into the field that was being typed in.
    const mates = el("div"); let field0 = null; if (!ro) {
      root.addEventListener("focusin", (e) => { if (e.target.matches("textarea")) field0 = e.target; });
      const d = (x) => String(x || ""), from = `${d(r.round.from).slice(0, 7)}-01`, to = new Date(Date.UTC(Number(d(r.round.to).slice(0, 4)), Number(d(r.round.to).slice(5, 7)), 0)).toISOString().slice(0, 10);
      api(`/v1/desk/hours/period?unit=${encodeURIComponent(r.unitId)}&from=${from}&to=${to}`).then((w) => { if (seq !== H.seq() || !w.rows.length) return; const wm = msgLine();
        mates.append(card(null, el("details", null, el("summary", null, `成员工作记录（${w.rows.length}）`), el("p", { class: "muted small" }, "先点左边要写的栏目，再点「插入」"), wm, el("ul", { class: "rp-mates" }, w.rows.map((x) => el("li", null, el("div", null, own(x.activity), x.result ? el("small", { translate: "no" }, x.result) : null, el("small", null, dots(own(x.person), x.date))),
          btn("插入", () => { if (!field0?.isConnected || field0.readOnly || field0.disabled) return wm.say("请先点一下要写的栏目", true); const t = `${x.activity}${x.result ? `：${x.result}` : ""}`; field0.value = [field0.value.trimEnd(), t].filter(Boolean).join("\n"); field0.dispatchEvent(new Event("input", { bubbles: true })); return wm.say("已插入"); }, "small"))))))); }).catch(() => {}); // nothing for whoever fills it in from outside the unit
    }
    show(back(H.from() === "review" ? "监测评估" : "月报与 OKR", H.from() === "review" ? "#/review" : "#/reports"), head(r.unit), el("p", { class: "sub" }, dots(own(r.round.name), r.form.name ? H.known(r.form.name) : null)),
      r.note ? el("div", { class: "note bad" }, el("b", null, "需要修改："), own(r.note)) : null, r.can.proxy && !ro ? el("p", { class: "note" }, "你在代填这个单位的报告。提交后会注明由你代填，需由另一位同事审阅。") : null, ro ? null : el("p", { class: "note" }, "只填数量和工作情况。不要写求助者的姓名、经历或其他个案内容。"),
      (root.append(el("div", { class: "stack" }, sections(r, { ro, changed })), el("aside", { class: "rp-side" }, side, mates)), root));
    if (held && dirty) changed();
  }

  // ------------------------------------------------------------ 月报与 OKR: a head's own units
  const pct = (x) => (x ? `${x.pct}%（${x.done}/${x.all}）` : "—");
  async function list() {
    const r = await api(RP); if (!r.ready) return show(top(), card(null, empty("月报功能尚未启用")));
    const rows = (l) => tbl([["单位", "id"], ["负责人", null, true], ["对接人", null, true], ["OKR 完成率", "num", true], ["状态", "st"]], l.map((x) => ({ href: `#/reports/${x.id}`, cells: [el("a", { href: `#/reports/${x.id}` }, x.unit), x.head ? own(x.head) : "未登记", x.contact ? own(x.contact.name) : "—", pct(x.rate), [tag(x.state), x.timing && x.timing !== x.state ? tag(x.timing) : null]] })));
    const mine = r.now.filter((x) => x.own), led = r.now.filter((x) => !x.own);
    show(top(), r.round ? [mine.length ? card(null, mine.map((x) => el("div", { class: "rp-now" }, el("div", null, el("h2", null, x.unit), el("p", { class: "muted" }, dots(own(r.round.name), `${r.round.due} 截止`))), el("div", { class: "rp-nowr" }, tag(x.state), el("a", { class: `btn ${["未开始", "填写中", "已退回"].includes(x.state) ? "primary" : ""}`, href: `#/reports/${x.id}` }, ["未开始", "填写中"].includes(x.state) ? "填写" : x.state === "已退回" ? "修改" : "查看"))))) : null, led.length ? card(h2("下级单位", led.length), rows(led)) : null, !mine.length && !led.length ? card(null, empty("本期没有需要填写的报告")) : null] : card(null, empty(r.none ? "你负责的单位不需要填写月报" : "现在没有开放的报告")),
      r.next ? el("p", { class: "muted" }, dots(`下一期：${r.next.name}`, `${r.next.open} 开放`, `${r.next.due} 截止`)) : null,
      r.past.length ? card(h2("往期"), r.past.map((p, i) => el("details", { open: i === 0 }, el("summary", null, own(p.name)), rows(p.rows)))) : null);
  }

  // ------------------------------------------------------------ 监测评估
  let ROUND = "", SHOWN = "all";
  const pickRound = (r) => { const s = sel("round", r.rounds.map((x) => [x.key, x.name]), r.round?.key || ""); s.setAttribute("aria-label", "选择一期"); s.addEventListener("change", () => { ROUND = s.value; H.route(); }); return r.rounds.length > 1 ? s : null; };
  const q = () => (ROUND ? `?round=${encodeURIComponent(ROUND)}` : "");
  const stat = (n, label, small) => el("div", { class: "stat" }, el("b", null, n), el("span", null, label), small ? el("small", null, small) : null);
  async function progress(todo) {
    const r = await api(`${RV}${todo ? "" : q()}`), m = msgLine(), post = (body) => api(RV, { method: "POST", body: { round: r.round?.key, ...body } });
    const nextCard = r.next && !r.open ? card(h2("下一期"), H.kv([["名称", own(r.next.name)], ["开放日期", r.next.open], ["截止日期", r.next.due], ["填写单位", `${r.next.units} 个`]]), el("p", { class: r.saved ? "muted small" : "note" }, !r.saved ? "设置还没有保存过。请负责人在「设置」里核对单位、对接人和排期并保存，保存后才会按日期开放和发通知" : r.next.units ? "到开放日期自动开放，并通知各单位负责人" : "还没有单位需要填写，请先在「设置」里选择单位"), r.manager && r.next.units ? el("div", { class: "actions" }, r.canOpen ? btn("提前开放", (e) => (confirm(t(`现在开放「${r.next.name}」？会立即通知 ${r.next.units} 个单位`)) ? act(e.currentTarget, m, () => post({ action: "开放" }), { ok: "已开放" }) : null)) : null, el("a", { class: "btn", href: "#/review/settings" }, r.saved ? "修改设置" : "打开设置"), m) : null) : null;
    if (!r.round && todo) return show(top(), card(null, empty("没有待审阅的报告")));
    if (!r.round) return show(top(), nextCard || card(null, empty("排期里没有下一期，请在「设置」里添加")));
    const need = r.rows.filter((x) => x.state !== "免填"), late = (x) => ["未开始", "填写中", "已退回"].includes(x.state);
    if (todo) { const l = r.rows.filter((x) => x.turn), my = l.filter((x) => x.contact?.email === r.me), rest = l.filter((x) => x.contact?.email !== r.me); const t2 = (x) => tbl([["单位", "id"], ["负责人", null, true], ["首次提交", "date", true], ["OKR 完成率", "num", true], ["建议检查", "num", true]], x.map((y) => ({ href: `#/reports/${y.id}?from=review`, cells: [el("a", { href: `#/reports/${y.id}?from=review` }, y.unit), y.head ? own(y.head) : "未登记", y.first, pct(y.rate), y.hints ? `${y.hints} 类问题` : "—"] })));
      return show(top(), card(h2("由我对接", my.length), my.length ? t2(my) : empty("没有待审阅的报告")), rest.length ? card(h2("其他", rest.length), el("p", { class: "muted small" }, "没有指定对接人，或由其他同事对接"), t2(rest)) : null); }
    const FILTERS = [["all", "全部", () => true], ["mine", "由我对接", (x) => x.contact?.email === r.me], ["late", "未提交", late], ["done", "已提交", (x) => ["已提交", "已通过"].includes(x.state)], ["nohead", "没有负责人", (x) => x.noHead]], f = FILTERS.find((x) => x[0] === SHOWN) || FILTERS[0], rows = r.rows.filter(f[2]), chase = rows.filter(late);
    const s = sel("show", FILTERS.map(([k, n, fn]) => [k, `${t(n)}（${r.rows.filter(fn).length}）`]), f[0]); s.addEventListener("change", () => { SHOWN = s.value; H.route({ quiet: true }); });
    show(top(pickRound(r)), el("p", { class: "sub" }, dots(own(r.round.name), r.round.state, range(r.round), `${r.round.sum} 前完成汇总`)),
      el("div", { class: "stats board" }, stat(need.length, "需填写"), stat(need.filter((x) => ["已提交", "已通过"].includes(x.state)).length, "已提交"), stat(need.filter((x) => x.state === "已通过").length, "已通过"), stat(r.rows.filter((x) => x.timing === "逾期").length, "逾期未交")),
      card(null, el("div", { class: "filters" }, field("显示", s), r.open && r.reviewer && chase.length ? btn(`发送催交邮件（${chase.length}）`, (e) => (confirm(t(`给 ${chase.length} 个未提交的单位发催交邮件？`)) ? act(e.currentTarget, m, () => post({ action: "催交", ids: chase.map((x) => x.id) }), { ok: (x) => `已发送 ${x.n} 封` }) : null)) : null, m),
        rows.length ? tbl([["单位", "id"], ["表单", null, true], ["负责人", null, true], ["对接人", null, true], ["OKR 完成率", "num", true], ["按时情况", null, true], ["状态", "st"]], rows.map((x) => ({ href: `#/reports/${x.id}?from=review`, cells: [el("a", { href: `#/reports/${x.id}?from=review` }, x.unit), H.known(x.form), x.head ? own(x.head) : el("span", { class: "tag t-warn" }, "未登记"), x.contact ? own(x.contact.name) : "—", pct(x.rate), x.timing && x.timing !== "免填" ? tag(x.timing) : "—", [tag(x.state), x.proxy ? el("span", { class: "sub2" }, "代填") : null, x.why ? el("span", { class: "sub2" }, own(x.why)) : null]] }))) : empty("没有符合条件的单位")), nextCard);
  }

  async function summary() {
    const r = await api(`${RV}/summary${q()}`), m = msgLine(); if (!r.round) return show(top(), card(null, empty("还没有开放过的报告")));
    const open = r.round.state !== "已定稿", post = (body) => api(RV, { method: "POST", body: { round: r.round.key, ...body } }), year = r.nums.some((n) => n.year != null);
    const diff = (n) => { if (n.n == null || n.prev == null) return null; const d = n.n - n.prev; return el("span", { class: "sub2" }, d === 0 ? "与上期相同" : d > 0 ? `比上期多 ${nr(d)}` : `比上期少 ${nr(-d)}`); };
    const say = (n) => { if (!open || !r.reviewer) return n.say ? own(n.say) : "—"; const i = input(n.say, () => {}, { maxlength: 500, placeholder: "选填", "aria-label": `${n.name} 说明` }); i.addEventListener("change", () => { m.say(""); post({ action: "说明", num: n.key, note: i.value }).then(() => m.say("已保存")).catch((e) => m.say(e.message, true)); }); return i; };
    const numTbl = tbl([["指标", "id"], ["本期数据", "num", true], ...(year ? [["全年累计", "num", true]] : []), ["来源", "rp-src", true], ["说明", "rp-say", true]], r.nums.map((n) => ({ cells: [[H.known(n.name), n.def ? el("span", { class: "sub2" }, H.known(n.def)) : null, n.note ? el("span", { class: "sub2 rp-note" }, n.note) : null], n.n == null ? el("span", { class: "tag t-bad" }, "缺失") : [el("b", { class: "rp-big" }, nr(n.n)), diff(n)], ...(year ? [nr(n.year)] : []),
      n.parts.length ? el("details", null, el("summary", null, `${n.parts.length} 个来源`), el("ul", { class: "rp-parts" }, n.parts.map((p) => el("li", null, el("span", null, p.unit), el("b", null, nr(p.n)))))) : "—", say(n)] })));
    // Instagram, counted by the system (tools/social-stats)
    const ig = r.social, up = (n) => (n > 0 ? `增加 ${nr(n)}` : n < 0 ? `减少 ${nr(-n)}` : "没有变化");
    const igCard = ig ? card(h2("Instagram（自动统计）"), ig.views == null ? empty("这段时间没有数据") : [el("div", { class: "stats board" }, stat(nr(ig.views), "浏览量"), stat(nr(ig.interactions), "互动"), stat(nr(ig.posts), "发布帖子"), stat(nr(ig.followers), "期末粉丝", ig.gained == null ? null : up(ig.gained))),
      el("p", { class: "muted small" }, dots(`数据更新到 ${ig.until}`, ig.since > `${r.round.from}-01` ? `从 ${ig.since} 开始统计` : null))]) : null;
    const group = new Map(); for (const h of r.hints) { const k = `${h.id}`; group.set(k, { unit: h.unit, id: h.id, l: [...(group.get(k)?.l || []), h] }); }
    const lock = r.manager ? open ? btn("定稿", (e) => (confirm(t("定稿后各单位不能再修改。现在定稿？")) ? act(e.currentTarget, m, () => post({ action: "定稿" }), { ok: "已定稿" }) : null), "primary") : btn("重新打开", (e) => act(e.currentTarget, m, () => post({ action: "重新打开" }), { ok: "已重新打开" })) : null;
    show(top(pickRound(r), btn("导出 Excel", () => excel(r)), btn("导出 Word", () => word(r)), lock), el("p", { class: "sub" }, dots(own(r.round.name), r.round.state, `已提交 ${r.count.in}/${r.count.all}`, `已通过 ${r.count.done}`)),
      open && r.count.in < r.count.all ? el("p", { class: "note" }, `还有 ${r.count.all - r.count.in} 个单位没有提交，数据会继续变化`) : null, m,
      card(h2("指标"), r.before ? el("p", { class: "muted small" }, `上期指 ${r.before}`) : null, numTbl), igCard,
      r.same.length || r.dropped.length ? card(h2("可能重复的活动", r.same.length || null), r.same.length ? [el("p", { class: "muted small" }, "日期相同、名称相近。确认是同一场的，只计 1 场"), el("ul", { class: "rows" }, r.same.map(([a, b]) => el("li", null, el("div", { class: "l1" }, el("span", null, dots(a.date, a.unit, own(a.title), `${nr(a.people)} 人`)), open && r.reviewer ? btn("算同一场", (e) => act(e.currentTarget, m, () => post({ action: "算同一场", id: b.id }), {}), "small") : null), el("div", { class: "l2" }, dots(b.date, b.unit, own(b.title), `${nr(b.people)} 人`)))))] : null,
        r.dropped.length ? el("details", null, el("summary", null, `已合并（${r.dropped.length}）`), el("ul", { class: "rows" }, r.dropped.map((a) => el("li", null, el("div", { class: "l1" }, el("span", null, dots(a.date, a.unit, own(a.title))), open && r.reviewer ? btn("分开计", (e) => act(e.currentTarget, m, () => post({ action: "分开计", id: a.id }), {}), "small text") : null))))) : null) : null,
      el("div", { class: "grid" }, el("div", { class: "s6" }, card(h2("OKR 完成率"), r.rates.length ? el("ul", { class: "bars" }, r.rates.map((x) => el("li", null, el("a", { class: "bl", href: `#/reports/${x.id}?from=review` }, x.unit), el("span", { class: "bt" }, bar(x.rate.pct)), el("span", null, `${x.rate.pct}%（${x.rate.done}/${x.rate.all}）`)))) : empty("还没有数据"))),
        el("div", { class: "s6" }, card(h2("困难及需求", r.needs.length || null), r.needs.length ? el("ul", { class: "rows" }, r.needs.map((x) => el("li", null, el("div", { class: "l1" }, el("a", { href: `#/reports/${x.id}?from=review` }, x.unit)), para(x.text)))) : empty("没有单位填写")))),
      card(h2("建议检查", group.size || null), group.size ? el("ul", { class: "rows" }, [...group.values()].map((g) => el("li", null, el("details", null, el("summary", null, g.unit, el("span", { class: "count" }, g.l.length)), el("ul", { class: "rp-parts" }, g.l.map((h) => el("li", null, el("span", null, dots(H.known(h.name), H.known(h.text))), el("small", null, h.kind)))), el("a", { href: `#/reports/${g.id}?from=review` }, "打开报告"))))) : empty("没有")));
  }
  const bar = (n) => { const i = el("i"); i.style.width = `${n}%`; return i; };
  const save = (blob, name) => { const url = URL.createObjectURL(blob), a = el("a", { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
  function excel(r) {
    const year = r.nums.some((n) => n.year != null), T = (l) => ({ label: t(l), width: 16, type: "text" }), W = (l) => ({ label: t(l), width: 48, type: "text" }), n = (l) => ({ label: t(l), width: 12, type: "number" });
    save(window.AWDPI_XLSX([{ name: t("指标"), cols: [T("指标"), n("本期数据"), ...(year ? [n("全年累计")] : []), W("来源"), W("说明")], rows: r.nums.map((x) => [t(x.name), x.n ?? "", ...(year ? [x.year ?? ""] : []), x.parts.map((p) => `${t(p.unit)} ${p.n}`).join("；"), x.say || (x.n == null ? t("缺失") : "")]) },
      { name: t("OKR 完成率"), cols: [T("单位"), n("完成"), n("全部"), n("完成率 %")], rows: r.rates.map((x) => [t(x.unit), x.rate.done, x.rate.all, x.rate.pct]) }, { name: t("活动清单"), cols: [T("单位"), T("日期"), W("名称"), n("参与人数"), T("联合单位")], rows: r.acts.map((x) => [t(x.unit), x.date, x.title, x.people, x.with.map(t).join("、")]) },
      { name: t("内容清单"), cols: [T("单位"), W("名称"), T("平台"), n("阅读量")], rows: r.items.map((x) => [t(x.unit), x.title, t(x.platform), x.reads]) }, ...(r.own.length ? [{ name: t("自定义问题"), cols: [T("单位"), W("问题"), W("回答")], rows: r.own.map((x) => [t(x.unit), x.title, x.text]) }] : []), ...r.lists.map((l) => ({ name: l.title, cols: [T("单位"), ...l.cols.map((k) => ({ label: k.label, width: k.type === "文字" ? 32 : 16, type: k.type === "数字" ? "number" : "text" }))], rows: l.rows.map(([u, ...v]) => [t(u), ...v]) })),
      ...(r.social?.views != null ? [{ name: "Instagram", cols: [T("指标"), n("本期数据")], rows: [["浏览量", r.social.views], ["互动", r.social.interactions], ["发布帖子", r.social.posts], ["期末粉丝", r.social.followers ?? ""], ["粉丝增减", r.social.gained ?? ""]].map(([k, v]) => [t(k), v]) }] : []),
      { name: t("困难及需求"), cols: [T("单位"), W("内容")], rows: r.needs.map((x) => [t(x.unit), x.text]) }]), `${r.round.name}.xlsx`);
  }
  function word(r) {
    const b = [["h1", r.round.name], ["p", `${t("已提交")} ${r.count.in}/${r.count.all}`], ["h2", t("指标")], ["table", [[t("指标"), t("本期数据"), t("说明")], ...r.nums.map((n) => [t(n.name), n.n == null ? t("缺失") : nr(n.n), n.say || ""])]], ["h2", t("OKR 完成率")], ["table", [[t("单位"), t("完成率")], ...r.rates.map((x) => [t(x.unit), `${x.rate.pct}% (${x.rate.done}/${x.rate.all})`])]]];
    if (r.acts.length) b.push(["h2", t("活动清单")], ["table", [[t("日期"), t("名称"), t("单位"), t("参与人数")], ...r.acts.map((a) => [a.date, a.title, [t(a.unit), ...a.with.map(t)].join("、"), String(a.people)])]]);
    for (const l of r.lists) b.push(["h2", l.title], ["table", [[t("单位"), ...l.cols.map((k) => k.label)], ...l.rows.map(([u, ...v]) => [t(u), ...v])]]);
    const by = new Map(); for (const x of r.own) by.set(x.title, [...(by.get(x.title) || []), x]); for (const [q, l] of by) b.push(["h2", q], ["table", [[t("单位"), t("回答")], ...l.map((x) => [t(x.unit), x.text])]]);
    if (r.needs.length) b.push(["h2", t("困难及需求")], ...r.needs.flatMap((x) => [["h3", t(x.unit)], ["p", x.text]])); save(window.AWDPI_DOCX(b), `${r.round.name}.docx`);
  }

  // ------------------------------------------------------------ 设置: everything 监测评估处 may change by itself
  const SECT = [["rounds", "排期"], ["units", "单位"], ["forms", "表单"], ["nums", "指标"], ["chase", "提醒"], ["words", "检查规则"], ["people", "管理和记录"]];
  let S = null, C = null, OPEN_FORM = ""; const OPENED = new Set(); // the settings as read, and as changed on this page so far
  const dirty = () => !!C && JSON.stringify(C) !== JSON.stringify(S.cfg);
  // The same as datesFor in reportdoc.mjs: the last Monday of the last month, four weeks, one more to add up.
  const plus = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const YM_OK = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v); // Safari and Firefox on a computer show a plain box for months
  function datesFor(to) { const [y, mo] = to.split("-").map(Number), end = new Date(Date.UTC(y, mo, 0)), open = plus(end.toISOString().slice(0, 10), -((end.getUTCDay() + 6) % 7)); return { open, okrDue: plus(open, 27), due: plus(open, 27), sum: plus(open, 34) }; }
  async function settings(a) {
    const seq = H.seq(), now = await api(`${RV}/settings`); if (seq !== H.seq()) throw H.STALE;
    if (!C || !dirty() || !S) { S = now; C = copyOf(now.cfg); } else S = { ...now, cfg: S.cfg, rev: S.rev };
    const sect = SECT.find((x) => x[0] === a) || SECT[0], box = el("div", { class: "stack" }), foot = el("div", { class: "rp-save" });
    const hit = () => drawFoot(); const redraw = () => { box.replaceChildren(...[DRAWS[sect[0]](redraw, hit)].flat(Infinity).filter(Boolean)); drawFoot(); };
    function drawFoot() {
      if (!dirty() && S.rev) { foot.replaceChildren(); foot.hidden = true; return; } foot.hidden = false; if (foot.childNodes.length) return;
      const m = msgLine(), freeze = S.open, when = freeze ? sel("when", [["next", "从下一期开始"], ["now", `本期也改（${freeze.name}）`]], "next") : null;
      const go = btn("保存", () => act(go, m, async () => {
        const body = { cfg: C, rev: S.rev, now: when?.value === "now" };
        if (body.now) { const e = (await api(`${RV}/settings`, { method: "POST", body: { ...body, dry: true } })).effect, line = (l, w) => (l?.length ? `\n${w}：${l.map(t).join("、")}` : ""); if (!confirm(`${t("本期会有这些变化")}${line(e?.added, t("新增填写"))}${line(e?.off, t("改为不填"))}${line(e?.changed, t("表单改变"))}${line(e?.kept, t("已提交，不受影响"))}${[e?.added, e?.off, e?.changed, e?.kept].some((l) => l?.length) ? "" : `\n${t("各单位的表单没有变化")}`}`)) return null; }
        const x = await api(`${RV}/settings`, { method: "POST", body }); C = null; return x;
      }, { ok: (x) => (x ? "已保存" : "") }), "primary");
      foot.replaceChildren(...[el("span", null, S.rev ? "有未保存的修改" : "第一次使用：核对后保存，才会开始按日期通知"), when, go, S.rev || dirty() ? btn("放弃", () => { C = copyOf(S.cfg); foot.replaceChildren(); redraw(); }) : null, m].filter(Boolean));
    }
    redraw();
    show(top(), el("nav", { class: "rp-sects", "aria-label": "设置" }, SECT.map(([k, n]) => el("a", { href: `#/review/settings/${k}`, class: k === sect[0] ? "on" : null, "aria-current": k === sect[0] ? "page" : null }, n))), box, foot);
  }
  const move = (l, i, by, redraw) => { [l[i], l[i + by]] = [l[i + by], l[i]]; redraw(); };
  const upDown = (l, i, redraw) => [el("button", { class: "btn small text", type: "button", disabled: i === 0, onclick: () => move(l, i, -1, redraw) }, "上移"), el("button", { class: "btn small text", type: "button", disabled: i === l.length - 1, onclick: () => move(l, i, 1, redraw) }, "下移")];
  const tick = (on, set, label) => check(el("input", { type: "checkbox", checked: on, onchange: (e) => set(e.target.checked) }), label);
  const DRAWS = {
    rounds(redraw, hit) {
      const st = (k) => S.opened.find((x) => x.key === k)?.state || "", free = C.rounds.filter((r) => !st(r.key));
      const again = (w) => () => { if (!confirm(t("未开放的各期会按这套排期重新生成。继续？"))) return; const kept = C.rounds.filter((r) => st(r.key)), end = kept.map((r) => r.to).sort().at(-1) || ""; C.rounds = [...kept, ...S.presets[w].flat().filter((r) => r.from > end && r.due >= S.today)]; redraw(); };
      return [card(h2("排期"), el("p", { class: "muted" }, "到开放日期自动开放并通知。每份报告填写上一份定下的 OKR 的完成情况，再定下一份要完成的 OKR，改排期后仍会自动衔接"),
        el("ul", { class: "rows rp-rounds" }, C.rounds.map((r) => {
          const state = st(r.key), cur = S.open?.key === r.key, lockAll = !!state && !cur, date = (k, l, hint) => field(l, input(r[k], (v) => { r[k] = v; hit(); }, { type: "date", disabled: lockAll || (!!state && k === "open") }), hint), sum = el("span", { class: "muted" }, dots(`${r.open} 开放`, `${r.due} 截止`));
          const retime = () => { if (!r.to) return; Object.assign(r, datesFor(r.to)); redraw(); };
          return el("li", null, el("details", { open: OPENED.has(r.key), ontoggle: (e) => OPENED[e.target.open ? "add" : "delete"](r.key) }, el("summary", null, own(r.name), " ", el("span", { class: "tag t-wait" }, r.kind), state ? tag(state) : null, " ", sum), el("div", { class: "form" }, field("名称", input(r.name, (v) => { r.name = v; hit(); }, { maxlength: 60, disabled: lockAll })), field("类型", (() => { const s = sel("kind", S.kinds, r.kind); s.disabled = !!state; s.addEventListener("change", () => { r.kind = s.value; hit(); }); return s; })()),
            field("开始月份", input(r.from, (v) => { r.from = v; hit(); }, { type: "month", placeholder: "2027-03", disabled: !!state })), field("结束月份", (() => { const i = input(r.to, () => {}, { type: "month", placeholder: "2027-04", disabled: !!state }); i.addEventListener("change", () => { if (!YM_OK(i.value)) return; r.to = i.value; retime(); }); return i; })(), state ? null : "修改后自动重算下面的日期"), date("open", "开放日期"), date("okrDue", "OKR 截止日期", "想提前收下期 OKR，就填一个更早的日期"), date("due", "截止日期"), date("sum", "汇总完成日期")),
            state ? el("p", { class: "muted small" }, lockAll ? "已定稿，不能修改" : "已开放，只能修改名称和截止日期，保存后马上生效") : el("div", { class: "actions" }, btn("删除这一期", () => { C.rounds = C.rounds.filter((x) => x !== r); redraw(); }, "small danger"))));
        })), el("div", { class: "actions" }, btn("添加一期", () => { const last = C.rounds.at(-1), y = Number((last?.to || S.today).slice(0, 4)), n = Number((last?.to || S.today).slice(5, 7)), at = (k) => { const d = new Date(Date.UTC(y, n - 1 + k, 1)); return d.toISOString().slice(0, 7); }; const r = { key: `r${key()}`, name: "", kind: S.kinds[0], from: at(1), to: at(2), ...datesFor(at(2)) }; OPENED.add(r.key); C.rounds.push(r); redraw(); }, "small"))),
      card(h2("按现成的排期重新生成"), el("ul", { class: "rows" }, [["乙", "四期双月报加年报", "11–2 月合并为年报，避开期末考试和春节"], ["甲", "五期双月报加年报", "1–2 月月报改为年报"]].map(([w, n, d]) => el("li", null, el("div", { class: "l1" }, el("span", null, n), btn("使用", again(w), "small")), el("div", { class: "l2" }, d)))), el("p", { class: "muted small" }, `只替换还没开放的 ${free.length} 期`))];
    },
    units(redraw, hit) {
      const forms = [["", "请选择"], ...C.forms.map((f) => [f.key, f.name])], team = [["", "未指定"], ...S.team.map((p) => [p.email, p.name])], hand = C.nums.filter((n) => n.src === "hand" && !n.off), u = (id) => C.units[id] || { every: false, annual: false, form: "", by: "", nums: [] };
      const set = (id, f) => { C.units[id] = { ...u(id), ...f }; const x = C.units[id]; if ((x.every || x.annual) && !x.form) x.form = C.forms[0].key; };
      const row = (x) => { const c = u(x.id), pickForm = sel("form", forms, c.form), by = sel("by", c.by && !S.team.some((p) => p.email === c.by) ? [...team, [c.by, c.by]] : team, c.by); pickForm.addEventListener("change", () => { set(x.id, { form: pickForm.value }); hit(); }); by.addEventListener("change", () => { set(x.id, { by: by.value }); hit(); }); for (const s of [pickForm, by]) { s.setAttribute("aria-label", x.name); s.disabled = !c.every && !c.annual; }
        const cb = (k, l) => el("input", { type: "checkbox", checked: c[k], "aria-label": `${x.name} ${l}`, onchange: (e) => { set(x.id, { [k]: e.target.checked }); redraw(); } });
        return { cells: [[x.name, x.up ? el("span", { class: "sub2" }, x.up) : null], x.head ? own(x.head) : el("span", { class: "tag t-warn" }, "未登记"), cb("every", "双月报"), cb("annual", "年报"), pickForm, by, hand.length && (c.every || c.annual) ? el("details", null, el("summary", null, c.nums.length ? c.nums.map((k) => t(C.nums.find((n) => n.key === k)?.name || "")).join("、") : "无"), el("div", { class: "checks scroll" }, hand.map((n) => tick(c.nums.includes(n.key), (on) => { set(x.id, { nums: on ? [...c.nums, n.key] : c.nums.filter((k) => k !== n.key) }); c.nums = C.units[x.id].nums; hit(); }, H.known(n.name))))) : "—"] }; };
      const cols = [["单位", "id"], ["负责人", null, true], ["双月报", null, true], ["年报", null, true], ["表单", null, true], ["对接人", null, true], ["另填指标", null, true]], on = S.units.filter((x) => u(x.id).every || u(x.id).annual), off = S.units.filter((x) => !on.includes(x)), rest = el("div");
      const find = (v) => { const l = off.filter((x) => !v || `${x.name}${x.up}`.includes(v)); rest.replaceChildren(l.length ? tbl(cols, l.slice(0, 60).map(row)) : empty("没有找到")); }; find("");
      const none = on.filter((x) => !u(x.id).by).length, bulk = sel("bulk", team.slice(1), ""), many = team.length > 1 && none ? el("div", { class: "actions" }, el("span", { class: "muted small" }, `${none} 个单位没有对接人，全部交给`), bulk, btn("指定", () => { for (const x of on) if (!u(x.id).by) set(x.id, { by: bulk.value }); redraw(); }, "small")) : null;
      return [card(h2("需要填写的单位", on.length), el("p", { class: "muted" }, "负责人来自组织架构，换人后不用改这里。对接人改了马上生效，其他修改从下一期开始"), on.length ? tbl(cols, on.map(row)) : empty("还没有选择单位"), many), card(h2("不填写的单位", off.length), el("div", { class: "filters" }, field("搜索", input("", (v) => find(v.trim()), { type: "search", placeholder: "单位名称" }))), rest)];
    },
    forms: (redraw, hit) => formEditor(redraw, hit),
    nums(redraw, hit) {
      const asked = (k) => C.forms.some((f) => f.blocks.some((b) => b.t === "nums" && b.on && b.nums.includes(k))) || Object.values(C.units).some((u) => (u.every || u.annual) && u.nums.includes(k));
      const refs = REFS(); const row = (n, i) => { const src = sel("src", Object.entries(S.sources), n.src), agg = sel("agg", Object.entries(S.aggs), n.agg), base = C.nums.filter((x) => x !== n && x.src !== "calc"); src.addEventListener("change", () => { n.src = src.value; redraw(); }); agg.addEventListener("change", () => { n.agg = agg.value; hit(); });
        const warn = n.off ? "" : n.src === "hand" && !asked(n.key) ? "没有单位填写这项" : n.src === "calc" && !n.from.length ? "没有选择相加的指标" : n.src === "own" && !refs.has(n.ref) ? "没有选择问题或清单" : "";
        return el("li", { class: n.off ? "rp-off" : null }, el("details", { open: OPENED.has(n.key), ontoggle: (e) => OPENED[e.target.open ? "add" : "delete"](n.key) }, el("summary", null, H.known(n.name || "新指标"), " ", n.off ? el("span", { class: "tag t-stop" }, "已停用") : warn ? el("span", { class: "tag t-warn" }, warn) : null, " ", el("span", { class: "muted" }, S.sources[n.src])),
          el("div", { class: "form" }, field("名称", input(n.name, (v) => { n.name = v; hit(); }, { maxlength: 40 })), field("数据来源", src), wide("口径（怎么算才算）", area(n.def, (v) => { n.def = v; hit(); }, 2, { maxlength: 300 }), "填写时显示在输入框下面"), n.src === "calc" ? el("div", { class: "field wide" }, "相加的指标", el("div", { class: "checks" }, base.map((b) => tick(n.from.includes(b.key), (v) => { n.from = v ? [...n.from, b.key] : n.from.filter((k) => k !== b.key); hit(); }, H.known(b.name))))) : null, n.src === "own" ? wide("取哪一项", (() => { const x = sel("ref", [["", "请选择"], ...refs], n.ref || ""); x.addEventListener("change", () => { n.ref = x.value; redraw(); }); return x; })(), refs.size ? "各单位填的数字相加，或清单的条数" : "表单里还没有数字问题或清单") : null, field("全年怎么合计", agg)),
          el("div", { class: "rp-opts" }, tick(n.sum, (v) => { n.sum = v; hit(); }, "显示在汇总表"), tick(n.off, (v) => { n.off = v; redraw(); }, "停用"), upDown(C.nums, i, redraw)))); };
      return card(h2("指标", C.nums.filter((n) => !n.off).length), el("p", { class: "muted" }, "停用的指标不再收集，往期数据保留。官网阅读量、Instagram 浏览量和活跃志愿者由系统统计，其他先手动填写"), el("ul", { class: "rows" }, C.nums.map(row)), el("div", { class: "actions" }, btn("添加指标", () => { const k = `n${key()}`; OPENED.add(k); C.nums.push({ key: k, name: "", def: "", src: "hand", ref: "", agg: "sum", from: [], sum: true, off: false }); redraw(); }, "small")));
    },
    chase(redraw, hit) {
      const c = C.chase, n = (k, l, hint) => field(l, input(c[k], (v) => { c[k] = v; hit(); }, { type: "number", min: k === "every" ? 1 : 0, max: 14 }), hint);
      return card(h2("提醒"), el("div", { class: "form" }, n("every", "每隔几天催一次", "只催还没提交的单位"), n("before", "截止前几天再提醒一次", "填 0 表示不提醒"), wide("开放通知标题", input(c.openTitle, (v) => { c.openTitle = v; hit(); }, { maxlength: 100 })), wide("开放通知正文", area(c.openText, (v) => { c.openText = v; hit(); }, 4, { maxlength: 1500 })), wide("催交邮件标题", input(c.chaseTitle, (v) => { c.chaseTitle = v; hit(); }, { maxlength: 100 })), wide("催交邮件正文", area(c.chaseText, (v) => { c.chaseText = v; hit(); }, 3, { maxlength: 1500 }))),
        el("p", { class: "muted small" }, "{期}、{单位}、{截止日}、{对接人} 会换成实际内容。邮件末尾自动附填写链接。发给单位负责人，没有负责人的发给对接人"));
    },
    words(redraw, hit) {
      const w = el("input", { maxlength: 30, placeholder: "例如：多起" }), k = sel("kind", S.hintKinds, S.hintKinds[0]), add = () => { const v = w.value.trim(); if (v && !C.words.some((x) => x.w === v)) C.words.push({ w: v, kind: k.value, must: false }); redraw(); };
      return card(h2("检查规则", C.words.length), el("p", { class: "muted" }, "报告里出现这些词时提示填写人。勾选「必须修改」的，改掉才能提交。没有数字的成果和 KR 会自动提示"), S.hintKinds.map((h) => [el("h3", null, h), el("ul", { class: "rp-words" }, C.words.filter((x) => x.kind === h).map((x) => el("li", null, own(x.w), tick(x.must, (v) => { x.must = v; hit(); }, "必须修改"), btn("删除", () => { C.words = C.words.filter((y) => y !== x); redraw(); }, "small text"))))]), el("div", { class: "filters" }, field("添加词语", w), field("类别", k), btn("添加", add)));
    },
    people(redraw, hit) {
      const m = msgLine();
      return [card(h2("谁能修改设置"), el("p", { class: "muted" }, "监测评估处负责人始终可以修改，还可以指定其他同事。其他同事只能审阅和代填"), S.head ? el("p", null, "负责人：", own(S.head.name)) : el("p", { class: "note" }, "组织架构里还没有登记监测评估处负责人，目前只有超级管理员能修改设置"), S.team.filter((p) => p.email !== S.head?.email).length ? el("div", { class: "checks" }, S.team.filter((p) => p.email !== S.head?.email).map((p) => tick(C.managers.includes(p.email), (v) => { C.managers = v ? [...C.managers, p.email] : C.managers.filter((x) => x !== p.email); hit(); }, own(p.name)))) : empty("监测评估处还没有其他在册成员")),
        card(h2("修改记录", S.history.length || null), S.history.length ? el("ul", { class: "rows" }, S.history.map((v, i) => el("li", null, el("div", { class: "l1" }, el("span", null, H.known(v.what)), i === 0 ? el("span", { class: "tag t-ok" }, "当前") : btn("恢复到这一版", (e) => (confirm(t("恢复这一版的设置？从下一期开始生效")) ? act(e.currentTarget, m, async () => { const x = await api(`${RV}/settings`, { method: "POST", body: { action: "恢复", to: v.rev, rev: S.rev } }); C = null; return x; }, { ok: "已恢复" }) : null), "small")), el("div", { class: "l2" }, dots(`第 ${v.rev} 版`, own(v.by), fmtTime(v.at)))))) : empty("还没有修改过，目前使用默认设置"), m)];
    },
  };
  // ------------------------------------------------------------ 表单: the form as people see it, changed in place
  let AT = "", ADD = -1, KIND = "双月报", DRAG = ""; // the section that is open, where the next one goes, the kind of round shown
  const REFS = () => { const out = new Map(); for (const f of C.forms) for (const b of f.blocks) { if (b.t === "q" && b.type === "数字") out.set(b.id, b.title); if (b.t === "list") out.set(`${b.id}#`, `${b.title}：${t("条数")}`); for (const k of b.cols || []) if (k.type === "数字") out.set(`${b.id}#${k.key}`, `${titleOf(b)}：${k.label}`); } return out; };
  const shownIn = (b, kind) => (kind === "只填数字" ? !!S.blocks[b.t]?.num || b.t === "list" || (b.t === "q" && b.type === "数字") : b.when === "ann" ? kind === "年报" : b.when === "bi" ? kind === "双月报" : true);
  // A made-up report around the sections to show: goals nobody set, one empty line in every list.
  const fake = (blocks) => ({ goals: [{ o: "让各部门用上工作台", krs: ["办 2 场使用培训"] }], data: { last: [], nums: {}, acts: blocks.some((b) => b.t === "acts") ? [{ key: "a", with: [], x: {} }] : [], items: blocks.some((b) => b.t === "items") ? [{ key: "a", platform: "公众号", x: {} }] : [], none: {}, yearokr: [], next: [], own: Object.fromEntries(blocks.filter((b) => b.t === "list").map((b) => [b.id, [{ key: "a", x: {} }]])) }, nums: C.nums, form: { blocks }, round: { from: S.today.slice(0, 7) }, units: [], shared: [], year: [], nextName: "" });
  function formEditor(redraw, hit) {
    const f = C.forms.find((x) => x.key === OPEN_FORM) || C.forms[0]; OPEN_FORM = f.key; const users = (k) => S.units.filter((u) => C.units[u.id]?.form === k && (C.units[u.id].every || C.units[u.id].annual)), using = users(f.key), open = (k) => { OPEN_FORM = k; AT = ""; ADD = -1; redraw(); };
    const fresh = () => { const n = { key: `f${key()}`, name: t("新表单"), blocks: [{ id: `q${key()}`, t: "q", title: t("新问题"), type: "多行文字", options: [], must: true, help: "", when: "all", only: [] }] }; C.forms.push(n); open(n.key); };
    const copy = () => { const n = { ...copyOf(f), key: `f${key()}`, name: `${t(f.name)} 2` }; C.forms.push(n); open(n.key); }; // the sections keep their ids: the same question in both adds up
    const del = () => { if (using.length) return alert(t("还有单位在用这份表单，请先给它们换一份")); if (confirm(t(`删除表单「${f.name}」？`))) { C.forms = C.forms.filter((x) => x !== f); open(C.forms[0].key); } };
    const count = (ref) => C.nums.find((n) => !n.off && n.src === "own" && n.ref === ref);
    const drop = (b) => { const lost = C.nums.filter((n) => !n.off && n.src === "own" && n.ref.split("#")[0] === b.id && !C.forms.some((x) => x !== f && x.blocks.some((y) => y.id === b.id))); if (!confirm(t(`删除「${titleOf(b) || t("说明文字")}」？`) + (lost.length ? `\n${t("会同时停用这些指标")}：${lost.map((n) => n.name).join("、")}` : ""))) return; for (const n of lost) { n.off = true; n.ref = ""; } f.blocks = f.blocks.filter((x) => x !== b); AT = ""; redraw(); };
    const put = (b, i) => { f.blocks.splice(i, 0, b); AT = b.id; ADD = -1; if (!shownIn(b, KIND)) KIND = "年报"; redraw(); document.getElementById(`ed-${b.id}`)?.scrollIntoView({ block: "nearest" }); };
    const make = (k, i) => { const base = { must: k !== "note", help: "", when: "all", only: [], title: "" }; if (S.blocks[k]) return put({ ...base, id: k, t: k, ...(S.blocks[k].ann || k === "year" ? { when: "ann" } : {}), ...(k === "nums" ? { nums: [] } : {}), ...(["next", "yearokr"].includes(k) ? { maxO: 3, maxKR: 3 } : {}), ...(["acts", "items"].includes(k) ? { cols: [] } : {}) }, i);
      put({ ...base, id: `${k}${key()}`, t: k, ...(k === "q" ? { title: t("新问题"), type: "单行文字", options: [] } : k === "list" ? { title: t("新清单"), cols: [{ key: key(), label: t("名称"), type: "文字", must: true, options: [] }, { key: key(), label: t("数量"), type: "数字", must: false, options: [] }] } : { help: t("在这里写给填写人看的说明") }) }, i); };
    // where a new section goes, and which kinds there are
    const adder = (i) => { const rest = Object.keys(S.blocks).filter((k) => !f.blocks.some((b) => b.t === k)); return ADD === i ? el("div", { class: "rp-adder open" }, el("div", null, el("b", null, "自定义"), el("div", { class: "rp-adds" }, [["q", "一个问题", "文字、数字、日期、单选、多选等"], ["list", "一份清单", "一条一行，列由你定"], ["note", "说明文字", "只给填写人看，不用填"]].map(([k, n, d]) => el("button", { type: "button", onclick: () => make(k, i) }, el("b", null, n), el("small", null, d))))), rest.length ? el("div", null, el("b", null, "系统栏目"), el("div", { class: "rp-adds" }, rest.map((k) => el("button", { type: "button", onclick: () => make(k, i) }, el("b", null, NAME[k]))))) : null, btn("取消", () => { ADD = -1; redraw(); }, "small text"))
      : el("div", { class: `rp-adder${i === f.blocks.length ? " last" : ""}` }, el("button", { type: "button", class: "rp-plus", "aria-label": "在这里添加", onclick: () => { ADD = i; redraw(); } }, i === f.blocks.length ? "添加栏目或问题" : "+")); };
    function cols(b, live) {
      const list = el("div", { class: "rp-cols" }); const again = () => { draw(); live(); };
      const draw = () => list.replaceChildren(...b.cols.map((k, i) => { const ty = sel("ct", S.colTypes, k.type); ty.setAttribute("aria-label", "列的类型"); ty.addEventListener("change", () => { k.type = ty.value; k.options ??= []; again(); });
        return el("div", { class: "rp-col" }, input(k.label, (v) => { k.label = v; live(); }, { maxlength: 60, "aria-label": "列名", placeholder: "列名" }), ty, tick(k.must, (v) => { k.must = v; live(); }, "必填"), el("span", null, upDown(b.cols, i, again), btn("删除", () => { b.cols.splice(i, 1); again(); }, "small text")), k.type === "单选" ? el("div", { class: "wide" }, area((k.options || []).join("\n"), (v) => { k.options = v.split("\n").map((x) => x.trim()).filter(Boolean); live(); }, 3, { placeholder: "每行一个选项", "aria-label": "选项" })) : null, k.type === "数字" ? el("div", { class: "wide" }, counted(`${b.id}#${k.key}`, k.label)) : null); }),
        el("div", null, btn("添加一列", () => { b.cols.push({ key: key(), label: "", type: "文字", must: false, options: [] }); again(); list.querySelectorAll(".rp-col")[b.cols.length - 1]?.querySelector("input")?.focus(); }, "small"))); draw(); return list;
    }
    // Whether what is asked here is added up for the whole organisation.
    function counted(ref, name) { const box = el("span", { class: "rp-counted" }), draw = () => { const n = count(ref); box.replaceChildren(...(n ? [el("span", { class: "muted small" }, "已计入汇总：", own(n.name)), btn("取消", () => { C.nums = C.nums.filter((x) => x !== n); draw(); hit(); }, "small text")] : [btn("计入汇总", () => { let nm = String(name || t("新指标")).slice(0, 36); while (C.nums.some((x) => x.name === nm)) nm += " 2"; C.nums.push({ key: `n${key()}`, name: nm, def: "", src: "own", ref, agg: "sum", from: [], sum: true, off: false }); draw(); hit(); }, "small text")])); }; draw(); return box; }
    function edit(b, live) {
      const hand = C.nums.filter((n) => n.src === "hand" && !n.off), sys = S.blocks[b.t], rows = [];
      rows.push(wide(b.t === "note" ? "标题（选填）" : b.t === "q" ? "问题内容" : "标题", input(b.title, (v) => { b.title = v; live(); }, { maxlength: 60, placeholder: sys ? NAME[b.t] : "" }), sys ? "留空则用原来的名称" : null));
      rows.push(wide(b.t === "note" ? "内容" : "填写说明（选填）", area(b.help, (v) => { b.help = v; live(); }, b.t === "note" ? 4 : 2, { maxlength: b.t === "note" ? 2000 : 300 })));
      if (b.t === "q") { const ty = sel("qt", S.askTypes, b.type), extra = el("div", { class: "wide" }), sync = () => extra.replaceChildren(...[["单选", "多选"].includes(b.type) ? el("div", { class: "form" }, wide("选项", area(b.options.join("\n"), (v) => { b.options = v.split("\n").map((x) => x.trim()).filter(Boolean); live(); }, 4), "每行一个，至少两个")) : null, b.type === "数字" ? counted(b.id, b.title) : null].filter(Boolean)); ty.addEventListener("change", () => { b.type = ty.value; if (b.type !== "数字" && count(b.id)) C.nums = C.nums.filter((n) => n !== count(b.id)); sync(); live(); }); sync(); rows.push(field("回答类型", ty), extra); }
      if (b.t === "list") rows.push(el("div", { class: "field wide" }, "列", cols(b, live), counted(`${b.id}#`, b.title ? `${b.title}${t("（条数）")}` : ""), el("small", null, "「计入汇总」会把各单位填的加起来，显示在汇总表")));
      if (["acts", "items"].includes(b.t)) rows.push(el("div", { class: "field wide" }, "增加自己的列", el("small", null, b.t === "acts" ? "日期、名称、参与人数和联合单位用于统计，不能删除" : "名称、平台和阅读量用于统计，不能删除"), cols(b, live)));
      if (b.t === "nums") { const l = el("div", { class: "checks" }), draw = () => l.replaceChildren(...C.nums.filter((n) => n.src === "hand" && !n.off).map((n) => tick(b.nums.includes(n.key), (v) => { b.nums = v ? [...b.nums, n.key] : b.nums.filter((k) => k !== n.key); live(); }, H.known(n.name)))), nn = el("input", { maxlength: 40, placeholder: "例如：培训人次", "aria-label": "新数据项的名称" }); draw(); rows.push(el("div", { class: "field wide" }, "要填哪些数据", hand.length ? null : el("small", null, "还没有数据项"), l, el("div", { class: "rp-new" }, nn, btn("新建数据项", () => { const v = nn.value.trim(); if (!v || C.nums.some((n) => n.name === v)) return nn.focus(); const n = { key: `n${key()}`, name: v, def: "", src: "hand", ref: "", agg: "sum", from: [], sum: true, off: false }; C.nums.push(n); b.nums.push(n.key); nn.value = ""; draw(); live(); }, "small")))); }
      if (b.t === "last") rows.push(field("成果一栏的名称", input(b.result, (v) => { b.result = v; live(); }, { maxlength: 60, placeholder: "核心成果和证据数据" })), field("未完成一栏的名称", input(b.why, (v) => { b.why = v; live(); }, { maxlength: 60, placeholder: "未完成原因和进展" })));
      if (b.maxO !== undefined) for (const [k, l] of [["maxO", "O 最多"], ["maxKR", "每个 O 的 KR 最多"]]) rows.push(field(l, input(b[k] || "", (v) => { b[k] = Number(v) || 0; live(); }, { type: "number", min: 0, max: 20, placeholder: "不限" })));
      if (!sys?.ann) { const w = sel("when", Object.entries(S.whens), b.when); w.addEventListener("change", () => { b.when = w.value; hit(); redraw(); }); rows.push(field("什么时候出现", w)); }
      if (b.t !== "note") rows.push(tick(b.must, (v) => { b.must = v; live(); }, "必填"));
      if (using.length > 1) { const sm = el("summary"), say = () => { sm.textContent = b.only.length ? `只给 ${b.only.length} 个单位看` : "给所有使用这份表单的单位看"; }; say(); rows.push(el("div", { class: "wide" }, el("details", null, sm, el("p", { class: "muted small" }, "不勾选就是全部"), el("div", { class: "checks scroll" }, using.map((u) => tick(b.only.includes(u.id), (v) => { b.only = v ? [...b.only, u.id] : b.only.filter((x) => x !== u.id); say(); hit(); }, u.name)))))); }
      return el("div", { class: "rp-edit" }, sys?.okr ? el("p", { class: "muted small" }, b.t === "last" ? "自动带出上一份报告定下的 OKR，并计算完成率" : "这里定下的 OKR 会自动带到下一份报告") : null, el("div", { class: "form" }, rows), el("div", { class: "actions" }, btn("完成", () => { AT = ""; redraw(); }, "small primary"), sys ? null : btn("复制", () => { const n = { ...copyOf(b), id: `${b.t}${key()}` }; put(n, f.blocks.indexOf(b) + 1); }, "small"), btn("删除", () => drop(b), "small danger")));
    }
    const view = (b) => { const n = sections(fake([copyOf(b)]), { ro: false, changed: () => {} })[0]; n.removeAttribute("id"); n.inert = true; return n; };
    function item(b, i) {
      const on = AT === b.id, shown1 = shownIn(b, KIND), pv = el("div", { class: "rp-see" }, view(b)), live = () => { hit(); pv.replaceChildren(view(b)); };
      const grip = el("span", { class: "rp-grip", draggable: "true", title: "拖动调整顺序", "aria-hidden": "true", ondragstart: (e) => { DRAG = b.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", b.id); requestAnimationFrame(() => box.classList.add("drag")); }, ondragend: () => { DRAG = ""; document.querySelectorAll(".rp-item").forEach((n) => n.classList.remove("drag", "over", "under")); } }, "⠿");
      const low = (e) => { const q = box.getBoundingClientRect(); return e.clientY > q.top + q.height / 2; };
      const box = el("div", { class: `rp-item${on ? " on" : ""}${shown1 ? "" : " dim"}`, id: `ed-${b.id}`, ondragover: (e) => { if (!DRAG || DRAG === b.id) return; e.preventDefault(); const u = low(e); box.classList.toggle("under", u); box.classList.toggle("over", !u); }, ondragleave: () => box.classList.remove("over", "under"), ondrop: (e) => { if (!DRAG || DRAG === b.id) return; e.preventDefault(); const u = low(e), m = f.blocks.find((x) => x.id === DRAG); f.blocks = f.blocks.filter((x) => x !== m); f.blocks.splice(f.blocks.indexOf(b) + (u ? 1 : 0), 0, m); DRAG = ""; redraw(); } },
        el("div", { class: "rp-bar" }, grip, el("span", { class: "rp-tags" }, S.blocks[b.t] ? null : el("span", { class: "tag t-new" }, "自定义"), b.when !== "all" ? el("span", { class: "tag t-wait" }, S.whens[b.when]) : null, b.only.length ? el("span", { class: "tag t-wait" }, `仅 ${b.only.length} 个单位`) : null), upDown(f.blocks, i, redraw), btn(on ? "收起" : "编辑", () => { AT = on ? "" : b.id; redraw(); }, "small")), pv, on ? edit(b, live) : null);
      return box;
    }
    const kind = sel("pv", S.kinds, KIND); kind.addEventListener("change", () => { KIND = kind.value; redraw(); });
    return el("div", { class: "rp-forms" }, card(h2("表单", C.forms.length), el("ul", { class: "rp-pick" }, C.forms.map((x) => el("li", null, el("button", { type: "button", class: x === f ? "on" : null, onclick: () => open(x.key) }, el("span", null, H.known(x.name)), el("small", null, `${users(x.key).length} 个单位`))))), el("div", { class: "actions" }, btn("新建表单", fresh, "small"))),
      el("div", { class: "stack rp-canvas" }, card(h2(H.known(f.name), null, [btn("复制整份", copy, "small"), C.forms.length > 1 ? btn("删除", del, "small danger") : null]), el("div", { class: "form" }, field("名称", input(f.name, (v) => { f.name = v; hit(); }, { maxlength: 40 })), field("按哪种报告显示", kind, "灰色的栏目在这种报告里不出现")), el("p", { class: "muted small" }, using.length ? `使用单位：${using.map((u) => t(u.name)).join("、")}` : "还没有单位使用。在「单位」里选择")),
        f.blocks.map((b, i) => [adder(i), item(b, i)]), adder(f.blocks.length)));
  }

  return {
    page: (id) => (/^\d+$/.test(id || "") ? one(id) : list()),
    review: (a, b) => (a === "settings" ? settings(b) : a === "summary" ? summary() : progress(a === "todo")),
    leave: () => { FLUSH?.(); FLUSH = null; },
  };
};
