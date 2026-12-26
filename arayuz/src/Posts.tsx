import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { Clock, CloudOff, ExternalLink, Heart, ImageIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"
import { AT, body, catName, day, hasPic, lacksPic, meant, num, now, patch, PLATFORMS, set, tagsOf, title, useArchive, who, type Item } from "./archive"
import { Detail } from "./Detail"
import { LinkCards } from "./LinkCards"
import { Logo } from "./Logo"
import { Initial, Pic, VideoMark } from "./Pic"

type Row = { head: string; cat?: string; items: Item[] } | { item: Item }
const months = new Map<string, string>()
function when(i: Item, byYear: boolean) {
  if (!i.date) return "Tarihi bilinmeyenler"
  if (byYear) return String(new Date(i.date).getFullYear())
  const d = new Date(i.date), k = `${d.getFullYear()}-${d.getMonth()}`
  if (!months.has(k)) { const s = d.toLocaleDateString("tr", { month: "long", year: "numeric" }); months.set(k, s[0].toLocaleUpperCase("tr") + s.slice(1)) }
  return months.get(k)!
}
/** Açık gönderiden listedeki öncekine ya da sonrakine geçer. */
export const nav: { step: ((d: 1 | -1) => void) | null } = { step: null }
let anchor: string | null = null // shift ile aralık seçmek için son işaretlenen
function pick(list: Item[], id: string, on: boolean, range: boolean) {
  const picked = new Set(now().picked)
  const a = range && anchor ? list.findIndex(i => i.id === anchor) : -1, b = list.findIndex(i => i.id === id)
  for (const i of a < 0 ? [list[b]] : list.slice(Math.min(a, b), Math.max(a, b) + 1)) on ? picked.add(i.id) : picked.delete(i.id)
  anchor = id
  set({ picked })
}

// Firefox 17,9 milyon pikselden uzun sayfa çizemez; akış bu yüzden parça parça gösterilir.
const LINE = 89, HEAD = 46, SPLIT = 820, PART = 15000
/** Gönderiler iki biçimde gösterilir. Akış: tek sütunda, okur gibi. Liste: solda satırlar, sağda seçilen gönderi.
    Binlerce gönderi kasmasın diye yalnızca ekrandakiler çizilir. */
export function Posts({ items, scroller }: { items: Item[]; scroller: React.RefObject<HTMLDivElement | null> }) {
  const s = useArchive(), flow = s.layout === "akis"
  const outer = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null)
  const [part, setPart] = useState(0) // akışın açık parçası
  const [size, setSize] = useState({ width: 0, top: 0, bar: 0, tall: 0 })
  useLayoutEffect(() => {
    const el = outer.current!.closest<HTMLElement>("#scroll")!, bar = el.querySelector<HTMLElement>("[data-bar]")
    const measure = () => {
      if (!box.current || !outer.current) return
      const next = { width: outer.current.clientWidth, top: Math.round(box.current.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop), bar: bar?.offsetHeight || 0, tall: el.clientHeight }
      setSize(old => (Object.keys(next) as (keyof typeof next)[]).every(k => old[k] === next[k]) ? old : next)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el); ro.observe(outer.current!.parentElement!); if (bar) ro.observe(bar)
    return () => ro.disconnect()
  }, [flow, part])
  const split = !flow && size.width >= SPLIT
  // Yandaki gönderi, liste kapanınca pencere olarak ortaya çıkmasın.
  useLayoutEffect(() => {
    set({ pane: split })
    return () => { if (split) set({ pane: false, open: null }) }
  }, [split])
  const asked = useRef("")
  useEffect(() => {
    const k = [s.q, s.platform, s.list, s.year, s.sort, s.tag].join("|")
    if (asked.current && asked.current !== k && now().pane) set({ open: null })
    asked.current = k
  }, [s.q, s.platform, s.list, s.year, s.sort, s.tag])

  const rank = meant(s), unsure = s.nav.kind === "unsure", byDate = s.sort.startsWith("date") && !rank && !unsure
  // Emin olunamayanlar tahmine göre öbeklenir ki toplu onaylanabilsin.
  const list = useMemo(() => {
    if (!unsure || rank) return items
    const n = new Map<string, number>()
    for (const i of items) n.set(i.maybe!, (n.get(i.maybe!) || 0) + 1)
    return [...items].sort((a, b) => n.get(b.maybe!)! - n.get(a.maybe!)! || a.maybe!.localeCompare(b.maybe!))
  }, [items, unsure, rank])
  const { all, at, years } = useMemo(() => {
    const all: Row[] = [], at = new Map<string, number>(), years: { name: string; n: number; row: number; months: { name: string; row: number }[] }[] = []
    // Ay başına birkaç gönderi düşüyorsa yıllara bölünür.
    const byYear = byDate && new Set(list.map(i => when(i, false))).size * 3 > list.length
    let head = "", group: Extract<Row, { head: string }> | null = null
    for (const i of list) {
      const h = unsure && !rank ? `${catName(i.maybe)} olabilir` : byDate ? when(i, byYear) : ""
      if (h && h !== head) {
        head = h
        if (byDate) {
          const y = i.date ? when(i, true) : "Tarihsiz"
          if (years.at(-1)?.name !== y) years.push({ name: y, n: 0, row: all.length, months: [] })
          if (i.date && !byYear) years.at(-1)!.months.push({ name: h.split(" ")[0], row: all.length })
        }
        all.push((group = { head: h, cat: unsure ? i.maybe! : undefined, items: [] }))
      }
      if (byDate) years.at(-1)!.n++
      at.set(i.id, all.length)
      all.push({ item: i })
      group?.items.push(i)
    }
    return { all, at, years }
  }, [list, unsure, rank, byDate])
  const from = flow ? Math.min(part, Math.floor(Math.max(0, all.length - 1) / PART)) * PART : 0
  const rows = useMemo(() => (flow && all.length > PART ? all.slice(from, from + PART) : all), [all, flow, from])
  const heading = useRef<{ row: number; align: "start" | "end" | "auto" } | null>(null)

  const v = useVirtualizer({
    count: size.width ? rows.length : 0, getScrollElement: () => scroller.current, scrollMargin: size.top, scrollPaddingStart: size.bar, overscan: flow ? 3 : 8,
    getItemKey: useCallback((n: number) => { const r = rows[n]; return `${s.layout}:${"head" in r ? "#" + r.head : r.item.id}` }, [rows, s.layout]),
    estimateSize: n => {
      const r = rows[n]
      if ("head" in r) return HEAD
      if (!flow) return LINE
      const text = Math.min(12, Math.ceil(r.item.text.length / 62)) * 27, wide = Math.min(640, size.width)
      return 175 + text + (hasPic(r.item, s.pics) ? wide / shapeOf(r.item) : 0)
    },
  })
  const shown = v.getVirtualItems()
  // Uzağa atlanınca liste, sayfanın gerçek yerini kaçırıp ekranı boş bırakabiliyor: atladıktan sonra birkaç kez denetlenir.
  const settle = () => {
    for (const ms of [50, 200, 500, 1000, 2000]) setTimeout(() => {
      const el = scroller.current
      if (el && Math.abs((v.scrollOffset ?? 0) - el.scrollTop) > 2) el.dispatchEvent(new Event("scroll"))
    }, ms)
  }
  /** Satır başka parçadaysa önce o parça açılır, sonra satıra gidilir. */
  const seek = (row: number, align: "start" | "end" | "auto") => {
    const p = Math.floor(row / PART)
    settle()
    if (!flow || p * PART === from) return v.scrollToIndex(row - from, { align })
    heading.current = { row, align: align === "auto" ? "start" : align }
    setPart(p)
  }
  useLayoutEffect(() => {
    const h = heading.current
    if (h && h.row >= from && h.row < from + rows.length) { heading.current = null; v.scrollToIndex(h.row - from, { align: h.align }); settle() }
  }, [from, rows])
  const first = shown.find(r => r.end - size.bar > (scroller.current?.scrollTop || 0) + 8)?.index ?? 0
  // Görünüm değişince okunan yerde kalınır.
  const spot = useRef(""), was = useRef(s.layout)
  useLayoutEffect(() => {
    if (was.current === s.layout) {
      const r = rows[first]
      spot.current = (scroller.current?.scrollTop || 0) > size.top - size.bar && r ? ("head" in r ? r.items[0].id : r.item.id) : ""
    } else {
      was.current = s.layout
      const n = at.get(spot.current)
      if (n !== undefined) { seek(n, "start"); if (split) set({ open: spot.current }) }
      else setPart(0)
    }
  })

  const current = split ? s.items.find(i => i.id === s.open) || list[0] : undefined
  // Kategorisi değişen gönderi listeden düşer: yeri hatırlanır ki gezinme oradan sürsün.
  const place = useRef(0)
  useEffect(() => {
    const n = list.findIndex(i => i.id === s.open)
    if (n >= 0) place.current = n
  }, [list, s.open])
  useEffect(() => {
    nav.step = d => {
      const open = now().open, n = list.findIndex(i => i.id === open)
      const next = n >= 0 ? list[n + d] : split && !open ? list[d > 0 ? 1 : 0] : list[place.current + (d > 0 ? 0 : -1)]
      if (!next) return
      set({ open: next.id })
      seek(at.get(next.id)!, "auto")
    }
    const onKey = (e: KeyboardEvent) => {
      const side = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0, up = split ? (e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0) : 0
      if ((!side && !up) || (!now().open && !split) || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if ((e.target as Element).closest?.("input, textarea, select, video, [role=menu], [role=combobox], [role=listbox], [role=radio], [role=dialog]:not([data-detail])")) return
      if (up && (e.target as Element).closest?.("[data-pane]")) return
      e.preventDefault()
      nav.step!((side || up) as 1 | -1)
    }
    addEventListener("keydown", onKey)
    return () => { removeEventListener("keydown", onKey); nav.step = null }
  })
  const onPick = useCallback((id: string, on: boolean, range: boolean) => pick(list, id, on, range), [list])
  const picking = s.picked.size > 0

  const column = (
    <div ref={box} className="relative w-full" style={{ height: v.getTotalSize() }}>
      {shown.map(r => {
        const row = rows[r.index]
        return (
          <div key={r.key} data-index={r.index} ref={flow ? v.measureElement : undefined} className="absolute inset-x-0 top-0" style={{ transform: `translateY(${r.start - size.top}px)`, height: flow ? undefined : r.size }}>
            {"head" in row ? (
              <div className={cn("flex items-end gap-3 pb-2", !flow && "px-3")} style={{ height: HEAD }}>
                <h3 className={flow ? "text-xl font-bold tracking-[-.02em]" : "text-sm font-semibold text-muted-foreground"}>{row.head}</h3>
                {row.cat && (
                  <>
                    <span className="text-sm text-muted-foreground">{num(row.items.length)}</span>
                    <Button size="xs" variant="outline" onClick={() => patch(row.items.map(i => i.id), { manualCat: row.cat })}>Hepsi doğru</Button>
                  </>
                )}
              </div>
            ) : (
              <Post flow={flow} item={row.item} open={(split ? current?.id : s.open) === row.item.id} picked={s.picked.has(row.item.id)} picking={picking} onPick={onPick} pic={s.pics.has(row.item.id)} />
            )}
          </div>
        )
      })}
    </div>
  )
  const stuck = { top: size.bar + 8, maxHeight: size.tall - size.bar - 24 }
  if (flow) return (
    <div ref={outer} className="flex justify-center gap-[clamp(24px,5vw,80px)]">
      <div className="w-full max-w-[640px] min-w-0">
        {from > 0 && <div className="py-6 text-center"><Button variant="outline" onClick={() => seek(from - 1, "end")}>Öncekileri göster</Button></div>}
        {column}
        {from + rows.length < all.length && <div className="py-8 text-center"><Button variant="outline" onClick={() => seek(from + PART, "start")}>Devamını göster</Button></div>}
      </div>
      {size.width >= 900 && years.length > 1 && <Years years={years} at={from + first} go={n => seek(n, "start")} style={stuck} />}
    </div>
  )
  return (
    <div ref={outer} className={cn("border-t", split && "grid grid-cols-[minmax(320px,5fr)_7fr]")}>
      <div className={cn("min-w-0", split && "border-r")}>{column}</div>
      {current && (
        <div key={current.id} data-pane data-detail tabIndex={0} role="region" aria-label="Seçili gönderi" className="sticky self-start overflow-y-auto px-[clamp(20px,3vw,48px)] pt-5 pb-16 outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset" style={{ top: size.bar, height: size.tall - size.bar }}>
          <div className="mx-auto max-w-[640px]"><Detail item={current} pane /></div>
        </div>
      )}
    </div>
  )
}

/** Yıllar; okunan yılın ayları açılır. */
function Years({ years, at, go, style }: { years: { name: string; n: number; row: number; months: { name: string; row: number }[] }[]; at: number; go: (row: number) => void; style: React.CSSProperties }) {
  const last = <T extends { row: number }>(l: T[]) => l.reduce<T | undefined>((a, x) => (x.row <= at ? x : a), l[0])
  const y = last(years), m = y && last(y.months)
  const item = "flex w-full items-center justify-between rounded-lg text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
  return (
    <nav aria-label="Yıllar" className="no-bar sticky w-44 shrink-0 self-start overflow-y-auto pb-4" style={style}>
      {years.map(x => (
        <div key={x.name + x.row}>
          <button type="button" aria-current={x === y ? "true" : undefined} onClick={() => go(x.row)} className={cn(item, "h-9 px-3 text-[15px]", x === y ? "font-semibold" : "text-muted-foreground")}>{x.name}<span className="text-[13px] font-normal text-muted-foreground">{num(x.n)}</span></button>
          {x === y && x.months.length > 1 && x.months.map(k => <button key={k.row} type="button" aria-current={k === m ? "true" : undefined} onClick={() => go(k.row)} className={cn(item, "h-8 px-3 pl-6 text-sm", k === m ? "bg-tint font-medium" : "text-muted-foreground")}>{k.name}</button>)}
        </div>
      ))}
    </nav>
  )
}

// Resmin eni bölü boyu; yüklenince öğrenilir ki kaydırıp dönünce yer oynamasın.
const shapes = new Map<string, number>()
const shapeOf = (i: Item) => shapes.get(i.id) || (i.platform === "youtube" ? 16 / 9 : i.platform === "x" ? 1.5 : 1)
const short = new Intl.DateTimeFormat("tr", { day: "numeric", month: "short", year: "numeric" })

type PostProps = { flow: boolean; item: Item; open: boolean; picked: boolean; picking: boolean; pic: boolean; onPick: (id: string, on: boolean, range: boolean) => void }
const Post = memo(function Post({ flow, item: i, open, picked, picking, onPick }: PostProps) {
  const [ratio, setRatio] = useState(() => shapeOf(i)), [full, setFull] = useState(false)
  const pic = hasPic(i, now().pics), name = i.authorName || i.author || who(i), text = body(i), empty = !text || (pic && !i.text.replace(/https?:\/\/\S+/g, "").trim())
  const opener = {
    type: "button" as const, "data-post": i.id, "aria-pressed": open,
    onClick: (e: React.MouseEvent) => (picking || e.metaKey || e.ctrlKey || e.shiftKey ? onPick(i.id, !picked, e.shiftKey) : set({ open: i.id })),
  }
  const tick = (
    <Checkbox checked={picked} aria-label={"Seç: " + title(i).slice(0, 60)} onClick={e => { e.preventDefault(); onPick(i.id, !picked, e.shiftKey) }} className={cn("size-5 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100", (picking || picked) && "opacity-100")} />
  )
  if (!flow) return (
    <div className={cn("group relative h-full border-b", open ? "bg-tint" : "hover:bg-muted", picked && "bg-tint")} data-lacks={lacksPic(i) ? i.id : undefined}>
      <button {...opener} aria-label={`${title(i).slice(0, 80)}, ${PLATFORMS[i.platform]}`} className="flex size-full items-start gap-3.5 px-3 pt-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0">
            <Logo of={i.platform} /><span className="mr-auto truncate text-sm font-semibold text-foreground">{name}</span>
            {i.fav && <Heart className="fill-current" aria-label="Favori" />}{i.later && <Clock aria-label="Sonra bak" />}{!!i.gone && <CloudOff aria-label="Silinmiş ya da gizlenmiş" />}{lacksPic(i) && <ImageIcon aria-label="Resmi olabilir" />}
            {!!i.date && <span className={cn("shrink-0", !pic && "group-hover:invisible group-has-[button[role=checkbox]:focus-visible]:invisible", !pic && (picking || picked) && "invisible")}>{short.format(i.date)}</span>}
          </span>
          <span className={cn("mt-0.5 line-clamp-2 text-sm leading-snug [overflow-wrap:anywhere]", empty && "text-muted-foreground")}>{text.replace(/\s+/g, " ")}</span>
        </span>
        {pic && <span className="relative size-16 shrink-0 overflow-hidden rounded-lg"><Pic item={i} plain /><span className="[&>span]:right-1 [&>span]:bottom-1 [&>span]:size-5 [&_svg]:size-2.5"><VideoMark item={i} /></span></span>}
      </button>
      <span className={cn("absolute", pic ? "top-3.5 right-4 [&>button]:border-white [&>button]:bg-black/45" : "top-3 right-3")}>{tick}</span>
    </div>
  )
  const big = !pic && text.length < 90, long = text.length > 560 || text.split("\n").length > 12, tags = tagsOf(i).slice(0, 3)
  const chip = "h-9 rounded-full px-3 text-muted-foreground"
  return (
    <article aria-label={title(i).slice(0, 80)} data-lacks={lacksPic(i) ? i.id : undefined} className={cn("group relative isolate border-b py-6", picked && "before:absolute before:inset-x-0 before:inset-y-2 before:-z-10 before:rounded-2xl before:bg-tint sm:before:-inset-x-4")}>
      <div className="mb-3 flex items-center gap-3">
        <Initial name={name} className="size-10 text-base" />
        <div className="min-w-0 flex-1 leading-tight"><p className="flex items-center gap-1.5 font-semibold" title={who(i)}><Logo of={i.platform} /><span className="truncate">{name}</span></p><p className="mt-0.5 truncate text-sm text-muted-foreground">{(i.likedAt ? `${day(i.likedAt)} beğenildi` : day(i.date)) || PLATFORMS[i.platform]}</p></div>
        {tick}
      </div>
      <button {...opener} aria-label={`${title(i).slice(0, 80)}, ${PLATFORMS[i.platform]}`} className="block w-full rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/60">
        {!empty && <span className={cn("block whitespace-pre-line [overflow-wrap:anywhere]", big && i.text ? "text-[26px] leading-[1.22] font-semibold tracking-[-.022em]" : "text-[17px] leading-normal", !i.text && "text-muted-foreground", long && !full && "line-clamp-[10]")}>{text}</span>}
        {pic && <span className={cn("relative block overflow-hidden rounded-2xl", !empty && "mt-3.5")} style={{ aspectRatio: ratio }}>
          <Pic item={i} large plain onShape={r => { const k = Math.min(2.2, Math.max(0.8, r)); shapes.set(i.id, k); setRatio(k) }} /><VideoMark item={i} /></span>}
      </button>
      {!!i.links?.length && <LinkCards item={i} className="mt-3" />}
      {long && !empty && <button type="button" className="mt-1.5 text-sm font-medium underline underline-offset-4 hover:no-underline" onClick={() => setFull(!full)}>{full ? "Kısalt" : "Devamını oku"}</button>}
      <div className="-mb-2 -ml-3 mt-3 flex flex-wrap items-center gap-x-1 gap-y-0.5">
        <Button variant="ghost" className={cn(chip, i.fav && "text-mark")} aria-pressed={!!i.fav} onClick={() => patch([i.id], { fav: !i.fav })}><Heart className={cn(i.fav && "fill-current")} />Favori</Button>
        <Button variant="ghost" className={cn(chip, i.later && "text-mark")} aria-pressed={!!i.later} onClick={() => patch([i.id], { later: !i.later })}><Clock />Sonra bak</Button>
        <Button asChild variant="ghost" className={chip}><a href={i.url} target="_blank" rel="noreferrer"><ExternalLink />{AT[i.platform]} aç</a></Button>
        {i.cat && <Button variant="ghost" className={chip} onClick={() => jump(i.cat!, "")}>{catName(i.cat)}</Button>}
        {i.cat && tags.map(t => <Button key={t} variant="ghost" className={chip} onClick={() => (i.tags?.includes(t) ? set({ q: "#" + t, nav: { kind: "all" }, tag: "" }) : jump(i.cat!, t))}>{t}</Button>)}
        {!i.cat && i.maybe && <span className="px-3 text-sm text-muted-foreground">{catName(i.maybe)} olabilir</span>}
        {!!i.gone && <span className="flex items-center gap-1.5 px-3 text-sm text-muted-foreground"><CloudOff className="size-4" aria-hidden />Silinmiş ya da gizlenmiş</span>}
      </div>
    </article>
  )
})
const jump = (id: string, tag: string) => { set({ nav: { kind: "cat", id }, tag, q: "", open: null, picked: new Set() }); document.getElementById("scroll")?.scrollTo(0, 0) }
