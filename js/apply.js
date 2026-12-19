// Volunteer application page (layouts/join/single.html). Talks to the recruitment API (tools/recruit-apply):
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
  const status = $('[data-ap-status]', form), submit = form.querySelector('button[type="submit"]');
  const say = (box, text, kind) => { box.textContent = text || ''; box.dataset.kind = kind || ''; };
  const MAX_BYTES = 4 * 1024 * 1024;
  let jobs = [];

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
  function fillPrefs() {
    prefSelects.forEach(s => {
      const keep = s.value;
      s.length = 1;
      jobs.forEach(j => s.append(el('option', { value: j.code, text: `${pick(j, 'name')}${pick(j, 'department') ? ' · ' + pick(j, 'department') : ''}` })));
      s.value = jobs.some(j => j.code === keep) ? keep : '';
    });
  }
  function choose(code) {
    const vals = prefSelects.map(s => s.value);
    if (!vals.includes(code)) { const free = prefSelects.find(s => !s.value) || prefSelects[0]; free.value = code; }
    section.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    (prefSelects.find(s => s.value === code) || prefSelects[0]).focus({ preventScroll: true });
  }
  fetch(api + '/v1/jobs').then(r => (r.ok ? r.json() : Promise.reject(r.status))).then(d => {
    jobs = Array.isArray(d.jobs) ? d.jobs : [];
    renderRoles(); fillPrefs();
    section.hidden = !jobs.length;
    const want = new URLSearchParams(location.search).get('role');
    if (want && jobs.some(j => j.code === want)) prefSelects[0].value = want;
  }).catch(() => { rolesBox.textContent = ''; rolesBox.append(el('p', { class: 'ap-note', text: S.roleserror })); });

  // ---------------------------------------------------------------- show/hide helpers
  form.querySelectorAll('[data-ap-toggle]').forEach(cb => cb.addEventListener('change', () => { $('#' + cb.dataset.apToggle).hidden = !cb.checked; }));
  const channel = $('[data-ap-channel]', form), refBox = $('#ap-referrer-box');
  channel.addEventListener('change', () => { refBox.hidden = channel.value !== S.referrerchannel; });

  // ---------------------------------------------------------------- CV and AI fields
  const fileIn = form.elements.file, noAI = form.elements.noAI;
  const aiBox = $('[data-ap-ai]', form), aiStatus = $('[data-ap-ai-status]', form), aiBody = $('[data-ap-ai-body]', form), cats = $('[data-ap-cats]', form);
  let file = null, ai = null, parseRun = 0;   // ai: { fields, sig } | { manual, reason } | null

  const toB64 = f => new Promise((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => bad(r.error);
    r.readAsDataURL(f);
  });
  async function readFile() {
    file = null; ai = null; aiBox.hidden = true; aiBody.hidden = true; cats.textContent = '';
    fileIn.setCustomValidity('');
    const f = fileIn.files[0]; if (!f) return;
    if (f.size > MAX_BYTES) { fileIn.setCustomValidity(S.err.file_too_large); fileIn.reportValidity(); return; }
    if (!/\.(pdf|docx)$/i.test(f.name)) { fileIn.setCustomValidity(S.err.file_type); fileIn.reportValidity(); return; }
    file = { name: f.name, data: await toB64(f) };
    parse();
  }
  async function parse() {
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
    if (r.status === 400 && d.error && S.err[d.error]) { file = null; ai = null; say(aiStatus, S.err[d.error], 'err'); fileIn.setCustomValidity(S.err[d.error]); return; }
    if (r.status === 429) { ai = { manual: true, reason: 'unavailable' }; say(aiStatus, S.aimanual.rate, 'warn'); return; }
    if (!r.ok || d.manual) { ai = { manual: true, reason: d.reason || 'unavailable' }; say(aiStatus, S.aimanual[ai.reason] || S.aimanual.unavailable, 'warn'); return; }
    ai = { fields: d.fields || {}, sig: d.sig || '' };
    const n = S.cats.reduce((a, c) => a + (ai.fields[c.k] || []).length, 0);
    say(aiStatus, n ? S.aidone : S.ainone, 'ok');
    renderCats(); aiBody.hidden = false;
  }
  fileIn.addEventListener('change', readFile);
  noAI.addEventListener('change', () => { if (noAI.checked) { parseRun++; aiBox.hidden = true; } else if (file && !ai) parse(); else if (ai) aiBox.hidden = false; });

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
  const v = name => (form.elements[name] ? String(form.elements[name].value).trim() : '');
  const c = name => !!(form.elements[name] && form.elements[name].checked);
  // Missing or wrong fields are written in red under each field and counted next to the button: the browser's own
  // bubble is easy to miss, and some browsers do not show it at all.
  const errs = new Map();
  const shown = n => n.matches('input, select, textarea') && n.type !== 'hidden' && !n.closest('[hidden]') && !n.disabled;
  const errText = n => n.type === 'file' ? (n.files[0] && n.validationMessage ? n.validationMessage : S.err.file_missing)
    : n.type === 'checkbox' ? S.err.tick : n.validity.typeMismatch ? S.err.email : n.validity.valueMissing ? S.err.required : n.validationMessage;
  const clearErr = n => { const m = errs.get(n); if (m) { m.remove(); errs.delete(n); } n.removeAttribute('aria-invalid'); (n.closest('.ap-check') || n).classList.remove('ap-bad'); };
  const markErrors = () => {
    [...errs.keys()].forEach(clearErr);
    const bad = [...form.querySelectorAll(':invalid')].filter(shown);
    bad.forEach(n => {
      const m = el('p', { class: 'ap-field-err', text: errText(n) });
      const check = n.closest('.ap-check');
      if (check) { check.classList.add('ap-bad'); check.after(m); } else { n.classList.add('ap-bad'); (n.nextElementSibling && n.nextElementSibling.matches('.ap-hint') ? n.nextElementSibling : n).after(m); }
      n.setAttribute('aria-invalid', 'true'); errs.set(n, m);
    });
    return bad;
  };
  const fixed = e => { const n = e.target; if (errs.has(n) && n.checkValidity()) { clearErr(n); say(status, errs.size ? S.err.missing.replace('{n}', errs.size) : '', errs.size ? 'err' : ''); } };
  form.addEventListener('input', fixed); form.addEventListener('change', fixed);
  const focusFirstBad = () => {
    const bad = markErrors();
    if (!bad.length) return true;
    say(status, S.err.missing.replace('{n}', bad.length), 'err');
    const first = bad[0];
    (first.closest('.ap-check') || first.closest('div') || first).scrollIntoView({ block: 'center', behavior: 'smooth' });
    first.focus({ preventScroll: true });
    return false;
  };
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (form.classList.contains('is-sending')) return;
    say(status, '');
    if (!file) { fileIn.setCustomValidity(fileIn.validationMessage && fileIn.files[0] ? fileIn.validationMessage : S.err.file_missing); }
    if (!focusFirstBad()) return;
    const prefs = [...new Set(prefSelects.map(s => s.value).filter(Boolean))];
    const first = jobs.find(j => j.code === prefs[0]);
    const body = {
      applicant: {
        name: v('name'), email: v('email'), wechat: v('wechat'), phone: v('phone'), location: v('location'), adult: c('adult'),
        school: v('school'), major: v('major'), grade: v('grade'), occupation: v('occupation'), employer: v('employer'), workYears: v('workYears'),
        formerMember: c('formerMember'), pastRole: c('formerMember') ? v('pastRole') : '',
      },
      application: {
        roleType: first ? first.roleType : '', prefs, acceptAdjust: c('acceptAdjust'),
        weeklyHours: v('weeklyHours'), commitMonths: v('commitMonths'), motivation: v('motivation'), portfolio: v('portfolio'), remarks: v('remarks'),
        channel: v('channel'), referrer: v('channel') === S.referrerchannel ? v('referrer') : '',
      },
      ai: noAI.checked ? { noAI: true }
        : ai && ai.fields ? { noAI: false, fields: collectFields(), sig: ai.sig }
        : { noAI: false, flagged: !!(ai && ai.reason === 'flagged') },
      consent: { privacyAccepted: c('privacy'), privacyVersion: form.dataset.privacyVersion, talentPool: c('talentPool') },
      file, website: v('website'),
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
      form.hidden = true; done.hidden = false; done.focus();
      done.scrollIntoView({ block: 'start' });
      return;
    }
    if (!r) return say(status, S.err.network, 'err');
    if (r.status === 429) return say(status, S.err.rate_limited, 'err');
    if (r.status === 400 && Array.isArray(d.fields)) return say(status, d.fields.map(f => S.err[String(f).toLowerCase()] || f).join(' '), 'err');
    say(status, S.err.unavailable, 'err');
  });
})();
