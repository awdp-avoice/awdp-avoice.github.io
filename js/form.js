// Public form page (layouts/join/form.html). ?f= is the form's code, &preview=1 shows one that is not published yet.
// POST /v1/form/open returns the questions, /v1/form/file takes one file at a time, /v1/form/submit the answers.
// What people typed stays on the page when something goes wrong; nothing is kept in the browser.
(() => {
  const form = document.querySelector('[data-fm-form]'); if (!form) return;
  const S = JSON.parse(document.getElementById('fm-strings').textContent);
  const api = form.dataset.endpoint.replace(/\/$/, '');
  const $ = (s) => document.querySelector(`[data-fm-${s}]`);
  const q = new URLSearchParams(location.search); const code = q.get('f') || ''; const preview = q.get('preview') === '1';
  const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const submit = form.querySelector('button[type="submit"]'), status = $('status');
  const say = (t, kind) => { status.textContent = t || ''; status.dataset.kind = kind || ''; };
  const errText = (k) => S.err[k] || S.err.unavailable;
  const fatal = (t) => { $('loading').hidden = true; form.hidden = true; $('error').textContent = t; $('error').hidden = false; };
  const newId = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(15)))).replace(/\+/g, '-').replace(/\//g, '_');
  let rid = newId(); let fields = [];

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); }
    n.append(...kids.flat().filter((x) => x != null && x !== false)); return n;
  }
  async function post(op, body) {
    let r;
    try { r = await fetch(`${api}/v1/form/${op}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, ...body }) }); } catch { return { error: 'network' }; }
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { error: j.error || (r.status === 429 ? 'busy' : 'unavailable'), fields: j.fields };
  }
  // Many people at the same moment: what was turned away for now is sent again a few times. The same id goes along, so
  // an answer that did arrive is not kept twice.
  async function patient(op, body) {
    for (let i = 0; ; i++) {
      const r = await post(op, body);
      if (!['busy', 'unavailable', 'network'].includes(r.error) || i >= 3) return r;
      await new Promise((ok) => setTimeout(ok, 1200 * 2 ** i * (0.7 + Math.random() * 0.6)));
    }
  }

  // --- questions: each gives { node, value(), problem() → text or '' , focus() }
  const wrap = (f, i, control, group) => {
    const id = `fm-${f.key}`; const star = f.required ? el('i', { class: 'ap-req', 'aria-hidden': 'true' }, ' *') : null;
    const help = f.help ? el('p', { class: 'ap-hint fm-help', id: `${id}-h` }, f.help) : null; const err = el('p', { class: 'ap-field-err', id: `${id}-e`, hidden: true });
    return { err, node: group ? el('fieldset', { class: 'fm-q', 'aria-describedby': `${help ? `${id}-h ` : ''}${id}-e` }, el('legend', { class: 'lbl' }, f.label, star), help, control, err) : el('div', { class: 'fm-q' }, el('label', { class: 'lbl', for: id }, f.label, star), help, control, err) };
  };
  const plain = (f, attrs, tag = 'input') => el(tag, { id: `fm-${f.key}`, required: f.required, 'aria-describedby': `${f.help ? `fm-${f.key}-h ` : ''}fm-${f.key}-e`, ...attrs });
  const MAKE = {
    note: (f) => ({ node: el('p', { class: 'fm-note' }, f.label), value: () => undefined }),
    text: (f, i) => simple(f, i, plain(f, { type: 'text', maxlength: 300, autocomplete: /^(姓名|name|full name|your name)$/i.test(f.label) ? 'name' : 'on' })),
    long: (f, i) => simple(f, i, plain(f, { rows: 4, maxlength: 5000, class: 'ap-short' }, 'textarea')),
    email: (f, i) => simple(f, i, plain(f, { type: 'email', maxlength: 254, autocomplete: 'email', inputmode: 'email' }), (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : S.field.email)),
    phone: (f, i) => simple(f, i, plain(f, { type: 'tel', maxlength: 40, autocomplete: 'tel' }), (v) => (/^\+?[\d\s().-]{6,30}$/.test(v) ? '' : S.field.phone)),
    number: (f, i) => simple(f, i, plain(f, { type: 'text', inputmode: 'decimal', maxlength: 20, autocomplete: 'off' }), (v) => (Number.isFinite(Number(v.replace(/,/g, ''))) ? '' : S.field.number)),
    date: (f, i) => simple(f, i, plain(f, { type: 'date' }), null, S.field.date),
    choice: (f, i) => (f.options.length > 7 ? listed(f, i) : picks(f, i, 'radio')), multi: (f, i) => picks(f, i, 'checkbox'), scale, file,
  };
  function simple(f, i, input, check, badInput) {
    const w = wrap(f, i, input);
    return { ...w, input, value: () => input.value.trim(), focus: () => input.focus(), problem() { const v = input.value.trim(); return input.validity?.badInput ? badInput || S.field.required : !v ? (f.required ? S.field.required : '') : check ? check(v) : ''; } };
  }
  const otherBox = () => { const input = el('input', { type: 'text', maxlength: 200, 'aria-label': S.otherlabel, placeholder: S.otherlabel }); return { input, box: el('div', { class: 'fm-other', hidden: true }, input) }; };
  function listed(f, i) {
    const s = plain(f, {}, 'select'); s.append(el('option', { value: '' }, S.choose), ...f.options.map((o) => el('option', { value: `o${o}` }, o)), ...(f.other ? [el('option', { value: 'other' }, S.other)] : []));
    const o = otherBox(); s.addEventListener('change', () => { o.box.hidden = s.value !== 'other'; if (!o.box.hidden) o.input.focus(); }); const w = wrap(f, i, el('div', null, s, o.box));
    return { ...w, value: () => (s.value === 'other' ? { other: o.input.value.trim() } : s.value.slice(1)), focus: () => (s.value === 'other' ? o.input : s).focus(), problem: () => (!s.value ? (f.required ? S.field.required : '') : s.value === 'other' && !o.input.value.trim() ? S.field.other : '') };
  }
  function picks(f, i, type) {
    const o = otherBox(); const inputs = [...f.options.map((x) => [x, x]), ...(f.other ? [[null, S.other]] : [])].map(([v, t]) => { const input = el('input', { type, name: `fm-${f.key}`, value: v ?? '' }); input.other = v === null; return { input, node: el('label', { class: 'fm-pick' }, input, el('span', null, t)) }; });
    const last = inputs.at(-1).input; const box = el('div', { class: 'fm-picks' }, inputs.map((x) => x.node), f.other ? o.box : null);
    box.addEventListener('change', (e) => { if (!f.other) return; o.box.hidden = !last.checked; if (last.checked && e.target === last) o.input.focus(); });
    const w = wrap(f, i, box, true); const on = () => inputs.filter((x) => x.input.checked).map((x) => (x.input.other ? { other: o.input.value.trim() } : x.input.value));
    return { ...w, value: () => (type === 'radio' ? on()[0] ?? '' : on()), focus: () => (f.other && last.checked && !o.input.value.trim() ? o.input : inputs[0].input).focus(), problem: () => (!on().length ? (f.required ? S.field.required : '') : f.other && last.checked && !o.input.value.trim() ? S.field.other : '') };
  }
  function scale(f, i) {
    const inputs = Array.from({ length: f.max }, (_, k) => el('input', { type: 'radio', name: `fm-${f.key}`, value: k + 1 }));
    const w = wrap(f, i, [el('div', { class: 'fm-scale' }, inputs.map((x) => el('label', null, x, el('span', null, x.value)))), el('p', { class: 'ap-hint' }, fill(S.scale, { n: f.max }))], true); const v = () => inputs.find((x) => x.checked)?.value || '';
    return { ...w, value: v, focus: () => inputs[0].focus(), problem: () => (!v() && f.required ? S.field.required : '') };
  }
  // A photo is often 5 MB: made smaller here first. PDF and Office files go as they are.
  async function readFile(file) {
    let blob = file, name = file.name || 'file';
    if (/^image\//.test(file.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(name)) {
      const ready = /^image\/(jpeg|png)$/.test(file.type);
      if (!ready || file.size > 1.2e6) {
        try {
          const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85)); name = name.replace(/\.\w+$/, '') + '.jpg';
        } catch { if (!ready) throw new Error('file_type'); }
      }
    } else if (!/\.(pdf|docx|xlsx|pptx)$/i.test(name)) throw new Error('file_type');
    if (blob.size > 4 * 1024 * 1024) throw new Error('file_too_large');
    const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, '')); r.onerror = () => no(new Error('file_type')); r.readAsDataURL(blob); });
    return { name, data };
  }
  function file(f, i) {
    let list = []; let busy = Promise.resolve(); const ul = el('ul', { class: 'fm-files' }); const note = el('p', { class: 'ap-status', role: 'status' });
    const input = plain(f, { type: 'file', multiple: true, accept: '.pdf,.jpg,.jpeg,.png,.webp,.heic,.docx,.xlsx,.pptx' });
    const draw = () => ul.replaceChildren(...list.map((x) => el('li', null, el('span', null, x.name), el('button', { type: 'button', 'aria-label': `${S.remove} ${x.name}`, onclick: () => { list = list.filter((y) => y !== x); draw(); } }, S.remove))));
    input.addEventListener('change', () => {
      const picked = [...input.files]; input.value = '';
      busy = busy.then(async () => {
        let bad = '';
        for (const x of picked) {
          if (list.length >= 3) { bad = errText('too_many_files'); break; }
          note.textContent = fill(S.uploading, { f: x.name }); note.dataset.kind = '';
          try { const up = await readFile(x); if (preview) list.push({ token: 'preview', name: up.name }); else { const r = await patient('file', { key: f.key, ...up }); if (r.error) throw new Error(r.error); list.push(r); } draw(); } catch (e) { bad = `${x.name}: ${errText(e.message)}`; }
        }
        note.textContent = bad; note.dataset.kind = bad ? 'err' : '';
      });
    });
    const w = wrap(f, i, [input, el('p', { class: 'ap-hint' }, S.file), ul, note]);
    return { ...w, value: () => list.map((x) => x.token), wait: () => busy, focus: () => input.focus(), clear: () => { list = []; draw(); }, problem: () => (!list.length && f.required ? S.field.required : '') };
  }
  const mark = (x, t) => { if (!x.err) return; x.err.textContent = t || ''; x.err.hidden = !t; x.node.classList.toggle('is-bad', !!t); x.node.querySelectorAll('input,textarea,select').forEach((n) => (t ? n.setAttribute('aria-invalid', 'true') : n.removeAttribute('aria-invalid'))); };

  function draw(f) {
    fields = f.fields.map((x, i) => ({ f: x, ...(MAKE[x.type] || MAKE.text)(x, i) }));
    $('fields').replaceChildren(...fields.map((x) => x.node));
    // A mark goes away as soon as the question is answered properly.
    for (const x of fields) if (x.err) x.node.addEventListener('input', () => { if (x.err.hidden || x.problem()) return; mark(x, ''); if (!fields.some((y) => y.err && !y.err.hidden)) say(''); });
  }
  (async () => {
    if (!/^[\w-]{16}$/.test(code)) return fatal(errText('link_invalid'));
    const r = await patient('open', { preview });
    if (r.error) return fatal(errText(r.error));
    const f = r.form; const here = document.documentElement.lang.startsWith('zh') ? 'zh' : 'en';
    if (f.lang !== here) return location.replace(S.otherurl + location.search); // the page speaks the form's language
    $('name').textContent = f.name; document.title = `${f.name} | AWDPI`;
    if (S.state[f.state]) return fatal(S.state[f.state]);
    if (f.closeOn) { $('due').textContent = fill(S.due, { d: f.closeOn }); $('due').hidden = false; }
    if (f.intro) { $('intro').textContent = f.intro; $('intro').hidden = false; }
    $('req').hidden = !f.fields.some((x) => x.required); $('preview').hidden = f.state !== 'preview' && !preview;
    $('data').innerHTML = fill(S.data, { purpose: esc(f.purpose.replace(/[。.]\s*$/, '')), n: fill(S.months[f.keep === 1 ? 0 : 1], { n: f.keep }), unit: f.unit ? fill(S.unit, { u: esc(f.unit) }) : '' });
    submit.disabled = preview || f.state === 'preview'; form.dataset.done = f.done || '';
    draw(f); $('loading').hidden = true; form.hidden = false;
    $('again').addEventListener('click', () => { draw(f); rid = newId(); say(''); $('done').hidden = true; form.hidden = false; $('name').scrollIntoView({ block: 'center' }); fields.find((x) => x.focus)?.focus(); });
  })();

  form.addEventListener('submit', async (e) => {
    e.preventDefault(); if (submit.disabled) return;
    submit.disabled = true; await Promise.all(fields.map((x) => x.wait?.()));
    let first = null; for (const x of fields) if (x.problem) { const t = x.problem(); mark(x, t); if (t) first ||= x; }
    if (first) { submit.disabled = false; first.focus(); return say(errText('invalid'), 'err'); }
    say(S.sending, 'busy');
    const values = Object.fromEntries(fields.map((x) => [x.f.key, x.value()]).filter(([, v]) => v !== undefined));
    const r = await patient('submit', { rid, values, website: form.website.value });
    submit.disabled = false;
    if (r.error) {
      say(errText(r.error === 'busy' ? 'unavailable' : r.error), 'err');
      const bad = fields.filter((x) => (r.fields || []).includes(x.f.key)); for (const x of bad) mark(x, r.error === 'file_gone' ? errText('file_gone') : S.field[x.f.type] || S.field.required); bad[0]?.focus();
      return;
    }
    form.hidden = true; $('done-h').textContent = S.doneh; $('done-text').textContent = r.done || S.done; $('ref').textContent = r.no ? fill(S.ref, { n: r.no }) : ''; $('done').hidden = false; $('done').focus();
  });
})();
