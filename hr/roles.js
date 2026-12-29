// 岗位清单 (12-18): the roles of one unit, shared by the HR desk (/hr/#/roles) and the workbench's 组织架构 (/desk/#/org).
// HR and organisation admins change roles directly. A unit's head does so for 成员 and 顾问 positions (12-25); 负责人 ones
// are proposed and HR confirms. Each page passes its own helpers: { el, api, refresh, me, base } (base: where the HR
// desk's pages are, "" on the HR desk itself). All text is built with DOM nodes, never innerHTML.
"use strict";

window.AWDPIRoles = (() => {
  const KINDS = ["成员", "负责人", "顾问", "管理层"];
  const ERR = {
    mgmt_admin_only: "「管理层」岗位只能由超级管理员新建、修改或审批。",
    forbidden: "没有权限，请联系人力资源与行政部。", not_found: "岗位不存在，请刷新页面。", not_open: "该申请已处理。", already: "状态未变化。",
    role_in_use: "该岗位已有任职或招募记录，不能删除，可以停用。",
    apps_open: "该岗位有进行中的申请，处理完后才能停用：", job_live: "该岗位正在招募，请先由人力资源与行政部关闭招募：",
    pending_exists: "该岗位已有一项待审批的申请。", invalid: "请检查填写内容。",
  };
  const FIELD = {
    name: "岗位名称有误，最多 40 个字，不能包含「；」「|」，不能以「兼 」开头。", nameEn: "英文名有误，最多 80 个字符，不能包含「；」「|」。",
    name_taken: "该部门已有同名岗位。", no_change: "没有修改内容。", deptId: "该部门已停用。", kind: "请选择岗位类型。",
  };
  const errText = (e) => [ERR[e.code] || e.message, ...(e.fields || []).map((f) => FIELD[f] || (/^[A-Z]+-\d+/.test(f) ? f.split(":")[0] : "")).filter(Boolean)].join(" ");
  const OWN = ["成员", "顾问"];

  // What a unit's head may do: change 成员 and 顾问 positions, propose the rest. HR and admins: change directly.
  const rights = (data, unitId) => ({ edit: !!data.can.edit, propose: !data.can.edit && (data.can.propose || []).includes(unitId) });

  // opts: only = one position's id (its own page), create = { onDone, onCancel }: just the form for a new position.
  function block(h, data, unitId, opts = {}) {
    const { el } = h;
    const unit = data.units.find((u) => u.id === unitId);
    const can = rights(data, unitId);
    const all = data.roles.filter((r) => r.deptId === unitId);
    let showOff = !!opts.showOff;
    const box = el("div", { class: "roles" });

    const msg = () => el("span", { class: "msg", role: "status", "aria-live": "polite" });
    const run = async (btn, m, fn, ok) => {
      btn.disabled = true; m.textContent = "处理中…"; m.className = "msg";
      try {
        const r = await fn();
        m.textContent = typeof ok === "function" ? ok(r) : ok; m.className = "msg ok";
        const at = location.hash; setTimeout(() => { if (location.hash === at) h.refresh(); }, 700); // not over a page opened since
      } catch (e) { m.textContent = errText(e); m.className = "msg bad"; btn.disabled = false; }
    };
    const post = (path, body) => h.api(path, { method: "POST", body });
    const button = (label, onclick, cls) => el("button", { class: `btn small${cls ? ` ${cls}` : ""}`, type: "button", onclick }, label);

    // Name, English name, type; and for a head, why.
    function roleForm(r, onSave, onCancel) {
      const name = el("input", { maxlength: 40, value: r?.name || "", "aria-label": "岗位名称" });
      const nameEn = el("input", { maxlength: 80, value: r?.nameEn || "", "aria-label": "英文名", placeholder: "例如：Coordinator" });
      // 管理层 (12-22) is a 超级管理员's to give or take away; the backend checks it.
      const mgmt = !!data.can.mgmt; const locked = r?.kind === "管理层" && !mgmt;
      const kind = el("select", { "aria-label": "岗位类型", disabled: locked }, KINDS.filter((k) => k !== "管理层" || mgmt || locked).map((k) => el("option", { value: k, selected: k === (r?.kind || "成员") }, k)));
      const note = can.propose ? el("input", { maxlength: 500, "aria-label": "原因（选填）" }) : null;
      const noteRow = note ? el("label", { class: "wide" }, "原因（选填）", note, el("small", null, "负责人岗位由人力资源与行政部审批")) : null;
      const m = msg();
      const save = button("保存", () => run(save, m, () => onSave({ name: name.value, nameEn: nameEn.value, kind: kind.value, note: asks() ? note.value : "" }),
        (x) => (x.status === "待确认" ? "已提交，待人力资源与行政部审批" : x.people || x.jobs ? `已保存，同步更新 ${x.people || 0} 份档案、${x.jobs || 0} 个招募岗位` : "已保存")), "primary");
      const f = el("div", { class: "role-form" },
        el("div", { class: "form" },
          el("label", null, "岗位名称", name), el("label", null, "英文名", nameEn, el("small", null, "用于英文证明和招募页")),
          el("label", null, "岗位类型", kind,
            mgmt ? el("small", null, "「管理层」用于理事等岗位，自动获得只读权限") : locked ? el("small", null, "仅超级管理员可修改") : null),
          noteRow),
        el("div", { class: "actions" }, save, button("取消", onCancel), m));
      const asks = () => can.propose && !(OWN.includes(kind.value) && (!r || OWN.includes(r.kind)));
      const sync = () => { save.textContent = asks() ? "提交" : "保存"; if (noteRow) noteRow.hidden = !asks(); };
      kind.addEventListener("change", sync); sync();
      setTimeout(() => name.focus(), 0);
      return f;
    }

    function row(r) {
      const li = el("li", { class: `role${r.status === "停用" ? " off" : ""}${r.status === "待确认" ? " wait" : ""}` });
      const m = msg();
      const slot = el("div");
      const ppl = r.people || r.concurrent ? `${r.people} 人${r.concurrent ? `，副岗位 ${r.concurrent}` : ""}` : "空缺";
      const decide = (label, action, cls) => button(label, (e) => {
        const note = action === "退回" ? prompt("退回原因（选填）") : "";
        if (note === null) return;
        run(e.currentTarget, m, () => post(`/v1/roles/${r.id}`, { action, note }), "已处理");
      }, cls);
      const parts = [
        el("div", { class: "role-head" },
          el("b", null, r.name), r.nameEn ? el("span", { class: "en" }, r.nameEn) : null,
          el("span", { class: "kind" }, r.kind),
          !opts.only && r.job && ["待发布", "招募中", "暂停"].includes(r.job.status) ? el("span", { class: `tag t-${r.job.status === "招募中" ? "ok" : "warn"}` }, r.job.status === "暂停" ? "已暂停" : r.job.status) : null,
          r.status !== "启用" ? el("span", { class: `tag t-${r.status === "停用" ? "stop" : "warn"}` }, r.status === "待确认" ? "待审批" : r.status) : null,
          el("span", { class: "ppl" }, r.status === "待确认" ? "" : ppl)),
      ];
      if (r.proposal) {
        parts.push(el("p", { class: "prop" }, `${r.proposal.by} 申请新建`),
          el("div", { class: "actions" }, can.edit ? [decide("同意", "确认", "primary"), decide("退回", "退回")] : null,
            r.proposal.email === h.me ? decide("撤回", "撤回") : null, m));
      } else if (r.pending) {
        parts.push(el("p", { class: "prop" }, `${r.pending.byName || r.pending.by} 申请：${r.pending.what || r.pending.action}${r.pending.note ? `（${r.pending.note}）` : ""}`),
          el("div", { class: "actions" }, can.edit ? [decide("同意", "确认", "primary"), decide("退回", "退回")] : null,
            r.pending.by === h.me ? decide("撤回", "撤回") : null, m));
      } else if (can.edit || can.propose) {
        const p = can.propose && !r.direct ? "申请" : "";
        const edit = button(p ? "申请修改" : "编辑", () => {
          acts.hidden = true;
          slot.replaceChildren(roleForm(r, (v) => post(`/v1/roles/${r.id}`, { action: "修改", ver: r.ver, ...v }), () => { slot.replaceChildren(); acts.hidden = false; }));
        });
        const toggle = r.status === "启用"
          ? button(`${p}停用`, (e) => {
            const open = r.job && r.job.status !== "已关闭";
            if (!confirm(open ? `${p}停用「${r.name}」？停用后不可再选，现任成员不受影响，招募将同时关闭` : `${p}停用「${r.name}」？停用后不可再选，现任成员不受影响`)) return;
            run(e.currentTarget, m, () => post(`/v1/roles/${r.id}`, { action: "停用" }), (x) => (x.status === "待确认" ? "已提交，待人力资源与行政部审批" : x.closed ? "已停用，招募已关闭" : "已停用"));
          })
          : button(`${p}启用`, (e) => run(e.currentTarget, m, () => post(`/v1/roles/${r.id}`, { action: "恢复" }), (x) => (x.status === "待确认" ? "已提交，待人力资源与行政部审批" : "已启用")));
        const del = can.edit && r.canDelete ? button("删除", (e) => {
          if (!confirm(`删除「${r.name}」？删除后可在 SharePoint 回收站恢复`)) return;
          run(e.currentTarget, m, () => post(`/v1/roles/${r.id}`, { action: "删除" }), "已删除");
        }, "danger") : null;
        // Its recruitment has a page of its own on the HR desk.
        const go = opts.only || r.status !== "启用" ? null : el("a", { class: "btn small", href: `${h.base || ""}#/${r.job ? `jobs/${encodeURIComponent(r.job.code)}` : `roles/${r.id}`}` }, "招募内容");
        const acts = el("div", { class: "actions" }, go, edit, toggle, del, m);
        parts.push(acts, slot);
      }
      if (r.log) {
        const lines = String(r.log).split(/\n+/).map((x) => x.trim()).filter(Boolean).reverse();
        parts.push(el("details", { class: "role-log" }, el("summary", null, `变更记录（${lines.length}）`),
          el("ul", { class: "log" }, lines.slice(0, 20).map((line) => {
            const t = line.match(/^(\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2})?)\S*\s+(.+)$/);
            return t ? el("li", null, el("time", null, t[1].replace("T", " ")), el("span", null, t[2])) : el("li", { class: "plain-line" }, el("span", null, line));
          }))));
      }
      li.append(...parts);
      return li;
    }

    if (opts.create) {
      box.append(roleForm(null, (v) => post("/v1/roles", { deptId: unitId, ...v }).then((x) => { opts.create.onDone(x); return x; }), opts.create.onCancel));
      return box;
    }
    if (opts.only) {
      const r = all.find((x) => x.id === opts.only);
      if (r) box.append(el("ul", { class: "role-list" }, row(r)));
      return box;
    }
    const draw = () => {
      const list = all.filter((r) => showOff || r.status !== "停用");
      const off = all.filter((r) => r.status === "停用").length;
      const addSlot = el("div");
      const add = unit?.active && (can.edit || can.propose) ? button("新建岗位", () => {
        add.hidden = true;
        addSlot.replaceChildren(roleForm(null, (v) => post("/v1/roles", { deptId: unitId, ...v }), () => { addSlot.replaceChildren(); add.hidden = false; }));
      }, "primary") : null;
      box.replaceChildren(...[
        list.length ? el("ul", { class: "role-list" }, list.map(row))
          : el("p", { class: "empty" }, "暂无岗位"),
        off ? el("label", { class: "check" }, el("input", { type: "checkbox", checked: showOff, onchange: (e) => { showOff = e.target.checked; draw(); } }), el("span", null, `显示已停用的岗位（${off}）`)) : null,
        add ? el("div", { class: "actions" }, add) : null, addSlot,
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
      what: r.proposal ? `${r.proposal.by} 申请新建「${r.name}」` : `${r.pending.byName || r.pending.by}：${r.pending.what || r.pending.action}`,
    }));
  }

  // 副岗位 (12-24; called 兼任 until 12-26): more positions for one person, one row each, up to MAX_POSTS or `max`. units: [{ id, name }] that have positions;
  // rolesOf(unitId) → [{ id, name, kind }]; value: [{ deptId, roleId | role }] to start with. The main position is not here.
  // → { el, value(): [{ deptId, roleId }] (rows left empty are dropped), check(mainRoleId): marks what is wrong, true when fine }
  const MAX_POSTS = 5;
  function posts(el, { units, rolesOf, value = [], max = MAX_POSTS, onChange = () => {}, labels = ["副岗位部门", "副岗位", "添加副岗位"] }) {
    const rows = []; const list = el("div", { class: "post-rows" });
    const add = el("button", { class: "btn small", type: "button", onclick: () => { row({}, true); onChange(); } }, labels[2]);
    const opt = (v, t) => el("option", { value: v }, t);
    const label = (x) => (["负责人", "管理层"].includes(x.kind) && !x.name.includes(x.kind) ? `${x.name}（${x.kind}）` : x.name);
    const sync = () => { add.hidden = rows.length >= max; };
    function row(v, focus) {
      const dept = el("select", {}, opt("", "请选择"), units.map((u) => opt(u.id, u.name)));
      const role = el("select", {});
      const fillRoles = (want) => {
        const rs = rolesOf(dept.value) || [];
        role.replaceChildren(...(rs.length === 1 ? [] : [opt("", dept.value ? "请选择" : "请先选择部门")]), ...rs.map((x) => opt(x.id, label(x))));
        role.disabled = !rs.length;
        const hit = rs.find((x) => x.id === want || x.name === want); if (hit) role.value = hit.id;
      };
      dept.value = v.deptId || ""; fillRoles(v.roleId || v.role);
      const r = { dept, role };
      const gone = el("button", { class: "btn small", type: "button", onclick: () => { rows.splice(rows.indexOf(r), 1); box.remove(); sync(); onChange(); add.focus(); } }, "移除");
      const box = el("div", { class: "post-row" }, el("label", {}, labels[0], dept), el("label", {}, labels[1], role), gone);
      dept.addEventListener("change", () => { fillRoles(); dept.classList.remove("bad-field"); onChange(); });
      role.addEventListener("change", () => { role.classList.remove("bad-field"); onChange(); });
      rows.push(r); list.append(box); sync(); if (focus) dept.focus();
    }
    value.slice(0, max).forEach((v) => row(v)); sync();
    return {
      // One more, already chosen (the applicant's other choices, 12-26); with max 1 it takes the place of the one there.
      put(v) { if (rows.length >= max) { rows.length = 0; list.replaceChildren(); } row(v); onChange(); },
      el: el("div", { class: "posts wide" }, list, add),
      value: () => rows.filter((r) => r.dept.value || r.role.value).map((r) => ({ deptId: r.dept.value, roleId: r.role.value })),
      // Rows with a unit but no position, or a position chosen twice (main: the main position's id).
      check(main) {
        const seen = new Set([main].filter(Boolean)); let ok = true;
        for (const r of rows) {
          const half = !!r.dept.value && !r.role.value; const twice = !!r.role.value && seen.has(r.role.value); if (r.role.value) seen.add(r.role.value);
          r.role.classList.toggle("bad-field", half || twice); if (half || twice) ok = false;
        }
        return ok;
      },
    };
  }

  return { block, waiting, errText, posts };
})();
