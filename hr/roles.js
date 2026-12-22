// 岗位清单 (12-18): the roles of one unit, shared by the HR desk (/hr/#/roles) and the workbench's 组织架构 (/desk/#/org).
// HR and organisation admins change roles directly; a unit's head proposes and HR confirms. Each page passes its own
// helpers: { el, api, refresh }. All text is built with DOM nodes, never innerHTML.
"use strict";

window.AWDPIRoles = (() => {
  const KINDS = ["成员", "负责人", "顾问", "管理层"];
  const ERR = {
    mgmt_admin_only: "「管理层」岗位会自动得到管理层权限，只有超级管理员能新增、改类型和确认任职。",
    forbidden: "你没有权限做这件事。", not_found: "找不到这个岗位，请刷新页面。", not_open: "这条提议已经处理过了。", already: "已经是这个状态。",
    role_in_use: "有人担任过这个岗位，或者有招聘岗位用着它，所以不能删除。可以停用：以后不能再选，在任的人不受影响。",
    pending_exists: "这个岗位已经有一条提议在等确认。", invalid: "有内容没填或填得不对。",
  };
  const FIELD = {
    name: "岗位名称要填，最多 40 个字，不能有「；」「|」，也不能以「兼 」开头。", nameEn: "英文名最多 80 个字符，不能有「；」「|」。",
    name_taken: "这个单位已经有同名的岗位。", no_change: "没有改动任何内容。", deptId: "这个单位已停用，不能加岗位。", kind: "请选岗位类型。",
  };
  const errText = (e) => [ERR[e.code] || e.message, ...(e.fields || []).map((f) => FIELD[f]).filter(Boolean)].join(" ");

  // What a unit's head may do: propose. HR and admins: change directly.
  const rights = (data, unitId) => ({ edit: !!data.can.edit, propose: !data.can.edit && (data.can.propose || []).includes(unitId) });

  function block(h, data, unitId, opts = {}) {
    const { el } = h;
    const unit = data.units.find((u) => u.id === unitId);
    const can = rights(data, unitId);
    const all = data.roles.filter((r) => r.deptId === unitId);
    let showOff = !!opts.showOff;
    const box = el("div", { class: "roles" });

    const msg = () => el("span", { class: "msg", role: "status", "aria-live": "polite" });
    const run = async (btn, m, fn, ok) => {
      btn.disabled = true; m.textContent = "正在保存……"; m.className = "msg";
      try {
        const r = await fn();
        m.textContent = typeof ok === "function" ? ok(r) : ok; m.className = "msg ok";
        setTimeout(() => h.refresh(), 700);
      } catch (e) { m.textContent = errText(e); m.className = "msg bad"; btn.disabled = false; }
    };
    const post = (path, body) => h.api(path, { method: "POST", body });
    const button = (label, onclick, cls) => el("button", { class: `btn small${cls ? ` ${cls}` : ""}`, type: "button", onclick }, label);

    // Name, English name, type; and for a head, why.
    function roleForm(r, onSave, onCancel, saveText) {
      const name = el("input", { maxlength: 40, value: r?.name || "", "aria-label": "岗位名称" });
      const nameEn = el("input", { maxlength: 80, value: r?.nameEn || "", "aria-label": "英文名", placeholder: "例如 Head, Coordinator" });
      // 管理层 (12-22) is a 超级管理员's to give or take away; the backend checks it.
      const mgmt = !!data.can.mgmt; const locked = r?.kind === "管理层" && !mgmt;
      const kind = el("select", { "aria-label": "岗位类型", disabled: locked }, KINDS.filter((k) => k !== "管理层" || mgmt || locked).map((k) => el("option", { value: k, selected: k === (r?.kind || "成员") }, k)));
      const note = can.propose ? el("input", { maxlength: 500, "aria-label": "理由", placeholder: "给人力资源部看的说明（可不填）" }) : null;
      const m = msg();
      const save = button(saveText, () => run(save, m, () => onSave({ name: name.value, nameEn: nameEn.value, kind: kind.value, note: note?.value || "" }),
        (x) => (x.status === "待确认" ? "已提交，等人力资源部确认。" : x.people || x.jobs ? `已保存，已同步 ${x.people || 0} 份档案、${x.jobs || 0} 个招聘岗位。` : "已保存。")), "primary");
      const f = el("div", { class: "role-form" },
        el("div", { class: "form" },
          el("label", null, "岗位名称", name), el("label", null, "英文名", nameEn, el("small", null, "英文证明和英文版招聘页用它。")),
          el("label", null, "岗位类型", kind, el("small", null, "选「负责人」的岗位，在任的人记为部门负责人一类。"),
            mgmt ? el("small", null, "「管理层」给理事这类岗位：在任的人自动得到管理层只读权限，不签《负责人入职协议》。") : locked ? el("small", null, "「管理层」类型只有超级管理员能改。") : null),
          note ? el("label", { class: "wide" }, "理由", note) : null),
        el("div", { class: "actions" }, save, button("取消", onCancel), m));
      setTimeout(() => name.focus(), 0);
      return f;
    }

    function row(r) {
      const li = el("li", { class: `role${r.status === "停用" ? " off" : ""}${r.status === "待确认" ? " wait" : ""}` });
      const m = msg();
      const slot = el("div");
      const ppl = r.people || r.concurrent ? `${r.people} 人在任${r.concurrent ? `，兼任 ${r.concurrent}` : ""}` : "没有人在任";
      const decide = (label, action, cls) => button(label, (e) => {
        const note = action === "确认" ? "" : prompt(`${action}的说明（可留空）`);
        if (note === null) return;
        run(e.currentTarget, m, () => post(`/v1/roles/${r.id}`, { action, note }), action === "确认" ? "已确认。" : `已${action}。`);
      }, cls);
      const parts = [
        el("div", { class: "role-head" },
          el("b", null, r.name), r.nameEn ? el("span", { class: "en" }, r.nameEn) : null,
          el("span", { class: "kind" }, r.kind),
          r.status !== "启用" ? el("span", { class: `tag t-${r.status === "停用" ? "stop" : "warn"}` }, r.status === "待确认" ? "提议中" : r.status) : null,
          el("span", { class: "ppl" }, r.status === "待确认" ? "" : ppl)),
      ];
      if (r.proposal) {
        parts.push(el("p", { class: "prop" }, `${r.proposal.by} 提议新增这个岗位。`),
          el("div", { class: "actions" }, can.edit ? [decide("确认", "确认", "primary"), decide("退回", "退回")] : null,
            r.proposal.email === h.me ? decide("撤回", "撤回") : null, m));
      } else if (r.pending) {
        parts.push(el("p", { class: "prop" }, `${r.pending.byName || r.pending.by} 提议：${r.pending.what || r.pending.action}${r.pending.note ? `（${r.pending.note}）` : ""}`),
          el("div", { class: "actions" }, can.edit ? [decide("确认", "确认", "primary"), decide("退回", "退回")] : null,
            r.pending.by === h.me ? decide("撤回", "撤回") : null, m));
      } else if (can.edit || can.propose) {
        const p = can.propose ? "提议" : "";
        const edit = button(`${p}修改`, () => {
          acts.hidden = true;
          slot.replaceChildren(roleForm(r, (v) => post(`/v1/roles/${r.id}`, { action: "修改", ...v }), () => { slot.replaceChildren(); acts.hidden = false; }, can.propose ? "提交提议" : "保存"));
        });
        const toggle = r.status === "启用"
          ? button(`${p}停用`, (e) => {
            if (!confirm(`${p}停用「${r.name}」？停用后建档、确认档案、人员变动和发布招聘岗位时都不能再选它，在任的人不受影响。`)) return;
            run(e.currentTarget, m, () => post(`/v1/roles/${r.id}`, { action: "停用" }), (x) => (x.status === "待确认" ? "已提交，等人力资源部确认。" : "已停用。"));
          })
          : button(`${p}恢复`, (e) => run(e.currentTarget, m, () => post(`/v1/roles/${r.id}`, { action: "恢复" }), (x) => (x.status === "待确认" ? "已提交，等人力资源部确认。" : "已恢复。")));
        const del = can.edit && r.canDelete ? button("删除", (e) => {
          if (!confirm(`删除「${r.name}」？没有人担任过它，删除后可以在 SharePoint 回收站找回。`)) return;
          run(e.currentTarget, m, () => post(`/v1/roles/${r.id}`, { action: "删除" }), "已删除。");
        }, "danger") : null;
        const acts = el("div", { class: "actions" }, edit, toggle, del, m);
        parts.push(acts, slot);
      }
      if (r.log) {
        const lines = String(r.log).split(/\n+/).map((x) => x.trim()).filter(Boolean).reverse();
        parts.push(el("details", { class: "role-log" }, el("summary", null, `记录（${lines.length}）`),
          el("ul", { class: "log" }, lines.slice(0, 20).map((line) => {
            const t = line.match(/^(\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2})?)\S*\s+(.+)$/);
            return t ? el("li", null, el("time", null, t[1].replace("T", " ")), el("span", null, t[2])) : el("li", { class: "plain-line" }, el("span", null, line));
          }))));
      }
      li.append(...parts);
      return li;
    }

    const draw = () => {
      const list = all.filter((r) => showOff || r.status !== "停用");
      const off = all.filter((r) => r.status === "停用").length;
      const addSlot = el("div");
      const add = unit?.active && (can.edit || can.propose) ? button(can.edit ? "添加岗位" : "提议新岗位", () => {
        add.hidden = true;
        addSlot.replaceChildren(roleForm(null, (v) => post("/v1/roles", { deptId: unitId, ...v }), () => { addSlot.replaceChildren(); add.hidden = false; }, can.edit ? "添加" : "提交提议"));
      }, can.edit ? "primary" : "") : null;
      box.replaceChildren(...[
        list.length ? el("ul", { class: "role-list" }, list.map(row))
          : el("p", { class: "empty" }, all.length ? "这个单位的岗位都已停用。" : "这个单位还没有岗位。", unit?.active && !can.edit && !can.propose ? " 需要的话请联系人力资源部添加。" : ""),
        off ? el("label", { class: "check" }, el("input", { type: "checkbox", checked: showOff, onchange: (e) => { showOff = e.target.checked; draw(); } }), el("span", null, `显示已停用的岗位（${off}）`)) : null,
        add ? el("div", { class: "actions" }, add) : null, addSlot,
        !can.edit && !can.propose && opts.hint !== false ? el("p", { class: "muted small" }, "岗位由人力资源部维护；部门负责人可以为自己部门提议增改。") : null,
        can.propose ? el("p", { class: "muted small" }, "你是这个单位（或上级单位）的负责人：增改岗位先提交提议，人力资源部确认后生效。") : null,
      ].filter(Boolean));
    };
    draw();
    return box;
  }

  // Proposals waiting for HR or an admin, one line each.
  function waiting(data) {
    const byId = new Map(data.units.map((u) => [u.id, u]));
    return data.roles.filter((r) => r.proposal || r.pending).map((r) => ({
      role: r, unit: byId.get(r.deptId),
      what: r.proposal ? `${r.proposal.by} 提议新增「${r.name}」` : `${r.pending.byName || r.pending.by}：${r.pending.what || r.pending.action}`,
    }));
  }

  return { block, waiting, errText };
})();
