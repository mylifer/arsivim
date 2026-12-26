"use strict";
const APP = browser.runtime.getURL("app.html");
const scans = new Map(); // sekme no -> süren tarama

async function openApp() {
  for (const w of browser.extension.getViews({ type: "tab" })) {
    const t = await w.browser.tabs.getCurrent();
    if (!t) continue;
    await browser.windows.update(t.windowId, { focused: true });
    return browser.tabs.update(t.id, { active: true });
  }
  return newApp(await DB.get("meta", "ownWindow"));
}
// Kullanıcı isterse arayüz, sekmesiz ayrı bir pencerede uygulama gibi açılır.
async function newApp(ownWindow) {
  if (ownWindow) return browser.windows.create({ url: APP, type: "popup", width: 1400, height: 900 });
  const normal = (await browser.windows.getAll({ windowTypes: ["normal"] })).pop();
  if (!normal) return browser.windows.create({ url: APP });
  await browser.windows.update(normal.id, { focused: true });
  return browser.tabs.create({ url: APP, windowId: normal.id });
}
browser.browserAction.onClicked.addListener(openApp);

let changes = 0; // arşiv kaç kez değişti
const notify = () => ++changes && browser.runtime.sendMessage({ type: "changed" }).catch(() => {});

/* Taramalar tek sekmede sırayla yapılır: biri bitince aynı sekme sıradaki sayfaya geçer. */
const settingsNow = async () => (await DB.get("meta", "settings")) || {};
const running = () => [...scans.values()].filter(s => !s.finished || s.next.length);
const live = () => running().flatMap(s => [
  ...(s.finished ? [] : [{ key: s.key, state: s.state, until: s.until, found: s.finder ? s.lists.size : s.seen.size, added: s.added }]),
  ...s.next.map(key => ({ key, state: "wait" })),
]);
const tellLive = () => browser.runtime.sendMessage({ type: "live", live: live() }).catch(() => {});

let starting = Promise.resolve();
const startScan = (keys, mode, auto) => (starting = starting.catch(() => {}).then(() => start(keys, mode, auto)));
async function start(keys, mode, auto) {
  const busy = new Set(live().map(l => l.key));
  // Süren bir tarama varsa yenileri onun sırasına girer.
  const now = running()[0];
  if (now) {
    now.next.push(...keys.filter(k => !busy.has(k)));
    if (mode) for (const k of keys) now.modes.set(k, mode);
    await showScan();
    return tellLive();
  }
  // İşi bitmiş tarama sekmeleri birikmesin. Kullanıcı o sekmede başka yere gittiyse dokunulmaz.
  for (const [id, s] of scans) {
    scans.delete(id);
    const t = await browser.tabs.get(id).catch(() => null);
    if (t?.url && new URL(t.url).origin === new URL(s.url).origin && new RegExp(s.path).test(new URL(t.url).pathname)) browser.tabs.remove(id).catch(() => {});
  }
  // Önce boş sekme: tarama kaydı hazır olmadan sayfa yüklenip ilk veri kaçmasın.
  const tab = await browser.tabs.create({ url: "about:blank", active: true });
  await openNext(tab.id, keys, new Map(mode ? keys.map(k => [k, mode]) : []), auto);
}
// Kendiliğinden başlayan güncelleme bitince sekmesini kapatıp Arşivim'e döner.
async function endAuto(tabId) {
  scans.delete(tabId);
  tellLive();
  await openApp();
  browser.tabs.remove(tabId).catch(() => {});
}
// Reddit izni isteğe bağlı olduğundan okuyucu o sayfaya izin verildikten sonra eklenir.
let onReddit = null;
async function readReddit() {
  if (onReddit || !(await browser.permissions.contains({ origins: ["https://www.reddit.com/*"] }))) return;
  onReddit = await browser.contentScripts.register({ matches: ["https://www.reddit.com/*"], js: [{ file: "parse.js" }, { file: "content.js" }], runAt: "document_idle" });
}
async function openNext(tabId, keys, modes, auto) {
  await readReddit().catch(console.error);
  const settings = await settingsNow(), known = allSources(settings);
  const [key, ...next] = keys.filter(k => known.some(s => s.key === k));
  if (!key && auto) return endAuto(tabId);
  if (!key) { scans.delete(tabId); return tellLive(); }
  const src = known.find(s => s.key === key), old = await DB.get("meta", "scan:" + key);
  scans.set(tabId, {
    key, next, modes, auto, mode: modes.get(key) || (old?.fullDone ? "new" : "full"), state: "run", until: 0,
    platform: src.platform, list: src.list, playlist: src.playlist, finder: src.finder, path: src.path, url: src.url(settings),
    start: Date.now(), idx: 0, seen: new Set(), lists: new Map(), added: 0, knownRun: 0, net: 0, ops: new Set(), limitedAt: 0, queue: Promise.resolve(),
  });
  await browser.tabs.update(tabId, { url: scans.get(tabId).url });
  tellLive();
}
async function showScan() {
  const id = [...scans].find(([, s]) => running().includes(s))?.[0];
  if (id === undefined) return;
  const t = await browser.tabs.update(id, { active: true });
  await browser.windows.update(t.windowId, { focused: true });
}
// Bulunan listeler ayarlara yazılır; başka kanallarınki yalnızca kullanıcı isterse taranır.
async function saveLists(scan) {
  const settings = await settingsNow(), old = settings.playlists || [];
  const found = [...scan.lists.values()].map(l => ({ id: l.id, name: l.name || old.find(o => o.id === l.id)?.name || "Oynatma listesi", ...(l.by && { by: l.by }) }));
  scan.added = found.filter(l => !old.some(o => o.id === l.id)).length;
  await DB.put("meta", "settings", { ...settings, playlists: [...found, ...old.filter(o => !scan.lists.has(o.id))] });
  scan.next.push(...found.filter(l => !l.by).map(l => "yt-pl-" + l.id).filter(k => !scan.next.includes(k)));
}

// Bulunanları sırayla kaydeder; sıra, sayfadaki sırayı korur.
function save(scan, items, fromNet) {
  const job = scan.queue.then(async () => {
    if (fromNet) scan.net += items.length;
    items = items.filter(i => fromNet || !i.weak || !scan.net);
    if (!items.length) return;
    const fresh = [];
    for (const i of items) {
      delete i.weak;
      i.lists = [scan.list];
      if (!scan.seen.has(i.id)) { scan.seen.add(i.id); fresh.push(i.id); i.order = scan.start - scan.idx++; }
    }
    const first = items.filter(i => fresh.includes(i.id)), again = items.filter(i => !fresh.includes(i.id));
    const res = await DB.upsert(first, scan.mode === "full");
    if (again.length) await DB.upsert(again, false);
    for (const r of res) {
      if (r.isNew) { scan.added++; scan.knownRun = 0; } else scan.knownRun++;
    }
    for (const i of items) if ((i.platform === "instagram" || i.platform === "reddit") && i.thumb) wantThumb(i.id, i.thumb);
    notify();
  });
  scan.queue = job.catch(e => { scan.error = String(e.message || e); console.error(e); });
  return scan.queue;
}
const progress = s => ({ found: s.finder ? s.lists.size : s.seen.size, added: s.added, knownRun: s.knownRun, limitedAt: s.limitedAt, error: s.error });

/* Instagram resim adresleri bir süre sonra geçersiz olur; küçük bir kopyası saklanır. */
const thumbQueue = [];
const thumbKnown = new Set();
let thumbWorkers = 0, thumbNotice = null;
function wantThumb(id, url) {
  if (thumbKnown.has(id)) return;
  thumbKnown.add(id);
  thumbQueue.push([id, url]);
  while (thumbWorkers < 3 && thumbWorkers < thumbQueue.length) thumbWorker();
}
async function thumbWorker() {
  thumbWorkers++;
  let job;
  while ((job = thumbQueue.shift())) {
    const [id, url] = job;
    try {
      if (await DB.get("thumbs", id)) continue;
      const r = await fetch(url, { credentials: "omit" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const blob = await r.blob();
      if (!blob.type.startsWith("image/")) throw new Error("resim değil");
      await DB.put("thumbs", id, await shrink(blob));
    } catch (e) { thumbKnown.delete(id); console.warn("Küçük resim alınamadı:", id, e.message); }
  }
  thumbWorkers--;
  thumbNotice ||= setTimeout(() => { thumbNotice = null; notify(); }, 15000);
}
async function shrink(blob) {
  if (blob.size < 40000) return blob;
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, 400 / bmp.width);
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const small = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.8));
  return small && small.size < blob.size ? small : blob;
}

/* Tarama sekmesinin zaten indirdiği veriyi okur. Ek istek göndermez, sayfayı değiştirmez. */
function wanted(scan, d) {
  const p = new URL(d.url).pathname;
  if (scan.platform === "x") {
    // Beğeniler ve yer işaretleri X'in aynı "Geçmiş" bölümünde: diğer sekmelerin verisi karışmasın.
    const op = d.type === "xmlhttprequest" && p.match(/\/graphql\/[^/]+\/(\w+)$/)?.[1];
    if (op) scan.ops.add(op);
    const [mine, other] = scan.list === "liked" ? [/like|history/i, /bookmark|video|article/i] : [/bookmark|history/i, /like|video|article/i];
    return !!op && mine.test(op) && !other.test(op);
  }
  if (scan.platform !== "instagram") return false;
  if (d.type === "main_frame") return new RegExp(scan.path).test(p);
  return scan.list === "saved" ? /graphql|\/api\/v1\/feed\/(saved|collection)/.test(p) : /wbloks|\/api\/v1\/feed\/liked/.test(p);
}
function read(scan, d, body) {
  const json = s => { try { return JSON.parse(s.replace(/^for \(;;\);/, "")); } catch { return null; } };
  if (scan.platform === "x") {
    const whole = json(body);
    return Parse.xTimeline(whole || body.split("\n").map(json).filter(Boolean));
  }
  if (scan.list === "liked") return Parse.igLiked(body);
  if (d.type !== "main_frame") {
    return body.split("\n").flatMap(l => Parse.igSaved(json(l), /feed\/(saved|collection)/.test(d.url)));
  }
  const doc = new DOMParser().parseFromString(body, "text/html");
  return [...doc.querySelectorAll('script[type="application/json"]')].flatMap(s => Parse.igSaved(json(s.textContent), false));
}
const FILTER = { urls: ["https://www.instagram.com/*", "https://x.com/*", "https://api.x.com/*"], types: ["xmlhttprequest", "main_frame"] };
browser.webRequest.onBeforeRequest.addListener(d => {
  const scan = scans.get(d.tabId);
  if (!scan || !wanted(scan, d)) return;
  const f = browser.webRequest.filterResponseData(d.requestId);
  const dec = new TextDecoder();
  let body = "";
  f.ondata = e => { f.write(e.data); body += dec.decode(e.data, { stream: true }); };
  f.onstop = () => {
    f.close();
    try {
      const items = read(scan, d, body + dec.decode());
      if (items.length) save(scan, items, true);
    } catch (e) { console.warn("Yanıt okunamadı:", e); }
  };
}, FILTER, ["blocking"]);
browser.webRequest.onCompleted.addListener(d => {
  const scan = scans.get(d.tabId);
  if (scan && d.statusCode === 429) scan.limitedAt = Date.now();
}, { urls: FILTER.urls.concat("https://www.youtube.com/*") });

browser.tabs.onRemoved.addListener(async id => {
  const s = scans.get(id);
  if (!s) return;
  scans.delete(id);
  if (!s.finished) await record(s, "stopped");
  tellLive();
});

async function record(scan, reason) {
  await scan.queue;
  const old = await DB.get("meta", "scan:" + scan.key), found = scan.finder ? scan.lists.size : scan.seen.size;
  if (scan.finder && found) await saveLists(scan);
  if (scan.platform === "instagram") readDetails();
  // Hiçbir şey okunmadan kapatılan sekme, önceki taramanın kaydını silmesin.
  if (found || !old || reason !== "stopped") {
    const full = scan.mode === "full" && reason === "end" && found > 0;
    await DB.put("meta", "scan:" + scan.key, {
      last: Date.now(), found, added: scan.added, reason,
      // Bir kez sona kadar gidildiyse sonraki taramalar yalnızca yenilere bakabilir.
      fullDone: old?.fullDone || full, total: full ? found : (old?.total || 0) + (old?.total ? scan.added : 0),
    });
  }
  notify();
}
// Site kesti ise aynı sitenin kalan sayfaları da boşuna denenmez.
async function advance(tabId, scan, reason) {
  const known = allSources(await settingsNow());
  if (reason === "stopped" || reason === "left") scan.next = [];
  if (reason === "blocked") scan.next = scan.next.filter(k => known.find(s => s.key === k)?.platform !== scan.platform);
  tellLive();
  if (scan.auto && !scan.next.length && reason !== "stopped" && reason !== "left") setTimeout(() => { if (scans.get(tabId) === scan) endAuto(tabId); }, 2500);
  if (!scan.next.length) return "";
  setTimeout(() => { if (scans.get(tabId) === scan && scan.next.length) openNext(tabId, scan.next, scan.modes, scan.auto); }, 3000);
  return known.find(s => s.key === scan.next[0])?.label || "";
}

/* Instagram açıklamaları. Beğeniler sayfası yazı vermediği için her gönderinin herkese açık
   gömme sayfası tek tek okunur. Çerez gönderilmez, yani istekler hesapla ilişkili değildir.
   Instagram bu sayfayı tarayıcılara boş yolladığından eklenti kendini kendi adıyla tanıtır. */
const DETAIL = { min: 5000, max: 8000, back: 30 * 60e3, maxBack: 6 * 3600e3 };
const AGENT = "Arsivim/1.1 (personal bookmark add-on)";
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
let reading = false, wake = null, askedAgain = false;

async function detailState(change) {
  const st = { ...((await DB.get("meta", "details")) || {}), ...change };
  if (change) {
    await DB.put("meta", "details", st);
    browser.runtime.sendMessage({ type: "detail" }).catch(() => {});
  }
  return st;
}
async function fetchDetail(item) {
  const code = item.id.slice("instagram:".length);
  const r = await fetch(`https://www.instagram.com/p/${code}/embed/captioned/`, {
    credentials: "omit", cache: "no-store", headers: { "User-Agent": AGENT }, signal: AbortSignal.timeout(20000),
  });
  if (r.status === 404 || r.status === 410) return { state: "gone" };
  if (!r.ok) return { state: "blocked", after: Number(r.headers.get("retry-after")) * 1000 || 0 };
  return Parse.igEmbed(await r.text());
}
async function readDetails() {
  if (reading) { askedAgain = true; wake?.(); return; }
  reading = true;
  let queue = [], done = 0, odd = [], lonely = 0; // odd: tanınmayan sayfa dönen gönderiler
  const giveUp = async () => { if (odd.length) await DB.patch(odd.map(i => i.id), { detail: "gone" }); odd = []; };
  const rest = async (why, after = 0) => {
    const st = await detailState();
    const back = why === "offline" ? 0 : Math.min((st.back || DETAIL.back / 2) * 2, DETAIL.maxBack);
    await detailState({ back, until: Date.now() + (why === "offline" ? 5 * 60e3 : Math.max(back, after)), why });
  };
  try {
    for (;;) {
      const st = await detailState();
      if (st.paused) break;
      const wait = (st.until || 0) - Date.now();
      if (wait > 0 || [...scans.values()].some(s => s.platform === "instagram" && !s.finished)) {
        await Promise.race([sleep(Math.min(Math.max(wait, 10000), 60000)), new Promise(ok => { wake = ok; })]);
        wake = null;
        continue;
      }
      if (!queue.length) {
        askedAgain = false;
        queue = (await DB.glance()).filter(i => Parse.needsDetail(i) && !odd.some(o => o.id === i.id)).sort((a, b) => b.order - a.order).slice(0, 200);
        if (!queue.length) {
          if (odd.length) {
            if (++lonely >= 3) await giveUp(); else { odd = []; await rest("unknown"); }
            continue;
          }
          if (askedAgain) continue;
          break;
        }
      }
      const item = queue.shift();
      let d;
      try { d = await fetchDetail(item); } catch (e) { console.warn("Açıklama okunamadı:", e.message); d = { state: "offline" }; }
      if (d.state === "ok" || d.state === "gone") {
        await giveUp(); // diğerleri okunabildiğine göre sorun o gönderilerdeydi
        if (st.back) await detailState({ back: 0, until: 0 });
        const now = await DB.get("items", item.id);
        const change = { detail: d.state };
        if (d.author) change.author = d.author;
        if (d.text) Object.assign(change, { text: d.text, rich: true });
        if (d.thumb && !now?.thumb) change.thumb = d.thumb;
        if (d.kind && !now?.kind) change.kind = d.kind;
        await DB.patch([item.id], change);
        if (d.thumb) wantThumb(item.id, d.thumb);
        browser.runtime.sendMessage({ type: "detail" }).catch(() => {});
        if (++done % 10 === 0) notify();
      } else {
        // Tek bir tuhaf sayfa atlanır; art arda gelirse Instagram ara istiyor demektir.
        if (d.state === "unknown") odd.push(item); else queue.unshift(item);
        if (d.state !== "unknown" || odd.length >= 3) { queue.unshift(...odd); odd = []; await rest(d.state, d.after); }
      }
      await sleep(DETAIL.min + Math.random() * (DETAIL.max - DETAIL.min));
    }
  } catch (e) { console.error(e); }
  reading = false;
  if (done) notify();
}
readDetails();

browser.runtime.onMessage.addListener(async (m, sender) => {
  DB.forget(); // arayüz bir iş isteyince arşivin son hâline bakılır
  if (m.type === "newVersion") return askNewest(m.now);
  if (m.type === "applyUpdate") return applyUpdate();
  if (m.type === "details") { if ("paused" in m) await detailState({ paused: m.paused }); return void readDetails(); }
  if (m.type === "start") {
    if (m.auto) await DB.put("meta", "autoAt", Date.now());
    return startScan(m.keys, m.mode, m.auto);
  }
  if (m.type === "backupNow") return autoBackup();
  if (m.type === "mediaChanged") return mediaChanged(m.kind, m.id);
  if (m.type === "backup?") return { busy: !!backingUp, part: mediaPart };
  if (m.type === "backupAgain") return DB.clear("meta", "mediaDone").then(async () => { const b = await DB.get("meta", "backup"); if (b) await DB.put("meta", "backup", { ...b, media: undefined }); return autoBackup(); });
  if (m.type === "keep") return void keep();
  if (m.type === "live") return live();
  // Yanıt bekleyen her istek burada karşılanır: ayrı dinleyicide olsa bu dinleyicinin boş yanıtı önce giderdi.
  if (m.type === "fill?") return fillState;
  if (m.type === "dates?") return dateState;
  if (m.type === "links?") return linkState;
  if (m.type === "mind?") return askMind();
  if (m.type === "eyes?") return eyesState;
  if (m.type === "cloud?") return cloudNow().then(c => ({ ...cloudState, on: !!c.on, email: c.email || "", last: c.last || 0, full: c.full || "" }));
  if (m.type === "cloudConnect") return cloudConnect();
  if (m.type === "cloudLeave") return cloudLeave();
  if (m.type === "mindFind") return findMind(m.q);
  if (m.type === "mindDrop") return dropMind();
  if (m.type === "spot?") return spotState;
  if (m.type === "wantSpots") { wantSpots(m.list, m.now); return true; }
  if (m.type === "askSpot") return askSpot(m.q).catch(e => ({ error: String(e.message || e) }));
  if (m.type === "saveVideo") return saveVideo(m.id);
  if (m.type === "playVideo") return playVideo(m.id, m.fresh);
  if (m.type === "passing") { passing.add("x:" + m.id); return true; }
  if (m.type === "takeThread") return takeThread(m.id);
  if (m.type === "keepMedia") return keepMedia();
  if (m.type === "dropBig") return DB.clear("big").then(() => mediaChanged("big")).then(notify);
  if (m.type === "showScan") return showScan();
  if (m.type === "stopScan") return void browser.tabs.remove([...scans].filter(([, s]) => running().includes(s)).map(([id]) => id));
  if (m.type === "openApp") return void openApp();
  if (m.type === "ownWindow") {
    await DB.put("meta", "ownWindow", m.on);
    // Önce yenisi açılır: son sekme önce kapanırsa Firefox da kapanır.
    await newApp(m.on);
    return void browser.tabs.remove(sender.tab.id);
  }
  if (m.type === "scanning") return scanning();
  const scan = sender.tab && scans.get(sender.tab.id);
  if (m.type === "hello") {
    if (!scan || scan.finished) return null;
    const { mode, platform, list, playlist, path, finder, next, auto } = scan;
    return { mode, platform, list, playlist, path, finder, auto, more: next.length };
  }
  if (!scan) return null;
  if (m.type === "items") { await save(scan, m.items, false); tellLive(); return progress(scan); }
  if (m.type === "lists") { for (const l of m.lists) scan.lists.set(l.id, l); tellLive(); return progress(scan); }
  if (m.type === "rdNeeds") return (await DB.all()).filter(Parse.rdNeeds).map(i => i.id.slice(7));
  if (m.type === "rdFill") {
    const got = new Set(m.items.map(i => i.id)), lost = m.ids.map(id => "reddit:" + id).filter(id => !got.has(id));
    await DB.upsert(m.items.map(i => ({ ...i, lists: [] })));
    if (lost.length) await DB.patch(lost, { looked: Date.now() });
    for (const i of m.items) if (i.thumb) wantThumb(i.id, i.thumb);
    return notify();
  }
  if (m.type === "state") { scan.state = m.state; scan.until = m.until; return tellLive(); }
  if (m.type === "skip") return openNext(sender.tab.id, scan.next, scan.modes, scan.auto);
  if (m.type === "cancel") { scan.next = []; return tellLive(); }
  if (m.type === "back") return void browser.tabs.update(sender.tab.id, { url: scan.url });
  if (m.type === "finish") { scan.finished = true; await record(scan, m.reason);
    const next = await advance(sender.tab.id, scan, m.reason);
    const api = await browser.permissions.contains({ origins: ["https://api.x.com/*"] });
    return { ...progress(scan), next, version: browser.runtime.getManifest().version, api: api ? "izin var" : "izin yok", ops: [...scan.ops].slice(0, 6).join(" ") };
  }
});
