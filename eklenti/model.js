"use strict";
/* Yapay zekâ dosyalarını indirir (anlam.js ve gorme.js kullanır). Hugging Face'teki sabit bir sürümden bir kez iner,
   içeriği beklenenle birebir aynı değilse kullanılmaz. */
async function downloadModel(at, files, alive, tell) {
  const total = files.reduce((n, f) => n + f.size, 0);
  let before = 0;
  for (const f of files) {
    if (!(await DB.get("meta", f.key))) {
      const r = await fetch(at + f.path, { credentials: "omit", referrerPolicy: "no-referrer" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const all = new Uint8Array(f.size), from = r.body.getReader();
      let n = 0, told = 0;
      for (;;) {
        const { done, value } = await from.read();
        if (done) break;
        if (!alive()) { from.cancel(); return false; }
        if (n + value.length > f.size) throw new Error("dosya beklenenden büyük");
        all.set(value, n); n += value.length;
        if (Date.now() - told > 500) { told = Date.now(); tell((before + n) / total); }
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
const whyFailed = e => /quota/i.test(e.name + e.message) ? "yer" : /HTTP|network|fetch/i.test(e.message) ? "ag" : String(e.message || e);
