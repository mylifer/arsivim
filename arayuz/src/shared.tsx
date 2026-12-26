import { useDeferredValue, useEffect, useMemo, useState } from "react"
import { Search, Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { allLabel, liveText } from "./ScanDialog"
import { applyUpdate, bare, corrected, datesText, fillText, filtered, findMeant, inNav, lacksPic, loadReading, meant, mindText, navName, num, saveSettings, set, sorted, turnDates, turnFill, turnLinks, linksText, turnMind, turnEyes, eyesText, connectCloud, allowLacking, cloudText, tagsOf, turnShow, useArchive, type Item, type Nav } from "./archive"
import { CollectionActions } from "./menus"
import { AccountCat } from "./People"
import { recipeOf } from "./recipe"
import { toast } from "sonner"

/** Pencere açıkken alttaki bildirimin düğmesine basmak pencereyi kapatmasın. */
export const keepForToast = (e: Event & { detail?: { originalEvent?: Event } }) => {
  if ((e.detail?.originalEvent?.target as Element | null)?.closest?.("[data-sonner-toaster]")) e.preventDefault()
}
export const go = (nav: Nav) => { set({ nav, tag: "", ...(nav.kind === "home" && { q: "", platform: "" as const, list: "" as const, year: 0 }), picked: new Set(), open: null }); document.getElementById("scroll")?.scrollTo(0, 0) }

/** Süzgeçlerden geçen gönderiler, açık bölümdekiler ve bölümlerin sayıları. */
export function useLists() {
  const s = useArchive()
  const q = useDeferredValue(s.q)
  const base = useMemo(() => filtered({ ...s, q }), [s.items, s.platform, s.list, s.year, q, s.mean])
  const shown = useMemo(() => {
    if (s.nav.kind === "home") return base
    const list = base.filter(i => inNav(i, s.nav) && (!s.tag || s.nav.kind !== "cat" || tagsOf(i).includes(s.tag))), rank = meant(s, q)
    return rank ? list.sort((a, b) => rank.get(b.id)! - rank.get(a.id)!) : sorted(list, s.sort)
  }, [base, s.nav, s.tag, s.sort, s.where])
  const counts = useMemo(() => {
    const cat = new Map<string, number>(), col = new Map<string, number>(), n = { all: base.length, videos: 0, fav: 0, later: 0, notes: 0, unsure: 0, none: 0, recipes: 0, gone: 0 }
    for (const i of base) {
      if (bare(i)) { n.gone++; n.all--; continue }
      if (i.cat) cat.set(i.cat, (cat.get(i.cat) || 0) + 1)
      else if (i.maybe) n.unsure++
      else n.none++
      if (i.fav) n.fav++
      if (inNav(i, { kind: "videos" })) n.videos++
      if (i.later) n.later++
      if (i.note) n.notes++
      if (i.gone) n.gone++
      if (recipeOf(i)) n.recipes++
      for (const c of i.cols || []) col.set(c, (col.get(c) || 0) + 1)
    }
    return { ...n, cat, col }
  }, [base])
  return { s, base, shown, counts }
}

export function SearchBox({ className, placeholder }: { className?: string; placeholder: string }) {
  const { q, nav } = useArchive()
  return (
    <div className={cn("flex h-10 items-center gap-2.5 rounded-[10px] bg-muted px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring/60", className)}>
      <Search className="size-4.5 shrink-0" aria-hidden />
      <input id="q" value={q} onChange={e => set({ q: e.target.value, ...(nav.kind === "home" && { nav: { kind: "all" } as const }) })} onKeyDown={e => e.key === "Escape" && set({ q: "" })} placeholder={placeholder} aria-label={placeholder} className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground" />
      {q && <Button variant="ghost" size="icon-xs" aria-label="Aramayı temizle" onClick={() => set({ q: "" })}><X /></Button>}
    </div>
  )
}

/** Kategorinin altındaki konular: "Hepsi, Kedi 120, Köpek 80". Birine basınca yalnızca onlar kalır. */
export function Topics({ base, className }: { base: Item[]; className?: string }) {
  const { nav, tag, settings } = useArchive(), id = nav.kind === "cat" ? nav.id : ""
  const list = useMemo(() => {
    const n = new Map<string, number>()
    if (id) for (const i of base) if (i.cat === id && !bare(i)) for (const t of tagsOf(i)) n.set(t, (n.get(t) || 0) + 1)
    return [...n].sort((a, b) => b[1] - a[1]).slice(0, 24)
  }, [base, id, settings])
  if (!list.length && !tag) return null
  const chip = "h-8 rounded-full px-3 font-medium"
  const pick = (t: string) => { set({ tag: t, picked: new Set() }); document.getElementById("scroll")?.scrollTo(0, 0) }
  return (
    <div role="group" aria-label="Konular" className={cn("flex flex-wrap gap-1.5", className)}>
      <Button size="sm" variant={tag ? "secondary" : "default"} aria-current={!tag} className={chip} onClick={() => pick("")}>Hepsi</Button>
      {[...list, ...(tag && !list.some(x => x[0] === tag) ? [[tag, 0] as [string, number]] : [])].map(([t, n]) => <Button key={t} size="sm" variant={tag === t ? "default" : "secondary"} aria-current={tag === t} className={chip} onClick={() => pick(tag === t ? "" : t)}>{t}<span className="font-normal opacity-75">{num(n)}</span></Button>)}
    </div>
  )
}
export function Heading({ shown, className }: { shown: Item[]; className?: string }) {
  const s = useArchive(), { nav, picked, q } = s, rank = meant(s)
  const fixed = useMemo(() => (q ? corrected(s) : ""), [q, s.items])
  return (
    <div className={cn("flex min-h-9 flex-wrap items-center gap-x-1 gap-y-2", className)}>
      <h2 className="mr-2 text-[30px] leading-tight font-bold tracking-[-.03em]">{navName(nav)}</h2>
      <span role="status" className="mr-auto text-muted-foreground">{rank && !shown.length ? `“${q}” anlamına yakın gönderi bulunamadı` : `${num(shown.length)} ${nav.kind === "videos" ? "video" : "gönderi"}`}{rank ? `${shown.length ? `, “${q}” anlamına en yakın olanlar` : ""}${s.mind.left > 0 && s.mind.total ? `. Arşivinin %${Math.floor(100 - (100 * s.mind.left) / s.mind.total)} kadarı okundu, okundukça sonuçlar artar` : ""}` : fixed ? `. “${q}” bulunamadı, “${fixed}” arandı.` : q && `, “${q}” araması`}</span>
      <MeantButton />
      {nav.kind === "unsure" && shown.length > 0 && <Button size="sm" onClick={() => set({ panel: "review" })}>Birlikte bakalım</Button>}
      {nav.kind === "col" && <CollectionActions id={nav.id} />}
      {nav.kind === "acc" && <AccountCat id={nav.id} name={navName(nav)} />}
      {shown.length > 0 && nav.kind !== "stats" && nav.kind !== "people" && nav.kind !== "map" && nav.kind !== "videos" && <>
        {!picked.size && <Button size="sm" variant="ghost" onClick={() => set({ picked: new Set(shown.map(i => i.id)) })}>Hepsini seç</Button>}</>}
    </div>
  )
}

/** Olağan arama yazdıkça çalışır; yapay zekâ yalnızca bu düğmeye basınca. */
export function MeantButton({ strong }: { strong?: boolean }) {
  const s = useArchive()
  if (s.q.replace(/#\S+/g, "").trim().length < 3 || s.nav.kind === "stats" || s.nav.kind === "people") return null
  if (meant(s)) return strong ? null : <Button size="sm" variant="ghost" onClick={() => set({ mean: null })}><X />Olağan aramaya dön</Button>
  const busy = s.mean?.q === s.q
  return <Button id={strong ? undefined : "meant"} size={strong ? "default" : "sm"} variant={strong ? "default" : "outline"} disabled={busy} onClick={findMeant}><Sparkles />{busy ? "Aranıyor…" : "Anlamına göre ara"}</Button>
}

const HINT: Partial<Record<Nav["kind"], string>> = {
  fav: "Bir gönderiyi açıp kalbe basınca burada toplanır.",
  later: "Bir gönderiyi açıp saat simgesine basınca burada bekler.",
  notes: "Bir gönderiye not yazınca burada görünür.",
  unsure: "Emin olamadığım gönderi kalmadı.",
  recipes: "Yazısında malzeme listesi olan gönderiler burada toplanır.",
  gone: "Silinen ya da gizlenen gönderi bulunmadı.",
  videos: "Arşivindeki videolar burada art arda izlenir.",
  none: "Her gönderinin bir kategorisi var.",
  col: "Gönderileri açıp “Koleksiyona ekle” diyerek buraya koyabilirsin.",
}
export function Empty() {
  const { items, cloud, nav, q, platform, list, year } = useArchive()
  const narrowed = q || platform || list || year
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h2 className="text-xl font-semibold">{!items.length ? "Arşivin henüz boş" : "Burada gönderi yok"}</h2>
      <p className="mt-2 text-muted-foreground">{!items.length ? "Beğeni ve kaydedilenler sayfalarını taratınca gönderilerin burada kategorilere ayrılmış olarak görünür." : narrowed ? "Aramayı ya da seçtiğin süzgeçleri değiştirmeyi dene." : HINT[nav.kind] || "Bu kategoriye henüz gönderi düşmedi."}</p>
      {!items.length && <Button size="lg" className="mt-5" onClick={() => set({ panel: "scan" })}>İlk sayfayı tara</Button>}
      {!items.length && cloud.ready && !cloud.on && <div className="mt-6"><p className="text-sm text-muted-foreground">Arşivin başka bir bilgisayarda mı?</p><Button size="lg" variant="secondary" id="cloudGet" className="mt-2" onClick={connectCloud}>Google Drive’dan getir</Button></div>}
      {items.length > 0 && narrowed && <div className="mt-5 flex flex-wrap justify-center gap-2"><MeantButton strong /><Button variant="secondary" onClick={() => set({ q: "", platform: "", list: "", year: 0 })}>Süzgeçleri temizle</Button></div>}
    </div>
  )
}

/** Yeni sürüm ve Instagram açıklamalarının okunma durumu. */
export function Notices({ className }: { className?: string }) {
  const { reading: r, newVersion, live, settings, items, fill, dates, links, mind, eyes, cloud, pics: have } = useArchive()
  const undated = useMemo(() => (settings.ytDates === undefined ? items.filter(Parse.needsDate).length : 0), [items, settings.ytDates]), askDates = undated > 20, busyDates = !!settings.ytDates && dates.on && dates.left > 0
  const linked = useMemo(() => (settings.linksOn === undefined ? items.filter(Parse.needsLinks).length : 0), [items, settings.linksOn]), busyLinks = !!settings.linksOn && links.on && links.left > 20, permitLinks = !!settings.linksOn && links.error === "izin"
  const missing = useMemo(() => (settings.fillOn === undefined ? items.filter(Parse.needsFill).length : 0), [items, settings.fillOn])
  const ask = missing > 100, permit = !!settings.fillOn && fill.error === "izin", busyFill = !!settings.fillOn && fill.on && fill.left > 0
  const thinking = !!settings.mindOn && ((mind.phase !== "" && mind.left > 20) || !!mind.error)
  const lost = useMemo(() => (settings.xShow === undefined ? items.filter(lacksPic).length : 0), [items, settings.xShow]), pics = lost > 20 && !ask && !permit
  const askLinks = linked > 100 && !ask && !permit && !pics && !askDates && !busyFill
  const relog = cloud.on && cloud.error === "giris", coming = cloud.busy && (cloud.phase === "in" || cloud.phase === "picsIn"), lack = !!cloud.lack && cloud.lack.origins.length + cloud.lack.permissions.length > 0
  // Yazısı olmayan resimler çoksa bir kez önerilir
  const wordless = useMemo(() => (settings.eyesOn === undefined ? items.filter(i => !i.eyesAt && (have.has(i.id) || i.thumb) && !i.gone && i.text.replace(/https?:\/\/\S+/g, "").trim().length < 30).length : 0), [items, settings.eyesOn, have])
  const askEyes = wordless > 50 && !ask && !permit && !pics && !askDates && !askLinks && !permitLinks && !busyFill, looking = !!settings.eyesOn && ((eyes.phase !== "" && eyes.left > 20) || !!eyes.error)
  const [told, setTold] = useState(() => localStorage.told === "2")
  const offer = !told && items.length > 0 && !settings.bigPics
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 60000); return () => clearInterval(t) }, [])
  const box = "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-secondary px-4 py-2.5 text-sm text-secondary-foreground"
  const scan = live.find(l => l.state !== "wait") || live[0], more = live.length - 1
  if (!r && !newVersion.version && !scan && !offer && !ask && !permit && !busyFill && !pics && !thinking && !askDates && !busyDates && !askLinks && !busyLinks && !permitLinks && !askEyes && !looking && !relog && !coming && !lack) return null
  let text = ""
  if (r) {
    const mins = (r.left * 7) / 60, time = mins < 60 ? `${Math.max(1, Math.round(mins))} dakika` : `${num(Math.round(mins / 60))} saat`
    text = r.paused ? `Instagram açıklamaları duraklatıldı. ${num(r.left)} gönderi bekliyor.`
      : r.until! > Date.now() ? `${r.why === "offline" ? "Instagram'a ulaşılamadı." : "Instagram ara verdirdi."} ${num(r.left)} gönderi kaldı, ${new Date(r.until!).toLocaleTimeString("tr", { hour: "2-digit", minute: "2-digit" })} gibi kendiliğinden devam edecek.`
      : `Instagram açıklamaları okunuyor: ${num(r.left)} gönderi kaldı, yaklaşık ${time}. Firefox açık olduğu sürece arka planda ilerler.`
  }
  return (
    <div className={cn("grid gap-2", className)}>
      {newVersion.version && <div className={box}><span className="flex-1">Arşivim’in yeni sürümü çıktı: {newVersion.version}. Arşivin olduğu gibi kalır.</span>
        <Button size="sm" id="updateBtn" onClick={applyUpdate}>Güncelle</Button></div>}
      {relog && <div className={box}><span className="min-w-60 flex-1">{cloudText(cloud)}</span>
        <Button size="sm" id="cloudAgain" onClick={connectCloud}>Yeniden bağlan</Button></div>}
      {coming && <div id="cloudNow" className={box}><span className="flex-1">{cloudText(cloud)}</span></div>}
      {lack && <div className={box}><span className="min-w-60 flex-1">Ayarların buluttan geldi. Açık olan özelliklerin bu bilgisayarda da çalışması için Firefox’ta bir kez izin vermen gerekiyor.</span>
        <Button size="sm" id="lackYes" onClick={allowLacking}>İzin ver</Button></div>}
      {ask && <div className={box}><span className="min-w-60 flex-1">X’ten gelen {num(missing)} eski beğeninin kime ait olduğu bilinmiyor. Arşivim hesap adlarını arka planda X’ten alabilir, kategoriler de buna göre düzelir. X’e yalnızca tweet numaraları gider, hesabın gitmez.</span>
        <Button size="sm" id="fillYes" onClick={() => turnFill(true)}>Tamamla</Button>
        <Button size="sm" variant="ghost" onClick={() => saveSettings({ fillOn: false })}>Şimdi değil</Button></div>}
      {askDates && <div className={box}><span className="min-w-60 flex-1">YouTube listelerinde tarih yazmıyor, {num(undated)} videonun tarihi boş. Arşivim yayın tarihlerini videoların sayfasından arka planda alabilir. YouTube’a yalnızca video adresleri gider, hesabın gitmez.</span>
        <Button size="sm" id="datesYes" onClick={() => turnDates(true)}>Tarihleri al</Button>
        <Button size="sm" variant="ghost" onClick={() => saveSettings({ ytDates: false })}>Şimdi değil</Button></div>}
      {busyDates && <div id="datesNow" className={box}><span className="min-w-60 flex-1">{datesText(dates)}</span>
        <Button size="sm" variant="outline" onClick={() => turnDates(false)}>Durdur</Button></div>}
      {(askLinks || permitLinks) && !lack && <div className={box}><span className="min-w-60 flex-1">{permitLinks ? "Tweet’lerdeki bağlantıların başlıklarını almak için yeniden izin gerekiyor." : `${num(linked)} tweet’te haber, yazı ya da video bağlantısı var ama başlıkları görünmüyor. Arşivim başlıkları alabilir; aramada çıkarlar, kategoriler de düzelir. Bağlantılar her siteye gidebildiği için Firefox bütün siteler için izin sorar. Sayfalara çerezsiz bakılır, yalnızca başlıkları saklanır.`}</span>
        <Button size="sm" id="linksYes" onClick={() => turnLinks(true)}>{permitLinks ? "İzin ver" : "Başlıkları al"}</Button>
        <Button size="sm" variant="ghost" onClick={() => (permitLinks ? turnLinks(false) : saveSettings({ linksOn: false }))}>{permitLinks ? "Vazgeç" : "Şimdi değil"}</Button></div>}
      {busyLinks && <div id="linksNow" className={box}><span className="min-w-60 flex-1">{linksText(links)}</span>
        <Button size="sm" variant="outline" onClick={() => turnLinks(false)}>Durdur</Button></div>}
      {permit && !lack && <div className={box}><span className="min-w-60 flex-1">X eski yolu kapattığı için hesap adları artık X’in başka bir adresinden alınıyor. Bunun için bir kez daha izin vermen gerekiyor.</span>
        <Button size="sm" id="fillPermit" onClick={() => turnFill(true)}>İzin ver</Button>
        <Button size="sm" variant="ghost" onClick={() => turnFill(false)}>Vazgeç</Button></div>}
      {busyFill && <div id="fillNow" className={box}><span className="min-w-60 flex-1">{fillText(fill)}</span>
        <Button size="sm" variant="outline" onClick={() => turnFill(false)}>Durdur</Button></div>}
      {thinking && <div id="mindNow" className={box}><span className="min-w-60 flex-1">{mindText(mind)}</span>
        {mind.error && <Button size="sm" onClick={() => turnMind(true)}>Yeniden dene</Button>}
        <Button size="sm" variant="outline" onClick={() => turnMind(false)}>Durdur</Button></div>}
      {askEyes && <div className={box}><span className="min-w-60 flex-1">{num(wordless)} gönderinin yazısı yok ya da çok kısa, bu yüzden aramada çıkmıyor. Arşivim resimlerinde ne olduğunu tanıyabilir: “kedi” yazınca kedi resimleri de gelir. Bir kez 63 MB iner, resimlerin bilgisayarından çıkmaz.</span>
        <Button size="sm" id="eyesYes" onClick={() => turnEyes(true)}>Resimleri tanı</Button>
        <Button size="sm" variant="ghost" onClick={() => saveSettings({ eyesOn: false })}>Şimdi değil</Button></div>}
      {looking && <div id="eyesNow" className={box}><span className="min-w-60 flex-1">{eyesText(eyes)}</span>
        {eyes.error && <Button size="sm" onClick={() => turnEyes(true)}>Yeniden dene</Button>}
        <Button size="sm" variant="outline" onClick={() => turnEyes(false)}>Durdur</Button></div>}
      {pics && <div className={box}><span className="min-w-60 flex-1">Eski X beğenilerinin resimleri arşivinde yok. İzin verirsen ekranına gelen tweet’lerin resimleri sırayla X’ten gelir ve arşivinde kalır. X hangi tweet’lere baktığını görebilir.</span>
        <Button size="sm" id="showYes" onClick={() => turnShow(true)}>Resimleri getir</Button>
        <Button size="sm" variant="ghost" onClick={() => saveSettings({ xShow: false })}>Şimdi değil</Button></div>}
      {offer && !ask && !askDates && !askLinks && !askEyes && !permit && !pics && <div className={box}><span className="min-w-60 flex-1">Gönderi silinse de resimleri tam boy arşivinde kalabilir. Nelerin saklanacağını Ayarlar’dan bir kez seçmen yeterli.</span>
        <Button size="sm" onClick={() => set({ panel: "settings" })}>Ayarlara bak</Button>
        <Button size="sm" variant="ghost" onClick={() => { localStorage.told = "2"; setTold(true) }}>Kapat</Button></div>}
      {scan && <div className={box}><span className="min-w-60 flex-1"><b className="font-semibold">{allLabel(settings, scan.key)}:</b> {liveText(scan)}{more > 0 && ` Sırada ${more} sayfa daha var.`}</span>
        <Button size="sm" variant="outline" onClick={() => set({ panel: "scan" })}>Taramayı göster</Button></div>}
      {r && <div className={box}><span className="min-w-60 flex-1">{text}</span>
        <Button size="sm" variant="outline" onClick={async () => { await browser.runtime.sendMessage({ type: "details", paused: !r.paused }); loadReading() }}>{r.paused ? "Devam et" : "Duraklat"}</Button></div>}
    </div>
  )
}
