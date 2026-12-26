"use strict";
// Platformlardan indirilen arşiv dosyalarını okur (zip, json, js, html).
const Import = (() => {
  // Yalnızca gereken dosyaları açan küçük bir zip okuyucu; dev arşivler belleğe yüklenmez.
  async function* entries(file, want) {
    const view = async (a, n) => new DataView(await file.slice(a, a + n).arrayBuffer());
    const tailLen = Math.min(file.size, 65557);
    const tail = await view(file.size - tailLen, tailLen);
    let e = tailLen - 22;
    while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("Zip dosyası açılamadı. İndirme yarım kalmış olabilir.");
    let size = tail.getUint32(e + 12, true), start = tail.getUint32(e + 16, true);
    if (start === 0xffffffff || size === 0xffffffff || tail.getUint16(e + 10, true) === 0xffff) {
      const loc = await view(file.size - tailLen + e - 20, 20);
      if (loc.getUint32(0, true) !== 0x07064b50) throw new Error("Zip dosyası açılamadı.");
      const z = await view(Number(loc.getBigUint64(8, true)), 56);
      size = Number(z.getBigUint64(40, true)); start = Number(z.getBigUint64(48, true));
    }
    const dir = await view(start, size);
    // Küçük dosyalar tek tek değil, 16 MB'lık parçalar hâlinde okunur: on binlerce resimde çok daha hızlı.
    let win = null, from = 0;
    const near = async (a, n) => {
      if (!win || a < from || a + n > from + win.byteLength) { from = a; win = await file.slice(a, a + Math.max(n, 16e6)).arrayBuffer(); }
      return new Uint8Array(win, a - from, Math.min(n, win.byteLength - (a - from)));
    };
    for (let p = 0; p + 46 <= size && dir.getUint32(p, true) === 0x02014b50;) {
      const method = dir.getUint16(p + 10, true);
      const nl = dir.getUint16(p + 28, true), xl = dir.getUint16(p + 30, true), cl = dir.getUint16(p + 32, true);
      const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nl));
      let csize = dir.getUint32(p + 20, true), at = dir.getUint32(p + 42, true);
      const usize = dir.getUint32(p + 24, true);
      for (let x = p + 46 + nl, end = x + xl; x + 4 <= end; x += 4 + dir.getUint16(x + 2, true)) {
        if (dir.getUint16(x, true) !== 1) continue;
        let q = x + 4 + (usize === 0xffffffff ? 8 : 0);
        if (csize === 0xffffffff) { csize = Number(dir.getBigUint64(q, true)); q += 8; }
        if (at === 0xffffffff) at = Number(dir.getBigUint64(q, true));
      }
      p += 46 + nl + xl + cl;
      if (!want(name)) continue;
      const b = await near(at, 30), h = new DataView(b.buffer, b.byteOffset, 30);
      const data = at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      const part = file.slice(data, data + csize);
      if (method === 0) yield { name, body: csize < 4e6 ? await near(data, csize) : part };
      else if (method === 8) yield { name, body: part.stream().pipeThrough(new DecompressionStream("deflate-raw")) };
    }
  }
  async function unzip(file, want) {
    const out = [];
    for await (const { name, body } of entries(file, want)) out.push({ name, text: await new Response(body).text() });
    return out;
  }

  // Arşivim'in resim yedeği: "kucuk/x+123.jpg", "buyuk/x+123/1.jpg", "video/x+123.mp4". Arşivde zaten olanın üstüne yazılmaz.
  const MEDIA = /^(kucuk|buyuk|video)\/([^/]+?)(?:\/(\d+))?\.(jpg|png|webp|mp4)$/;
  const STORE = { kucuk: "thumbs", buyuk: "big", video: "video" }, TYPE = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4" };
  async function putMedia(file, tell) {
    const have = {};
    for (const k in STORE) have[k] = new Set(await DB.keys(STORE[k]));
    const names = {};
    let added = 0, seen = 0, open = null, bytes = 0, batch = [], weight = 0;
    const flush = async () => { await DB.putMany(batch); batch = []; weight = 0; };
    const add = async (store, id, val) => { batch.push([store, id, val]); added++; weight += [val].flat().reduce((n, b) => n + b.size, 0); if (batch.length >= 300 || weight > 30e6) await flush(); };
    const close = async () => { if (open) { const o = open; open = null; await add("big", o.id, o.list); } };
    for await (const { name, body } of entries(file, n => MEDIA.test(n))) {
      const m = name.match(MEDIA), id = decodeURIComponent(m[2].replace(/\+/g, "%3A"));
      seen++; bytes += body.size || body.byteLength || 0; tell(Math.min(1, bytes / file.size));
      if (open && (m[1] !== "buyuk" || open.id !== id)) await close();
      const store = STORE[m[1]];
      if (names[store]?.at(-1) !== id) (names[store] ||= []).push(id);
      if (have[m[1]].has(id)) continue;
      const blob = new Blob([body instanceof Uint8Array ? body : await body.arrayBuffer()], { type: TYPE[m[4]] });
      if (m[1] === "buyuk") (open ||= { id, list: [] }).list.push(blob);
      else await add(STORE[m[1]], id, blob);
    }
    await close();
    await flush();
    return { added, seen, names };
  }

  // Reddit'in "verilerini iste" dosyası: kaydedilenler, yorumlar ve oylar.
  const RD = /(^|\/)(saved_posts|saved_comments|post_votes)[^/]*\.csv$/;
  const wantName = n => RD.test(n) || /(^|\/)like(-part\d+)?\.js$/.test(n) || /(^|\/)(liked_posts|saved_posts|saved_collections)[^/]*\.(json|html)$/.test(n);
  // Instagram dosyalarında Türkçe harfler bozuk kodlanmış gelir ("Ã§" -> "ç").
  function fix(s) {
    if (!/[\u0080-\u00ff]/.test(s) || /[^\u0000-\u00ff]/.test(s)) return s;
    try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(s, c => c.charCodeAt(0))); } catch { return s; }
  }
  const IG = /instagram\.com\/(?:([\w.]+)\/)?(p|reel|tv)\/([\w-]+)/;

  function igRecord(rec, list) {
    let link = null, ts = 0, author = "", text = "";
    Parse.walk(rec, o => {
      for (const v of [o.href, o.value]) if (!link && typeof v === "string") link = v.match(IG);
      if (!ts && typeof o.timestamp === "number") ts = o.timestamp;
      if (typeof o.label === "string" && typeof o.value === "string") {
        if (/^(username|kullanıcı adı)$/i.test(fix(o.label))) author ||= o.value;
        if (/^(caption|açıklama|açıklama yazısı)$/i.test(fix(o.label))) text ||= fix(o.value);
      }
      return false;
    });
    if (!link) return null;
    if (!author && typeof rec.title === "string" && /^[\w.]{1,30}$/.test(rec.title)) author = rec.title;
    return Parse.igItem(link[3], { author: author || link[1] || "", text, rich: !!text, likedAt: ts * 1000, kind: link[2] === "p" ? "" : "video", lists: [list] });
  }

  function rdRecords(name, text) {
    const comment = /saved_comments/.test(name), votes = /post_votes/.test(name), seen = new Set();
    return text.split(/\r?\n/).flatMap((line, n) => {
      const m = line.match(/^"?(\w+)"?,"?(https?:\/\/[^",]*reddit\.com(\/(?:r|u|user)\/([\w-]+)\/comments\/[^",\s]*))"?(?:,"?(\w+)"?)?/);
      if (!m || seen.has(m[1]) || (votes && m[5] !== "up")) return [];
      seen.add(m[1]);
      const own = /^\/(u|user)\//.test(m[3]);
      return [Parse.rdItem((comment ? "t1_" : "t3_") + m[1], { url: "https://www.reddit.com" + m[3], author: own ? "u/" + m[4] : Parse.rdSub(m[4]), text: "", lists: [votes ? "liked" : "saved"], order: 1.2e12 - n })];
    });
  }

  function parse({ name, text }) {
    if (RD.test(name)) return rdRecords(name, text);
    const base = name.split("/").pop();
    if (/^like(-part\d+)?\.js$/.test(base) || /^\s*window\.YTD\.like/.test(text)) {
      return JSON.parse(text.slice(text.indexOf("["))).map(r => r.like).filter(l => l?.tweetId).map(l => {
        const date = Parse.xDate(l.tweetId);
        return Parse.xItem(l.tweetId, { text: (l.fullText || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"), author: "", date, order: date, kind: "text", lists: ["liked"] });
      });
    }
    const list = /saved/i.test(base) ? "saved" : "liked";
    if (/\.html?$/i.test(base)) {
      const doc = new DOMParser().parseFromString(text, "text/html");
      return [...doc.querySelectorAll('a[href*="instagram.com/"]')].flatMap((a, i) => {
        const m = a.getAttribute("href").match(IG);
        // Html dosyasında tarih yazı olarak durur; dosyadaki sıra korunur.
        return m ? [Parse.igItem(m[3], { author: m[1] || "", lists: [list], order: 1.4e12 - i })] : [];
      });
    }
    let data = JSON.parse(text);
    if (!Array.isArray(data)) data = Object.values(data).filter(Array.isArray).flat();
    return data.map(r => igRecord(r, list)).filter(Boolean);
  }

  // Dönüş: { items }, { backup } ya da { media }
  async function read(file) {
    if (/\.zip$/i.test(file.name)) {
      if ((await unzip(file, n => n === "arsivim-resimler.json")).length) return { media: tell => putMedia(file, tell) };
      const files = await unzip(file, wantName);
      if (!files.length) throw new Error("Bu zip dosyasında beğeni ya da kaydedilen listesi yok.");
      return { items: files.flatMap(parse) };
    }
    const text = await file.text();
    if (/\.json$/i.test(file.name)) {
      const j = JSON.parse(text);
      if (j.arsivim) return { backup: j };
    }
    const items = parse({ name: file.name, text });
    if (!items.length) throw new Error("Bu dosyada tanıdığım bir gönderi yok.");
    return { items };
  }
  return { read, parse, fix, putMedia };
})();
