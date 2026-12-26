import { linkText, load, now, PLATFORMS, who, type Item } from "./archive"

const PICS = 42e6 // resimlerin toplamı: telefon bundan büyüğünü zor açıyor
const dear = (i: Item) => !!(i.fav || i.later || i.note || i.cols?.length)
async function small(b: Blob) {
  const bmp = await createImageBitmap(b), k = Math.min(1, 200 / Math.min(bmp.width, bmp.height)), c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k))
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close()
  const bytes = new Uint8Array(await (await c.convertToBlob({ type: "image/webp", quality: 0.55 })).arrayBuffer())
  let s = ""
  for (let n = 0; n < bytes.length; n += 8192) s += String.fromCharCode(...bytes.subarray(n, n + 8192))
  return btoa(s)
}
// Yazıların içinde sayfa etiketi geçse de dosya bozulmasın.
const safe = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c")
/** Arşivin telefonda açılan, içinde arama olan tek dosyalık kopyasını hazırlar. */
export async function phoneCopy(which: "all" | "dear", tell: (done: number, all: number) => void) {
  await load()
  const s = now(), items = s.items.filter(i => which === "all" || dear(i)).sort((a, b) => b.order - a.order)
  const get = (f: string) => fetch("ui/telefon/" + f).then(r => r.text())
  const [css, js, body] = await Promise.all([get("telefon.css"), get("telefon.js"), get("govde.html")])
  const cut = (t: string | undefined, n: number) => (t && t.length > n ? t.slice(0, n) + "…" : t || undefined)
  const rows = items.map(i => ({
    p: i.platform, u: i.url, t: cut(i.text, 3000), x: cut([i.thread?.slice(1).map(t => t.text).join("\n"), i.links?.map(l => linkText(l)).join("\n"), i.picText, i.eyes?.join(", "), i.desc].filter(Boolean).join("\n"), 1500), a: who(i) === PLATFORMS[i.platform] ? undefined : who(i),
    c: i.cat || undefined, d: i.date || undefined, f: i.fav ? 1 : undefined, l: i.later ? 1 : undefined, v: i.kind === "video" || i.platform === "youtube" ? 1 : undefined, g: i.gone ? 1 : undefined,
    note: i.note || undefined, tags: i.tags?.length ? i.tags : undefined, cols: i.cols?.length ? i.cols : undefined, i: i.platform === "x" || i.platform === "youtube" || i.platform === "reddit" ? i.thumb || undefined : undefined,
  }))
  const parts: string[] = [], order = items.map((i, n) => ({ i, n })).filter(o => s.pics.has(o.i.id)).sort((a, b) => +dear(b.i) - +dear(a.i))
  let size = 0, done = 0, kept = 0
  // Sekiz resim aynı anda küçültülür.
  const queue = order[Symbol.iterator]()
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (const { i, n } of queue) {
      if (size > PICS) return
      const pic = await DB.get("thumbs", i.id).then(small).catch(() => "")
      if (pic) { parts.push(`${kept++ ? "," : ""}"${n}":"${pic}"`); size += pic.length }
      if (++done % 25 === 0) tell(done, order.length)
    }
  }))
  const file = new Blob(["<!doctype html><html lang=\"tr\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\"><meta name=\"robots\" content=\"noindex\"><title>Arşivim</title><style>", css, "</style>", body,
    `<script type="application/json" id="veri">`, safe({ made: Date.now(), cats: s.settings.categories.map(c => ({ id: c.id, name: c.name })), cols: s.settings.collections, items: rows }), "</script>",
    `<script type="application/json" id="resim">{`, ...parts, "}</script><script>", js, "</script></html>"], { type: "text/html" })
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: "Arsivim-telefon.html" })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 120000)
  return { posts: items.length, pics: kept, left: order.length - kept, mb: file.size / 1e6 }
}
