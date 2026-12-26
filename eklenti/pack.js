"use strict";
/* Resim ve videoları sıkıştırılmamış zip dosyalarına koyar. Yedek (keeper.js) ve bulut (bulut.js) kullanır, bilgisayarda da açılabilirler. */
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
const PACK_KINDS = { thumbs: "kucuk", big: "buyuk", video: "video" };
const packName = id => encodeURIComponent(id).replace(/%3A/g, "+");
const PACK_MARK = () => ({ name: "arsivim-resimler.json", blob: new Blob([JSON.stringify({ arsivimResimler: 1 })]) });
// Bir gönderinin saklanan resmi, tam boy resimleri ya da videosu
const packFiles = (kind, id, val) => [val].flat().filter(b => b instanceof Blob).map((blob, n) => ({ name: `${PACK_KINDS[kind]}/${packName(id)}${kind === "big" ? "/" + (n + 1) : ""}.${/video/.test(blob.type) ? "mp4" : /png/.test(blob.type) ? "png" : /webp/.test(blob.type) ? "webp" : "jpg"}`, blob }));
