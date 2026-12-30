// Draws a form of 问卷和报名 (12-24) the way people know it from Google Forms: one card per question, sections as pages, a
// cover and theme colours. Used in three places, so that a form looks the same everywhere:
//   awdpi.org/form/?f=<code>          layouts/join/form.html; the last part of this file starts it
//   awdpi.org/desk/#/fill/<code>      the same form for AWDPI's own people, after signing in (static/desk/forms.js)
//   the editor on the workbench       questions that are not being edited, and single answers
// The content comes from tools/hr-desk/src/formdoc.mjs, which checks every answer again; the checks here only help the
// person filling in. All text is built with DOM nodes, never innerHTML. Nothing people type is kept in the browser.
'use strict';

window.AWDPIForm = (() => {
  const WORDS = {
    zh: {
      required: '标 * 的为必填', answer: '你的回答', other: '其他', choose: '选择', clearone: '清除所选内容', upload: '添加文件', uploading: '正在上传 {f}…', remove: '移除',
      filehint: '最多 {n} 个文件，每个不超过 4 MB。支持 PDF、JPG、PNG、Word、Excel、PPT。', play: '播放视频', playfrom: '点击后从 {s} 加载',
      otherin: '请填写', addrow: '添加一行', rowno: '第 {i} 行', rowdel: '删除第 {i} 行', rowsn: '已填 {n} 行', pasteh: '可以从 Excel 复制多行，粘贴到第一格，列的顺序和这里一样。', pasted: '已粘贴 {n} 行。', pastelost: '最多 {m} 行，多出的 {n} 行没有粘贴。', pastefix: '有 {n} 格和选项对不上，请核对。',
      next: '下一页', back: '返回', submit: '提交', clear: '清除表单', page: '第 {i} 页，共 {n} 页', sending: '正在提交…',
      cleart: '清除表单？', clearp: '所有题目的回答都会清除，无法恢复。', cancel: '取消', done: '你的回复已记录。', again: '另填写一份回复', ref: '回复编号：{n}',
      preview: '预览模式，不会真正提交', previewed: '这是预览，没有真正提交。', due: '截止日期：{d}（伦敦时间）',
      you: '以 {n}（{e}）的身份填写', youseen: '姓名和邮箱会随回复一起记录', younot: '不会记录你的姓名和邮箱',
      signint: '需要登录', signinp: '这份表单仅限 AWDPI 内部成员填写，请用 AWDPI 账号登录。', signin: '登录并填写',
      deniedt: '你不在填写范围内', deniedp: '这份表单只开放给指定的部门。如果你认为应该可以填写，请联系发给你链接的人。',
      answeredt: '你已经填过这份表单', answeredp: '每人只能填写一次。', closedt: '不再接受回复', closedp: '这份表单已经截止。', fullt: '名额已满', fullp: '这份表单不再接受填写。',
      errt: '打不开这份表单', loading: '正在打开…', made: '由 AWDPI 创建', secret: '请勿在表单中填写密码、证件号或银行信息。',
      data: '用途：{p}。由 AWDPI 英国机构{u}保管，存放在{w}，表单关闭 {k}后删除。查看、更正或删除，请写信到 ', dataend: '，并注明回复编号。', privacy: '隐私声明', help: '需要帮助？', uk: '英国', ukjp: '英国和日本', unit: '（{u}）', month: '1 个月', months: '{n} 个月',
      e: { required: '此为必答题', email: '请输入有效的邮箱地址', url: '请输入有效的网址', phone: '请输入有效的电话号码', number: '必须是数字', int: '必须是整数', other: '请填写具体内容', date: '请检查日期', row: '每一行都需要回答', one: '每一列只能选一次', option: '请检查这道题', rows: '请补全标出的格子', rowmail: '请检查标出的邮箱',
        gt: '必须大于 {a}', ge: '必须大于或等于 {a}', lt: '必须小于 {a}', le: '必须小于或等于 {a}', eq: '必须等于 {a}', ne: '不能等于 {a}', between: '必须介于 {a} 和 {b} 之间', outside: '不能介于 {a} 和 {b} 之间', has: '必须包含「{a}」', not: '不能包含「{a}」', min: '至少 {a} 个字', max: '最多 {a} 个字', cmin: '至少选 {a} 项', cmax: '最多选 {a} 项', ceq: '必须选 {a} 项' },
      x: { link_invalid: '链接不完整，或者表单已经撤下。', closed: '表单刚刚截止，你的内容没有提交。', full: '最后一个名额刚被占用，你的内容没有提交。', answered: '你已经填过这份表单，这次没有提交。', denied: '你不在这份表单的填写范围内。', sign_in: '请重新登录后再提交。', invalid: '请检查标出来的题目。', file_gone: '有文件已经失效，请移除后重新上传。', file_type: '不支持这种文件。', file_too_large: '文件超过 4 MB。', too_many_files: '最多上传 {n} 个文件。', rate_limited: '操作太频繁了，请一小时后再试。', unavailable: '暂时提交不了，请稍后再试。你填的内容还在页面上。', network: '网络连接失败，请检查网络后再试。你填的内容还在页面上。' },
    },
    en: {
      required: '* Indicates required question', answer: 'Your answer', other: 'Other', choose: 'Choose', clearone: 'Clear selection', upload: 'Add file', uploading: 'Uploading {f}…', remove: 'Remove',
      filehint: 'Up to {n} files, 4 MB each. PDF, JPG, PNG, Word, Excel or PowerPoint.', play: 'Play video', playfrom: 'Loads from {s} when you click',
      otherin: 'Please write it here', addrow: 'Add a row', rowno: 'Row {i}', rowdel: 'Delete row {i}', rowsn: '{n} rows filled in', pasteh: 'You can copy several rows from Excel and paste them into the first cell. Keep the order of the columns.', pasted: '{n} rows pasted.', pastelost: 'Up to {m} rows: {n} more were not pasted.', pastefix: '{n} cells do not match the options. Please check them.',
      next: 'Next', back: 'Back', submit: 'Submit', clear: 'Clear form', page: 'Page {i} of {n}', sending: 'Submitting…',
      cleart: 'Clear form?', clearp: 'This will remove your answers from all questions and cannot be undone.', cancel: 'Cancel', done: 'Your response has been recorded.', again: 'Submit another response', ref: 'Response number: {n}',
      preview: 'Preview. Nothing will be submitted.', previewed: 'This is a preview. Nothing was submitted.', due: 'Closes on {d} (London time)',
      you: 'Filling in as {n} ({e})', youseen: 'Your name and email will be recorded with your response', younot: 'Your name and email will not be recorded',
      signint: 'Sign in to continue', signinp: 'This form is for AWDPI members only. Please sign in with your AWDPI account.', signin: 'Sign in and fill in',
      deniedt: 'You can’t fill in this form', deniedp: 'It is only open to certain departments. If you think this is a mistake, contact the person who sent you the link.',
      answeredt: 'You’ve already responded', answeredp: 'You can only fill in this form once.', closedt: 'No longer accepting responses', closedp: 'This form is closed.', fullt: 'This form is full', fullp: 'It is no longer accepting responses.',
      errt: 'This form can’t be opened', loading: 'Opening…', made: 'Created by AWDPI', secret: 'Never enter passwords, ID numbers or bank details in a form.',
      data: 'We use your answers for {p}. AWDPI UK{u} keeps them in {w} and deletes them {k} after the form closes. To see, correct or delete them, write to ', dataend: ' and quote your response number.', privacy: 'Privacy notice', help: 'Need help?', uk: 'the UK', ukjp: 'the UK and Japan', unit: ' ({u})', month: '1 month', months: '{n} months',
      e: { required: 'This is a required question', email: 'Enter a valid email address', url: 'Enter a valid web address', phone: 'Enter a valid phone number', number: 'Must be a number', int: 'Must be a whole number', other: 'Please say what', date: 'Check the date', row: 'This question requires one response per row', one: 'Please don’t select more than one response per column', option: 'Check this question', rows: 'Please complete the marked cells', rowmail: 'Please check the marked email addresses',
        gt: 'Must be greater than {a}', ge: 'Must be {a} or more', lt: 'Must be less than {a}', le: 'Must be {a} or less', eq: 'Must be {a}', ne: 'Must not be {a}', between: 'Must be between {a} and {b}', outside: 'Must not be between {a} and {b}', has: 'Must contain “{a}”', not: 'Must not contain “{a}”', min: 'Must be at least {a} characters', max: 'Must be at most {a} characters', cmin: 'Select at least {a}', cmax: 'Select at most {a}', ceq: 'Select exactly {a}' },
      x: { link_invalid: 'The link is incomplete, or the form has been taken down.', closed: 'The form has just closed. Your response was not submitted.', full: 'The last place has just been taken. Your response was not submitted.', answered: 'You have already responded. This one was not submitted.', denied: 'This form is not open to you.', sign_in: 'Please sign in again, then submit.', invalid: 'Please check the marked questions.', file_gone: 'A file has expired. Please remove it and upload it again.', file_type: 'This kind of file is not supported.', file_too_large: 'The file is larger than 4 MB.', too_many_files: 'You can upload up to {n} files.', rate_limited: 'Too many attempts. Please try again in an hour.', unavailable: 'We can’t submit this right now. Please try again shortly. Your answers are still on the page.', network: 'No connection. Please check your network and try again. Your answers are still on the page.' },
    },
  };
  // The covers that come with it: AWDPI's own illustrations, and patterns drawn for this page. c: a theme colour that goes with it.
  const COVERS = [
    ['circle', 'AWDPI', '#8e3f5f', 'jpg'], ['march', 'AWDPI', '#a3223f', 'jpg'], ['flag', 'AWDPI', '#c4401c', 'jpg'], ['heart', 'AWDPI', '#b8501a', 'jpg'], ['candle', 'AWDPI', '#a85a1e', 'jpg'],
    ['confetti', '活动', '#c4401c'], ['lantern', '活动', '#b3261e'], ['chat', '活动', '#5e35b1'], ['tea', '活动', '#7a5230'], ['books', '学习', '#33508a'], ['desk', '学习', '#00695c'], ['bulbs', '学习', '#9a5b00'],
    ['waves', '自然', '#1f4e8c'], ['hills', '自然', '#2e6b4f'], ['lotus', '自然', '#ad3b6b'], ['leaves', '自然', '#3f7029'], ['moon', '自然', '#3b3f7a'], ['city', '自然', '#37536b'],
  ].map(([id, group, c, ext = 'svg']) => ({ id, group, c, src: `/img/forms/${id}.${ext}` }));

  const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'value') n.value = v; else n.setAttribute(k, v === true ? '' : v); }
    n.append(...kids.flat(Infinity).filter((x) => x != null && x !== false)); return n;
  }
  const ICON = {
    star: ['M12 3.6l2.6 5.3 5.8.8-4.200 4.100 1 5.800L12 16.900l-5.200 2.700 1-5.800L3.600 9.700l5.800-.800z'], heart: ['M12 20.300C6.500 16 3.300 12.900 3.300 9.200A4.700 4.700 0 0 1 8 4.400c1.600 0 3.100.800 4 2.100.900-1.300 2.400-2.100 4-2.100a4.700 4.700 0 0 1 4.700 4.800c0 3.700-3.200 6.800-8.700 11.100z'],
    thumb: ['M7.500 10.500 11.300 3.300c1.500 0 2.500 1.200 2.200 2.700L12.900 9h5.500a2 2 0 0 1 2 2.400l-1.300 7a2 2 0 0 1-2 1.600H7.500zM3.500 10.500h4V20h-4z'],
    warn: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7.500v5.500', 'M12 16.200v.300'], up: ['M12 16V5', 'M7.500 9.500 12 5l4.500 4.500', 'M5 19.500h14'], file: ['M7 3.500h7l4 4V20.500H7z', 'M14 3.500v4h4'], x: ['M6.500 6.500l11 11M17.500 6.500l-11 11'], down: ['M7 10l5 5 5-5'], play: ['M9 6.500v11l9-5.500z'],
  };
  const svg = (paths, cls = 'fv-i') => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); for (const d of paths) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); } return s; };
  const icon = (name, cls) => svg(ICON[name] || [], cls);
  // Addresses in a description become links.
  const linked = (t) => String(t || '').split(/(https?:\/\/[^\s<>"'，。；！？、（）]+)/g).map((x, i) => (i % 2 ? el('a', { href: x, target: '_blank', rel: 'noopener noreferrer' }, x) : x));

  // ---- colour
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const hex = (a) => `#${a.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('')}`;
  const mix = (c, w, k) => { const a = rgb(c), b = rgb(w); return hex(a.map((x, i) => x * k + b[i] * (1 - k))); };
  const lum = (c) => { const [r, g, b] = rgb(c).map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const tints = (c) => [mix(c, '#ffffff', 0.1), mix(c, '#ffffff', 0.2), mix(c, '#ffffff', 0.32), '#f6f6f6'];
  // The colour as text or a thin ring on white: darkened until it can be read.
  const deep = (c) => { let x = c; for (let i = 0; i < 12 && ratio(x, '#ffffff') < 4.5; i++) x = mix(x, '#000000', 0.88); return x; };
  const FONT = { sans: '"Lato", "PingFang SC", "HarmonyOS Sans SC", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif', serif: 'Georgia, "Songti SC", "Noto Serif SC", "Source Han Serif SC", SimSun, serif', kai: 'Georgia, "Kaiti SC", STKaiti, KaiTi, "BiauKai", serif', round: '"Arial Rounded MT Bold", "Yuanti SC", YouYuan, "PingFang SC", "Microsoft YaHei", sans-serif', mono: 'ui-monospace, "SF Mono", Menlo, Consolas, "PingFang SC", "Microsoft YaHei", monospace' };
  function paint(node, t) {
    const px = (pt) => `${Math.round((pt * 4) / 3 * 100) / 100}px`; const set = (k, v) => node.style.setProperty(k, v);
    set('--fc', t.c); set('--fc-on', ratio(t.c, '#ffffff') >= 3 ? '#ffffff' : '#1f1f1f'); set('--fc-d', deep(t.c)); set('--fc-t', mix(t.c, '#ffffff', 0.1)); set('--fbg', tints(t.c)[t.bg] || tints(t.c)[0]);
    set('--fh', FONT[t.hf] || FONT.sans); set('--fhs', px(t.hs || 24)); set('--fq', FONT[t.qf] || FONT.sans); set('--fqs', px(t.qs || 12)); set('--ft', FONT[t.tf] || FONT.sans); set('--fts', px(t.ts || 11));
  }
  const coverSrc = (t, images) => (!t?.head ? '' : t.head.startsWith('b:') ? COVERS.find((x) => `b:${x.id}` === t.head)?.src || '' : images + t.head);

  // ---- the same rules as formdoc.mjs
  const PHONE = /^\+?[\d\s().-]{6,30}$/;
  const num = (v) => { const s = String(v).replace(/,/g, '').trim(); return s !== '' && Number.isFinite(Number(s)) ? Number(s) : null; };
  function ruleError(r, v, W) {
    if (!r) return ''; const E = W.e, say = (k) => r.msg || fill(E[k], { a: r.a, b: r.b });
    if (r.t === 'count') return (r.op === 'min' ? v.length >= r.a : r.op === 'max' ? v.length <= r.a : v.length === r.a) ? '' : say(`c${r.op}`);
    if (r.t === 'length') return (r.op === 'min' ? [...v].length >= r.a : [...v].length <= r.a) ? '' : say(r.op);
    if (r.t === 'text') return (r.op === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) : r.op === 'url' ? /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(v) : r.op === 'phone' ? PHONE.test(v) && v.replace(/\D/g, '').length >= 6 : v.toLowerCase().includes(String(r.a).toLowerCase()) === (r.op === 'has')) ? '' : say(r.op);
    const n = num(v); if (n === null) return r.msg || E.number;
    const ok = { isnum: true, int: Number.isInteger(n), gt: n > r.a, ge: n >= r.a, lt: n < r.a, le: n <= r.a, eq: n === r.a, ne: n !== r.a, between: n >= r.a && n <= r.b, outside: n < r.a || n > r.b }[r.op] ?? true;
    return ok ? '' : say(r.op === 'isnum' ? 'number' : r.op);
  }
  function pagesOf(items, after) {
    const pages = [{ key: '', section: null, after: after || 'next', items: [] }];
    for (const x of items) { if (x.type === 'section') pages.push({ key: x.key, section: x, after: x.after || 'next', items: [] }); else pages.at(-1).items.push(x); }
    return pages;
  }
  function nextPage(pages, i, value) {
    let go = pages[i].after;
    for (const f of pages[i].items) { if (!f.branch) continue; const v = value(f.key); if (v === undefined || v === '') continue; const o = f.options.find((x) => x.t === v); go = (o ? o.go : f.otherGo) || 'next'; }
    if (go === 'submit') return -1; const j = go === 'next' ? i + 1 : pages.findIndex((p) => p.key === go); return j > i && j < pages.length ? j : -1;
  }
  const mixed = (a) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };

  // ---- small parts
  let uid = 0; const nid = () => `fv${++uid}`;
  // A list that opens over the page (Google's dropdown). options: [{ v, t, icon?, line? }]
  function drop({ options, value = '', label, placeholder, onChange, cls = '', disabled }) {
    const id = nid(); let v = value, open = false, at = -1, typed = '', timer = 0; const text = el('span', { class: 'fv-drop-t' });
    const btn = el('button', { type: 'button', class: 'fv-drop-b', role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': `${id}l`, 'aria-label': label, disabled }, text, icon('down', 'fv-i fv-drop-a'));
    const list = el('ul', { class: 'fv-drop-l', role: 'listbox', id: `${id}l`, 'aria-label': label, hidden: true }); const box = el('div', { class: `fv-drop ${cls}` }, btn, list);
    const all = placeholder ? [{ v: '', t: placeholder, none: true }, ...options] : options;
    const items = all.map((o, i) => el('li', { id: `${id}o${i}`, role: 'option', class: `${o.none ? 'none' : ''}${o.line ? ' line' : ''}`, onclick: () => choose(i), onpointermove: () => mark(i) }, o.icon ? o.icon.cloneNode(true) : null, el('span', null, o.t)));
    all.forEach((o, i) => { if (o.font) items[i].style.fontFamily = o.font; });
    list.append(...items);
    const show = () => { const o = all.find((x) => x.v === v) || all[0]; text.replaceChildren(...[o.icon ? o.icon.cloneNode(true) : null, el('span', null, o.t)].filter(Boolean)); text.classList.toggle('none', !!o.none); items.forEach((n, i) => n.setAttribute('aria-selected', String(all[i].v === v))); };
    const mark = (i) => { at = i; items.forEach((n, k) => n.classList.toggle('on', k === i)); if (i >= 0) btn.setAttribute('aria-activedescendant', items[i].id); };
    const away = (e) => { if (!box.contains(e.target)) shut(); };
    function shut() { if (!open) return; open = false; box.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); btn.removeAttribute('aria-activedescendant'); document.removeEventListener('pointerdown', away, true); setTimeout(() => { if (!open) list.hidden = true; }, 160); }
    function unfold() {
      if (open || btn.disabled) return; open = true; list.hidden = false; btn.setAttribute('aria-expanded', 'true'); mark(Math.max(0, all.findIndex((x) => x.v === v)));
      // Over the button, so that the chosen line lies where the button is, but never off the screen.
      const b = btn.getBoundingClientRect(); list.style.maxHeight = `${Math.min(420, innerHeight - 24)}px`; const h = list.offsetHeight; let y = -(items[at].offsetTop - 2); y = Math.max(12 - b.top, Math.min(innerHeight - 12 - h - b.top, y)); list.style.top = `${y}px`; list.style.transformOrigin = `50% ${-y + 20}px`; list.scrollTop = Math.max(0, items[at].offsetTop - h / 2);
      requestAnimationFrame(() => box.classList.add('open')); document.addEventListener('pointerdown', away, true);
    }
    function choose(i) { const o = all[i]; if (!o) return; const was = v; v = o.v; show(); shut(); btn.focus(); if (was !== v) { onChange?.(v); box.dispatchEvent(new Event('input', { bubbles: true })); } }
    btn.addEventListener('click', () => (open ? shut() : unfold()));
    btn.addEventListener('keydown', (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) { e.preventDefault(); if (!open) unfold(); else { mark(Math.max(0, Math.min(all.length - 1, at + step))); items[at].scrollIntoView({ block: 'nearest' }); } }
      else if (['Enter', ' '].includes(e.key)) { e.preventDefault(); if (open) choose(at); else unfold(); }
      else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); shut(); } else if (e.key === 'Tab') shut(); else if (e.key === 'Home' && open) { e.preventDefault(); mark(0); } else if (e.key === 'End' && open) { e.preventDefault(); mark(all.length - 1); }
      else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) { clearTimeout(timer); typed += e.key.toLowerCase(); timer = setTimeout(() => { typed = ''; }, 700); const i = all.findIndex((o) => !o.none && o.t.toLowerCase().startsWith(typed)); if (i >= 0) { if (!open) unfold(); mark(i); items[i].scrollIntoView({ block: 'nearest' }); } }
    });
    show(); return { el: box, btn, value: () => v, set(x) { v = x; show(); } };
  }
  const grow = (t) => { const fit = () => { t.style.height = 'auto'; if (t.scrollHeight) t.style.height = `${t.scrollHeight}px`; }; t.addEventListener('input', fit); t.fit = fit; requestAnimationFrame(fit); return t; };
  const line = (input, cls = '') => el('div', { class: `fv-line ${cls}` }, input, el('i', { 'aria-hidden': 'true' }));
  // The pop-up window of the page: a question with two answers, or any content.
  function dialog({ title, body, actions, cls = '', label }) {
    const d = el('dialog', { class: `fv-dialog ${cls}`, 'aria-label': label || title }, title ? el('h2', null, title) : null, body, actions?.length ? el('div', { class: 'fv-dialog-f' }, actions) : null);
    const close = () => { if (d.classList.contains('out')) return; d.classList.add('out'); setTimeout(() => { d.close(); d.remove(); }, 130); }; d.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); d.addEventListener('pointerdown', (e) => { if (e.target === d) close(); });
    document.body.append(d); d.shut = close; d.showModal(); return d;
  }
  const textBtn = (t, fn, cls = '') => el('button', { type: 'button', class: `fv-b ${cls}`, onclick: fn }, t);

  // A photo is often 5 MB: made smaller here first. PDF and Office files go as they are. → { name, data }
  async function readFile(file, { side = 2400, only } = {}) {
    let blob = file, name = file.name || 'file';
    if (/^image\//.test(file.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(name)) {
      const ready = /^image\/(jpeg|png)$/.test(file.type);
      if (!ready || file.size > (side < 2400 ? 4e5 : 1.2e6)) {
        try {
          const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); const k = Math.min(1, side / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.86)); name = name.replace(/\.\w+$/, '') + '.jpg';
        } catch { if (!ready) throw new Error('file_type'); }
      }
    } else if (only === 'image' || !/\.(pdf|docx|xlsx|pptx)$/i.test(name)) throw new Error('file_type');
    if (blob.size > 4 * 1024 * 1024) throw new Error('file_too_large');
    return { name, data: await dataOf(blob) };
  }
  const dataOf = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, '')); r.onerror = () => no(new Error('file_type')); r.readAsDataURL(blob); });

  // ---- AWDPI's own lists (12-30): units and positions. org: { units: [[id, label, parent, name]], posts: [[unit id, name]] }
  const units = (org) => org?.units || [];
  const under = (org, id) => { const kids = new Map(); for (const u of units(org)) kids.set(u[2], [...(kids.get(u[2]) || []), u[0]]); const out = [], go = (x) => { if (out.includes(x)) return; out.push(x); (kids.get(x) || []).forEach(go); }; go(id); return out; };
  const idOf = (org, label) => units(org).find((u) => u[1] === label)?.[0] || '';
  const same = (a, b) => String(a).replace(/\s+/g, '').toLowerCase() === String(b).replace(/\s+/g, '').toLowerCase();
  // One list of either kind, as the browser's own list: light enough for a table with many lines, and easy on a phone.
  // unit: '' = every position, grouped by unit. The value: a unit's label, { u, p } for a position, { other } for what is written.
  function orgList(kind, { W, org, other, label, still, unit = '' }) {
    const node = el('select', { class: 'fv-sel', 'aria-label': label, disabled: still }), own = el('input', { type: 'text', maxlength: 200, placeholder: W.otherin, 'aria-label': `${label} ${W.other}`, hidden: true }); const box = el('span', { class: 'fv-org' }, node, own); let list = [], at = unit; const OTHER = 'other';
    function fill2(keep) {
      const was = keep === undefined ? value() : keep; list = []; const add = (into, v, t) => { into.append(el('option', { value: String(list.length) }, t)); list.push(v); }; const out = [el('option', { value: '' }, W.choose)];
      if (kind === 'unit') { let g = null; for (const u of units(org)) { if (!u[2] || !g) { g = el('optgroup', { label: u[3] }); out.push(g); } add(g, u[1], u[3]); } }
      else { const ids = at ? under(org, at) : units(org).map((u) => u[0]); const has = ids.some((x) => org?.posts.some((p) => p[0] === x)); for (const x of has ? ids : units(org).map((u) => u[0])) { const u = units(org).find((y) => y[0] === x), ps = (org?.posts || []).filter((p) => p[0] === x); if (!u || !ps.length) continue; const g = el('optgroup', { label: u[1] }); for (const p of ps) add(g, { u: u[1], p: p[1] }, p[1]); out.push(g); } }
      if (other) out.push(el('option', { value: OTHER }, W.other)); node.replaceChildren(...out); const listed = was && !(typeof was === 'object' && (was.other || was.p?.other)); if (!set(was) && listed) set(''); // a position of another unit does not stay
    }
    const value = () => { if (node.value === OTHER) { const t = own.value.trim(); return !t ? '' : kind === 'unit' ? { other: t } : { u: units(org).find((u) => u[0] === at)?.[1] || '', p: { other: t } }; } return node.value === '' ? '' : list[Number(node.value)]; };
    const show = () => { own.hidden = node.value !== OTHER; };
    // v: also what an answer holds („其他：…“), or a text somebody pasted. → was it found in the list?
    function set(v) {
      const p = v && typeof v === 'object' && 'p' in v ? v.p : v; const free = p && typeof p === 'object' ? p.other : ''; const t = free || (typeof p === 'string' ? p : ''); own.value = ''; node.value = '';
      if (t && !free) { const i = list.findIndex((x) => (kind === 'unit' ? x === t : x.p === t && (!v.u || x.u === v.u))); const j = i >= 0 ? i : list.findIndex((x) => (kind === 'unit' ? same(x, t) || same(units(org).find((u) => u[1] === x)?.[3], t) : same(x.p, t))); if (j >= 0) { node.value = String(j); show(); return true; } }
      if (t) { if (still) { node.append(el('option', { value: 'x' }, v?.u ? `${t}（${v.u}）` : t)); node.value = 'x'; node.title = node.selectedOptions[0].textContent; } else if (other) { node.value = OTHER; own.value = t.replace(/^(其他：|Other: )/, ''); } }
      show(); return !t;
    }
    node.addEventListener('change', () => { show(); if (!own.hidden) own.focus(); }); fill2('');
    return { box, node, own, value, set, open: () => node.value === OTHER && !own.value.trim(), move: (id) => { if (id !== at) { at = id; fill2(); } }, focus: () => (own.hidden ? node : own).focus() };
  }
  const cellText = (v) => (v && typeof v === 'object' ? ('p' in v ? cellText(v.p) : v.other || '') : String(v ?? ''));

  // ---- one question: { node, value(), set(v), problem(), focus(), clear(), wait() }
  // o: { W, images, lang, still (only shown), send (uploads a file), files (of an answer being read) }
  function control(f, o) {
    const W = o.W, E = W.e, id = nid(); const err = el('p', { class: 'fv-err', id: `${id}e`, role: 'alert', hidden: true }); const by = { 'aria-labelledby': `${id}t`, 'aria-describedby': `${f.help ? `${id}h ` : ''}${id}e` };
    const wrap = (kids, group, x = {}) => ({ ...x, err, body: el('div', { class: 'fv-body', ...(group ? { role: group, ...by } : {}) }, kids), id });
    const need = (blank) => (blank && f.required ? E.required : '');
    if (f.type === 'text' || f.type === 'long') {
      const input = f.type === 'text' ? el('input', { type: 'text', maxlength: 300, placeholder: W.answer, autocomplete: f.rule?.op === 'email' ? 'email' : f.rule?.op === 'phone' ? 'tel' : /^(姓名|name|full name|your name)$/i.test(f.label) ? 'name' : 'off', inputmode: { email: 'email', phone: 'tel', url: 'url' }[f.rule?.op] || (f.rule?.t === 'number' ? 'decimal' : null), ...by }) : grow(el('textarea', { rows: 1, maxlength: 5000, placeholder: W.answer, ...by }));
      return wrap(line(input, f.type === 'text' ? 'half' : ''), '', { value: () => input.value.trim(), set: (v) => { input.value = v ?? ''; input.fit?.(); }, focus: () => input.focus(), problem: () => { const v = input.value.trim(); return need(!v) || (v ? ruleError(f.rule, v, W) : ''); } });
    }
    if (f.type === 'date' || f.type === 'time') {
      const input = el('input', { type: f.type === 'time' ? 'time' : f.time ? 'datetime-local' : 'date', max: f.type === 'date' ? (f.time ? '9999-12-31T23:59' : '9999-12-31') : null, ...by });
      return wrap(line(input, 'date'), '', { value: () => input.value, set: (v) => { input.value = String(v ?? '').replace(' ', 'T'); }, focus: () => input.focus(), problem: () => (input.validity?.badInput ? E.date : need(!input.value)) });
    }
    if (f.type === 'choice' || f.type === 'multi') {
      const radio = f.type === 'choice'; const list = (f.shuffle && !o.still ? mixed(f.options) : f.options).map((x) => ({ ...x })); if (f.other) list.push({ other: true, t: W.other });
      const extra = f.other ? el('input', { type: 'text', maxlength: 200, 'aria-label': W.other, tabindex: o.still ? '-1' : null }) : null; const pics = list.some((x) => x.img);
      const rows = list.map((x) => { const input = el('input', { type: radio ? 'radio' : 'checkbox', name: id }); const tick = el('span', { class: radio ? 'fv-radio' : 'fv-check' }, input, el('i', { 'aria-hidden': 'true' }), radio ? null : svg(['M6 12.500l4 4 8-9'], 'fv-tick'));
        return { x, input, node: el('label', { class: 'fv-opt' }, tick, el('span', { class: 'fv-opt-t' }, x.other ? `${x.t}${o.lang === 'en' ? ':' : '：'}` : x.t, x.img ? el('img', { src: o.images + x.img, alt: x.t, loading: 'lazy' }) : null), x.other ? line(extra) : null) }; });
      const last = rows.at(-1); const wipe = el('button', { type: 'button', class: 'fv-b quiet fv-wipe', hidden: true, onclick: () => { api.clear(); wipe.dispatchEvent(new Event('input', { bubbles: true })); rows[0].input.focus(); } }, W.clearone);
      const box = el('div', { class: `fv-opts${pics ? ' pics' : ''}` }, rows.map((r) => r.node)); const picked = () => rows.filter((r) => r.input.checked);
      const sync = () => { wipe.hidden = !radio || f.required || !picked().length; }; box.addEventListener('change', (e) => { sync(); if (f.other && e.target === last.input && last.input.checked) extra.focus(); });
      extra?.addEventListener('input', () => { if (extra.value && !last.input.checked) { last.input.checked = true; sync(); } });
      const val = (r) => (r.x.other ? { other: extra.value.trim() } : r.x.t); const prefix = o.lang === 'en' ? 'Other: ' : '其他：';
      const api = wrap([box, radio && !o.still ? wipe : null], radio ? 'radiogroup' : 'group', { value: () => { const l = picked().map(val); return radio ? l[0] ?? '' : l; }, focus: () => (f.other && last.input.checked && !extra.value.trim() ? extra : picked()[0]?.input || rows[0].input).focus(), clear: () => { rows.forEach((r) => { r.input.checked = false; }); if (extra) extra.value = ''; sync(); },
        set: (v) => { api.clear(); for (const x of [v].flat()) { const r = rows.find((y) => !y.x.other && y.x.t === x); if (r) r.input.checked = true; else if (x && f.other) { last.input.checked = true; extra.value = String(x).startsWith(prefix) ? String(x).slice(prefix.length) : String(x); } else if (x) box.append(el('p', { class: 'fv-gone' }, String(x))); } sync(); },
        problem: () => { const l = picked(); return need(!l.length) || (f.other && last.input.checked && !extra.value.trim() ? E.other : l.length || f.rule?.op === 'min' ? (l.length ? ruleError(f.rule, l, W) : '') : ''); } });
      return api;
    }
    if (f.type === 'drop') {
      const list = f.shuffle && !o.still ? mixed(f.options) : f.options; const d = drop({ options: list.map((x) => ({ v: x.t, t: x.t })), label: f.label, placeholder: W.choose, disabled: o.still });
      return wrap(d.el, '', { value: d.value, set: (v) => { d.set(v ?? ''); if (v && d.btn.textContent !== v) d.btn.querySelector('.fv-drop-t').textContent = v; }, clear: () => d.set(''), focus: () => d.btn.focus(), problem: () => need(!d.value()) });
    }
    if (f.type === 'linear' || f.type === 'rating') {
      const low = f.type === 'linear' ? f.min : 1; const inputs = Array.from({ length: f.max - low + 1 }, (_, i) => el('input', { type: 'radio', name: id, value: low + i, 'aria-label': String(low + i) }));
      const v = () => inputs.find((x) => x.checked)?.value || ''; const stars = f.type === 'rating'; const wipe = el('button', { type: 'button', class: 'fv-b quiet fv-wipe', hidden: true, onclick: () => { api.clear(); wipe.dispatchEvent(new Event('input', { bubbles: true })); } }, W.clearone);
      const cells = inputs.map((x) => el('label', { class: 'fv-pt' }, el('span', null, x.value), stars ? el('span', { class: 'fv-star' }, x, icon(f.icon || 'star')) : el('span', { class: 'fv-radio' }, x, el('i', { 'aria-hidden': 'true' }))));
      const lit = (n) => cells.forEach((c, i) => c.classList.toggle('lit', i + low <= n)); const sync = () => { if (stars) lit(Number(v() || -1)); wipe.hidden = f.required || !v(); };
      const row = el('div', { class: `${stars ? 'fv-rate' : 'fv-scale'} n${inputs.length}` }, stars ? null : el('span', { class: 'fv-end' }, f.low), cells, stars ? null : el('span', { class: 'fv-end' }, f.high)); row.addEventListener('change', sync);
      if (stars && !o.still) { cells.forEach((c, i) => c.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') lit(i + low); })); row.addEventListener('pointerleave', sync); }
      const api = wrap([row, o.still ? null : wipe], 'radiogroup', { value: v, set: (x) => { inputs.forEach((n) => { n.checked = String(x) === n.value; }); sync(); }, clear: () => { inputs.forEach((n) => { n.checked = false; }); sync(); }, focus: () => (inputs.find((x) => x.checked) || inputs[0]).focus(), problem: () => need(!v()) });
      return api;
    }
    if (f.type === 'grid' || f.type === 'cgrid') {
      const radio = f.type === 'grid'; const rows = (f.shuffle && !o.still ? mixed(f.rows) : f.rows).map((r, i) => ({ r, inputs: f.cols.map((c) => el('input', { type: radio ? 'radio' : 'checkbox', name: `${id}r${i}`, 'aria-label': `${r}, ${c}` })) }));
      const table = el('div', { class: 'fv-grid' }, el('div', { class: 'fv-gr head', 'aria-hidden': 'true' }, el('span'), f.cols.map((c) => el('span', null, c))), rows.map((x) => el('div', { class: 'fv-gr', role: radio ? 'radiogroup' : 'group', 'aria-label': x.r }, el('span', { class: 'fv-gr-t' }, x.r), x.inputs.map((n, i) => el('label', null, el('span', { class: radio ? 'fv-radio' : 'fv-check' }, n, el('i', { 'aria-hidden': 'true' }), radio ? null : svg(['M6 12.500l4 4 8-9'], 'fv-tick')), el('b', null, f.cols[i]))))));
      table.style.setProperty('--n', f.cols.length); const on = (x) => f.cols.filter((_, i) => x.inputs[i].checked);
      return wrap(el('div', { class: 'fv-grid-w' }, table), 'group', { value: () => { const v = {}; for (const x of rows) { const l = on(x); if (l.length) v[x.r] = radio ? l[0] : l; } return Object.keys(v).length ? v : ''; }, set: (v) => rows.forEach((x) => x.inputs.forEach((n, i) => { n.checked = [v?.[x.r]].flat().includes(f.cols[i]); })), clear: () => rows.forEach((x) => x.inputs.forEach((n) => { n.checked = false; })), focus: () => (rows.find((x) => !on(x).length) || rows[0]).inputs[0].focus(),
        problem: () => { const full = rows.filter((x) => on(x).length).length; const all = rows.flatMap(on); return f.required && full < rows.length ? E.row : f.one && new Set(all).size < all.length ? E.one : ''; } });
    }
    if (f.type === 'unit' || f.type === 'post') {
      const c = orgList(f.type, { W, org: o.org, other: f.other, label: f.label, still: o.still, unit: '' }); for (const [k, v] of Object.entries(by)) c.node.setAttribute(k, v); c.node.removeAttribute('aria-label');
      return wrap(line(c.box, 'half'), '', { value: c.value, set: (v) => c.set(v), clear: () => c.set(''), focus: c.focus, moveUnit: f.type === 'post' ? c.move : null, problem: () => (c.open() ? E.other : need(!c.value())) });
    }
    if (f.type === 'rows') return rowsOf(f, o, { W, E, wrap, need });
    if (f.type === 'file') {
      let list = [], busy = Promise.resolve(); const ul = el('ul', { class: 'fv-files' }), note = el('p', { class: 'fv-hint', role: 'status' }); const n = f.max || 1;
      const input = el('input', { type: 'file', multiple: n > 1, accept: '.pdf,.jpg,.jpeg,.png,.webp,.heic,.docx,.xlsx,.pptx', class: 'fv-file-in', tabindex: '-1', 'aria-hidden': 'true' }); const add = el('button', { type: 'button', class: 'fv-b line', onclick: () => input.click(), ...by }, icon('up'), W.upload);
      const draw = () => { ul.replaceChildren(...list.map((x) => el('li', null, icon('file'), el('span', null, x.name), el('button', { type: 'button', class: 'fv-ib', 'aria-label': `${W.remove} ${x.name}`, onclick: () => { list = list.filter((y) => y !== x); draw(); add.focus(); } }, icon('x'))))); add.hidden = list.length >= n; };
      input.addEventListener('change', () => { const chosen = [...input.files]; input.value = ''; busy = busy.then(async () => { let bad = ''; for (const x of chosen) { if (list.length >= n) { bad = fill(W.x.too_many_files, { n }); break; } note.textContent = fill(W.uploading, { f: x.name }); add.disabled = true; try { const up = await readFile(x); list.push(await o.send(f.key, up)); draw(); ul.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { bad = `${x.name}：${W.x[e.message] || W.x.unavailable}`; } } add.disabled = false; note.textContent = bad || fill(W.filehint, { n }); note.classList.toggle('bad', !!bad); }); });
      note.textContent = fill(W.filehint, { n }); const shown = o.files ? o.files(f) : null;
      return wrap(shown || [ul, add, input, note], '', { value: () => list.map((x) => x.token), wait: () => busy, set: () => {}, focus: () => add.focus(), clear: () => { list = []; draw(); }, problem: () => need(!list.length) });
    }
    return wrap([]);
  }
  // A table filled in line by line. On a wide screen a table, on a phone one block per line. Several lines can be pasted from Excel.
  function rowsOf(f, o, { W, E, wrap, need }) {
    let rows = [], unit = ''; const body = el('div', { class: 'fv-rows-b' }), note = el('p', { class: 'fv-hint', role: 'status' }), max = f.max || 60; const text = (c) => ['text', 'mail'].includes(c.kind); const ownUnit = f.cols.findIndex((c) => c.kind === 'unit');
    const head = el('div', { class: 'fv-row-l head', 'aria-hidden': 'true' }, el('span'), f.cols.map((c) => el('span', null, c.t, c.r ? el('b', { class: 'fv-req' }, '*') : null)), el('span'));
    function cell(c) {
      if (text(c)) { const n = el('input', { type: 'text', maxlength: 200, inputmode: c.kind === 'mail' ? 'email' : null, autocomplete: 'off', 'aria-label': c.t }); return { c, el: n, value: () => n.value.trim(), set: (v) => { n.value = cellText(v); return true; }, focus: () => n.focus(), bad: () => !!n.value.trim() && c.kind === 'mail' && !!ruleError({ t: 'text', op: 'email' }, n.value.trim(), W) }; }
      if (c.kind === 'pick') { const n = el('select', { class: 'fv-sel', 'aria-label': c.t }, el('option', { value: '' }, W.choose), c.o.map((t) => el('option', { value: t }, t))); return { c, el: n, value: () => n.value, set: (v) => { const t = c.o.find((x) => same(x, cellText(v))); if (!t && v && o.still) n.append(el('option', { value: String(v) }, String(v))); n.value = t || (o.still ? v || '' : ''); return !v || !!t; }, focus: () => n.focus(), bad: () => false }; }
      const l = orgList(c.kind, { W, org: o.org, other: f.other, label: c.t, still: o.still, unit: c.kind === 'post' ? unit : '' }); return { c, el: l.box, value: l.value, set: l.set, focus: l.focus, move: l.move, bad: l.open };
    }
    function addRow() {
      const r = { cells: f.cols.map(cell) }; r.no = el('span', { class: 'fv-row-n' }); r.del = el('button', { type: 'button', class: 'fv-ib', onclick: () => { const i = rows.indexOf(r); rows.splice(i, 1); r.node.remove(); if (!rows.length) addRow(); tidy(); body.dispatchEvent(new Event('input', { bubbles: true })); rows[Math.min(i, rows.length - 1)].cells[0].focus(); } }, icon('x'));
      r.node = el('div', { class: 'fv-row-l', role: 'group' }, r.no, r.cells.map((x) => el('label', { class: `fv-cell k-${x.c.kind}` }, el('b', null, x.c.t, x.c.r ? el('i', { class: 'fv-req' }, '*') : null), x.el)), o.still ? null : r.del);
      if (ownUnit >= 0) r.cells[ownUnit].el.addEventListener('input', () => { const u = idOf(o.org, r.cells[ownUnit].value()); r.cells.forEach((x) => { if (x.c.kind === 'post') x.move(u); }); });
      rows.push(r); body.append(r.node); return r;
    }
    const filled = (r) => r.cells.some((x) => x.value() !== ''); const add = el('button', { type: 'button', class: 'fv-b line', onclick: () => { const r = addRow(); tidy(); r.cells[0].focus(); } }, W.addrow); const sum = el('span', { class: 'fv-rows-n' });
    function tidy() { rows.forEach((r, i) => { r.no.textContent = String(i + 1); r.node.setAttribute('aria-label', fill(W.rowno, { i: i + 1 })); r.del.setAttribute('aria-label', fill(W.rowdel, { i: i + 1 })); }); add.hidden = rows.length >= max; sum.textContent = fill(W.rowsn, { n: rows.filter(filled).length }); }
    const value = () => rows.filter(filled).map((r) => Object.fromEntries(r.cells.map((x) => [x.c.k, x.value()]).filter(([, v]) => v !== '')));
    const reset = (n) => { rows = []; body.replaceChildren(); for (let i = 0; i < n; i++) addRow(); tidy(); };
    body.addEventListener('input', tidy);
    // From Excel: tabs between the cells. A first line that is the heading of this table is left out.
    body.addEventListener('paste', (e) => {
      const raw = e.clipboardData?.getData('text') || ''; if (!/[\t\n]/.test(raw.trim())) return; const r0 = rows.findIndex((r) => r.node.contains(e.target)); if (r0 < 0) return; const c0 = rows[r0].cells.findIndex((x) => x.el.contains(e.target)); if (c0 < 0 || !text(rows[r0].cells[c0].c)) return; e.preventDefault();
      const lines = raw.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((l) => l.split('\t').map((t) => t.trim().replace(/^"(.*)"$/, '$1'))).filter((l) => l.some(Boolean)); if (same(lines[0]?.[0], f.cols[c0].t)) lines.shift(); const lost = Math.max(0, r0 + lines.length - max); let off = 0; const use = lines.slice(0, max - r0);
      use.forEach((l, i) => { const r = rows[r0 + i] || addRow(); l.slice(0, f.cols.length - c0).forEach((t, j) => { const x = r.cells[c0 + j]; const ok = x.set(t); if (x.c.kind === 'unit') r.cells.forEach((y) => { if (y.c.kind === 'post') y.move(idOf(o.org, x.value())); }); if (t && (!ok || x.bad())) off++; }); });
      tidy(); note.textContent = [fill(W.pasted, { n: use.length }), off ? fill(W.pastefix, { n: off }) : '', lost ? fill(W.pastelost, { m: max, n: lost }) : ''].join(W.pasted.endsWith('。') ? '' : ' '); body.dispatchEvent(new Event('input', { bubbles: true }));
    });
    note.textContent = W.pasteh; const grid = el('div', { class: 'fv-rows' }, head, body); grid.style.setProperty('--cols', f.cols.map((c) => ({ text: 'minmax(84px, 1fr)', mail: 'minmax(130px, 1.500fr)', pick: 'minmax(92px, .900fr)', unit: 'minmax(120px, 1.400fr)', post: 'minmax(130px, 1.600fr)' }[c.kind])).join(' ')); reset(o.still ? 1 : Math.min(3, max));
    return wrap([el('div', { class: 'fv-rows-w' }, grid), o.still ? null : el('div', { class: 'fv-rows-f' }, add, sum), o.still ? null : note], 'group', { value, focus: () => (body.querySelector('.miss input:not([hidden]), .miss select') || rows[0].cells[0]).focus(), clear: () => reset(Math.min(3, max)),
      set: (v) => { const l = Array.isArray(v) ? v : []; reset(Math.max(1, l.length)); l.forEach((x, i) => rows[i].cells.forEach((c) => c.set(x[c.c.k] ?? ''))); tidy(); }, moveUnit: ownUnit >= 0 ? null : (id) => { unit = id; rows.forEach((r) => r.cells.forEach((x) => { if (x.c.kind === 'post') x.move(id); })); },
      problem: () => { let miss = 0, mail = 0; const all = rows.filter(filled); rows.forEach((r) => r.cells.forEach((x) => { const gap = all.includes(r) && x.c.r && x.value() === '', bad = x.bad(); r.node.children[r.cells.indexOf(x) + 1].classList.toggle('miss', gap || bad); if (gap || (bad && x.c.kind !== 'mail')) miss++; else if (bad) mail++; })); return need(!all.length) || (miss ? E.rows : mail ? E.rowmail : ''); } });
  }
  // The card around it. x: a question or another block.
  function card(f, o) {
    const pic = (cls) => (f.img ? el('img', { class: cls, src: o.images + f.img, alt: f.type === 'image' ? f.label : '', loading: 'lazy' }) : null);
    if (f.type === 'note') return { f, node: el('section', { class: 'fv-card' }, f.label ? el('h3', { class: 'fv-nt' }, f.label) : null, f.help ? el('p', { class: 'fv-help' }, linked(f.help)) : null) };
    if (f.type === 'image') return { f, node: el('section', { class: 'fv-card' }, f.label ? el('h3', { class: 'fv-nt' }, f.label) : null, pic('fv-pic')) };
    if (f.type === 'video') return { f, node: el('section', { class: 'fv-card' }, f.label ? el('h3', { class: 'fv-nt' }, f.label) : null, video(f, o)) };
    const c = control(f, o); const q = el('div', { class: 'fv-t', id: `${c.id}t` }, el('span', null, f.label || (f.img ? '' : o.lang === 'en' ? 'Untitled question' : '未命名的题目')), f.required ? el('span', { class: 'fv-req', 'aria-label': W0(o).e.required }, '*') : null);
    const node = el('section', { class: 'fv-card fv-q' }, q, f.help ? el('p', { class: 'fv-help', id: `${c.id}h` }, linked(f.help)) : null, pic('fv-qpic'), c.body, c.err);
    if (o.still) node.querySelectorAll('input,textarea,button,select').forEach((n) => { n.disabled = true; });
    return { f, node, ...c, mark(t) { c.err.replaceChildren(...(t ? [icon('warn'), el('span', null, t)] : [])); c.err.hidden = !t; node.classList.toggle('bad', !!t); node.querySelectorAll('input,textarea,.fv-drop-b').forEach((n) => (t ? n.setAttribute('aria-invalid', 'true') : n.removeAttribute('aria-invalid'))); } };
  }
  const W0 = (o) => o.W;
  function videoOf(url) {
    const s = String(url || '').trim(); let m = s.match(/^https:\/\/(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)([\w-]{11})/) || s.match(/^https:\/\/youtu\.be\/([\w-]{11})/); if (m) return { site: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1` };
    m = s.match(/^https:\/\/(?:www\.|m\.)?bilibili\.com\/video\/(BV[0-9A-Za-z]{10})/); return m ? { site: 'Bilibili', src: `https://player.bilibili.com/player.html?bvid=${m[1]}&autoplay=1` } : null;
  }
  // Nothing is loaded from the video's site before somebody asks for it.
  function video(f, o) {
    const v = videoOf(f.url); if (!v) return el('p', { class: 'fv-gone' }, f.url || '');
    const box = el('div', { class: 'fv-video' }); const b = el('button', { type: 'button', disabled: o.still, onclick: () => box.replaceChildren(el('iframe', { src: v.src, title: f.label || v.site, allow: 'autoplay; fullscreen; encrypted-media', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' })) }, el('span', { class: 'fv-play' }, icon('play')), el('b', null, `${o.W.play} · ${v.site}`), el('small', null, fill(o.W.playfrom, { s: v.site }))); box.append(b); return box;
  }

  // ---- a whole form
  const notice = (t, p, ...more) => el('section', { class: 'fv-card fv-top' }, el('h1', { class: 'fv-h' }, t), p ? el('p', { class: 'fv-help' }, p) : null, ...more);
  const foot = (W, home) => el('footer', { class: 'fv-foot' }, el('p', null, W.secret), el('p', null, el('a', { href: home ? '/' : '/zh-cn/' }, el('img', { src: '/img/awdpi-mark.png', alt: '', width: 20, height: 20 }), W.made), ' · ', el('a', { href: home ? '/get-help/' : '/zh-cn/get-help/' }, W.help), ' · ', el('a', { href: '/uk/privacy/' }, W.privacy)));
  // root: an empty element. form: what `open` answered. post(op, body) → the answer, or { error, fields }. preview: nothing is sent.
  function mount(root, { form, post, preview = false, code = '' }) {
    const lang = form.lang === 'en' ? 'en' : 'zh', W = WORDS[lang]; root.replaceChildren(); root.className = 'fv'; root.lang = lang === 'en' ? 'en' : 'zh-CN'; root.setAttribute('translate', 'no'); paint(root, form.theme || { c: '#c4401c', bg: 0 }); document.title = `${form.name || (lang === 'en' ? 'Form' : '表单')} | AWDPI`;
    const col = el('div', { class: `fv-col${(form.items || []).some((f) => f.type === 'rows') ? ' wide' : ''}` }); root.append(col); const src = coverSrc(form.theme, form.images); const cover = () => (src ? el('div', { class: 'fv-cover' }, el('img', { src, alt: '' })) : null); const put = (...n) => col.replaceChildren(...n.flat().filter(Boolean));
    if (['signin', 'denied', 'answered', 'closed', 'full'].includes(form.state)) {
      const go = form.state === 'signin' ? el('a', { class: 'fv-b fill', href: `/desk/#/fill/${code}${preview ? '/preview' : ''}` }, W.signin) : null;
      return put(cover(), notice(form.name || W[`${form.state}t`], form.name ? el('b', null, W[`${form.state}t`]) : W[`${form.state}p`], form.name ? el('p', { class: 'fv-help' }, W[`${form.state}p`]) : null, go ? el('p', { class: 'fv-go' }, go) : null), foot(W, lang === 'en'));
    }
    const o = { W, lang, images: form.images, org: form.org, send: async (key, up) => { if (preview) return { token: 'preview', name: up.name }; const r = await post('file', { key, ...up }); if (r.error) throw new Error(r.error); return r; } };
    let rid = newId(), pages, cards, trail, at, touched = false;
    const status = el('p', { class: 'fv-status', role: 'status', 'aria-live': 'polite' }); const say = (t, bad) => { status.textContent = t || ''; status.classList.toggle('bad', !!bad); };
    // The first question for a unit decides which positions the others offer.
    const lead = form.items.find((x) => x.type === 'unit'); const follow = () => { const id = lead ? idOf(form.org, cards.get(lead.key).value()) : ''; for (const c of cards.values()) c.moveUnit?.(id); };
    const start = () => { pages = pagesOf(form.items, form.after); if (form.set?.shuffle) for (const p of pages) { const qs = mixed(p.items.filter((x) => !['note', 'image', 'video'].includes(x.type))); p.items = p.items.map((x) => (['note', 'image', 'video'].includes(x.type) ? x : qs.shift())); }
      cards = new Map(form.items.filter((x) => x.type !== 'section').map((x) => [x.key, card(x, o)])); trail = []; at = 0; touched = false; for (const c of cards.values()) c.node.addEventListener('input', () => { touched = true; if (c.err && !c.err.hidden) c.mark(c.problem()); if (c.f.branch) buttons(); if (c.f === lead) follow(); });
      follow(); };
    const valueOf = (k) => cards.get(k)?.value?.(); const list = () => pages[at].items.map((x) => cards.get(x.key));
    const bar = el('div', { class: 'fv-nav' }); const next = el('button', { type: 'button', class: 'fv-b fill', onclick: () => forward() });
    function buttons() { const last = nextPage(pages, at, valueOf) === -1; next.textContent = last ? W.submit : W.next; next.dataset.last = last ? '1' : ''; const many = pages.length > 1;
      bar.replaceChildren(...[el('div', { class: 'fv-btns' }, trail.length ? textBtn(W.back, () => { at = trail.pop(); draw(-1); }, 'soft') : null, next), many && form.set?.progress ? el('div', { class: 'fv-prog' }, el('div', { class: 'fv-prog-b', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': pages.length, 'aria-valuenow': at + 1, 'aria-label': fill(W.page, { i: at + 1, n: pages.length }) }, el('i')), el('span', null, fill(W.page, { i: at + 1, n: pages.length }))) : null, textBtn(W.clear, wipe, 'quiet')].filter(Boolean)); const i = bar.querySelector('.fv-prog-b i'); if (i) i.style.width = `${((at + 1) / pages.length) * 100}%`; }
    function draw(dir) {
      const p = pages[at], s = p.section; const head = el('section', { class: `fv-card fv-top${s ? ' more' : ''}` }, el('h1', { class: 'fv-h' }, form.name), s ? null : form.intro ? el('p', { class: 'fv-help' }, linked(form.intro)) : null, s || !form.closeOn ? null : el('p', { class: 'fv-due' }, fill(W.due, { d: form.closeOn })),
        form.you ? el('div', { class: 'fv-row' }, el('span', null, fill(W.you, { n: form.you.name, e: form.you.email })), el('small', null, form.set?.who ? W.youseen : W.younot)) : null, preview ? el('div', { class: 'fv-row note' }, W.preview) : null, p.items.some((x) => x.required) ? el('div', { class: 'fv-row req' }, W.required) : null);
      const sec = s && (s.label || s.help) ? el('section', { class: 'fv-card fv-sec' }, el('h2', null, s.label || ''), s.help ? el('p', { class: 'fv-help' }, linked(s.help)) : null) : null;
      const box = el('div', { class: `fv-page${dir ? (dir > 0 ? ' fwd' : ' bwd') : ''}` }, sec, list().map((c) => c.node)); say(''); buttons(); const k = form.keep === 1 ? W.month : fill(W.months, { n: form.keep });
      const data = nextPage(pages, at, valueOf) === -1 || pages.length === 1 ? el('p', { class: 'fv-data' }, fill(W.data, { p: String(form.purpose || '').replace(/[。.]\s*$/, ''), u: form.unit ? fill(W.unit, { u: form.unit }) : '', w: form.table ? W.ukjp : W.uk, k }), el('a', { href: 'mailto:contact@awdpi.org' }, 'contact@awdpi.org'), W.dataend) : null;
      put(cover(), head, box, el('div', { class: 'fv-end-row' }, bar, status, trap, data), foot(W, lang === 'en')); if (dir) window.scrollTo({ top: 0 }); for (const c of list()) c.node.querySelectorAll('textarea').forEach((t) => t.fit?.());
    }
    const trap = el('label', { class: 'fv-trap', 'aria-hidden': 'true' }, 'Website ', el('input', { name: 'website', tabindex: '-1', autocomplete: 'off' })); // people do not see it; programs fill it in
    function wipe() { const d = dialog({ title: W.cleart, body: el('p', null, W.clearp), actions: [textBtn(W.cancel, () => d.shut()), textBtn(W.clear, () => { d.shut(); start(); draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); })] }); paint(d, form.theme); }
    async function forward() {
      if (next.disabled) return; next.disabled = true; await Promise.all(list().map((c) => c.wait?.())); next.disabled = false;
      let first = null; for (const c of list()) if (c.problem) { const t = c.problem(); c.mark(t); if (t) first ||= c; } if (first) { first.node.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => first.focus(), 250); return; }
      const j = nextPage(pages, at, valueOf); if (j !== -1) { trail.push(at); at = j; draw(1); col.querySelector('h1,h2')?.setAttribute('tabindex', '-1'); return; }
      const seen = [...trail, at].flatMap((i) => pages[i].items); if (preview) return finish({ done: form.done }, true);
      next.disabled = true; next.classList.add('busy'); say(W.sending); const values = Object.fromEntries(seen.map((x) => [x.key, valueOf(x.key)]).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
      const r = await post('submit', { rid, values, table: !!form.table, website: trap.querySelector('input').value }); next.disabled = false; next.classList.remove('busy');
      if (r.error) { say(W.x[r.error] || W.x.unavailable, true); const bad = (r.fields || []).map((x) => cards.get(x)).filter((c) => c?.mark); for (const c of bad) c.mark(r.error === 'file_gone' ? W.x.file_gone : c.problem() || W.e.option); bad[0]?.node.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      finish(r);
    }
    function finish(r, mock) { touched = false; put(cover(), notice(form.name, null, el('p', { class: 'fv-help' }, linked(r.done || W.done)), r.no ? el('p', { class: 'fv-help' }, fill(W.ref, { n: r.no })) : null, mock ? el('div', { class: 'fv-row note' }, W.previewed) : null, form.set?.again || mock ? el('p', { class: 'fv-go' }, el('a', { href: '#', onclick: (e) => { e.preventDefault(); rid = newId(); start(); draw(); window.scrollTo({ top: 0 }); } }, W.again)) : null), foot(W, lang === 'en')); window.scrollTo({ top: 0 }); col.querySelector('h1').setAttribute('tabindex', '-1'); col.querySelector('h1').focus({ preventScroll: true }); }
    const guard = (e) => { if (touched && !preview && root.isConnected) e.preventDefault(); }; window.addEventListener('beforeunload', guard); start(); draw(); return undefined;
  }
  const newId = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(15)))).replace(/\+/g, '-').replace(/\//g, '_');
  // Many people at the same moment: what was turned away for now is sent again a few times. The same id goes along, so an
  // answer that did arrive is not kept twice.
  const patient = (post) => async (op, body) => { for (let i = 0; ; i++) { const r = await post(op, body); if (!['busy', 'unavailable', 'network'].includes(r.error) || i >= 3) return r; await new Promise((ok) => setTimeout(ok, 1200 * 2 ** i * (0.7 + Math.random() * 0.6))); } };
  const message = (root, lang, t, p) => { const W = WORDS[lang]; root.className = 'fv'; root.lang = lang === 'en' ? 'en' : 'zh-CN'; paint(root, { c: '#c4401c', bg: 0 }); root.replaceChildren(el('div', { class: 'fv-col' }, notice(t, p), foot(W, lang === 'en'))); };
  return { WORDS, COVERS, FONT, el, svg, icon, linked, drop, dialog, line, grow, textBtn, tints, mix, deep, ratio, paint, coverSrc, readFile, dataOf, videoOf, pagesOf, nextPage, control, card, mount, patient, message, fill };
})();

// awdpi.org/form/ (both languages: the form's own language decides)
(() => {
  const root = document.querySelector('[data-form-page]'); if (!root) return; const F = window.AWDPIForm;
  const here = document.documentElement.lang.startsWith('zh') ? 'zh' : 'en'; const q = new URLSearchParams(location.search), code = q.get('f') || '', preview = q.get('preview') === '1'; const W = F.WORDS[here];
  const post = F.patient(async (op, body) => {
    let r; try { r = await fetch(`${root.dataset.endpoint.replace(/\/$/, '')}/v1/form/${op}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, ...body }) }); } catch { return { error: 'network' }; }
    const j = await r.json().catch(() => ({})); return r.ok ? j : { error: j.error || (r.status === 429 ? 'busy' : 'unavailable'), fields: j.fields };
  });
  (async () => {
    if (!/^[\w-]{16}$/.test(code)) return F.message(root, here, W.errt, W.x.link_invalid);
    const r = await post('open', { preview }); if (r.error) return F.message(root, here, W.errt, r.error === 'network' ? W.x.network.split(/。|\. /)[0] : W.x[r.error] || W.x.link_invalid);
    document.documentElement.lang = r.form.lang === 'en' ? 'en' : 'zh-CN'; F.mount(root, { form: r.form, post, preview: preview || r.form.state === 'preview', code });
  })();
})();
