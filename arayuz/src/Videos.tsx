import { useEffect, useMemo, useRef, useState } from "react"
import { Check, Clock, ExternalLink, Eye, Heart, Info, Shuffle, SkipBack, SkipForward } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { AT, catName, day, now, num, patch, set, title, useArchive, who, type Item } from "./archive"
import { Logo } from "./Logo"
import { Media, VIDEO_HOSTS, YT } from "./Media"
import { Pic } from "./Pic"

/* Videolar: üstte oynatıcı, yanında sıradakiler. Biri bitince ya da açılmayınca sıradaki kendiliğinden başlar. */
const mix = (id: string, seed: number) => { let h = seed; for (let k = 0; k < id.length; k++) h = Math.imul(h ^ id.charCodeAt(k), 16777619); return h >>> 0 }
export function Videos({ items }: { items: Item[] }) {
  const { settings } = useArchive()
  const [cat, setCat] = useState<string>(localStorage.videoCat || ""), [seed, setSeed] = useState(+localStorage.videoMix || 0), [all, setAll] = useState(localStorage.videosAll === "1")
  const [id, setId] = useState<string>(localStorage.videoNow || ""), [on, setOn] = useState(false), [more, setMore] = useState(30)
  const [skip, setSkip] = useState(false)
  const past = useRef<string[]>([]), fails = useRef(0)
  const cats = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of items) if (i.cat && (all || !i.seen)) m.set(i.cat, (m.get(i.cat) || 0) + 1)
    return [...m].sort((a, b) => b[1] - a[1])
  }, [items, all, settings])
  const queue = useMemo(() => {
    const l = items.filter(i => i.id === id || ((!cat || i.cat === cat) && (all || !i.seen)))
    return seed ? l.map(i => [mix(i.id, seed), i] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]) : l
  }, [items, cat, seed, all, id])
  const found = queue.findIndex(i => i.id === id), k = Math.max(0, found), cur: Item | undefined = queue[k]
  // Açık olan video izlendi sayılınca listeden düşüp yarıda kesilmesin.
  useEffect(() => { if (cur) { localStorage.videoNow = cur.id; setId(cur.id) } setSkip(false) }, [cur?.id])
  useEffect(() => { localStorage.videoCat = cat; localStorage.videoMix = seed }, [cat, seed])
  const to = (i?: Item) => { if (!i) return; if (cur) past.current.push(cur.id); setId(i.id); setMore(30); document.getElementById("scroll")?.scrollTo({ top: 0 }) }
  const next = () => (queue[k + 1] ? to(queue[k + 1]) : setOn(false))
  const back = () => { const p = past.current.pop(); if (p && now().items.some(i => i.id === p)) setId(p) }
  const pick = (c: string) => { setCat(c); setId(""); past.current = [] }
  async function start(i?: Item) {
    // Sıradakiler kendiliğinden başlayacağı için izinlerin hepsi baştan, tek pencerede istenir.
    if (!(await browser.permissions.request({ origins: [YT + "/*", ...VIDEO_HOSTS] }))) return void toast("İzin verilmediği için video açılamadı.")
    fails.current = 0
    if (i) to(i)
    setOn(true)
  }
  // Açılmayan video sırayı durdurmasın; internet kesikse de arşivin tamamı atlanmasın.
  useEffect(() => { if (!skip) return; const t = setTimeout(next, 5000); return () => clearTimeout(t) }, [skip])
  const failed = () => { if (++fails.current < 5 && queue[k + 1]) setSkip(true) }
  const chip = "h-8 rounded-full px-3 font-medium"
  if (!cur) return (
    <div className="py-24 text-center"><h2 className="text-xl font-semibold">İzlenmemiş video kalmadı</h2>
      <div className="mt-5 flex justify-center gap-2">{cat && <Button variant="secondary" onClick={() => pick("")}>Bütün kategoriler</Button>}<Button onClick={() => setAll(true)}>İzlediklerimi de göster</Button></div></div>
  )
  return (
    <div id="videos" className="pt-2">
      <div role="group" aria-label="Kategoriler" className="mb-4 flex flex-wrap gap-1.5">
        <Button size="sm" variant={cat ? "secondary" : "default"} aria-current={!cat} className={chip} onClick={() => pick("")}>Hepsi</Button>
        {cats.slice(0, 14).map(([c, n]) => <Button key={c} size="sm" variant={cat === c ? "default" : "secondary"} aria-current={cat === c} className={chip} onClick={() => pick(cat === c ? "" : c)}>{catName(c)}<span className="font-normal opacity-75">{num(n)}</span></Button>)}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-label="Oynatıcı" className="min-w-0">
          <div className="relative aspect-video max-h-[66vh] w-full overflow-hidden rounded-xl bg-black">
            {on ? <Media key={cur.id} item={cur} auto onEnd={() => { fails.current = 0; next() }} onFail={failed} className="object-contain" /> : <>
              <Pic key={cur.id} item={cur} large className="bg-black object-contain" />
              <button type="button" id="startVideos" aria-label="Videoyu oynat" onClick={() => start()} className="group absolute inset-0 grid place-items-center outline-none"><span className="grid size-18 place-items-center rounded-full bg-black/65 text-white shadow-lg transition-transform group-hover:scale-110 group-focus-visible:ring-3 group-focus-visible:ring-ring"><svg viewBox="0 0 24 24" className="ml-1 size-8 fill-current" aria-hidden><path d="M8 5v14l11-7z" /></svg></span></button>
            </>}
          </div>
          {skip && <p role="status" className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-secondary px-3 py-2 text-sm">Bu video açılmadı, birazdan sıradakine geçilecek.<Button size="sm" variant="outline" onClick={() => setSkip(false)}>Burada kal</Button></p>}
          <div className="mt-4 flex flex-wrap items-start gap-x-4 gap-y-3">
            <div className="min-w-60 flex-1">
              <h3 className="line-clamp-2 text-xl leading-snug font-bold tracking-[-.015em] [overflow-wrap:anywhere]">{title(cur)}</h3>
              <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><Logo of={cur.platform} /><span className="truncate">{[who(cur), cur.date ? day(cur.date) : "", cur.cat ? catName(cur.cat) : ""].filter(Boolean).join(", ")}</span></p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="icon-lg" aria-label="Önceki video" title="Önceki video" disabled={!past.current.length} onClick={back}><SkipBack /></Button>
              <Button size="lg" id="nextVideo" disabled={!queue[k + 1]} onClick={() => (on ? next() : to(queue[k + 1]))}><SkipForward />Sıradaki</Button>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Button variant="outline" size="sm" aria-pressed={!!cur.fav} onClick={() => patch([cur.id], { fav: !cur.fav })}><Heart className={cn(cur.fav && "fill-current")} />Favori</Button>
            <Button variant="outline" size="sm" aria-pressed={!!cur.later} onClick={() => patch([cur.id], { later: !cur.later })}><Clock className={cn(cur.later && "fill-current/20")} />{cur.later ? "Sonra baktan çıkar" : "Sonra bak"}</Button>
            <Button variant="outline" size="sm" aria-pressed={!!cur.seen} onClick={() => patch([cur.id], { seen: cur.seen ? undefined : Date.now() })}>{cur.seen ? <Check /> : <Eye />}{cur.seen ? "İzlendi" : "İzledim"}</Button>
            <Button variant="outline" size="sm" onClick={() => { setOn(false); set({ open: cur.id }) }}><Info />Ayrıntılar</Button>
            <Button variant="outline" size="sm" asChild><a href={cur.url} target="_blank" rel="noreferrer"><ExternalLink />{AT[cur.platform]} aç</a></Button>
          </div>
        </section>
        <section aria-label="Sıradakiler" className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <h3 className="mr-auto text-lg font-bold tracking-[-.015em]">Sıradakiler</h3>
            <Button size="sm" variant={seed ? "default" : "ghost"} aria-pressed={!!seed} onClick={() => setSeed(seed ? 0 : 1 + Math.floor(Math.random() * 1e9))}><Shuffle />Karışık</Button>
            <Button size="sm" variant={all ? "default" : "ghost"} aria-pressed={all} onClick={() => { localStorage.videosAll = all ? "" : "1"; setAll(!all) }}><Eye />İzlediklerim de</Button>
          </div>
          <ul className="xl:max-h-[calc(100vh-15rem)] xl:overflow-y-auto">
            {queue.slice(k + 1, k + 1 + more).map(i => (
              <li key={i.id}><button type="button" data-next={i.id} onClick={() => (on ? to(i) : start(i))} className="flex w-full gap-3 rounded-lg p-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60">
                <span className="relative h-[68px] w-[120px] shrink-0 overflow-hidden rounded-md bg-muted"><Pic item={i} plain />{!!i.seen && <span className="absolute right-1 bottom-1 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-3" aria-label="İzlendi" /></span>}</span>
                <span className="min-w-0 flex-1"><span className="line-clamp-2 text-sm leading-snug font-semibold [overflow-wrap:anywhere]">{title(i)}</span><span className="mt-1 flex items-center gap-1.5 text-[13px] text-muted-foreground"><Logo of={i.platform} /><span className="truncate">{who(i)}</span></span></span>
              </button></li>
            ))}
          </ul>
          {queue.length > k + 1 + more && <Button variant="secondary" className="mt-2 w-full" onClick={() => setMore(more + 60)}>Daha fazla göster</Button>}
          {!queue[k + 1] && <p className="py-6 text-sm text-muted-foreground">Sırada başka video yok.</p>}
        </section>
      </div>
    </div>
  )
}
