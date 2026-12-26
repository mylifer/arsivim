"use strict";
/* Anlamına göre aramanın bekçisi. Asıl iş anlam.js'te, ayrı bir işçide yapılır. İşçi yalnızca gerektiğinde açılır ve
   işi bitince kapatılır ki yapay zekâ bellekte yer tutmasın. */
const MIND_REST = 3 * 60e3;
const mindState = { phase: "", part: 0, left: 0, total: 0, pace: 0, error: "", ready: false };
const mindAsk = new Map();
let mind = null, mindBusy = false, mindTimer = null, mindTurn = 0;
const tellMind = () => browser.runtime.sendMessage({ type: "mind", state: mindState }).catch(() => {});
function restMind() {
  clearTimeout(mindTimer);
  if (mindBusy || mindAsk.size) return;
  mindTimer = setTimeout(closeMind, MIND_REST);
}
function closeMind(why = "kapandı") {
  clearTimeout(mindTimer);
  mind?.terminate(); mind = null; mindBusy = false;
  for (const f of mindAsk.values()) f({ error: why });
  mindAsk.clear();
}
function openMind() {
  clearTimeout(mindTimer);
  if (mind) return mind;
  mind = new Worker("anlam.js");
  mind.onmessage = ({ data: m }) => {
    if (m.type === "state") { Object.assign(mindState, m.state); if (m.state.phase === "read") mindState.ready = true; tellMind(); }
    if (m.type === "done") { mindBusy = false; Object.assign(mindState, { phase: "", error: m.error || "" }); askMind().then(tellMind); restMind(); }
    if (m.type === "found") { mindAsk.get(m.n)?.(m.error ? { error: m.error } : m.list); mindAsk.delete(m.n); restMind(); }
  };
  mind.onerror = e => { console.error("Yapay zekâ durdu:", e.message); Object.assign(mindState, { phase: "", error: e.message || "durdu" }); closeMind(e.message); tellMind(); };
  return mind;
}
async function runMind() {
  if (!(await settingsNow()).mindOn) { mind?.postMessage({ type: "stop" }); return; }
  // Bulut o an okunanları birleştiriyorsa (cloud.js) biraz sonra başlanır.
  if (cloudHolds) return void setTimeout(runMind, 20e3);
  mindBusy = true; mindState.error = "";
  openMind().postMessage({ type: "index" });
}
const findMind = async q => { while (cloudHolds) await sleep(200); return searchMind(q); };
const searchMind = q => new Promise(ok => {
  mindAsk.set(++mindTurn, ok);
  openMind().postMessage({ type: "find", n: mindTurn, q });
});
async function askMind() {
  mindState.ready = !!(await DB.get("meta", "anlam"))?.blocks && (await DB.keys("meta")).includes("anlam:model");
  return mindState;
}
async function dropMind() {
  closeMind();
  for (const k of await DB.keys("meta")) if (k === "anlam" || String(k).startsWith("anlam:")) await DB.clear("meta", k);
  Object.assign(mindState, { phase: "", part: 0, left: 0, total: 0, pace: 0, error: "", ready: false });
  tellMind();
}
browser.runtime.onMessage.addListener(m => { if (m.type === "mindNow") runMind(); });
// Yeni gelen gönderiler ara ara okunur. Arşivde değişiklik yoksa yapay zekâ açılmaz.
let mindSeen = -1;
setTimeout(() => { runMind(); mindSeen = changes; }, 45000);
setInterval(() => { if (changes !== mindSeen && mindSeen >= 0) { mindSeen = changes; runMind(); } }, 10 * 60e3);
