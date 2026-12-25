"use strict";
/* Yeni sürüm. Firefox günde bir kez bakar ve eklentiye "şimdi bak" deme izni vermez. Bu yüzden son sürümün numarası
   yayınlandığı sayfadan sorulur; yenisi varsa arayüzde ve araç çubuğundaki simgede görünür. Kurulumu yine Firefox yapar. */
const NEWEST = { api: "https://api.github.com/repos/mylifer/arsivim/releases/latest", file: v => `https://github.com/mylifer/arsivim/releases/download/v${v}/arsivim.xpi`, gap: 10 * 60e3 };
// ready: Firefox indirdi, geçmek için eklentinin yeniden başlaması yeter.
let failed = false, fresh = { version: "", ready: false }, askedAt = 0, again = 0, pressed = 0; // pressed: düğmeye basılan an
const scanning = () => running().length > 0;
const newer = (a, b) => { const x = a.split("."), y = b.split("."); for (let n = 0; n < 3; n++) if (+x[n] !== +y[n]) return +x[n] > +y[n]; return false; };
function announce() {
  browser.browserAction.setBadgeBackgroundColor({ color: "#b3261e" });
  browser.browserAction.setBadgeText({ text: "1" });
  browser.browserAction.setTitle({ title: `Arşivim ${fresh.version} hazır` });
  browser.runtime.sendMessage({ type: "update" }).catch(() => {});
}
async function askNewest(now) {
  if (fresh.ready || (!now && Date.now() - askedAt < NEWEST.gap)) return fresh;
  askedAt = Date.now();
  try {
    const r = await fetch(NEWEST.api, { credentials: "omit", cache: "no-store" }), j = r.ok ? await r.json() : {};
    failed = !r.ok;
    const v = /^v(\d+\.\d+\.\d+)$/.exec(j.tag_name)?.[1];
    // Dosya, sürüm açıldıktan kısa süre sonra yüklenir: yüklenmeden haber verilmez.
    if (v && !fresh.ready && newer(v, fresh.version || browser.runtime.getManifest().version) && j.assets?.some(a => a.name === "arsivim.xpi" && a.state === "uploaded")) { fresh = { version: v, ready: false }; announce(); }
  } catch { failed = true; } // internet yok
  clearTimeout(again);
  if (failed) { askedAt = 0; again = setTimeout(() => askNewest(), 5 * 60e3); }
  return { ...fresh, failed };
}
async function restart() { await DB.put("meta", "reopen", true); browser.runtime.reload(); }
/** Düğmeye basıldı. İndirilmişse hemen geçilir; değilse arayüz dönen adrese gider ve Firefox'un
    kendi kurma penceresi açılır (Firefox bunu yalnızca sayfadaki bir tıklamadan sonra yapar). */
async function applyUpdate() {
  if (scanning()) return "scanning";
  if (fresh.ready) return restart();
  pressed = Date.now();
  return NEWEST.file(fresh.version);
}
/* Süren taramayı kesmesin diye Firefox'un indirdiği güncelleme burada bekletilir.
   Kullanıcı istediyse ya da arayüz kapalıysa hemen, açıksa düğmeye basınca, hiçbiri olmazsa Firefox yeniden açılınca geçilir. */
browser.runtime.onUpdateAvailable.addListener(d => {
  if (!scanning()) {
    if (Date.now() - pressed < 10 * 60e3) return void restart();
    if (!browser.extension.getViews({ type: "tab" }).length) return browser.runtime.reload();
  }
  fresh = { version: d.version, ready: true };
  announce();
});
browser.runtime.onInstalled.addListener(async () => {
  if (!(await DB.get("meta", "reopen"))) return;
  await DB.put("meta", "reopen", false);
  openApp();
});
setTimeout(() => askNewest(), 5000);
setInterval(() => askNewest(), HOUR);
