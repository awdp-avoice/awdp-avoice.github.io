// Global Sexual Violence Clock. The number is the year's estimate spread evenly over the year (UTC); nothing is loaded or sent.
(() => {
  const src = document.getElementById('ck-data'); if (!src) return;
  const years = JSON.parse(src.textContent);
  const keys = Object.keys(years).sort();
  const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const counts = document.querySelectorAll('[data-ck-count]');
  let shown = null;

  // "How big this number is". The daily and per-breath figures are averages over the whole year. The country and the
  // listening time follow the running number; from January to June, while that is still small, they use last year's
  // full estimate and the note under the cards says so.
  const cmp = document.querySelector('[data-ck-compare]');
  const W = cmp && JSON.parse(document.getElementById('ck-world').textContent);
  const put = (k, v) => cmp.querySelectorAll(`[data-cx="${k}"]`).forEach(el => { if (el.textContent !== v) el.textContent = v; });
  const compare = (y, d, n, part, len) => {
    const day = d.total / (len / 864e5);
    put('oneIn', d.text.oneIn);
    put('day', W.zh ? Math.round(day / 1e4) + ' 万' : fmt.format(Math.round(day / 1e4) * 1e4));
    put('stadiums', String(Math.round(day / W.seats)));
    put('breath', String(Math.round(d.total / (len / 4000)))); // one breath: about 4 seconds
    const full = part < 0.5 && !!years[y - 1];
    if (full) { y -= 1; n = years[y].total; }
    const [k, women] = Object.entries(W.pop[y] || W.pop[keys[keys.length - 1]]).filter(c => c[1] < n).sort((a, b) => b[1] - a[1])[0];
    put('country', W.names[k]);
    put('countryN', W.zh ? (women >= 1e8 ? (women / 1e8).toFixed(2) + ' 亿' : fmt.format(Math.round(women / 1e4)) + ' 万') : Math.round(women / 1e6) + ' million');
    const days = Math.floor(n / 1440); const yrs = Math.floor(days / 365.25); const rest = Math.floor(days - yrs * 365.25);
    put('listen', W.zh ? `${yrs} 年 ${rest} 天` : `${yrs} years and ${rest} day${rest === 1 ? '' : 's'}`);
    put('year', String(y));
    cmp.querySelectorAll('[data-cx-basis]').forEach(el => { el.hidden = (el.dataset.cxBasis === 'full') !== full; });
    cmp.hidden = false;
  };
  const opened = Date.now(); const since = document.querySelector('[data-ck-since]');

  const tick = () => {
    const now = Date.now(); const y = new Date(now).getUTCFullYear();
    const d = years[y] || years[y < +keys[0] ? keys[0] : keys[keys.length - 1]];
    if (shown !== y) { // also at midnight on 1 January while the page is open
      shown = y;
      document.querySelectorAll('[data-ck]').forEach(el => { const v = d.text[el.dataset.ck]; if (v != null && el.textContent !== v) el.textContent = v; });
    }
    const start = Date.UTC(y, 0, 1); const part = (now - start) / (Date.UTC(y + 1, 0, 1) - start); const raw = d.total * part;
    const n = fmt.format(Math.floor(raw));
    if (cmp) compare(y, d, raw, part, Date.UTC(y + 1, 0, 1) - start);
    if (since) { since.hidden = false; since.querySelector('b').textContent = fmt.format(Math.floor(d.total * (now - opened) / (Date.UTC(y + 1, 0, 1) - start))); }
    counts.forEach(el => { el.textContent = n; el.classList.add('is-on'); });
  };
  tick();
  if (counts.length) setInterval(() => { if (!document.hidden) tick(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 1000 : 200);

  // map and table: pointing at a region marks it in both
  document.querySelectorAll('[data-ck-regions]').forEach(box => {
    const mark = id => {
      box.classList.toggle('is-hl', !!id);
      box.querySelectorAll('[data-region]').forEach(el => el.classList.toggle('is-on', el.dataset.region === id));
    };
    box.querySelectorAll('[data-region]').forEach(el => {
      el.addEventListener('pointerenter', () => mark(el.dataset.region));
      el.addEventListener('pointerleave', () => mark(null));
    });
  });

  // method page: a wide formula shrinks to its column before it has to scroll
  const boxes = document.querySelectorAll('.ck-tex'); if (!boxes.length) return;
  const fit = () => boxes.forEach(box => {
    box.style.fontSize = '';
    const inner = box.querySelector('.katex-display > .katex'); if (!inner) return;
    const cs = getComputedStyle(box); const room = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (inner.scrollWidth > room + 1) box.style.fontSize = Math.max(10, Math.floor(parseFloat(cs.fontSize) * room / inner.scrollWidth * 0.98)) + 'px';
  });
  fit(); addEventListener('resize', fit); if (document.fonts) document.fonts.ready.then(fit);
})();
