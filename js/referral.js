// Referral form (layouts/join/referral.html, 12-29). Talks to the recruitment API (tools/recruit-apply): GET /v1/jobs lists the
// positions (those with `role` can be chosen here, recruiting or not), POST /v1/referral sends the form.
// Hugo lowercases front-matter keys, so the strings in S are read in lower case. Nothing is kept in the browser.
(() => {
  const form = document.querySelector('[data-ap-form]'); if (!form) return;
  const S = JSON.parse(document.getElementById('ap-strings').textContent), P = window.AWDPIPerson(form, S);
  const api = form.dataset.endpoint.replace(/\/$/, ''), en = form.dataset.lang === 'en', $ = sel => document.querySelector(sel);
  const { group, position, legalNameZh } = form.elements, submit = form.querySelector('button[type="submit"]');
  const pick = (j, k) => (en && j[k + 'En']) || j[k] || '';
  const option = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; };

  // ---- the position: department first, then its positions, each with the unit it is in when the name does not say it
  let all = [];
  const duties = $('[data-ap-duties]'), dutiesBody = $('[data-ap-duties-body]');
  function showDuties() {
    const j = all.find(x => x.role === position.value), parts = j ? [[S.jobdesc, j.description], [S.jobreq, j.requirements]].filter(x => x[1]) : [];
    duties.hidden = !parts.length; duties.open = false;
    dutiesBody.replaceChildren(...parts.flatMap(([h, t]) => { const a = document.createElement('h3'), b = document.createElement('p'); a.textContent = h; b.textContent = t; return [a, b]; }));
  }
  group.addEventListener('change', () => {
    const list = all.filter(j => j.group === group.value);
    position.replaceChildren(option('', list.length ? position.dataset.choose : position.dataset.first), ...list.map(j => { const n = pick(j, 'name'), u = pick(j, 'department'); return option(j.role, u && u !== pick(j, 'group') && !n.includes(u) ? `${n} · ${u}` : n); }));
    position.disabled = !list.length; showDuties();
  });
  position.addEventListener('change', showDuties);
  fetch(api + '/v1/jobs').then(r => (r.ok ? r.json() : Promise.reject(r.status))).then(d => {
    const order = [...new Set((d.others || []).map(j => j.group))], at = j => { const i = order.indexOf(j.group); return i < 0 ? 999 : i; };
    all = [...(d.jobs || []), ...(d.others || [])].filter(j => j.role && j.group).sort((a, b) => at(a) - at(b)); if (!all.length) return Promise.reject(0);
    new Map(all.map(j => [j.group, pick(j, 'group')])).forEach((t, v) => group.append(option(v, t)));
  }).catch(() => { const c = $('[data-ap-closed]'); c.textContent = S.rolesfail; c.hidden = false; [...form.elements].forEach(f => { f.disabled = true; }); });

  // ---- names: the rules of the backend
  form.querySelectorAll('[data-latin]').forEach(i => i.addEventListener('input', () => i.setCustomValidity(!i.value.trim() || /^[A-Za-z\u00C0-\u024F\u1E00-\u1EFF][A-Za-z\u00C0-\u024F\u1E00-\u1EFF' .\u2019-]*$/.test(i.value.trim()) ? '' : S.err[i.dataset.latin])));
  legalNameZh.addEventListener('input', () => legalNameZh.setCustomValidity(/[|<>{}\\;@\d]/.test(legalNameZh.value) ? S.err.legalnamezh : ''));

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (form.classList.contains('is-sending')) return;
    P.say(P.status, ''); if (!P.ready()) return;
    form.classList.add('is-sending'); submit.disabled = true; P.say(P.status, S.sending, 'busy');
    let r, d = {};
    try {
      r = await fetch(api + '/v1/referral', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        role: P.v('position'), name: { zh: P.v('legalNameZh'), given: P.v('givenNameEn'), family: P.v('familyNameEn') }, email: P.v('email'), motivation: P.v('motivation'),
        person: { ...P.person(), weeklyHours: P.v('weeklyHours'), commitMonths: P.v('commitMonths'), portfolio: P.v('portfolio'), remarks: P.v('remarks'), referrer: P.v('referrer') },
        file: P.file, consent: { privacyAccepted: P.c('privacy'), privacyVersion: form.dataset.privacyVersion }, website: P.v('website') }) });
      d = await r.json().catch(() => ({}));
    } catch (e) { r = null; }
    form.classList.remove('is-sending'); submit.disabled = false;
    if (r && r.ok) { const done = $('[data-ap-done]'); form.hidden = true; done.hidden = false; done.focus(); done.scrollIntoView({ block: 'start' }); return; }
    P.say(P.status, !r ? S.err.network : r.status === 429 ? S.err.rate_limited : r.status === 400 && Array.isArray(d.fields) ? P.refused(d.fields) : S.err.unavailable, 'err');
  });
})();
