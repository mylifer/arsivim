"use strict";
/* Gönderi silinse de elde kalsın diye: resimlerin büyük hâli, YouTube açıklamaları ve istenen videolar.
   Hepsi bu bilgisayarda durur. İstekler çerezsizdir; yalnızca kullanıcı "Videoyu sakla" dediğinde ve başka yol
   kalmadığında gönderinin kendi sayfası arkadaki bir sekmede açılır. */
const PIC_HOSTS = ["https://pbs.twimg.com/*", "https://i.ytimg.com/*"];
const RD_HOSTS = ["https://*.redd.it/*", "https://*.redditmedia.com/*"];
const X_HOSTS = ["https://cdn.syndication.twimg.com/*", "https://video.twimg.com/*"];
const SAVE = { gap: { instagram: 6000, x: 900, youtube: 2500, reddit: 1500 }, fails: 8, room: 2e9, maxVideo: 600e6 };
const dear = i => !!(i.fav || i.note || i.cols?.length);
const plain = { credentials: "omit" };
async function getBlob(url, type, ms = 30000) {
  const r = await fetch(url, { ...plain, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
  if (Number(r.headers.get("content-length")) > SAVE.maxVideo) throw new Error("Video çok büyük.");
  const b = await r.blob();
  if (!b.type.startsWith(type)) throw Object.assign(new Error("beklenen türde değil"), { status: 404 });
  return b;
}
// Bilgisayarda az yer kaldıysa saklama kendiliğinden durur.
async function roomLeft() { const e = await navigator.storage.estimate().catch(() => null); return !e || e.quota - e.usage > SAVE.room; }

/* X gönderisinin herkese açık gömme verisi: bütün resimleri, videosu ve görünmüyorsa nedeni. */
async function xPublic(i) {
  if (!(await mayUse({ origins: X_HOSTS.slice(0, 1) }))) return null;
  const id = i.id.slice(2), token = ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  const r = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=en&token=${token}`, { ...plain, cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (r.status === 404) return { state: "gone" };
  if (!r.ok) return { state: "blocked" };
  return Parse.xEmbed(await r.json());
}
async function ytPublic(i) {
  const r = await fetch(`https://www.youtube.com/watch?hl=en&ucbcb=1&v=${encodeURIComponent(i.id.slice(8))}`, { ...plain, cache: "no-store", signal: AbortSignal.timeout(20000) });
  return r.ok ? Parse.ytPage(await r.text()) : { state: "blocked" };
}

/* --- Büyük resimler ve YouTube açıklamaları --- */
const bigUrl = u => /pbs\.twimg\.com\/media/.test(u) ? `${u.split("?")[0].replace(/\.(jpg|png)$/, "")}?format=${/png/.test(u) ? "png" : "jpg"}&name=large` : u;
async function bigPics(i) {
  let list = [];
  if (i.platform === "youtube") {
    const at = "https://i.ytimg.com/vi/" + i.id.slice(8);
    for (const n of ["maxresdefault", "sddefault", "hqdefault"]) try { return [await getBlob(`${at}/${n}.jpg`, "image/")]; } catch (e) { if (e.status !== 404) throw e; }
    return [];
  }
  if (i.platform === "instagram") {
    const d = await fetchDetail(i);
    if (d.state === "blocked" || d.state === "unknown") throw new Error("Instagram yanıt vermedi.");
    if (d.kind && !i.kind) await DB.patch([i.id], { kind: d.kind });
    list = d.pics || [];
  } else if (i.platform === "reddit") {
    list = i.media || [i.thumb].filter(Boolean);
  } else if (i.platform === "web") {
    return [];
  } else {
    if (!i.thumb && !i.thread?.length) return [];
    list = i.media || [];
    if (!list.length && i.thumb && i.kind !== "video") list = (await xPublic(i).catch(() => null))?.pics || [];
    if (!list.length && i.thumb) list = [i.thumb];
    if (i.thread?.length) list = [...new Set([...list, ...i.thread.flatMap(t => t.pics || [])])];
  }
  const out = [];
  for (const u of list.slice(0, 40)) try { out.push(await getBlob(bigUrl(u), "image/")); } catch (e) { if (e.status !== 404) throw e; }
  return out;
}
const lanes = new Set();
async function saveLane(platform) {
  if (lanes.has(platform)) return;
  lanes.add(platform);
  let fails = 0, done = 0;
  const step = async work => {
    try { await work(); fails = 0; } catch (e) { fails++; console.warn("Saklanamadı:", platform, e.message); }
    if (++done % 20 === 0) notify();
    await sleep(SAVE.gap[platform] * (0.8 + Math.random() * 0.4));
  };
  try {
    for (;;) {
      const s = await settingsNow();
      if (!s.bigPics || s.bigPics === "off" || fails >= SAVE.fails || !(await roomLeft())) break;
      const have = new Set(await DB.keys("big")), wants = i => s.bigPics === "all" || dear(i);
      const list = (await DB.glance()).filter(i => i.platform === platform && !i.hidden && wants(i) && (!have.has(i.id) || (platform === "youtube" && i.desc === undefined)) && !i.gone)
        .sort((a, b) => dear(b) - dear(a) || b.order - a.order).slice(0, 100);
      if (!list.length) break;
      for (const i of list) {
        if (fails >= SAVE.fails) break;
        if (platform === "instagram") while (reading || [...scans.values()].some(x => x.platform === "instagram" && !x.finished)) await sleep(30000);
        if (((await settingsNow()).bigPics || "off") !== s.bigPics) break;
        await step(async () => {
          if (!have.has(i.id)) {
            const pics = await bigPics(i);
            await DB.put("big", i.id, pics);
            if (pics[0] && !(await DB.get("thumbs", i.id))) await DB.put("thumbs", i.id, await shrink(pics[0]));
          }
          if (platform === "youtube" && i.desc === undefined) { const d = await ytPublic(i); if (d.state === "blocked") throw new Error("YouTube yanıt vermedi."); await DB.patch([i.id], { desc: d.desc || "" }); }
        });
      }
    }
  } catch (e) { console.error(e); }
  lanes.delete(platform);
  if (done) notify();
}

/* --- X'in tweet kutusu ---
   Kullanıcı eski bir tweet'i açtığında ya da listede ekranına getirdiğinde arayüz X'in resmî gömme kutusunu yükler. Kutunun
   aldığı yanıttan o tweet'in resmi, videosu ve yazanı öğrenilip saklanır; bir dahaki sefere resim arşivden gelir. */
const passing = new Set(); // açılmadan, yalnızca listede görülenler: küçük resimleri saklanır
const SHOWN = { urls: ["https://cdn.syndication.twimg.com/tweet-result*"] };
const shownId = d => { const id = new URL(d.url).searchParams.get("id") || ""; return /^\d+$/.test(id) && (d.frameAncestors?.[d.frameAncestors.length - 1]?.url || "").startsWith(browser.runtime.getURL("")) ? "x:" + id : ""; };
const tellShown = m => browser.runtime.sendMessage({ type: "shown", ...m }).catch(() => {});
browser.webRequest.onBeforeRequest.addListener(d => {
  const id = shownId(d);
  if (!id) return;
  const f = browser.webRequest.filterResponseData(d.requestId), dec = new TextDecoder();
  let body = "";
  f.ondata = e => { f.write(e.data); body += dec.decode(e.data, { stream: true }); };
  f.onstop = () => { f.close(); keepShown(id, body + dec.decode()).catch(e => console.warn("Tweet saklanamadı:", e)); };
}, SHOWN, ["blocking"]);
browser.webRequest.onCompleted.addListener(async d => {
  const id = shownId(d);
  if (!id || d.statusCode < 400) return;
  passing.delete(id);
  // 404: X bu tweet'i kimseye göstermiyor, bir daha sorulmaz. Ötekiler X'in ara verdirmesidir.
  if (d.statusCode !== 404) return tellShown({ id, stop: true });
  const change = { looked: Date.now() };
  await DB.patch([id], change);
  tellShown({ id, change });
}, SHOWN);
browser.webRequest.onErrorOccurred.addListener(d => { const id = shownId(d); if (id && passing.delete(id)) tellShown({ id, stop: true }); }, SHOWN);
async function keepShown(id, body) {
  const i = await DB.get("items", id), small = passing.delete(id);
  let j; try { j = JSON.parse(body); } catch { return; }
  const d = Parse.xEmbed(j), at = Date.now();
  if (!i || i.thumb || d.state === "unknown") return void tellShown({ id });
  const change = d.state === "closed" ? { looked: at } : d.state === "gone" ? { gone: i.gone || at, goneWhy: d.why, checked: at }
    : { looked: at, checked: at, filled: i.filled || at, author: d.author, url: `https://x.com/${d.author}/status/${id.slice(2)}`, ...(d.name && { authorName: d.name }), ...(!i.text && d.text && { text: d.text }),
      ...(d.thumb && { thumb: d.thumb, kind: d.video ? "video" : "photo", ...(d.pics.length > 1 && { media: d.pics }), ...(d.video && { video: d.video }) }) };
  await DB.patch([id], change);
  tellShown({ id, change });
  // Tweet silinirse de kalsın diye: açılanın resimleri tam boy, listede görülenin küçük resmi saklanır.
  if (d.thumb && (await mayUse({ origins: PIC_HOSTS.slice(0, 1) }))) {
    if (!(await roomLeft())) return;
    if (small) return void (await DB.put("thumbs", id, await shrink(await getBlob(bigUrl(d.thumb).replace(/name=large$/, "name=small"), "image/"))));
    const pics = await bigPics({ ...i, ...change, video: "" });
    if (pics.length) { await DB.put("big", id, pics); await DB.put("thumbs", id, await shrink(pics[0])); }
  }
}

/* --- Videolar --- */
const grabs = new Map(); // sekme no -> beklenen gönderi
browser.webRequest.onBeforeRequest.addListener(d => {
  const g = grabs.get(d.tabId);
  if (!g || (d.type !== "main_frame" && !/graphql|\/api\/v1\//.test(d.url))) return;
  const f = browser.webRequest.filterResponseData(d.requestId), dec = new TextDecoder();
  let body = "";
  f.ondata = e => { f.write(e.data); body += dec.decode(e.data, { stream: true }); };
  f.onstop = () => { f.close(); try { g.read(body + dec.decode()); } catch (e) { console.warn(e); } };
}, { urls: ["https://www.instagram.com/*", "https://x.com/*", "https://api.x.com/*"], types: ["xmlhttprequest", "main_frame"] }, ["blocking"]);
async function videoFromTab(item) {
  const tab = await browser.tabs.create({ url: "about:blank", active: false });
  try {
    return await new Promise(ok => {
      grabs.set(tab.id, { read: body => { const u = Parse.videoIn(body, item); if (u) ok(u); } });
      setTimeout(() => ok(""), 25000);
      browser.tabs.update(tab.id, { url: item.url });
    });
  } finally { grabs.delete(tab.id); browser.tabs.remove(tab.id).catch(() => {}); }
}
/* Tweet zinciri: gönderinin sayfası arkada açılır, X'in gönderdiği yanıtlardan yazarın kendi devamları toplanır. */
async function takeThread(id) {
  const item = await DB.get("items", id);
  if (!item) return { error: "Gönderi bulunamadı." };
  const jsons = [], tab = await browser.tabs.create({ url: "about:blank", active: false });
  let chain = [], last = Date.now();
  grabs.set(tab.id, { read: body => {
    for (const part of [body, ...body.split("\n")]) try { jsons.push(JSON.parse(part)); if (part === body) break; } catch { /* tek parça değil */ }
    const now = Parse.xThread(jsons, item);
    if (now.length > chain.length || !chain.length) last = Date.now();
    chain = now;
  } });
  try {
    await browser.tabs.update(tab.id, { url: item.url });
    const start = Date.now();
    while (Date.now() - start < 60000 && Date.now() - last < (chain.length ? 6000 : 25000)) {
      await sleep(1500);
      if (chain.length) await browser.tabs.executeScript(tab.id, { code: "scrollTo(0, document.documentElement.scrollHeight)" }).catch(() => {});
    }
  } catch (e) { console.warn(e); } finally { grabs.delete(tab.id); browser.tabs.remove(tab.id).catch(() => {}); }
  if (!chain.length) return { error: "X bu gönderiyi göstermedi. X'te oturumunun açık olduğuna bakıp yeniden dene." };
  await DB.patch([id], { thread: chain.length > 1 ? chain : [], chain: chain.length > 1 });
  if (chain.length > 1) { await DB.clear("big", id); await mediaChanged("big", id); keepMedia(); }
  notify();
  return { n: chain.length };
}
/* YouTube, oynatıcısını açan uygulamanın kendini tanıtmasını şart koşar (yoksa hata 153). Firefox eklenti sayfaları için
   bu bilgiyi göndermediğinden, yalnızca Arşivim'in kendi sayfasındaki oynatıcıya uygulamanın adı eklenir. */
browser.webRequest.onBeforeSendHeaders.addListener(d => {
  if (!(d.documentUrl || d.originUrl || "").startsWith(browser.runtime.getURL(""))) return {};
  return { requestHeaders: [...d.requestHeaders.filter(h => h.name.toLowerCase() !== "referer"), { name: "Referer", value: "https://arsivim.local/" }] };
}, { urls: ["https://www.youtube-nocookie.com/embed/*"], types: ["sub_frame"] }, ["blocking", "requestHeaders"]);
/* Videonun adresi. quiet: arkada sekme açılmaz. fresh: bilinen adres artık çalışmıyor, yenisi sorulur. */
async function videoUrl(i, { quiet, fresh } = {}) {
  if (i.platform === "x" && i.video && !fresh) return { url: i.video };
  const d = await (i.platform === "x" ? xPublic(i) : fetchDetail(i)).catch(() => null), gone = d?.state === "gone";
  if (d?.video && i.platform === "x") await DB.patch([i.id], { video: d.video });
  return { gone, url: d?.video || (quiet || gone ? "" : await videoFromTab(i)) };
}
const findingVideos = new Map();
/* Gönderinin içindeki ▶: video saklanmaz, arayüz bu adresten oynatır. */
function playVideo(id, fresh) {
  if (!findingVideos.has(id)) findingVideos.set(id, (async () => {
    const i = await DB.get("items", id);
    if (!i || (i.platform !== "x" && i.platform !== "instagram")) return { error: "Bu video burada oynatılamıyor." };
    const { url, gone } = await videoUrl(i, { fresh });
    if (url) return { url };
    return { error: gone ? "Gönderi artık açılmıyor. Silinmiş ya da gizlenmiş olabilir." : `Video alınamadı. ${i.platform === "x" ? "X" : "Instagram"} oturumunun bu Firefox’ta açık olduğuna bakıp yeniden dene.` };
  })().catch(e => { console.warn("Video bulunamadı:", e); return { error: "Video alınamadı. Biraz sonra yeniden dene." }; }).finally(() => findingVideos.delete(id)));
  return findingVideos.get(id);
}
const busyVideos = new Map();
function saveVideo(id, quiet) {
  if (!busyVideos.has(id)) busyVideos.set(id, takeVideo(id, quiet).finally(() => busyVideos.delete(id)));
  return busyVideos.get(id);
}
async function takeVideo(id, quiet) {
  const i = await DB.get("items", id);
  if (!i || i.platform === "youtube" || i.platform === "web" || i.platform === "reddit") return { error: "Bu video saklanamıyor." };
  if (!(await roomLeft())) return { error: "Bilgisayarında az yer kaldığı için video saklanmadı." };
  try {
    const { url, gone } = await videoUrl(i, { quiet });
    if (!url) return { error: gone ? "Gönderi artık açılmıyor, videosu alınamadı." : "Bu gönderide alınabilecek bir video bulunamadı." };
    await DB.put("video", id, await getBlob(url, "video/", 300000));
    await DB.patch([id], { kind: "video" });
    notify();
    return { ok: true };
  } catch (e) { console.warn("Video alınamadı:", e); return { error: "Video indirilemedi. Biraz sonra yeniden dene." }; }
}
let favs = false;
async function favVideos() {
  if (favs) return;
  favs = true;
  try {
    const have = new Set(await DB.keys("video"));
    let fails = 0;
    for (const i of (await DB.glance()).filter(i => i.fav && !i.hidden && !i.gone && i.kind === "video" && i.platform !== "youtube" && i.platform !== "web" && i.platform !== "reddit" && !have.has(i.id) && Date.now() - (i.videoTry || 0) > 30 * DAY)) {
      if (!(await settingsNow()).favVideo || fails >= 5) break;
      const r = await saveVideo(i.id, true);
      if (r.ok) fails = 0; else { fails++; await DB.patch([i.id], { videoTry: Date.now() }); }
      await sleep(SAVE.gap.instagram);
    }
  } catch (e) { console.error(e); }
  favs = false;
}
async function keepMedia() {
  const s = await settingsNow();
  if (s.favVideo) favVideos();
  if (!s.bigPics || s.bigPics === "off") return;
  saveLane("instagram");
  if (await mayUse({ origins: PIC_HOSTS })) { saveLane("x"); saveLane("youtube"); }
  if (await mayUse({ origins: RD_HOSTS })) saveLane("reddit");
}
setTimeout(keepMedia, 45000);
setInterval(keepMedia, HOUR);
