// 官网文章阅读量: tells tools/story-reads that this article was read, once per page, after ten seconds on screen.
// Sends the name of the article and nothing else; keeps nothing in the browser. See the privacy page.
(() => {
  const el = document.querySelector("[data-read]"); if (!el || !el.dataset.endpoint) return;
  let left = 10, t = 0;
  const tick = () => { if (document.visibilityState !== "visible") return; if (--left > 0) return; clearInterval(t); fetch(el.dataset.endpoint, { method: "POST", body: JSON.stringify({ a: el.dataset.read }), credentials: "omit", referrerPolicy: "no-referrer", keepalive: true }).catch(() => {}); };
  t = setInterval(tick, 1000);
})();
