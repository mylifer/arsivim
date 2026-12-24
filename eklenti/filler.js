"use strict";
/* Eski X beğenilerini tamamlama. X'in arşiv dosyasında yalnızca tweet'in yazısı ve numarası vardır; hesabı ve resmi yoktur.
   Eksikler X'in herkese açık gömme verisinden, çerezsiz (hesap bilgisi gitmeden) ve yavaşça istenir.
   Site arızası silinme sanılmasın diye "yok" yanıtları, hemen ardından açılan bir tweet görülmeden kaydedilmez. */
const FILL = { gap: 900, hold: 25, first: 20, tell: 300, rest: 10 * 60e3, longest: 2 * HOUR };
const fillState = { on: false, left: 0, until: 0, error: "" };
const tellFill = () => browser.runtime.sendMessage({ type: "fill", state: fillState }).catch(() => {});
const mayFill = () => mayUse({ origins: X_HOSTS.slice(0, 1) });

// Yanıttan gönderinin değişecek alanları.
function filledWith(i, d) {
  const at = Date.now();
  if (d.state === "gone") return { filled: at, checked: at, gone: i.gone || at, goneWhy: d.why || "" };
  if (d.state !== "ok") return { filled: at };
  return {
    filled: at, checked: at, ...(d.author && { author: d.author, url: `https://x.com/${d.author}/status/${i.id.slice(2)}` }), ...(d.name && { authorName: d.name }),
    ...(d.thumb && { thumb: d.thumb, kind: d.video ? "video" : "photo" }), ...(d.pics?.length > 1 && { media: d.pics }), ...(d.video && { video: d.video }),
    ...(d.text && d.text.length > (i.text || "").length && { text: d.text }),
  };
}
let filling = false, wakeFill = null;
const nap = ms => new Promise(ok => { const t = setTimeout(ok, ms); wakeFill = () => { clearTimeout(t); ok(); }; });
async function fill() {
  if (filling) { wakeFill?.(); return; }
  filling = true;
  let done = 0, told = 0, rest = FILL.rest;
  try {
    while ((await settingsNow()).fillOn && (await mayFill())) {
      const all = await DB.all(), known = all.filter(i => i.platform === "x" && i.author && !i.gone && !i.hidden);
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
      // Var olduğu bilinen bir tweet açılıyor mu? Açılıyorsa bekleyen "yok" yanıtları doğrudur.
      const siteWorks = async () => {
        for (let n = 0; n < 4 && known.length; n++) {
          if ((await xPublic(known[Math.floor(Math.random() * known.length)]).catch(() => null))?.state === "ok") return true;
          await nap(FILL.gap);
        }
        return false;
      };
      for (const id of queue) {
        if (!(await settingsNow()).fillOn) { stop = true; break; }
        const d = await xPublic({ id }).catch(() => null) || { state: "blocked" };
        if (d.state === "ok" || d.state === "closed") {
          fails = 0; rest = FILL.rest;
          if (held.length) await free();
          await save(id, d);
          if (known.length < 50 && d.state === "ok") known.push({ id });
        } else if (d.state === "blocked") fails++;
        else held.push([id, d]);
        if (held.length >= FILL.hold) { if (await siteWorks()) await free(); else break; }
        if (fails >= 4) break;
        await nap(FILL.gap * (0.8 + Math.random() * 0.4));
      }
      if (stop) break;
      if (held.length && fails < 4 && held.length < FILL.hold && (await siteWorks())) { await free(); continue; }
      if (fails >= 4 || held.length) {
        fillState.until = Date.now() + rest;
        tellFill();
        await nap(rest);
        rest = Math.min(FILL.longest, rest * 2);
      }
    }
  } catch (e) { console.error(e); fillState.error = String(e.message || e); }
  filling = false;
  Object.assign(fillState, { on: false, until: 0 });
  tellFill();
  if (done > told) notify();
}
browser.runtime.onMessage.addListener(m => {
  if (m.type === "fillNow") fill();
});
setTimeout(fill, 20000);
setInterval(() => { if (!filling) fill(); }, HOUR);
