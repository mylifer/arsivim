import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronDown, ChevronLeft, ChevronRight, ExternalLink, Shuffle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import { body, catName, hasPic, memories, now, navName, num, PLATFORMS, sameNav, set, sorted, surprise, title, who, useArchive, type Item, type Memory, type Nav } from "./archive"
import { Detail } from "./Detail"
import { Grid } from "./Grid"
import { AppMenu, BulkBar, Filters, LookSwitch } from "./menus"
import { Pic, VideoMark } from "./Pic"
import { MapView } from "./MapView"
import { People } from "./People"
import { Stats } from "./Stats"
import { Empty, go, Heading, keepForToast, Notices, SearchBox, useLists } from "./shared"

const PAD = "px-5 sm:px-10"
function Link({ to, children }: { to: Nav; children: React.ReactNode }) {
  const { nav } = useArchive()
  return (
  <button type="button" aria-current={sameNav(nav, to) ? "page" : undefined} onClick={() => go(to)} className={cn("min-h-10 rounded-sm font-semibold outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60", sameNav(nav, to) ? "text-foreground" : "text-[#d2cecb]")}>{children}</button>
)
}
export function Sinema() {
  const { s, base, shown, counts } = useLists()
  const scroller = useRef<HTMLDivElement>(null)
  const home = s.nav.kind === "home"
  const nav: Nav = s.nav
  const shelves = useMemo(() => {
    if (!home) return []
    const list = sorted(base, s.sort), m = new Map<string, Item[]>()
    const add = (k: string, i: Item) => { const l = m.get(k); if (!l) m.set(k, [i]); else if (l.length < 20) l.push(i) }
    for (const i of list) {
      if (i.later) add("later", i)
      if (i.fav) add("fav", i)
      if (i.cat) add("cat:" + i.cat, i)
      for (const c of i.cols || []) add("col:" + c, i)
    }
    const cats = s.settings.categories.filter(c => counts.cat.get(c.id)).sort((a, b) => counts.cat.get(b.id)! - counts.cat.get(a.id)!)
    const out: { to: Nav; n: number; items: Item[] }[] = []
    for (const kind of ["later", "fav"] as const) if (m.has(kind)) out.push({ to: { kind }, n: counts[kind], items: m.get(kind)! })
    for (const c of s.settings.collections) if (m.has("col:" + c.id)) out.push({ to: { kind: "col", id: c.id }, n: counts.col.get(c.id)!, items: m.get("col:" + c.id)! })
    for (const c of cats) out.push({ to: { kind: "cat", id: c.id }, n: counts.cat.get(c.id)!, items: m.get("cat:" + c.id)! })
    return out
  }, [home, base, s.sort, s.settings, counts])
  const open = s.open ? s.items.find(i => i.id === s.open) : undefined
  return (
    <div id="scroll" ref={scroller} className="relative h-full overflow-y-auto">
      <header className={cn("z-30 flex flex-wrap items-center gap-x-4 gap-y-2 py-4", PAD, home && s.items.length ? "absolute inset-x-0 top-0" : "sticky top-0 bg-background/95 backdrop-blur")}>
        <h1 className="mr-2 text-2xl font-bold tracking-[-.03em]">Arşivim</h1>
        <Link to={{ kind: "home" }}>Ana sayfa</Link>
        <DropdownMenu>
          <DropdownMenuTrigger className={cn("flex min-h-10 items-center gap-1 rounded-sm font-semibold outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60", ["cat", "col", "none", "unsure", "all", "recipes", "gone", "twice", "notes", "later", "place", "acc"].includes(nav.kind) ? "text-foreground" : "text-[#d2cecb]")}>{["cat", "col", "none", "unsure", "recipes", "gone", "twice", "notes", "later", "place", "acc"].includes(nav.kind) ? navName(nav) : "Kategoriler"}<ChevronDown className="size-4" /></DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-[70vh] min-w-64">
            <Pick to={{ kind: "all" }} n={counts.all} />
            <Pick to={{ kind: "later" }} n={counts.later} />
            <Pick to={{ kind: "notes" }} n={counts.notes} />
            <Pick to={{ kind: "unsure" }} n={counts.unsure} />
            {counts.recipes > 0 && <Pick to={{ kind: "recipes" }} n={counts.recipes} />}
            {counts.gone > 0 && <Pick to={{ kind: "gone" }} n={counts.gone} />}
            <DropdownMenuSeparator />
            {s.settings.categories.map(c => <Pick key={c.id} to={{ kind: "cat", id: c.id }} n={counts.cat.get(c.id) || 0} />)}
            <Pick to={{ kind: "none" }} n={counts.none} />
            {s.settings.collections.length > 0 && <><DropdownMenuSeparator /><DropdownMenuLabel>Koleksiyonlarım</DropdownMenuLabel></>}
            {s.settings.collections.map(c => <Pick key={c.id} to={{ kind: "col", id: c.id }} n={counts.col.get(c.id) || 0} />)}
          </DropdownMenuContent>
        </DropdownMenu>
        <Link to={{ kind: "fav" }}>Favoriler</Link>
        <span className="contents max-[1500px]:hidden"><Link to={{ kind: "later" }}>Sonra bak</Link></span>
        <Link to={{ kind: "map" }}>Harita</Link>
        <Link to={{ kind: "people" }}>Hesaplar</Link>
        <Link to={{ kind: "stats" }}>İstatistikler</Link>
        <span className="flex-1" />
        <SearchBox className="w-44 rounded-full bg-[#1b1716d9] min-[1500px]:w-56" placeholder="Ara" />
        <LookSwitch className="bg-[#2d2826e6]" />
        <Button size="lg" className="rounded-full" onClick={() => set({ panel: "scan" })}>Yenileri al</Button>
        <AppMenu />
      </header>
      {home ? (
        s.items.length ? (
          <>
            <Hero items={s.items} pics={s.pics} />
            <Notices className={cn("mb-7", PAD)} />
            <main className="flex flex-col gap-8 pb-14">{shelves.map(x => <Shelf key={JSON.stringify(x.to)} {...x} />)}</main>
          </>
        ) : <><Notices className={PAD} /><Empty /></>
      ) : (
        <main className={cn("pt-4 pb-24", PAD)}>
          <Notices className="mb-5" />
          <Heading shown={shown} className="mb-3" />
          <div className="mb-3 flex flex-wrap gap-2"><Filters /></div>
          {nav.kind === "map" && s.items.length ? <MapView items={shown} /> : nav.kind === "people" && shown.length ? <People items={shown} scroller={scroller} /> : nav.kind === "stats" && shown.length ? <Stats items={shown} /> : shown.length ? <Grid items={shown} scroller={scroller} captions /> : <Empty />}
        </main>
      )}
      <Sheet open={!!open} onOpenChange={o => !o && set({ open: null })}>
        <SheetContent className="w-[400px] gap-0 overflow-y-auto border-l bg-card p-5 pt-12 sm:max-w-[400px]" data-detail onPointerDownOutside={keepForToast} onOpenAutoFocus={e => e.preventDefault()}>
          <SheetTitle className="sr-only">Gönderi</SheetTitle><SheetDescription className="sr-only">Seçili gönderinin ayrıntıları</SheetDescription>
          {open && <Detail item={open} />}
        </SheetContent>
      </Sheet>
      <BulkBar />
    </div>
  )
}
const Pick = ({ to, n }: { to: Nav; n: number }) => <DropdownMenuItem onSelect={() => go(to)}><span className="flex-1">{navName(to)}</span><span className="text-muted-foreground tabular-nums">{n ? num(n) : ""}</span></DropdownMenuItem>

function Hero({ items, pics }: { items: Item[]; pics: Set<string> }) {
  // Yenilenen liste, bakılan anıyı değiştirmesin diye yalnızca ilk açılışta ve sayı değişince seçilir.
  const list = useMemo(() => memories(items, pics), [items.length, pics.size])
  const [at, setAt] = useState(0), [extra, setExtra] = useState<Memory | null>(null)
  const m = extra || list[at] || null
  if (!m) return <div className="h-24" />
  const i = m.item, head = title(i), rest = body(i).slice(body(i).indexOf(head) + head.length).replace(/#\S+/g, " ").replace(/(\s*[.•·_-]){2,}\s*/g, " ").trim()
  const wide = i.platform === "x"
  const next = () => (at + 1 < list.length ? setAt(at + 1) : setExtra(surprise()))
  return (
    <section aria-label="Geçmişten" className="relative mb-2 h-[520px] overflow-hidden">
      <div key={i.id} className="absolute inset-0 animate-in duration-500 fade-in">
        {/* Instagram ve YouTube resimleri küçük saklanır: büyütülmüş hâli bulanık zemin, kendisi sağda net durur. */}
        <div className={cn("absolute inset-0", !wide && "scale-110 opacity-60 blur-2xl")}><Pic item={i} large={wide} plain /></div>
        {!wide && <button type="button" tabIndex={-1} aria-hidden onClick={() => set({ open: i.id })} className={cn("absolute right-10 bottom-14 hidden overflow-hidden rounded-2xl shadow-2xl lg:block", i.platform === "youtube" ? "aspect-video w-[520px]" : "size-[360px]")}><Pic item={i} plain /></button>}
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(18,15,14,.88)_0%,rgba(18,15,14,.6)_42%,rgba(18,15,14,.1)_75%),linear-gradient(0deg,#120f0e_0%,rgba(18,15,14,0)_34%),linear-gradient(180deg,rgba(18,15,14,.75)_0%,rgba(18,15,14,0)_26%)]" />
      <div className="absolute bottom-14 left-5 flex max-w-[calc(100%-2.5rem)] flex-col gap-3.5 sm:left-10 sm:max-w-[520px]">
        <p className="font-semibold text-[#f0c8b8]">{m.label}</p>
        <p className={cn("line-clamp-3 font-bold tracking-[-.03em] [overflow-wrap:anywhere]", head.length > 60 ? "text-[30px]/[1.15]" : "text-[44px]/[1.1]")}>{head}</p>
        <p className="line-clamp-2 text-[#e4e0dd] [overflow-wrap:anywhere]">{rest && rest + " "}{who(i)}, {PLATFORMS[i.platform]}</p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <Button className="h-12 rounded-full px-6 text-[15px]" onClick={() => set({ open: i.id })}><ExternalLink className="size-4.5" />Aç</Button>
          <Button variant="secondary" className="h-12 rounded-full bg-[#3c3633eb] px-5.5 text-[15px]" onClick={next}><Shuffle className="size-4.5" />Başka bir anı</Button>
        </div>
      </div>
    </section>
  )
}

function Shelf({ to, n, items }: { to: Nav; n: number; items: Item[] }) {
  const box = useRef<HTMLElement>(null), row = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(e => { if (e[0].isIntersecting) { setNear(true); io.disconnect() } }, { rootMargin: "700px" })
    io.observe(box.current!)
    return () => io.disconnect()
  }, [])
  const slide = (d: number) => row.current!.scrollBy({ left: d * row.current!.clientWidth * 0.8, behavior: "smooth" })
  return (
    <section ref={box} aria-label={navName(to)} className="group/raf">
      <div className={cn("flex items-center gap-2.5 pb-3", PAD)}>
        <h2><button type="button" onClick={() => go(to)} className="group/ad flex items-baseline gap-2.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60"><span className="text-[22px] font-bold tracking-[-.02em]">{navName(to)}</span><span className="flex items-center gap-0.5 font-normal text-muted-foreground group-hover/ad:text-foreground">{num(n)}<ChevronRight className="size-4" /></span></button></h2>
        <span className="ml-auto flex gap-1 opacity-0 transition-opacity group-hover/raf:opacity-100 has-focus-visible:opacity-100">
          <Button variant="secondary" size="icon-sm" className="rounded-full" aria-label="Geri kaydır" onClick={() => slide(-1)}><ChevronLeft /></Button>
          <Button variant="secondary" size="icon-sm" className="rounded-full" aria-label="İleri kaydır" onClick={() => slide(1)}><ChevronRight /></Button>
        </span>
      </div>
      <div ref={row} className={cn("no-bar flex h-[212px] scroll-px-5 gap-3.5 overflow-x-auto pt-1 sm:scroll-px-10", PAD)}>
        {near && items.map(i => (
          <button key={i.id} type="button" onClick={() => set({ open: i.id })} className="w-[250px] flex-none rounded-[10px] text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/60">
            <span className="relative block h-[156px] overflow-hidden rounded-[10px]"><Pic item={i} /><VideoMark item={i} /></span>
            <span className="mt-2 block truncate font-medium">{hasPic(i, now().pics) ? title(i) : catName(i.cat)}</span>
            <span className="block truncate text-[13px] text-muted-foreground">{PLATFORMS[i.platform]}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
