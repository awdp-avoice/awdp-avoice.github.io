// AWDPI website — shared behaviour. No tracking. Nothing leaves the browser except chat messages the visitor sends
// to the Avoice assistant (see "Avoice chat" at the end).
const STILL = /[?&]still\b/.test(location.search); // screenshot mode: no scroll animations
if (!STILL) document.documentElement.classList.add('js');

// Quick exit: the button, or Esc pressed twice within a second, replaces this page with Google.
(() => {
  const leave = () => { try { document.body.style.visibility = 'hidden'; } catch (e) {} location.replace('https://www.google.com/'); };
  document.querySelectorAll('[data-quick-exit]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); leave(); }));
  let last = 0;
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const now = Date.now();
    if (now - last < 1000) leave();
    last = now;
  });
})();

// The visitor's country, guessed from the device's time zone (nothing is sent anywhere). '' when unsure.
const guessCountry = () => {
  const zones = { 'Europe/Brussels': 'be', 'Europe/London': 'uk', 'Europe/Paris': 'fr', 'Europe/Berlin': 'de', 'Europe/Amsterdam': 'nl' };
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  return zones[tz] || (tz.startsWith('Australia/') ? 'au' : /^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit)|^Pacific\/Honolulu/.test(tz) ? 'us' : '');
};

// Donate: mark the country the visitor is probably giving from.
(() => {
  const g = guessCountry(); if (!g) return;
  const row = document.querySelector(`.dpick__c[data-country="${g}"]`);
  if (row) row.classList.add('is-guess');
})();

// Sticky header gets a soft shadow once the page has scrolled.
(() => {
  const head = document.querySelector('.site');
  if (!head) return;
  const set = () => head.classList.toggle('is-stuck', scrollY > 8);
  addEventListener('scroll', set, { passive: true }); set();
})();
// Height of the header part that stays on screen (on a phone the logo row scrolls away).
const headStuck = () => { const h = document.querySelector('.site'); return h ? h.offsetHeight + (parseFloat(getComputedStyle(h).top) || 0) : 0; };

// Page opening. Home: the line under the headline cycles through the key facts, letter by letter, every few seconds;
// the values band runs by itself (CSS). Both stop while the hero is off screen or the tab is hidden, and the pause button stops them.
// Inner pages: the picture leans slightly away from the mouse.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const art = document.querySelector('[data-art]');
  if (art) {
    const items = [...art.querySelectorAll('.rot__item')];
    const tog = art.querySelector('[data-art-toggle]');
    let cur = 0, onScreen = true;
    // The keyword bar pauses while the mouse is on it (CSS), and a click or tap anywhere on it stops or restarts it.
    // The button itself is hidden until a keyboard user tabs to it.
    const bar = art.querySelector('.ticker');
    const flip = () => {
      const p = art.classList.toggle('is-paused');
      tog.setAttribute('aria-pressed', String(p));
      tog.setAttribute('aria-label', p ? tog.dataset.labelPlay : tog.dataset.labelPause);
      if (bar) bar.title = p ? tog.dataset.labelPlay : tog.dataset.labelPause;
    };
    tog.addEventListener('click', flip);
    if (bar) {
      bar.title = tog.dataset.labelPause;
      bar.addEventListener('click', e => { if (!e.target.closest('[data-art-toggle]')) flip(); });
    }
    // the values band moves at the same reading speed (about 36px a second) whatever its length or language
    const track = art.querySelector('[data-ticker]');
    const pace = () => { if (track) track.style.setProperty('--dur', (track.scrollWidth / 2 / 36).toFixed(1) + 's'); };
    pace(); if (document.fonts) document.fonts.ready.then(pace);
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; art.classList.toggle('is-held', !onScreen); }).observe(art);
    if (!STILL && !reduce && items.length > 1) {
      setInterval(() => {
        if (!onScreen || document.hidden || art.classList.contains('is-paused')) return;
        const out = items[cur]; cur = (cur + 1) % items.length;
        out.classList.replace('is-on', 'is-off');
        setTimeout(() => out.classList.remove('is-off'), 1000);
        items[cur].classList.add('is-on');
      }, 3400);
    }
  }
  if (STILL || reduce || !matchMedia('(pointer: fine)').matches) return;
  // program cards: a soft light follows the pointer across the card
  document.querySelectorAll('[data-spot]').forEach(card => card.addEventListener('pointermove', e => {
    const r = card.getBoundingClientRect();
    card.style.setProperty('--sx', (e.clientX - r.left).toFixed(0) + 'px');
    card.style.setProperty('--sy', (e.clientY - r.top).toFixed(0) + 'px');
  }));
  document.querySelectorAll('[data-parallax]').forEach(sec => {
    sec.addEventListener('pointermove', e => {
      const r = sec.getBoundingClientRect();
      sec.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(3));
      sec.style.setProperty('--my', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(3));
    });
    sec.addEventListener('pointerleave', () => { sec.style.setProperty('--mx', 0); sec.style.setProperty('--my', 0); });
  });
})();

// Reveal, bar charts and number count-up when a block scrolls into view.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const count = el => {
    const raw = el.dataset.count; const end = parseFloat(raw.replace(/,/g, ''));
    const fmt = n => (raw.includes(',') ? Math.round(n).toLocaleString('en-US') : String(Math.round(n)));
    if (reduce || !isFinite(end)) return;
    const t0 = performance.now(); const dur = 1200;
    const tick = t => { const p = Math.min(1, (t - t0) / dur); el.firstChild.nodeValue = fmt(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); };
    el.firstChild.nodeValue = fmt(0); requestAnimationFrame(tick);
  };
  const els = document.querySelectorAll('[data-reveal], [data-chart]');
  if (STILL) { els.forEach(el => el.classList.add('is-in')); return; }
  if (!('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('is-in')); return; }
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('is-in');
    e.target.querySelectorAll('[data-count]').forEach(count);
    io.unobserve(e.target);
  }), { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  els.forEach(el => io.observe(el));
})();

// Filter chips (research table, stories grid, list of all articles).
// A list with data-explicit-all shows under "All" only the items tagged "all" (the stories grid: the newest articles).
// A button's data-more / data-more-label update the list's "see all" link (data-more-link).
// In the list of all articles (data-arc), years without a match are hidden, and #cat-<id> in the address picks a filter.
(() => {
  document.querySelectorAll('[data-filters]').forEach(bar => {
    const list = document.getElementById(bar.dataset.filters);
    if (!list) return;
    const items = [...list.querySelectorAll('[data-tags]')];
    const explicitAll = list.hasAttribute('data-explicit-all');
    const more = list.parentElement.querySelector('[data-more-link]');
    const pick = b => {
      bar.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      const f = b.dataset.filter;
      items.forEach(it => { const t = it.dataset.tags.split(' '); it.hidden = !(t.includes(f) || (f === 'all' && !explicitAll)); });
      if (more && b.dataset.more) { more.href = b.dataset.more; more.firstChild.textContent = b.dataset.moreLabel + ' '; }
      if (list.hasAttribute('data-arc')) {
        list.querySelectorAll('.arc').forEach(sec => {
          const n = sec.querySelectorAll('[data-tags]:not([hidden])').length;
          sec.hidden = !n;
          const y = document.querySelector(`.arc__year[href="#${sec.id}"]`);
          if (y) { y.hidden = !n; y.querySelector('em').textContent = n; }
        });
        history.replaceState(null, '', f === 'all' ? location.pathname : `#cat-${f}`);
      }
      const live = document.getElementById(bar.dataset.filters + '-count');
      if (live) { const n = items.filter(i => !i.hidden).length; live.textContent = document.documentElement.lang.startsWith('zh') ? `显示 ${n} 项` : n + ' shown'; }
    };
    bar.addEventListener('click', e => { const b = e.target.closest('button'); if (b) pick(b); });
    const m = location.hash.match(/^#cat-([a-z]+)$/);
    const start = m && bar.querySelector(`[data-filter="${m[1]}"]`);
    if (start && list.hasAttribute('data-arc')) pick(start);
  });
})();

// Find help by country: a tile per country. The time-zone guess runs only in this browser; nothing is sent.
(() => {
  const box = document.querySelector('[data-finder]'); if (!box) return;
  const tiles = [...box.querySelectorAll('[data-help-k]')], panels = [...box.querySelectorAll('[data-help]')];
  const show = v => {
    panels.forEach(p => { p.hidden = p.dataset.help !== v; });
    tiles.forEach(t => t.setAttribute('aria-pressed', String(t.dataset.helpK === v)));
  };
  const out = box.querySelector('.finder2__out'), narrow = matchMedia('(max-width: 1023px)');
  tiles.forEach(t => t.addEventListener('click', () => {
    show(t.dataset.helpK);
    // On a phone the numbers sit below the tiles: bring them into view.
    if (out && narrow.matches && out.getBoundingClientRect().top > innerHeight * 0.55) {
      out.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
  }));
  const guess = guessCountry();
  if (guess) show(guess);
})();

// Support us: the contact form posts to the awdpi-contact-form API (AWS eu-north-1), which e-mails the message to
// AWDPI with SES and keeps no copy. "website" is a honeypot that people never see.
(() => {
  const f = document.querySelector('[data-contact-form]'); if (!f) return;
  const status = f.querySelector('[data-form-status]'), btn = f.querySelector('button[type="submit"]'), d = f.dataset;
  const say = (text, kind) => { status.textContent = text; status.dataset.kind = kind || ''; };
  f.addEventListener('submit', async e => {
    e.preventDefault();
    if (f.classList.contains('is-sending')) return;
    const v = name => (f.elements[name] ? f.elements[name].value : '');
    f.classList.add('is-sending'); btn.disabled = true; say(d.msgSending);
    try {
      const r = await fetch(d.endpoint, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ first: v('first'), last: v('last'), email: v('email'), message: v('message'), website: v('website'), lang: d.lang }),
      });
      if (r.ok) { f.reset(); say(d.msgOk, 'ok'); }
      else say(r.status === 429 ? d.msgRate : d.msgErr, 'err');
    } catch (err) { say(d.msgErr, 'err'); }
    f.classList.remove('is-sending'); btn.disabled = false;
  });
})();

// Map: pointing at an office lights up its pin (and the reverse). While on screen and untouched, it walks through the offices.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-map]').forEach(map => {
    const rows = [...map.querySelectorAll('[data-office]')], pins = [...map.querySelectorAll('[data-pin]')];
    let auto = null, n = 0, touched = false;
    const set = key => {
      map.classList.toggle('has-active', !!key);
      rows.forEach(r => { const on = r.dataset.office === key; r.classList.toggle('is-active', on); r.setAttribute('aria-pressed', String(on)); });
      pins.forEach(p => p.classList.toggle('is-active', p.dataset.pin === key));
    };
    const stop = () => { clearInterval(auto); auto = null; };
    const pick = key => { touched = true; stop(); set(key); };
    [...rows, ...pins].forEach(el => {
      const key = el.dataset.office || el.dataset.pin;
      ['mouseenter', 'focus', 'click'].forEach(ev => el.addEventListener(ev, () => pick(key)));
    });
    map.addEventListener('mouseleave', () => { if (touched) set(null); });
    if (STILL || reduce || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !auto && !touched) auto = setInterval(() => { if (!document.hidden) set(rows[n++ % rows.length].dataset.office); }, 2200);
      else if (!e.isIntersecting) { stop(); if (!touched) set(null); }
    }, { threshold: .4 }).observe(map);
  });
})();

// History timeline: click a year or use the arrows. It plays through on its own while on screen; the pause button stops it.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-tline]').forEach(tl => {
    const steps = [...tl.querySelectorAll('[data-step]')], panels = [...tl.querySelectorAll('.tpanel')];
    const play = tl.querySelector('[data-play]');
    let cur = 0, timer = null, onScreen = false;
    const show = (i, focus) => {
      cur = (i + steps.length) % steps.length;
      steps.forEach((s, k) => { s.setAttribute('aria-selected', String(k === cur)); s.tabIndex = k === cur ? 0 : -1; });
      panels.forEach((p, k) => { p.hidden = k !== cur; });
      tl.style.setProperty('--p', cur / (steps.length - 1));
      if (focus) steps[cur].focus();
    };
    const setPlay = on => {
      clearInterval(timer); timer = on ? setInterval(() => { if (onScreen && !document.hidden) show(cur + 1); }, 5500) : null;
      tl.classList.toggle('is-playing', !!on);
      if (play) { play.setAttribute('aria-pressed', String(!!on)); play.setAttribute('aria-label', on ? play.dataset.labelPause : play.dataset.labelPlay); }
    };
    const user = i => { setPlay(false); show(i); };
    steps.forEach((s, k) => {
      s.addEventListener('click', () => user(k));
      s.addEventListener('keydown', e => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { e.preventDefault(); setPlay(false); show(cur + d, true); }
      });
    });
    const prev = tl.querySelector('[data-prev]'), next = tl.querySelector('[data-next]');
    if (prev) prev.addEventListener('click', () => user(cur - 1));
    if (next) next.addEventListener('click', () => user(cur + 1));
    if (play) play.addEventListener('click', () => setPlay(!timer));
    show(0);
    if (STILL || reduce) return;
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }, { threshold: .35 }).observe(tl);
    else onScreen = true;
    setPlay(true);
  });
})();

// Focus areas: one tab per program. Without this script the four programs simply show one after another.
(() => {
  document.querySelectorAll('[data-tabs]').forEach(box => {
    const tabs = [...box.querySelectorAll('[data-tab]')], panels = [...box.querySelectorAll('[data-panel]')];
    if (!tabs.length) return;
    const show = (key, focus) => {
      tabs.forEach(t => { const on = t.dataset.tab === key; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
      panels.forEach(p => p.classList.toggle('is-on', p.dataset.panel === key));
    };
    box.classList.add('px--tabs');
    const fromHash = tabs.find(t => '#' + t.dataset.tab === location.hash);
    show((fromHash || tabs[0]).dataset.tab);
    // opened from a link such as focus-areas.html#spaces: after the browser's own jump, show the tabs and the program together
    if (fromHash) addEventListener('load', () => setTimeout(() => scrollTo({ top: box.getBoundingClientRect().top + scrollY - headStuck() - 8 }), 0));
    const toTop = () => { const top = box.getBoundingClientRect().top + scrollY - headStuck() - 12; if (scrollY > top + 40) scrollTo({ top, behavior: 'smooth' }); };
    document.querySelectorAll('[data-tab-link]').forEach(a => a.addEventListener('click', e => {
      const key = a.dataset.tabLink;
      if (!tabs.some(t => t.dataset.tab === key)) return;
      e.preventDefault(); show(key); history.replaceState(null, '', '#' + key);
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      scrollTo({ top: box.getBoundingClientRect().top + scrollY - headStuck() - 8, behavior: calm ? 'auto' : 'smooth' });
    }));
    tabs.forEach((t, i) => {
      t.addEventListener('click', e => { e.preventDefault(); show(t.dataset.tab); history.replaceState(null, '', '#' + t.dataset.tab); toTop(); });
      t.addEventListener('keydown', e => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        e.preventDefault(); const nx = tabs[(i + d + tabs.length) % tabs.length]; show(nx.dataset.tab, true);
      });
    });
  });
})();

// Stories opening: the two columns of pictures drift slowly. One button pauses them;
// they also hold while the pointer is on them and while the opening is off screen.
(() => {
  document.querySelectorAll('[data-pausable]').forEach(box => {
    const btn = box.querySelector('[data-pause]');
    if (btn) btn.addEventListener('click', () => {
      const paused = box.classList.toggle('is-paused');
      btn.setAttribute('aria-pressed', String(paused));
      btn.setAttribute('aria-label', paused ? btn.dataset.labelPlay : btn.dataset.labelPause);
    });
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => box.classList.toggle('is-held', !e.isIntersecting)).observe(box);
  });
})();

// About opening: the end of the sentence builds up one word at a time (society, then work, culture, education), so the
// whole list stays readable and is never wiped word by word. The full list shows first, holds, then builds up again.
// It waits while off screen. Screen readers get the full list once (a hidden copy).
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-typer]').forEach(el => {
    const words = el.dataset.typer.split('|'), w = el.querySelector('.typer__w'), sep = el.dataset.typerSep || '、';
    if (STILL || reduce || words.length < 2 || !w) return;
    const full = w.textContent;
    // Each step is the text so far: "社会", "社会、经济", …, and the last step is the full list as written ("…教育等").
    const steps = words.map((_, i) => i === words.length - 1 ? full : words.slice(0, i + 1).join(sep));
    let onScreen = true;
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(el);
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const tick = async ms => { await sleep(ms); while (!onScreen || document.hidden) await sleep(400); };
    (async () => {
      await sleep(3200);
      for (;;) {
        el.classList.add('is-typing');
        let t = w.textContent;
        while (t.length) { t = t.slice(0, -1); w.textContent = t; await tick(12); }
        await tick(260);
        for (const step of steps) {
          for (let k = w.textContent.length + 1; k <= step.length; k++) { w.textContent = step.slice(0, k); await tick(70); }
          await tick(520);
        }
        el.classList.remove('is-typing');
        await tick(5200);
      }
    })();
  });
})();

// Focus areas opening: the sentence finishes itself with each program in turn, and the arched picture changes with it.
// Each bar fills while its line shows; when it is full the next one starts. A bar can also be picked.
// The bars stop filling while the opening is off screen, and nothing turns by itself with reduced motion.
(() => {
  document.querySelectorAll('[data-cycle]').forEach(box => {
    const items = [...box.querySelectorAll('.say__box .rot__item')], imgs = [...box.querySelectorAll('.ph-fx__art img')], bars = [...box.querySelectorAll('[data-cyc]')];
    if (items.length < 2) return;
    const colours = items.map(it => [...it.classList].find(c => c.startsWith('c-')));
    let cur = 0;
    const go = n => {
      if (n !== cur) {
        const out = items[cur];
        out.classList.remove('is-on'); out.classList.add('is-off');
        setTimeout(() => out.classList.remove('is-off'), 900);
        items[n].classList.add('is-on');
        imgs.forEach((im, k) => im.classList.toggle('is-on', k === n));
        box.classList.remove(colours[cur]); box.classList.add(colours[n]);
      }
      cur = n;
      bars.forEach(b => b.setAttribute('aria-pressed', 'false'));
      void box.offsetWidth;  // restart the bar's fill
      bars[cur].setAttribute('aria-pressed', 'true');
    };
    bars.forEach((b, k) => {
      b.addEventListener('click', () => go(k));
      b.addEventListener('animationend', () => { if (k === cur) go((cur + 1) % items.length); });
    });
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => box.classList.toggle('is-held', !e.isIntersecting)).observe(box);
  });
})();

// Research opening: the line flips through the places the reports cover, about every three seconds, and that
// report's cover steps forward in the fan. Pointing at a cover picks it (and holds the turning while the pointer
// stays on the covers). Nothing turns by itself off screen or with reduced motion.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-flip]').forEach(box => {
    const items = [...box.querySelectorAll('.flip__box .rot__item')], covers = [...box.querySelectorAll('.cover')], fan = box.querySelector('.covers');
    if (items.length < 2) return;
    let cur = 0, onScreen = true, over = false;
    const go = n => {
      if (n === cur) return;
      const out = items[cur];
      out.classList.remove('is-on'); out.classList.add('is-off');
      setTimeout(() => out.classList.remove('is-off'), 800);
      items[n].classList.add('is-on');
      covers.forEach((c, k) => c.classList.toggle('is-front', k === n));
      cur = n;
    };
    covers.forEach((c, k) => c.addEventListener('pointerenter', () => go(k)));
    if (fan) { fan.addEventListener('pointerenter', () => { over = true; }); fan.addEventListener('pointerleave', () => { over = false; }); }
    if (STILL || reduce) return;
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(box);
    setTimeout(function turn() {
      if (onScreen && !over && !document.hidden) go((cur + 1) % items.length);
      setTimeout(turn, 3000);
    }, 3400);
  });
})();

// Stories opening: a highlighter hops from one kind of story to the next. Pointing at one holds it there.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-hop]').forEach(p => {
    const ks = [...p.querySelectorAll('.hop__k')];
    if (ks.length < 2 || STILL || reduce) return;
    let cur = 0, onScreen = true, held = false;
    const go = n => { ks.forEach((k, j) => k.classList.toggle('is-on', j === n)); cur = n; };
    ks.forEach((k, j) => {
      k.addEventListener('pointerenter', () => { held = true; go(j); });
      k.addEventListener('pointerleave', () => { held = false; });
    });
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(p);
    setTimeout(function hop() {
      if (onScreen && !held && !document.hidden) go((cur + 1) % ks.length);
      setTimeout(hop, 1900);
    }, 2600);
  });
})();

// About, why overseas Asian women: the Asian circle shows its sentence, then the Women circle, then the two slide
// together and the overlap, her, carries both. With a mouse it plays by itself as soon as the pointer comes onto the
// block, and again on the next visit. On a touch screen the scroll drives it: scrolling down moves it on, scrolling
// back moves it back. A click on any label brings the circles together and shows that part; pointing at a label only
// works once they have met, so the story can't be stopped halfway.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  document.querySelectorAll('[data-dw]').forEach(box => {
    const btns = [...box.querySelectorAll('[data-dw-k]')], panes = [...box.querySelectorAll('[data-dw-p]')];
    const vis = box.querySelector('.dw__v'), sec = box.closest('section') || box;
    let timers = [], held = false, played = false;
    const set = k => {
      box.dataset.state = k;
      btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dwK === k)));
      panes.forEach(p => p.classList.toggle('is-on', p.dataset.dwP === k));
      fit();
    };
    // the bar beside the sentences matches the one on show
    const ps = box.querySelector('.dw__ps');
    const fit = () => { const on = panes.find(p => p.classList.contains('is-on')); if (ps && on) ps.style.setProperty('--dw-h', on.offsetHeight + 'px'); };
    addEventListener('resize', fit); document.fonts?.ready.then(fit); fit();
    const stop = () => { timers.forEach(clearTimeout); timers = []; };
    const apart = k => { box.classList.add('is-apart'); if (box.dataset.state !== k) set(k); };
    const join = k => { box.classList.remove('is-apart'); if (box.dataset.state !== k) set(k); };
    const settled = () => !timers.length && !box.classList.contains('is-apart');
    btns.forEach(b => {
      b.addEventListener('click', () => { stop(); held = true; join(b.dataset.dwK); });
      b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && settled()) set(b.dataset.dwK); });
    });
    if (vis) vis.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && settled()) set('both'); });
    if (STILL || reduce) return;

    // mouse: the pointer coming onto the section plays the story once; leaving it after the end lets it play again
    const play = () => {
      if (held || played || !mouse.matches) return;
      played = true; stop(); apart('a');
      timers = [
        setTimeout(() => apart('b'), 1500),
        setTimeout(() => { timers = []; join('both'); }, 3000),
      ];
    };
    sec.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') play(); });
    sec.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && settled()) played = false; });

    // touch: where the circles sit on the screen picks the step
    const scrub = () => {
      if (held || mouse.matches) return;
      const r = (vis || box).getBoundingClientRect(), vh = innerHeight;
      const p = (vh * .9 - (r.top + r.height / 2)) / (vh * .5);
      if (p < 1 / 3) apart('a'); else if (p < 2 / 3) apart('b'); else join('both');
    };
    addEventListener('scroll', scrub, { passive: true });
    addEventListener('resize', scrub);

    const reset = () => { stop(); held = false; played = false; if (mouse.matches) apart('a'); else scrub(); };
    reset();
    mouse.addEventListener?.('change', reset);
    // fully off screen: start over for the next visit
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { if (!e.isIntersecting) reset(); }).observe(box);
  });
})();

// The road from violence to help: a marker runs along it once, stopping at each hurdle. Afterwards pointing at a
// hurdle moves the marker there; leaving the road sends it on to help. With reduced motion the road stands lit.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-road]').forEach(road => {
    const stops = [...road.querySelectorAll('.road__s')], last = stops.length - 1;
    if (STILL || reduce || !('IntersectionObserver' in window) || last < 1) return;
    const at = n => stops.forEach((s, k) => { s.classList.toggle('is-past', k < n); s.classList.toggle('is-at', k === n); });
    road.classList.add('is-live'); at(-1);
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      let n = 0;
      at(0);
      const step = setInterval(() => {
        n += 1; at(n);
        if (n >= last) {
          clearInterval(step);
          road.classList.add('is-ran');
          stops.forEach((s, k) => s.addEventListener('pointerenter', () => at(k)));
          road.addEventListener('pointerleave', () => at(last));
        }
      }, 1100);
    }, { threshold: 0.5 });
    io.observe(road);
  });
})();

// About, five years in numbers: one panel is open at a time. Pointing at (or clicking, or tabbing to) another
// opens it, and its figures count up. The open panel's figures also count up the first time it scrolls in.
(() => {
  const calm = STILL || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const count = el => {
    const raw = el.dataset.n, end = parseFloat(raw.replace(/,/g, ''));
    if (calm || !isFinite(end)) return;
    const fmt = n => (raw.includes(',') ? Math.round(n).toLocaleString('en-US') : String(Math.round(n)));
    const t0 = performance.now(), dur = 900;
    const tick = t => { const k = Math.min(1, (t - t0) / dur); el.textContent = fmt(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
    el.textContent = fmt(0); requestAnimationFrame(tick);
  };
  document.querySelectorAll('[data-five]').forEach(box => {
    const ps = [...box.querySelectorAll('.five__p')];
    let wait;
    const open = p => {
      if (p.classList.contains('is-open')) return;
      ps.forEach(q => { const on = q === p; q.classList.toggle('is-open', on); q.querySelector('.five__h').setAttribute('aria-expanded', String(on)); });
      p.querySelectorAll('.five__list [data-n]').forEach(count);
    };
    ps.forEach(p => {
      p.addEventListener('click', () => open(p));
      p.querySelector('.five__h').addEventListener('focus', () => open(p));
      if (fine) {
        p.addEventListener('pointerenter', () => { clearTimeout(wait); wait = setTimeout(() => open(p), 140); });
        p.addEventListener('pointerleave', () => clearTimeout(wait));
      }
    });
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      box.querySelectorAll('[data-n]').forEach(count);
    }, { threshold: 0.3 });
    io.observe(box);
  });
})();

// Avoice, why they rarely get help: a deck of five cards. The front card turns when the bar under its title is
// full; clicking the deck shows the next card, and a title brings its own card forward. The bar holds while the
// deck is off screen or under the pointer, and nothing turns by itself with reduced motion.
(() => {
  document.querySelectorAll('[data-deck]').forEach(box => {
    const cards = [...box.querySelectorAll('.deck__card')], btns = [...box.querySelectorAll('[data-deck-k]')], stack = box.querySelector('.deck__stack');
    const n = cards.length; if (n < 2) return;
    let cur = 0;
    const place = skip => cards.forEach((c, j) => {
      if (c === skip) return;
      c.style.setProperty('--d', (j - cur + n) % n);
      c.classList.toggle('is-front', j === cur);
    });
    const go = k => {
      if (k === cur) return;
      const out = cards[cur];
      out.classList.remove('is-front'); out.classList.add('is-out');
      cur = k; place(out);
      setTimeout(() => { out.classList.remove('is-out'); place(); }, 420);
      btns.forEach(b => b.setAttribute('aria-pressed', 'false'));
      void box.offsetWidth;  // restart the bar
      btns[cur].setAttribute('aria-pressed', 'true');
    };
    place();
    btns.forEach((b, k) => {
      b.addEventListener('click', () => go(k));
      b.addEventListener('animationend', () => { if (k === cur) go((cur + 1) % n); });
    });
    if (stack) stack.addEventListener('click', () => go((cur + 1) % n));
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => box.classList.toggle('is-held', !e.isIntersecting)).observe(box);
  });
})();

// Get help, support we offer: four cards, one open at a time. A pointer that rests on a card for a moment opens it
// (passing over does nothing); a tap or a click opens it at once. --dy moves a closed card's heading to the card's middle.
(() => {
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  document.querySelectorAll('[data-sup]').forEach(box => {
    const cards = [...box.querySelectorAll('.sup__card')];
    const open = k => cards.forEach((c, j) => {
      const on = j === k;
      c.classList.toggle('is-open', on);
      c.querySelector('.sup__h').setAttribute('aria-expanded', String(on));
    });
    const centre = () => cards.forEach(c => {
      const cs = getComputedStyle(c), inner = c.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      c.style.setProperty('--dy', `${Math.max(0, (inner - c.querySelector('.sup__h').offsetHeight) / 2)}px`);
    });
    let wait;
    cards.forEach((c, k) => {
      c.querySelector('.sup__h').addEventListener('click', () => { clearTimeout(wait); open(k); });
      if (fine) {
        c.addEventListener('pointerenter', () => { clearTimeout(wait); wait = setTimeout(() => open(k), 140); });
        c.addEventListener('pointerleave', () => clearTimeout(wait));
      }
    });
    centre();
    if ('ResizeObserver' in window) new ResizeObserver(centre).observe(box);
    open(0);
  });
})();

// Research: the monthly review as a shelf. Running the pointer along it lifts the issue underneath and its neighbours
// (like a dock); a tag names the issue. A click or tap keeps one pulled out; it starts on the latest issue.
(() => {
  const box = document.querySelector('[data-shelf]'); if (!box) return;
  const row = box.querySelector('.shelf__row'), tag = box.querySelector('[data-shelf-tag]'), rack = box.querySelector('.shelf__rack');
  const sp = [...row.querySelectorAll('.spine')]; if (!sp.length || !tag) return;
  const zh = document.documentElement.lang.startsWith('zh');
  let pinned = sp.length - 1;
  const show = (k, dock) => {
    sp.forEach((s, i) => {
      const d = Math.abs(i - k);
      s.style.setProperty('--lift', i === k ? 28 : (dock ? Math.max(0, 18 - d * 6) : 0));
      s.classList.toggle('is-on', i === k);
    });
    tag.textContent = zh ? `第 ${k + 1} 期` : `Issue ${k + 1}`;
    const r = rack.getBoundingClientRect(), b = sp[k].getBoundingClientRect(), half = tag.offsetWidth / 2 + 2;
    const x = Math.min(r.width - half, Math.max(half, b.left - r.left + b.width / 2));
    tag.style.setProperty('--x', x + 'px');
    tag.style.setProperty('--y', Math.max(0, sp[k].offsetTop - 28 - tag.offsetHeight - 8) + 'px');
  };
  const at = x => {
    const r = row.getBoundingClientRect();
    return Math.max(0, Math.min(sp.length - 1, Math.floor((x - r.left) / r.width * sp.length)));
  };
  row.addEventListener('pointermove', e => show(at(e.clientX), true));
  row.addEventListener('pointerdown', e => { pinned = at(e.clientX); show(pinned, true); });
  row.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') { pinned = at(e.clientX); show(pinned, false); } });
  row.addEventListener('pointerleave', () => show(pinned, false));
  row.addEventListener('pointercancel', () => show(pinned, false));
  addEventListener('resize', () => show(pinned, false));
  show(pinned, false);
  const ready = () => box.classList.add('is-ready');
  if (STILL || !('IntersectionObserver' in window)) { ready(); return; }
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setTimeout(ready, 1300); io.disconnect(); } }, { threshold: 0.12 });
  io.observe(box);
})();

// Stories: articles per year. Pointing at, tapping or tabbing to a bar fades the others, shows its value
// and puts that year's figure in the big number; leaving the chart brings back the total.
(() => {
  const box = document.querySelector('[data-yearchart]'); if (!box) return;
  const bars = [...box.querySelectorAll('.chart2__bar')], plot = box.querySelector('.chart2__plot');
  const n = box.querySelector('[data-yc-n]'), l = box.querySelector('[data-yc-l]');
  const n0 = n.textContent, l0 = l.textContent;
  const on = b => {
    bars.forEach(x => x.classList.toggle('is-on', x === b));
    box.classList.toggle('has-on', !!b);
    n.textContent = b ? b.dataset.n : n0;
    l.textContent = b ? b.dataset.l : l0;
  };
  bars.forEach(b => {
    b.addEventListener('pointerenter', () => on(b));
    b.addEventListener('focus', () => on(b));
    b.addEventListener('click', () => on(b));
    b.addEventListener('blur', () => setTimeout(() => { if (!box.contains(document.activeElement)) on(null); }, 0));
  });
  plot.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !box.contains(document.activeElement)) on(null); });
  document.addEventListener('pointerdown', e => { if (!box.contains(e.target)) on(null); });
})();

// Stories: the three kinds of article beside the chart filter the latest articles further down.
(() => {
  const calm = STILL || matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-goto-filter]').forEach(a => a.addEventListener('click', e => {
    const b = document.querySelector(`[data-filters="story-grid"] [data-filter="${a.dataset.gotoFilter}"]`);
    if (!b) return;
    e.preventDefault();
    b.click();
    const bar = b.closest('[data-filters]');
    scrollTo({ top: bar.getBoundingClientRect().top + scrollY - headStuck() - 16, behavior: calm ? 'auto' : 'smooth' });
  }));
})();

// Avoice chat, on every page. The launcher opens a panel; messages go to the Avoice relay in AWS Stockholm
// (data-endpoint). The conversation lives only in this page's memory: nothing is written to cookies or browser
// storage, and it is gone after closing, reloading or leaving the page. Replies are rendered from a small, safe
// subset of Markdown (paragraphs, lists, bold, links) built with DOM nodes, never innerHTML.
// The expand button turns the panel into a full-window page at the chat page's address; on the chat page itself
// (data-chat-page) the chat always fills the window.
(() => {
  const box = document.querySelector('[data-chat]'); if (!box) return;
  const d = box.dataset;
  let endpoint;
  try { endpoint = new URL(d.endpoint); } catch (e) { return; }
  if (endpoint.protocol !== 'https:') return;
  const q = s => box.querySelector(s);
  const launch = q('[data-chat-launch]'), panel = q('[data-chat-panel]'), closeB = q('[data-chat-close]');
  const expandA = q('[data-chat-expand]'), shrinkB = q('[data-chat-shrink]');
  const log = q('[data-chat-log]'), starts = q('[data-chat-starts]'), typing = q('[data-chat-typing]');
  const input = q('[data-chat-input]'), sendB = q('[data-chat-send]'), clearB = q('[data-chat-clear]'), count = q('[data-chat-count]');
  const MAX = 1000, KEEP = 16, TIMEOUT = 40000;
  // The relay appends cached web-search links after this marker; keep them on screen but out of the history.
  const SEARCH_MARK = '\n\n---\n以下是网络搜索';
  // Nothing can be sent until the visitor agrees (data-chat-consent). The answer lives only in this page's memory.
  const consent = q('[data-chat-consent]'), agreeB = q('[data-chat-agree]');
  const intro = [...log.children], introAgreed = intro.filter(n => n !== consent);
  let history = [], busy = false, ctrl = null, gen = 0; // gen changes when the chat is cleared
  let agreed = !consent;
  const lock = () => { box.classList.toggle('is-agreed', agreed); input.disabled = !agreed; if (starts) starts.hidden = !agreed; };
  const agree = () => { agreed = true; if (consent) consent.remove(); lock(); sync(); input.focus({ preventScroll: true }); };

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const scrollDown = () => { log.scrollTop = log.scrollHeight; };

  // Safe Markdown subset -> DOM.
  const link = (href, label) => {
    let u; try { u = new URL(href); } catch (e) { return document.createTextNode(label); }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return document.createTextNode(label);
    const a = el('a', null, label); a.href = u.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.referrerPolicy = 'no-referrer';
    return a;
  };
  const INLINE = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()（）]*[^\s<>()（）.,;:!?，。；：！？、])|`([^`]+)`/g;
  const inline = (text, parent) => {
    let last = 0, m; INLINE.lastIndex = 0;
    const re = new RegExp(INLINE.source, 'g');
    while ((m = re.exec(text))) {
      if (m.index > last) parent.append(text.slice(last, m.index));
      if (m[1] !== undefined) { const b = el('strong'); inline(m[1], b); parent.append(b); }
      else if (m[2] !== undefined) parent.append(link(m[3], m[2]));
      else if (m[4] !== undefined) parent.append(link(m[4], m[4]));
      else parent.append(m[5]);
      last = re.lastIndex;
    }
    if (last < text.length) parent.append(text.slice(last));
  };
  const render = (md, host) => {
    let para = [], top = null, sub = null, tbl = null;
    const flush = () => {
      if (!para.length) return;
      const p = el('p'); para.forEach((t, i) => { if (i) p.append(el('br')); inline(t, p); }); host.append(p); para = [];
    };
    for (const raw of md.replace(/\r/g, '').split('\n')) {
      const line = raw.replace(/\s+$/, ''), indent = (raw.match(/^\s*/) || [''])[0].length;
      const bullet = line.match(/^\s*[-*•]\s+(.*)$/), num = line.match(/^\s*(\d+)[.)、]\s+(.*)$/);
      // Markdown tables become a real table (built with DOM nodes, like everything else).
      const row = /^\s*\|.*\|\s*$/.test(line);
      if (!row) tbl = null;
      else {
        flush(); top = sub = null;
        if (/^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(line)) continue;
        if (!tbl) { const wrap = el('div', 'chat__table'); tbl = el('table'); wrap.append(tbl); host.append(wrap); }
        const tr = el('tr');
        for (const cell of line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|')) { const c = el(tbl.rows.length ? 'td' : 'th'); inline(cell.trim(), c); tr.append(c); }
        tbl.append(tr);
        continue;
      }
      if (!line.trim()) { flush(); top = sub = null; continue; }
      if (/^\s*(-{3,}|\*{3,}|_{3,})$/.test(line)) { flush(); top = sub = null; host.append(el('hr')); continue; }
      if (/^\s*#{1,6}\s+/.test(line)) { flush(); top = sub = null; const p = el('p'), b = el('strong'); inline(line.replace(/^\s*#{1,6}\s+/, ''), b); p.append(b); host.append(p); continue; }
      if (bullet || num) {
        flush();
        const tag = num ? 'ol' : 'ul', text = num ? num[2] : bullet[1], li = el('li');
        inline(text, li);
        if (indent >= 2 && top && top.lastElementChild) {
          if (!sub || sub.tagName.toLowerCase() !== tag || sub.parentElement !== top.lastElementChild) { sub = el(tag); top.lastElementChild.append(sub); }
          sub.append(li);
        } else {
          if (!top || top.tagName.toLowerCase() !== tag) { top = el(tag); if (num && num[1] !== '1') top.start = Number(num[1]); host.append(top); }
          sub = null; top.append(li);
        }
        continue;
      }
      if (top && indent >= 2 && top.lastElementChild) { const li = (sub && sub.lastElementChild) || top.lastElementChild; li.append(el('br')); inline(line.trim(), li); continue; }
      top = sub = null; para.push(line.trim());
    }
    flush();
  };

  const bubble = (role, text) => {
    const m = el('div', 'chat__msg chat__msg--' + role);
    m.append(el('span', 'sr-only', role === 'user' ? d.you : d.bot));
    if (role === 'bot') render(text, m); else m.append(el('p', null, text));
    log.append(m); scrollDown(); return m;
  };
  const note = (text, onRetry) => {
    const n = el('div', 'chat__note');
    render(text, n);
    if (onRetry) { const b = el('button', 'chat__retry', d.retry); b.type = 'button'; b.addEventListener('click', () => { n.remove(); onRetry(); }); n.append(b); }
    log.append(n); scrollDown();
  };

  const setBusy = on => {
    busy = on; typing.hidden = !on; panel.setAttribute('aria-busy', String(on));
    sendB.disabled = on || !input.value.trim(); if (on) scrollDown();
  };
  const sync = () => {
    const n = input.value.length;
    sendB.disabled = busy || !input.value.trim();
    count.textContent = n > MAX * 0.8 ? n + ' / ' + MAX : '';
    if (panel.hidden) return;
    // The box grows with the text up to its CSS max-height and only then scrolls. scrollHeight leaves out the
    // borders, so they are added back; otherwise the box is a little too short and shows a scrollbar.
    input.style.height = 'auto';
    const need = input.scrollHeight + input.offsetHeight - input.clientHeight, cap = parseFloat(getComputedStyle(input).maxHeight) || 132;
    input.style.height = Math.min(need, cap) + 'px';
    input.style.overflowY = need > cap + 1 ? 'auto' : 'hidden';
  };

  const request = async () => {
    const mine = gen;
    setBusy(true);
    ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
    let res = null, data = {};
    try {
      res = await fetch(endpoint.href, {
        method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang: d.lang, messages: history.slice(-KEEP) }), signal: ctrl.signal,
      });
      try { data = await res.json(); } catch (e) { data = {}; }
    } catch (e) {
      res = null;
    } finally {
      clearTimeout(timer); if (mine === gen) { ctrl = null; setBusy(false); }
    }
    if (mine !== gen) return; // the chat was cleared while this reply was loading
    if (res && res.ok && typeof data.reply === 'string' && data.reply.trim()) {
      const cut = data.reply.indexOf(SEARCH_MARK);
      history.push({ role: 'assistant', content: (cut >= 0 ? data.reply.slice(0, cut) : data.reply).trim() });
      bubble('bot', data.reply);
      return;
    }
    if (!res) { note(d.errNetwork, request); return; }
    if (res.status === 429) { note(data.message || d.errRate, request); return; }
    if (res.status === 413) { history.pop(); note(d.errLong); return; }
    if (res.status === 403) { note(d.errOrigin); return; }
    note(data.message || d.errDown, request);
  };

  const send = text => {
    text = (text || '').trim();
    if (!text || busy || !agreed) return;
    if (text.length > MAX) { note(d.errLong); return; }
    if (starts) starts.hidden = true;
    clearB.hidden = false;
    history.push({ role: 'user', content: text });
    bubble('user', text);
    input.value = ''; sync();
    request();
  };

  const reset = () => {
    gen++;
    if (ctrl) ctrl.abort();
    history = []; log.replaceChildren(...(agreed ? introAgreed : intro));
    lock();
    clearB.hidden = true; input.value = ''; sync(); setBusy(false);
  };

  sendB.addEventListener('click', () => send(input.value));
  input.addEventListener('input', sync);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(input.value); }
  });
  box.querySelectorAll('[data-chat-start]').forEach(b => b.addEventListener('click', () => send(b.textContent)));
  clearB.addEventListener('click', () => { reset(); input.focus(); });
  if (agreeB) agreeB.addEventListener('click', agree);
  // A page restored from the back/forward cache must not show an earlier conversation, and asks for consent again.
  addEventListener('pageshow', e => { if (e.persisted) { agreed = !consent; reset(); } });

  // --chat-kb lifts the panel above an on-screen keyboard (phones), so the message box stays visible.
  const place = () => {
    box.style.setProperty('--chat-top', (headStuck() + 8) + 'px');
    const v = window.visualViewport;
    box.style.setProperty('--chat-kb', (v ? Math.max(0, Math.round(innerHeight - v.height - v.offsetTop)) : 0) + 'px');
  };
  const isOpen = () => !panel.hidden;
  const show = () => {
    place(); panel.hidden = false; launch.setAttribute('aria-expanded', 'true'); document.documentElement.classList.add('chat-open');
    sync(); scrollDown(); setTimeout(() => (agreed ? input : agreeB).focus({ preventScroll: true }), 30);
  };

  // Full window. Expanding moves the address to the chat page (pushState: same page, so the conversation stays and
  // nothing is stored), so Back returns to the small panel and a reload opens the chat page. "history" above is the
  // conversation, hence window.history here.
  const onPage = 'chatPage' in d, pageTitle = document.title;
  let pushed = false;
  const isFull = () => box.classList.contains('is-full');
  const setFull = on => {
    box.classList.toggle('is-full', on); document.documentElement.classList.toggle('chat-full', on);
    panel.setAttribute('aria-modal', String(on));
    if (expandA) expandA.hidden = on;
    if (shrinkB) shrinkB.hidden = !on;
    if (!onPage) document.title = on && d.pageTitle ? d.pageTitle : pageTitle;
    sync(); scrollDown();
  };
  const shrink = () => {
    if (!isFull() || onPage) return;
    setFull(false);
    if (pushed) { pushed = false; window.history.back(); }
  };
  if (expandA) expandA.addEventListener('click', e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // a new tab or window opens the chat page
    e.preventDefault();
    setFull(true); (agreed ? input : agreeB).focus({ preventScroll: true });
    if (!pushed && location.href !== expandA.href) { window.history.pushState({ avoiceChat: 1 }, '', expandA.href); pushed = true; }
  });
  if (shrinkB) shrinkB.addEventListener('click', () => { shrink(); (agreed ? input : agreeB).focus({ preventScroll: true }); });
  addEventListener('popstate', e => {
    const full = !!(e.state && e.state.avoiceChat);
    if (full && !isFull()) { pushed = true; if (!isOpen()) show(); setFull(true); }
    else if (!full && pushed) { pushed = false; setFull(false); }
  });

  const hide = (back = true) => {
    if (!isOpen() || onPage) return;
    shrink();
    panel.hidden = true; launch.setAttribute('aria-expanded', 'false'); document.documentElement.classList.remove('chat-open');
    if (back) launch.focus({ preventScroll: true });
  };
  launch.addEventListener('click', () => (isOpen() ? hide() : show()));
  // The chat page's language switch loads the other language's page, which ends this conversation: ask first.
  const langNav = q('[data-chat-lang]');
  if (langNav) langNav.addEventListener('click', e => {
    const a = e.target.closest('a'); if (!a || a.hasAttribute('aria-current')) { if (a) e.preventDefault(); return; }
    if (history.length && !window.confirm(langNav.dataset.confirm)) e.preventDefault();
  });
  // "Rather not use AI?" links lead to the page itself: close the panel so it does not cover where they lead.
  if (consent) consent.querySelectorAll('.chat__consent-alt a').forEach(a => a.addEventListener('click', () => hide(false)));
  if (closeB) closeB.addEventListener('click', () => hide());
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) hide(); });
  addEventListener('resize', () => { if (isOpen()) place(); }, { passive: true });
  if (window.visualViewport) {
    visualViewport.addEventListener('resize', () => { if (isOpen()) { place(); scrollDown(); } });
    visualViewport.addEventListener('scroll', () => { if (isOpen()) place(); });
  }
  // The launcher shows its name until the visitor scrolls on. On the home page it stays round from the start, because
  // it sits bottom left, over the moving keyword bar at the foot of the first screen (.ticker).
  const tick = document.querySelector('.ticker');
  const mini = () => launch.classList.toggle('is-mini', scrollY > 480 || (!!tick && tick.getBoundingClientRect().top < innerHeight));
  addEventListener('scroll', mini, { passive: true }); mini();
  lock(); sync();
  box.hidden = false;
  if (onPage) { show(); setFull(true); }
})();
