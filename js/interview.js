// Interview booking page (layouts/join/interview.html). The personal code comes from ?c= in email 3. POST /v1/interview/open
// returns the role, the free times and any booking; /book books or moves it; /cancel cancels. The code goes in the request
// body, never in a URL the API sees, and is taken out of the address bar. Nothing is kept in the browser.
(() => {
  const main = document.querySelector('[data-iv-main]'); if (!main) return;
  const S = JSON.parse(document.getElementById('iv-strings').textContent);
  const api = main.dataset.endpoint.replace(/\/$/, '');
  const $ = (s) => document.querySelector(s);
  const en = document.documentElement.lang === 'en';
  const loc = en ? 'en-GB' : 'zh-CN';
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const loading = $('[data-iv-loading]'), errBox = $('[data-iv-error]'), form = $('[data-iv-form]'), status = $('[data-iv-status]');
  const bookedBox = $('[data-iv-booked]'), done = $('[data-iv-done]');
  const code = new URLSearchParams(location.search).get('c') || '';
  if (code) history.replaceState(null, '', location.pathname);
  // The other language keeps the code, so the applicant can switch.
  const langLink = $('[data-iv-lang]');
  if (langLink && code) langLink.href = `${langLink.getAttribute('href')}?c=${encodeURIComponent(code)}`;
  const fill = (t, v) => String(t).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const errText = (k) => S.err[k] || S.err.unavailable;
  const fatal = (t) => { loading.hidden = true; main.hidden = true; errBox.textContent = t; errBox.hidden = false; };
  const say = (t, kind) => { status.textContent = t || ''; status.dataset.kind = kind || ''; };
  const dayOf = (iso) => new Date(iso).toLocaleDateString(loc, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const timeOf = (iso, tz) => new Date(iso).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false, ...(tz ? { timeZone: tz } : {}) });
  // London time, with the date only when it is not the same day as on the applicant's device.
  const ymdIn = (iso, tz) => new Date(iso).toLocaleDateString('sv-SE', tz ? { timeZone: tz } : {});
  const londonOf = (iso) => fill(S.london, { t: ymdIn(iso, 'Europe/London') === ymdIn(iso)
    ? timeOf(iso, 'Europe/London') : `${new Date(iso).toLocaleDateString(loc, { month: 'short', day: 'numeric', timeZone: 'Europe/London' })} ${timeOf(iso, 'Europe/London')}` });
  const whenOf = (iso) => `${dayOf(iso)} ${timeOf(iso)}${zone ? ` (${zone})` : ''}, ${londonOf(iso)}`;
  let state = null;
  let changing = false;

  async function post(path, body) {
    let r;
    try { r = await fetch(api + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch { return { error: 'network' }; }
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { error: j.error || 'unavailable' };
  }

  function renderSlots(slots) {
    const box = $('[data-iv-slots]');
    box.replaceChildren();
    const byDay = new Map();
    for (const x of slots) { const k = dayOf(x); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(x); }
    for (const [d, xs] of byDay) {
      const fs = document.createElement('fieldset'); fs.className = 'iv-day';
      const lg = document.createElement('legend'); lg.textContent = d; fs.append(lg);
      for (const x of xs) {
        const lab = document.createElement('label'); lab.className = 'iv-slot';
        const inp = document.createElement('input'); inp.type = 'radio'; inp.name = 'at'; inp.value = x;
        const b = document.createElement('b'); b.textContent = timeOf(x);
        const s = document.createElement('small'); s.textContent = londonOf(x);
        lab.append(inp, b, s); fs.append(lab);
      }
      box.append(fs);
    }
  }

  function render() {
    const r = state;
    $('[data-iv-role]').textContent = (en && r.roleEn) || r.role || '—';
    $('[data-iv-minutes]').textContent = fill(S.minutes, { n: r.minutes || 30 });
    const showDue = r.stage === 'open' && r.due;
    $('[data-iv-due]').textContent = showDue ? whenOf(r.due) : '';
    $('[data-iv-due]').hidden = $('[data-iv-due-l]').hidden = !showDue;
    $('[data-iv-zone]').textContent = fill(S.zone, { zone: zone || 'UTC' });
    loading.hidden = true; errBox.hidden = true; main.hidden = false;
    if (r.stage === 'booked' && r.booked) {
      bookedBox.hidden = false;
      $('[data-iv-when]').textContent = whenOf(r.booked.at);
      const link = $('[data-iv-link]');
      link.hidden = !/^https:\/\//.test(r.booked.link || '');
      if (!link.hidden) link.href = r.booked.link;
      $('[data-iv-change]').hidden = !(r.canChange && r.slots.length);
      $('[data-iv-cancel]').hidden = !r.canCancel;
      $('[data-iv-nochange]').hidden = r.canChange;
      form.hidden = !changing;
      $('[data-iv-pick-h]').textContent = S.pickchange;
      if (changing) renderSlots(r.slots);
      return;
    }
    bookedBox.hidden = true;
    if (r.stage !== 'open') return fatal(S.stage[r.stage] || S.stage.closed);
    if (!r.slots.length) return fatal(S.stage.noslots);
    form.hidden = false;
    renderSlots(r.slots);
  }

  async function open() {
    const r = await post('/v1/interview/open', { code });
    if (r.error) return fatal(errText(r.error));
    state = r; render();
  }

  function finish(kind, when) {
    main.hidden = true; done.hidden = false;
    $('[data-iv-done-h]').textContent = S.doneh[kind];
    $('[data-iv-done-text]').textContent = fill(S.donetext[kind], { when: when ? whenOf(when) : '' });
    done.focus();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const at = form.querySelector('input[name="at"]:checked')?.value;
    if (!at) return say(S.choose, 'err');
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true; say(S.sending, 'busy');
    const moved = state.stage === 'booked';
    const r = await post('/v1/interview/book', { code, at });
    btn.disabled = false;
    if (r.error) {
      say(errText(r.error), 'err');
      if (r.error === 'taken') { const again = await post('/v1/interview/open', { code }); if (!again.error) { state = again; render(); say(errText('taken'), 'err'); } }
      else if (['invalid', 'closed', 'expired'].includes(r.error)) fatal(errText(r.error));
      return;
    }
    finish(moved ? 'moved' : 'booked', r.at);
  });

  $('[data-iv-change]').addEventListener('click', () => { changing = true; render(); form.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('[data-iv-cancel]').addEventListener('click', async (e) => {
    if (!confirm(S.cancelask)) return;
    e.target.disabled = true;
    const r = await post('/v1/interview/cancel', { code });
    e.target.disabled = false;
    if (r.error) return fatal(errText(r.error));
    finish('cancelled');
  });

  if (!/^\d{1,9}\.[A-Za-z0-9_-]{32}$/.test(code)) fatal(errText('invalid'));
  else open();
})();
