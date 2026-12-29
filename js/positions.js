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
    fill(group, uniq(all, 'group')); refill();
    status.textContent = ''; find.querySelector('button').disabled = false;
  }).catch(() => { status.textContent = S.roleserror; });
  group.addEventListener('change', () => { division.value = ''; position.value = ''; refill(); });
  division.addEventListener('change', () => { position.value = ''; refill(); });
  find.addEventListener('submit', ev => {
    ev.preventDefault();
    const list = all.filter(j => inGroup(j) && inDivision(j) && (!position.value || j.code === position.value)).sort((a, b) => !!b.recruiting - !!a.recruiting);
    status.textContent = S.found.replace('{n}', list.length);
    found.replaceChildren(...list.map(j => card(j, j.recruiting, true)), ...(list.some(j => !j.recruiting) ? [el('p', { class: 'ap-note ap-find__pool' }, `${S.poolask} `, el('a', { href: box.dataset.apply, text: S.poolgo }))] : []));
    if (list.length === 1) { const one = found.querySelector('details'); if (one) one.open = true; }
  });
})();
