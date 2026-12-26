"use strict";
/* Arşivi koruyan arka plan işleri: haftalık yedek ve artık açılmayan gönderilerin izlenmesi. */
const HOUR = 3600e3, DAY = 24 * HOUR;
const mayUse = p => browser.permissions.contains(p).catch(() => false);

/* --- Otomatik yedek: İndirilenler/Arsivim klasörüne, son dördü kalacak biçimde --- */
const BACKUP = { every: 7 * DAY, keep: 4, part: 400e6, files: 20000 };
let backingUp = null;
function autoBackup() { return backingUp ||= writeBackup().finally(() => { backingUp = null; }); }
async function writeBackup() {
  const old = (await DB.get("meta", "backup")) || {};
  let url;
  try {
    if (!(await mayUse({ permissions: ["downloads"] }))) throw new Error("İndirme izni verilmedi.");
    const items = await DB.all();
    if (!items.length) return old;
    const blob = new Blob([JSON.stringify({ arsivim: 1, settings: await DB.get("meta", "settings"), scans: await DB.scans(), items })], { type: "application/json" });
    url = URL.createObjectURL(blob);
    const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-");
    const file = `Arsivim/arsivim-yedek-${day}.json`;
    const id = await browser.downloads.download({ url, filename: file, conflictAction: "overwrite", saveAs: false });
    await finished(id);
    let files = [{ id, file }, ...(old.files || []).filter(f => f.file !== file)];
    for (const f of files.slice(BACKUP.keep)) { await browser.downloads.removeFile(f.id).catch(() => {}); await browser.downloads.erase({ id: f.id }).catch(() => {}); }
    files = files.slice(0, BACKUP.keep);
    // Resimler çok yer tuttuğundan her seferinde yalnızca yeni gelenler ayrı dosyalara yazılır; eskilere dokunulmaz.
    let media = old.media;
    if ((await settingsNow()).backupMedia) media = await backupMedia(day, media, m => { media = m; });
    await DB.put("meta", "backup", { last: Date.now(), count: items.length, files, tried: Date.now(), ...(media && { media }) });
  } catch (e) {
    console.error("Yedek alınamadı:", e);
    await DB.put("meta", "backup", { ...old, ...(await DB.get("meta", "backup")), tried: Date.now(), error: String(e.message || e) });
  }
  if (url) URL.revokeObjectURL(url);
  browser.runtime.sendMessage({ type: "keeper" }).catch(() => {});
  return DB.get("meta", "backup");
}
async function finished(id, secs = 120) {
  for (let n = 0; n < secs * 5; n++) {
    const [d] = await browser.downloads.search({ id });
    if (d?.state === "complete") return;
    if (!d || d.state === "interrupted") throw new Error("Dosya yazılamadı" + (d?.error ? ` (${d.error})` : "") + ".");
    await sleep(200);
  }
  throw new Error("Dosya zamanında yazılamadı.");
}
/* --- Resim ve video yedeği: sıkıştırılmamış zip dosyaları. Adı "resimler" olan bu dosyalar bilgisayarda da açılabilir. --- */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crcOf = bytes => { let c = ~0; for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
/* files: [{ name, blob }]. Parçalar 400 MB'ı geçince bölündüğü için zip64 gerekmez. */
async function zip(files) {
  const body = [], dir = [], enc = new TextEncoder();
  let at = 0, dirLen = 0;
  for (const { name, blob } of files) {
    const n = enc.encode(name), crc = crcOf(new Uint8Array(await blob.arrayBuffer()));
    const head = (sig, extra) => { const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); let p = 0; const w = (x, s) => { s === 4 ? v.setUint32(p, x, true) : v.setUint16(p, x, true); p += s; };
      w(sig, 4); if (extra) w(20, 2); w(20, 2); w(0x800, 2); w(0, 2); w(0, 2); w(0x5821, 2); w(crc, 4); w(blob.size, 4); w(blob.size, 4); w(n.length, 2); w(0, 2); if (extra) { w(0, 2); w(0, 2); w(0, 2); w(0, 4); w(at, 4); } return v; };
    body.push(head(0x04034b50), n, blob);
    dir.push(head(0x02014b50, true), n);
    at += 30 + n.length + blob.size; dirLen += 46 + n.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, dirLen, true); end.setUint32(16, at, true);
  return new Blob([...body, ...dir, end], { type: "application/zip" });
}
const KINDS = { thumbs: "kucuk", big: "buyuk", video: "video" };
const fileName = id => encodeURIComponent(id).replace(/%3A/g, "+");
let mediaPart = null; // ayarlar penceresinde görünen ilerleme: { n, total }
async function backupMedia(day, was, keep) {
  const have = await DB.get("meta", "mediaDone") || {}, todo = [];
  for (const k in KINDS) { const old = new Set(have[k]); for (const id of await DB.keys(k)) if (!old.has(id)) todo.push([k, id]); }
  const stat = { parts: was?.parts || 0, count: was?.count || 0, bytes: was?.bytes || 0, last: Date.now() };
  mediaPart = { n: 0, total: todo.length };
  try {
    let files = [], size = 0, ids = [];
    const flush = async () => {
      if (!files.length) return void (ids.length && await DB.put("meta", "mediaDone", mark()));
      const blob = await zip([{ name: "arsivim-resimler.json", blob: new Blob([JSON.stringify({ arsivimResimler: 1 })]) }, ...files]), url = URL.createObjectURL(blob);
      try {
        const id = await browser.downloads.download({ url, filename: `Arsivim/arsivim-resimler-${day}-${stat.parts + 1}.zip`, conflictAction: "uniquify", saveAs: false });
        await finished(id, 1800);
      } finally { URL.revokeObjectURL(url); }
      stat.parts++; stat.count += ids.length; stat.bytes += blob.size;
      await DB.put("meta", "mediaDone", mark());
      keep({ ...stat });
      await DB.put("meta", "backup", { ...(await DB.get("meta", "backup")), media: { ...stat } });
      files = []; size = 0; ids = [];
    };
    const mark = () => { for (const [k, id] of ids) (have[k] ||= []).push(id); return have; };
    for (const [k, id] of todo) {
      const v = await DB.get(k, id), list = [v].flat().filter(b => b instanceof Blob);
      list.forEach((blob, n) => files.push({ name: `${KINDS[k]}/${fileName(id)}${k === "big" ? "/" + (n + 1) : ""}.${/video/.test(blob.type) ? "mp4" : /png/.test(blob.type) ? "png" : /webp/.test(blob.type) ? "webp" : "jpg"}`, blob }));
      size += list.reduce((n, b) => n + b.size, 0);
      ids.push([k, id]); mediaPart.n++;
      if (size > BACKUP.part || files.length > BACKUP.files) await flush();
    }
    await flush();
  } finally { mediaPart = null; }
  return stat;
}
/* Resmi değişen ya da silinen gönderi bir sonraki yedekte yeniden yazılır. */
async function mediaChanged(kind, id) {
  const d = await DB.get("meta", "mediaDone");
  if (d?.[kind] && (!id || d[kind].includes(id))) await DB.put("meta", "mediaDone", { ...d, [kind]: id ? d[kind].filter(x => x !== id) : [] });
}
async function backupIfDue() {
  const [s, b] = await Promise.all([settingsNow(), DB.get("meta", "backup")]);
  if (!s.backupOn || scanning()) return;
  if (Date.now() - (b?.last || 0) > BACKUP.every && Date.now() - (b?.tried || 0) > HOUR) await autoBackup();
}

/* --- Silinen ya da gizlenen gönderiler ---
   Her gönderinin herkese açık gömme bilgisi, çerezsiz ve yavaşça sorulur. Yalnızca açık bir "yok" yanıtı
   sayılır. Aynı sitede açılan bir gönderi görülmeden hiçbir şey işaretlenmez ki site arızası silinme sanılmasın. */
const WATCH = { again: 120 * DAY, back: 30 * DAY, gap: 4000, rest: 6 * HOUR };
const OEMBED = {
  youtube: i => "https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(i.url),
  x: i => "https://publish.twitter.com/oembed?omit_script=1&url=" + encodeURIComponent("https://twitter.com/" + i.url.split("/").slice(3).join("/")),
};
const WATCH_HOSTS = ["https://publish.twitter.com/*", "https://publish.x.com/*", "https://pbs.twimg.com/*", "https://i.ytimg.com/*"];
async function stillThere(i) {
  if (i.platform === "instagram") return (await fetchDetail(i)).state;
  const r = await fetch(OEMBED[i.platform](i), { credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(20000) });
  // 401 ve 403: gömmeye kapalı, korumalı ya da gizliye alınmış. YouTube'da hangisi olduğuna videonun sayfasından bakılır.
  if (i.platform === "youtube" && (r.status === 401 || r.status === 403)) return (await ytPublic(i)).why === "private" ? "gone" : "ok";
  return r.ok || r.status === 401 || r.status === 403 ? "ok" : r.status === 404 ? "gone" : "blocked";
}
// Neden görünmüyor: "deleted", "private", "account" ya da site söylemiyorsa "".
async function goneWhy(i) {
  try { return (i.platform === "x" ? await xPublic(i) : i.platform === "youtube" ? await ytPublic(i) : null)?.why || ""; } catch { return ""; }
}
let watching = false;
async function watch() {
  if (watching) return;
  watching = true;
  const lane = {}; // platform -> { queue, alive, waiting, until, odd }
  try {
    while ((await settingsNow()).watchOn) {
      const xOk = await mayUse({ origins: WATCH_HOSTS.slice(0, 1) });
      let did = false;
      for (const p of ["instagram", "youtube", "x"]) {
        if (p === "x" && !xOk) continue;
        if (p === "instagram" && (reading || [...scans.values()].some(s => s.platform === p && !s.finished))) continue;
        const l = lane[p] ||= { queue: null, alive: false, waiting: [], until: 0, odd: 0 };
        if (Date.now() < l.until) continue;
        if (!l.queue?.length) {
          const due = (await DB.glance()).filter(i => i.platform === p && !i.hidden && Date.now() - (i.checked || 0) > (i.gone ? WATCH.back : WATCH.again) && !l.waiting.includes(i.id));
          // Karışık sıra: aynı hesabın art arda silinmiş gönderileri site arızası gibi görünmesin.
          l.queue = due.map(i => [Math.random(), i]).sort((a, b) => a[0] - b[0]).slice(0, 300).map(x => x[1]);
          if (!l.queue.length) { l.until = Date.now() + WATCH.rest; continue; }
        }
        const i = l.queue.pop();
        let st;
        try { st = await stillThere(i); } catch { st = "blocked"; }
        did = true;
        if (st === "ok") {
          l.alive = true; l.odd = 0;
          await DB.patch([i.id], { checked: Date.now(), gone: 0, goneWhy: "" });
          if (i.gone) notify();
        } else if (st === "gone") {
          l.waiting.push(i.id);
          if (!l.alive && l.waiting.length > 20) { l.waiting = []; l.until = Date.now() + WATCH.rest; }
        } else if (++l.odd >= 3) { l.odd = 0; l.queue = null; l.waiting = []; l.alive = false; l.until = Date.now() + WATCH.rest; }
        if (l.alive && l.waiting.length) {
          for (const id of l.waiting) { const old = await DB.get("items", id); await DB.patch([id], { checked: Date.now(), gone: old?.gone || Date.now(), goneWhy: await goneWhy(old) }); }
          l.waiting = [];
          notify();
        }
      }
      await sleep(did ? WATCH.gap + Math.random() * 2000 : 60000);
    }
  } catch (e) { console.error(e); }
  watching = false;
}

/* --- X ve YouTube resimlerinin küçük kopyası: gönderi silinse de resmi kalsın --- */
let copying = false;
async function copyPics() {
  if (copying) return;
  copying = true;
  try {
    let fails = 0, done = 0;
    const have = new Set(await DB.keys("thumbs"));
    for (const i of await DB.glance()) {
      if (i.platform === "instagram" || i.platform === "reddit" || !i.thumb || i.hidden || have.has(i.id)) continue;
      if (!(await settingsNow()).watchOn || fails >= 10) break;
      try {
        const url = /pbs\.twimg\.com\/media/.test(i.thumb) && !i.thumb.includes("?") ? i.thumb + "?name=small" : i.thumb;
        const r = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(20000) });
        if (r.ok) { const b = await r.blob(); if (b.type.startsWith("image/")) { await DB.put("thumbs", i.id, await shrink(b)); done++; } fails = 0; }
        else if (r.status !== 404) fails++;
      } catch { fails++; }
      await sleep(250);
    }
    if (done) notify();
  } catch (e) { console.error(e); }
  copying = false;
}
async function keep() {
  await backupIfDue().catch(console.error);
  const s = await settingsNow();
  if (!s.watchOn) return;
  watch();
  if (await mayUse({ origins: WATCH_HOSTS })) copyPics();
}
setTimeout(keep, 30000);
setInterval(keep, HOUR);
