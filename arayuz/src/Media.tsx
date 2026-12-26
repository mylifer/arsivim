import { useEffect, useRef, useState } from "react"
import { ArchiveX, ListTree, ChevronDown, ChevronLeft, ChevronRight, Download, LoaderCircle, MoreHorizontal, Play, Search, Trash2, Video } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { hasPic, keepStop, load, now, patch, plays, remove, set, stoppedAt, title, useArchive, who, type Item } from "./archive"
import { Pic, VideoMark } from "./Pic"

export const VIDEO_HOSTS = ["https://cdn.syndication.twimg.com/*", "https://video.twimg.com/*", "https://api.x.com/*"]
// Bulunan adresler Arşivim açık kaldıkça yeniden sorulmaz.
const known = new Map<string, string>()
export const YT = "https://www.youtube-nocookie.com"
const done = (i: Item) => { if (!i.seen) patch([i.id], { seen: Date.now() }) }

/* YouTube'un oynatıcısı: konumu, bitişi ve hatayı resmî ileti yoluyla bildirir; sayfaya YouTube'un betiği yüklenmez. */
function Tube({ item: i, onEnd, onFail }: { item: Item; onEnd?: () => void; onFail?: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null), [from] = useState(() => stoppedAt(i.id)), [no, setNo] = useState(false)
  const tell = useRef({ onEnd, onFail })
  tell.current = { onEnd, onFail }
  useEffect(() => {
    let whole = 0, sec = 0, kept = 0, ended = false, heard = false
    const say = (m: object) => frame.current?.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: "widget", ...m }), YT)
    const hello = setInterval(() => { if (heard) return clearInterval(hello); say({ event: "listening" }) }, 500)
    const on = (e: MessageEvent) => {
      if (e.origin !== YT || e.source !== frame.current?.contentWindow) return
      let m: { event?: string; info?: { currentTime?: number; duration?: number; playerState?: number } | number }
      try { m = JSON.parse(e.data) } catch { return }
      if (!heard) { heard = true; say({ event: "command", func: "addEventListener", args: ["onError"] }) }
      if (m.event === "onError") { setNo(true); tell.current.onFail?.() }
      if (typeof m.info !== "object" || !m.info) return
      whole = m.info.duration || whole; sec = m.info.currentTime ?? sec
      if (Math.abs(sec - kept) > 5) { kept = sec; keepStop(i.id, sec, whole) }
      if (whole && sec > whole * 0.9) done(now().items.find(x => x.id === i.id) || i)
      if (m.info.playerState === 0 && !ended) { ended = true; done(now().items.find(x => x.id === i.id) || i); keepStop(i.id, 0, whole); tell.current.onEnd?.() }
      if (m.info.playerState === 1) ended = false
    }
    addEventListener("message", on)
    return () => { clearInterval(hello); removeEventListener("message", on); if (sec) keepStop(i.id, sec, whole) }
  }, [i.id])
  return (
    <div className="relative size-full bg-black">
      <iframe ref={frame} data-player title={title(i)} className="block size-full border-0" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen
        src={`${YT}/embed/${encodeURIComponent(i.id.slice(8))}?autoplay=1&playsinline=1&rel=0&hl=tr&enablejsapi=1${from ? `&start=${from}` : ""}`} />
      {no && <p role="alert" className="absolute inset-x-0 bottom-0 bg-black/85 px-4 py-3 text-center text-sm text-white">Sahibi bu videonun burada oynatılmasına izin vermiyor ya da video kaldırılmış.</p>}
    </div>
  )
}

/** Yalnızca ▶'ya basılınca kurulur. YouTube kendi oynatıcısının çerezsiz adresinde, ötekiler Firefox'un oynatıcısında açılır. */
export function Player({ item: i, onEnd, onFail }: { item: Item; onEnd?: () => void; onFail?: () => void }) {
  const [url, setUrl] = useState(""), [error, setError] = useState(""), [round, setRound] = useState(0)
  const at = useRef<{ on: boolean; fresh: boolean; blob: string }>({ on: true, fresh: false, blob: "" })
  const yt = i.platform === "youtube"
  const ask = async (fresh: boolean) => {
    const me = at.current
    me.fresh = fresh
    const old = fresh ? "" : known.get(i.id)
    const r = old ? { url: old } : await browser.runtime.sendMessage({ type: "playVideo", id: i.id, fresh }).catch(() => null)
    if (!me.on) return
    if (r?.url) { known.set(i.id, r.url); setUrl(r.url) } else setError(r?.error || "Video alınamadı. Biraz sonra yeniden dene.")
  }
  useEffect(() => {
    at.current = { on: true, fresh: false, blob: "" }
    const me = at.current
    setUrl(""); setError("")
    if (!yt) ask(false)
    return () => { me.on = false; if (me.blob) URL.revokeObjectURL(me.blob) }
  }, [i.id, round])
  useEffect(() => { if (error) onFail?.() }, [error])
  // Site doğrudan oynatmaya izin vermezse video geçici olarak belleğe alınır; adresin süresi dolmuşsa yenisi sorulur.
  async function failed() {
    const me = at.current, bad = url
    if (bad.startsWith("blob:")) return setError("Firefox bu videoyu oynatamadı.")
    setUrl("")
    try {
      const r = await fetch(bad, { credentials: "omit" })
      if (!r.ok || Number(r.headers.get("content-length")) > 600e6) throw new Error("HTTP " + r.status)
      const b = await r.blob()
      if (!me.on) return
      me.blob = URL.createObjectURL(b)
      setUrl(me.blob)
    } catch {
      if (!me.on) return
      known.delete(i.id)
      if (me.fresh) setError("Video açılmadı. İnternetin kesik değilse gönderi silinmiş ya da gizlenmiş olabilir.")
      else ask(true)
    }
  }
  if (yt) return <Tube key={i.id} item={i} onEnd={onEnd} onFail={onFail} />
  if (error) return (
    <div role="alert" className="grid size-full place-items-center bg-black p-6 text-center text-white">
      <div className="max-w-80 text-sm"><p className="mb-4">{error}</p><Button size="sm" variant="secondary" onClick={() => setRound(round + 1)}>Yeniden dene</Button></div>
    </div>
  )
  if (!url) return <div role="status" className="grid size-full place-items-center bg-black text-white"><span className="flex items-center gap-2 text-sm"><LoaderCircle className="size-5 animate-spin" aria-hidden />Video açılıyor…</span></div>
  return <Film key={url} item={i} src={url} onEnd={onEnd} onError={failed} />
}

/** Firefox'un oynatıcısı: kaldığı yerden başlar, sonuna gelince izlendi sayılır. */
function Film({ item: i, src, poster, auto = true, onEnd, onError, className }: { item: Item; src: string; poster?: string; auto?: boolean; onEnd?: () => void; onError?: () => void; className?: string }) {
  const kept = useRef(0)
  return <video data-player src={src} poster={poster} controls autoPlay={auto} playsInline onError={onError} className={cn("block size-full bg-black object-contain", className)}
    onLoadedMetadata={e => { const t = stoppedAt(i.id), v = e.currentTarget; if (t && t < v.duration) v.currentTime = t }}
    onTimeUpdate={e => { const v = e.currentTarget; if (Math.abs(v.currentTime - kept.current) > 5) { kept.current = v.currentTime; keepStop(i.id, v.currentTime, v.duration) } if (v.currentTime > v.duration * 0.9) done(i) }}
    onEnded={() => { keepStop(i.id, 0, 1); done(i); onEnd?.() }} />
}

/** Gönderinin resmi, varsa saklanan bütün büyük resimleri ya da saklanan videosu. */
export function Media({ item: i, className, auto, onEnd, onFail }: { item: Item; className?: string; /** Videolar sayfası: basmadan başlar */ auto?: boolean; onEnd?: () => void; onFail?: () => void }) {
  const { videos, pics } = useArchive(), kept = videos.has(i.id)
  const [urls, setUrls] = useState<{ id: string; pics: string[]; video: string }>({ id: "", pics: [], video: "" })
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(auto ? i.id : "")
  async function play() {
    // İzin penceresi yalnızca doğrudan tıklamayla açılabilir. Adresi bilinen video için izin gerekmez.
    const need = i.platform === "youtube" ? [YT + "/*"] : i.platform === "x" && !i.video && !known.has(i.id) ? VIDEO_HOSTS : null
    if (need && !(await browser.permissions.request({ origins: need }))) return void toast("İzin verilmediği için video açılamadı.")
    setPlaying(i.id)
  }
  useEffect(() => setPlaying(auto ? i.id : ""), [i.id])
  useEffect(() => {
    let on = true, made: string[] = []
    const url = (b: Blob) => { const u = URL.createObjectURL(b); made.push(u); return u }
    setAt(0)
    Promise.all([DB.get("big", i.id), kept ? DB.get("video", i.id) : null]).then(([big, video]) => { if (on) setUrls({ id: i.id, pics: (big || []).map(url), video: video ? url(video) : "" }) })
    return () => { on = false; made.forEach(u => URL.revokeObjectURL(u)) }
  }, [i.id, kept])
  const mine = urls.id === i.id, n = mine ? urls.pics.length : 0
  if (mine && urls.video) return <Film key={urls.video} item={i} src={urls.video} poster={urls.pics[0]} auto={!!auto} onEnd={onEnd} className={className} />
  if (kept && !mine) return <span className="block size-full bg-black" />
  if (playing === i.id) return <Player item={i} onEnd={onEnd} onFail={onFail} />
  const mark = plays(i) ? (
    <button type="button" aria-label="Videoyu oynat" onClick={play} className="group/oynat absolute inset-0 grid place-items-center outline-none">
      <span className="grid size-16 place-items-center rounded-full bg-black/65 text-white shadow-lg transition-transform group-hover/oynat:scale-110 group-focus-visible/oynat:ring-3 group-focus-visible/oynat:ring-ring"><Play className="ml-1 size-7 fill-current" aria-hidden /></span>
    </button>
  ) : <VideoMark item={i} />
  if (!n) return <>{plays(i) && !hasPic(i, pics) ? <span className="block size-full bg-[#161816]" /> : <Pic item={i} large className={className} />}{mark}</>
  return (
    <>
      <img src={urls.pics[Math.min(at, n - 1)]} alt="" className={cn("block size-full bg-muted object-cover", className)} />
      {(n < 2 || plays(i)) && mark}
      {n > 1 && (
        <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-2 text-sm font-semibold">
          <Button size="icon-sm" variant="secondary" className="rounded-full shadow" aria-label="Önceki resim" disabled={!at} onClick={() => setAt(at - 1)}><ChevronLeft /></Button>
          <span className="rounded-full bg-black/65 px-2.5 py-1 text-white tabular-nums">{at + 1} / {n}</span>
          <Button size="icon-sm" variant="secondary" className="rounded-full shadow" aria-label="Sonraki resim" disabled={at >= n - 1} onClick={() => setAt(at + 1)}><ChevronRight /></Button>
        </div>
      )}
    </>
  )
}

/* Uzun süren işler gönderi değişse de sürer; sonucu bildirim olarak görünür. */
const busy = new Set<string>()
async function long(i: Item, what: string, label: string, run: () => Promise<string>) {
  const id = what + i.id
  if (busy.has(id)) return
  busy.add(id)
  toast.loading(label, { id })
  const text = await run().catch(() => "Bir sorun çıktı. Biraz sonra yeniden dene.")
  busy.delete(id)
  toast.dismiss(id)
  toast(text)
}
// İzin penceresi yalnızca doğrudan tıklamayla açılabilir.
async function saveVideo(i: Item) {
  if (i.platform === "x" && !(await browser.permissions.request({ origins: VIDEO_HOSTS }))) return void toast("İzin verilmediği için video alınamadı.")
  long(i, "video", "Video alınıyor…", async () => {
    const r = await browser.runtime.sendMessage({ type: "saveVideo", id: i.id }).catch(() => null)
    if (r?.ok) await load()
    return r?.ok ? "Video arşivinde. Gönderi silinse de kalacak." : r?.error || "Video alınamadı."
  })
}
async function downloadVideo(i: Item) {
  const b: Blob | undefined = await DB.get("video", i.id)
  if (!b) return
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(b), download: `${who(i)} ${title(i)}`.replace(/[^\p{L}\p{N} .-]+/gu, "").trim().slice(0, 60) + ".mp4" })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
async function dropVideo(i: Item) { await DB.clear("video", i.id); await browser.runtime.sendMessage({ type: "mediaChanged", kind: "video", id: i.id }); const v = new Set(now().videos); v.delete(i.id); set({ videos: v }); toast("Saklanan video silindi. Gönderi arşivinde duruyor.") }
async function takeThread(i: Item) {
  // X'in yeni sitesi veriyi api.x.com adresinden alır.
  await browser.permissions.request({ origins: ["https://api.x.com/*"] }).catch(() => {})
  long(i, "zincir", "Zincir okunuyor…", async () => {
    const r = await browser.runtime.sendMessage({ type: "takeThread", id: i.id }).catch(() => null)
    if (r?.n) await load()
    return r?.n > 1 ? `Zincirin ${r.n} gönderisi arşivinde.` : r?.n ? "Bu gönderinin devamı yok." : r?.error || "Zincir alınamadı."
  })
}

const looksLong = (t: string) => /🧵|👇|⬇️|\b1\s?[/)]|\b(zincir|flood|thread)\b/i.test(t)
/** X'te birbirinin devamı olan gönderiler: okunmuşsa kendisi, devamı var gibi duruyorsa düğmesi. */
export function Thread({ item: i }: { item: Item }) {
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [i.id])
  const n = i.thread?.length || 0
  if (i.platform !== "x") return null
  if (n > 1) return (
    <div>
      <button type="button" aria-expanded={open} className="text-sm font-medium underline underline-offset-4 hover:no-underline" onClick={() => setOpen(!open)}>{open ? "Zinciri kapat" : `Zincirin tamamını oku (${n} gönderi)`}</button>
      {open && <ol className="mt-2 grid max-h-96 gap-3 overflow-y-auto border-l-2 pl-3.5 text-sm">{i.thread!.map(t => <li key={t.id} className="whitespace-pre-line [overflow-wrap:anywhere]">{t.text || "Yalnızca resim ya da video"}</li>)}</ol>}
    </div>
  )
  if (i.gone || i.thread || !(i.chain || looksLong(i.text))) return null
  return <Button variant="secondary" size="sm" className="self-start" onClick={() => takeThread(i)}><ListTree />Zincirin tamamını al</Button>
}

const words = (i: Item, n: number) => i.text.replace(/https?:\/\/\S+|[#@][\p{L}\p{N}_.]+/gu, " ").split(/\s+/).filter(Boolean).slice(0, n).join(" ")
/** Silinen gönderinin kopyasını başka yerlerde arar. Yalnızca tıklanınca, yeni sekmede açılır. */
function places(i: Item) {
  const text = words(i, 12), web = i.platform === "x" ? i.url.replace("https://x.com", "https://twitter.com") : i.url
  const to: [string, string][] = [["İnternet arşivindeki eski kopyasına bak", "https://web.archive.org/web/*/" + web]]
  if (i.platform === "youtube" && text) to.push(["Aynı videoyu YouTube’da ara", "https://www.youtube.com/results?search_query=" + encodeURIComponent(text)])
  if (i.platform === "x" && text) to.push(["Yazısını X’te ara", "https://x.com/search?f=live&q=" + encodeURIComponent(`"${words(i, 7)}"`)])
  if (text) to.push(["Google’da ara", "https://www.google.com/search?q=" + encodeURIComponent(i.platform === "youtube" ? `${text} ${i.author}` : text)], ["Google Görseller’de ara", "https://www.google.com/search?udm=2&q=" + encodeURIComponent(text)])
  if (i.author && (i.platform === "x" || i.platform === "instagram")) to.push([`@${i.author} hesabına git`, (i.platform === "x" ? "https://x.com/" : "https://www.instagram.com/") + i.author])
  if (i.author && i.platform === "reddit") to.push([`${i.author} topluluğuna git`, "https://www.reddit.com/" + i.author.replace(/^u\//, "user/")])
  return to
}
const Links = ({ item }: { item: Item }) => <>{places(item).map(([label, url]) => <DropdownMenuItem key={label} onSelect={() => window.open(url, "_blank", "noreferrer")}>{label}</DropdownMenuItem>)}</>
export const Elsewhere = ({ item }: { item: Item }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild><Button size="sm" className="self-start"><Search />Başka yerde bul<ChevronDown /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="w-auto"><Links item={item} /></DropdownMenuContent>
  </DropdownMenu>
)

/** Seyrek kullanılan her şey: videoyu saklama, zincir, başka yerde bulma, arşivden çıkarma. */
export function MoreMenu({ item: i }: { item: Item }) {
  const { videos } = useArchive(), kept = videos.has(i.id)
  const canKeep = !kept && !i.gone && (i.platform === "x" || i.platform === "instagram") && (i.kind ? i.kind === "video" : i.platform === "instagram")
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="outline" size="icon-lg" aria-label="Diğer işlemler" title="Diğer işlemler"><MoreHorizontal className="size-5" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-60">
        {canKeep && <DropdownMenuItem onSelect={() => saveVideo(i)}><Video />Videoyu sakla</DropdownMenuItem>}
        {kept && <DropdownMenuItem onSelect={() => downloadVideo(i)}><Download />Videoyu bilgisayara indir</DropdownMenuItem>}
        {kept && <DropdownMenuItem onSelect={() => dropVideo(i)}><Trash2 />Saklanan videoyu sil</DropdownMenuItem>}
        {i.platform === "x" && !i.gone && !i.thread && <DropdownMenuItem onSelect={() => takeThread(i)}><ListTree />Devamı varsa al</DropdownMenuItem>}
        <DropdownMenuSub><DropdownMenuSubTrigger><Search />Başka yerde bul</DropdownMenuSubTrigger><DropdownMenuSubContent><Links item={i} /></DropdownMenuSubContent></DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => remove([i.id])}><ArchiveX />Arşivden çıkar</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
