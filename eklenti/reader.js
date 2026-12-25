"use strict";
/* Resimlerin içindeki yazıları okur ki aramada bulunsun. Okuma bütünüyle bu bilgisayarda yapılır, resim hiçbir yere gönderilmez. */
const READ = { gap: 400, sure: 72, max: 10 };
let readerJob = null, readerBusy = false;
async function reader() {
  if (!window.Tesseract) await new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = "ui/okuma/tesseract.min.js"; s.onload = ok; s.onerror = () => no(new Error("okuyucu açılamadı"));
    document.head.append(s);
  });
  const at = browser.runtime.getURL("ui/okuma");
  const w = await Tesseract.createWorker("tur", 1, { workerPath: at + "/worker.min.js", corePath: at + "/tesseract-core-simd-lstm.js", langPath: at, workerBlobURL: false, cacheMethod: "none", errorHandler: e => console.warn(e) });
  await w.setParameters({ tessedit_pageseg_mode: "11" });
  return w;
}
// Çok büyük resim küçültülür, küçüğü olduğu gibi okunur.
async function readable(blob) {
  const bmp = await createImageBitmap(blob), k = Math.min(1, 1200 / bmp.width), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return c;
}
// Yalnızca emin olunan gerçek kelimeler kalır; desenlerden çıkan anlamsız harfler atılır.
function keepWords(data) {
  const out = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
    const ws = l.words.filter(w => w.confidence >= READ.sure && /^[^\p{L}\p{N}]*[\p{L}\p{N}][\p{L}\p{N}'’.,:;!?%/-]*[^\p{L}\p{N}]*$/u.test(w.text)).map(w => w.text);
    if (ws.some(w => /\p{L}{3}/u.test(w))) out.push(ws.join(" "));
  }
  const text = out.join("\n");
  return (text.match(/\p{L}{3,}/gu) || []).length >= 2 ? text.slice(0, 3000) : "";
}
async function readPics() {
  if (readerBusy || !(await settingsNow()).readPics) return;
  readerBusy = true;
  let done = 0, failed = 0;
  try {
    const mayX = await mayUse({ origins: ["https://pbs.twimg.com/*"] });
    for (;;) {
      if (!(await settingsNow()).readPics || failed > 20) break;
      const big = new Set(await DB.keys("big")), small = new Set(await DB.keys("thumbs"));
      // YouTube kapakları okunmaz: başlığı zaten aranıyor. Büyük resimler sonradan gelirse bir kez daha okunur.
      const list = (await DB.glance()).filter(i => !i.hidden && i.platform !== "youtube" && (i.picRead || 0) < (big.has(i.id) ? 2 : 1) && (big.has(i.id) || small.has(i.id) || (i.platform === "x" && i.thumb && mayX && !i.gone)))
        .sort((a, b) => b.order - a.order).slice(0, 100);
      if (!list.length) break;
      readerJob ||= await reader();
      for (const i of list) {
        if (!(await settingsNow()).readPics || failed > 20) break;
        let pics = big.has(i.id) ? await DB.get("big", i.id) : [], from = 2;
        try {
          if (!pics?.length) { from = big.has(i.id) ? 2 : 1; const b = small.has(i.id) ? await DB.get("thumbs", i.id) : i.thumb && i.platform === "x" && mayX ? await getBlob(i.thumb, "image/") : null; pics = b ? [b] : []; }
          const texts = [];
          for (const b of pics.slice(0, READ.max)) texts.push(keepWords((await readerJob.recognize(await readable(b), {}, { blocks: true })).data));
          await DB.patch([i.id], { picRead: from, picText: texts.filter(Boolean).join("\n\n") });
          failed = 0;
        } catch (e) {
          console.warn("Resim okunamadı:", i.id, e?.message || e);
          if (e?.status || pics?.length) await DB.patch([i.id], { picRead: from }); else failed++;
        }
        if (++done % 100 === 0) notify();
        await sleep(READ.gap);
      }
    }
  } catch (e) { console.error(e); }
  // Okuyucu bellekte yer tutmasın diye iş bitince kapatılır.
  await readerJob?.terminate().catch(() => {}); readerJob = null; readerBusy = false;
  if (done) notify();
}
browser.runtime.onMessage.addListener(m => { if (m.type === "readPics") readPics(); });
setTimeout(readPics, 90000);
setInterval(readPics, 20 * 60e3);
