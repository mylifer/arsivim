import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { ArrowLeft, MapPin, Minus, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { hasPic, locate, now, num, set, title, turnMap, useArchive, type Item } from "./archive"
import { Pic, VideoMark } from "./Pic"
import { label, lines, path, shapes, wide, type Atlas, type Place } from "./places"
import { Streets } from "./Streets"
import { go } from "./shared"

/* Çevrimdışı harita: kendi çizdiğimiz kıyılar, sınırlar ve adlar. Konumlar 0-1 arası Mercator düzleminde tutulur. */
type View = { x: number; y: number; z: number }
const mx = (lon: number) => lon / 360 + 0.5
const my = (lat: number) => { const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) }
const scale = (z: number) => 256 * 2 ** z
const MIN = 1.2, MAX = 15.5
const BOXES = { Türkiye: [25.6, 35.8, 44.9, 42.2], İstanbul: [28.72, 40.86, 29.28, 41.2], Dünya: [-125, -48, 150, 68] } as const
const fit = ([a, b, c, d]: readonly number[], w: number, h: number): View => ({
  x: (mx(a) + mx(c)) / 2, y: (my(b) + my(d)) / 2,
  z: Math.max(MIN, Math.min(MAX, Math.log2(Math.min(w / Math.max(mx(c) - mx(a), 1e-7), h / Math.max(my(b) - my(d), 1e-7)) / 256))),
})
let kept: View | null = null, asked: Place | null = null
export const focusPlace = (p: Place) => { asked = p }
const near = (p: Place) => ({ ulke: 4.5, il: 8, sehir: 9, ilce: 11, semt: 13.5, nokta: now().settings.mapOn ? 17 : 14.5 })[p.level]

/* Çizgiler bir kez hazırlanır. Yakınlaşınca titremesin diye her katman kendi köşesine göre yazılır. */
type Layer = { ox: number; oy: number; land?: Path2D; soft?: Path2D; hard?: Path2D }
let layers: { atlas: Atlas; world: Layer; tr: Layer; ist: Layer } | null = null
function trace(geo: any, ox: number, oy: number) {
  const p = new Path2D()
  const ring = (r: number[][], close: boolean) => {
    let last = 0
    r.forEach(([a, b], n) => {
      let x = mx(a)
      if (n) x += Math.round(last - x) // 180. boylamı aşan kıyı (Rusya, Fiji) haritayı baştan başa çizmesin
      last = x
      p[n ? "lineTo" : "moveTo"]((x - ox) * 4096, (my(b) - oy) * 4096)
    })
    if (close) p.closePath()
  }
  const one = (g: any) => {
    if (!g) return
    if (g.type === "FeatureCollection") g.features.forEach((f: any) => one(f.geometry))
    else if (g.type === "GeometryCollection") g.geometries.forEach(one)
    else if (g.type === "Polygon") g.coordinates.forEach((r: any) => ring(r, true))
    else if (g.type === "MultiPolygon") g.coordinates.forEach((q: any) => q.forEach((r: any) => ring(r, true)))
    else if (g.type === "MultiLineString") g.coordinates.forEach((r: any) => ring(r, false))
  }
  one(geo)
  return p
}
function prepare(atlas: Atlas) {
  if (layers?.atlas === atlas) return layers
  const tr = { ox: mx(35), oy: my(39) }, ist = { ox: mx(29), oy: my(41) }, both = (a: any, b: any) => a !== b
  return (layers = {
    atlas,
    world: { ox: 0.5, oy: 0.5, land: trace(shapes(atlas.world), 0.5, 0.5), hard: trace(lines(atlas.world, both), 0.5, 0.5) },
    tr: { ...tr, land: trace(shapes(atlas.tr), tr.ox, tr.oy), soft: trace(lines(atlas.tr, (a, b) => a !== b && a.properties.il === b.properties.il), tr.ox, tr.oy), hard: trace(lines(atlas.tr, (a, b) => a.properties.il !== b.properties.il), tr.ox, tr.oy) },
    ist: { ...ist, soft: trace(lines(atlas.ist, both), ist.ox, ist.oy) },
  })
}

/** Deniz, kara ve sınırlar */
function ground(el: HTMLCanvasElement, atlas: Atlas, view: View, size: { w: number; h: number }) {
  const L = prepare(atlas), dpr = devicePixelRatio || 1, c = el.getContext("2d")!, k = scale(view.z), css = getComputedStyle(document.documentElement), v = (n: string) => css.getPropertyValue(n).trim()
  el.width = size.w * dpr; el.height = size.h * dpr
  c.fillStyle = v("--sea"); c.fillRect(0, 0, el.width, el.height)
  c.lineJoin = "round"
  const at = (l: Layer) => { const f = (k / 4096) * dpr; c.setTransform(f, 0, 0, f, ((l.ox - view.x) * k + size.w / 2) * dpr, ((l.oy - view.y) * k + size.h / 2) * dpr) }
  const stroke = (p: Path2D, w: number, color: string) => { c.lineWidth = (w * 4096) / k; c.strokeStyle = color; c.stroke(p) }
  c.fillStyle = v("--land")
  at(L.world); c.fill(L.world.land!, "evenodd"); stroke(L.world.hard!, 1, v("--edge"))
  at(L.tr); c.fill(L.tr.land!, "evenodd")
  if (view.z > 7.4) stroke(L.tr.soft!, 1, v("--edge-soft"))
  if (view.z > 11.4) { at(L.ist); stroke(L.ist.soft!, 1, v("--edge-soft")); at(L.tr); stroke(L.tr.soft!, 1.25, v("--edge")) }
  if (view.z > 4.4) stroke(L.tr.hard!, view.z > 8 ? 1.5 : 1, v("--edge"))
  return { c, v, k, dpr }
}

type Spot = { p: Place; items: Item[]; x: number; y: number }
type Cluster = { spots: Spot[]; n: number; x: number; y: number }

const rough = (i: Item, p: Place) => !i.place && wide(p)
function gather(items: Item[], where: Map<string, Place>, cities: boolean) {
  const m = new Map<string, Spot>()
  for (const i of items) {
    const p = where.get(i.id)
    if (!p || (!cities && rough(i, p))) continue
    const k = m.get(p.id)
    if (k) k.items.push(i)
    else m.set(p.id, { p, items: [i], x: mx(p.x), y: my(p.y) })
  }
  return [...m.values()].sort((a, b) => b.items.length - a.items.length)
}
function cluster(spots: Spot[], view: View, { w, h }: { w: number; h: number }, gap: number, edge: number) {
  const k = scale(view.z), out: Cluster[] = []
  for (const q of spots) {
    const x = (q.x - view.x) * k + w / 2, y = (q.y - view.y) * k + h / 2
    if (x < -edge || y < -edge || x > w + edge || y > h + edge) continue
    const c = out.find(c => Math.hypot(c.x - x, c.y - y) < gap)
    if (c) { c.spots.push(q); c.n += q.items.length } else out.push({ spots: [q], n: q.items.length, x, y })
  }
  return out
}

/** Ana sayfadaki küçük harita. Bir yere basınca büyük harita orada açılır. */
export function MiniMap() {
  const { atlas, where, items, pics, look } = useArchive()
  // Yerleri bulmak uzun sürebilir: sayfa açıldıktan biraz sonra, parça parça başlar.
  useEffect(() => { if (atlas) return; const t = setTimeout(locate, 1200); return () => clearTimeout(t) }, [])
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => setSize({ w: box.current!.clientWidth, h: box.current!.clientHeight }))
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])
  const spots = useMemo(() => gather(items, where, localStorage.mapCities === "1"), [items, where])
  const view = useMemo(() => {
    if (!size.w) return null
    const [a, b, c, d] = BOXES.Türkiye, all = spots.reduce((n, q) => n + q.items.length, 0), near = spots.reduce((n, q) => n + (q.p.x > a && q.p.x < c && q.p.y > b && q.p.y < d ? q.items.length : 0), 0)
    return fit(near * 3 >= all ? BOXES.Türkiye : BOXES.Dünya, size.w, size.h)
  }, [spots, size])
  const pins = useMemo(() => (view ? cluster(spots, view, size, 58, -24).sort((a, b) => b.n - a.n).slice(0, 14) : []), [spots, view, size])
  useLayoutEffect(() => { if (canvas.current && atlas && view) ground(canvas.current, atlas, view, size) }, [atlas, view, size, look])
  function show(c: Cluster) {
    const xs = c.spots.map(q => q.p.x), ys = c.spots.map(q => q.p.y)
    if (c.spots.length === 1) focusPlace(c.spots[0].p)
    else { const v = fit([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], size.w, size.h); kept = { ...v, z: Math.min(v.z, 14) } }
    go({ kind: "map" })
  }
  return (
    <div ref={box} className="relative min-h-[260px] flex-1 overflow-hidden bg-sea">
      <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden />
      {pins.map(c => {
        const best = c.spots[0], i = c.spots.flatMap(q => q.items.slice(0, 40)).find(i => hasPic(i, pics))
        return (
          <button key={best.p.id} type="button" onClick={() => show(c)} title={c.spots.length > 1 ? `${best.p.name} ve ${num(c.spots.length - 1)} yer daha` : label(best.p)} aria-label={`${best.p.name}: ${num(c.n)} gönderi`}
            className="absolute top-0 left-0 size-[50px] rounded-full border-[3px] border-white bg-white shadow-md outline-none hover:z-10 focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-ring" style={{ transform: `translate(${c.x - 25}px, ${c.y - 25}px)` }}>
            <span className="grid size-full place-items-center overflow-hidden rounded-full bg-tint text-mark">{i ? <Pic item={i} plain /> : <MapPin className="size-5" aria-hidden />}</span>
            <span className="absolute -top-2 left-[31px] rounded-full bg-[#1f6b4f] px-1.5 text-[12px] leading-5 font-semibold whitespace-nowrap text-white">{num(c.n)}</span>
          </button>
        )
      })}
      {!spots.length && <p role="status" className="absolute inset-0 grid place-items-center px-6 text-center text-muted-foreground">{atlas ? "Yeri belli olan gönderi henüz yok." : "Gönderilerin yerleri bulunuyor…"}</p>}
    </div>
  )
}

export function MapView({ items }: { items: Item[] }) {
  const s = useArchive(), { atlas, where } = s
  useEffect(() => { if (!atlas) locate() }, [])
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<View | null>(kept)
  const [sel, setSel] = useState<Place | null>(null)
  // Sokaklar açıksa yakından gerçek sokak haritası görünür ve daha çok yaklaşılır.
  const on = !!s.settings.mapOn, [streets, setStreets] = useState<boolean | null>(null), max = on ? 19 : MAX
  const [cities, setCities] = useState(localStorage.mapCities === "1")
  // Üstteki bildirimler açılıp kapansa da harita ekrana tam sığar.
  const root = useRef<HTMLDivElement>(null), [tall, setTall] = useState(500)
  useLayoutEffect(() => {
    const page = document.getElementById("scroll"), el = root.current
    if (!page || !el) return
    const measure = () => setTall(Math.max(440, page.clientHeight - (el.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop) - 20))
    const ro = new ResizeObserver(measure)
    ro.observe(page)
    for (const x of el.parentElement!.children) ro.observe(x)
    measure()
    return () => ro.disconnect()
  }, [!atlas])
  const spots = useMemo(() => gather(items, where, cities), [items, where, cities])
  const roughs = useMemo(() => items.reduce((a, i) => { const p = where.get(i.id); return a + (p && rough(i, p) ? 1 : 0) }, 0), [items, where])
  const placed = useMemo(() => spots.reduce((a, k) => a + k.items.length, 0), [spots])

  useLayoutEffect(() => {
    if (!box.current) return
    const ro = new ResizeObserver(() => setSize({ w: box.current!.clientWidth, h: box.current!.clientHeight }))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [!atlas])
  useEffect(() => {
    if (!size.w) return
    if (asked) { setSel(asked); setView({ x: mx(asked.x), y: my(asked.y), z: near(asked) }); asked = null }
    else if (!view) setView(fit(BOXES.Türkiye, size.w, size.h))
  }, [size])
  useEffect(() => { if (view) kept = view }, [view])

  const move = (v: View): View => ({ x: Math.max(0, Math.min(1, v.x)), y: Math.max(0.05, Math.min(0.95, v.y)), z: Math.max(MIN, Math.min(max, v.z)) })
  const zoom = (d: number, px = size.w / 2, py = size.h / 2) => setView(v => {
    if (!v) return v
    const z = Math.max(MIN, Math.min(max, v.z + d)), a = scale(v.z), b = scale(z), dx = px - size.w / 2, dy = py - size.h / 2
    return move({ x: v.x + dx / a - dx / b, y: v.y + dy / a - dy / b, z })
  })
  // Sayfa kaymasın diye tekerlek dinleyicisi elle bağlanır.
  const wheel = useRef(zoom)
  wheel.current = zoom
  useEffect(() => {
    const el = box.current
    if (!el) return
    const on = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      wheel.current(Math.max(-1, Math.min(1, -e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? 0.015 : 0.0035))), e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener("wheel", on, { passive: false })
    return () => el.removeEventListener("wheel", on)
  }, [!atlas])
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)

  const clusters = useMemo(() => (view && size.w ? cluster(spots, view, size, 46, 60) : []), [spots, view, size])
  const inView = useMemo(() => clusters.filter(c => c.x > 0 && c.y > 0 && c.x < size.w && c.y < size.h).flatMap(c => c.spots).sort((a, b) => b.items.length - a.items.length), [clusters])

  useLayoutEffect(() => {
    const el = canvas.current
    if (!el || !atlas || !view || !size.w) return
    const { c, v, k, dpr } = ground(el, atlas, view, size)
    // Adlar: yakınlığa göre ülke, il, ilçe, semt. Üst üste binen yazılmaz.
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 3; c.strokeStyle = v("--land"); c.fillStyle = v("--muted-foreground")
    const taken = clusters.map(q => [q.x - 24, q.y - 24, q.x + 24, q.y + 24]), z = view.z
    const want: Place["level"][] = z < 4.8 ? ["ulke"] : z < 6 ? ["il", "ulke"] : z < 8.6 ? ["il", "sehir"] : z < 11.8 ? ["ilce", "sehir"] : ["semt", "ilce", "sehir"]
    for (const level of want) {
      c.font = `${level === "ulke" || level === "il" ? 600 : 500} ${level === "ulke" || level === "il" ? 13 : 12}px ${v("--font")}`
      for (const p of atlas.places.values()) {
        if (p.level !== level || (level === "sehir" && p.pop! < (z < 8 ? 1500 : z < 10 ? 300 : 40))) continue
        const x = (mx(p.x) - view.x) * k + size.w / 2, y = (my(p.y) - view.y) * k + size.h / 2
        if (x < 0 || y < 0 || x > size.w || y > size.h) continue
        const w = c.measureText(p.name).width / 2 + 6, r = [x - w, y - 9, x + w, y + 9]
        if (taken.some(t => t[0] < r[2] && t[2] > r[0] && t[1] < r[3] && t[3] > r[1])) continue
        taken.push(r); c.strokeText(p.name, x, y); c.fillText(p.name, x, y)
      }
    }
  }, [atlas, view, size, clusters, s.look])

  function open(c: Cluster) {
    const xs = c.spots.map(q => q.p.x), ys = c.spots.map(q => q.p.y)
    if (c.spots.length === 1 || view!.z > max - 0.2) return setSel(c.spots[0].p)
    const v = fit([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], size.w * 0.7, size.h * 0.7)
    setView(move({ ...v, z: Math.max(view!.z + 1, Math.min(v.z, on ? 17.5 : 14.5)) }))
  }
  const show = (p: Place) => { setSel(p); setView(v => ({ x: mx(p.x), y: my(p.y), z: Math.max(v!.z, near(p)) })) }
  const deep = on && !!view && view.z >= 11.5
  const chosen = useMemo(() => (sel ? spots.filter(q => path(q.p).includes(sel)).flatMap(q => q.items) : []), [sel, spots])
  if (!atlas) return <p className="py-24 text-center text-muted-foreground">Gönderilerin yerleri bulunuyor…</p>
  return (
    <div id="map" ref={root} style={{ "--tall": tall + "px" } as React.CSSProperties} className="grid gap-4 pt-2 lg:-mb-20 lg:h-(--tall) lg:grid-cols-[minmax(0,1fr)_330px]">
      <div className="relative h-[55dvh] overflow-hidden rounded-xl border bg-sea lg:h-auto">
        <div ref={box} tabIndex={0} role="application" aria-label="Harita. Ok tuşlarıyla kaydır, artı ve eksiyle yaklaş." className="absolute inset-0 cursor-grab touch-none outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset active:cursor-grabbing"
          onPointerDown={e => { if (e.button || (e.target as Element).closest("button")) return; drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId) }}
          onPointerMove={e => { const d = drag.current; if (!d || d.id !== e.pointerId) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; setView(v => v && move({ ...v, x: v.x - dx / scale(v.z), y: v.y - dy / scale(v.z) })) }}
          onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
          onDoubleClick={e => { if ((e.target as Element).closest("button")) return; const r = e.currentTarget.getBoundingClientRect(); zoom(1, e.clientX - r.left, e.clientY - r.top) }}
          onKeyDown={e => {
            const by = { ArrowLeft: [-80, 0], ArrowRight: [80, 0], ArrowUp: [0, -80], ArrowDown: [0, 80] }[e.key]
            if (by) setView(v => v && move({ ...v, x: v.x + by[0] / scale(v.z), y: v.y + by[1] / scale(v.z) }))
            else if (e.key === "+" || e.key === "=") zoom(0.7)
            else if (e.key === "-") zoom(-0.7)
            else return
            e.preventDefault()
          }}>
          <canvas ref={canvas} className="size-full" aria-hidden />
          {on && view && <Streets lon={view.x * 360 - 180} lat={(Math.atan(Math.sinh(Math.PI * (1 - 2 * view.y))) * 180) / Math.PI} zoom={view.z - 1} shown={deep} onState={setStreets} />}
          {clusters.map(c => {
            const top = c.spots[0], lit = !!sel && c.spots.some(q => path(q.p).includes(sel)), d = Math.min(50, 30 + Math.log2(c.n) * 3)
            return (
              <button key={top.p.id} type="button" onClick={() => open(c)} title={c.spots.length > 1 ? c.spots.slice(0, 6).map(q => q.p.name).join(", ") + (c.spots.length > 6 ? "…" : "") : label(top.p)} aria-label={`${top.p.name}${c.spots.length > 1 ? " ve çevresi" : ""}: ${num(c.n)} gönderi`}
                className={cn("absolute top-0 left-0 grid place-items-center rounded-full border-2 border-background bg-bar text-[13px] font-semibold text-white tabular-nums shadow-md outline-none hover:z-10 hover:brightness-110 focus-visible:ring-3 focus-visible:ring-ring dark:text-[#120f0e]", lit && "z-10 ring-3 ring-foreground")}
                style={{ width: d, height: d, transform: `translate(${c.x - d / 2}px, ${c.y - d / 2}px)` }}>{num(c.n)}</button>
            )
          })}
        </div>
        <div className="absolute top-3 left-3 flex gap-1.5">{(Object.keys(BOXES) as (keyof typeof BOXES)[]).map(b => <Button key={b} size="sm" variant="secondary" className="bg-background shadow-sm hover:bg-accent" onClick={() => setView(fit(BOXES[b], size.w, size.h))}>{b}</Button>)}</div>
        <div className="absolute top-3 right-3 grid gap-1.5">
          <Button size="icon-sm" variant="secondary" className="bg-background shadow-sm hover:bg-accent" aria-label="Yaklaş" onClick={() => zoom(1)}><Plus /></Button>
          <Button size="icon-sm" variant="secondary" className="bg-background shadow-sm hover:bg-accent" aria-label="Uzaklaş" onClick={() => zoom(-1)}><Minus /></Button>
        </div>
        {deep && streets === false && <p role="status" className="absolute inset-x-3 bottom-8 mx-auto w-fit rounded-md bg-background px-3 py-1.5 text-sm shadow-sm">Sokak haritası şu an açılmıyor. İğneler yine doğru yerinde.</p>}
        <p className="absolute right-0 bottom-0 rounded-tl-md bg-background/85 px-2 py-0.5 text-[11px] text-muted-foreground">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">OpenStreetMap</a> katkıcıları, {deep && streets ? <><a href="https://openfreemap.org" target="_blank" rel="noreferrer" className="underline">OpenFreeMap</a>, <a href="https://www.openmaptiles.org" target="_blank" rel="noreferrer" className="underline">OpenMapTiles</a></> : <>Natural Earth, <a href="https://www.geonames.org" target="_blank" rel="noreferrer" className="underline">GeoNames</a></>}</p>
      </div>
      <aside aria-label="Yerler" className="flex min-h-0 flex-col">
        {sel ? (
          <>
            <div className="flex items-start gap-1.5 pb-3">
              <Button size="icon-sm" variant="ghost" aria-label="Yer listesine dön" onClick={() => setSel(null)}><ArrowLeft /></Button>
              <div className="min-w-0 flex-1 pt-0.5"><h3 className="text-lg leading-tight font-semibold">{sel.name}</h3><p className="text-sm text-muted-foreground">{[label(sel).split(", ").slice(1).join(", "), `${num(chosen.length)} gönderi`].filter(Boolean).join(", ")}</p></div>
              {chosen.length > 0 && <Button size="sm" variant="secondary" onClick={() => go({ kind: "place", id: sel.id })}>Hepsini aç</Button>}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto"><div className="grid grid-cols-3 gap-2 p-1 sm:grid-cols-6 lg:grid-cols-2">
              {chosen.slice(0, 60).map(i => <button key={i.id} type="button" onClick={() => set({ open: i.id })} title={title(i).slice(0, 160)} aria-label={title(i).slice(0, 80)} className="relative block aspect-square overflow-hidden rounded-[10px] outline-none focus-visible:ring-3 focus-visible:ring-ring/60"><Pic item={i} /><VideoMark item={i} /></button>)}
            </div>{chosen.length > 60 && <p className="p-2 text-sm text-muted-foreground">Kalan {num(chosen.length - 60)} gönderi için “Hepsini aç”a bas.</p>}</div>
          </>
        ) : (
          <>
            <h3 className="font-semibold">Haritada görünen yerler</h3>
            <p className="pb-2 text-sm text-muted-foreground">{num(placed)} gönderinin yeri belli. Yanlış olanı gönderinin içinden düzeltebilirsin.</p>
            <div id="mapOn" className="mb-3 rounded-lg border p-3 text-sm">
              {on ? (
                <div className="flex items-start gap-3">
                  <p role="status" className="min-w-0 flex-1 text-muted-foreground">{s.spot.error === "kapali" ? "Adres hizmeti şu an isteklerimizi kabul etmiyor. Bulunan yerler duruyor, yenileri aranmıyor." : s.spot.until > Date.now() ? `Adres hizmeti ara verdirdi, ${new Date(s.spot.until).toLocaleTimeString("tr", { hour: "2-digit", minute: "2-digit" })} gibi sürecek. ${num(s.spot.left)} yer kaldı.` : s.spot.on && s.spot.left ? `Tam yerler aranıyor: ${num(s.spot.left)} yer kaldı, yaklaşık ${Math.max(1, Math.round(s.spot.left * (s.spot.pace || 1600) / 60000))} dakika.` : "Sokaklar açık. Adresi bulunan gönderiler tam yerinde durur."}</p>
                  <Button size="xs" variant="ghost" onClick={() => turnMap(false)}>Kapat</Button>
                </div>
              ) : (
                <>
                  <p className="font-medium">Sokağına kadar göster</p>
                  <p className="mt-0.5 mb-2.5 text-muted-foreground">Yazılarda geçen sokak, yapı ve adresler bütün dünyada tam yerine konur. Bunun için yalnızca adres yazısı (“Rumeli Caddesi, İstanbul” gibi) OpenStreetMap’e sorulur, sokak haritası OpenFreeMap’ten indirilir. Adres hizmeti ücretsizdir ve yalnızca <a href="https://operations.osmfoundation.org/policies/nominatim/" target="_blank" rel="noreferrer" className="underline underline-offset-4">az ve kişisel kullanıma</a> açıktır.</p>
                  <Button size="sm" onClick={() => turnMap(true)}>Sokakları aç</Button>
                </>
              )}
              {roughs > 0 && <label className="mt-3 flex items-center gap-2.5 border-t pt-3"><Switch checked={cities} onCheckedChange={c => { localStorage.mapCities = c ? "1" : "0"; setCities(c) }} /><span>Yalnızca şehri ya da ülkesi belli olanlar <span className="text-muted-foreground tabular-nums">{num(roughs)}</span></span></label>}
            </div>
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {inView.slice(0, 150).map(q => <li key={q.p.id}><button type="button" onClick={() => show(q.p)} className="flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"><span className="min-w-0 flex-1 truncate"><span className="font-medium">{q.p.name}</span> <span className="text-muted-foreground">{q.p.level === "il" ? "geneli" : label(q.p).split(", ").slice(1).join(", ")}</span></span><span className="text-muted-foreground tabular-nums">{num(q.items.length)}</span></button></li>)}
              {!inView.length && <li className="py-2 text-sm text-muted-foreground">Bu alanda gönderi yok. Haritayı kaydır ya da uzaklaş.</li>}
            </ul>
          </>
        )}
      </aside>
    </div>
  )
}
