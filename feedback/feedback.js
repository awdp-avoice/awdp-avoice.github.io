// awdpi.org/feedback/: 投诉建议 without a name. No sign-in, and nothing of a sign-in in the same browser is looked at: this page
// reads no storage but the language, sends no address of where it was opened from, and keeps nothing when it is closed.
"use strict";
(() => {
  const app = document.getElementById("app"), API = document.querySelector("meta[name=voice-api]").content.replace(/\/$/, ""), I = window.AWDPI_I18N, V = window.AWDPIVoiceForm;
  const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? "" : v); } n.append(...kids.flat(3).filter((c) => c != null && c !== false)); return n; };
  const card = (...kids) => el("section", { class: "card" }, kids);
  const ERR = { rate_limited: "提交的人太多，请过一小时再试", voice_code: "没有找到这个查询码，请检查后重试", voice_not_ready: "投诉建议尚未启用", voice_text: "请至少写 10 个字", voice_long: "内容过长，最多 5000 字", voice_photo: "照片无法读取，请重新选择", voice_nobody: "所有能处理的人都被排除了", voice_hide: "人员名单有变化，请刷新页面后重新选择" };
  async function call(op, body = {}) {
    let r; try { r = await fetch(`${API}/v1/voice/${op}`, { method: "POST", credentials: "omit", referrerPolicy: "no-referrer", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); } catch { throw new Error("网络连接失败，请稍后重试。内容还在页面上"); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(ERR[(j.fields || []).find((f) => ERR[f])] || ERR[j.error] || "暂时无法提交，请稍后重试。内容还在页面上"); return j;
  }
  const line = () => { const m = el("p", { class: "msg", role: "status" }); m.say = (t, bad) => { m.textContent = t; m.className = `msg ${bad ? "bad" : "ok"}`; }; return m; };
  const run = async (b, m, f) => { b.disabled = true; m.say(""); try { await f(); } catch (e) { m.say(e.message, true); } finally { b.disabled = false; } };
  const four = (c) => c.match(/.{1,4}/g).join("-");

  let tab = "new"; const tabs = el("nav", { class: "tabs", "aria-label": "投诉建议" }), out = el("div", { class: "stack" });
  const open = (t) => { tab = t; tabs.replaceChildren(...[["new", "匿名提交"], ["read", "查看回复"]].map(([k, label]) => el("a", { href: "#", class: k === t ? "on" : null, "aria-current": k === t ? "page" : null, onclick: (e) => { e.preventDefault(); if (tab !== k) open(k); } }, label))); (t === "new" ? drawNew : drawRead)(); };

  let NEW = null;
  async function drawNew() {
    if (NEW) return out.replaceChildren(...NEW); out.replaceChildren(el("p", { class: "muted" }, "加载中…"));
    let people; try { ({ people } = await call("open")); } catch (e) { return tab === "new" && out.replaceChildren(card(el("p", { class: "msg bad" }, e.message))); }
    const f = V.form({ people, anon: true }), m = line(), trap = el("input", { type: "text", name: "website", tabindex: "-1", autocomplete: "off", class: "trap", "aria-hidden": "true" });
    const go = el("button", { class: "btn primary", type: "button", onclick: () => { const w = f.check(); if (w) return m.say(w, true); return run(go, m, async () => { const r = await call("submit", { ...f.value(), lang: I.lang, website: trap.value }); NEW = null; done(r.code); }); } }, "匿名提交");
    NEW = [V.danger(), card(el("h2", null, "系统不记录你是谁"), el("ul", { class: "plain" }, ["不需要登录，不记录账号，也不保存网络地址", "提交后随机等 1 到 4 小时才送达，只显示日期", [el("span", null, "只有以下人员能看："), el("ul", { class: "plain" }, people.map((p) => el("li", null, el("span", null, p.name), " · ", el("span", null, p.role))))], "内容加密保存，管理员打不开。改动解密权限会留下记录"].map((t) => el("li", null, t)))), card(f.el, trap, el("div", { class: "actions" }, go, m))]; if (tab === "new") out.replaceChildren(...NEW); return null;
  }
  function done(code) {
    const m = line(); const copy = el("button", { class: "btn primary", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(four(code)); m.say("已复制"); } catch { m.say("无法复制，请手动抄下", true); } } }, "复制查询码");
    out.replaceChildren(card(el("h2", null, "已提交"), el("p", null, "请保存这个查询码，以后凭它看回复、补充情况。丢失后无法找回。"), el("p", { class: "voice-code", translate: "no" }, four(code)), el("div", { class: "actions" }, copy, el("button", { class: "btn", type: "button", onclick: () => open("read") }, "查看回复"), m), el("p", { class: "muted small" }, "1 到 4 小时内送达，送达后 3 个工作日内会有初步回应。")));
  }
  function drawRead(code = "") {
    const i = el("input", { type: "text", maxlength: 24, autocomplete: "off", spellcheck: "false", class: "voice-in", "aria-label": "查询码", placeholder: "XXXX-XXXX-XXXX-XXXX", value: code }), m = line(), box = el("div", { class: "stack" });
    const go = el("button", { class: "btn primary", type: "submit" }, "查看"); const look = () => run(go, m, async () => { box.replaceChildren(); const r = await call("read", { code: i.value }); box.replaceChildren(...one(r, i.value, look)); });
    out.replaceChildren(card(el("form", { class: "voice-find", onsubmit: (e) => { e.preventDefault(); look(); } }, el("label", null, "查询码", i), go), m), box); if (code) look();
  }
  const STATE = { 送达中: "送达中，1 到 4 小时内会收到", 待处理: "待处理", 处理中: "处理中", 已结案: "已结案" };
  function one(r, code, again) {
    if (r.state === "送达中") return [card(el("p", null, STATE.送达中))];
    const f = V.more("补充情况"), m = line(); const go = el("button", { class: "btn primary", type: "button", onclick: () => { const w = f.check(); if (w) return m.say(w, true); return run(go, m, async () => { await call("add", { code, ...f.value() }); await again(); }); } }, "提交补充");
    return [card(el("h2", null, el("span", null, r.type), " ", el("span", { class: `tag t-${r.state === "已结案" ? "ok" : r.state === "处理中" ? "go" : "warn"}` }, STATE[r.state])), el("p", { class: "muted small" }, el("span", null, `提交于 ${r.day}`), r.answerBy ? [" · ", el("span", null, `${r.answerBy} 前会有初步回应`)] : null), el("p", { class: "pre-line", translate: "no" }, r.text), r.photos ? el("p", { class: "muted small" }, `附照片 ${r.photos} 张`) : null),
      r.messages.length ? card(el("h2", null, "回复"), el("div", { class: "thread" }, r.messages.map((x) => el("div", { class: `msg-item${x.from === "office" ? " it" : ""}` }, el("small", null, el("span", null, x.from === "office" ? "处理人" : "你"), ` · ${x.day}`), el("p", { class: "pre-line", translate: "no" }, x.text), x.photos ? el("small", null, `附照片 ${x.photos} 张`) : null)))) : null,
      r.waiting ? el("p", { class: "note" }, `你补充的 ${r.waiting} 条正在送达`) : null, card(f.el, el("p", { class: "muted small" }, "补充的内容同样在 1 到 4 小时内送达"), el("div", { class: "actions" }, go, m))].filter(Boolean);
  }
  app.append(el("header", { class: "bar" }, el("a", { class: "brand", href: "/" }, el("img", { src: "/img/awdpi-logo-zh.png", alt: "AWDPI 亚裔女性国际发展计划", width: 94, height: 52 }), el("span", null, "投诉建议")), I.button(null)),
    el("main", null, el("h1", null, "投诉建议"), tabs, out, el("details", { class: "voice-more" }, el("summary", null, "内容怎么保存，还能找谁"), el("p", null, "内容加密后存放在英国，处理完满 3 年自动删除。写到其他人时，只写与这件事有关的。"), el("p", null, "愿意留名字的，请在工作台的「投诉建议」里实名提交。也可以直接联系外部机构："), V.outside())));
  document.title = I.t("投诉建议") + " | AWDPI"; open("new");
})();
