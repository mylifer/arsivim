import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { backup, day, importFile, load, loadReading, num, PLATFORMS, saveSettings, set, useArchive, type Source } from "./archive"

const REASON: Record<string, string> = { end: "sayfanın sonuna kadar gidildi", caughtup: "yeniler alındı", stopped: "yarıda kaldı", left: "yarıda kaldı", stuck: "yarıda kaldı", blocked: "site yarıda kesti", error: "hata oldu", empty: "gönderi bulunamadı" }
const cleanUser = (v: string) => {
  v = v.trim().replace(/^https?:\/\/[^/]+\//, "").replace(/^@/, "").replace(/[/?].*$/, "")
  return /^[\w.]{1,30}$/.test(v) ? v : ""
}

export function ScanDialog() {
  const s = useArchive()
  return (
    <Dialog open={s.panel === "scan"} onOpenChange={o => set({ panel: o ? "scan" : null })}>
      <DialogContent className="max-h-[calc(100vh-3rem)] gap-6 overflow-y-auto sm:max-w-2xl"><ScanBody /></DialogContent>
    </Dialog>
  )
}

function ScanBody() {
  const s = useArchive()
  const user = useRef<HTMLInputElement>(null), list = useRef<HTMLInputElement>(null), file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState({ text: "", bad: false }), [over, setOver] = useState(false)

  async function scan(src: Source, mode: "full" | "new") {
    // X yeni sitesinde veriyi bu adresten alır. İzin verilmezse sayfada görünen kısım okunur.
    if (src.platform === "x") await browser.permissions.request({ origins: ["https://api.x.com/*"] }).catch(() => {})
    if (src.needs) {
      const u = cleanUser(user.current!.value)
      await saveSettings({ igUser: u })
      if (!u) {
        user.current!.setCustomValidity("Önce Instagram kullanıcı adını yaz.")
        user.current!.focus()
        return user.current!.reportValidity()
      }
    }
    await browser.runtime.sendMessage({ type: "start", key: src.key, mode })
  }
  async function addList(e: React.FormEvent) {
    e.preventDefault()
    const el = list.current!, id = el.value.match(/[?&]list=([\w-]+)/)?.[1]
    if (!id) { el.setCustomValidity('İçinde "list=" geçen bir YouTube adresi yapıştır.'); return el.reportValidity() }
    if (!allSources(s.settings).some(x => x.playlist === id)) await saveSettings({ playlists: [...s.settings.playlists, { id, name: "Oynatma listesi " + (s.settings.playlists.length + 1) }] })
    el.value = ""
  }
  async function add(files: File[]) {
    const lines: string[] = []
    let bad = false
    for (const f of files) {
      setMsg({ text: `${f.name} okunuyor…`, bad: false })
      try { lines.push(await importFile(f)) } catch (e) {
        console.error(e)
        bad = true
        lines.push(`${f.name} eklenemedi. ${e instanceof SyntaxError ? "Dosya bozuk ya da beklenen türde değil." : (e as Error).message}`)
      }
    }
    setMsg({ text: lines.join(" "), bad })
    await load()
    browser.runtime.sendMessage({ type: "details" })
    loadReading()
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl">Yenileri al</DialogTitle>
        <DialogDescription>Sayfa yeni sekmede açılır ve kendiliğinden kayar. Bitene kadar o sekmeyi açık ve görünür tut. O sitede giriş yapmış olman gerekir.</DialogDescription>
      </DialogHeader>
      <div>
        <ul className="divide-y rounded-xl border">
          {allSources(s.settings).map(src => {
            const r = s.scans[src.key]
            return (
              <li key={src.key} data-src={src.key} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <div className="min-w-48 flex-1">
                  <p className="font-semibold">{PLATFORMS[src.platform]}: {src.label}</p>
                  <p className="text-[13px] text-muted-foreground">{r ? `Son tarama ${day(r.last)}, ${REASON[r.reason]}. ${num(r.found)} görüldü, ${num(r.added)} yeni.` : "Henüz taranmadı"}</p>
                </div>
                {r?.fullDone && <Button variant="ghost" size="sm" onClick={() => scan(src, "full")}>Baştan sona tara</Button>}
                <Button size="sm" data-main onClick={() => scan(src, r?.fullDone ? "new" : "full")}>{r?.fullDone ? "Yenileri al" : "Hepsini tara"}</Button>
              </li>
            )
          })}
        </ul>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="grid content-start gap-1.5 text-sm font-medium">Instagram kullanıcı adın
            <Input ref={user} id="igUser" defaultValue={s.settings.igUser} autoComplete="off" spellCheck={false} placeholder="kullaniciadi" onInput={e => e.currentTarget.setCustomValidity("")} onBlur={e => saveSettings({ igUser: (e.currentTarget.value = cleanUser(e.currentTarget.value)) })} />
          </label>
          <form onSubmit={addList}>
            <label className="grid gap-1.5 text-sm font-medium" htmlFor="plUrl">YouTube oynatma listesi ekle</label>
            <div className="mt-1.5 flex gap-2"><Input ref={list} id="plUrl" placeholder="Listenin adresini yapıştır" onInput={e => e.currentTarget.setCustomValidity("")} /><Button variant="secondary">Ekle</Button></div>
          </form>
        </div>
      </div>
      <section>
        <h3 className="font-semibold">En eskiler için: indirdiğin dosyayı ekle</h3>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">X, sayfasında beğenilerin yalnızca bir kısmını gösterir. Daha eskileri X’ten ve Instagram’dan indirdiğin arşiv dosyasıyla gelir. Zip dosyasını açmadan seç.</p>
        <div onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]) }} className={cn("flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-input p-4 text-sm text-muted-foreground", over && "border-primary bg-accent")}>
          <Button variant="secondary" onClick={() => file.current!.click()}>Dosya seç</Button>ya da dosyayı buraya bırak
          <input ref={file} id="file" type="file" accept=".zip,.json,.js,.html" multiple hidden onChange={async e => { const el = e.currentTarget; await add([...el.files!]); el.value = "" }} />
        </div>
        <p id="importMsg" role="status" className={cn("mt-2 text-sm font-medium empty:hidden", msg.bad && "text-destructive")}>{msg.text}</p>
      </section>
      <section className="flex flex-wrap items-center gap-3">
        <div className="min-w-64 flex-1"><h3 className="font-semibold">Yedek</h3><p className="mt-1 text-sm text-muted-foreground">Gönderilerini, notlarını ve kategorilerini içerir, küçük resimleri içermez. Geri yüklemek için aynı dosyayı yukarıdan seç.</p></div>
        <Button variant="secondary" onClick={backup}>Yedek indir</Button>
      </section>
    </>
  )
}
