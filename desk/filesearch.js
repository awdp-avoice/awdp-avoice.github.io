// AWDPI 工作台 · 文件搜索 (12-22): searches the files of every AWDPI tenant as the person who is signed in, and puts the
// results together. Loaded with the workbench, used only by the 文件 page, and only for management.
//
// A sign-in of its own, apart from the workbench's: Entra app 「AWDPI 文件搜索」 (single-page app, UK + US tenant), one
// delegated permission, Files.Read.All. Microsoft answers with what this person may open and nothing else; nothing goes
// through our backend and nothing is kept. One sign-in serves all tenants: the refresh token is redeemed at each tenant.
// The refresh token lives in sessionStorage (gone with the tab), access tokens in memory only.
"use strict";

(() => {
  const root = document.getElementById("app");
  const CLIENT = root?.dataset.filesClient;
  const KEY = "awdpi.files"; const PKCE = "awdpi.files.pkce";
  const REDIRECT = location.origin + "/desk/"; const SCOPE = "https://graph.microsoft.com/Files.Read.All openid profile offline_access";
  const auth = (tenant) => `https://login.microsoftonline.com/${tenant}/oauth2/v2.0`;
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const rand = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));
  const read = (k) => { try { return JSON.parse(sessionStorage.getItem(k) || "null"); } catch { return null; } };
  const access = new Map(); // tenant → { token, exp }
  let failed = "";

  class Stop extends Error { constructor(code) { super(code); this.code = code; } }
  // What Microsoft's error numbers mean here: signin (once more, e.g. two-step verification of that tenant), absent (this
  // person has no account there), consent (the tenant's admin has not agreed to the app).
  const reason = (j) => {
    const t = `${j?.error || ""} ${j?.error_description || ""}`;
    if (/AADSTS(50020|50034|51004|90072)/.test(t)) return "absent";
    if (/AADSTS(65001|650052|700016|500011)/.test(t)) return "consent";
    return "signin";
  };
  async function redeem(tenant, params, who) {
    const r = await fetch(`${auth(tenant)}/token`, { method: "POST", body: new URLSearchParams({ client_id: CLIENT, scope: SCOPE, ...params }) });
    const j = await r.json().catch(() => ({}));
    if (!j.access_token) throw new Stop(reason(j));
    if (j.refresh_token) sessionStorage.setItem(KEY, JSON.stringify({ rt: j.refresh_token, who: who ?? read(KEY)?.who }));
    access.set(tenant, { token: j.access_token, exp: Date.now() + (Number(j.expires_in) - 120) * 1000 });
    return j.access_token;
  }
  async function tokenFor(tenant) {
    const a = access.get(tenant); if (a && a.exp > Date.now()) return a.token;
    const s = read(KEY); if (!s?.rt) throw new Stop("signin");
    return redeem(tenant, { grant_type: "refresh_token", refresh_token: s.rt });
  }
  async function signIn(tenant, hint) {
    const verifier = rand(48); const state = `files.${rand(16)}`;
    sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state, tenant, who: hint, back: location.hash || "#/files" }));
    const challenge = b64u(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    location.assign(`${auth(tenant)}/authorize?${new URLSearchParams({ client_id: CLIENT, response_type: "code", redirect_uri: REDIRECT, response_mode: "query", scope: SCOPE,
      code_challenge: challenge, code_challenge_method: "S256", state, ...(hint ? { login_hint: hint } : {}) })}`);
  }
  // Back from Microsoft: this runs before desk.js, which must not take our answer for its own.
  let coming = Promise.resolve();
  const q = new URLSearchParams(location.search);
  if (/^files\./.test(q.get("state") || "")) {
    const saved = read(PKCE); sessionStorage.removeItem(PKCE);
    history.replaceState(null, "", "/desk/" + (saved?.back || "#/files"));
    if (!saved || saved.state !== q.get("state")) failed = "state";
    else if (q.has("error")) failed = reason({ error: q.get("error"), error_description: q.get("error_description") });
    else coming = redeem(saved.tenant, { grant_type: "authorization_code", code: q.get("code"), redirect_uri: REDIRECT, code_verifier: saved.verifier }, saved.who).catch((e) => { failed = e.code || "signin"; });
  }

  // ------------------------------------------------------------ the question to Microsoft Search (pure, tested)
  const quote = (s) => `"${s.replace(/["\\]/g, " ").trim()}"`;
  // by "name": every word starts a word of the file name (title: some file types are found only by it); by "text": every
  // word is in the text. Two questions, not one with OR: next to a plain phrase Microsoft drops the files that match
  // only by name (seen 12-23, a Chinese file name was never found). Operators people type are taken as words.
  function kql(text, { only = [], without = [], by = "name" } = {}) {
    const words = String(text || "").replace(/["“”():*]/g, " ").split(/\s+/).filter(Boolean).slice(0, 12);
    const parts = words.map((w) => (by === "text" ? quote(w) : `(filename:${quote(`${w}*`)} OR title:${quote(`${w}*`)})`));
    if (only.length) parts.push(`(${only.map((u) => `path:${quote(u)}`).join(" OR ")})`); // a "*" at the end stays: quote() keeps it
    parts.push("IsDocument:1", ...["url", "aspx", "one", "onetoc2"].map((x) => `NOT FileExtension:${x}`), ...without.map((u) => `NOT path:${quote(u)}`));
    return parts.join(" AND ").replace(/ AND NOT /g, " NOT ");
  }
  const plain = (s) => String(s || "").replace(/<ddd\s*\/?>/g, " … ").replace(/<\/?c\d+>/g, "").replace(/\s+/g, " ").trim();
  const FIELDS = ["filename", "path", "lastModifiedTime", "siteTitle", "spSiteURL", "modifiedBy"];
  // A hit → what the page shows. path is https://…/sites/<site>/<library>/<folders…>/<file>, not encoded.
  function shape(h, tenant, text) {
    const f = h.resource?.listItem?.fields || {}; const site = String(f.spSiteURL || "").replace(/\/$/, ""); const path = String(f.path || "");
    if (!path || !site || /-my\.sharepoint\.com/i.test(path)) return null;
    const inside = path.slice(site.length + 1).split("/"); inside.shift(); const name = inside.pop() || f.filename || "";
    return { tenant, site, siteTitle: f.siteTitle || "", name, folder: inside.join(" / "), url: `${encodeURI(path).replace(/#/g, "%23").replace(/\?/g, "%3F")}?web=1`,
      at: f.lastModifiedTime || "", by: f.modifiedBy || "", summary: text ? plain(h.summary) : "", rank: h.rank || 0 };
  }
  // The department and level of a hit. places: what GET /v1/files gives. A private channel has a site of its own, called
  // like its Team plus "-" and the channel. Sites nobody registered: a Team (AWDPI · …) is L2, anything else is 未登记.
  function where(hit, places) {
    const site = hit.site.toLowerCase(); const p = places.find((x) => x.url.toLowerCase() === site);
    if (p) return { name: p.name, level: p.level };
    const t = places.filter((x) => x.title && hit.siteTitle.startsWith(`${x.title}-`) && site.startsWith(`${x.url.toLowerCase()}-`)).sort((a, b) => b.title.length - a.title.length)[0];
    if (t) return { name: t.name, channel: hit.siteTitle.slice(t.title.length + 1), level: "L3" };
    return { name: hit.siteTitle.replace(/^AWDPI · /, "") || site.split("/").pop(), level: /^AWDPI · /.test(hit.siteTitle) ? "L2" : "未登记" };
  }

  async function ask(t, token, queryString, text, from, size) {
    const body = { requests: [{ entityTypes: ["driveItem"], query: { queryString }, from, size, fields: FIELDS, ...(text ? {} : { sortProperties: [{ name: "lastModifiedDateTime", isDescending: true }] }) }] };
    const r = await fetch("https://graph.microsoft.com/v1.0/search/query", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (r.status === 401) { access.delete(t.id); throw new Stop("signin"); }
    if (!r.ok) throw new Stop(r.status === 429 ? "busy" : "error");
    const c = j?.value?.[0]?.hitsContainers?.[0];
    return { more: !!c?.moreResultsAvailable, hits: (c?.hits || []).map((h) => shape(h, t.key, text)).filter(Boolean) };
  }
  // Found by name first, then by text, each file once.
  const merge = (lists) => { const seen = new Set(); return lists.flat().filter((h) => !seen.has(h.url) && seen.add(h.url)).map((h, i) => ({ ...h, rank: i })); };
  async function searchOne(t, text, { from = 0, size = 25, only, without = [] } = {}) {
    const token = await tokenFor(t.id);
    const opt = { only, without: [`https://${t.host}-my.sharepoint.com`, ...without.filter((u) => u.startsWith(`https://${t.host}.`))] };
    const got = await Promise.all((String(text || "").trim() ? ["name", "text"] : ["name"]).map((by) => ask(t, token, kql(text, { ...opt, by }), text, from, size)));
    return { more: got.some((g) => g.more), next: from + size, hits: merge(got.map((g) => g.hits)) };
  }

  window.AWDPI_FILES = { signIn, searchOne, coming: () => coming, failed: () => failed, signedIn: (who) => { const s = read(KEY); return !!s?.rt && s.who === who; }, kql, shape, where, plain, merge };
})();
