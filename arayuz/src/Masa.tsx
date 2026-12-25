import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronRight, RotateCw, Shuffle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { bare, catName, day, hasPic, lacksPic, memories, num, PLATFORMS, set, setCat, surprise, title, useArchive, who, type Item, type Memory, type Nav, type Platform } from "./archive"
import { nav as walk } from "./Posts"
import { MiniMap } from "./MapView"
import { Pic, VideoMark } from "./Pic"
import { questions } from "./ReviewDialog"
import { ago, startScan } from "./ScanDialog"
import { go } from "./shared"

/* Ana sayfa: yeni gelenler, sorulacak gönderi, harita, yıllar, sonra bakılacaklar ve taramalar tek ekranda. */
const RING = "outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
const PANEL = "col-span-12 flex min-w-0 flex-col rounded-[18px] bg-panel p-5"
const today = () => { const d = new Date(); return `${d.toLocaleDateString("tr", { day: "numeric", month: "long" })}, ${d.toLocaleDateString("tr", { weekday: "long" }).toLocaleLowerCase("tr")}` }
export const Today = ({ className }: { className?: string }) => <h2 className={cn("text-[30px] leading-tight font-bold tracking-[-.035em]", className)}>{today()}</h2>

function Head({ children, more, to, open }: { children: React.ReactNode; more?: string; to?: Nav; open?: () => void }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h3 className="text-xl leading-tight font-bold tracking-[-.02em]">{children}</h3>
      {more && <button type="button" onClick={() => (to ? go(to) : open?.())} className={cn("flex shrink-0 items-center gap-0.5 rounded-sm text-muted-foreground hover:text-foreground", RING)}>{more}<ChevronRight className="size-4" aria-hidden /></button>}
    </div>
  )
}
/** Listenin tamamını sıralamadan baştaki birkaçını verir. */
function newest(items: Item[], n: number, ok: (i: Item) => boolean = () => true) {
  const out: Item[] = []
  for (const i of items) {
    if (bare(i) || !ok(i) || (out.length === n && i.order <= out[n - 1].order)) continue
    const at = out.findIndex(o => o.order < i.order)
    out.splice(at < 0 ? out.length : at, 0, i)
    if (out.length > n) out.pop()
  }
  return out
}
// "Bu, Müzik mi?", "Bu, Oyun mu?": ek, adın son ünlüsüne uyar.
function suffix(name: string) {
  const v = [...name.toLocaleLowerCase("tr")].filter(c => "aâıeiîoöuüû".includes(c)).pop() || "i"
  return "aâı".includes(v) ? "mı" : "eiî".includes(v) ? "mi" : "ouû".includes(v) ? "mu" : "mü"
}

const KEPT: [string, (i: Item) => boolean, () => void][] = [
  ["Sonra bak", i => !!i.later, () => go({ kind: "later" })],
  ["Favoriler", i => !!i.fav, () => go({ kind: "fav" })],
  ["Kaydettiklerin", i => i.lists.includes("saved"), () => { go({ kind: "all" }); set({ list: "saved" }) }],
]

export function Masa() {
  const s = useArchive(), { items, pics } = s
  // Açılan gönderiden oklarla, tıklandığı kutudaki diğerlerine geçilir.
  const row = useRef<string[]>([])
  const open = (list: Item[], i: Item) => { row.current = list.map(x => x.id); set({ open: i.id }) }
  useEffect(() => {
    if (!s.open) return
    walk.step = d => { const next = row.current[row.current.indexOf(s.open!) + d]; if (next) set({ open: next }) }
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as Element).closest?.("input, textarea, video, [role=menu], [role=combobox], [role=listbox], [role=dialog]:not([data-detail])")) return
      e.preventDefault()
      walk.step?.(e.key === "ArrowRight" ? 1 : -1)
    }
    addEventListener("keydown", onKey)
    return () => { removeEventListener("keydown", onKey); walk.step = null }
  }, [s.open])

  const ask = useMemo(() => questions(items), [items])
  const fresh = useMemo(() => newest(items, 6), [items])
  // Sonra bak boşsa favoriler, o da boşsa sitelerde kaydedilenler görünür: kutu boş durmasın.
  const kept = useMemo(() => {
    for (const [name, ok, more] of KEPT) { const list = newest(items, 3, ok); if (list.length) return { name, list, more } }
    return null
  }, [items])
  const news = fresh.slice(0, ask.length ? 4 : 6)
  return (
    <div id="masa" className="@container">
      <div className="grid grid-cols-12 gap-4">
        <section aria-label="Yeni gelenler" className={cn(PANEL, ask.length > 0 && "@4xl:col-span-8")}>
          <Head more="Tüm gönderiler" to={{ kind: "all" }}>Yeni gelenler</Head>
          <div className={cn("grid grid-cols-2 gap-4", ask.length ? "@xl:grid-cols-4" : "@xl:grid-cols-3 @4xl:grid-cols-6")}>
            {news.map(i => (
              <button key={i.id} type="button" data-lacks={lacksPic(i) ? i.id : undefined} onClick={() => open(news, i)} className={cn("group min-w-0 self-start rounded-[10px] text-left", RING)}>
                <span className="relative block h-[196px] overflow-hidden rounded-[10px]"><Pic item={i} /><VideoMark item={i} /></span>
                <span className="mt-2.5 line-clamp-2 leading-snug font-semibold [overflow-wrap:anywhere] group-hover:underline">{hasPic(i, pics) ? title(i) : who(i)}</span>
                <span className="block truncate text-sm text-muted-foreground">{i.cat ? catName(i.cat) : PLATFORMS[i.platform]}</span>
              </button>
            ))}
          </div>
        </section>
        {ask.length > 0 && <Question key={ask[0].id} item={ask[0]} left={ask.length} onOpen={() => open([ask[0]], ask[0])} />}
        <section aria-label="Harita" className={cn(PANEL, "overflow-hidden p-0 @4xl:col-span-7")}>
          <div className="px-5 pt-5"><Head more="Haritayı aç" to={{ kind: "map" }}>Harita</Head></div>
          <MiniMap />
        </section>
        <section aria-label="Yıllara göre" className={cn(PANEL, "@4xl:col-span-5")}><Years items={items} /></section>
        <section aria-label={kept?.name || "Sonra bak"} className={cn(PANEL, "@4xl:col-span-6")}>
          <Head more={kept ? "Hepsi" : undefined} open={kept?.more}>{kept?.name || "Sonra bak"}</Head>
          {kept ? <ul className="grid grid-cols-1 gap-1">{kept.list.map(i => (
            <li key={i.id}><button type="button" data-lacks={lacksPic(i) ? i.id : undefined} onClick={() => open(kept.list, i)} className={cn("-mx-2 flex w-[calc(100%+1rem)] items-center gap-3.5 rounded-xl p-2 text-left hover:bg-accent/60", RING)}>
              <span className="relative h-[66px] w-[92px] shrink-0 overflow-hidden rounded-lg"><Pic item={i} plain /></span>
              <span className="min-w-0"><span className="line-clamp-2 leading-snug font-semibold [overflow-wrap:anywhere]">{title(i)}</span><span className="block truncate text-sm text-muted-foreground">{who(i)}, {PLATFORMS[i.platform]}</span></span>
            </button></li>
          ))}</ul> : <p className="text-muted-foreground">Bir gönderiyi açıp saat simgesine basınca burada bekler.</p>}
        </section>
        <section aria-label="Taramalar" className={cn(PANEL, "pb-2.5 @4xl:col-span-6")}><Head>Taramalar</Head><Scans /></section>
        <Past items={items} pics={pics} onOpen={i => open([i], i)} />
      </div>
    </div>
  )
}

/** Emin olunamayan ilk gönderi. “Değiştir” bütün listeyi soran pencereyi açar; o da aynı gönderiden başlar. */
function Question({ item: i, left, onOpen }: { item: Item; left: number; onOpen: () => void }) {
  const { pics } = useArchive(), name = catName(i.maybe), [busy, setBusy] = useState(false)
  return (
    <section id="ask" aria-label="Emin olamadığım gönderi" className={cn(PANEL, "bg-ask text-white @4xl:col-span-4")}>
      <h3 className="text-xl leading-tight font-bold tracking-[-.02em] text-balance">Bu, {name} {suffix(name)}?</h3>
      <p className="mt-1 mb-4 text-sm text-white/80">Emin olamadığım {num(left)} gönderi var</p>
      <button type="button" data-lacks={lacksPic(i) ? i.id : undefined} onClick={onOpen} className="group rounded-[10px] text-left outline-none focus-visible:ring-2 focus-visible:ring-white">
        <span className="relative block h-[150px] overflow-hidden rounded-[10px]"><Pic item={i} /><VideoMark item={i} /></span>
        <span className="mt-3 mb-4 line-clamp-2 font-medium [overflow-wrap:anywhere] group-hover:underline">{hasPic(i, pics) ? title(i) : who(i)}</span>
      </button>
      <div className="mt-auto flex gap-2">
        <Button size="lg" disabled={busy} className="flex-1 bg-white text-[#1b1d1b] hover:bg-white/90" onClick={() => { setBusy(true); setCat([i], i.maybe!) }}>Evet</Button>
        <Button size="lg" className="flex-1 bg-white/15 text-white hover:bg-white/25" onClick={() => set({ panel: "review" })}>Değiştir</Button>
      </div>
    </section>
  )
}

function Years({ items }: { items: Item[] }) {
  const years = useMemo(() => {
    const m = new Map<number, number>()
    for (const i of items) if (i.date && !bare(i)) { const y = new Date(i.date).getFullYear(); m.set(y, (m.get(y) || 0) + 1) }
    if (!m.size) return []
    const from = Math.min(...m.keys()), to = Math.max(...m.keys())
    return Array.from({ length: to - from + 1 }, (_, n) => [from + n, m.get(from + n) || 0] as const)
  }, [items])
  const [at, setAt] = useState<number | null>(null)
  const top = Math.max(...years.map(y => y[1]), 1), best = years.find(y => y[1] === top)?.[0], every = Math.ceil(years.length / 12)
  return (
    <>
      <Head more="İstatistikler" to={{ kind: "stats" }}>Yıllara göre</Head>
      <div className="flex min-h-[230px] flex-1 gap-1 pt-6">
        {years.map(([y, n], k) => (
          <button key={y} type="button" disabled={!n} aria-label={`${y}: ${num(n)} gönderi`} onMouseEnter={() => setAt(y)} onMouseLeave={() => setAt(null)} onFocus={() => setAt(y)} onBlur={() => setAt(null)} onClick={() => { go({ kind: "all" }); set({ year: y }) }}
            className={cn("group flex min-w-0 flex-1 flex-col rounded-md", RING)}>
            <span className="flex w-full flex-1 flex-col items-center justify-end">
              <span className={cn("text-[13px] font-semibold whitespace-nowrap", at !== y && (at !== null || y !== best) && "invisible")}>{num(n)}</span>
              <span className={cn("w-full max-w-7 rounded-t-[4px] group-hover:bg-mark", k === years.length - 1 ? "bg-mark" : "bg-soft")} style={{ height: n ? `max(3px, ${(n / top) * 86}%)` : 0 }} />
            </span>
            <span className={cn("mt-1.5 text-center text-xs text-muted-foreground", (years.length - 1 - k) % every && "invisible")} aria-hidden>’{String(y).slice(2)}</span>
          </button>
        ))}
      </div>
    </>
  )
}

function Scans() {
  const s = useArchive()
  const counts = useMemo(() => {
    const m = new Map<Platform, number>()
    for (const i of s.items) if (!bare(i)) m.set(i.platform, (m.get(i.platform) || 0) + 1)
    return m
  }, [s.items])
  const sources = allSources(s.settings).filter(x => !x.by)
  return (
    <ul className="flex flex-1 flex-col">
      {(["x", "instagram", "youtube", "reddit"] as const).map(p => {
        const mine = sources.filter(x => x.platform === p), used = mine.filter(x => s.scans[x.key]), live = s.live.find(l => mine.some(x => x.key === l.key))
        const last = Math.max(0, ...used.map(x => s.scans[x.key].last)), old = last > 0 && Date.now() - last > 10 * 864e5
        // Hiç taranmamış ya da kullanıcı adı gereken sayfa, her şeyin açıklandığı tarama penceresinden başlatılır.
        const ready = used.length > 0 && !live && !used.some(x => x.needs && !s.settings.igUser)
        return (
          <li key={p} className="flex min-h-[58px] flex-1 items-center gap-3.5 border-t">
            <button type="button" onClick={() => { go({ kind: "all" }); set({ platform: p }) }} disabled={!counts.get(p)} className={cn("min-w-0 flex-1 rounded-md py-1 text-left enabled:hover:underline", RING)}>
              <span className="block leading-snug font-semibold">{PLATFORMS[p]}</span>
              <span className={cn("block truncate text-sm", old && !live ? "text-warn" : "text-muted-foreground")}>{live ? (live.state === "run" ? "Taranıyor" : live.state === "wait" ? "Sırada bekliyor" : "Duraklatıldı") : last ? `Son bakış ${ago(last)}` : counts.get(p) ? "Dosyadan eklendi, henüz taranmadı" : "Henüz taranmadı"}</span>
            </button>
            <span className="text-lg font-semibold">{num(counts.get(p) || 0)}</span>
            <Button variant="secondary" size="icon-lg" aria-label={`${PLATFORMS[p]} yenilerini al`} title="Yenileri al" onClick={() => (ready ? startScan(used) : set({ panel: "scan" }))}><RotateCw className={cn("text-mark", live?.state === "run" && "animate-spin")} /></Button>
          </li>
        )
      })}
    </ul>
  )
}

function Past({ items, pics, onOpen }: { items: Item[]; pics: Set<string>; onOpen: (i: Item) => void }) {
  // Yenilenen liste, bakılan anıyı değiştirmesin diye yalnızca ilk açılışta ve sayı değişince seçilir.
  const list = useMemo(() => memories(items, pics), [items.length, pics.size])
  const [at, setAt] = useState(0), [extra, setExtra] = useState<Memory | null>(null)
  const m = extra || list[at]
  if (!m) return null
  const i = m.item
  return (
    <section aria-label="Geçmişten" className="col-span-12 flex min-w-0 flex-col overflow-hidden rounded-[18px] bg-tint @2xl:flex-row">
      <button type="button" onClick={() => onOpen(i)} aria-label="Gönderiyi aç" className={cn("relative h-[240px] shrink-0 overflow-hidden @2xl:w-[42%]", RING)}><Pic key={i.id} item={i} large={i.platform === "x"} plain /><VideoMark item={i} /></button>
      <div className="flex min-w-0 flex-col items-start justify-center gap-2 px-6 py-6 @2xl:px-9">
        <p className="font-semibold text-mark">{m.label}</p>
        <p className={cn("line-clamp-3 font-bold tracking-[-.03em] text-balance [overflow-wrap:anywhere]", title(i).length > 70 ? "text-xl leading-snug" : "text-[30px] leading-[1.12]")}>{title(i)}</p>
        <p className="text-muted-foreground">{who(i)}, {[PLATFORMS[i.platform], day(i.likedAt || i.date)].filter(Boolean).join(", ")}</p>
        <div className="mt-2 flex flex-wrap gap-2"><Button size="lg" onClick={() => onOpen(i)}>Aç</Button><Button size="lg" variant="ghost" onClick={() => (!extra && at + 1 < list.length ? setAt(at + 1) : setExtra(surprise()))}><Shuffle />Başka bir anı</Button></div>
      </div>
    </section>
  )
}
