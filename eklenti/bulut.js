"use strict";
/* Arşivi kullanıcının kendi Google Drive'ındaki "Arşivim" klasörüyle eşitler. Ayrı bir işçi (Worker) olarak çalışır, onu cloud.js açar.
   Klasörde üç tür dosya durur:
     arsivim.json.gz        gönderiler, ayarlar, taramalar, haritada bulunan yerler
     anlam.bin              yapay zekânın okudukları (gönderi başına 384 sayı), yeni bilgisayar baştan okumasın diye
     resimler-….zip         resimler ve videolar, bir kez yazılır, sonra yalnızca yeni gelenler eklenir
   Birleştirme üçlüdür: son eşitlenen hâl saklanır, hangi tarafın neyi değiştirdiği ona bakarak anlaşılır. Hiçbir gönderi silinmez. */
importScripts("db.js", "importers.js", "pack.js");
const API = "https://www.googleapis.com/drive/v3/", UP = "https://www.googleapis.com/upload/drive/v3/files";
const MAIN = "arsivim.json.gz", MEANS = "anlam.bin", DIM = 384, BLOCK = 512;
const PACK = { size: 50e6, files: 3000 }, ROOM = { drive: 1.5e9, disk: 2e9 };
let token = "", stop = false;
const tell = state => postMessage({ type: "state", state });
const wait = ms => new Promise(ok => setTimeout(ok, ms));
// Guard'dan (cloud.js) istenen işler: yeni anahtar almak, yapay zekâyı bekletmek
const asks = new Map(); let turn = 0;
const ask = (what, more) => new Promise(ok => { asks.set(++turn, ok); postMessage({ type: "ask", n: turn, what, ...more }); });

/* ---------- Google Drive ---------- */
class Trouble extends Error { constructor(why) { super(why); this.why = why; } }
async function drive(url, opt = {}, ms = 60000) {
  for (let n = 0, fresh = false; ; n++) {
    if (stop) throw new Trouble("dur");
    let r = null;
    try { r = await fetch(url, { ...opt, credentials: "omit", cache: "no-store", headers: { ...opt.headers, Authorization: "Bearer " + token }, signal: AbortSignal.timeout(ms) }); } catch { /* ağ kesik, aşağıda yeniden denenir */ }
    if (r?.ok) return r;
    if (r?.status === 401 && !fresh) { fresh = true; token = await ask("token", { old: token }); if (!token) throw new Trouble("giris"); continue; }
    if (r?.status === 401) throw new Trouble("giris");
    const text = r ? await r.text().catch(() => "") : "";
    if (/storageQuotaExceeded/.test(text)) throw new Trouble("dolu");
    if (/accessNotConfigured|SERVICE_DISABLED/.test(text)) throw new Trouble("kapali");
    const again = !r || r.status === 429 || r.status >= 500 || /ateLimitExceeded/.test(text);
    if (!again) throw Object.assign(new Trouble("Google " + r.status), { status: r.status });
    if (n >= 3) throw new Trouble("ag");
    await wait([2000, 8000, 30000][n]);
  }
}
const FIELDS = "id,name,md5Checksum,size,createdTime";
async function list(q) {
  const out = [];
  for (let page = ""; ;) {
    const r = await (await drive(`${API}files?${new URLSearchParams({ q, fields: `nextPageToken,files(${FIELDS})`, orderBy: "createdTime", pageSize: "1000", ...(page && { pageToken: page }) })}`)).json();
    out.push(...r.files);
    if (!(page = r.nextPageToken)) return out;
  }
}
async function folder() {
  const [old] = await list("name = 'Arşivim' and mimeType = 'application/vnd.google-apps.folder' and trashed = false");
  if (old) return old.id;
  return (await (await drive(API + "files?fields=id", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Arşivim", mimeType: "application/vnd.google-apps.folder" }) })).json()).id;
}
async function send(blob, { id, name, parent }) {
  const start = await drive(`${UP}${id ? "/" + id : ""}?uploadType=resumable&fields=${FIELDS}`, {
    method: id ? "PATCH" : "POST", headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "application/octet-stream" },
    body: JSON.stringify(id ? {} : { name, parents: [parent] }),
  });
  const at = start.headers.get("location");
  if (!at?.startsWith("https://www.googleapis.com/")) throw new Trouble("ag");
  return (await drive(at, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: blob }, 30 * 60e3)).json();
}
const fetchFile = async (id, ms = 30 * 60e3) => (await drive(`${API}files/${id}?alt=media`, {}, ms)).blob();
const squeeze = text => new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).blob();
const expand = async blob => new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).text();

/* ---------- Birleştirme ---------- */
// Alanların sırası önemsizdir: yoksa iki bilgisayar aynı arşivi birbirine boşuna gönderip durur.
const flat = x => Array.isArray(x) ? "[" + x.map(y => flat(y ?? null)).join() + "]" : x && typeof x === "object" ? "{" + Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + flat(x[k])).join() + "}" : JSON.stringify(x);
const same = (a, b) => a === b || flat(a) === flat(b);
const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);
const isRows = x => Array.isArray(x) && x.length > 0 && x.every(r => isObj(r) && ("id" in r || "name" in r));
const rowKey = r => r.id ?? r.name;
// Bu alanlar birer küme: iki taraftaki eklemeler ve çıkarmalar birlikte uygulanır. Öteki diziler bütün olarak değişir.
const SETS = new Set(["lists", "tags", "cols", "noTags", "added", "keywords", "words"]);
function join(base, mine, theirs, key) {
  if (same(mine, theirs)) return mine;
  if (same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  if (mine === undefined) return theirs;
  if (theirs === undefined) return mine;
  if (isObj(mine) && isObj(theirs)) return joinObj(isObj(base) ? base : {}, mine, theirs);
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    if (SETS.has(key) && !isRows(mine) && !isRows(theirs)) { const b = new Set(base || []), t = new Set(theirs), m = new Set(mine); return [...mine.filter(x => t.has(x) || !b.has(x)), ...theirs.filter(x => !m.has(x) && !b.has(x))]; }
    if ((isRows(mine) || !mine.length) && (isRows(theirs) || !theirs.length)) {
      const at = l => new Map((l || []).map(r => [rowKey(r), r])), b = at(base), t = at(theirs), out = [];
      for (const r of mine) { const x = join(b.get(rowKey(r)), r, t.get(rowKey(r))); if (x !== undefined) out.push(x); }
      const had = at(mine);
      for (const r of theirs) if (!had.has(rowKey(r)) && !b.has(rowKey(r))) out.push(r);
      return out;
    }
  }
  return mine; // iki bilgisayarda da değiştiyse bu bilgisayardaki kalır, sonra ötekine de gider
}
function joinObj(base, mine, theirs) {
  const out = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) { const v = join(base[k], mine[k], theirs[k], k); if (v !== undefined) out[k] = v; }
  return out;
}
// İlk karşılaşma: ortak bir geçmiş yoktur. Buluttaki geçerlidir, buradakiler ona eklenir.
const meetItem = (mine, theirs) => ({ ...mine, ...DB.merge(theirs, mine), ...((theirs.manualCat || mine.manualCat) && { manualCat: theirs.manualCat || mine.manualCat }) });
function meetSettings(mine, theirs) {
  if (!mine) return theirs;
  const more = k => [...(theirs[k] || []), ...(mine[k] || []).filter(x => !(theirs[k] || []).some(y => y.id === x.id))];
  return { ...mine, ...theirs, authorRules: { ...mine.authorRules, ...theirs.authorRules }, collections: more("collections"), playlists: more("playlists") };
}
const joinScans = (mine, theirs) => {
  const out = { ...theirs };
  for (const [k, v] of Object.entries(mine)) out[k] = !out[k] || (v.last || 0) >= (out[k].last || 0) ? { ...v, ...((v.fullDone || out[k]?.fullDone) && { fullDone: true }) } : { ...out[k], ...((v.fullDone || out[k].fullDone) && { fullDone: true }) };
  return out;
};

/* ---------- Gönderiler ve ayarlar ---------- */
async function gather() {
  const [items, settings, scans, spots] = await Promise.all([DB.all(), DB.get("meta", "settings"), DB.scans(), DB.get("meta", "spotGot")]);
  return { items, settings: settings || null, scans, spots: spots || {} };
}
async function takeIn(doc, base) {
  const was = new Map((base?.items || []).map(i => [i.id, i])), before = new Map((await DB.all()).map(i => [i.id, flat(i)]));
  // Yalnızca bulutta değişmiş gönderilere dokunulur. O arada yapılan düzeltme kaybolmasın diye birleştirme yazılırken yapılır.
  const news = doc.items.filter(i => { const f = flat(i); return f !== before.get(i.id) && f !== (was.has(i.id) ? flat(was.get(i.id)) : ""); });
  if (doc.settings) await DB.change("meta", ["settings"], (_, mine) => !base?.settings ? meetSettings(mine, doc.settings) : mine ? joinObj(base.settings, mine, doc.settings) : doc.settings);
  for (let n = 0; n < news.length; n += 1000) {
    const part = new Map(news.slice(n, n + 1000).map(i => [i.id, i]));
    await DB.change("items", [...part.keys()], (id, mine) => { const t = part.get(id), b = was.get(id); return !mine ? t : b ? joinObj(b, mine, t) : meetItem(mine, t); });
    tell({ phase: "in", part: Math.min(1, (n + 1000) / news.length) });
  }
  const scans = await DB.scans(), next = joinScans(scans, doc.scans || {});
  for (const [k, v] of Object.entries(next)) if (!same(v, scans[k])) await DB.put("meta", "scan:" + k, v);
  if (doc.spots && Object.keys(doc.spots).length) await DB.change("meta", ["spotGot"], (_, mine) => ({ ...doc.spots, ...mine }));
  return news.length;
}
const stored = async key => { const b = await DB.get("meta", key); return b ? JSON.parse(await expand(b)) : null; };
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const keepMe = me => DB.change("meta", ["cloud"], (_, now) => ({ ...now, ...me, on: now?.on }));
async function posts(me, files) {
  let main = files.find(f => f.name === MAIN), fresh = 0, history = me.history || [];
  if (main && main.md5Checksum !== me.md5) {
    tell({ phase: "in", part: 0 });
    const blob = await fetchFile(main.id), doc = JSON.parse(await expand(blob));
    if (doc.arsivim !== 1 || !Array.isArray(doc.items)) throw new Trouble("bozuk");
    // Buluttaki dosya benim son yazdığımı görmeden yazıldıysa ortak geçmiş ondan önceki hâldir.
    const seen = !me.mine || (doc.history || []).includes(me.mine);
    fresh = await takeIn(doc, await stored(seen ? "cloudBase" : "cloudBase0"));
    history = doc.history || [];
    await DB.put("meta", "cloudBase", blob);
    Object.assign(me, { md5: main.md5Checksum, sum: "", history, mine: history.at(-1) || "" });
    await keepMe(me);
  }
  const now = await gather();
  if (!now.items.length && !main) return { fresh, n: 0 };
  const sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(flat(now))))].map(b => b.toString(16).padStart(2, "0")).join("");
  if (!main || sum !== me.sum) {
    // Buluttakinin birebir aynısıysa yeniden gönderilmez.
    const base = me.sum || !main ? null : await stored("cloudBase");
    if (!base || !same({ items: base.items, settings: base.settings, scans: base.scans, spots: base.spots }, now)) {
      tell({ phase: "out" });
      const id = newId(), blob = await squeeze(JSON.stringify({ arsivim: 1, history: [...history, id].slice(-30), ...now }));
      const [last] = (await list(`'${me.folder}' in parents and name = '${MAIN}' and trashed = false`));
      if (last && last.md5Checksum !== me.md5) return posts(me, [last]).then(r => ({ ...r, fresh: r.fresh + fresh })); // o sırada başka bilgisayar yazmış: önce o alınır
      const got = await send(blob, { id: main?.id, name: MAIN, parent: me.folder });
      const old = await DB.get("meta", "cloudBase");
      if (old) await DB.put("meta", "cloudBase0", old);
      await DB.put("meta", "cloudBase", blob);
      Object.assign(me, { md5: got.md5Checksum, mine: id, history: [...history, id].slice(-30) });
    }
    me.sum = sum;
  }
  return { fresh, n: now.items.length };
}

/* ---------- Yapay zekânın okudukları ---------- */
async function readMeans() {
  const { blocks = 0 } = (await DB.get("meta", "anlam")) || {}, at = new Map();
  for (let b = 0; b < blocks; b++) { const p = await DB.get("meta", "anlam:" + b); p?.ids.forEach((id, n) => at.set(id, { sig: p.sigs[n], vec: p.vec.subarray(n * DIM, (n + 1) * DIM) })); }
  return { blocks, at };
}
async function means(me, files) {
  const there = files.find(f => f.name === MEANS), here = await readMeans();
  if (there && there.md5Checksum !== me.meansMd5) {
    tell({ phase: "means" });
    const raw = await (await fetchFile(there.id)).arrayBuffer(), size = new DataView(raw).getUint32(0, true), { ids, sigs } = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))), vec = new Int8Array(raw, 4 + size);
    if (vec.length !== ids.length * DIM) throw new Trouble("bozuk");
    const news = ids.map((_, n) => n).filter(n => !here.at.has(ids[n]));
    for (let n = 0; n < news.length; n += BLOCK) {
      const part = news.slice(n, n + BLOCK), out = { ids: part.map(k => ids[k]), sigs: part.map(k => sigs[k]), vec: new Int8Array(part.length * DIM) };
      part.forEach((k, r) => { out.vec.set(vec.subarray(k * DIM, (k + 1) * DIM), r * DIM); here.at.set(ids[k], { sig: sigs[k], vec: out.vec.subarray(r * DIM, (r + 1) * DIM) }); });
      await DB.put("meta", "anlam:" + here.blocks, out);
      await DB.put("meta", "anlam", { blocks: ++here.blocks });
    }
    me.meansMd5 = there.md5Checksum; me.meansN = ids.length;
  }
  // 28 MB'lık dosya her küçük değişiklikte değil, biriken okuma çoğalınca yenilenir.
  const n = here.at.size, more = n - (there ? me.meansN || 0 : 0);
  if (!n || (there && more < Math.max(500, n / 50))) return;
  tell({ phase: "means" });
  const all = [...here.at], head = new TextEncoder().encode(JSON.stringify({ ids: all.map(x => x[0]), sigs: all.map(x => x[1].sig) })), vec = new Int8Array(n * DIM), len = new Uint8Array(4);
  all.forEach(([, x], r) => vec.set(x.vec, r * DIM)); new DataView(len.buffer).setUint32(0, head.length, true);
  const got = await send(new Blob([len, head, vec]), { id: there?.id, name: MEANS, parent: me.folder });
  me.meansMd5 = got.md5Checksum; me.meansN = n;
}

/* ---------- Resimler ve videolar ---------- */
async function media(me, files) {
  // Hangi pakette ne var: paket buluttan silinirse içindekiler yeniden gönderilir.
  const packs = (await DB.get("meta", "cloudPacks")) || {}, there = files.filter(f => /^resimler-.*\.zip$/.test(f.name));
  for (const id of Object.keys(packs)) if (!there.some(f => f.id === id)) delete packs[id];
  const news = there.filter(f => !packs[f.id]), all = news.reduce((n, f) => n + +f.size, 0);
  let got = 0, added = 0, full = "";
  for (const f of news) {
    const e = await navigator.storage.estimate().catch(() => null);
    if (e && e.quota - e.usage < ROOM.disk + +f.size) { full = "disk"; break; }
    tell({ phase: "picsIn", part: got / all, size: all });
    const r = await Import.putMedia(await fetchFile(f.id), () => {});
    packs[f.id] = r.names; added += r.added; got += +f.size;
    await DB.put("meta", "cloudPacks", packs);
    if (r.added) postMessage({ type: "step" });
  }
  const todo = [];
  for (const k in PACK_KINDS) { const have = new Set(Object.values(packs).flatMap(p => p[k] || [])); for (const id of await DB.keys(k)) if (!have.has(id)) todo.push([k, id]); }
  if (!todo.length || full) return { added, full };
  const free = async () => { const q = (await (await drive(API + "about?fields=storageQuota(limit,usage)")).json()).storageQuota; return q?.limit ? q.limit - q.usage : Infinity; };
  let left = await free(), n = 0;
  while (n < todo.length) {
    let size = 0; const list = [], names = {}, from = n;
    while (n < todo.length && size < PACK.size && list.length < PACK.files) {
      const [k, id] = todo[n++], f = packFiles(k, id, await DB.get(k, id));
      if (!f.length) continue;
      list.push(...f); size += f.reduce((s, x) => s + x.blob.size, 0); (names[k] ||= []).push(id);
    }
    if (!list.length) break;
    // Drive'ın son 1,5 GB'ına dokunulmaz: aynı alanı Gmail de kullanır, dolarsa e-posta gelmez.
    if (left - size < ROOM.drive) { full = "drive"; n = from; break; }
    tell({ phase: "picsOut", part: from / todo.length, size: 0 });
    const f = await send(await zip([PACK_MARK(), ...list]), { name: `resimler-${newId()}.zip`, parent: me.folder });
    left -= size; packs[f.id] = names;
    await DB.put("meta", "cloudPacks", packs);
  }
  return { added, full, left: todo.length - n };
}

/* ---------- Bir tur ---------- */
async function sync() {
  let result;
  try {
    const me = (await DB.get("meta", "cloud")) || {}, dir = await folder();
    // Klasör silinmiş ya da başka bir hesaba geçilmişse baştan başlanır.
    if (me.folder !== dir) { for (const k of ["cloudBase", "cloudBase0", "cloudPacks"]) await DB.clear("meta", k); Object.assign(me, { folder: dir, md5: "", mine: "", sum: "", history: [], meansMd5: "", meansN: 0 }); }
    if (!me.email) me.email = (await (await drive(API + "about?fields=user(emailAddress)")).json()).user?.emailAddress || "";
    const save = () => keepMe(me);
    await save();
    const files = await list(`'${dir}' in parents and trashed = false`), { fresh, n } = await posts(me, files);
    await save();
    if (fresh) postMessage({ type: "step" });
    // Okuma sürerken bu dosyalara dokunulmaz, bir sonraki turda bakılır.
    if (await ask("hold")) { try { await means(me, files); await save(); } finally { postMessage({ type: "free" }); } }
    const pics = await media(me, files);
    Object.assign(me, { last: Date.now(), n, full: pics.full });
    await save();
    result = { fresh, pics: pics.added };
  } catch (e) {
    if (!(e instanceof Trouble)) console.error("Eşitlenemedi:", e);
    result = { error: e instanceof Trouble ? e.why : /quota/i.test(e.name) ? "disk" : String(e?.message || e) };
  }
  postMessage({ type: "done", ...result });
}
onmessage = ({ data: m }) => {
  if (m.type === "sync") { token = m.token; sync(); }
  if (m.type === "answer") { asks.get(m.n)?.(m.value); asks.delete(m.n); }
  if (m.type === "stop") stop = true;
};
