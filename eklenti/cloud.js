"use strict";
/* Google Drive eşitlemesinin bekçisi: Google girişi, zamanlama ve durum. Asıl iş bulut.js'te, ayrı bir işçide yapılır.
   Uygulama yalnızca kendi oluşturduğu dosyaları görebilir (drive.file izni), Drive'daki başka hiçbir şeyi göremez. */
const CLOUD_APP = "714854660354-6ohh36a8gcooft8rnm94efcumtre5raf.apps.googleusercontent.com"; // Google'daki uygulama kimliği. Gizli değildir.
const CLOUD = { host: "https://www.googleapis.com/*", scope: "https://www.googleapis.com/auth/drive.file", quiet: 2 * 60e3, gap: 30 * 60e3, look: 30 * 60e3 };
const cloudState = { ready: !!CLOUD_APP, on: false, busy: false, phase: "", part: 0, size: 0, error: "", email: "", last: 0, full: "" };
let cloudJob = null, cloudHolds = false, cloudKey = { token: "", until: 0 }, cloudDirty = 0, cloudLast = 0, cloudFirst = false;
const tellCloud = () => browser.runtime.sendMessage({ type: "cloud", state: cloudState }).catch(() => {});
const cloudNow = async () => (await DB.get("meta", "cloud")) || {};

/* Google'ın giriş penceresi. ask: pencere açılabilir mi; açılamıyorsa yalnızca Google oturumu açıksa sessizce yenilenir. */
async function cloudToken(ask, old) {
  if (!ask && cloudKey.token && cloudKey.token !== old && Date.now() < cloudKey.until) return cloudKey.token;
  const { email } = await cloudNow(), state = crypto.randomUUID();
  const back = "http://127.0.0.1/mozoauth2/" + new URL(browser.identity.getRedirectURL()).hostname.split(".")[0];
  const url = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({ client_id: CLOUD_APP, response_type: "token", redirect_uri: back, scope: CLOUD.scope, state, prompt: ask ? "select_account" : "none", ...(email && { login_hint: email }) });
  const at = new URL(await browser.identity.launchWebAuthFlow({ url, interactive: ask })), got = new URLSearchParams(at.hash.slice(1));
  if (got.get("state") !== state || !got.get("access_token") || !(got.get("scope") || "").split(" ").includes(CLOUD.scope)) throw new Error(got.get("error") || at.searchParams.get("error") || "izin yok");
  cloudKey = { token: got.get("access_token"), until: Date.now() + (Number(got.get("expires_in")) - 120) * 1000 };
  return cloudKey.token;
}
async function cloudConnect() {
  try { await cloudToken(true); } catch (e) { console.warn("Google girişi olmadı:", e?.message || e); return false; }
  cloudFirst = !(await cloudNow()).last;
  await DB.change("meta", ["cloud"], (_, c) => ({ ...c, on: true }));
  runCloud();
  return true;
}
async function cloudLeave() {
  cloudJob?.postMessage({ type: "stop" });
  cloudKey = { token: "", until: 0 };
  for (const k of ["cloud", "cloudBase", "cloudBase0", "cloudPacks"]) await DB.clear("meta", k);
  Object.assign(cloudState, { on: false, error: "", email: "", last: 0, full: "" });
  // Google'daki izin geri verilmez: aynı izinle çalışan öteki bilgisayarların bağlantısı da kesilirdi. Drive'daki dosyalar durur.
  tellCloud();
}
async function runCloud() {
  const me = await cloudNow();
  Object.assign(cloudState, { on: !!me.on, email: me.email || "", last: me.last || 0, full: me.full || "" });
  if (!CLOUD_APP || !me.on || cloudJob || running().length) return;
  const mine = cloudJob = new Worker("bulut.js"), end = async error => {
    mine.terminate(); if (cloudJob === mine) cloudJob = null;
    cloudHolds = false;
    const c = await cloudNow();
    Object.assign(cloudState, { on: !!c.on, busy: false, phase: "", part: 0, error: c.on && error !== "dur" ? error : "", email: c.email || "", last: c.last || 0, full: c.full || "" });
    cloudLast = Date.now(); tellCloud();
  };
  Object.assign(cloudState, { busy: true, phase: "", error: "" }); tellCloud();
  const from = cloudDirty;
  mine.onmessage = async ({ data: m }) => {
    if (m.type === "state") { Object.assign(cloudState, m.state); tellCloud(); }
    if (m.type === "step") notify();
    if (m.type === "free") cloudHolds = false;
    if (m.type === "ask") {
      const value = m.what === "token" ? await cloudToken(false, m.old).catch(() => "") : !mind && (cloudHolds = true);
      mine.postMessage({ type: "answer", n: m.n, value });
    }
    if (m.type === "done") {
      if (!m.error && cloudDirty === from) cloudDirty = 0;
      await end(m.error || "");
      if (m.fresh || m.pics) notify();
      // Yeni bilgisayarda ayarlarla birlikte gelen işler hemen başlasın.
      if (m.fresh && cloudFirst) { cloudFirst = false; runMind(); runEyes(); }
    }
  };
  mine.onerror = e => { console.error("Eşitleme durdu:", e.message); end(e.message || "durdu"); };
  const token = await cloudToken(false).catch(() => "");
  if (!token) return end("giris");
  mine.postMessage({ type: "sync", token });
}
browser.runtime.onMessage.addListener(m => { if (m.type === "cloudSync") runCloud(); });
// Arşive her yazılışta haber gelir (db.js). Ortalık durulunca, en çok yarım saatte bir gönderilir.
new BroadcastChannel("arsivim-yazildi").onmessage = () => { cloudDirty = Date.now(); };
setTimeout(runCloud, 40e3);
setInterval(() => {
  const now = Date.now();
  if (cloudState.error === "giris" || cloudJob) return;
  if ((cloudDirty && now - cloudDirty > CLOUD.quiet && now - cloudLast > CLOUD.gap) || now - cloudLast > CLOUD.look) runCloud();
}, 60e3);
