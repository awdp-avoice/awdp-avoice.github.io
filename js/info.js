// Member information form (layouts/join/info.html), opened from a personal link: ?c=i<32 hex>. Talks to the recruitment API
// (tools/recruit-apply): POST /v1/info/open checks the link and names the person, POST /v1/info/submit sends the answers.
// The code stays in the address bar so that a reload works; the site sends no referrer. Nothing is kept in the browser.
(() => {
  const form = document.querySelector('[data-ap-form]'); if (!form) return;
  const S = JSON.parse(document.getElementById('ap-strings').textContent);
  const P = window.AWDPIPerson(form, S);
  const api = form.dataset.endpoint.replace(/\/$/, ''), $ = sel => document.querySelector(sel);
  const code = new URLSearchParams(location.search).get('c') || '';
  const submit = form.querySelector('button[type="submit"]');
  const post = async (path, body) => {
    try {
      const r = await fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return { ok: r.ok, status: r.status, d: await r.json().catch(() => ({})) };
    } catch (e) { return { ok: false, status: 0, d: {} }; }
  };
  const words = r => !r.status ? S.err.network : r.status === 400 && Array.isArray(r.d.fields) ? P.refused(r.d.fields) : S.err[r.d.error] || S.err.unavailable;
  const stop = text => { form.hidden = true; const e = $('[data-if-error]'); e.textContent = text; e.hidden = false; };

  (async () => {
    const r = /^i[0-9a-f]{32}$/.test(code) ? await post('/v1/info/open', { code, website: '' }) : { ok: false, status: 404, d: { error: 'link_invalid' } };
    $('[data-if-loading]').hidden = true;
    if (!r.ok || !r.d.name) return stop(words(r));
    for (const k of ['name', 'unit', 'role']) $(`[data-if-${k}]`).textContent = r.d[k] || '—';
    form.hidden = false;
  })();

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (form.classList.contains('is-sending')) return;
    P.say(P.status, '');
    if (!P.ready()) return;
    form.classList.add('is-sending'); submit.disabled = true; P.say(P.status, S.sending, 'busy');
    const r = await post('/v1/info/submit', { code, person: { ...P.person(), ...P.more() }, file: P.file,
      consent: { privacyAccepted: P.c('privacy'), privacyVersion: form.dataset.privacyVersion }, website: P.v('website') });
    form.classList.remove('is-sending'); submit.disabled = false;
    if (r.ok) {
      const done = $('[data-ap-done]');
      form.hidden = true; done.hidden = false; done.focus(); done.scrollIntoView({ block: 'start' });
      return;
    }
    if ([404, 410].includes(r.status)) return stop(words(r));
    P.say(P.status, words(r), 'err');
  });
})();
