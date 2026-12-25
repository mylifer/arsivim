"use strict";
/* Eski X beğenilerini tamamlama. X'in arşiv dosyasında yalnızca tweet'in yazısı ve numarası vardır, hesabı yoktur.
   Hesap, X'in başka siteler için sunduğu resmî gömme hizmetinden (oEmbed) çerezsiz ve yavaşça sorulur. Bu hizmet
   resim vermez; tweet'te resim olduğu "pic" alanına yazılır. Site arızası silinme sanılmasın diye "yok" ve "kapalı"
   yanıtları, hemen ardından açılan bir tweet görülmeden kaydedilmez. */
const FILL = { gap: 1000, slowest: 5000, hold: 25, first: 20, tell: 300, rest: 10 * 60e3, longest: 2 * HOUR };
const FILL_HOSTS = ["https://publish.twitter.com/*", "https://publish.x.com/*"];
const fillState = { on: false, left: 0, until: 0, error: "" };
const tellFill = () => browser.runtime.sendMessage({ type: "fill", state: fillState }).catch(() => {});
const mayFill = () => mayUse({ origins: FILL_HOSTS });

let xForm = "x"; // hesabı bilinmeyen tweet'in adresinde hesap yerine yazılan
async function xCard(i) {
  const r = await fetch("https://publish.twitter.com/oembed?omit_script=1&dnt=true&url=" + encodeURIComponent(`https://twitter.com/${xForm}/status/${i.id.slice(2)}`),
    { credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (r.status === 404) return { state: "gone" };
  if (r.status === 401 || r.status === 403) return { state: "closed" };
  if (!r.ok) return { state: "blocked" };
  return Parse.xCard(await r.json());
}
// Yanıttan gönderinin değişecek alanları.
function filledWith(i, d) {
  const at = Date.now();
  if (d.state === "gone") return { filled: at, checked: at, gone: i.gone || at, goneWhy: "" };
  if (d.state !== "ok") return { filled: at };
  return { filled: at, checked: at, author: d.author, url: `https://x.com/${d.author}/status/${i.id.slice(2)}`, ...(d.name && { authorName: d.name }), ...(d.pic && { pic: d.pic }), ...(!i.text && d.text && { text: d.text }) };
}
let filling = false, wakeFill = null;
const nap = ms => new Promise(ok => { const t = setTimeout(ok, ms); wakeFill = () => { clearTimeout(t); ok(); }; });
async function fill() {
  if (filling) { wakeFill?.(); return; }
  filling = true;
  let done = 0, told = 0, rest = FILL.rest, gap = FILL.gap;
  try {
    while ((await settingsNow()).fillOn && (await mayFill())) {
      const all = await DB.glance(), known = all.filter(i => i.platform === "x" && i.author && !i.gone && !i.hidden);
      const queue = all.filter(Parse.needsFill).sort((a, b) => dear(b) - dear(a) || b.order - a.order).map(i => i.id);
      Object.assign(fillState, { on: true, left: queue.length, until: 0, error: "" });
      tellFill();
      if (!queue.length) break;
      let held = [], fails = 0, stop = false; // held: yanıtı kesin olmayan gönderiler
      const save = async (id, d) => {
        const i = await DB.get("items", id);
        if (!i) return;
        await DB.patch([id], filledWith(i, d));
        fillState.left--;
        if (++done % 10 === 0) tellFill();
        if (done >= FILL.first && done - told >= (told ? FILL.tell : FILL.first)) { told = done; notify(); }
      };
      const free = async () => { for (const [id, d] of held) await save(id, d); held = []; };
      // Var olduğu bilinen bir tweet, sorulanlarla aynı biçimde açılıyor mu? Açılıyorsa bekleyen "yok" yanıtları doğrudur.
      const opens = async () => {
        for (let n = 0; n < 4 && known.length; n++) {
          if ((await xCard(known[Math.floor(Math.random() * known.length)]).catch(() => null))?.state === "ok") return true;
          await nap(gap);
        }
        return false;
      };
      // Açılmıyorsa öteki adres biçimi denenir; o tutarsa bekleyenler atılır ve baştan sorulur.
      let again = false;
      const siteWorks = async () => {
        if (await opens()) return true;
        xForm = xForm === "x" ? "i" : "x";
        if (await opens()) { again = true; return false; }
        xForm = "x";
        return false;
      };
      for (const id of queue) {
        if (!(await settingsNow()).fillOn) { stop = true; break; }
        const d = await xCard({ id }).catch(() => null) || { state: "blocked" };
        if (d.state === "ok") {
          fails = 0; rest = FILL.rest;
          if (held.length) await free();
          await save(id, d);
          if (known.length < 50) known.push({ id });
        } else if (d.state === "blocked") fails++;
        else held.push([id, d]);
        if (held.length >= FILL.hold) { if (await siteWorks()) await free(); else break; }
        if (fails >= 4) break;
        await nap(gap * (0.8 + Math.random() * 0.4));
      }
      if (stop) break;
      if (again) continue;
      if (held.length && fails < 4 && held.length < FILL.hold && (await siteWorks())) { await free(); continue; }
      if (again) continue;
      if (fails >= 4 || held.length) {
        fillState.until = Date.now() + rest;
        tellFill();
        await nap(rest);
        rest = Math.min(FILL.longest, rest * 2);
        gap = Math.min(FILL.slowest, gap * 1.5);
      }
    }
  } catch (e) { console.error(e); fillState.error = String(e.message || e); }
  filling = false;
  if ((await settingsNow()).fillOn && !(await mayFill())) fillState.error = "izin";
  Object.assign(fillState, { on: false, until: 0 });
  tellFill();
  if (done > told) notify();
}
browser.runtime.onMessage.addListener(m => {
  if (m.type === "fillNow") fill();
});
setTimeout(fill, 20000);
setInterval(() => { if (!filling) fill(); }, HOUR);
