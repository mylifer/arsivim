"use strict";
/* Resim tanımanın bekçisi. Asıl iş gorme.js'te, ayrı bir işçide yapılır; işi bitince kapatılır ki bellekte yer tutmasın. */
const eyesState = { phase: "", part: 0, left: 0, total: 0, pace: 0, error: "" };
let eyesJob = null, eyesSeen = -1;
const tellEyes = () => browser.runtime.sendMessage({ type: "eyes", state: eyesState }).catch(() => {});
async function runEyes() {
  if (!(await settingsNow()).eyesOn) {
    if (eyesJob) return eyesJob.postMessage({ type: "stop" });
    // Kapatılınca indirilen dosya da silinir; bulunanlar gönderilerde kalır.
    await DB.clear("meta", "gorme:model");
    Object.assign(eyesState, { phase: "", left: 0, error: "" });
    return tellEyes();
  }
  if (eyesJob) return;
  // İki yapay zekâ aynı anda çalışıp bilgisayarı yormasın.
  if (mindBusy) return void setTimeout(runEyes, 60e3);
  const mayX = await mayUse({ origins: ["https://pbs.twimg.com/*"] });
  if (eyesJob) return;
  eyesState.error = "";
  const job = eyesJob = new Worker("gorme.js"), end = error => {
    job.terminate(); if (eyesJob === job) eyesJob = null;
    Object.assign(eyesState, { phase: "", error }); eyesSeen = changes; tellEyes();
    settingsNow().then(s => { if (!s.eyesOn) runEyes(); });
  };
  job.onmessage = ({ data: m }) => {
    if (m.type === "state") { Object.assign(eyesState, m.state); tellEyes(); }
    if (m.type === "step") notify();
    if (m.type === "done") end(m.error || "");
  };
  job.onerror = e => { console.error("Resim tanıma durdu:", e.message); end(e.message || "durdu"); };
  job.postMessage({ type: "look", mayX });
}
browser.runtime.onMessage.addListener(m => { if (m.type === "eyesNow") runEyes(); });
// Yeni gelen gönderilerin resimlerine ara ara bakılır. Arşivde değişiklik yoksa yapay zekâ açılmaz.
setTimeout(runEyes, 120e3);
setInterval(() => { if (changes !== eyesSeen && eyesSeen >= 0) runEyes(); }, 15 * 60e3);
