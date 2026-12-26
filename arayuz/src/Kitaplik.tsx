import { useMemo, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, ChartNoAxesColumn, ChefHat, CircleHelp, Clock, CloudOff, Folder, Heart, House, Images, Map, MonitorPlay, MoreHorizontal, NotebookPen, Plus, Settings as Gear, Shapes, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { hasPic, lacksPic, navName, newCollection, num, plays, sameNav, set, useArchive, type Item, type Nav } from "./archive"
import { Detail } from "./Detail"
import { Posts, nav as walk } from "./Posts"
import { AppMenu, BulkBar, Filters, LayoutSwitch, NameDialog } from "./menus"
import { Masa, Today } from "./Masa"
import { Pic } from "./Pic"
import { MapView } from "./MapView"
import { People } from "./People"
import { Settings } from "./Settings"
import { Stats } from "./Stats"
import { Videos } from "./Videos"
import { Empty, go, Heading, keepForToast, Notices, SearchBox, Topics, useLists } from "./shared"

const icon = "size-4.5 shrink-0"
// Bileşenin dışında durur ki her yenilenmede düğmeler baştan kurulmasın.
function Row({ to, n, children }: { to: Nav; n?: number; children: React.ReactNode }) {
  const { nav } = useArchive(), on = sameNav(nav, to)
  return (
    <li><button type="button" aria-current={on ? "page" : undefined} onClick={() => go(to)} className={cn("flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/60", "[&>svg]:text-mark", on ? "bg-tint font-semibold" : "hover:bg-accent")}>
      {children}<span className="min-w-0 flex-1 truncate">{navName(to)}</span>
      <span className={cn("text-[13px] font-normal tabular-nums", on ? "" : "text-muted-foreground")}>{n ? num(n) : ""}</span>
    </button></li>
  )
}
const Group = ({ children }: { children: React.ReactNode }) => <h2 className="px-2.5 pt-5 pb-1.5 text-[13px] font-semibold text-muted-foreground">{children}</h2>
export function Kitaplik() {
  const { s, base, shown, counts } = useLists()
  const scroller = useRef<HTMLDivElement>(null)
  const [naming, setNaming] = useState(false)
  const nav: Nav = s.nav, prefs = nav.kind === "settings", home = nav.kind === "home" && s.items.length > 0, desk = home || prefs
  const covers = useMemo(() => {
    const m = new globalThis.Map<string, Item>()
    for (const i of s.items) if (i.cat && hasPic(i, s.pics) && !(m.get(i.cat)?.order! > i.order)) m.set(i.cat, i)
    return m
  }, [s.items, s.pics])
  // Hazır kategorilerden boş duranlar listeyi kalabalıklaştırmasın; kullanıcının açtığı hep görünür.
  const full = useMemo(() => new Set(s.items.map(i => i.cat)), [s.items])
  const cats = s.settings.categories.filter(c => full.has(c.id) || !DEFAULT_CATEGORIES.some(d => d.id === c.id))
  const open = s.open ? s.items.find(i => i.id === s.open) : undefined
  return (
    <div className="flex h-full">
      <aside className="hidden w-[250px] shrink-0 flex-col border-r bg-sidebar md:flex">
        <h1 className="px-[22px] pt-5 pb-3 text-[19px] font-bold tracking-[-.02em]">Arşivim</h1>
        <nav aria-label="Bölümler" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          <ul>
            <Row to={{ kind: "home" }}><House className={icon} /></Row>
            <Row to={{ kind: "all" }} n={counts.all}><Images className={icon} /></Row>
            {counts.videos > 0 && <Row to={{ kind: "videos" }} n={counts.videos}><MonitorPlay className={icon} /></Row>}
            <Row to={{ kind: "fav" }} n={counts.fav}><Heart className={icon} /></Row>
            <Row to={{ kind: "later" }} n={counts.later}><Clock className={icon} /></Row>
            <Row to={{ kind: "notes" }} n={counts.notes}><NotebookPen className={icon} /></Row>
            <Row to={{ kind: "unsure" }} n={counts.unsure}><CircleHelp className={icon} /></Row>
            {counts.recipes > 0 && <Row to={{ kind: "recipes" }} n={counts.recipes}><ChefHat className={icon} /></Row>}
            {counts.gone > 0 && <Row to={{ kind: "gone" }} n={counts.gone}><CloudOff className={icon} /></Row>}
            <Row to={{ kind: "map" }}><Map className={icon} /></Row>
            <Row to={{ kind: "people" }}><Users className={icon} /></Row>
            <Row to={{ kind: "stats" }}><ChartNoAxesColumn className={icon} /></Row>
          </ul>
          <Group>Kategoriler</Group>
          <ul>
            {cats.map(c => (
              <Row key={c.id} to={{ kind: "cat", id: c.id }} n={counts.cat.get(c.id)}>
                <span className="size-5.5 shrink-0 overflow-hidden rounded-md bg-accent">{covers.has(c.id) && <Pic item={covers.get(c.id)!} plain />}</span>
              </Row>
            ))}
            <Row to={{ kind: "none" }} n={counts.none}><Shapes className={icon} /></Row>
          </ul>
          <Group>Koleksiyonlarım</Group>
          <ul>
            {s.settings.collections.map(c => <Row key={c.id} to={{ kind: "col", id: c.id }} n={counts.col.get(c.id)}><Folder className={icon} /></Row>)}
            <li><button type="button" onClick={() => setNaming(true)} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"><Plus className={icon} />Yeni koleksiyon</button></li>
          </ul>
        </nav>
        <div className="border-t p-3"><ul><Row to={{ kind: "settings" }}><Gear className={icon} /></Row></ul><AppMenu><Button variant="ghost" className="h-9 w-full justify-start gap-2.5 px-2.5"><MoreHorizontal className="size-4" />Menü</Button></AppMenu></div>
      </aside>
      <main id="scroll" ref={scroller} className={cn("min-w-0 flex-1 overflow-y-auto px-5.5", desk ? "bg-desk pb-8" : "pb-24")}>
        <div data-bar className={cn("sticky top-0 z-30 -mx-5.5 flex flex-wrap items-center gap-2.5 px-5.5 py-4 backdrop-blur", desk ? "bg-desk/95" : "bg-background/95")}>
          <select aria-label="Bölüm" className="h-10 w-full rounded-md border bg-background px-3 font-medium md:hidden" value={JSON.stringify(nav)} onChange={e => go(JSON.parse(e.target.value))}>
            {[...(["home", "all", "videos", "fav", "later", "notes", "unsure", "recipes", "gone", "map", "people", "stats", "settings"] as const).map(kind => ({ kind })), ...s.settings.categories.map(c => ({ kind: "cat" as const, id: c.id })), { kind: "none" as const }, ...s.settings.collections.map(c => ({ kind: "col" as const, id: c.id })), ...(nav.kind === "place" || nav.kind === "acc" ? [nav] : [])].map(n => <option key={JSON.stringify(n)} value={JSON.stringify(n)}>{navName(n)}</option>)}
          </select>
          {home && <Today className="mr-auto" />}
          {prefs ? <h2 className="mr-auto text-[30px] leading-tight font-bold tracking-[-.035em]">Ayarlar</h2> : <><SearchBox className={cn("min-w-40", home ? "flex-1 bg-panel sm:max-w-72" : "flex-1")} placeholder={nav.kind === "home" || nav.kind === "all" || nav.kind === "stats" || nav.kind === "people" || nav.kind === "map" ? "Gönderilerde ara" : `${navName(nav)} içinde ara`} />
          {!home && <Filters />}
          {shown.length > 0 && !home && nav.kind !== "map" && nav.kind !== "people" && nav.kind !== "stats" && nav.kind !== "videos" && <LayoutSwitch />}
          <Button size="lg" onClick={() => set({ panel: "scan" })}>Yenileri al</Button></>}
          <span className="flex gap-2 md:hidden"><AppMenu /></span>
        </div>
        {!prefs && <Notices className={cn("mb-4", home && "[&>div]:bg-panel")} />}
        {s.items.length > 0 && !desk && <Heading shown={shown} className="mb-1" />}
        {nav.kind === "cat" && <Topics base={base} className="mt-1 mb-3" />}
        {prefs ? <Settings /> : home ? <Masa /> : nav.kind === "map" && s.items.length ? <MapView items={shown} /> : nav.kind === "people" && shown.length ? <People items={shown} scroller={scroller} /> : nav.kind === "stats" && shown.length ? <Stats items={shown} /> : nav.kind === "videos" && shown.length ? <Videos items={shown} /> : shown.length ? <Posts items={shown} scroller={scroller} /> : <Empty />}
      </main>
      <Dialog open={!!open && !s.pane} onOpenChange={o => !o && set({ open: null })}>
        {open && !s.pane && (
          <DialogContent data-detail onPointerDownOutside={keepForToast} onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus() }}
            className={cn("block overflow-visible p-0 outline-none [&>[data-slot=dialog-close]]:z-10 [&>[data-slot=dialog-close]]:grid [&>[data-slot=dialog-close]]:size-8 [&>[data-slot=dialog-close]]:place-items-center [&>[data-slot=dialog-close]]:rounded-full", hasPic(open, s.pics) || lacksPic(open) || s.videos.has(open.id) || plays(open) ? "sm:max-w-[min(1080px,calc(100vw-9rem))]" : "sm:max-w-lg")}>
            <DialogTitle className="sr-only">Gönderi</DialogTitle><DialogDescription className="sr-only">Seçili gönderinin ayrıntıları</DialogDescription>
            <div className="overflow-hidden rounded-lg"><Detail item={open} wide /></div>
            <Button variant="secondary" size="icon-lg" aria-label="Önceki gönderi" onClick={() => walk.step?.(-1)} className="absolute top-1/2 -left-14 hidden -translate-y-1/2 rounded-full shadow-lg md:inline-flex"><ChevronLeft className="size-5" /></Button>
            <Button variant="secondary" size="icon-lg" aria-label="Sonraki gönderi" onClick={() => walk.step?.(1)} className="absolute top-1/2 -right-14 hidden -translate-y-1/2 rounded-full shadow-lg md:inline-flex"><ChevronRight className="size-5" /></Button>
          </DialogContent>
        )}
      </Dialog>
      <BulkBar />
      {naming && <NameDialog title="Yeni koleksiyon" action="Oluştur" onClose={() => setNaming(false)} onSave={async n => go({ kind: "col", id: await newCollection(n) })} />}
    </div>
  )
}
