"use strict";
/* YouTube tarihleri. YouTube'un liste sayfaları videonun yayın tarihini vermez; tarih videonun kendi sayfasında yazar.
   Kullanıcı açarsa o sayfalar çerezsiz ve yavaşça okunur: tarih, açıklama ve YouTube'un verdiği konu saklanır. Site
   arızası silinme sanılmasın diye "yok" yanıtları, ardından açılan bir video görülmeden kaydedilmez. */
const DATE = { gap: 1500, hold: 25, first: 20, tell: 300, rest: 10 * 60e3, longest: 2 * HOUR };
const dateState = { on: false, left: 0, until: 0, error: "" };
const tellDates = () => browser.runtime.sendMessage({ type: "dates", state: dateState }).catch(() => {});

let dating = false, wakeDates = null;
const doze = ms => new Promise(ok => { const t = setTimeout(ok, ms); wakeDates = () => { clearTimeout(t); ok(); }; });
async function readDates() {
  if (dating) { wakeDates?.(); return; }
  dating = true;
  let done = 0, told = 0, rest = DATE.rest;
  const on = async () => (await settingsNow()).ytDates;
  const save = async (id, change) => {
    const i = await DB.get("items", id);
    if (!i) return;
    await DB.patch([id], { dated: Date.now(), ...change(i) });
    dateState.left--;
    if (++done % 10 === 0) tellDates();
    if (done >= DATE.first && done - told >= (told ? DATE.tell : DATE.first)) { told = done; notify(); }
  };
  try {
    while (await on()) {
      const queue = (await DB.glance()).filter(Parse.needsDate).sort((a, b) => dear(b) - dear(a) || b.order - a.order);
      Object.assign(dateState, { on: true, left: queue.length, until: 0, error: "" });
      tellDates();
      if (!queue.length) break;
      let held = [], fails = 0, stop = false;
      for (const i of queue) {
        if (!(await on())) { stop = true; break; }
        const d = await ytPublic(i).catch(() => null) || { state: "blocked" };
        if (d.state === "gone") held.push([i.id, d.why]);
        else if (d.state === "ok") {
          fails = 0; rest = DATE.rest;
          for (const [id, why] of held) await save(id, x => ({ checked: Date.now(), gone: x.gone || Date.now(), goneWhy: why || "" }));
          held = [];
          await save(i.id, x => ({ checked: Date.now(), ...(d.date && { date: d.date }), ...(d.topic && { topic: d.topic }), ...(x.desc === undefined && d.desc !== undefined && { desc: d.desc }), ...(!x.author && d.author && { author: d.author }) }));
        } else fails++;
        if (fails >= 4 || held.length >= DATE.hold) break;
        await doze(DATE.gap * (0.8 + Math.random() * 0.4));
      }
      if (stop) break;
      if (!fails && !held.length) continue;
      dateState.until = Date.now() + rest;
      tellDates();
      await doze(rest);
      rest = Math.min(DATE.longest, rest * 2);
    }
  } catch (e) { console.error(e); dateState.error = String(e.message || e); }
  dating = false;
  Object.assign(dateState, { on: false, until: 0 });
  tellDates();
  if (done > told) notify();
}
browser.runtime.onMessage.addListener(m => { if (m.type === "datesNow") readDates(); });
setTimeout(readDates, 25000);
setInterval(() => { if (!dating) readDates(); }, HOUR);
