// Public certificate check: asks the HR desk backend (no sign-in) whether a code belongs to a certificate.
"use strict";
(() => {
  const API = document.getElementById("app").dataset.api.replace(/\/$/, "");
  const out = document.getElementById("out");
  const input = document.getElementById("code");
  const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v); for (const c of kids.flat()) if (c != null) n.append(c); return n; };
  const kv = (rows) => el("dl", { class: "kv" }, ...rows.filter(([, v]) => v).flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)]));
  async function check(code) {
    const c = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length !== 10) { out.replaceChildren(el("p", { class: "msg bad" }, "核验码是 10 位字母和数字。The code has 10 letters and digits.")); return; }
    out.replaceChildren(el("p", { class: "muted" }, "正在核验…… Checking…"));
    try {
      const r = await fetch(`${API}/v1/verify/${c}`);
      const j = await r.json();
      if (!r.ok) throw new Error();
      if (!j.found) { out.replaceChildren(el("div", { class: "res bad" }, el("h2", {}, "没有找到 · Not found"), el("p", {}, "请检查核验码是否输入正确。如仍有疑问，请联系 contact@awdpi.org。Please check the code, or contact contact@awdpi.org."))); return; }
      out.replaceChildren(el("div", { class: `res ${j.valid ? "ok" : "bad"}` },
        el("h2", {}, j.valid ? "有效 · Valid" : "已作废 · Withdrawn"),
        kv([[j.type === "推荐信" ? "编号 No." : "证明编号 No.", j.number], ["类型 Type", j.type === "推荐信" ? "推荐信 Letter of recommendation" : j.type], ["姓名 Name", [j.name, j.nameEn].filter(Boolean).join(" · ")], ["部门 Department", [j.department, j.departmentEn].filter(Boolean).join(" · ")], [j.type === "推荐信" ? "推荐人 Written by" : "岗位 Role", j.type === "推荐信" ? [j.referee, j.role].filter(Boolean).join("，") : j.role],
          ["开始 From", j.start], ["结束 To", j.end || (j.type === "在任证明" ? "开具时在任 In role at issue" : "")], ["志愿时长 Hours", j.hours ? `${j.hours}` : ""], ["开具日期 Issued", j.issued]]),
        el("p", { class: "muted small" }, j.type === "推荐信" ? "信的内容以推荐人签署的 PDF 为准，这里不显示。The letter itself is not shown here." : "以上为证明开具时的记录。This is the record as at the date of issue.")));
    } catch { out.replaceChildren(el("p", { class: "msg bad" }, "暂时无法核验，请稍后再试。The check is unavailable; please try again later.")); }
  }
  document.getElementById("f").addEventListener("submit", (e) => { e.preventDefault(); check(input.value); });
  const q = new URLSearchParams(location.search).get("code");
  if (q) { input.value = q; check(q); }
})();
