// Volunteer application: the page with the open roles (layouts/join/single.html) and the form on its own (apply.html). Talks to the recruitment API (tools/recruit-apply):
// GET /v1/jobs lists open roles, POST /v1/parse turns the CV into fields the applicant checks, POST /v1/apply submits.
// Hugo lowercases front-matter keys, so the strings in S are read in lower case.
// Nothing is kept in the browser: no storage, no cookies. "website" is a honeypot that people never see.
(() => {
  const form = document.querySelector('[data-ap-form]'); if (!form) return;
  const S = JSON.parse(document.getElementById('ap-strings').textContent);
  const api = form.dataset.endpoint.replace(/\/$/, ''), lang = form.dataset.lang, en = lang === 'en';
  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => c != null && n.append(c));
    return n;
  };
  const rolesBox = $('[data-ap-roles]'), section = $('[data-ap-section]');
  const P = window.AWDPIPerson(form, S), { say, v, c, status } = P;
  const submit = form.querySelector('button[type="submit"]');
  // others: positions that are not recruiting. They can be chosen too; an application with none that is goes to the talent pool.
  let jobs = [], others = [];

  // ---------------------------------------------------------------- roles
  const pick = (j, k) => (en && j[k + 'En']) || j[k];
  const prefSelects = [...form.querySelectorAll('[data-ap-pref]')];
  function renderRoles() {
    rolesBox.textContent = '';
    if (!jobs.length) { rolesBox.append(el('p', { class: 'ap-note', text: S.rolesnone })); return; }
    jobs.forEach(j => {
      const meta = [pick(j, 'department'), S.roletypes[j.roleType] || j.roleType, j.weeklyHours && (/^\d+(\.\d+)?$/.test(String(j.weeklyHours)) ? S.perweek.replace('{h}', j.weeklyHours) : String(j.weeklyHours)), j.location].filter(Boolean).join(' · ');
      const parts = [['description', S.jobdesc], ['requirements', S.jobreq], ['plus', S.jobplus], ['languages', S.joblang], ['term', S.jobterm]]
        .filter(([k]) => j[k]).map(([k, h]) => el('div', { class: 'ap-role__part' }, el('h4', { text: h }), el('p', { text: j[k] })));
      const go = el('button', { type: 'button', class: 'btn btn--line ap-role__go' }, S.applythis);
      go.addEventListener('click', () => choose(j.code));
      rolesBox.append(el('details', { class: 'ap-role' },
        el('summary', {}, el('span', { class: 'ap-role__t' }, el('b', { text: pick(j, 'name') }), el('small', { text: meta })),
          j.deadline ? el('span', { class: 'ap-role__dl', text: S.deadline.replace('{d}', j.deadline.slice(0, 10)) }) : null),
        el('div', { class: 'ap-role__body' }, parts, go)));
    });
  }
  const known = code => jobs.some(j => j.code === code) || others.some(j => j.code === code);
  function fillPrefs() {
    const group = (label, list, text) => list.length ? el('optgroup', { label }, list.map(j => el('option', { value: j.code, text: text(j) }))) : null;
    const name = j => { const n = pick(j, 'name'), d = pick(j, 'department'); return d && !n.includes(d) ? `${n} · ${d}` : n; };
    const groups = [...new Set(others.map(o => o.group))];
    prefSelects.forEach(s => {
      const keep = s.value;
      s.querySelectorAll('optgroup').forEach(g => g.remove());
      [group(S.opengroup, jobs, name), ...groups.map(g => { const list = others.filter(o => o.group === g); return group(S.closedgroup.replace('{g}', pick(list[0], 'group')), list, name); })]
        .forEach(g => g && s.append(g));
      s.value = known(keep) ? keep : '';
    });
    poolState();
  }
  // Only positions that are not recruiting: the talent pool is then what the application is for, so it has to be ticked.
  const poolNote = $('[data-ap-pool]', form), talent = form.elements.talentPool, talentText = talent.closest('label').querySelector('b'), talentHint = talent.closest('label').querySelector('small');
  const talentWas = [talentText.textContent, talentHint.textContent];
  function poolState() {
    const prefs = prefSelects.map(s => s.value).filter(Boolean), pool = prefs.length > 0 && !prefs.some(x => jobs.some(j => j.code === x));
    poolNote.hidden = !pool; talent.required = pool;
    talentText.textContent = pool ? S.talentpool : talentWas[0]; talentHint.textContent = pool ? S.talentpoolhint : talentWas[1];
    if (pool) talentText.append(' ', el('i', { class: 'ap-req', 'aria-hidden': 'true', text: '*' }));
    return pool;
  }
  prefSelects.forEach(s => s.addEventListener('change', poolState));
  function choose(code) {
    const vals = prefSelects.map(s => s.value);
    if (!vals.includes(code)) { const free = prefSelects.find(s => !s.value) || prefSelects[0]; free.value = code; }
    section.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    (prefSelects.find(s => s.value === code) || prefSelects[0]).focus({ preventScroll: true });
  }
  // On its own the form is always there. When the positions cannot be read it is only to be read.
  const closed = $('[data-ap-closed]', form);
  function close(text) {
    closed.textContent = text; closed.hidden = false; submit.disabled = true;
    form.querySelectorAll('fieldset').forEach(f => { f.disabled = true; });
  }
  fetch(api + '/v1/jobs').then(r => (r.ok ? r.json() : Promise.reject(r.status))).then(d => {
    jobs = Array.isArray(d.jobs) ? d.jobs : []; others = Array.isArray(d.others) ? d.others : [];
    const any = jobs.length + others.length > 0;
    if (rolesBox) { renderRoles(); section.hidden = !any; } else if (!any) return close(S.closed);
    fillPrefs();
    const want = new URLSearchParams(location.search).get('role');
    if (want && known(want)) { prefSelects[0].value = want; poolState(); }
  }).catch(() => { if (!rolesBox) return close(S.closederror); rolesBox.textContent = ''; rolesBox.append(el('p', { class: 'ap-note', text: S.roleserror })); });

  // ---------------------------------------------------------------- CV and AI fields
  const noAI = form.elements.noAI;
  const aiBox = $('[data-ap-ai]', form), aiStatus = $('[data-ap-ai-status]', form), aiBody = $('[data-ap-ai-body]', form), cats = $('[data-ap-cats]', form);
  let ai = null, parseRun = 0;   // ai: { fields, sig } | { manual, reason } | null
  P.onFile = f => { parseRun++; ai = null; aiBox.hidden = true; aiBody.hidden = true; cats.textContent = ''; if (f) parse(); };
  async function parse() {
    const file = P.file;
    if (!file || noAI.checked) { aiBox.hidden = true; return; }
    const run = ++parseRun;
    ai = null; aiBox.hidden = false; aiBody.hidden = true; cats.textContent = '';
    say(aiStatus, S.aireading, 'busy');
    let r, d = {};
    try {
      r = await fetch(api + '/v1/parse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ file, website: form.elements.website.value }) });
      d = await r.json().catch(() => ({}));
    } catch (e) { r = null; }
    if (run !== parseRun) return;
    if (!r) { ai = { manual: true, reason: 'unavailable' }; say(aiStatus, S.aimanual.unavailable, 'warn'); return; }
    if (r.status === 400 && d.error && S.err[d.error]) { ai = null; say(aiStatus, S.err[d.error], 'err'); P.refuseFile(S.err[d.error]); return; }
    if (r.status === 429) { ai = { manual: true, reason: 'unavailable' }; say(aiStatus, S.aimanual.rate, 'warn'); return; }
    if (!r.ok || d.manual) { ai = { manual: true, reason: d.reason || 'unavailable' }; say(aiStatus, S.aimanual[ai.reason] || S.aimanual.unavailable, 'warn'); return; }
    ai = { fields: d.fields || {}, sig: d.sig || '' };
    const n = S.cats.reduce((a, c) => a + (ai.fields[c.k] || []).length, 0);
    say(aiStatus, n ? S.aidone : S.ainone, 'ok');
    renderCats(); aiBody.hidden = false;
  }
  noAI.addEventListener('change', () => { if (noAI.checked) { parseRun++; aiBox.hidden = true; } else if (P.file && !ai) parse(); else if (ai) aiBox.hidden = false; });

  // Each category: rows of inputs. Evidence (the CV quote) stays with the row; added rows have none.
  const extra = { languages: [['level', S.level, 40]], experience: [['org', S.org, 80], ['years', S.years, 20]] };
  function row(cat, e) {
    const li = el('li', { class: 'ap-row' });
    li._ev = e.evidence || '';
    const inputs = el('div', { class: 'ap-row__in' },
      el('input', { 'data-k': 'value', value: e.value || '', maxlength: 120, 'aria-label': S.catlabel[cat] }),
      (extra[cat] || []).map(([k, l, m]) => el('input', { 'data-k': k, value: e[k] || '', maxlength: m, placeholder: l, 'aria-label': l })));
    const rm = el('button', { type: 'button', class: 'ap-row__rm', 'aria-label': S.remove, title: S.remove }, '×');
    rm.addEventListener('click', () => li.remove());
    li.append(inputs, rm);
    if (li._ev) li.append(el('small', { class: 'ap-row__ev', text: S.fromcv.replace('{q}', li._ev) }));
    return li;
  }
  function renderCats() {
    cats.textContent = '';
    S.cats.forEach(({ k, l }) => {
      const list = el('ul', { class: 'ap-rows' }, (ai.fields[k] || []).map(e => row(k, e)));
      const add = el('button', { type: 'button', class: 'ap-add' }, '+ ' + S.add);
      add.addEventListener('click', () => { if (list.children.length >= 15) return; const r = row(k, {}); list.append(r); r.querySelector('input').focus(); });
      cats.append(el('div', { class: 'ap-cat', 'data-cat': k }, el('h4', { text: l }), list, add));
    });
  }
  function collectFields() {
    const out = {};
    cats.querySelectorAll('[data-cat]').forEach(box => {
      out[box.dataset.cat] = [...box.querySelectorAll('.ap-row')].map(li => {
        const e = { evidence: li._ev };
        li.querySelectorAll('input[data-k]').forEach(i => { e[i.dataset.k] = i.value.trim(); });
        return e;
      }).filter(e => e.value);
    });
    return out;
  }

  // ---------------------------------------------------------------- submit
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (form.classList.contains('is-sending')) return;
    say(status, '');
    if (!P.ready()) return;
    const prefs = [...new Set(prefSelects.map(s => s.value).filter(Boolean))];
    const first = [...jobs, ...others].find(j => j.code === (prefs.find(x => jobs.some(o => o.code === x)) || prefs[0]));
    const body = {
      applicant: { name: v('name'), email: v('email'), ...P.person() },
      application: { roleType: first ? first.roleType : '', prefs, acceptAdjust: v('acceptAdjust'), motivation: v('motivation'), ...P.more() },
      ai: noAI.checked ? { noAI: true }
        : ai && ai.fields ? { noAI: false, fields: collectFields(), sig: ai.sig }
        : { noAI: false, flagged: !!(ai && ai.reason === 'flagged') },
      consent: { privacyAccepted: c('privacy'), privacyVersion: form.dataset.privacyVersion, talentPool: c('talentPool') },
      file: P.file, website: v('website'),
    };
    form.classList.add('is-sending'); submit.disabled = true; say(status, S.sending, 'busy');
    let r, d = {};
    try {
      r = await fetch(api + '/v1/apply', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      d = await r.json().catch(() => ({}));
    } catch (e) { r = null; }
    form.classList.remove('is-sending'); submit.disabled = false;
    if (r && r.ok && d.ok !== false) {
      const done = $('[data-ap-done]');
      $('[data-ap-no]', done).textContent = d.applicationNo || '';
      $('[data-ap-done-pool]', done).hidden = !d.pool;
      form.hidden = true; done.hidden = false; done.focus();
      done.scrollIntoView({ block: 'start' });
      return;
    }
    if (!r) return say(status, S.err.network, 'err');
    if (r.status === 429) return say(status, S.err.rate_limited, 'err');
    if (r.status === 400 && Array.isArray(d.fields)) return say(status, P.refused(d.fields), 'err');
    say(status, S.err.unavailable, 'err');
  });
})();
