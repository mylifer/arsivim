"use strict";
// Platformlardan indirilen arşiv dosyalarını okur (zip, json, js, html).
const Import = (() => {
  // Yalnızca gereken dosyaları açan küçük bir zip okuyucu; dev arşivler belleğe yüklenmez.
  async function unzip(file, want) {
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
    const out = [];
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
      const h = await view(at, 30);
      const data = at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      let s = file.slice(data, data + csize).stream();
      if (method === 8) s = s.pipeThrough(new DecompressionStream("deflate-raw"));
      else if (method !== 0) continue;
      out.push({ name, text: await new Response(s).text() });
    }
    return out;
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

  // Dönüş: { items } ya da { backup }
  async function read(file) {
    if (/\.zip$/i.test(file.name)) {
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
  return { read, parse, fix };
})();
