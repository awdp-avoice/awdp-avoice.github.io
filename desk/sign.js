// The signature under a 推荐信 (12-26): a photo of one on paper, drawn on the screen, or the name in a handwriting font.
// Whichever way, value() is a PNG with a clear background, cut to the ink. Nothing is sent from here.
"use strict";
window.AWDPISign = ({ el, group, field, check, msgLine, key, names = [], en = false }) => {
  const INK = "#1c2454", MAX_URL = 400000, DIR = "/desk/sign/";
  const FACES = { "zhi-mang-xing": "行书", "liu-jian-mao-cao": "草书", "long-cang": "行楷", "great-vibes": "典雅", "herr-von-muellerhoff": "流畅", "mrs-saint-delafield": "随性", "dancing-script": "清晰" };
  const blank = (w, h) => { const c = el("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

  // Cut to the ink and made small enough. Specks of dust do not count towards the edge. "" when there is no ink.
  function trim(c, least = 2) {
    const w = c.width, h = c.height, p = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data, rows = new Uint32Array(h), cols = new Uint32Array(w); let ink = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (p[(y * w + x) * 4 + 3] > 90) { rows[y]++; cols[x]++; ink++; }
    const span = (a) => [a.findIndex((n) => n >= least), a.length - 1 - [...a].reverse().findIndex((n) => n >= least)]; const [y0, y1] = span(rows), [x0, x1] = span(cols);
    if (ink < 60 || y0 < 0 || x0 < 0 || y1 <= y0 || x1 <= x0) return { url: "", part: 0 };
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1; let k = Math.min(1, 800 / cw, 320 / ch);
    for (let i = 0; i < 5; i++, k *= 0.75) { const o = blank(cw * k, ch * k), q = o.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(c, x0, y0, cw, ch, 0, 0, o.width, o.height); const url = o.toDataURL("image/png"); if (url.length < MAX_URL) return { url, part: ink / (w * h) }; }
    throw new Error("图片过大，请重新上传");
  }

  // 1. A photo or scan: what is clearly darker than the paper around it stays.
  async function fromPhoto(file) {
    if (!/^image\//.test(file.type)) throw new Error("请上传图片，支持 PNG 和 JPG");
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("无法读取图片，请使用 PNG 或 JPG"); });
    const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height)), c = blank(bmp.width * k, bmp.height * k), w = c.width, h = c.height;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(bmp, 0, 0, w, h); const im = g.getImageData(0, 0, w, h), p = im.data;
    let clear = 0; for (let i = 3; i < p.length; i += 4) if (p[i] < 128) clear++;
    if (clear < w * h * 0.2) {
      const B = 48, bw = Math.ceil(w / B), bh = Math.ceil(h / B), paper = new Float32Array(bw * bh); const lum = (i) => 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
      for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { const v = []; for (let y = by * B; y < Math.min(h, by * B + B); y += 3) for (let x = bx * B; x < Math.min(w, bx * B + B); x += 3) v.push(lum((y * w + x) * 4)); v.sort((a, b) => a - b); paper[by * bw + bx] = v[Math.floor(v.length * 0.8)] || 255; }
      const at = (x, y) => paper[Math.min(bh - 1, Math.max(0, y)) * bw + Math.min(bw - 1, Math.max(0, x))];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const fx = x / B - 0.5, fy = y / B - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), dx = fx - x0, dy = fy - y0; const bg = (at(x0, y0) * (1 - dx) + at(x0 + 1, y0) * dx) * (1 - dy) + (at(x0, y0 + 1) * (1 - dx) + at(x0 + 1, y0 + 1) * dx) * dy;
        const i = (y * w + x) * 4; p[i + 3] = Math.round(Math.min(1, Math.max(0, (0.86 - lum(i) / Math.max(60, bg)) / 0.3)) * 255);
      }
      g.putImageData(im, 0, 0);
    }
    const { url, part } = trim(c);
    if (!url) throw new Error("没有认出签名，请用深色笔写在白纸上，再拍一张");
    if (part > 0.5) throw new Error("图片里深色太多，请只拍签名部分");
    return url;
  }

  // 2. Drawn with a mouse, a pen or a finger: the faster the thinner, as with ink.
  function pad(done) {
    const c = el("canvas", { class: "sig-pad", role: "img", "aria-label": "手写签名区" }); let strokes = [], cur = null;
    const size = () => { const w = c.clientWidth, h = c.clientHeight, k = Math.max(2, devicePixelRatio || 1); if (!w || (c.width === Math.round(w * k) && c.height === Math.round(h * k))) return; c.width = Math.round(w * k); c.height = Math.round(h * k); redraw(); };
    const k = () => c.width / (c.clientWidth || 1);
    function line(g, s, from = 1) {
      g.strokeStyle = g.fillStyle = INK; g.lineCap = g.lineJoin = "round"; const z = k();
      if (s.length === 1) { g.beginPath(); g.arc(s[0].x * z, s[0].y * z, 1.7 * z, 0, 7); g.fill(); return; }
      for (let i = from; i < s.length; i++) { const a = s[i - 2] || s[i - 1], b = s[i - 1], d = s[i]; g.lineWidth = d.w * z; g.beginPath(); g.moveTo((a.x + b.x) / 2 * z, (a.y + b.y) / 2 * z); g.quadraticCurveTo(b.x * z, b.y * z, (b.x + d.x) / 2 * z, (b.y + d.y) / 2 * z); g.stroke(); }
      if (from === 1) { const b = s.at(-2), d = s.at(-1); g.beginPath(); g.moveTo((b.x + d.x) / 2 * z, (b.y + d.y) / 2 * z); g.lineTo(d.x * z, d.y * z); g.stroke(); } // up to where the pen was lifted
    }
    const redraw = () => { const g = c.getContext("2d"); g.clearRect(0, 0, c.width, c.height); strokes.forEach((s) => line(g, s)); };
    const point = (e) => { const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, l = cur?.at(-1); if (!l) return { x, y, t: e.timeStamp, w: 3 }; const d = Math.hypot(x - l.x, y - l.y), v = d / Math.max(1, e.timeStamp - l.t); return { x, y, t: e.timeStamp, d, w: l.w * 0.7 + 0.3 * Math.max(1.5, Math.min(4, 4.2 - v * 1.5)) }; };
    const out = () => { const n = strokes.length; undo.disabled = wipe.disabled = !n; done(n ? trim(c, 1).url : ""); };
    c.addEventListener("pointerdown", (e) => { if (e.button) return; e.preventDefault(); size(); c.setPointerCapture(e.pointerId); cur = []; cur.push(point(e)); });
    c.addEventListener("pointermove", (e) => { if (!cur) return; const all = e.getCoalescedEvents?.() || []; for (const x of all.length ? all : [e]) { const q = point(x); if (q.d < 1.2) continue; cur.push(q); line(c.getContext("2d"), cur, cur.length - 1); } });
    const end = () => { if (!cur) return; strokes.push(cur); cur = null; redraw(); out(); };
    c.addEventListener("pointerup", end); c.addEventListener("pointercancel", end);
    const undo = el("button", { class: "btn small", type: "button", disabled: true, onclick: () => { strokes.pop(); redraw(); out(); } }, "撤销一笔"), wipe = el("button", { class: "btn small", type: "button", disabled: true, onclick: () => { strokes = []; redraw(); out(); } }, "清空");
    return { el: [c, el("small", null, "用鼠标、触控笔或手指在框内签名"), el("div", { class: "actions" }, undo, wipe)], open: size, clear: () => { strokes = []; redraw(); undo.disabled = wipe.disabled = true; }, now: () => (strokes.length ? trim(c, 1).url : "") };
  }

  // 3. The name in a handwriting font. Only the part of a font that holds these characters is fetched.
  let LIST = null; const READY = new Map();
  const list = () => (LIST ||= fetch(`${DIR}fonts.json`).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).catch(() => { LIST = null; throw new Error("字体加载失败，请稍后重试"); }));
  const holds = (ranges, n) => ranges.split(",").some((x) => { const [a, b = a] = x.split("-"); return n >= parseInt(a, 16) && n <= parseInt(b, 16); });
  async function typed(font, name) {
    const need = [...new Set([...name].filter((ch) => ch.trim()))].map((ch) => ch.codePointAt(0)); const files = new Set(), miss = [];
    for (const n of need) { const f = font.files.find(([, r]) => holds(r, n)); if (f) files.add(f[0]); else miss.push(String.fromCodePoint(n)); }
    if (miss.length) return { miss };
    const family = `Sign ${font.name}`;
    await Promise.all([...files].map((f) => { if (!READY.has(f)) READY.set(f, new FontFace(family, `url(${DIR}${f})`, { unicodeRange: font.files.find(([x]) => x === f)[1].split(",").map((x) => `U+${x}`).join(",") }).load().then((face) => document.fonts.add(face)).catch(() => { READY.delete(f); throw new Error("字体加载失败，请稍后重试"); })); return READY.get(f); }));
    const c = blank(10, 10), g = c.getContext("2d"), f = `140px "${family}"`; g.font = f; c.width = Math.min(4000, g.measureText(name).width + 200); c.height = 420; g.font = f; g.fillStyle = INK; g.fillText(name, 100, 250);
    return { url: trim(c, 1).url };
  }
  function typing(done) {
    const pick = names.filter(Boolean), input = el("input", { type: "text", maxlength: 40, value: (en ? pick.find((n) => /^[\x20-\u024f]+$/.test(n)) : "") || pick[0] || "", autocomplete: "off", spellcheck: "false" });
    const box = el("div", { class: "sig-fonts", role: "radiogroup", "aria-label": "签名字体" }), m = msgLine(); let run = 0, chosen = "", timer = 0, last = "";
    async function draw(auto = false) {
      const me = ++run, name = input.value.replace(/\s+/g, " ").trim(); last = ""; if (!name) { box.replaceChildren(); m.say(""); return done("", auto); }
      try {
        const zh = /[\u3400-\u9fff]/.test(name), fonts = (await list()).filter((f) => (f.script === "zh") === zh); const made = await Promise.all(fonts.map((f) => typed(f, name))); if (me !== run) return null;
        const ok = fonts.map((f, i) => ({ f, ...made[i] })).filter((x) => x.url);
        if (!ok.length) { box.replaceChildren(); m.say(`这些字体里没有「${[...new Set(made.flatMap((x) => x.miss || []))].join("")}」，请改用手写或上传照片`, true); return done("", auto); }
        m.say(""); if (!ok.some((x) => x.f.name === chosen)) chosen = ok[0].f.name;
        const use = (x, peek = false) => { chosen = x.f.name; last = x.url; [...box.children].forEach((b) => b.setAttribute("aria-checked", String(b.dataset.f === chosen))); done(last, peek); };
        box.replaceChildren(...ok.map((x) => el("button", { type: "button", role: "radio", class: "sig-font", "data-f": x.f.name, "aria-checked": "false", onclick: () => use(x) }, el("img", { src: x.url, alt: "" }), el("small", null, FACES[x.f.name])))); use(ok.find((x) => x.f.name === chosen), auto);
      } catch (e) { if (me === run) { m.say(e.message, true); done("", auto); } }
      return null;
    }
    input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => draw(), 300); });
    return { el: [field("姓名", input), box, m], open: () => (last ? null : draw(true)), now: () => "" };
  }

  // ---- the three together
  let sig = ""; try { sig = localStorage.getItem(key) || ""; } catch { /* no storage: asked each time */ }
  const keep = el("input", { type: "checkbox", checked: !!sig });
  const store = () => { try { if (keep.checked && sig) localStorage.setItem(key, sig); else localStorage.removeItem(key); } catch { /* the letter is made all the same */ } };
  const shown = el("div", { class: "sig-box" });
  const put = (v) => { sig = v; store(); shown.hidden = !sig; tabs.classList.remove("bad-field"); shown.replaceChildren(...(sig ? [el("small", null, "信上的签名"), el("img", { src: sig, alt: "签名" }), el("button", { class: "btn small", type: "button", onclick: () => { keep.checked = false; MODES[1][2].clear(); put(""); } }, "移除")] : [])); };
  const file = el("input", { type: "file", accept: "image/*", id: "sig-file" }), fm = msgLine();
  file.addEventListener("change", async () => { const x = file.files[0]; file.value = ""; if (!x) return; try { fm.say("正在处理…"); put(await fromPhoto(x)); fm.say(""); } catch (e) { fm.say(e.message, true); } });
  const MODES = [["photo", "上传照片", { el: [el("div", { class: "field" }, el("label", { for: "sig-file" }, "签名照片"), file, el("small", null, "用深色笔写在白纸上拍照即可，系统会去掉背景")), fm] }], ["draw", "手写", pad(put)], ["type", "输入姓名", typing((v, peek) => { if (!peek || !sig) put(v); })]];
  const panes = MODES.map(([k, , x]) => el("div", { class: "sig-pane", id: `sig-${k}`, role: "tabpanel", hidden: true }, x.el));
  const tabs = el("div", { class: "seg", role: "tablist", "aria-label": "签名方式" }, MODES.map(([k, label], i) => el("button", { type: "button", role: "tab", "aria-controls": `sig-${k}`, "aria-selected": "false", onclick: () => open(i) }, label)));
  // Opening a way of signing changes nothing by itself, except that the typed name is used when there is no signature yet.
  function open(i) { [...tabs.children].forEach((b, n) => b.setAttribute("aria-selected", String(n === i))); panes.forEach((p, n) => { p.hidden = n !== i; }); const x = MODES[i][2]; if (x.now?.()) put(x.now()); x.open?.(); }
  keep.addEventListener("change", store); put(sig); open(0);
  return { el: el("div", { class: "sig" }, tabs, panes, shown, check(keep, "在这台设备上保存，下次直接使用")), value: () => sig, missing: () => { tabs.classList.add("bad-field"); tabs.scrollIntoView({ block: "center" }); } };
};
