import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { autoDays, day, loadSaved, num, saveSettings, set, useArchive } from "./archive"
import { go } from "./shared"

const WATCH_HOSTS = ["https://publish.twitter.com/*", "https://publish.x.com/*", "https://pbs.twimg.com/*", "https://i.ytimg.com/*"]
export function SettingsDialog() {
  const { panel } = useArchive()
  return (
    <Dialog open={panel === "settings"} onOpenChange={o => set({ panel: o ? "settings" : null })}>
      <DialogContent className="max-h-[calc(100vh-3rem)] overflow-y-auto sm:max-w-xl"><Body /></DialogContent>
    </Dialog>
  )
}
function Body() {
  const { settings: s, saved, items } = useArchive()
  const [busy, setBusy] = useState(false)
  const checked = items.filter(i => i.checked).length, gone = items.filter(i => i.gone).length
  async function save() {
    setBusy(true)
    await browser.runtime.sendMessage({ type: "backupNow" })
    await loadSaved()
    setBusy(false)
  }
  // İzin penceresi yalnızca doğrudan tıklamayla açılabildiği için ilk iş izin istemektir.
  async function turnBackup(on: boolean) {
    if (on && !(await browser.permissions.request({ permissions: ["downloads"] }))) return void toast("İzin verilmediği için otomatik yedek açılmadı.")
    await saveSettings({ backupOn: on })
    if (on) await save()
  }
  async function turnWatch(on: boolean) {
    if (on && !(await browser.permissions.request({ origins: WATCH_HOSTS }))) return void toast("İzin verilmediği için silinenler izlenmeyecek.")
    await saveSettings({ watchOn: on })
    if (on) browser.runtime.sendMessage({ type: "keep" })
  }
  return (
    <>
      <DialogHeader><DialogTitle className="text-xl">Ayarlar</DialogTitle><DialogDescription>Burada açtıkların kendiliğinden çalışır, senin bir şey yapman gerekmez.</DialogDescription></DialogHeader>
      <div className="divide-y [&>*]:py-4 [&>*:last-child]:pb-0">
        <Line id="backupOn" title="Otomatik yedek" text="Haftada bir, İndirilenler klasörünün içindeki Arsivim klasörüne bir yedek dosyası bırakır. Son dört yedek saklanır."
          control={<Switch id="backupOn" checked={!!s.backupOn} disabled={busy} onCheckedChange={turnBackup} />}>
          {s.backupOn && <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <span id="backupState" className={saved?.error ? "font-medium text-destructive" : "font-medium"}>{busy ? "Yedek alınıyor…" : saved?.error ? `Son yedek alınamadı: ${saved.error}` : saved?.last ? `Son yedek: ${day(saved.last)}, ${num(saved.count || 0)} gönderi.` : "Henüz yedek alınmadı."}</span>
            <Button size="sm" variant="secondary" disabled={busy} onClick={save}>Şimdi yedekle</Button>
          </div>}
        </Line>
        <Line id="autoDays" title="Yeni beğenileri kendiliğinden al" text="Arşivim’i açtığında son bakışın üstünden bu kadar gün geçtiyse, daha önce sonuna kadar taradığın sayfaların yenilerine bakar. O sırada birkaç dakikalığına bir tarama sekmesi öne gelir."
          control={
            <Select value={String(autoDays(s))} onValueChange={v => saveSettings({ autoDays: +v })}>
              <SelectTrigger id="autoDays" className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent align="end"><SelectItem value="1">Her gün</SelectItem><SelectItem value="3">3 günde bir</SelectItem><SelectItem value="7">Haftada bir</SelectItem><SelectItem value="0">Kapalı</SelectItem></SelectContent>
            </Select>} />
        <Line id="watchOn" title="Silinen gönderileri işaretle" text="Firefox açıkken arka planda yavaşça her gönderinin hâlâ yerinde olup olmadığına bakar. X ve YouTube resimlerinin küçük bir kopyasını da saklar ki gönderi silinirse resmi kalsın. Videoların kendisi saklanmaz."
          control={<Switch id="watchOn" checked={!!s.watchOn} onCheckedChange={turnWatch} />}>
          {s.watchOn && <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <span id="watchState" className="font-medium">{!checked ? "Denetim birazdan başlayacak." : <>{num(checked)} / {num(items.length)} gönderiye bakıldı, {gone ? `${num(gone)} tanesi artık görünmüyor.` : "hepsi yerinde."}</>}</span>
            {gone > 0 && <Button size="sm" variant="secondary" onClick={() => { set({ panel: null }); go({ kind: "gone" }) }}>Göster</Button>}
          </div>}
        </Line>
      </div>
    </>
  )
}
const Line = ({ id, title, text, control, children }: { id: string; title: string; text: string; control: React.ReactNode; children?: React.ReactNode }) => (
  <section>
    <div className="flex items-start gap-5"><div className="flex-1"><label htmlFor={id} className="font-semibold">{title}</label><p className="mt-0.5 text-sm text-muted-foreground">{text}</p></div>{control}</div>
    {children}
  </section>
)
