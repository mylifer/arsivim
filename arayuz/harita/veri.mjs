// Harita verisini üretir: node veri.mjs <kaynak klasörü>   (çıktı: ../public/harita/*.json)
// Kaynak klasöründe şunlar olmalı:
//   turkiye-il-ilce/   github.com/Pinlyx/turkiye-il-ilce     (OpenStreetMap, ODbL)
//   istanbul-sdss/     github.com/istanbul-sdss/istanbul-sdss (OpenStreetMap, ODbL; yalnızca mahalle sınırları)
//   world-atlas/       npm world-atlas                        (Natural Earth)
//   all-the-cities/    npm all-the-cities                     (GeoNames, CC BY 4.0)
//   arac/              npm i mapshaper topojson-client i18n-iso-countries pbf@3
import { createRequire } from "node:module"
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
const src = resolve(process.argv[2]), out = new URL("../public/harita/", import.meta.url).pathname
const need = createRequire(join(src, "arac/x.js")), mapshaper = need("mapshaper"), iso = need("i18n-iso-countries")
const read = f => readFileSync(join(src, f), "utf8"), save = (f, o) => writeFileSync(out + f, typeof o === "string" ? o : JSON.stringify(o))
mkdirSync(out, { recursive: true })
const run = async (input, cmd, file) => (await mapshaper.applyCommands(cmd, input))[file].toString()
const PT = `x=+this.innerX.toFixed(4), y=+this.innerY.toFixed(4)`

const ilceler = read("turkiye-il-ilce/data/ilceler.geojson")
save("turkiye.json", await run({ "ilceler.json": ilceler }, `-i ilceler.json -each '${PT}' -simplify 22% keep-shapes -filter-fields il,ilce,x,y -o t.json format=topojson quantization=60000 bbox`, "t.json"))

const mahalle = []
for (const f of readdirSync(join(src, "istanbul-sdss/data/mahalleleri"))) for (const x of JSON.parse(read("istanbul-sdss/data/mahalleleri/" + f)).features) {
  const p = x.properties.tags || x.properties
  if (/Polygon/.test(x.geometry?.type) && p.name) mahalle.push({ type: "Feature", properties: { ad: p.name.replace(/\s+(Mahallesi|Mah\.?|Köyü)$/i, "") }, geometry: x.geometry })
}
const ist = JSON.parse(ilceler).features.filter(f => f.properties.il === "İstanbul")
const sinir = JSON.stringify({ type: "FeatureCollection", features: ist })
save("istanbul.json", await run({ "m.json": JSON.stringify({ type: "FeatureCollection", features: mahalle }), "i.json": sinir, "i2.json": sinir },
  `-i m.json name=m -clip i.json remove-slivers -each '${PT}' -join i2.json fields=ilce largest-overlap -simplify 9% keep-shapes -filter-fields ad,ilce,x,y -o t.json format=topojson quantization=40000 bbox`, "t.json"))

const atlas = JSON.parse(read("world-atlas/package/countries-50m.json"))
delete atlas.objects.land
for (const g of atlas.objects.countries.geometries) g.properties = { n: "n" + g.id }
const world = JSON.parse(await run({ "w.json": JSON.stringify(atlas) }, `-i w.json -each '${PT}' -filter-fields n,x,y -o t.json format=topojson bbox`, "t.json"))
const geo = Object.values(world.objects)[0].geometries, ulkeler = []
for (const g of geo) {
  const k = iso.numericToAlpha2(g.properties.n.slice(1))
  if (k) ulkeler.push([k, k === "CY" ? "Kıbrıs" : iso.getName(k, "tr"), iso.getName(k, "en"), g.properties.x, g.properties.y])
  g.properties = { k }
}
const tr = geo.findIndex(g => g.properties.k === "TR")
geo.splice(tr, 1) // Türkiye ayrıntılı verisinden çizilir
save("dunya.json", world)

process.chdir(join(src, "all-the-cities/package"))
const cities = createRequire(join(src, "all-the-cities/package/x.js"))("./index.js")
const seen = new Set(), sehirler = []
for (const c of cities.filter(c => c.country !== "TR" && c.population >= 15000 && !/^PPL[XHQW]$/.test(c.featureCode)).sort((a, b) => b.population - a.population)) {
  const k = c.name + c.country + (c.country === "US" ? c.adminCode : "")
  if (seen.has(k)) continue
  seen.add(k)
  const [x, y] = c.loc.coordinates
  sehirler.push([c.name, c.country, +x.toFixed(2), +y.toFixed(2), Math.round(c.population / 1000), ...(c.country === "US" ? [c.adminCode] : [])])
}
// Resmî mahalle ya da ilçe olmayan bilinen yerler elle yazılmıştır; ilçesi sınırlardan doğrulanır.
const inRing = (r, x, y) => r.reduce((a, [x1, y1], n) => { const [x2, y2] = r[(n || r.length) - 1]; return (y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !a : a }, false)
const inside = (g, x, y) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates).some(p => inRing(p[0], x, y))
const semtler = readFileSync(new URL("semtler.txt", import.meta.url), "utf8").trim().split("\n").map(l => {
  const [ad, x, y, ilce] = l.split("|"), same = JSON.parse(ilceler).features.filter(f => f.properties.ilce === ilce)
  const hit = same.find(f => inside(f.geometry, +x, +y)) || same.find(f => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inside(f.geometry, +x + a * 0.012, +y + b * 0.012)))
  if (!hit) console.log("ilçesi tutmuyor:", l, "gerçekte", JSON.parse(ilceler).features.find(f => inside(f.geometry, +x, +y))?.properties.ilce)
  return [ad, +x, +y, hit?.properties.il, ilce]
})
save("yerler.json", { ulkeler, sehirler, semtler })
console.log({ ilce: JSON.parse(ilceler).features.length, mahalle: mahalle.length, ulke: ulkeler.length, sehir: sehirler.length })
