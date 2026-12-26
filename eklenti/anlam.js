"use strict";
/* Anlamına göre arama. Bu dosya arka planda ayrı bir işçi (Worker) olarak çalışır, onu mind.js açar ve kapatır.
   Küçük bir dil modeli her gönderinin yazısını 384 sayıya çevirir; anlamı yakın yazıların sayıları da yakın çıkar.
   Model Hugging Face'ten bir kez indirilir. Bütün hesap bu bilgisayarda yapılır, hiçbir yazı dışarı gönderilmez. */
importScripts("db.js");
const AT = "https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/2c4055b12046f11709e9df2c122e59ffbdc2f900/";
const FILES = [
  { key: "anlam:model", path: "onnx/model_quantized.onnx", size: 118308126, sum: "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc" },
  { key: "anlam:kelime", path: "tokenizer.json", size: 17082913, sum: "b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441" },
];
const DIM = 384, LONGEST = 128, BATCH = 8, BLOCK = 512, PAD = 1;
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const tell = state => postMessage({ type: "state", state });

/* ---------- Model ---------- */
let model = null, on = false;
async function download() {
  const total = FILES.reduce((n, f) => n + f.size, 0);
  let before = 0;
  for (const f of FILES) {
    if (!(await DB.get("meta", f.key))) {
      const r = await fetch(AT + f.path, { credentials: "omit", referrerPolicy: "no-referrer" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const all = new Uint8Array(f.size), from = r.body.getReader();
      let n = 0, told = 0;
      for (;;) {
        const { done, value } = await from.read();
        if (done) break;
        if (!on) { from.cancel(); return false; }
        if (n + value.length > f.size) throw new Error("dosya beklenenden büyük");
        all.set(value, n); n += value.length;
        if (Date.now() - told > 500) { told = Date.now(); tell({ phase: "down", part: (before + n) / total }); }
      }
      // Yarım ya da değişmiş dosya kullanılmaz.
      const sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", all))].map(b => b.toString(16).padStart(2, "0")).join("");
      if (sum !== f.sum) throw new Error("dosya eksik ya da bozuk indi");
      await DB.put("meta", f.key, new Blob([all]));
    }
    before += f.size;
  }
  return true;
}
async function open() {
  const [net, words] = await Promise.all(FILES.map(f => DB.get("meta", f.key)));
  if (!net || !words) throw new Error("model yok");
  const [ort, { Tokenizer }] = await Promise.all([import("./ui/anlam/ort.wasm.min.mjs"), import("./ui/anlam/tokenizers.min.mjs")]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = new URL("ui/anlam/", location.href).href;
  const tok = new Tokenizer(JSON.parse(await words.text()), { do_lower_case: true, model_max_length: 512, pad_token: "<pad>", unk_token: "<unk>", bos_token: "<s>", eos_token: "</s>", cls_token: "<s>", sep_token: "</s>" });
  const session = await ort.InferenceSession.create(new Uint8Array(await net.arrayBuffer()), { executionProviders: ["wasm"] });
  return { ort, tok, session };
}
// Bütün hesaplar tek sıradan geçer: arama, okumanın arasına girer.
let line = Promise.resolve();
const embed = texts => (line = line.catch(() => {}).then(async () => {
  model ||= open().catch(e => { model = null; throw e; });
  const { ort, tok, session } = await model;
  const ids = texts.map(t => { const x = tok.encode(t).ids; return x.length > LONGEST ? [...x.slice(0, LONGEST - 1), x.at(-1)] : x; });
  const len = Math.max(...ids.map(x => x.length)), size = [ids.length, len], a = new BigInt64Array(ids.length * len).fill(BigInt(PAD)), m = new BigInt64Array(a.length);
  ids.forEach((x, r) => x.forEach((v, c) => { a[r * len + c] = BigInt(v); m[r * len + c] = 1n; }));
  const feed = { input_ids: new ort.Tensor("int64", a, size), attention_mask: new ort.Tensor("int64", m, size) };
  if (session.inputNames.includes("token_type_ids")) feed.token_type_ids = new ort.Tensor("int64", new BigInt64Array(a.length), size);
  const h = (await session.run(feed)).last_hidden_state.data;
  return ids.map((x, r) => {
    const v = new Float32Array(DIM);
    for (let c = 0; c < x.length; c++) for (let k = 0, o = (r * len + c) * DIM; k < DIM; k++) v[k] += h[o + k];
    const n = Math.hypot(...v) || 1;
    return v.map(z => z / n);
  });
}));

/* ---------- Okunan gönderiler ----------
   "anlam:0", "anlam:1"… her biri en çok 512 gönderi tutar. Yazısı değişen gönderi yeniden okunur, sonuncusu geçerlidir. */
let read = null;
async function load() {
  if (read) return read;
  const { blocks = 0 } = (await DB.get("meta", "anlam")) || {}, parts = [];
  for (let b = 0; b < blocks; b++) { const p = await DB.get("meta", "anlam:" + b); if (p) parts.push(p); }
  read = { ids: [], sigs: [], vec: new Int8Array(Math.max(1024, parts.reduce((n, p) => n + p.ids.length, 0) + 512) * DIM), at: new Map(), blocks, mean: null };
  for (const p of parts) add(p);
  // Az az eklenen parçalar çoğalınca derlenip toplanır.
  if (blocks > 60 && blocks > (2 * read.ids.length) / BLOCK) {
    let b = 0;
    for (let n = 0; n < read.ids.length; n += BLOCK) await DB.put("meta", "anlam:" + b++, { ids: read.ids.slice(n, n + BLOCK), sigs: read.sigs.slice(n, n + BLOCK), vec: read.vec.slice(n * DIM, Math.min(n + BLOCK, read.ids.length) * DIM) });
    await DB.put("meta", "anlam", { blocks: (read.blocks = b) });
    for (; b < blocks; b++) await DB.clear("meta", "anlam:" + b);
  }
  return read;
}
function add(p) {
  p.ids.forEach((id, n) => {
    let j = read.at.get(id);
    if (j === undefined) {
      read.at.set(id, (j = read.ids.length)); read.ids.push(id);
      if ((j + 1) * DIM > read.vec.length) { const big = new Int8Array(Math.ceil(read.vec.length * 1.25 / DIM + 512) * DIM); big.set(read.vec); read.vec = big; }
    }
    read.sigs[j] = p.sigs[n];
    read.vec.set(p.vec.subarray(n * DIM, (n + 1) * DIM), j * DIM);
  });
  read.mean = null;
}
const said = i => [i.platform === "reddit" ? (i.author || "").slice(2) : "", i.text, i.links?.map(l => l.t).filter(Boolean).join(". "), i.note, (i.desc || "").slice(0, 200), (i.picText || "").slice(0, 200)]
  .filter(Boolean).join(". ").replace(/https?:\/\/\S+/g, " ").replace(/\s+/g, " ").trim().slice(0, 400).toWellFormed();
let busy = false, again = false;
async function index() {
  if (busy) { again = true; return; }
  busy = true;
  try {
    do {
      again = false;
      await load();
      const todo = (await DB.all()).filter(i => !i.hidden).sort((a, b) => b.order - a.order).map(i => ({ id: i.id, t: said(i) })).filter(i => /\p{L}{3}/u.test(i.t));
      const left = todo.filter(i => read.sigs[read.at.get(i.id)] !== i.t.length), total = todo.length;
      if (!left.length) { tell({ phase: "", left: 0, total }); continue; }
      tell({ phase: "down", part: 0, left: left.length, total });
      if (!(await download())) break;
      let done = 0, spent = 0, told = 0;
      for (let n = 0; n < left.length && on; n += BLOCK) {
        // Boyu yakın yazılar birlikte okunur, böylece boşa hesap yapılmaz.
        const part = left.slice(n, n + BLOCK).sort((a, b) => a.t.length - b.t.length), out = { ids: [], sigs: [], vec: new Int8Array(part.length * DIM) };
        for (let k = 0; k < part.length && on; k += BATCH) {
          const now = part.slice(k, k + BATCH), t = performance.now();
          (await embed(now.map(i => i.t))).forEach((v, r) => { out.vec.set(v.map(z => Math.round(z * 127)), (k + r) * DIM); out.ids.push(now[r].id); out.sigs.push(now[r].t.length); });
          const took = performance.now() - t;
          await wait(took / 4); // bilgisayar rahat kalsın, bekleyen arama varsa araya girsin
          spent += took * 1.25; done += now.length;
          if (Date.now() - told > 2000) { told = Date.now(); tell({ phase: "read", left: left.length - done, total, pace: spent / done / 1000 }); }
        }
        if (!out.ids.length) break;
        await DB.put("meta", "anlam:" + read.blocks, { ...out, vec: out.vec.slice(0, out.ids.length * DIM) });
        await DB.put("meta", "anlam", { blocks: ++read.blocks });
        add(out);
      }
      tell({ phase: "", left: left.length - done, total });
    } while (again && on);
    postMessage({ type: "done" });
  } catch (e) {
    console.error(e);
    postMessage({ type: "done", error: /quota/i.test(e.name + e.message) ? "yer" : /HTTP|network|fetch/i.test(e.message) ? "ag" : String(e.message || e) });
  }
  busy = false;
  if (!on) tell({ phase: "" });
}

/* ---------- Arama ---------- */
async function find(q) {
  const { ids, vec } = await load(), N = ids.length;
  if (!N) return [];
  // Bütün gönderilerin ortak yanı (ortalaması) çıkarılınca benzerlikler daha iyi ayrışır.
  if (!read.mean) {
    const mean = new Float32Array(DIM), size = new Float32Array(N);
    for (let i = 0; i < N; i++) for (let k = 0, o = i * DIM; k < DIM; k++) mean[k] += vec[o + k] / N;
    for (let i = 0; i < N; i++) { let s = 0; for (let k = 0, o = i * DIM; k < DIM; k++) { const d = vec[o + k] - mean[k]; s += d * d; } size[i] = Math.sqrt(s) || 1; }
    Object.assign(read, { mean, size });
  }
  const { mean, size } = read, v = (await embed([q.toWellFormed()]))[0].map((z, k) => z * 127 - mean[k]), n = Math.hypot(...v) || 1, out = [];
  for (let i = 0; i < N; i++) {
    let s = 0;
    for (let k = 0, o = i * DIM; k < DIM; k++) s += (vec[o + k] - mean[k]) * v[k];
    s /= n * size[i];
    if (s > 0.25) out.push([ids[i], Math.round(s * 1000) / 1000]);
  }
  return out.sort((a, b) => b[1] - a[1]).slice(0, 4000);
}
onmessage = async ({ data: m }) => {
  if (m.type === "index") { on = true; index(); }
  if (m.type === "stop") on = false;
  if (m.type === "find") {
    try { postMessage({ type: "found", n: m.n, list: await find(m.q) }); }
    catch (e) { console.error(e); postMessage({ type: "found", n: m.n, error: String(e.message || e) }); }
  }
};
