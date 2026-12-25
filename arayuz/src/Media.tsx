import { useEffect, useState } from "react"
import { ListTree, ChevronDown, ChevronLeft, ChevronRight, Download, LoaderCircle, Search, Trash2, Video } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { load, now, set, title, useArchive, who, type Item } from "./archive"
import { Pic, VideoMark } from "./Pic"

/** Gönderinin resmi, varsa saklanan bütün büyük resimleri ya da saklanan videosu. */
export function Media({ item: i, className }: { item: Item; className?: string }) {
  const { videos } = useArchive(), kept = videos.has(i.id)
  const [urls, setUrls] = useState<{ id: string; pics: string[]; video: string }>({ id: "", pics: [], video: "" })
  const [at, setAt] = useState(0)
  useEffect(() => {
    let on = true, made: string[] = []
    const url = (b: Blob) => { const u = URL.createObjectURL(b); made.push(u); return u }
    setAt(0)
    Promise.all([DB.get("big", i.id), kept ? DB.get("video", i.id) : null]).then(([big, video]) => { if (on) setUrls({ id: i.id, pics: (big || []).map(url), video: video ? url(video) : "" }) })
    return () => { on = false; made.forEach(u => URL.revokeObjectURL(u)) }
  }, [i.id, kept])
  const mine = urls.id === i.id, n = mine ? urls.pics.length : 0
  if (mine && urls.video) return <video key={urls.video} src={urls.video} controls playsInline poster={urls.pics[0]} className={cn("size-full bg-black object-contain", className)} />
  if (!n) return <><Pic item={i} large className={className} /><VideoMark item={i} /></>
  return (
    <>
      <img src={urls.pics[Math.min(at, n - 1)]} alt="" className={cn("block size-full bg-muted object-cover", className)} />
      {n > 1 ? (
        <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-2 text-sm font-semibold">
          <Button size="icon-sm" variant="secondary" className="rounded-full shadow" aria-label="Önceki resim" disabled={!at} onClick={() => setAt(at - 1)}><ChevronLeft /></Button>
          <span className="rounded-full bg-black/65 px-2.5 py-1 text-white tabular-nums">{at + 1} / {n}</span>
          <Button size="icon-sm" variant="secondary" className="rounded-full shadow" aria-label="Sonraki resim" disabled={at >= n - 1} onClick={() => setAt(at + 1)}><ChevronRight /></Button>
        </div>
      ) : <VideoMark item={i} />}
    </>
  )
}

const working = new Set<string>()
export function VideoRow({ item: i }: { item: Item }) {
  const { videos } = useArchive()
  const [, redraw] = useState(0)
  const kept = videos.has(i.id)
  if (i.platform === "youtube" || i.platform === "web" || i.platform === "reddit" || (!kept && (i.gone || (i.kind ? i.kind !== "video" : i.platform === "x")))) return null
  async function save() {
    // İzin penceresi yalnızca doğrudan tıklamayla açılabilir.
    if (i.platform === "x" && !(await browser.permissions.request({ origins: ["https://cdn.syndication.twimg.com/*", "https://video.twimg.com/*", "https://api.x.com/*"] }))) return void toast("İzin verilmediği için video alınamadı.")
    working.add(i.id); redraw(n => n + 1)
    const r = await browser.runtime.sendMessage({ type: "saveVideo", id: i.id }).catch(() => null)
    working.delete(i.id)
    if (r?.ok) await load()
    toast(r?.ok ? "Video arşivinde. Gönderi silinse de kalacak." : r?.error || "Video alınamadı.")
    redraw(n => n + 1)
  }
  async function download() {
    const b: Blob | undefined = await DB.get("video", i.id)
    if (!b) return
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(b), download: `${who(i)} ${title(i)}`.replace(/[^\p{L}\p{N} .-]+/gu, "").trim().slice(0, 60) + ".mp4" })
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  }
  async function drop() { await DB.clear("video", i.id); const v = new Set(now().videos); v.delete(i.id); set({ videos: v }); toast("Saklanan video silindi. Gönderi arşivinde duruyor.") }
  if (kept) return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" onClick={download}><Download />Videoyu bilgisayara indir</Button>
      <Button variant="ghost" size="sm" onClick={drop}><Trash2 />Saklanan videoyu sil</Button>
    </div>
  )
  const on = working.has(i.id)
  return <Button variant="secondary" size="sm" className="self-start" disabled={on} onClick={save}>{on ? <LoaderCircle className="animate-spin" /> : <Video />}{on ? "Video alınıyor…" : "Videoyu sakla"}</Button>
}

const reading = new Set<string>()
const looksLong = (t: string) => /🧵|👇|⬇️|\b1\s?[/)]|\b(zincir|flood|thread)\b/i.test(t)
/** X'te birbirinin devamı olan gönderiler. */
export function Thread({ item: i }: { item: Item }) {
  const [, redraw] = useState(0)
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [i.id])
  if (i.platform !== "x") return null
  async function take() {
    // X'in yeni sitesi veriyi api.x.com adresinden alır.
    await browser.permissions.request({ origins: ["https://api.x.com/*"] }).catch(() => {})
    reading.add(i.id); redraw(n => n + 1)
    const r = await browser.runtime.sendMessage({ type: "takeThread", id: i.id }).catch(() => null)
    reading.delete(i.id)
    if (r?.n) await load()
    toast(r?.n > 1 ? `Zincirin ${r.n} gönderisi arşivinde.` : r?.n ? "Bu gönderinin devamı yok." : r?.error || "Zincir alınamadı.")
    redraw(n => n + 1)
  }
  const on = reading.has(i.id), n = i.thread?.length || 0
  if (n > 1) return (
    <div>
      <button type="button" aria-expanded={open} className="text-sm font-medium underline underline-offset-4 hover:no-underline" onClick={() => setOpen(!open)}>{open ? "Zinciri kapat" : `Zincirin tamamını oku (${n} gönderi)`}</button>
      {open && <ol className="mt-2 grid max-h-96 gap-3 overflow-y-auto border-l-2 pl-3.5 text-sm">{i.thread!.map(t => <li key={t.id} className="whitespace-pre-line [overflow-wrap:anywhere]">{t.text || "Yalnızca resim ya da video"}</li>)}</ol>}
    </div>
  )
  if (i.gone || i.thread) return null
  return <Button variant={i.chain || looksLong(i.text) ? "secondary" : "ghost"} size="sm" className="self-start" disabled={on} onClick={take}>{on ? <LoaderCircle className="animate-spin" /> : <ListTree />}{on ? "Zincir okunuyor…" : i.chain ? "Zincirin tamamını al" : "Devamı varsa al"}</Button>
}

const words = (i: Item, n: number) => i.text.replace(/https?:\/\/\S+|[#@][\p{L}\p{N}_.]+/gu, " ").split(/\s+/).filter(Boolean).slice(0, n).join(" ")
/** Silinen gönderinin kopyasını başka yerlerde arar. Yalnızca tıklanınca, yeni sekmede açılır. */
export function Elsewhere({ item: i, strong }: { item: Item; strong?: boolean }) {
  const text = words(i, 12), web = i.platform === "x" ? i.url.replace("https://x.com", "https://twitter.com") : i.url
  const to: [string, string][] = [["İnternet arşivindeki eski kopyasına bak", "https://web.archive.org/web/*/" + web]]
  if (i.platform === "youtube" && text) to.push(["Aynı videoyu YouTube’da ara", "https://www.youtube.com/results?search_query=" + encodeURIComponent(text)])
  if (i.platform === "x" && text) to.push(["Yazısını X’te ara", "https://x.com/search?f=live&q=" + encodeURIComponent(`"${words(i, 7)}"`)])
  if (text) to.push(["Google’da ara", "https://www.google.com/search?q=" + encodeURIComponent(i.platform === "youtube" ? `${text} ${i.author}` : text)], ["Google Görseller’de ara", "https://www.google.com/search?udm=2&q=" + encodeURIComponent(text)])
  if (i.author && (i.platform === "x" || i.platform === "instagram")) to.push([`@${i.author} hesabına git`, (i.platform === "x" ? "https://x.com/" : "https://www.instagram.com/") + i.author])
  if (i.author && i.platform === "reddit") to.push([`${i.author} topluluğuna git`, "https://www.reddit.com/" + i.author.replace(/^u\//, "user/")])
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button size="sm" variant={strong ? "default" : "outline"} className="self-start"><Search />Başka yerde bul<ChevronDown /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-auto">{to.map(([label, url]) => <DropdownMenuItem key={label} onSelect={() => window.open(url, "_blank", "noreferrer")}>{label}</DropdownMenuItem>)}</DropdownMenuContent>
    </DropdownMenu>
  )
}
