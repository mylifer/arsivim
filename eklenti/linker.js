"use strict";
/* Tweet'lerdeki bağlantılar. X bağlantıları t.co kısaltmasıyla verir; nereye gittikleri ve o sayfanın başlığı görünmez.
   Kullanıcı açarsa kısaltma çözülür ve sayfanın yalnızca başı çerezsiz okunup başlığı saklanır. Sayfanın betikleri çalışmaz. */
const LINK = { gap: 700, same: 1500, lanes: 3, most: 3, head: 400e3, first: 20, tell: 300, rest: 10 * 60e3, longest: 2 * HOUR };
const LINK_HOSTS = ["*://*/*"];
const linkState = { on: false, left: 0, until: 0, error: "" };
const tellLinks = () => browser.runtime.sendMessage({ type: "links", state: linkState }).catch(() => {});
const mayLink = () => mayUse({ origins: LINK_HOSTS });
const pause = ms => new Promise(ok => setTimeout(ok, ms));

// Yalnızca herkese açık siteler: ev ağındaki aygıtlara ya da bu bilgisayara istek gitmez.
function openSite(u) {
  try { const x = new URL(u); return /^https?:$/.test(x.protocol) && !x.username && !x.port && /\.[a-z][a-z-]*\d*$/i.test(x.hostname) && !/\.(local|lan|home|internal|localhost|onion)$/i.test(x.hostname) ? x : null; } catch { return null; }
}
/* Sayfanın başı (en çok 400 KB), kendi harf kodlamasıyla. */
async function headOf(r) {
  const type = r.headers.get("content-type") || "", reader = r.body.getReader(), parts = [];
  let size = 0, seen = "";
  try {
    while (size < LINK.head) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); size += value.length;
      seen = seen.slice(-10) + new TextDecoder("latin1").decode(value);
      if (/<\/head/i.test(seen)) break;
    }
  } finally { reader.cancel().catch(() => {}); }
  const all = new Uint8Array(await new Blob(parts).arrayBuffer()), start = new TextDecoder("latin1").decode(all.subarray(0, 4000));
  const set = type.match(/charset="?([\w-]+)/i)?.[1] || start.match(/<meta[^>]+charset=["']?\s*([\w-]+)/i)?.[1] || "utf-8";
  try { return new TextDecoder(set).decode(all); } catch { return new TextDecoder().decode(all); }
}
const linkTurn = new Map(); // aynı siteye arka arkaya istek gitmesin
async function pageAt(u) {
  const x = openSite(u);
  if (!x) return null;
  const out = { u: x.href };
  if (/(^|\.)(x|twitter|instagram|facebook|t)\.(com|co)$/.test(x.hostname)) return out; // giriş ister, başlık vermez
  const at = Math.max(Date.now(), linkTurn.get(x.hostname) || 0);
  linkTurn.set(x.hostname, at + LINK.same);
  if (at > Date.now()) await pause(at - Date.now());
  const quiet = { credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15000) };
  try {
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(x.hostname)) {
      const r = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(x.href), quiet);
      if (!r.ok) return out;
      const j = await r.json();
      return { ...out, ...(j.title && { t: String(j.title).slice(0, 200) }), s: j.author_name || "YouTube" };
    }
    const r = await fetch(x.href, quiet), end = openSite(r.url);
    if (!r.ok || !end || !/html/.test(r.headers.get("content-type") || "")) { r.body?.cancel().catch(() => {}); return out; }
    // Kaldırılan yazılar çoğunlukla ana sayfaya yönlenir; o başlık yanlış olurdu.
    if (end.pathname.length < 2 && x.pathname.length > 1 && !/^(bit\.ly|buff\.ly|goo\.gl|ow\.ly|dlvr\.it|tinyurl\.com|is\.gd|lnkd\.in|fb\.me|trib\.al)$/.test(x.hostname)) { r.body?.cancel().catch(() => {}); return out; }
    return { u: end.href.length < 500 ? end.href : x.href, ...Parse.pageHead(await headOf(r), end.hostname) };
  } catch { return out; }
}
/* Dönüş: adres, "" (artık yok) ya da null (t.co yanıt vermedi). */
async function unshort(u) {
  if (!/^https?:\/\/t\.co\//.test(u)) return u;
  const r = await fetch(u.replace(/^http:/, "https:"), { credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!r) return null;
  if (r.status === 404 || r.status === 410) return "";
  if (new URL(r.url).hostname !== "t.co") { r.body?.cancel().catch(() => {}); return r.url; }
  if (!r.ok) return null;
  return Parse.tcoTarget(await headOf(r));
}
let linking = false, wakeLinks = null;
async function readLinks() {
  if (linking) { wakeLinks?.(); return; }
  linking = true;
  let done = 0, told = 0, rest = LINK.rest, turn = 0;
  const on = async () => (await settingsNow()).linksOn && (await mayLink());
  try {
    while (await on()) {
      const queue = (await DB.glance()).filter(Parse.needsLinks).sort((a, b) => dear(b) - dear(a) || b.order - a.order).map(i => i.id);
      Object.assign(linkState, { on: true, left: queue.length, until: 0, error: "" });
      tellLinks();
      if (!queue.length) break;
      let at = 0, fails = 0, stop = false;
      const lane = async () => {
        while (at < queue.length && fails < 4 && !stop) {
          const id = queue[at++];
          if (!(await on())) { stop = true; break; }
          const i = await DB.get("items", id);
          if (!i || !Parse.needsLinks(i)) { linkState.left--; continue; }
          const list = [];
          let lost = false;
          for (const u of Parse.linksOf(i).slice(0, LINK.most)) {
            const wait = Math.max(0, turn - Date.now());
            turn = Math.max(turn, Date.now()) + LINK.gap;
            if (wait) await pause(wait);
            const to = await unshort(u);
            if (to === null) { lost = true; break; }
            // Tweet'in kendi resmi ya da videosu bağlantı sayılmaz.
            if (!to || /^https?:\/\/(twitter|x)\.com\/\w+\/status\/\d+\/(photo|video)\//.test(to)) continue;
            const p = await pageAt(to);
            if (p && !list.some(l => l.u === p.u)) list.push(p);
          }
          if (lost) { fails++; continue; }
          fails = 0; rest = LINK.rest;
          await DB.patch([id], { links: list });
          linkState.left--;
          if (++done % 10 === 0) tellLinks();
          if (done >= LINK.first && done - told >= (told ? LINK.tell : LINK.first)) { told = done; notify(); }
        }
      };
      await Promise.all(Array.from({ length: LINK.lanes }, lane));
      if (stop) break;
      if (fails < 4) continue;
      linkState.until = Date.now() + rest;
      tellLinks();
      await new Promise(ok => { const t = setTimeout(ok, rest); wakeLinks = () => { clearTimeout(t); ok(); }; });
      wakeLinks = null;
      rest = Math.min(LINK.longest, rest * 2);
    }
  } catch (e) { console.error(e); linkState.error = String(e.message || e); }
  linking = false;
  if ((await settingsNow()).linksOn && !(await mayLink())) linkState.error = "izin";
  Object.assign(linkState, { on: false, until: 0 });
  tellLinks();
  if (done > told) notify();
}
browser.runtime.onMessage.addListener(m => { if (m.type === "linksNow") readLinks(); });
setTimeout(readLinks, 30000);
setInterval(() => { if (!linking) readLinks(); }, HOUR);
