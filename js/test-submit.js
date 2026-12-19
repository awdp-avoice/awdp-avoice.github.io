// Written-test submission page (layouts/join/test.html). The personal code comes from ?c= in the link the applicant
// was emailed. POST /v1/test/open checks it and returns the role and due date; POST /v1/test/submit sends the answer.
// The code is sent in the request body, never in a URL the API sees. Nothing is kept in the browser.
(() => {
  const form = document.querySelector('[data-ts-form]'); if (!form) return;
  const S = JSON.parse(document.getElementById('ts-strings').textContent);
  const api = form.dataset.endpoint.replace(/\/$/, '');
  const $ = (s) => document.querySelector(s);
  const loading = $('[data-ts-loading]'), errBox = $('[data-ts-error]'), status = $('[data-ts-status]'), done = $('[data-ts-done]');
  const submit = form.querySelector('button[type="submit"]');
  const code = new URLSearchParams(location.search).get('c') || '';
  // Take the code out of the address bar, so it is not left in history or shared by accident.
  if (code) history.replaceState(null, '', location.pathname);
  const errText = (k) => S.err[k] || S.err.unavailable;
  const fatal = (k) => { loading.hidden = true; form.hidden = true; errBox.textContent = errText(k); errBox.hidden = false; };
  const say = (t, kind) => { status.textContent = t || ''; status.dataset.kind = kind || ''; };

  async function post(path, body) {
    let r;
    try { r = await fetch(api + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch { return { error: 'network' }; }
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { error: j.error || 'unavailable' };
  }

  (async () => {
    if (!/^[0-9a-f-]{36}$/i.test(code)) return fatal('link_invalid');
    const r = await post('/v1/test/open', { code });
    if (r.error) return fatal(r.error);
    const en = document.documentElement.lang === 'en';
    $('[data-ts-role]').textContent = (en && r.roleEn) || r.role || '—';
    $('[data-ts-due]').textContent = r.due || '—';
    loading.hidden = true; form.hidden = false;
  })();

  const toB64 = (file) => new Promise((ok, no) => {
    const fr = new FileReader(); fr.onload = () => ok(String(fr.result).replace(/^data:[^,]*,/, '')); fr.onerror = no; fr.readAsDataURL(file);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = form.file.files[0], text = form.text.value.trim();
    if (!file && !text) return say(errText('answer_missing'), 'error');
    if (file && file.size > 4 * 1024 * 1024) return say(errText('file_too_large'), 'error');
    if (file && !/\.(pdf|docx)$/i.test(file.name)) return say(errText('file_type'), 'error');
    submit.disabled = true; say(S.sending, 'busy');
    let data = null;
    if (file) { try { data = await toB64(file); } catch { submit.disabled = false; return say(errText('file_type'), 'error'); } }
    const r = await post('/v1/test/submit', { code, text, website: form.website.value, ...(data ? { file: { name: file.name, data } } : {}) });
    if (r.error) {
      submit.disabled = false;
      if (['link_invalid', 'link_closed', 'link_expired'].includes(r.error)) return fatal(r.error);
      return say(errText(r.error), 'error');
    }
    form.hidden = true; done.hidden = false; done.focus();
  });
})();
