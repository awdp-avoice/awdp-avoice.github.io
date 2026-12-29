// What the application form (apply.js) and the member information form (info.js) share: showing questions that depend on an
// answer, the CV file, the red error lines and collecting the personal answers. The questions are in
// layouts/_partials/join/, the backend's copy of the rules in tools/recruit-apply/src/person.mjs.
// Hugo lowercases front-matter keys, so the strings in S are read in lower case. Nothing is kept in the browser.
window.AWDPIPerson = (form, S) => {
  const status = form.querySelector('[data-ap-status]'), fileIn = form.elements.file;
  const MAX_BYTES = 4 * 1024 * 1024;
  const say = (box, text, kind) => { box.textContent = text || ''; box.dataset.kind = kind || ''; };
  const v = name => (form.elements[name] ? String(form.elements[name].value).trim() : '');
  const c = name => !!(form.elements[name] && form.elements[name].checked);

  // ---- questions that depend on an answer
  const blocks = [...form.querySelectorAll('[data-pf-when]')].map(box => { const [name, vals] = box.dataset.pfWhen.split('='); return { box, name, vals: vals.split('|') }; });
  const sync = () => blocks.forEach(b => { b.box.hidden = !b.vals.includes(v(b.name)); });
  form.addEventListener('change', sync); sync();

  // ---- rules the browser does not know. A mainland number may come without its country code; every other needs one.
  const phone = form.querySelector('[data-pf-phone]'), birth = form.querySelector('[data-pf-birth]'), year = form.querySelector('[data-pf-year]');
  const phoneOk = s => { const n = s.replace(/[\s\-().（）\u00a0]/g, '').replace(/^＋/, '+').replace(/^00/, '+'); return /^1[3-9]\d{9}$/.test(n) || /^\+[1-9]\d{6,14}$/.test(n); };
  const checkPhone = () => phone.setCustomValidity(!phone.value.trim() || phoneOk(phone.value) ? '' : S.err.phone);
  phone.addEventListener('input', checkPhone);
  const checkYear = () => year.setCustomValidity(!year.value.trim() || (/^(19|20)\d{2}$/.test(year.value.trim()) && Number(year.value) <= new Date().getFullYear() + 1) ? '' : S.err.enrolyear);
  year.addEventListener('input', checkYear);
  const now = new Date(), pad = n => String(n).padStart(2, '0');
  // An empty date field is blank on an iPhone: the page writes the pattern into it (apply.css).
  const blank = () => birth.classList.toggle('is-empty', !birth.value); birth.addEventListener('input', blank); birth.addEventListener('change', blank); blank();
  birth.max = `${now.getFullYear() - 18}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  // ---- errors: written in red under each question and counted next to the button. The browser's own bubble is easy to
  // miss, and some browsers do not show it at all.
  const errs = new Map();
  const shown = n => n.matches('input, select, textarea') && n.type !== 'hidden' && !n.closest('[hidden]') && !n.disabled;
  const errText = n => n.type === 'file' ? (n.files[0] && n.validationMessage ? n.validationMessage : S.err.file_missing)
    : n.type === 'checkbox' ? S.err.tick : n.validity.valueMissing && !n.validity.badInput ? S.err.required
    : n === birth ? (n.validity.rangeOverflow ? S.err.adult : S.err.birthdate)
    : n.validity.customError ? n.validationMessage : n.type === 'url' ? S.err.portfolio : n.type === 'email' ? S.err.email
    : n.type === 'number' ? S.err.number.replace('{a}', n.min).replace('{b}', n.max) : n === year ? S.err.enrolyear : n.validationMessage;
  const clearErr = n => { const m = errs.get(n); if (m) { m.remove(); errs.delete(n); } n.removeAttribute('aria-invalid'); (n.closest('.ap-check') || n).classList.remove('ap-bad'); };
  const markErrors = () => {
    [...errs.keys()].forEach(clearErr);
    const bad = [...form.querySelectorAll(':invalid')].filter(shown);
    bad.forEach(n => {
      const m = document.createElement('p'); m.className = 'ap-field-err'; m.textContent = errText(n);
      const check = n.closest('.ap-check');
      if (check) { check.classList.add('ap-bad'); check.after(m); } else { n.classList.add('ap-bad'); const at = n.closest('.ap-file') || n; (at.nextElementSibling && at.nextElementSibling.matches('.ap-hint') ? at.nextElementSibling : at).after(m); }
      n.setAttribute('aria-invalid', 'true'); errs.set(n, m);
    });
    return bad;
  };
  const fixed = e => {
    const n = e.target, before = errs.size;
    if (errs.has(n) && n.checkValidity()) clearErr(n);
    [...errs.keys()].filter(x => !shown(x)).forEach(clearErr); // its question went away with another answer
    if (errs.size !== before) say(status, errs.size ? S.err.missing.replace('{n}', errs.size) : '', errs.size ? 'err' : '');
  };
  form.addEventListener('input', fixed); form.addEventListener('change', fixed);
  // True when everything is in order; otherwise marks what is not and goes to the first.
  const ready = () => {
    if (!file) fileIn.setCustomValidity(fileIn.validationMessage && fileIn.files[0] ? fileIn.validationMessage : S.err.file_missing);
    checkPhone(); checkYear();
    const bad = markErrors();
    if (!bad.length) return true;
    say(status, S.err.missing.replace('{n}', bad.length), 'err');
    const first = bad[0];
    (first.closest('.ap-check') || (first.closest('.ap-file') || first).parentElement).scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    first.focus({ preventScroll: true });
    return false;
  };

  // ---- the CV. onFile: called with the new file ({ name, data }) or null.
  let file = null, onFile = () => {};
  const toB64 = f => new Promise((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => bad(r.error);
    r.readAsDataURL(f);
  });
  const fileName = form.querySelector('[data-ap-file-name]'), fileNone = fileName.textContent;
  fileIn.addEventListener('change', async () => {
    file = null; onFile(null); fileName.textContent = fileIn.files[0] ? fileIn.files[0].name : fileNone;
    fileIn.setCustomValidity('');
    const f = fileIn.files[0]; if (!f) return;
    const wrong = f.size > MAX_BYTES ? S.err.file_too_large : /\.(pdf|docx)$/i.test(f.name) ? '' : S.err.file_type;
    if (wrong) { fileIn.setCustomValidity(wrong); fileIn.reportValidity(); return; }
    file = { name: f.name, data: await toB64(f) };
    fixed({ target: fileIn }); onFile(file);
  });

  const when = (name, vals, x) => (vals.includes(v(name)) ? v(x) : '');
  return {
    say, v, c, ready, status,
    get file() { return file; }, refuseFile(msg) { file = null; fileIn.setCustomValidity(msg); }, set onFile(f) { onFile = f; },
    person: () => ({
      gender: v('gender'), birthDate: v('birthDate'), wechat: v('wechat'), phone: v('phone'), location: v('location'), hometown: v('hometown'),
      degree: v('degree'), enrolYear: v('enrolYear'), school: v('school'), major: v('major'), occupation: v('occupation'),
      profession: when('occupation', ['在职', '自由职业'], 'profession'), employer: when('occupation', ['在职'], 'employer'), workYears: v('occupation') === '学生' ? '0' : v('workYears'),
      formerMember: v('formerMember'), pastRole: when('formerMember', ['是'], 'pastRole'), pastWork: when('formerMember', ['是'], 'pastWork'),
    }),
    more: () => ({ weeklyHours: v('weeklyHours'), commitMonths: v('commitMonths'), portfolio: v('portfolio'), remarks: v('remarks'), channel: v('channel'),
      referred: v('referred'), referrer: when('referred', ['是'], 'referrer') }),
    // What the backend refused, in words. Names of questions it does not know are left out.
    refused: list => [...new Set(list.map(f => S.err[String(f).toLowerCase()] || S.err.check))].join(' '),
  };
};
