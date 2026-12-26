import { Fragment, useRef, useState } from "react"
import { CircleAlert, CircleCheck, CircleDashed, CirclePause, Clock, ExternalLink, FileDown, LoaderCircle, MoreHorizontal, RotateCcw } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { backup, day, importFile, load, loadReading, num, PLATFORMS, saveSettings, set, useArchive, type Live, type Platform, type Scan, type Settings, type Source } from "./archive"

const time = (ms: number) => new Date(ms).toLocaleTimeString("tr", { hour: "2-digit", minute: "2-digit" })
export const allLabel = (s: Settings, key: string) => { const x = allSources(s).find(x => x.key === key); return x ? `${PLATFORMS[x.platform]}, ${x.label}` : "" }
export function liveText(l: Live) {
  if (l.state === "wait") return "Sırada bekliyor."
  if (l.state === "login") return "Site giriş yapmanı bekliyor."
  const n = l.key === "yt-lists" ? `${num(l.found || 0)} liste bulundu.` : `${num(l.found || 0)} gönderi görüldü, ${num(l.added || 0)} yeni.`
  if (l.state === "hidden") return `Duraklatıldı, çünkü tarama sekmesi arkada kaldı. ${n}`
  if (l.state === "limited") return `Site ara istedi, ${time(l.until!)} gibi kendiliğinden sürecek. ${n}`
  return `Taranıyor. ${n}`
}
/** "bugün 14.20", "dün", "5 gün önce", "3 Mart 2026" */
export function ago(ms: number) {
  const mid = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const n = Math.round((mid(new Date()) - mid(new Date(ms))) / 864e5)
  return n <= 0 ? `bugün ${time(ms)}` : n === 1 ? "dün" : n < 30 ? `${n} gün önce` : day(ms)
}
type Tone = "done" | "half" | "none" | "live" | "wait"
const HALF: Record<string, string> = {
  stopped: "Yarıda durduruldu.", left: "Sayfadan ayrılınca yarıda kaldı.", stuck: "Sayfa yüklenmeyi bıraktı.", blocked: "Site yarıda kesti. Birkaç saat sonra yeniden dene.",
  error: "Bir sorun çıktı.", empty: "Hiçbir şey bulunamadı. Bu siteye giriş yaptığından emin ol.", end: "Sona kadar gidilmedi.", caughtup: "Sona kadar gidilmedi.",
}
function status(src: Source, r: Scan | undefined, l: Live | undefined): { tone: Tone; tag: string; text: string } {
  if (l) return l.state === "wait" ? { tone: "wait", tag: "Sırada", text: "Öndeki sayfa bitince başlayacak." }
    : { tone: l.state === "run" ? "live" : "half", tag: l.state === "run" ? "Taranıyor" : l.state === "login" ? "Giriş gerekli" : l.state === "limited" ? "Ara verdi" : "Duraklatıldı", text: liveText(l).replace(/^Taranıyor\. /, "") }
  if (!r) return { tone: "none", tag: src.by ? "İsteğe bağlı" : "Alınmadı", text: src.finder ? "Kendi açtığın listeleri bulur, sonra hepsini sırayla alır." : src.by ? `${src.by} kanalının listesi. İstersen alabilirsin.` : "Bu sayfaya henüz bakılmadı." }
  const bad = !["end", "caughtup"].includes(r.reason), seen = `Son bakış ${ago(r.last)}`
  if (!r.fullDone && !r.found && !["stopped", "left"].includes(r.reason)) return { tone: "half", tag: "Alınamadı", text: `${HALF[["error", "blocked"].includes(r.reason) ? r.reason : "empty"]} ${seen}.` }
  if (!r.fullDone) return { tone: "half", tag: "Yarım", text: `${HALF[r.reason]} ${r.found ? `${num(r.found)} gönderi alındı, daha eskileri eksik olabilir. ` : ""}${seen}.` }
  if (bad) return { tone: "half", tag: "Yenileri eksik", text: `Eskileri tamam, yenilere bakılırken: ${HALF[r.reason].toLocaleLowerCase("tr")} ${seen}.` }
  if (src.finder) return { tone: "done", tag: "Tamam", text: `${num(r.found)} liste bulundu. ${seen}.` }
  return { tone: "done", tag: "Tamam", text: `${seen}, ${r.added ? `${num(r.added)} yeni gönderi geldi` : "yeni gönderi yoktu"}.` }
}
const ICON = { done: CircleCheck, half: CircleAlert, none: CircleDashed, live: LoaderCircle, wait: Clock }
const INK: Record<Tone, string> = { done: "text-ok", half: "text-warn", none: "text-muted-foreground", live: "text-foreground", wait: "text-muted-foreground" }
const BAR: Record<Tone, string> = { done: "bg-ok", half: "bg-warn", none: "bg-input", live: "animate-pulse bg-foreground", wait: "bg-muted-foreground/60" }

const REDDIT = ["https://www.reddit.com/*", "https://*.redd.it/*", "https://*.redditmedia.com/*"]
const cleanUser = (v: string) => {
  v = v.trim().replace(/^https?:\/\/[^/]+\//, "").replace(/^@/, "").replace(/[/?].*$/, "")
  return /^[\w.]{1,30}$/.test(v) ? v : ""
}

/** Düğmeden doğrudan çağrılmalı: izin penceresi yalnızca tıklamayla açılır, bu yüzden hepsi bir kerede istenir. */
export async function startScan(list: Source[], igUser = "", mode?: "full") {
  // X yeni sitesinde veriyi bu adresten alır. İzin verilmezse sayfada görünen kısım okunur.
  const ask = [...(list.some(x => x.platform === "x") ? ["https://api.x.com/*"] : []), ...(list.some(x => x.platform === "reddit") ? REDDIT : [])]
  if (ask.length) await browser.permissions.request({ origins: ask }).catch(() => {})
  if (ask.includes(REDDIT[0]) && !(await browser.permissions.contains({ origins: [REDDIT[0]] }))) {
    toast("Reddit’e izin verilmediği için Reddit sayfaları alınmayacak.")
    list = list.filter(x => x.platform !== "reddit")
    if (!list.length) return
  }
  if (igUser) await saveSettings({ igUser })
  await browser.runtime.sendMessage({ type: "start", keys: list.map(x => x.key), mode })
}

export function ScanDialog() {
  const s = useArchive()
  return (
    <Dialog open={s.panel === "scan"} onOpenChange={o => set({ panel: o ? "scan" : null })}>
      <DialogContent className="flex max-h-[calc(100vh-3rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(1080px,calc(100vw-3rem))]"><ScanBody /></DialogContent>
    </Dialog>
  )
}

function ScanBody() {
  const s = useArchive()
  const user = useRef<HTMLInputElement>(null), list = useRef<HTMLInputElement>(null), file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean; at?: number }>({ text: "" }), busy = msg.at !== undefined, [over, setOver] = useState(false)

  const all = allSources(s.settings), byKey = new Map(s.live.map(l => [l.key, l]))
  const rows = all.map(src => ({ src, ...status(src, s.scans[src.key], byKey.get(src.key)) }))
  const main = rows.filter(r => !r.src.by), done = main.filter(r => r.tone === "done").length, todo = main.length - done
  const active = s.live.find(l => l.state !== "wait")
  const counts = new Map<string, number>()
  for (const i of s.items) for (const l of i.lists) counts.set(i.platform + l, (counts.get(i.platform + l) || 0) + 1)
  // YouTube'un kaydedilenleri birçok listeden gelir: her listenin kendi sayısı taramadan bilinir.
  const count = ({ key, platform, list }: Source) => (key === "yt-lists" ? 0 : platform === "youtube" && list === "saved" ? s.scans[key]?.total : counts.get(platform + list)) || 0

  // YouTube'da "Kaydet" ile saklananlar tek satırda toplanır: Daha sonra izle ve oynatma listeleri.
  const kept = main.filter(r => r.src.platform === "youtube" && r.src.list === "saved"), keptDone = kept.filter(r => r.tone === "done").length
  const group: { tone: Tone; tag: string } = kept.some(r => r.tone === "live") ? { tone: "live", tag: "Taranıyor" } : kept.some(r => r.tone === "wait") ? { tone: "wait", tag: "Sırada" }
    : keptDone === kept.length ? { tone: "done", tag: "Tamam" } : kept.every(r => r.tone === "none") ? { tone: "none", tag: "Alınmadı" } : { tone: "half", tag: `${keptDone} / ${kept.length} tamam` }

  async function run(list: Source[], mode?: "full") {
    const igUser = cleanUser(user.current!.value)
    if (list.some(x => x.needs) && !igUser) {
      user.current!.setCustomValidity("Önce Instagram kullanıcı adını yaz.")
      user.current!.focus()
      return user.current!.reportValidity()
    }
    await startScan(list, igUser, mode)
  }
  async function addList(e: React.FormEvent) {
    e.preventDefault()
    const el = list.current!, id = el.value.match(/[?&]list=([\w-]+)/)?.[1]
    if (!id) { el.setCustomValidity('İçinde "list=" geçen bir YouTube adresi yapıştır.'); return el.reportValidity() }
    if (!all.some(x => x.playlist === id)) await saveSettings({ playlists: [...s.settings.playlists, { id, name: "Oynatma listesi " + (s.settings.playlists.length + 1) }] })
    el.value = ""
  }
  async function add(files: File[]) {
    if (!files.length || busy) return
    const lines: string[] = []
    let bad = false
    for (const f of files) {
      const n = files.length > 1 ? `${files.indexOf(f) + 1}. dosya` : "Dosya"
      setMsg({ text: `${n} okunuyor. Büyükse birkaç dakika sürebilir, pencereyi kapatma.`, at: 0 })
      try { lines.push(await importFile(f, at => setMsg({ text: `${n} arşivine ekleniyor.`, at }))) } catch (e) {
        console.error(e)
        bad = true
        lines.push(`${f.name} eklenemedi. ${e instanceof SyntaxError ? "Dosya bozuk ya da beklenen türde değil." : (e as Error).message}`)
      }
    }
    setMsg({ text: "Gönderiler düzenleniyor.", at: 1 })
    await load()
    setMsg({ text: lines.join(" "), bad })
    browser.runtime.sendMessage({ type: "details" })
    loadReading()
  }
  return (
    <>
      <div className="grid gap-4 border-b px-6 pt-6 pb-5">
      <DialogHeader className="pr-8">
        <DialogTitle className="text-xl">{!done && !s.live.length ? "Gönderilerini al" : todo ? `${main.length} sayfanın ${num(done)} tanesi tamam` : "Bütün sayfalar tamam"}</DialogTitle>
        <DialogDescription>Sayfalar tek bir sekmede sırayla açılır ve kendiliğinden kayar. Bitene kadar o sekmeyi önde tut. Sitelere giriş yapmış olman gerekir.</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div aria-hidden className="flex h-2 min-w-48 flex-1 gap-1">{main.map(r => <span key={r.src.key} title={`${PLATFORMS[r.src.platform]}, ${r.src.label}: ${r.tag}`} className={cn("h-full min-w-1 flex-1 rounded-full", BAR[r.tone])} />)}</div>
        {s.live.length ? (
          <span className="flex gap-2">
            <Button variant="outline" onClick={() => browser.runtime.sendMessage({ type: "stopScan" })}>Taramayı durdur</Button>
            <Button onClick={() => browser.runtime.sendMessage({ type: "showScan" })}>Tarama sekmesine git</Button>
          </span>
        ) : <Button data-all onClick={() => run(main.map(r => r.src))}>{done ? "Hepsini güncelle" : "Hepsini al"}</Button>}
      </div>
      {active && active.state !== "run" && <p role="status" className="flex items-center gap-2.5 rounded-xl bg-secondary px-4 py-3 text-sm"><CirclePause className="size-4.5 shrink-0 text-warn" aria-hidden />{active.state === "hidden" ? "Tarama, sekmesi önde değilken ilerlemez. Sürmesi için “Tarama sekmesine git”e bas." : liveText(active)}</p>}
      <div id="importMsg" role="status" className={cn("rounded-xl bg-secondary px-4 py-3 text-sm font-medium empty:hidden", msg.bad && "text-destructive")}>{msg.text && <>{msg.text}
        {busy && <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-accent"><div className={cn("h-full rounded-full bg-primary transition-[width]", !msg.at && "w-1/4 animate-pulse")} style={msg.at ? { width: `${Math.round(msg.at * 100)}%` } : undefined} /></div>}</>}
      </div>
      </div>
      <div className="grid min-h-0 gap-6 overflow-y-auto px-6 py-5">
      <div className="grid items-start gap-x-6 gap-y-6 md:grid-cols-2 md:grid-rows-[auto_auto_1fr]">
      {(["instagram", "x", "reddit", "youtube"] as Platform[]).map(p => {
        const mine = rows.filter(r => r.src.platform === p), f = s.scans["file-" + p]
        return (
          <section key={p} aria-label={PLATFORMS[p]} className={cn("min-w-0", p === "youtube" && "md:col-start-2 md:row-span-3 md:row-start-1")}>
            <h3 className="mb-2 flex items-baseline justify-between font-semibold">{PLATFORMS[p]}<span className="text-[13px] font-medium text-muted-foreground">{mine.filter(r => !r.src.by && r.tone === "done").length} / {mine.filter(r => !r.src.by).length} tamam</span></h3>
            <ul className="divide-y rounded-xl border">
              {mine.map(({ src, tone, tag, text }) => {
                const r = s.scans[src.key], n = count(src), sub = p === "youtube" && src.list === "saved"
                return (<Fragment key={src.key}>
                  {src.key === "yt-saved" && (
                    <Row id="yt-all" tone={group.tone} tag={group.tag} label="Kaydedilenler" text="“Kaydet” ile sakladığın videolar: Daha sonra izle ve oynatma listelerin." n={counts.get("youtubesaved") || 0}>
                      {group.tone !== "live" && group.tone !== "wait" && <Button size="sm" data-main variant="outline" onClick={() => run([...kept.filter(x => !x.src.key.startsWith("yt-pl-")), ...kept.filter(x => x.src.key.startsWith("yt-pl-"))].map(x => x.src))}>{keptDone ? "Yenileri al" : "Al"}</Button>}
                    </Row>
                  )}
                  <Row sub={sub} id={src.key} tone={tone} tag={tag} label={src.label} text={text} n={n}>
                    {tone === "live" || tone === "wait" || byKey.has(src.key) ? null : <>
                      <Button size="sm" data-main variant="outline" onClick={() => run([src])}>{src.finder ? (r ? "Yeniden bul" : "Listelerimi bul") : r?.fullDone ? "Yenileri al" : r ? "Yeniden dene" : "Al"}</Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label={src.label + " için diğer seçenekler"}><MoreHorizontal /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {r?.fullDone && !src.finder && <DropdownMenuItem onSelect={() => run([src], "full")}><RotateCcw />Baştan sona yeniden tara</DropdownMenuItem>}
                          <DropdownMenuItem onSelect={() => open(src.url(s.settings), "_blank", "noreferrer")} disabled={!!src.needs && !s.settings.igUser}><ExternalLink />Sayfayı kendim göreyim</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>}
                  </Row>
                </Fragment>                )
              })}
              {p !== "youtube" && (
                <Row id={"file-" + p} tone={f ? "done" : "none"} tag={f ? "Eklendi" : "İsteğe bağlı"} label="En eskiler, arşiv dosyasından" n={f?.found || 0}
                  text={f ? `Son dosya ${ago(f.last)} eklendi.` : p === "x" ? "X, sayfasında en eski beğenilerini göstermez. Onlar X’ten indirdiğin dosyayla gelir." : p === "reddit" ? "Reddit yalnızca son 1.000 kaydı gösterir. Daha eskileri Reddit’ten indirdiğin dosyayla gelir." : "Sayfada görünmeyen eski beğenilerin varsa Instagram’dan indirdiğin dosyayla gelir."}>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => file.current!.click()}><FileDown />Dosya seç</Button>
                </Row>
              )}
            </ul>
            {p === "instagram" && (
              <label className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm font-medium">Instagram kullanıcı adın
                <Input ref={user} id="igUser" className="w-56" defaultValue={s.settings.igUser} autoComplete="off" spellCheck={false} placeholder="kullaniciadi" onInput={e => e.currentTarget.setCustomValidity("")} onBlur={e => saveSettings({ igUser: (e.currentTarget.value = cleanUser(e.currentTarget.value)) })} />
              </label>
            )}
            {p === "youtube" && (
              <form onSubmit={addList} className="mt-3 flex flex-wrap items-center gap-2">
                <label className="w-full text-sm font-medium" htmlFor="plUrl">Burada görünmeyen bir oynatma listesi ekle</label>
                <Input ref={list} id="plUrl" className="min-w-40 flex-1" placeholder="Adresini yapıştır" onInput={e => e.currentTarget.setCustomValidity("")} /><Button variant="secondary">Ekle</Button>
              </form>
            )}
          </section>
        )
      })}
      </div>
      <div className="grid gap-6 border-t pt-5 lg:grid-cols-2">
      <section>
        <h3 className="font-semibold">Dosyadan ekle</h3>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">X’ten, Instagram’dan ya da Reddit’ten indirdiğin arşivi veya daha önce aldığın yedeği seç. Zip dosyasını açma.</p>
        <div onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]) }} className={cn("flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-input p-4 text-sm text-muted-foreground", over && "border-primary bg-accent")}>
          <Button variant="secondary" disabled={busy} onClick={() => file.current!.click()}>Dosya seç</Button>ya da dosyayı buraya bırak
          <input ref={file} id="file" type="file" accept=".zip,.json,.js,.html,.csv" multiple hidden onChange={async e => { const el = e.currentTarget; await add([...el.files!]); el.value = "" }} />
        </div>
      </section>
      <section>
        <h3 className="font-semibold">Yedek</h3><p className="mt-1 mb-3 text-sm text-muted-foreground">Gönderilerini, notlarını ve kategorilerini içerir, resimleri içermez. Resimleri de yedeklemek için Ayarlar’daki “Otomatik yedek”i aç. Geri yüklemek için dosyaları “Dosya seç” ile ekle.</p>
        <Button variant="secondary" onClick={backup}>Yedek indir</Button>
      </section>
      </div>
      </div>
    </>
  )
}

function Row({ sub, id, tone, tag, label, text, n, children }: { sub?: boolean; id: string; tone: Tone; tag: string; label: string; text: string; n: number; children: React.ReactNode }) {
  const Icon = ICON[tone]
  return (
    <li data-src={id} data-tone={tone} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5", sub && "bg-muted/50 pl-9")}>
      <Icon className={cn("size-5.5 shrink-0", INK[tone], tone === "live" && "animate-spin")} aria-hidden />
      <div className={cn("flex-1", sub ? "min-w-36" : "min-w-40")}>
        <p className="flex flex-wrap items-baseline gap-x-2.5"><span className="font-semibold [overflow-wrap:anywhere]">{label}</span><span className={cn("text-[13px] font-semibold", INK[tone])}>{tag}</span></p>
        <p className="text-[13px] text-muted-foreground">{text}</p>
      </div>
      {n > 0 && <p className="text-right text-[13px] text-muted-foreground tabular-nums"><b className="block text-[15px] font-semibold text-foreground">{num(n)}</b>gönderi</p>}
      <div className="flex items-center gap-1">{children}</div>
    </li>
  )
}
