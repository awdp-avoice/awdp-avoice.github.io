/* 生日和加入周年的祝福动画 (修改点 9). Drawn live on a canvas from a few facts about the person: nothing is rendered or
   kept on a server. The idea: every dot is one day at AWDPI, and the same dots make every picture.
     Celebrate.film({ kind: "birthday" | "anniversary", lang, portrait, data }) → { dur, w, h, draw(g, t), notes }
     Celebrate.mount(box, options) → a player with sound (off at first) and 「保存视频」
   data: name, joined "YYYY-MM-DD", today "YYYY-MM-DD"; anniversary also unit, role, hours, members, countries, year: [{ n, zh, en }].
   Whatever is missing or 0 leaves its scene out. draw() depends on t alone, so any frame can be drawn at any time. */
(() => {
  const C = { cream: "#fbf7f1", sand: "#ffe3c8", ink: "#26180e", muted: "#6e5d50", coral: "#ff6e4f", amber: "#ffa64d", red: "#ff4527", blue: "#153cff" };
  const FONT = '"Cel Lato", "Cel SC", "Cel SC more", "PingFang SC", "Microsoft YaHei", sans-serif';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const seg = (t, a, d) => clamp((t - a) / d);
  const mix = (a, b, p) => a + (b - a) * p;
  const out3 = (p) => 1 - (1 - p) ** 3, in3 = (p) => p ** 3, io3 = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
  const back = (p) => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2;
  const TAU = Math.PI * 2, GOLD = Math.PI * (3 - Math.sqrt(5));
  const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const utc = (s) => Date.parse(`${s}T00:00:00Z`);
  const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000) + 1;   // the first day is day 1
  const yearsBetween = (a, b) => Number(b.slice(0, 4)) - Number(a.slice(0, 4)) - (b.slice(5) < a.slice(5) ? 1 : 0);

  // ------------------------------------------------------------ words
  const W = {
    zh: { wish: "先许个愿。", happy: "生日快乐", today: "今天是你来到 AWDPI 的", day: (n) => ["第", n, "天"], dot: "每个点，是其中的一天。", bye: ["祝你新的一岁", "平安、开心。"], from: "AWDPI 全体同事",
      joined: "这一天，你加入了 AWDPI。", years: () => "周年", hours: "小时", hoursNote: "你的志愿时长", starsTitle: "这一年，你标了星的事", with: (n) => ["和你一起的，", `还有 ${n} 位同事。`], in: (n) => `大家在 ${n} 个国家。`, you: "你", yearTitle: "这一年，我们一起",
      thanks: "谢谢你，", stop: "。", comma: "，", org: "亚裔女性国际发展计划" },
    en: { wish: "Make a wish.", happy: "Happy birthday", today: "Today at AWDPI is your", day: (n) => ["day", n, ""], dot: "Each dot is one of them.", bye: ["Have a good year,", "and a happy one."], from: "Everyone at AWDPI",
      joined: "The day you joined AWDPI.", years: (n) => (n === 1 ? "year" : "years"), hours: "hours", hoursNote: "You volunteered", starsTitle: "What you starred this year", with: (n) => ["Beside you,", `${n} colleagues.`], in: (n) => `In ${n} countries.`, you: "You", yearTitle: "This year, together",
      thanks: "Thank you, ", stop: ".", comma: ",", org: "Asian Women Development Plan International" },
  };

  // ------------------------------------------------------------ drawing
  let MUTE = false; // true while the emails' pictures are made: no words
  const widths = new Map();
  const width = (g, s, size, weight) => { const k = `${weight}|${s}`; if (!widths.has(k)) { g.font = `${weight} 100px ${FONT}`; widths.set(k, g.measureText(s).width / 100); } return widths.get(k) * size; };
  // Text whose letters come up one after another from behind a line. o: at, till, color, align, weight, max, step
  function say(g, t, s, x, y, size, o = {}) {
    const { at = 0, till = 1e9, color = C.ink, align = "left", weight = 900, max = 0, step = 0.035 } = o;
    if (t < at || t > till + 0.4 || !s || MUTE) return;
    if (max) size = Math.min(size, size * max / width(g, s, size, weight));
    const all = width(g, s, size, weight), x0 = align === "center" ? x - all / 2 : align === "right" ? x - all : x, q = in3(seg(t, till, 0.35));
    g.save(); g.globalAlpha = 1 - q; g.beginPath(); g.rect(x0 - size, y - size * 1.05, all + size * 2, size * 1.36); g.clip();
    g.fillStyle = color; g.textBaseline = "alphabetic"; g.textAlign = "left"; g.font = `${weight} ${size}px ${FONT}`;
    if (t > at + s.length * step + 0.7) g.fillText(s, x0, y - q * size * 0.25);
    else for (let i = 0; i < s.length; i++) { const p = out3(seg(t, at + i * step, 0.6)); if (p > 0) g.fillText(s[i], x0 + width(g, s.slice(0, i), size, weight), y + (1 - p) * size * 1.2 - q * size * 0.25); }
    g.restore();
  }
  const disc = (g, x, y, r, c) => { if (r > 0) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } };
  const box = (g, x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

  // Backgrounds, each flooding in as a growing circle. list: [{ at, x, y, c }], the first is there from the start
  function ground(g, t, list, w, h) {
    let base = list[0].c; const grow = [];
    for (const b of list.slice(1)) if (t >= b.at + 0.9) base = b.c; else if (t > b.at) grow.push(b);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (const b of grow) disc(g, b.x, b.y, io3(seg(t, b.at, 0.9)) * Math.hypot(Math.max(b.x, w - b.x), Math.max(b.y, h - b.y)), b.c);
  }

  // ------------------------------------------------------------ the dots
  // A formation: { at, d, spread, arc, pts: [[x, y, r, colour]], live }. A dot leaves for the next one at its own moment.
  function makeDots(total, formations) {
    const R = rng(7), lag = Array.from({ length: total }, R), bend = Array.from({ length: total }, () => R() - 0.5);
    return (g, t) => {
      let k = 0; while (k + 1 < formations.length && t >= formations[k + 1].at) k++;
      const f = formations[k], prev = formations[k - 1], by = new Map();
      for (let i = 0; i < total; i++) {
        let [x, y, r, c] = f.pts[i]; if (f.live) [x, y, r] = f.live(i, t, x, y, r);
        if (prev) {
          const p0 = seg(t, f.at + (f.order ? f.order(i) : lag[i]) * (f.spread ?? 0.5), f.d ?? 1.1);
          if (p0 < 1) {
            let [a, b, s, e] = prev.pts[i]; if (prev.live) [a, b, s] = prev.live(i, t, a, b, s);
            const p = f.arc ? out3(p0) : io3(p0), up = 4 * p * (1 - p), dx = x - a, dy = y - b;
            x = mix(a, x, p) - dy * bend[i] * up * (f.arc ? 0 : 0.5); y = mix(b, y, p) + dx * bend[i] * up * (f.arc ? 0 : 0.5) - (f.arc || 0) * up * (0.4 + lag[i]);
            r = Math.max(0, mix(s, r, p)); if (p < 0.45) c = e;
          }
        }
        if (r > 0.15) { if (!by.has(c)) by.set(c, []); by.get(c).push(x, y, r); }
      }
      for (const [c, a] of by) { g.fillStyle = c; g.beginPath(); for (let j = 0; j < a.length; j += 3) { g.moveTo(a[j] + a[j + 2], a[j + 1]); g.arc(a[j], a[j + 1], a[j + 2], 0, TAU); } g.fill(); }
    };
  }
  const fill = (total, f) => Array.from({ length: total }, (_, i) => f(i));
  // One dot a day, winding outwards, in the shape of a flower; a new colour every year.
  function flower(total, n, cx, cy, R, colours, yearOf) {
    const c = R / Math.sqrt(n);
    return fill(total, (i) => {
      if (i >= n) return [cx, cy, 0, colours[0]];
      const a = i * GOLD, d = c * Math.sqrt(i + 0.4) * (1 + 0.13 * Math.cos(6 * a) * Math.min(1, i / 60)) * 0.94;
      return [cx + Math.cos(a) * d, cy + Math.sin(a) * d, Math.min(c * 0.5, 13), colours[yearOf(i) % colours.length]];
    });
  }
  // Dots that fill whatever paint(g, w, h) draws in a box.
  function stencil(total, x, y, w, h, colours, paint, seed = 3) {
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const g = cv.getContext("2d", { willReadFrequently: true }); paint(g, w, h);
    const px = g.getImageData(0, 0, w, h).data; const at = (s) => { const a = []; let row = 0; for (let v = s / 2; v < h; v += s * 0.866, row++) for (let u = s / 2 + (row % 2 ? s / 2 : 0); u < w; u += s) if (px[((v | 0) * w + (u | 0)) * 4 + 3] > 140) a.push([u, v]); return a; };
    let lo = 2, hi = 60; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (at(m).length > total) lo = m; else hi = m; }
    const spots = at(hi), R = rng(seed); for (let i = spots.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [spots[i], spots[j]] = [spots[j], spots[i]]; }
    return fill(total, (i) => { const s = spots[i % spots.length] || [w / 2, h / 2]; return [x + s[0], y + s[1], i < spots.length ? hi * 0.45 : 0, colours[(R() * colours.length) | 0]]; });
  }

  // ------------------------------------------------------------ 生日
  function birthday(o, L, w, h) {
    const { data } = o, tall = h > w, cx = tall ? 360 : 925, by = tall ? 1130 : 622;                    // the cake stands here
    const n = data.joined ? daysBetween(data.joined, data.today) : 0, shown = Math.min(n, 2500), has = n > 1, total = Math.max(shown, 700);
    const tiers = [[420, 122, C.blue, C.cream], [310, 106, C.coral, C.sand], [200, 92, C.cream, C.red]]; let top = by; const T = tiers.map(([tw, th, c, ic]) => { top -= th; return { x: cx - tw / 2, y: top, w: tw, h: th, c, ic }; });
    const wick = [cx, top - 92], BLOW = 2.9, LIGHT = 3.2, DAYS = 7.7, BYE = has ? 12.4 : 7.9, dur = BYE + 4.4, R = rng(11);
    const party = [C.red, C.cream, C.blue, C.coral, C.sand];
    const sprinkles = fill(total, (i) => {
      const t = T[(R() * 3) | 0]; if (i % 7 < 3) return [t.x + 14 + R() * (t.w - 28), t.y + 34 + R() * (t.h - 44), 2.6 + R() * 2.4, party.filter((c) => c !== t.c)[(R() * 4) | 0]];
      return i % 7 < 5 ? [R() * w, R() * h * 1.02, 3 + R() * 6, party[(R() * party.length) | 0]] : [wick[0], wick[1], 0, C.red];
    });
    // Confetti in the air keeps sinking; what lies on the cake stays.
    const sink = (i, t, x, y, r) => (i % 7 < 3 ? [x, y, r] : [x + Math.sin(t * 1.3 + i) * 9, y + (t - LIGHT) * (7 + (i % 5) * 4), r]);
    const F = tall ? [360, 830, 300] : [925, 360, 290];
    const yearOf = (i) => (data.joined ? yearsBetween(data.joined, new Date(utc(data.joined) + i * 86400000).toISOString().slice(0, 10)) : 0);
    const frame = fill(total, (i) => {                                                                     // a wreath along the edges
      const a = R() * TAU, k = 0.86 + R() * 0.55, x = w / 2 + Math.cos(a) * w * 0.56 * k, y = h / 2 + Math.sin(a) * h * 0.56 * k;
      return [x, y, i % 3 && total > 900 ? 0 : 4 + R() ** 2 * 17, [C.coral, C.amber, C.blue, C.red, C.sand][(R() * 5) | 0]];
    });
    const dots = makeDots(total, [{ at: 0, pts: fill(total, () => [wick[0], wick[1], 0, C.red]) }, { at: LIGHT, d: 1.5, spread: 0.25, arc: 330, pts: sprinkles, live: sink },
      ...(has ? [{ at: DAYS, d: 1.3, spread: 1.1, order: (i) => i / shown, pts: flower(total, shown, ...F, [C.amber, C.cream, C.coral, C.sand], yearOf), live: (i, t, x, y, r) => { const a = (t - DAYS) * 0.05, s = Math.sin(a), c = Math.cos(a), dx = x - F[0], dy = y - F[1]; return [F[0] + dx * c - dy * s, F[1] + dx * s + dy * c, r]; } }] : []),
      { at: BYE, d: 1.4, spread: 0.5, pts: frame, live: (i, t, x, y, r) => [x + Math.sin(t * 0.9 + i) * 7, y + Math.cos(t * 0.8 + i * 2) * 7, r] }]);
    const back_ = [{ c: C.ink }, { at: LIGHT, x: wick[0], y: wick[1], c: C.amber }, ...(has ? [{ at: DAYS, x: cx, y: by, c: C.blue }] : []), { at: BYE, x: has ? F[0] : cx, y: has ? F[1] : by, c: C.cream }];
    const lx = tall ? 60 : 90, lw = tall ? 600 : 560, ly = tall ? 0 : 40, name = data.name;

    function cake(g, t) {
      const end = has ? DAYS : BYE, lit = t >= LIGHT, drop = in3(seg(t, end - 0.05, 0.6)) * (h - top + 120), hop = lit ? Math.sin(seg(t, LIGHT, 0.7) * Math.PI) * 14 : 0;
      if (t > end + 0.6) return; g.save(); g.translate(0, drop - hop);
      if (lit) {
        g.save(); if (t < LIGHT + 0.9) { g.beginPath(); g.arc(wick[0], wick[1] + hop, io3(seg(t, LIGHT, 0.9)) * 1500, 0, TAU); g.clip(); }
        box(g, cx - 262, by, 524, 16, 8, C.ink);
        T.forEach((s, k) => {
          box(g, s.x, s.y, s.w, s.h + 2, [18, 18, 0, 0], s.c);
          if (k === 1) { g.save(); g.beginPath(); g.rect(s.x, s.y, s.w, s.h); g.clip(); g.fillStyle = C.red; for (let x = s.x - 40; x < s.x + s.w + 40; x += 31) { g.beginPath(); g.moveTo(x, s.y + s.h + 2); g.lineTo(x + 26, s.y); g.lineTo(x + 34, s.y); g.lineTo(x + 8, s.y + s.h + 2); g.fill(); } g.restore(); }
          const m = Math.round(s.w / 34), u = s.w / m; g.fillStyle = s.ic; g.beginPath(); g.roundRect(s.x, s.y, s.w, 20, [18, 18, 0, 0]); g.fill();     // icing that runs down
          for (let j = 0; j < m; j++) { const len = 10 + ((j * 7 + k * 5) % 4) * 6; g.beginPath(); g.roundRect(s.x + j * u, s.y + 8, u + 0.5, 12 + len, [0, 0, u / 2, u / 2]); g.fill(); }
        });
        g.restore();
      }
      // the candle, first alone in the dark
      const glow = seg(t, 0.35, 0.6) * (1 - seg(t, BLOW, 0.3)), wob = Math.sin(t * 9) * 0.05 + Math.sin(t * 23) * 0.03;
      if (!lit && glow) { g.globalAlpha = 0.1 * glow; disc(g, wick[0], wick[1] - 24, 205 + wob * 120, C.amber); g.globalAlpha = 0.16 * glow; disc(g, wick[0], wick[1] - 24, 118 + wob * 90, C.amber); g.globalAlpha = 1; }
      g.globalAlpha = seg(t, 0.2, 0.5); box(g, wick[0] - 10, wick[1] + 12, 20, 82, [5, 5, 0, 0], lit ? C.blue : C.cream);
      g.save(); g.beginPath(); g.rect(wick[0] - 10, wick[1] + 14, 20, 80); g.clip(); g.strokeStyle = C.coral; g.lineWidth = 7; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(wick[0] - 16, wick[1] + 34 + k * 21); g.lineTo(wick[0] + 16, wick[1] + 14 + k * 21); g.stroke(); } g.restore();
      g.strokeStyle = lit ? C.ink : C.sand; g.lineWidth = 3; g.lineCap = "round"; g.beginPath(); g.moveTo(wick[0], wick[1] + 12); g.lineTo(wick[0] + 1, wick[1] - 2); g.stroke(); g.globalAlpha = 1;
      const lean = in3(seg(t, BLOW - 0.35, 0.5)), f = back(seg(t, 0.4, 0.5)) * (1 - in3(seg(t, BLOW, 0.22)));
      if (f > 0.02) { g.save(); g.translate(wick[0], wick[1]); g.transform(1, 0, -(wob + lean * 1.1), 1, 0, 0); for (const [s, c] of [[1, C.amber], [0.58, C.sand]]) { const q = f * s * (1 + wob); g.fillStyle = c; g.beginPath(); g.moveTo(0, -66 * q); g.bezierCurveTo(9 * q, -44 * q, 23 * q, -34 * q, 21 * q, -14 * q); g.bezierCurveTo(19 * q, 3 * q, -19 * q, 3 * q, -21 * q, -14 * q); g.bezierCurveTo(-23 * q, -34 * q, -6 * q, -42 * q, 0, -66 * q); g.fill(); } g.restore(); }
      const sm = seg(t, BLOW + 0.15, 1.5); if (sm > 0 && sm < 1) { g.globalAlpha = (1 - sm) * 0.7; g.strokeStyle = lit ? C.ink : C.sand; g.lineWidth = 4; g.beginPath(); for (let k = 0; k <= 20; k++) { const q = k / 20, y = wick[1] - 8 - q * 110 * out3(sm); g.lineTo(wick[0] + Math.sin(q * 6 + t * 3) * 13 * q, y); } g.stroke(); g.globalAlpha = 1; }
      g.restore();
    }
    return { dur, still: 5.8, draw(g, t) {
      ground(g, t, back_, w, h); cake(g, t); dots(g, t);
      say(g, t, L.wish, lx, tall ? 380 : 390, tall ? 84 : 88, { at: 0.75, till: BLOW - 0.05, color: C.sand, max: lw, step: 0.09 });
      const e = (has ? DAYS : BYE) - 0.15, nl = width(g, name + L.comma, 1, 900), big = Math.min(tall ? 132 : 128, lw / width(g, L.happy, 1, 900)), ns = Math.min(big, lw / nl);
      say(g, t, o.lang === "en" ? L.happy + L.comma : name + L.comma, lx, tall ? 260 : 320, o.lang === "en" ? big * 0.93 : ns, { at: LIGHT + 0.45, till: e, max: lw, color: C.ink, step: 0.05 });
      say(g, t, o.lang === "en" ? name + L.stop : L.happy, lx, tall ? 420 : 472, o.lang === "en" ? Math.min(128, lw / width(g, name + L.stop, 1, 900)) : big, { at: LIGHT + 0.75, till: e, max: lw, color: C.ink, step: 0.05 });
      if (has) count(g, t, L, n, lx, tall ? 190 : 270 + ly / 4, lw, { at: DAYS + 0.55, run: 1.9, till: BYE - 0.15, lead: L.today, color: C.cream, note: n === shown ? L.dot : "", tall });
      const y = tall ? 560 : 300; say(g, t, L.bye[0], w / 2, y, tall ? 74 : 78, { at: BYE + 0.75, align: "center", max: w * 0.74 }); say(g, t, L.bye[1], w / 2, y + (tall ? 100 : 104), tall ? 74 : 78, { at: BYE + 1.0, align: "center", color: C.red, max: w * 0.74 });
      sign(g, t, L, w / 2, y + (tall ? 196 : 190), BYE + 1.6, o);
    } };
  }
  // 「第 N 天」 running up to today. The number is the biggest thing on the page.
  function count(g, t, L, n, x, y, lw, o) {
    if (t < o.at || t > o.till + 0.4 || MUTE) return; const now = Math.max(1, Math.round(n * io3(seg(t, o.at, o.run)))), [a, , b] = L.day(n), s = now.toLocaleString("en-US");
    say(g, t, o.lead, x, y, 38, { at: o.at, till: o.till, color: o.color, weight: 700, max: lw });
    const small = 50, wa = width(g, a, small, 900) + 16, wb = b ? width(g, b, small, 900) + 16 : 0, size = Math.min(o.tall ? 210 : 200, (lw - wa - wb) / width(g, n.toLocaleString("en-US"), 1, 900)), q = in3(seg(t, o.till, 0.35)), yy = y + 40 + size * 0.78;
    g.save(); g.globalAlpha = seg(t, o.at + 0.1, 0.3) * (1 - q); g.fillStyle = o.color; g.font = `900 ${small}px ${FONT}`; g.fillText(a, x, yy); g.fillText(b, x + wa + width(g, s, size, 900) + 16, yy); g.fillStyle = o.strong || C.amber; g.font = `900 ${size}px ${FONT}`; g.fillText(s, x + wa, yy); g.restore();
    say(g, t, o.note, x, yy + 74, 30, { at: o.at + 0.8, till: o.till, color: o.color, weight: 500, max: lw });
  }
  function sign(g, t, L, x, y, at, o) {
    say(g, t, L.from, x, y, 32, { at, align: "center", weight: 700 }); const im = o.logo; if (!im) return;
    const p = out3(seg(t, at + 0.3, 0.7)), hh = 84, ww = hh * im.width / im.height; g.save(); g.globalAlpha = p; g.drawImage(im, x - ww / 2, y + 40 + (1 - p) * 16, ww, hh); g.restore();
  }

  // One or two lines of at most w; what does not fit ends in an ellipsis.
  function cutTwo(g, s, size, w) {
    const words = String(s).match(/[A-Za-z0-9.,;:!?'"()%/_-]+|\s|./gu) || [], out = [""]; for (const x of words) { const l = out.at(-1) + x; if (width(g, l, size, 700) <= w) out[out.length - 1] = l; else if (out.length === 1) out.push(x.trimStart()); else { let z = out[1]; while (z && width(g, `${z}…`, size, 700) > w) z = z.slice(0, -1); out[1] = `${z}…`; break; } }
    return out;
  }

  // ------------------------------------------------------------ 加入周年
  function anniversary(o, L, w, h) {
    const { data } = o, tall = h > w, n = daysBetween(data.joined, data.today), ys = Math.max(1, yearsBetween(data.joined, data.today)), shown = Math.min(n, 2500), total = Math.max(shown, 1100);
    const F = tall ? [360, 850, 305] : [905, 360, 300], lx = tall ? 60 : 90, lw = tall ? 600 : 500, R = rng(5);
    const stars = (data.stars || []).slice(0, 3), hours = Math.floor(Number(data.hours) || 0), members = Number(data.members) || 0, year = (data.year || []).filter((x) => x.n > 0).slice(0, 3);
    // the scenes, one after the other
    let c = 0; const at = {}; const scene = (k, d, on = true) => { if (on) { at[k] = c; c += d; } }; scene("first", 3.4); scene("grow", 6.2); scene("years", 4.8); scene("hours", 4.6, hours >= 10); scene("stars", 3.2 + 1.3 * stars.length, stars.length > 0); scene("people", 5, members >= 5); scene("year", 4.8, year.length > 0); scene("thanks", 6);
    const dur = c, keys = Object.keys(at), until = (k) => (at[keys[keys.indexOf(k) + 1]] ?? 1e9) - 0.15;
    const yearOf = (i) => yearsBetween(data.joined, new Date(utc(data.joined) + i * 86400000).toISOString().slice(0, 10));
    const petals = flower(total, shown, ...F, [C.coral, C.blue, C.amber, C.red, C.ink], yearOf);
    const spin = (i, t, x, y, r) => { const a = Math.max(0, t - at.grow) * 0.045, s = Math.sin(a), k = Math.cos(a), dx = x - F[0], dy = y - F[1], p = i >= shown ? 0 : i ? back(clamp((t - at.grow - 0.2 - 4.2 * io2(i / shown)) / 0.35)) : 1; return [F[0] + dx * k - dy * s, F[1] + dx * s + dy * k, r * Math.max(0, p)]; };
    const starY = (i) => (tall ? 430 : 290) + i * (tall ? 170 : 104);
    const io2 = (p) => { let a = 0, b = 1; for (let k = 0; k < 16; k++) { const m = (a + b) / 2; if (io3(m) < p) a = m; else b = m; } return (a + b) / 2; };         // when the running number reaches that day
    const forms = [{ at: 0, pts: petals, live: (i, t, x, y, r) => { if (t >= at.grow) return spin(i, t, x, y, r); if (i) return [x, y, 0]; const p = seg(t, 0.7, 1.1), b = p < 0.45 ? 1 - (p / 0.45) ** 2 : p < 0.8 ? 0.16 * Math.sin(((p - 0.45) / 0.35) * Math.PI) : 0.03 * Math.sin(((p - 0.8) / 0.2) * Math.PI); return [F[0], F[1] - b * (F[1] + 60), mix(30, r, io3(seg(t, at.grow - 0.5, 0.6)))]; } }];
    const NB = tall ? [60, 90, 600, 640] : [70, 60, 520, 600], tx = tall ? 60 : 640;     // the number first, then the word: 2 周年
    forms.push({ at: at.years, d: 1.2, spread: 0.6, pts: stencil(total, ...NB, [C.coral, C.coral, C.amber, C.cream], (g, bw, bh) => { const s = String(ys); let size = bh * 1.36; g.textAlign = "center"; g.font = `900 100px ${FONT}`; size = Math.min(size, bw / (g.measureText(s).width / 100)); g.font = `900 ${size}px ${FONT}`; g.fillText(s, bw / 2, bh / 2 + size * 0.36); }), live: (i, t, x, y, r) => [x, y, r * (1 + 0.16 * Math.sin(t * 2.4 + x * 0.012 + y * 0.008))] });
    if ("hours" in at) {                                                                                 // one dot an hour, ten to a row or more
      const k = Math.min(hours, total), area = tall ? [60, 560, 600, 620] : [640, 90, 550, 540], cols = Math.max(5, Math.round(Math.sqrt(k * area[2] / area[3]))), rows = Math.ceil(k / cols), s = Math.min(area[2] / cols, area[3] / rows, 64), ox = area[0] + (area[2] - s * cols) / 2, oy = area[1] + (area[3] - s * rows) / 2;
      forms.push({ at: at.hours, d: 1.1, spread: 0.7, pts: fill(total, (i) => (i < k ? [ox + (i % cols + 0.5) * s, oy + (((i / cols) | 0) + 0.5) * s, s * 0.36, i % 9 === 4 ? C.cream : i % 7 === 2 ? C.blue : C.ink] : [ox + R() * s * cols, oy + s * rows / 2, 0, C.ink])), live: (i, t, x, y, r) => [x, y, r * (1 + 0.2 * Math.max(0, Math.sin(t * 2.6 - (x + y) * 0.009)))] });
    }
    // one big dot for each, the others in a loose band behind the words
    if ("stars" in at) forms.push({ at: at.stars, d: 1.1, spread: 0.6, pts: fill(total, (i) => (i < stars.length ? [lx + 14, starY(i) - 14, 15, C.red] : [R() * w, (tall ? 1010 : 610) + (R() - 0.5) * (tall ? 260 : 130), 2 + R() ** 2 * 9, [C.coral, C.amber, C.blue, C.sand, C.ink][(R() * 5) | 0]])), live: (i, t, x, y, r) => (i < stars.length ? [x, y, r * (1 + 0.12 * Math.sin(t * 3 - i))] : [x, y + Math.sin(x * 0.01 + t) * 14, r]) });
    let crowd = null;
    if ("people" in at) {
      const k = Math.min(members, 150), area = tall ? [50, 560, 620, 600] : [610, 80, 610, 560], cols = Math.max(4, Math.round(Math.sqrt(k * area[2] / area[3] * 1.15))), rows = Math.ceil(k / cols), sx = Math.min(area[2] / (cols + 0.5), 96), sy = Math.min(area[3] / rows, sx * 1.2), ox = area[0] + (area[2] - sx * (cols + 0.5)) / 2, oy = area[1] + (area[3] - sy * rows) / 2, me = Math.min(k - 1, (((rows - 1) / 2) | 0) * cols + (cols >> 1)), hue = [C.coral, C.amber, C.red, "#8c5f7c", "#7fa3c4", "#e0988b"];
      crowd = { k, me, sx, sy, spots: fill(k, (i) => { const row = (i / cols) | 0; return [ox + (i % cols + 0.5 + (row % 2) / 2) * sx, oy + (row + 0.34) * sy, i === me ? C.blue : hue[(R() * hue.length) | 0]]; }) };
      forms.push({ at: at.people, d: 1.1, spread: 0.5, pts: fill(total, (i) => { const p = crowd.spots[i % k]; return [p[0], p[1], i < k ? sy * 0.17 : 0, p[2]]; }), live: (i, t, x, y, r) => [x, y - (i === me ? hop(t) : 0), r] });
    }
    const hop = (t) => Math.abs(Math.sin(clamp((t - at.people - 2) / 1.2) * Math.PI * 2)) * 12;
    if ("year" in at) forms.push({ at: at.year, d: 1.2, spread: 0.5, pts: fill(total, (i) => [(i / total) * (w + 80) - 40, (tall ? 1060 : 590) + (R() - 0.5) * (tall ? 190 : 120), 3 + R() ** 2 * 10, [C.cream, C.ink, C.amber, C.blue, C.sand][(R() * 5) | 0]]), live: (i, t, x, y, r) => [((x + 40 + (t - at.year) * (16 + (i % 7) * 5)) % (w + 80)) - 40, y + Math.sin(x * 0.009 + t * 1.1) * (tall ? 60 : 46), r] });
    const MB = tall ? [230, 640, 260, 470] : [830, 95, 250, 530];
    // The letters are cut out of the flag; what is transparent stays empty, so the dots spell AWDP.
    forms.push({ at: at.thanks, d: 1.3, spread: 0.6, pts: o.mark ? stencil(total, ...MB, [C.coral, C.coral, C.coral, C.red], (g, bw, bh) => { const s = Math.min(bw / o.mark.width, bh / o.mark.height); g.imageSmoothingQuality = "high"; g.drawImage(o.mark, (bw - o.mark.width * s) / 2, (bh - o.mark.height * s) / 2, o.mark.width * s, o.mark.height * s); }) : petals, live: (i, t, x, y, r) => [x + Math.sin(t * 1.4 + y * 0.012) * 5, y, r] });
    const dots = makeDots(total, forms);
    const floods = [{ c: C.cream }], from = (k, x, y, col) => k in at && floods.push({ at: at[k], x, y, c: col });
    from("years", F[0], F[1], C.blue); from("hours", w, h, C.amber); from("stars", 0, 0, C.cream); from("people", w * 0.7, h, C.cream); from("year", 0, h, C.coral); from("thanks", w / 2, h, C.cream);
    const date = (i) => new Date(utc(data.joined) + i * 86400000).toISOString().slice(0, 10).replace(/-/g, ".");
    const ty = tall ? 190 : 0;

    return { dur, still: at.years + 3, draw(g, t) {
      ground(g, t, floods, w, h);
      if (crowd && t > at.people && t < until("people") + 0.6) crowd.spots.forEach(([x, y, col], i) => {        // shoulders under every head
        const p = back(seg(t, at.people + 1.15 + (i / crowd.k) * 0.5, 0.45)) * (1 - in3(seg(t, until("people"), 0.35))); if (p <= 0) return; const s = crowd.sy; g.fillStyle = col; g.beginPath(); const yy = y + s * 0.56 - (i === crowd.me ? hop(t) : 0); g.ellipse(x, yy, s * 0.31 * p, s * 0.34 * p, 0, Math.PI, TAU); g.fill();
      });
      dots(g, t);
      // 1 the day it began
      const e1 = at.grow - 0.1; say(g, t, date(0), lx, tall ? 260 : 350, tall ? 116 : 100, { at: 0.3, till: e1, color: C.blue, max: lw }); say(g, t, L.joined, lx, tall ? 340 : 420, 38, { at: 1.5, till: e1, weight: 700, max: lw });
      // 2 day after day
      const e2 = until("grow"), i = Math.max(0, Math.round((n - 1) * io3(seg(t, at.grow + 0.2, 4.2)))); if (t > at.grow) count(g, t, L, n, lx, tall ? ty : 270, lw, { at: at.grow + 0.2, run: 4.2, till: e2, lead: t > at.grow + 0.2 ? date(i) : "", color: C.ink, strong: C.red, note: n === shown ? L.dot : "", tall });
      // 3 so many years
      const e3 = until("years"), a3 = at.years + 0.7; say(g, t, data.name, tx, tall ? 850 : 285, 60, { at: a3, till: e3, color: C.cream, max: lw });
      say(g, t, L.years(ys), tx, tall ? 1010 : 430, 150, { at: a3 + 0.2, till: e3, color: C.amber, max: 540 });
      say(g, t, [data.unit, data.role].filter(Boolean).join(" · "), tx, tall ? 1082 : 500, 32, { at: a3 + 0.7, till: e3, color: C.cream, weight: 700, max: 560, step: 0.02 });
      // 4 hours
      if ("hours" in at && t > at.hours) { const a = at.hours + 0.6, e = until("hours"), s = Math.round(hours * out3(seg(t, a, 1.4))).toLocaleString("en-US"), size = Math.min(tall ? 220 : 200, lw * 0.78 / width(g, hours.toLocaleString("en-US"), 1, 900)), y = tall ? 380 : 400; say(g, t, L.hoursNote, lx, y - size * 0.78 - 34, 38, { at: a, till: e, weight: 700, max: lw }); g.save(); g.globalAlpha = seg(t, a, 0.3) * (1 - in3(seg(t, e, 0.35))); g.fillStyle = C.ink; g.font = `900 ${size}px ${FONT}`; g.fillText(s, lx, y); const ww = width(g, s, size, 900); g.font = `900 50px ${FONT}`; g.fillText(L.hours, lx + ww + 18, y); g.restore(); }
      // what they marked themselves in their work records
      if ("stars" in at) { const a = at.stars + 0.5, e = until("stars"), sw = w - lx * 2 - 60; say(g, t, L.starsTitle, lx, tall ? 260 : 170, tall ? 58 : 54, { at: a, till: e, max: w - 2 * lx }); stars.forEach((x, k) => { const [p, q] = cutTwo(g, x, tall ? 38 : 34, sw); say(g, t, p, lx + 50, starY(k), tall ? 38 : 34, { at: a + 0.6 + k * 1.1, till: e, weight: 700, max: sw }); if (q) say(g, t, q, lx + 50, starY(k) + (tall ? 50 : 42), tall ? 38 : 34, { at: a + 0.75 + k * 1.1, till: e, weight: 700, max: sw }); }); }
      // 5 the others
      if (crowd) { const a = at.people + 0.6, e = until("people"), [p, q] = L.with(members - 1), s = tall ? 70 : 62; say(g, t, p, lx, tall ? 250 : 320, s, { at: a, till: e, max: lw }); say(g, t, q, lx, tall ? 344 : 404, s, { at: a + 0.25, till: e, max: lw }); if (data.countries > 1) say(g, t, L.in(data.countries), lx, tall ? 420 : 474, 32, { at: a + 1.2, till: e, weight: 700, color: C.muted, max: lw });
        const [mx, my] = crowd.spots[crowd.me], b = back(seg(t, at.people + 2, 0.4)) * (1 - in3(seg(t, e, 0.3))); if (b > 0) { g.save(); g.translate(mx, my - crowd.sy * 0.2 - 10 - hop(t)); g.scale(b, b); g.font = `900 26px ${FONT}`; const ww = g.measureText(L.you).width + 30; box(g, -ww / 2, -46, ww, 42, 21, C.blue); g.beginPath(); g.moveTo(-8, -6); g.lineTo(8, -6); g.lineTo(0, 6); g.fill(); g.fillStyle = C.cream; g.textAlign = "center"; g.fillText(L.you, 0, -16); g.restore(); } }
      // 6 the year of the organisation
      if ("year" in at) { const a = at.year + 0.5, e = until("year"); say(g, t, L.yearTitle, lx, tall ? 210 : 170, tall ? 60 : 56, { at: a, till: e, max: w - 2 * lx }); const m = year.length, cw = (w - 2 * lx) / m, size = Math.min(tall ? 150 : 140, ...year.map((x) => (tall ? lw : cw - 48) / width(g, x.n.toLocaleString("en-US"), 1, 900)));
        if (!MUTE) year.forEach((x, k) => { const s = Math.round(x.n * out3(seg(t, a + 0.35 + k * 0.25, 1.3))).toLocaleString("en-US"), X = tall ? lx : lx + k * cw, Y = tall ? 390 + k * 220 : 370; g.save(); g.globalAlpha = seg(t, a + 0.35 + k * 0.25, 0.3) * (1 - in3(seg(t, e, 0.35))); g.fillStyle = C.cream; g.font = `900 ${size}px ${FONT}`; g.fillText(s, X, Y); g.restore(); say(g, t, x[o.lang] || x.zh, X, Y + 52, 30, { at: a + 0.6 + k * 0.25, till: e, weight: 700, max: tall ? lw : cw - 30, step: 0.02 }); }); }
      // 7 thanks
      const a7 = at.thanks + 0.8, one = L.thanks + data.name + L.stop, two = width(g, one, 80, 900) > lw; const y7 = tall ? 250 : 320;
      if (two) { say(g, t, L.thanks.trim(), lx, y7, 88, { at: a7, max: lw }); say(g, t, data.name + L.stop, lx, y7 + 108, 88, { at: a7 + 0.25, color: C.red, max: lw }); } else say(g, t, one, lx, y7 + 54, 80, { at: a7, max: lw });
      const ys_ = y7 + (two ? 190 : 140); say(g, t, L.from, lx, ys_, 34, { at: a7 + 0.8, weight: 700, max: lw }); say(g, t, L.org, lx, ys_ + 44, 24, { at: a7 + 1.1, weight: 500, color: C.muted, max: lw });
    } };
  }

  // ------------------------------------------------------------ music: [when, midi, length, loudness, voice], played by a small music box
  function birthdayNotes(dur) {
    const b = 0.43, out = [["blow", 2.75]]; let t = 3.55; const M = [[67, .75], [67, .25], [69, 1], [67, 1], [72, 1], [71, 2], [67, .75], [67, .25], [69, 1], [67, 1], [74, 1], [72, 2], [67, .75], [67, .25], [79, 1], [76, 1], [72, 1], [71, 1], [69, 1.25], [77, .75], [77, .25], [76, 1], [72, 1], [74, 1], [72, 3]];
    for (const [m, l] of M) { out.push([t, m + 12, l * b + 1.2, 0.5, "box"]); t += l * b; }
    [[1, 48, 55, 64], [4, 43, 55, 65], [7, 43, 53, 59], [10, 48, 55, 64], [13, 48, 55, 58], [16, 41, 57, 60], [19.25, 48, 55, 64], [21, 43, 53, 59], [22.25, 48, 55, 64]].forEach(([k, lo, x, y]) => { const s = 3.55 + k * b; out.push([s, lo, 1.8, 0.42, "low"], [s + b, x + 12, 1.1, 0.16, "box"], [s + 2 * b, y + 12, 1.1, 0.16, "box"]); });
    [72, 76, 79, 84].forEach((m, i) => out.push([Math.min(t - 0.4, dur - 2.6) + i * 0.13, m + 12, 2.4, 0.26, "box"])); return out;
  }
  function anniversaryNotes(dur) {                                                                    // our own tune: four chords and a small melody over them
    const b = 0.33, bar = 8 * b, out = [], CH = [[48, 55, 60, 64, 67], [43, 55, 59, 62, 67], [45, 57, 60, 64, 69], [41, 53, 57, 60, 65]], TUNE = [[76, 0], [79, 3], [84, 4], [83, 0], [79, 3], [74, 6], [72, 0], [76, 3], [81, 4], [79, 0], [77, 2], [76, 4], [72, 6]], per = [3, 3, 3, 4]; let k = 0;
    for (let s = 0.3; s < dur - 3.4; s += bar, k++) { const ch = CH[k % 4], full = k >= 2; out.push([s, ch[0], bar + 0.6, 0.4, "low"]); [1, 2, 3, 4, 3, 2, 3, 2].forEach((j, i) => out.push([s + i * b, ch[j] + 12, 1, full ? 0.15 : 0.22, "box"]));
      if (full) { const q = k % 4, i0 = per.slice(0, q).reduce((a, x) => a + x, 0); TUNE.slice(i0, i0 + per[q]).forEach(([m, i]) => out.push([s + i * b, m + (k % 8 >= 6 ? 0 : 0), 1.8, 0.42, "box"])); } }
    const end = dur - 2.9; [48, 55, 64, 72, 76, 84].forEach((m, i) => out.push([end + i * 0.09, m + (i > 1 ? 12 : 0), 2.8, i ? 0.24 : 0.4, i ? "box" : "low"])); return out;
  }
  function perform(ac, to, notes, from) {                                                             // everything from second `from` on
    const t0 = ac.currentTime + 0.06, bus = ac.createGain(); bus.gain.value = 0.55; bus.connect(to);
    for (const [a, m, len, v, voice] of notes.map((x) => (x[0] === "blow" ? [x[1], 0, 0.5, 0.22, "blow"] : x))) {
      if (a < from) continue; const s = t0 + a - from;
      if (voice === "blow") { const buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = buf.getChannelData(0), R = rng(2); for (let i = 0; i < d.length; i++) d[i] = (R() * 2 - 1) * Math.sin((i / d.length) * Math.PI) ** 2; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = buf; f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.7; g.gain.value = v; n.connect(f).connect(g).connect(bus); n.start(s); continue; }
      const hz = 440 * 2 ** ((m - 69) / 12);
      for (const [k, amp, dec] of voice === "box" ? [[1, 1, 1], [3, 0.22, 0.35], [5.4, 0.07, 0.12]] : [[1, 1, 1], [2, 0.3, 0.6]]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; o.frequency.value = hz * k; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v * amp, s + (voice === "box" ? 0.004 : 0.03)); g.gain.exponentialRampToValueAtTime(0.0004, s + len * dec); o.connect(g).connect(bus); o.start(s); o.stop(s + len * dec + 0.05); }
    }
    return bus;
  }

  // ------------------------------------------------------------ putting it together
  const film = (o) => { const w = o.portrait ? 720 : 1280, h = o.portrait ? 1280 : 720, L = W[o.lang] || W.zh, f = (o.kind === "anniversary" ? anniversary : birthday)(o, L, w, h); return { ...f, w, h, notes: (o.kind === "anniversary" ? anniversaryNotes : birthdayNotes)(f.dur) }; };
  const image = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  // Fonts and pictures first: a canvas does not wait for them, and the dots are laid out from the letters. The fixed words have a
  // small font of their own; a name, a unit or a role with other characters takes the slices of the site's Noto Sans SC that have
  // them (setup/celebrate-fonts.py). On a slow line the film starts after FONT_WAIT with the fonts of the computer.
  const FONT_WAIT = 6000, faces = new Map(); let slices = null;
  const face = (family, file, weight, range) => { const k = `${family}|${file}`; if (!faces.has(k)) { const x = new FontFace(family, `url(${file})`, { weight: String(weight), ...(range ? { unicodeRange: range } : {}) }); document.fonts.add(x); faces.set(k, x.load().catch(() => {})); } return faces.get(k); };
  const inRange = (range, c) => range.split(",").some((x) => { const [a, b] = x.slice(2).split("-"); return c >= parseInt(a, 16) && c <= parseInt(b || a, 16); });
  async function fonts(text) {
    const own = [500, 700, 900].flatMap((x) => [face("Cel Lato", `/fonts/lato-${x === 500 ? 400 : x}.woff`, x), face("Cel SC", `/desk/celebrate/sc-${x}.woff2?v=1`, x)]), chars = [...new Set(text)].map((c) => c.codePointAt(0)).filter((c) => c > 0x2e7f);
    if (chars.length) { slices ||= fetch("/desk/celebrate/slices.json?v=1").then((r) => r.json()).catch(() => { slices = null; return { own: "", slices: {} }; }); const s = await slices, need = new Set(); for (const c of chars) if (!s.own || !inRange(s.own, c)) { const n = Object.keys(s.slices).find((k) => inRange(s.slices[k], c)); if (n) need.add(n); }
      for (const n of need) for (const x of [700, 900]) own.push(face("Cel SC more", `/fonts/gf/noto-sans-sc-${n}-${x}-normal.woff2`, x, s.slices[n])); }
    await Promise.all(own);
  }
  async function ready(o) {
    const d = o.data, all = Promise.all([image(`/img/awdpi-logo-${o.lang === "en" ? "en" : "zh"}.png`), image("/img/awdpi-mark.png"), fonts([d.name, d.unit, d.role].join(""))]).catch(() => []);
    const [logo, mark] = await Promise.race([all, new Promise((ok) => setTimeout(() => ok([]), FONT_WAIT))]); widths.clear(); return { ...o, logo, mark };
  }
  const VIDEO = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];

  async function mount(root, options) {
    const o = await ready(options), f = film(o), T = o.words || { play: "播放", pause: "暂停", again: "重播", on: "打开音乐", off: "关闭音乐", save: "保存视频", saving: (p) => `正在保存 ${p}%`, keep: "保存期间请勿切换窗口。", no: "这个浏览器不能保存视频，请换用 Edge 或 Chrome。" };
    const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === "button") e.type = "button"; return e; };
    const cv = make("canvas", "cel-screen"), bar = make("div", "cel-bar"), go = make("button", "cel-btn"), track = make("input", "cel-track"), snd = make("button", "cel-btn"), save = make("button", "cel-btn", T.save), note = make("p", "cel-note"); track.type = "range"; track.min = 0; track.max = f.dur; track.step = 0.01; track.setAttribute("aria-label", T.play); note.setAttribute("role", "status");
    cv.setAttribute("role", "img"); cv.setAttribute("aria-label", `${o.data.name} · AWDPI`); cv.style.aspectRatio = `${f.w} / ${f.h}`; bar.append(go, track, snd, save); root.replaceChildren(cv, bar, note);
    const g = cv.getContext("2d"); let t = 0, on = false, last = 0, raf = 0, ac = null, bus = null, sound = false, busy = false, dead = false;
    const size = () => { const r = cv.getBoundingClientRect(), k = Math.min(3, Math.max(1, (r.width * (devicePixelRatio || 1)) / f.w)); cv.width = Math.round(f.w * k); cv.height = Math.round(f.h * k); paint(); };
    const paint = () => { g.setTransform(cv.width / f.w, 0, 0, cv.height / f.h, 0, 0); f.draw(g, t); track.value = t; };
    const label = () => { go.textContent = on ? T.pause : t >= f.dur ? T.again : T.play; snd.textContent = sound ? T.off : T.on; snd.setAttribute("aria-pressed", sound); };
    const hush = () => { if (bus) { bus.disconnect(); bus = null; } };
    const music = () => { hush(); if (sound && on) { ac ||= new AudioContext(); ac.resume(); bus = perform(ac, ac.destination, f.notes, t); } };
    const tick = (now) => { if (!on || dead) return; t = Math.min(f.dur, t + Math.min(0.1, (now - last) / 1000)); last = now; paint(); if (t >= f.dur) { on = false; label(); o.onend?.(); } else raf = requestAnimationFrame(tick); };
    const play = (from) => { if (busy) return; if (from != null) t = from; if (t >= f.dur) t = 0; on = true; last = performance.now(); label(); music(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); };
    const pause = () => { on = false; hush(); label(); };
    go.onclick = () => (on ? pause() : play()); cv.onclick = go.onclick; snd.onclick = () => { sound = !sound; label(); music(); }; track.oninput = () => { const was = on; pause(); t = Number(track.value); paint(); if (was) play(); else label(); };
    // Recorded here in the browser, in the time it takes to play, always with the music.
    async function record() {
      const type = window.MediaRecorder && HTMLCanvasElement.prototype.captureStream ? VIDEO.find((x) => MediaRecorder.isTypeSupported(x)) : null; if (!type) { note.textContent = T.no; return null; }
      pause(); busy = true; save.disabled = go.disabled = snd.disabled = track.disabled = true; note.textContent = T.keep; const c = document.createElement("canvas"), k = 1.5; c.width = f.w * k; c.height = f.h * k; const cg = c.getContext("2d"); cg.setTransform(k, 0, 0, k, 0, 0); f.draw(cg, 0);
      ac ||= new AudioContext(); await ac.resume(); const sink = ac.createMediaStreamDestination(), st = c.captureStream(30); st.addTrack(sink.stream.getAudioTracks()[0]); const rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 4.5e6 }), parts = []; rec.ondataavailable = (e) => e.data.size && parts.push(e.data); const done = new Promise((ok) => { rec.onstop = ok; });
      rec.start(500); const b = perform(ac, sink, f.notes, 0), t0 = performance.now(); await new Promise((ok) => { const step = () => { const s = (performance.now() - t0) / 1000; f.draw(cg, Math.min(s, f.dur)); save.textContent = T.saving(Math.min(100, Math.round((s / f.dur) * 100))); if (s >= f.dur + 0.3 || dead) ok(); else requestAnimationFrame(step); }; step(); });
      rec.stop(); await done; b.disconnect(); busy = false; save.disabled = go.disabled = snd.disabled = track.disabled = false; save.textContent = T.save; note.textContent = ""; return dead ? null : new Blob(parts, { type: type.split(";")[0] });
    }
    save.onclick = async () => { const b = await record(); if (!b) return; const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `AWDPI-${o.kind}-${o.data.name}.${b.type.includes("mp4") ? "mp4" : "webm"}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
    const ro = new ResizeObserver(size); ro.observe(cv); t = f.still; size(); t = 0; label(); if (o.autoplay) play(0);
    return { film: f, play, pause, record, seek: (x) => { pause(); t = x; paint(); label(); }, close: () => { dead = true; pause(); ro.disconnect(); ac?.close(); root.replaceChildren(); } };
  }
  const WORDS_EN = { play: "Play", pause: "Pause", again: "Play again", on: "Music on", off: "Music off", save: "Save as video", saving: (p) => `Saving ${p}%`, keep: "Please stay on this window while it is being saved.", no: "This browser cannot save videos. Please use Edge or Chrome." };
  window.Celebrate = { WORDS_EN, film, mount, wordless: (v) => { MUTE = v; }, ready, daysBetween, yearsBetween };
})();
