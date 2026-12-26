// 投诉建议 (12-26): the form itself, the same on the workbench (with one's name) and on awdpi.org/feedback/ (without). Pictures
// are drawn anew here, so that nothing in the file says where, when or with what they were taken.
"use strict";
window.AWDPIVoiceForm = (() => {
  const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else if (v === true) n.setAttribute(k, ""); else n.setAttribute(k, v); } n.append(...kids.flat(3).filter((c) => c != null && c !== false)); return n; };
  const MAX = 5, LIMIT = 300 * 1024, TEXT = 5000;
  // Where else one can go, after the annexes of the volunteer agreement (clause 13).
  const OUTSIDE = [["英国", "警方、英格兰和威尔士慈善委员会、信息委员会"], ["比利时", "警方、联邦调解员（mediateurfederal.be）"], ["美国", "警方、平等就业机会委员会、所在州总检察长"], ["澳大利亚", "警方、澳大利亚证券和投资委员会、WorkSafe Victoria"]];
  const outside = () => el("dl", { class: "kv" }, OUTSIDE.flatMap(([a, b]) => [el("dt", null, a), el("dd", null, b)]));

  async function plain(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("无法读取图片，请使用 JPG 或 PNG"); });
    for (const [side, q] of [[1800, 0.8], [1600, 0.7], [1300, 0.65], [1000, 0.6], [800, 0.5]]) {
      const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = el("canvas"); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); const u = c.toDataURL("image/jpeg", q); if (u.length * 0.75 < LIMIT) return u;
    }
    throw new Error("图片过大，请截取需要的部分后重试");
  }
  function photos() {
    let list = []; const box = el("div", { class: "voice-pics" }), msg = el("p", { class: "msg", role: "status" }), input = el("input", { type: "file", accept: "image/*", multiple: true });
    const draw = () => box.replaceChildren(...list.map((u, i) => el("figure", null, el("img", { src: u, alt: `照片 ${i + 1}` }), el("button", { class: "btn small", type: "button", onclick: () => { list = list.filter((x) => x !== u); draw(); } }, "移除"))));
    input.addEventListener("change", async () => { const files = [...input.files]; input.value = ""; msg.textContent = ""; for (const f of files) { if (list.length >= MAX) { msg.textContent = "最多 5 张照片"; msg.className = "msg bad"; break; } try { list.push(await plain(f)); draw(); } catch (e) { msg.textContent = e.message; msg.className = "msg bad"; } } });
    return { el: el("div", { class: "field" }, el("label", null, "照片（选填）", input), el("small", null, "最多 5 张，拍摄时间和地点会自动去掉。请先遮住不需要的姓名和头像"), box, msg), value: () => list, clear: () => { list = []; draw(); } };
  }
  const words = (label, hint, rows = 9) => { const t = el("textarea", { name: "text", rows, maxlength: TEXT }), n = el("small"); const c = () => { n.textContent = `${t.value.trim().length} / ${TEXT}`; }; t.addEventListener("input", () => { t.classList.remove("bad-field"); c(); }); c(); return { el: el("label", null, label, t, hint ? el("small", null, hint) : null, n), t }; };

  // people: [{ key, name, role }], those who read it. → { el, value(), check(): "" or what is wrong, empty() }
  function form({ people, anon }) {
    let type = "投诉"; const seg = el("div", { class: "seg", role: "radiogroup", "aria-label": "类型" }, ["投诉", "建议"].map((x) => el("button", { type: "button", role: "radio", "aria-checked": String(x === type), "aria-selected": String(x === type), onclick: (e) => { type = x; [...seg.children].forEach((b) => { const on = b === e.currentTarget; b.setAttribute("aria-checked", String(on)); b.setAttribute("aria-selected", String(on)); }); } }, x)));
    const w = words("内容", anon ? "写清楚发生了什么、什么时候、在哪里。只有你知道的细节可能让别人猜出是你" : "写清楚发生了什么、什么时候、在哪里"), pics = photos();
    const ticks = people.map((p) => el("input", { type: "checkbox", value: p.key })), nobody = el("div", { class: "note bad", hidden: true }, el("p", null, "所有能处理的人都被排除了，无法在这里提交。可以联系以下外部机构："), outside());
    const hidden = () => ticks.filter((t) => t.checked).map((t) => t.value); const look = () => { nobody.hidden = !people.length || hidden().length < people.length; }; ticks.forEach((t) => t.addEventListener("change", look));
    const hide = people.length ? el("fieldset", { class: "voice-hide" }, el("legend", null, "不给以下人员看（选填）"), people.map((p, i) => el("label", { class: "check" }, ticks[i], el("span", null, el("span", null, p.name), el("small", null, p.role)))), el("small", null, "与你反映的事有关的人，请勾选。被勾选的人不会知道有这一条"), nobody) : null;
    return { el: el("div", { class: "form voice-form" }, el("div", { class: "field" }, el("span", null, "类型"), seg), w.el, pics.el, hide),
      value: () => ({ type, text: w.t.value.trim(), photos: pics.value(), hide: hidden() }), empty: () => { w.t.value = ""; pics.clear(); ticks.forEach((t) => { t.checked = false; }); look(); },
      check() { if (w.t.value.trim().length < 10) { w.t.classList.add("bad-field"); w.t.focus(); return "请至少写 10 个字"; } if (!nobody.hidden) { nobody.scrollIntoView({ block: "center" }); return "所有能处理的人都被排除了"; } return ""; } };
  }
  function more(label = "补充") { const w = words(label, null, 4), pics = photos(); return { el: el("div", { class: "form voice-form" }, w.el, pics.el), value: () => ({ text: w.t.value.trim(), photos: pics.value() }), check: () => { if (w.t.value.trim()) return ""; w.t.classList.add("bad-field"); return "请填写内容"; } }; }
  const danger = () => el("p", { class: "note" }, "有人正处于危险中，请先拨打当地紧急电话：英国 999，比利时 112，美国 911，澳大利亚 000");
  return { form, more, outside, danger };
})();
