// The roles that are recruiting (layouts/join/single.html) and 全岗位查询, every position of the organisation (positions.html).
// GET /v1/jobs of the recruitment API (tools/recruit-apply): jobs = recruiting, others = the rest.
// Hugo lowercases front-matter keys, so the strings in S are read in lower case.
(() => {
  const open = document.querySelector('[data-ap-roles]'), find = document.querySelector('[data-ap-find]'), box = open || find; if (!box) return;
  const S = JSON.parse(document.getElementById('ap-strings').textContent), en = box.dataset.lang === 'en';
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v); }
    kids.flat().forEach(c => c != null && n.append(c));
    return n;
  };
  const pick = (j, k) => (en && j[k + 'En']) || j[k] || '';
  // Where it is, from the department down, without saying anything twice.
  const place = j => [...new Set([pick(j, 'group'), pick(j, 'division'), pick(j, 'department')].filter(Boolean))].join(' · ');
  const note = text => el('p', { class: 'ap-note', text });
  function card(j, recruiting, tagged) {
    const hours = j.weeklyHours && (/^\d+(\.\d+)?$/.test(String(j.weeklyHours)) ? S.perweek.replace('{h}', j.weeklyHours) : String(j.weeklyHours));
    const meta = [place(j), S.roletypes[j.roleType] || j.roleType, hours, j.location].filter(Boolean).join(' · ');
    const parts = [['description', S.jobdesc], ['requirements', S.jobreq], ['plus', S.jobplus], ['languages', S.joblang], ['term', S.jobterm]]
      .filter(([k]) => j[k]).map(([k, h]) => el('div', { class: 'ap-role__part' }, el('h3', { text: h }), el('p', { text: j[k] })));
    const title = el('span', { class: 'ap-role__t' }, el('b', { text: pick(j, 'name') }), el('small', { text: meta }));
    const side = tagged ? el('span', { class: `ap-role__tag${recruiting ? ' is-open' : ''}`, text: recruiting ? S.isopen : S.notopen })
      : j.deadline ? el('span', { class: 'ap-role__dl', text: S.deadline.replace('{d}', j.deadline.slice(0, 10)) }) : null;
    if (!parts.length && !recruiting) return el('div', { class: 'ap-role ap-role--flat' }, el('div', { class: 'ap-role__head' }, title, side));
    const go = recruiting ? el('a', { class: 'btn btn--line ap-role__go', href: `${box.dataset.apply}?role=${encodeURIComponent(j.code)}`, text: S.applythis }) : null;
    return el('details', { class: 'ap-role' }, el('summary', {}, title, side), el('div', { class: 'ap-role__body' }, parts, go));
  }
  const load = fetch(box.dataset.endpoint.replace(/\/$/, '') + '/v1/jobs').then(r => (r.ok ? r.json() : Promise.reject(r.status)));

  // With no open role the list goes, and the card for the application form says so.
  if (open) load.then(d => {
    const jobs = d.jobs || []; open.replaceChildren(...jobs.map(j => card(j, true, false))); if (jobs.length) return;
    document.querySelector('[data-ap-open]').hidden = true;
    const c = document.querySelector('[data-ap-card]'); if (c) c.textContent = c.dataset.none;
  })
    .catch(() => open.replaceChildren(note(S.roleserror)));
  if (!find) return;

  // The organisation chart under the search: its boxes choose the department, the names in it are those of the HR desk except here.
  const org = document.querySelector('[data-ap-org]'), OTHER = { 东南亚地区办公室: '泰国国家办公室' }, picks = [];
  function chart() {
    const names = JSON.parse(org.dataset.apOrg), nodes = [...org.querySelectorAll('.gnode b, .org__facts b, .ds__name, .ds__teams li, .ds__office b')];
    if (names.length !== nodes.length) return;
    const zh = new Map(nodes.map((n, i) => { const s = names[i].trim().replace(/^AWDPI/, ''); return [n, OTHER[s] || s]; }));
    nodes.forEach(n => {
      const s = zh.get(n), up = n.matches('li') && zh.get((n.closest('.ds__offices > li') || n.closest('.ds__row')).querySelector('.ds__office b, .ds__name'));
      const j = up ? all.find(x => x.group === up && x.division && x.division.endsWith(s)) : all.find(x => x.group === s) || all.find(x => x.division === s);
      if (!j) return;
      const b = el('button', { type: 'button', class: 'org-pick', 'aria-pressed': 'false' }), text = [...n.childNodes].find(x => x.nodeType === 3);
      text.replaceWith(b); b.textContent = text.textContent.trim();
      const g = j.group, d = up || j.group !== s ? j.division : '';
      picks.push([b, g, d]);
      b.addEventListener('click', () => { group.value = g; refill(); division.value = d; refill(); position.value = ''; search(true); });
    });
  }
  const { group, division, position } = find.elements, status = find.querySelector('[data-ap-status]'), found = document.querySelector('[data-ap-found]');
  let all = [];
  const fill = (sel, list) => { const keep = sel.value; sel.length = 1; list.forEach(([v, t]) => sel.append(el('option', { value: v, text: t }))); sel.value = list.some(([v]) => v === keep) ? keep : ''; sel.disabled = !list.length; };
  const uniq = (list, k) => [...new Map(list.filter(j => j[k]).map(j => [j[k], pick(j, k)])).entries()];
  const inGroup = j => !group.value || j.group === group.value, inDivision = j => !division.value || (j.division === division.value);
  function refill() {
    fill(division, uniq(all.filter(inGroup), 'division'));
    fill(position, all.filter(j => inGroup(j) && inDivision(j)).map(j => [j.code, group.value && division.value ? pick(j, 'name') : `${pick(j, 'name')}${pick(j, 'name').includes(pick(j, 'department')) ? '' : ` · ${pick(j, 'department')}`}`]));
  }
  load.then(d => {
    const order = [...new Set((d.others || []).map(j => j.group))], at = j => { const i = order.indexOf(j.group); return i < 0 ? 999 : i; };
    all = [...(d.jobs || []).map(j => ({ ...j, recruiting: true })), ...(d.others || [])].map((j, i) => ({ ...j, i })).sort((a, b) => at(a) - at(b) || a.i - b.i);
    fill(group, uniq(all, 'group')); refill(); if (org) chart();
    status.textContent = ''; find.querySelector('button').disabled = false;
  }).catch(() => { status.textContent = S.roleserror; });
  group.addEventListener('change', () => { division.value = ''; position.value = ''; refill(); });
  division.addEventListener('change', () => { position.value = ''; refill(); });
  // Under a heading for each department when there is more than one.
  function grouped(list) {
    const by = new Map(); list.forEach(j => { if (!by.has(j.group)) by.set(j.group, []); by.get(j.group).push(j); });
    return [...by.values()].map(l => el('section', { class: 'ap-find__group' }, by.size > 1 ? el('h2', {}, pick(l[0], 'group'), el('small', { text: S.found.replace('{n}', l.length) })) : null,
      el('div', { class: 'ap-roles' }, l.sort((a, b) => !!b.recruiting - !!a.recruiting).map(j => card(j, j.recruiting, true)))));
  }
  function search(go) {
    const list = all.filter(j => inGroup(j) && inDivision(j) && (!position.value || j.code === position.value));
    picks.forEach(([b, g, d]) => b.setAttribute('aria-pressed', String(g === group.value && d === division.value)));
    status.textContent = S.found.replace('{n}', list.length);
    found.replaceChildren(...grouped(list), ...(list.some(j => !j.recruiting) ? [el('p', { class: 'ap-note ap-find__pool' }, `${S.poolask} `, el('a', { href: box.dataset.apply, text: S.poolgo }))] : []));
    if (list.length === 1) { const one = found.querySelector('details'); if (one) one.open = true; }
    if (go) { find.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); status.setAttribute('tabindex', '-1'); status.focus({ preventScroll: true }); }
  }
  find.addEventListener('submit', ev => { ev.preventDefault(); search(false); });
})();
