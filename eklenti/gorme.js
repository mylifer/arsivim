"use strict";
/* Resimde ne olduğunu tanır. Ayrı bir işçi (Worker) olarak çalışır, onu eyes.js açar ve kapatır.
   SigLIP 2 modelinin yalnızca resim yarısı bir kez Hugging Face'ten iner. Resmi 768 sayıya çevirir; bu sayılar gorme-soz.js'teki
   sözlerin hazır sayılarıyla (gorme.bin) karşılaştırılır. Bütün hesap bu bilgisayarda yapılır, hiçbir resim dışarı gönderilmez. */
importScripts("db.js", "model.js", "gorme-soz.js");
const AT = "https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX/resolve/dedd1e35000301332db9d8d769b3c0f9d5af72ad/";
const FILES = [{ key: "gorme:model", path: "onnx/vision_model_q4.onnx", size: 63267466, sum: "03e61be280fb24114facd87a1e1e6b2b654aad49845686da2f930c72740914aa" }];
const SIDE = 224, DIM = 768;
/* near: resimle söz ne kadar yakın olmalı; odd: olağan resimlerden kaç kat ayrılmalı ("oda" gibi her resme uyan sözler elensin).
   Kategori vermek için daha emin olmak gerekir. 600 etiketli fotoğrafta söylenen on sözden dokuzu doğru çıktı. */
const SURE = { near: 0.09, odd: 2.5, catNear: 0.1, catOdd: 3, most: 5, pics: 4 };
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const tell = state => postMessage({ type: "state", state });
let on = false, mayX = false;

async function open() {
  const [net, words] = await Promise.all([DB.get("meta", FILES[0].key), fetch("gorme.bin").then(r => r.arrayBuffer())]);
  const ort = await import("./ui/anlam/ort.wasm.min.mjs");
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = new URL("ui/anlam/", location.href).href;
  const raw = new Int8Array(words), vec = new Float32Array(raw.length);
  for (let r = 0; r < raw.length; r += DIM) { const n = Math.hypot(...raw.subarray(r, r + DIM)); for (let k = 0; k < DIM; k++) vec[r + k] = raw[r + k] / n; }
  const session = await ort.InferenceSession.create(new Uint8Array(await net.arrayBuffer()), { executionProviders: ["wasm"] });
  return { ort, session, vec };
}
const canvas = new OffscreenCanvas(SIDE, SIDE), brush = canvas.getContext("2d", { willReadFrequently: true });
async function vector({ ort, session }, blob) {
  const bmp = await createImageBitmap(blob);
  brush.fillStyle = "#fff"; brush.fillRect(0, 0, SIDE, SIDE);
  brush.imageSmoothingQuality = "high"; brush.drawImage(bmp, 0, 0, SIDE, SIDE); bmp.close();
  const { data } = brush.getImageData(0, 0, SIDE, SIDE), all = SIDE * SIDE, x = new Float32Array(3 * all);
  for (let p = 0; p < all; p++) for (let c = 0; c < 3; c++) x[c * all + p] = data[4 * p + c] / 127.5 - 1;
  const v = (await session.run({ pixel_values: new ort.Tensor("float32", x, [1, 3, SIDE, SIDE]) }, ["pooler_output"])).pooler_output.data, n = Math.hypot(...v) || 1;
  return v.map(z => z / n);
}
// Resimde görülen sözler, en emin olunandan başlayarak: [ad, kategori, yakınlık, ayrıklık]
function named(vec, v) {
  const out = [];
  let r = 0;
  for (const [name, cat, rows, usual, spread] of SEEN_WORDS) {
    let best = -1;
    for (let k = 0; k < rows; k++, r += DIM) { let s = 0; for (let d = 0; d < DIM; d++) s += vec[r + d] * v[d]; if (s > best) best = s; }
    const odd = (best - usual) / spread;
    if (best >= SURE.near && odd >= SURE.odd) out.push([name, cat, best, odd]);
  }
  return out.sort((a, b) => b[2] - a[2]);
}
async function pictures(i, big, small) {
  const pics = big.has(i.id) ? await DB.get("big", i.id) : null;
  if (pics?.length) return pics.slice(0, SURE.pics);
  if (small.has(i.id)) return [await DB.get("thumbs", i.id)];
  const r = await fetch(i.thumb, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
  return [await r.blob()];
}
const bare = i => ((i.text || "").replace(/https?:\/\/\S+/g, "").match(/\p{L}/gu) || []).length < 25;
async function waiting() {
  const [items, big, small] = await Promise.all([DB.all(), DB.keys("big"), DB.keys("thumbs")]), b = new Set(big), s = new Set(small);
  const all = items.filter(i => !i.hidden && (b.has(i.id) || s.has(i.id) || (mayX && i.platform === "x" && !i.gone && /^https:\/\/pbs\.twimg\.com\//.test(i.thumb || ""))));
  // Yazısı olmayan ya da çok kısa olan gönderiler en çok bundan yararlanır: önce onlara bakılır.
  const left = all.filter(i => !i.eyesAt).map(i => ({ id: i.id, thumb: i.thumb, order: i.order, first: bare(i) })).sort((x, y) => y.first - x.first || y.order - x.order);
  return { left, total: all.length, big: b, small: s };
}
async function look() {
  if (busy) return;
  busy = true;
  let error = "";
  try {
    const { left, total, big, small } = await waiting();
    if (left.length && on) {
      tell({ phase: "down", part: 0, left: left.length, total });
      if (await downloadModel(AT, FILES, () => on, part => tell({ phase: "down", part }))) {
        const net = await open();
        let done = 0, spent = 0, told = 0, failed = 0, batch = [];
        const save = async () => { if (batch.length) await DB.patchMany(batch); batch = []; };
        for (const i of left) {
          if (!on) break;
          const from = performance.now(), best = new Map();
          let pics = null;
          try {
            pics = await pictures(i, big, small);
            for (const p of pics) for (const w of named(net.vec, await vector(net, p))) if (!(best.get(w[0])?.[2] >= w[2])) best.set(w[0], w);
            failed = 0;
          } catch (e) {
            // İnternet kesikse gönderi sonraya kalır; açılamayan ya da silinmiş resme bir daha bakılmaz.
            if (!pics && !e.status) { if (++failed > 10) throw new Error("network"); continue; }
            if (e.status && e.status !== 404 && e.status !== 403) { if (++failed > 10) throw e; continue; }
          }
          const words = [...best.values()].sort((a, b) => b[2] - a[2]);
          batch.push([i.id, { eyesAt: 1, eyes: words.slice(0, SURE.most).map(w => w[0]), eyesCat: words.find(w => w[1] && w[2] >= SURE.catNear && w[3] >= SURE.catOdd)?.[1] || "" }]);
          if (batch.length >= 20) await save();
          const took = performance.now() - from;
          await wait(took / 3); // bilgisayar rahat kalsın
          spent += took * 1.34; done++;
          if (done % 200 === 0) { await save(); postMessage({ type: "step" }); }
          if (Date.now() - told > 2000) { told = Date.now(); tell({ phase: "read", left: left.length - done, total, pace: spent / done / 1000 }); }
        }
        await save();
        if (done) postMessage({ type: "step" });
        tell({ left: left.length - done, total });
      }
    } else tell({ left: left.length, total });
  } catch (e) { console.error(e); error = whyFailed(e); }
  busy = false;
  postMessage({ type: "done", error });
}
let busy = false;
onmessage = ({ data: m }) => {
  if (m.type === "look") { on = true; mayX = m.mayX; look(); }
  if (m.type === "stop") on = false;
};
