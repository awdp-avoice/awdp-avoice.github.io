// 工作记录 on the workbench (12-29). Loaded when one of these pages opens (desk.js, recordsApp).
// #/hours: what the person wrote, by month; #/hours/new: the same with the form open; #/hours/timeline: their 时间轴;
// #/hours/team and #/hours/person/<id>: for heads and HR. The backend is tools/hr-desk/src/hours.mjs and records.mjs.
"use strict";

window.AWDPIRecords = (H) => {
  const { el, api, forget, show, act, msgLine, own, tag, dots, top, card, h2, field, wide, sel, tbl, empty, back, head, kv, formData, today, addDays, EN } = H;
  const HR = "/v1/desk/hours", MAX_PHOTOS = 3, STATES = ["有成果", "进行中", "未有成果"];
  const btn = (label, onclick, cls = "") => el("button", { class: `btn ${cls}`.trim(), type: "button", onclick }, label);
  const hoursOf = (n) => `${n} 小时`, monthOf = (d) => d.slice(0, 7);
  const monthName = (m) => (EN ? new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Europe/London" }) : `${Number(m.slice(0, 4))} 年 ${Number(m.slice(5))} 月`);
  const lastDay = (m) => { const d = new Date(`${m}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return d.toISOString().slice(0, 10); };
  const CASES = /个案|救助|法律支持|心理支持|语言支持/; // units that meet people who ask for help
  const drop = () => { forget(HR); H.refreshHome?.(); };

  // ------------------------------------------------------------ pictures: made small here, shown only when asked for
  async function smaller(file) {
    let bmp; try { if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) throw new Error("type"); bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error("无法读取图片，请使用 JPG 或 PNG"); }
    for (const [edge, q] of [[1600, 0.82], [1280, 0.75], [1000, 0.7], [800, 0.6]]) {
      const k = Math.min(1, edge / Math.max(bmp.width, bmp.height)), c = el("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      const u = c.toDataURL("image/jpeg", q); if (u.length * 0.75 < 390 * 1024) return u;
    }
    throw new Error("图片过大，请换一张");
  }
  function photosOf(x) {
    if (!x.photos.length) return null; const box = el("div", { class: "wr-pics", hidden: true }), m = msgLine();
    const b = btn(`查看图片（${x.photos.length}）`, async () => {
      if (!box.hidden) { box.hidden = true; return; } box.hidden = false; if (box.childElementCount) return;
      b.disabled = true; try { for (const f of x.photos) { const r = await api(`${HR}/${x.id}/photos/${f}`); box.append(el("img", { src: `data:image/jpeg;base64,${r.data}`, alt: "", loading: "lazy" })); } } catch (e) { m.say(e.message, true); } finally { b.disabled = false; }
    }, "small");
    return el("div", { class: "wr-more" }, b, m, box);
  }

  // ------------------------------------------------------------ the form. x: an entry to change; kind 补写: from before, for the timeline only
  function form(r, { x = null, kind = "记录", date = "" } = {}) {
    const old = (x?.kind || kind) === "补写", unit = x && r.units.some((u) => u.id === x.unitId) ? x.unitId : r.units[0]?.id || "";
    const f = el("form", { class: "form cols", onsubmit: (e) => e.preventDefault() }), m = msgLine(), extra = el("div", { class: "wide wr-extra" });
    const unitIn = r.units.length > 1 ? sel("unitId", r.units.map((u) => [u.id, u.name]), unit) : el("input", { type: "hidden", name: "unitId", value: unit }), hint = el("small");
    const drawExtra = () => {
      const qs = (!old && r.questions?.[unitIn.value]) || [], name = r.units.find((u) => u.id === unitIn.value)?.name || ""; hint.textContent = CASES.test(name) ? "只写工作类型和数量，不写求助者的任何信息" : "请勿填写求助者的姓名或经历";
      extra.hidden = !qs.length; extra.replaceChildren(...qs.map((q) => { const v = x?.extra?.[q.key] || ""; return el("label", null, own(q.label), q.type === "select" ? sel(`x_${q.key}`, [["", "请选择"], ...q.options], v) : el("input", { name: `x_${q.key}`, value: v, maxlength: 200, ...(q.type === "number" ? { type: "number", min: 0, step: "any" } : {}) })); }));
      if (qs.length) extra.append(el("small", null, "本部门增加的问题，选填"));
    };
    unitIn.addEventListener("change", drawExtra);
    let keep = [...(x?.photos || [])], fresh = []; const list = el("div", { class: "wr-new" }), file = el("input", { type: "file", accept: "image/*", multiple: true, hidden: true });
    const drawPics = () => { list.replaceChildren(...keep.map((id, i) => el("span", { class: "wr-chip" }, `图片 ${i + 1}`, btn("移除", () => { keep = keep.filter((y) => y !== id); drawPics(); }, "small text"))), ...fresh.map((u) => el("span", { class: "wr-chip" }, el("img", { src: u, alt: "" }), btn("移除", () => { fresh = fresh.filter((y) => y !== u); drawPics(); }, "small text")))); pick.disabled = keep.length + fresh.length >= MAX_PHOTOS; };
    const pick = btn("添加图片", () => file.click());
    file.addEventListener("change", async () => { const l = [...file.files]; file.value = ""; for (const y of l) { if (keep.length + fresh.length >= MAX_PHOTOS) { m.say(`最多 ${MAX_PHOTOS} 张图片`, true); break; } try { fresh.push(await smaller(y)); m.say(""); } catch (e) { m.say(e.message, true); } } drawPics(); });
    f.append(field("日期", el("input", { type: "date", name: "date", max: r.today, min: old ? "2015-01-01" : addDays(r.today, -180), value: x?.date || date || (old ? "" : r.today) }), old ? "记不清可以选大概的日期" : null), field("状态", sel("state", [["", "请选择"], ...STATES], x?.state || "")));
    if (r.units.length > 1) f.append(wide("部门", unitIn)); else f.append(unitIn);
    const doing = wide("做了什么事", el("input", { name: "activity", maxlength: 250, value: x && x.kind !== "没有安排" ? x.activity : "", placeholder: "例如：校对 1 月推文 3 篇，和设计确认封面" })); doing.append(hint);
    f.append(doing, wide("成果或数字（选填）", el("textarea", { name: "result", rows: 2, maxlength: 500, placeholder: "例如：3 篇已发布，共 1,200 次阅读" }, x?.result || "")), field("链接（选填）", el("input", { name: "link", type: "url", maxlength: 400, placeholder: "https://", value: x?.link || "" })),
      old ? "" : field("时长（选填）", el("input", { type: "number", name: "hours", min: 0.5, max: 24, step: 0.5, value: x?.hours || "" }), "填写后由部门负责人确认，计入志愿服务证明"), extra);
    drawExtra(); drawPics();
    const save = btn("保存", () => act(save, m, async () => {
      const d = formData(f), ex = {}; for (const [k, v] of Object.entries(d)) if (k.startsWith("x_")) { ex[k.slice(2)] = v; delete d[k]; }
      const a = await api(x ? `${HR}/${x.id}` : HR, { method: x ? "PATCH" : "POST", body: { ...d, kind: x?.kind || kind, extra: ex, photos: keep, newPhotos: fresh }, form: f }); drop(); return a;
    }, { ok: (a) => (a.photosLost ? "已保存，但有图片没有上传成功" : "已保存") }), "primary");
    const del = x ? btn("删除", () => confirm("删除这条记录？删除后不能恢复") && act(del, m, async () => { const a = await api(`${HR}/${x.id}`, { method: "PATCH", body: { action: "delete" } }); drop(); return a; }, { ok: "已删除" }), "danger") : null;
    return [f, list, el("div", { class: "actions" }, save, pick, del, file, m)];
  }

  // ------------------------------------------------------------ one entry in a list
  const answers = (x, qs) => (qs || []).filter((q) => x.extra?.[q.key]).map((q) => el("span", null, own(q.label), "：", own(x.extra[q.key])));
  function row(x, { edit = null, qs = [], many = false } = {}) {
    const none = x.kind === "没有安排"; let box = null, open = null;
    if (edit) { box = el("div", { hidden: true }); open = btn("编辑", () => { if (!box.childElementCount) box.append(...edit(x)); box.hidden = !box.hidden; open.textContent = box.hidden ? "编辑" : "收起"; }, "small"); }
    return el("li", null, el("div", { class: "l1" }, none ? el("span", null, "没有安排到工作") : own(x.activity), none ? null : tag(x.state), open),
      el("div", { class: "l2" }, dots(x.date, many ? x.unit : null, x.hours ? hoursOf(x.hours) : null, x.hours ? H.shown(x.status) : null, ...answers(x, qs))),
      x.result ? el("p", { class: "small pre-line", translate: "no" }, x.result) : null, none && x.activity !== "本月没有安排到工作" ? el("p", { class: "small", translate: "no" }, x.activity) : null,
      x.link ? el("p", { class: "small" }, el("a", { href: x.link, target: "_blank", rel: "noopener noreferrer" }, x.link)) : null, x.note ? el("p", { class: "small" }, `退回原因：${x.note}`) : null, photosOf(x), box);
  }

  // ------------------------------------------------------------ 我的记录
  async function mine(sub) {
    const r = await api(HR), box = el("section", { class: "card accent", hidden: true }), M = r.month;
    const open = (o, title = "写记录") => { box.replaceChildren(h2(title), ...form(r, o)); box.hidden = false; box.scrollIntoView({ block: "nearest" }); box.querySelector("[name=state]")?.focus({ preventScroll: true }); };
    const list = r.entries.filter((x) => x.status !== "已撤回" && x.kind !== "补写"), months = [...new Set(list.map((x) => monthOf(x.date)))]; if (M && !months.includes(M.month)) months.unshift(M.month);
    if (sub === "new" && r.canAdd) { history.replaceState(history.state, "", "#/hours"); setTimeout(() => open({}), 0); } // once: not again after saving
    // This month: whether it counts as written, and the way out for somebody who was given nothing to do.
    const none = () => { const m = msgLine(), why = el("input", { maxlength: 250, name: "why", placeholder: "例如：等待部门分配新的选题" }), b = btn("提交说明", () => act(b, m, async () => { const a = await api(HR, { method: "POST", body: { kind: "没有安排", unitId: r.units[0]?.id, activity: why.value } }); drop(); return a; }, { ok: "已提交" }));
      return card(null, el("details", null, el("summary", null, "本月没有安排到工作"), el("p", { class: "muted small" }, "提交后算作本月已填写，部门负责人会看到"), el("div", { class: "form" }, wide("说明（选填）", why)), el("div", { class: "actions" }, b, m))); };
    const late = M && ["待填写", "未填写"].includes(M.last) ? el("div", { class: "note" }, el("span", null, `${monthName(M.lastMonth)}还没有填写，可以补写`), el("div", { class: "actions" }, btn("补写", () => open({ date: lastDay(M.lastMonth) }), "small"))) : null;
    show(top(r.canAdd ? btn("写记录", () => open({}), "primary") : null), r.canAdd ? el("p", { class: "sub" }, "每月至少写一条，没有成果的也可以写") : el("p", { class: "note" }, "人员档案通过后可以填写"), late, box,
      months.map((m) => { const l = list.filter((x) => monthOf(x.date) === m), st = M && m === M.month ? M.state : M && m === M.lastMonth ? M.last : "";
        return card(h2(monthName(m), l.length || null, st ? tag(st) : null), l.length ? el("ul", { class: "rows" }, l.map((x) => row(x, { many: r.units.length > 1, qs: r.questions?.[x.unitId], edit: x.kind !== "没有安排" && x.status !== "已确认" ? (y) => form(r, { x: y }) : null }))) : empty("暂无记录")); }),
      r.canAdd && M && M.state === "待填写" ? none() : null,
      r.total || r.pending ? card(h2("志愿时长"), kv([["已确认", hoursOf(r.total)], ["待审批", r.pending ? hoursOf(r.pending) : ""]]), el("p", { class: "muted small" }, "已确认的时长计入志愿服务证明")) : null);
  }

  // ------------------------------------------------------------ 时间轴
  const NODE = { joined: () => "加入 AWDPI", moved: (n) => `调任 ${n.a}`, added: (n) => `增加副岗位：${n.a}`, ended: (n) => `结束副岗位：${n.a}`, swapped: (n) => `主岗位改为 ${n.a}`, head: (n) => `担任负责人：${n.a}`, certificate: (n) => `获得${n.a}`, letter: (n) => `收到 ${n.a} 写的推荐信` };
  const T = (s) => H.t(s);
  const since = (from, to) => { let m = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) - (to.slice(8) < from.slice(8) ? 1 : 0); m = Math.max(0, m); const y = Math.floor(m / 12); return EN ? [y ? `${y} yr` : "", m % 12 || !y ? `${m % 12} mo` : ""].filter(Boolean).join(" ") : [y ? `${y} 年` : "", m % 12 || !y ? `${m % 12} 个月` : ""].filter(Boolean).join(" "); };
  let YEAR = "";
  async function timeline() {
    const [d, r] = await Promise.all([api(`${HR}/timeline`), api(HR)]); if (!d.ready) return show(top(), card(null, empty("时间轴尚未启用")));
    const all = [...d.entries.map((x) => ({ ...x, own: true })), ...d.nodes.map((n) => ({ ...n, own: false }))].sort((a, b) => b.date.localeCompare(a.date) || Number(b.own) - Number(a.own)), years = [...new Set(all.map((x) => x.date.slice(0, 4)))]; if (YEAR && !years.includes(YEAR)) YEAR = "";
    const box = el("section", { class: "card accent", hidden: true }), body = el("div", { class: "wr-tl" }), m = msgLine(), pick = sel("year", [["", "全部"], ...years], YEAR); pick.setAttribute("aria-label", "年份");
    const picked = () => all.filter((x) => !YEAR || x.date.startsWith(YEAR));
    function item(x) {
      if (!x.own) return el("li", { class: "sys" }, el("time", null, x.date.slice(5)), el("div", null, el("span", null, (NODE[x.kind] || (() => ""))(x))));
      const star = el("button", { class: `wr-star${x.star ? " on" : ""}`, type: "button", "aria-pressed": String(!!x.star), "aria-label": x.star ? "取消星标" : "加星标", title: x.star ? "取消星标" : "加星标", onclick: async () => { star.disabled = true; try { await api(`${HR}/${x.id}`, { method: "PATCH", body: { action: "star", on: !x.star } }); x.star = !x.star; forget(HR); draw(); } catch (e) { star.disabled = false; m.say(e.message, true); } } }, x.star ? "★" : "☆");
      return el("li", { class: x.star ? "star" : null }, el("time", null, x.date.slice(5)), el("div", null, el("b", { translate: "no" }, x.activity), x.result ? el("p", { class: "small muted pre-line", translate: "no" }, x.result) : null, photosOf(x)), el("span", { class: "wr-r" }, x.state ? tag(x.state) : null, star));
    }
    const draw = () => { const l = picked(); body.replaceChildren(...[...new Set(l.map((x) => monthOf(x.date)))].map((k) => el("section", null, el("h3", null, monthName(k)), el("ul", null, l.filter((x) => monthOf(x.date) === k).map(item))))); if (!l.length) body.append(empty("暂无记录")); };
    pick.addEventListener("change", () => { YEAR = pick.value; draw(); }); draw();
    const pic = btn("保存为图片", async () => { pic.disabled = true; m.say("正在生成…"); try { const n = await picture(d, picked()); m.say(n > 1 ? `已保存 ${n} 张图片` : "已保存"); } catch (e) { m.say(e.message, true); } finally { pic.disabled = false; } }, "primary");
    show(top(r.canAdd ? btn("补写以前的事", () => { box.replaceChildren(h2("补写以前的事"), el("p", { class: "muted small" }, "只出现在你的时间轴，部门负责人看不到"), ...form(r, { kind: "补写" })); box.hidden = false; box.scrollIntoView({ block: "nearest" }); }) : null), el("p", { class: "sub" }, "只有你自己能看到"), box,
      el("section", { class: "card wr-paper" }, el("div", { class: "wr-print" }, el("h1", { translate: "no" }, d.name || ""), el("p", { class: "muted" }, "我在 AWDPI 的时间轴")), el("div", { class: "stats3" }, el("div", null, el("b", null, d.joined ? since(d.joined, d.today) : "—"), el("span", null, "加入 AWDPI")), el("div", null, el("b", null, String(d.entries.length)), el("span", null, "条记录")), el("div", null, el("b", null, hoursOf(d.hours)), el("span", null, "已确认时长"))),
        el("div", { class: "actions wr-tools" }, years.length > 1 ? pick : null, pic, btn("打印或存为 PDF", () => window.print()), m), body));
  }

  // The timeline as pictures 1080 wide; a new one is begun between two months when it gets longer than a phone can draw.
  async function picture(d, list) {
    await document.fonts.ready; const W = 1080, PAD = 72, X = 230, LINE = 40, MAX = 9000, FONT = getComputedStyle(document.body).fontFamily, C = { ink: "#26180e", muted: "#6b5d52", rule: "#dcd7d1", coral: "#c23b18", paper: "#fffdfa" };
    const probe = el("canvas").getContext("2d"), wrap = (s, font, w) => { probe.font = font; const out = []; for (const para of String(s).split("\n")) { let l = ""; for (const ch of para.match(/[A-Za-z0-9.,;:!?'"()%/_-]+|\s|./gu) || []) { if (probe.measureText(l + ch).width > w && l) { out.push(l); l = ch.trimStart(); } else l += ch; } out.push(l); } return out; };
    const bold = `700 30px ${FONT}`, plain = `400 26px ${FONT}`, width = W - X - PAD;
    const blocks = [...new Set(list.map((x) => monthOf(x.date)))].map((k) => { const items = list.filter((x) => monthOf(x.date) === k).map((x) => { const a = wrap(x.own ? `${x.star ? "★ " : ""}${x.activity}` : T((NODE[x.kind] || (() => ""))(x)), x.own ? bold : plain, width), b = x.own && x.result ? wrap(x.result, plain, width) : []; return { x, a, b, h: a.length * LINE + b.length * 36 + 26 }; }); return { k, items, h: 92 + items.reduce((n, i) => n + i.h, 0) }; });
    if (!blocks.length) throw new Error("暂无记录");
    const HEAD = 250, FOOT = 90, pages = [[]]; let y = HEAD; for (const b of blocks) { if (y + b.h + FOOT > MAX && pages.at(-1).length) { pages.push([]); y = HEAD; } pages.at(-1).push(b); y += b.h; }
    for (const [i, p] of pages.entries()) {
      const c = el("canvas"); c.width = W; c.height = Math.min(16000, HEAD + FOOT + p.reduce((n, b) => n + b.h, 0)); const g = c.getContext("2d"), put = (s, x, yy, font, color) => { g.font = font; g.fillStyle = color; g.fillText(s, x, yy); };
      g.fillStyle = C.paper; g.fillRect(0, 0, W, c.height); g.fillStyle = C.coral; g.fillRect(0, 0, W, 12);
      put(d.name, PAD, 110, `700 52px ${FONT}`, C.ink); put(T("我在 AWDPI 的时间轴"), PAD, 160, `400 28px ${FONT}`, C.muted); put([d.joined ? `${T("加入 AWDPI")} ${since(d.joined, d.today)}` : "", `${d.entries.length} ${T("条记录")}`, d.hours ? T(hoursOf(d.hours)) : "", pages.length > 1 ? `${i + 1}/${pages.length}` : ""].filter(Boolean).join("  ·  "), PAD, 204, `400 26px ${FONT}`, C.muted);
      let yy = HEAD; for (const b of p) {
        put(monthName(b.k), PAD, yy + 34, `700 32px ${FONT}`, C.ink); g.font = `700 32px ${FONT}`; const mx = PAD + g.measureText(monthName(b.k)).width + 24; g.fillStyle = C.rule; g.fillRect(mx, yy + 22, W - PAD - mx, 2); yy += 78; const from = yy;
        for (const it of b.items) { const cy = yy + 20; put(it.x.date.slice(5), PAD + 44, yy + 30, `400 24px ${FONT}`, C.muted); it.a.forEach((s, n) => put(s, X, yy + 30 + n * LINE, it.x.own ? bold : plain, it.x.own ? C.ink : C.muted)); it.b.forEach((s, n) => put(s, X, yy + 26 + it.a.length * LINE + n * 36, plain, C.muted)); it.cy = cy; yy += it.h; }
        g.fillStyle = C.rule; g.fillRect(PAD + 11, from, 3, yy - from - 16); for (const it of b.items) { g.beginPath(); g.arc(PAD + 12, it.cy, 9, 0, 7); g.fillStyle = it.x.own ? (it.x.star ? C.coral : C.ink) : C.paper; g.fill(); if (!it.x.own) { g.lineWidth = 3; g.strokeStyle = "#b9aea3"; g.stroke(); } } yy += 14;
      }
      put("AWDPI · awdpi.org", PAD, c.height - 40, `400 22px ${FONT}`, C.muted);
      const blob = await new Promise((ok) => c.toBlob(ok, "image/png")); if (!blob) throw new Error("图片生成失败，请按年份分开保存"); const u = URL.createObjectURL(blob), a = el("a", { href: u, download: `AWDPI_${EN ? "timeline" : "时间轴"}${YEAR ? `_${YEAR}` : ""}${pages.length > 1 ? `_${i + 1}` : ""}.png` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); await new Promise((ok) => setTimeout(ok, 400));
    }
    return pages.length;
  }

  // ------------------------------------------------------------ 部门记录
  const talkText = (k, n) => (k === "未填写" ? `连续 ${n} 个月没有填写` : `连续 ${n} 个月没有安排到工作`);
  function talk(id, results) {
    const m = msgLine(), f = el("form", { class: "form", onsubmit: (e) => e.preventDefault() }, field("沟通结果", sel("result", [["", "请选择"], ...results])), wide("说明（选填）", el("textarea", { name: "note", rows: 2, maxlength: 1000 }), "请只写事实；调整工作的，写明新的安排。本人在工作台看不到，但有权要求查阅"));
    const go = btn("保存", () => act(go, m, async () => { const a = await api(`${HR}/followups`, { method: "POST", form: f, body: { personId: id, ...formData(f) } }); drop(); return a; }, { ok: "已保存" }), "primary");
    return [f, el("p", { class: "muted small" }, "这里只留记录，不会改动岗位和账号。调岗或离任，请在人事工作台发起人员变动；休假由本人申请。"), el("div", { class: "actions" }, go, el("a", { class: "btn", href: `/hr/#/people/${id}` }, "打开人员档案"), m)];
  }
  function questions(u, max) {
    let list = u.questions.map((q) => ({ ...q, options: [...(q.options || [])] })); const box = el("div", { class: "wr-qs" }), m = msgLine(), KIND = [["text", "文字"], ["number", "数字"], ["select", "单选"]];
    const draw = () => { box.replaceChildren(...list.map((q, i) => { const opts = el("textarea", { rows: 3, placeholder: "每行一个选项", oninput: () => { q.options = opts.value.split("\n"); } }, q.options.join("\n")), optsF = wide("选项", opts); optsF.hidden = q.type !== "select"; const kind = sel("type", KIND, q.type); kind.addEventListener("change", () => { q.type = kind.value; optsF.hidden = q.type !== "select"; });
      return el("div", { class: "form cols wr-q" }, field(`问题 ${i + 1}`, el("input", { value: q.label, maxlength: 40, oninput: (e) => { q.label = e.target.value; } })), field("填写方式", kind), optsF, el("div", { class: "wide" }, btn("删除", () => { list = list.filter((y) => y !== q); draw(); }, "small text"))); })); more.disabled = list.length >= max; };
    const more = btn("添加问题", () => { list.push({ label: "", type: "text", options: [] }); draw(); }, "small"), save = btn("保存", () => act(save, m, async () => { const a = await api(`${HR}/questions`, { method: "POST", body: { unitId: u.id, questions: list } }); drop(); return a; }, { ok: "已保存" }), "primary small"); draw();
    return el("details", null, el("summary", null, `${u.name}（${u.questions.length}）`), el("p", { class: "muted small" }, `本部门成员写记录时会多出这些问题，最多 ${max} 个，都是选填。下级部门没有自己的问题时，也用这些。`), box, el("div", { class: "actions" }, more, save, m));
  }
  let MONTH = "", UNIT = "", STATE = "";
  async function team() {
    const r = await api(`${HR}/team${MONTH ? `?month=${MONTH}` : ""}`), box = el("div"), units = [...new Map(r.rows.map((x) => [x.unitId, x.unit])).entries()].sort((a, b) => a[1].localeCompare(b[1], "zh")), stat = (t, n) => el("div", { class: "stat" }, el("span", null, t), el("b", null, String(n)));
    if (UNIT && !units.some(([k]) => k === UNIT)) UNIT = ""; const states = ["已填写", r.open ? "待填写" : "未填写", "没有安排工作", "休假免填", "当月加入", "不要求"]; if (STATE && !states.includes(STATE)) STATE = "";
    const ms = sel("month", r.months.map((x) => [x.key, monthName(x.key)]), r.month), us = sel("unit", [["", "全部部门"], ...units], UNIT), ss = sel("state", [["", "全部"], ...states], STATE);
    const draw = () => { const l = r.rows.filter((x) => (!UNIT || x.unitId === UNIT) && (!STATE || x.state === STATE)); box.replaceChildren(l.length ? tbl([["成员", "id"], ["最近一条记录", null, true], ["本月", "num", true], ["时长（今年）", "num", true], ["填写情况", "st"]], l.map((x) => ({ href: `#/hours/person/${x.id}`, cells: [[el("a", { href: `#/hours/person/${x.id}` }, x.name), el("span", { class: "sub2" }, dots(x.unit, x.role))], x.last ? [own(x.last.text), el("span", { class: "sub2" }, x.last.date)] : "—", x.n ? `${x.n} 条` : "—", x.hours.year ? hoursOf(x.hours.year) : "—", x.state ? tag(x.state) : "—"] }))) : empty("暂无成员")); };
    ms.addEventListener("change", () => { MONTH = ms.value === r.months[0]?.key ? "" : ms.value; H.route({ quiet: true }); }); us.addEventListener("change", () => { UNIT = us.value; draw(); }); ss.addEventListener("change", () => { STATE = ss.value; draw(); }); draw();
    show(top(), r.months.length ? el("div", { class: "stats board" }, stat("已填写", r.stats.done), stat(r.open ? "还没填写" : "未填写", r.stats.missing), stat("没有安排工作", r.stats.none), stat("免填", r.stats.free)) : el("p", { class: "note" }, `从 ${monthName(r.since)}开始统计每月填写情况，现在写的记录会照常保存`),
      r.flagged.length ? el("section", { class: "card accent" }, h2("需要了解情况", r.flagged.length), el("ul", { class: "rows" }, r.flagged.map((x) => { const more = el("div", { hidden: true }), b = btn("记录沟通结果", () => { if (!more.childElementCount) more.append(...talk(x.id, r.results)); more.hidden = !more.hidden; }, "small"); return el("li", null, el("div", { class: "l1 wr-talk" }, el("a", { href: `#/hours/person/${x.id}` }, x.name), el("span", { class: "muted" }, talkText(x.kind, x.n)), b), el("div", { class: "l2" }, dots(x.unit, x.last ? `上次记录 ${x.last}` : "没有写过记录", x.before ? `上次沟通：${x.before.result}（${x.before.at}）` : null)), more); }))) : null,
      card(null, el("div", { class: "filters" }, r.months.length ? el("label", null, "月份", ms) : null, el("label", null, "部门", us), r.months.length ? el("label", null, "填写情况", ss) : null), box),
      r.ask.length ? card(h2("本部门的问题"), r.ask.map((u) => questions(u, r.max))) : null);
  }
  async function person(id) {
    const r = await api(`${HR}/person/${id}`);
    show(back("部门记录", "#/hours/team"), head(r.name), el("p", { class: "sub" }, dots(r.unit, r.role)), el("div", { class: "grid" },
      el("div", { class: "stack s8" }, card(h2("工作记录", r.entries.length || null), r.entries.length ? el("ul", { class: "rows" }, r.entries.map((x) => row(x, { many: true, qs: r.questions?.[x.unitId] }))) : empty("暂无记录"))),
      el("div", { class: "stack s4" }, r.flag ? el("section", { class: "card accent" }, h2("需要了解情况"), el("p", null, talkText(r.flag.kind, r.flag.n)), talk(r.id, r.results)) : null, r.months.length ? card(h2("每月填写情况"), el("ul", { class: "rows" }, r.months.map((m) => el("li", null, el("div", { class: "l1" }, el("span", null, monthName(m.key)), m.state ? tag(m.state) : el("span", { class: "muted" }, "不要求")))))) : null,
        r.talks.length ? card(h2("沟通记录"), el("ul", { class: "rows" }, r.talks.map((x) => el("li", null, el("div", { class: "l1" }, el("span", null, x.result)), el("div", { class: "l2" }, dots(x.at, own(x.by))), x.note ? el("p", { class: "small pre-line", translate: "no" }, x.note) : null)))) : null)));
  }
  const page = (a, b) => (a === "timeline" ? timeline() : a === "team" ? team() : a === "person" && b ? person(b) : mine(a));

  // For 推荐信: choose some of one's entries; onPick(text) gets them as lines.
  async function chooser(onPick) {
    const r = await api(HR), l = r.entries.filter((x) => x.kind !== "没有安排" && x.status !== "已撤回").sort((a, b) => Number(b.star) - Number(a.star) || b.date.localeCompare(a.date)).slice(0, 80); if (!l.length) return null;
    const box = el("div", { class: "wr-pick" }, l.map((x) => el("label", { class: "check" }, el("input", { type: "checkbox", value: x.id }), el("span", null, own(`${x.star ? "★ " : ""}${x.activity}`), el("br"), el("span", { class: "muted small" }, x.date)))));
    return el("details", null, el("summary", null, "从工作记录中选择"), box, el("div", { class: "actions" }, btn("加到说明里", () => { const s = new Set([...box.querySelectorAll("input:checked")].map((i) => i.value)); const t = l.filter((x) => s.has(x.id)).sort((a, b) => a.date.localeCompare(b.date)).map((x) => `${x.date.slice(0, 7)} ${x.activity}${x.result ? `（${x.result.replace(/\s+/g, " ")}）` : ""}`).join("\n"); if (t) { onPick(t); box.querySelectorAll("input:checked").forEach((i) => { i.checked = false; }); } }, "small")));
  }
  return { page, chooser };
};
