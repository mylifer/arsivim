import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { autoDays, datesText, day, dropMind, fillText, loadSaved, mindText, num, saveSettings, set, turnDates, turnFill, turnLinks, linksText, turnMind, turnEyes, eyesText, turnShow, connectCloud, syncCloud, leaveCloud, cloudText, useArchive } from "./archive"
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
  const { settings: s, saved, items, videos, fill, dates, links, mind, eyes, cloud } = useArchive()
  const [big, setBig] = useState({ n: 0, gb: 0 })
  const measure = async () => setBig({ n: (await DB.keys("big")).length, gb: ((await navigator.storage.estimate()).usage || 0) / 1e9 })
  useEffect(() => { measure(); const t = setInterval(measure, 5000); return () => clearInterval(t) }, [])
  const [busy, setBusy] = useState(false)
  const [part, setPart] = useState<{ n: number; total: number } | null>(null)
  // Süren bir yedek, pencere kapatılıp açılsa da görünür.
  useEffect(() => {
    let was = false
    const look = async () => { const r = await browser.runtime.sendMessage({ type: "backup?" }).catch(() => null); setBusy(!!r?.busy); setPart(r?.part || null); if (was && !r?.busy) loadSaved(); was = !!r?.busy }
    look()
    const t = setInterval(look, 1000)
    return () => clearInterval(t)
  }, [])
  const checked = items.filter(i => i.checked).length, gone = items.filter(i => i.gone).length
  async function save(type = "backupNow") {
    setBusy(true)
    await browser.runtime.sendMessage({ type })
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
  async function turnBig(v: string) {
    if (v !== "off" && !(await browser.permissions.request({ origins: [...WATCH_HOSTS, "https://cdn.syndication.twimg.com/*", "https://video.twimg.com/*"] }))) return void toast("İzin verilmediği için büyük resimler saklanmayacak.")
    await saveSettings({ bigPics: v as "off" })
    if (v !== "off") browser.runtime.sendMessage({ type: "keepMedia" })
  }
  async function turnVideo(on: boolean) {
    if (on && !(await browser.permissions.request({ origins: ["https://cdn.syndication.twimg.com/*", "https://video.twimg.com/*"] }))) return void toast("İzin verilmediği için videolar kendiliğinden saklanmayacak.")
    await saveSettings({ favVideo: on })
    if (on) browser.runtime.sendMessage({ type: "keepMedia" })
  }
  const looked = items.filter(i => i.eyesAt).length
  const seen = items.filter(i => i.picRead).length, found = items.filter(i => i.picText).length
  async function turnRead(on: boolean) {
    // X resimleri siteden okunur; izin verilmezse yalnızca arşivde saklananlar okunur.
    if (on) await browser.permissions.request({ origins: ["https://pbs.twimg.com/*"] }).catch(() => {})
    await saveSettings({ readPics: on })
    if (on) browser.runtime.sendMessage({ type: "readPics" })
  }
  async function dropBig() {
    if (!confirm(`Saklanan büyük resimler silinsin mi? Gönderilerin ve küçük resimleri kalır.`)) return
    await saveSettings({ bigPics: "off" })
    await browser.runtime.sendMessage({ type: "dropBig" })
    measure()
  }
  return (
    <>
      <DialogHeader><DialogTitle className="text-xl">Ayarlar</DialogTitle><DialogDescription>Burada açtıkların kendiliğinden çalışır, senin bir şey yapman gerekmez.</DialogDescription></DialogHeader>
      <div className="divide-y [&>*]:py-4 [&>*:last-child]:pb-0">
        {cloud.ready && <Line id="cloudOn" title="Google Drive ile eşitle" text="Gönderilerin, ayarların, taramaların, resimlerin ve yapay zekânın öğrendikleri Drive’ındaki “Arşivim” klasöründe durur. Başka bir bilgisayarda da bağlanınca hepsi oraya iner, sonra iki bilgisayar birbirini günceller. Arşivim, Drive’ındaki öteki dosyaları göremez."
          control={cloud.on ? <span /> : <Button id="cloudOn" size="sm" onClick={connectCloud}>Bağlan</Button>}>
          {cloud.on && <div className="mt-2 grid gap-2 text-sm">
            {cloud.email && <p className="text-muted-foreground">Bağlı hesap: {cloud.email}</p>}
            <p id="cloudState" className={cloud.error ? "font-medium text-destructive" : "font-medium"}>{cloudText(cloud)}</p>
            <div className="flex flex-wrap gap-2">
              {cloud.error === "giris" ? <Button size="sm" onClick={connectCloud}>Yeniden bağlan</Button> : <Button size="sm" variant="secondary" disabled={cloud.busy} onClick={syncCloud}>Şimdi eşitle</Button>}
              <Button size="sm" variant="ghost" onClick={leaveCloud}>Bağlantıyı kes</Button>
            </div>
          </div>}
        </Line>}
        <Line id="backupOn" title="Otomatik yedek" text="Haftada bir, İndirilenler klasörünün içindeki Arsivim klasörüne bir yedek dosyası bırakır. Son dört yedek saklanır."
          control={<Switch id="backupOn" checked={!!s.backupOn} disabled={busy} onCheckedChange={turnBackup} />}>
          {s.backupOn && <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <span id="backupState" className={saved?.error ? "font-medium text-destructive" : "font-medium"}>{busy ? "Yedek alınıyor…" : saved?.error ? `Son yedek alınamadı: ${saved.error}` : saved?.last ? `Son yedek: ${day(saved.last)}, ${num(saved.count || 0)} gönderi.` : "Henüz yedek alınmadı."}</span>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => save()}>Şimdi yedekle</Button>
          </div>}
          {s.backupOn && <div className="mt-3 flex items-start gap-5 rounded-xl bg-secondary p-3.5">
            <div className="flex-1 text-sm"><label htmlFor="backupMedia" className="font-semibold">Resimleri ve videoları da yedekle</label>
              <p className="mt-0.5 text-muted-foreground">Arşivinde duran bütün resimler ve sakladığın videolar aynı klasöre ayrı dosyalar olarak yazılır. Sonraki yedeklerde yalnızca yeni gelenler eklenir, eski dosyaları silme.</p>
              {s.backupMedia && <p id="mediaState" className="mt-2 font-medium">{part ? part.total ? `Resimler yazılıyor: %${Math.floor((100 * part.n) / part.total)}` : "Resimlere bakılıyor…" : saved?.media ? `${num(saved.media.parts)} dosya, ${(saved.media.bytes / 1e9).toLocaleString("tr", { maximumFractionDigits: saved.media.bytes < 1e9 ? 2 : 1 })} GB. ${saved.media.parts ? "Hepsini başka bir diske de kopyalarsan bilgisayarın bozulsa da kaybolmaz." : ""}` : busy ? "Birazdan başlayacak." : "Henüz yazılmadı."}</p>}
              {s.backupMedia && !!saved?.media?.parts && !busy && <button type="button" onClick={() => { if (confirm("Bütün resimler yeniden yazılsın mı? Eski resim dosyaların durur, istersen sonra silebilirsin.")) save("backupAgain") }} className="mt-1 underline underline-offset-4 hover:no-underline">Dosyaları kaybettim, baştan yaz</button>}
            </div>
            <Switch id="backupMedia" checked={!!s.backupMedia} disabled={busy} onCheckedChange={async on => { await saveSettings({ backupMedia: on }); if (on) save() }} />
          </div>}
        </Line>
        <Line id="autoDays" title="Yeni beğenileri kendiliğinden al" text="Arşivim’i açtığında son bakışın üstünden bu kadar gün geçtiyse, daha önce sonuna kadar taradığın sayfaların yenilerine bakar. O sırada birkaç dakikalığına bir tarama sekmesi öne gelir."
          control={
            <Select value={String(autoDays(s))} onValueChange={v => saveSettings({ autoDays: +v })}>
              <SelectTrigger id="autoDays" className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent align="end"><SelectItem value="1">Her gün</SelectItem><SelectItem value="3">3 günde bir</SelectItem><SelectItem value="7">Haftada bir</SelectItem><SelectItem value="0">Kapalı</SelectItem></SelectContent>
            </Select>} />
        <Line id="fillOn" title="Eski tweet’leri tamamla" text="X arşiv dosyasından gelen beğenilerin kime ait olduğunu X’ten öğrenir, kategoriler de buna göre düzelir. X’e yalnızca tweet numaraları gider, hesabın gitmez. Resimleri X artık bu yolla vermiyor."
          control={<Switch id="fillOn" checked={!!s.fillOn} onCheckedChange={turnFill} />}>
          {s.fillOn && <p id="fillState" className="mt-2 text-sm font-medium">{fill.on && fill.left > 0 ? fillText(fill) : fill.error === "izin" ? "Devam etmek için izin gerekiyor: bu anahtarı kapatıp yeniden aç." : fill.error ? "Bir sorun çıktı, bir saat içinde yeniden denenecek." : "Eksik tweet kalmadı."}</p>}
        </Line>
        <Line id="ytDates" title="YouTube tarihlerini al" text="Videoların yayın tarihini, açıklamasını ve konusunu videonun sayfasından öğrenir. YouTube’a yalnızca video adresleri gider, hesabın gitmez."
          control={<Switch id="ytDates" checked={!!s.ytDates} onCheckedChange={turnDates} />}>
          {s.ytDates && <p id="datesState" className="mt-2 text-sm font-medium">{dates.on && dates.left > 0 ? datesText(dates) : dates.error ? "Bir sorun çıktı, bir saat içinde yeniden denenecek." : "Tarihi alınacak video kalmadı."}</p>}
        </Line>
        <Line id="linksOn" title="Bağlantıların başlıklarını al" text="Tweet’lerde paylaşılan haber, yazı ve videoların başlığını gösterir, aramaya katar. Bağlantılar her siteye gidebildiği için Firefox bütün siteler için izin sorar. Sayfalara çerezsiz bakılır ama o siteler bilgisayarının internet adresini görebilir."
          control={<Switch id="linksOn" checked={!!s.linksOn} onCheckedChange={turnLinks} />}>
          {s.linksOn && <p id="linksState" className="mt-2 text-sm font-medium">{links.on && links.left > 0 ? linksText(links) : links.error === "izin" ? "Devam etmek için izin gerekiyor: bu anahtarı kapatıp yeniden aç." : links.error ? "Bir sorun çıktı, bir saat içinde yeniden denenecek." : "Başlığı alınacak bağlantı kalmadı."}</p>}
        </Line>
        <Line id="xShow" title="Eski tweet’lerin resimlerini getir" text="Açtığın ve listede ekranına gelen eski tweet’lerin resimleri sırayla X’ten gelir, arşivine de kaydedilir. X hangi tweet’lere baktığını görebilir."
          control={<Switch id="xShow" checked={!!s.xShow} onCheckedChange={turnShow} />} />
        <Line id="watchOn" title="Silinen gönderileri işaretle" text="Firefox açıkken arka planda yavaşça her gönderinin hâlâ yerinde olup olmadığına bakar. X ve YouTube resimlerinin küçük bir kopyasını da saklar ki gönderi silinirse resmi kalsın."
          control={<Switch id="watchOn" checked={!!s.watchOn} onCheckedChange={turnWatch} />}>
          {s.watchOn && <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <span id="watchState" className="font-medium">{!checked ? "Denetim birazdan başlayacak." : <>{num(checked)} / {num(items.length)} gönderiye bakıldı, {gone ? `${num(gone)} tanesi artık görünmüyor.` : "hepsi yerinde."}</>}</span>
            {gone > 0 && <Button size="sm" variant="secondary" onClick={() => { set({ panel: null }); go({ kind: "gone" }) }}>Göster</Button>}
          </div>}
        </Line>
        <Line id="bigPics" title="Büyük resimleri sakla" text="Gönderi silinse de resimleri tam boy kalır, X ve Instagram’daki çoklu resimler dâhil. YouTube videolarının açıklamasını da saklar. Firefox açıkken yavaşça ilerler. Yer kaplayabilir, bilgisayarında az yer kalırsa kendiliğinden durur."
          control={
            <Select value={s.bigPics || "off"} onValueChange={turnBig}>
              <SelectTrigger id="bigPics" className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent align="end"><SelectItem value="all">Bütün gönderiler</SelectItem><SelectItem value="fav">Yalnızca önemliler</SelectItem><SelectItem value="off">Kapalı</SelectItem></SelectContent>
            </Select>}>
          {s.bigPics === "fav" && <p className="mt-2 text-sm">Favorilerin, notun olanlar ve koleksiyonlarındakiler.</p>}
          {big.n > 0 && <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <span id="bigState" className="font-medium">{num(big.n)} gönderiye bakıldı. Arşivin toplam {big.gb.toLocaleString("tr", { maximumFractionDigits: big.gb < 1 ? 2 : 1 })} GB yer tutuyor.</span>
            <Button size="sm" variant="secondary" onClick={dropBig}>Büyük resimleri sil</Button>
          </div>}
        </Line>
        <Line id="favVideo" title="Favori videoları sakla" text="Favorilerine eklediğin X ve Instagram videolarını kendiliğinden saklar. Ötekileri gönderinin içindeki “Videoyu sakla” ile tek tek saklayabilirsin. YouTube kuralları izin vermediği için YouTube videoları saklanmaz."
          control={<Switch id="favVideo" checked={!!s.favVideo} onCheckedChange={turnVideo} />}>
          {videos.size > 0 && <p className="mt-2 text-sm font-medium">{num(videos.size)} video saklanıyor.</p>}
        </Line>
        <Line id="readPics" title="Resimlerdeki yazıları oku" text="Afişlerin, tariflerin, ekran görüntülerinin içinde yazanları da aramada bulursun. Bilgisayarında okunur, hiçbir yere gönderilmez. Süslü ya da çok küçük yazıları kaçırabilir."
          control={<Switch id="readPics" checked={!!s.readPics} onCheckedChange={turnRead} />}>
          {s.readPics && <p id="readState" className="mt-2 text-sm font-medium">{num(seen)} gönderinin resmine bakıldı, {num(found)} tanesinde yazı bulundu.</p>}
        </Line>
        <Line id="eyesOn" title="Resimlerde ne olduğunu tanı" text="Kedi, deniz, pizza, ekran görüntüsü gibi yaygın şeyleri tanır: “kedi” yazınca yazısı olmayan kedi resimleri de çıkar, kategorisiz kalanlar yerini bulur. Bir kez 63 MB iner, resimlerine bilgisayarında bir kez bakar; resimlerin hiçbir yere gönderilmez. Arada yanılabilir."
          control={<Switch id="eyesOn" checked={!!s.eyesOn} onCheckedChange={turnEyes} />}>
          {s.eyesOn && <p id="eyesState" className="mt-2 text-sm font-medium">{eyes.error || eyes.phase ? eyesText(eyes) : looked ? `${num(looked)} gönderinin resmine bakıldı, ${num(items.filter(i => i.eyes?.length).length)} tanesinde bir şey tanındı.` : "Birazdan başlayacak."}</p>}
        </Line>
        <Line id="mindOn" title="Anlamına göre arama" text="Kelimeler birebir geçmese de ilgili gönderileri bulur. Bilgisayarında çalışan küçük bir yapay zekâ kullanır: bir kez 130 MB iner, gönderilerin bir kez okunur. Sonra yalnızca aramada “Anlamına göre ara”ya basınca ve yeni gönderi gelince çalışır. Yazıların hiçbir yere gönderilmez."
          control={<Switch id="mindOn" checked={!!s.mindOn} onCheckedChange={turnMind} />}>
          {(s.mindOn || mind.ready) && <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <span id="mindState" className="font-medium">{s.mindOn && (mind.error || mind.phase === "down" || mind.left > 0) ? mindText(mind) : s.mindOn ? mind.ready ? "Hazır, bütün gönderilerin okundu." : "Birazdan başlayacak." : "Durduruldu. Okunan gönderilerde aramaya devam edebilirsin."}</span>
            {!s.mindOn && <Button size="sm" variant="secondary" onClick={dropMind}>Yapay zekâyı sil</Button>}
          </div>}
        </Line>
        <p className="text-sm text-muted-foreground">Büyük resimler ve videolar bu Firefox’ta durur. “Resimleri ve videoları da yedekle”yi açarsan yedeklenirler. Çok önemli bir videoyu “Videoyu bilgisayara indir” ile ayrıca dosya olarak da alabilirsin.</p>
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
