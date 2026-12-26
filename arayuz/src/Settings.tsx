import { useEffect, useMemo, useState } from "react"
import { CalendarDays, Cat, Cloud, EyeOff, HardDriveDownload, Image, Images, Inbox, Link, PackagePlus, ScanText, Sparkles, SquarePlay, UserRound, type LucideIcon } from "lucide-react"
import { Popover } from "radix-ui"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { allowLacking, autoDays, cloudText, connectCloud, day, dropMind, eyesText, leaveCloud, loadSaved, mindText, num, saveSettings, set, syncCloud, turnDates, turnEyes, turnFill, turnLinks, turnMind, turnShow, useArchive, WATCH_HOSTS, type Fill } from "./archive"
import { allLabel, liveText } from "./ScanDialog"
import { go } from "./shared"

/* Ayarlar sayfası: üstte arşivin durumu ve süren işler, altında her ayar için bir kart. */
const about = (sec: number) => { const m = sec / 60; return `yaklaşık ${m < 60 ? `${Math.max(1, Math.round(m))} dakika` : `${num(Math.round(m / 60))} saat`}` }
const clock = (t: number) => new Date(t).toLocaleTimeString("tr", { hour: "2-digit", minute: "2-digit" })
const gb = (b: number) => b < 1e8 ? `${num(Math.ceil(b / 1e6))} MB` : `${(b / 1e9).toLocaleString("tr", { maximumFractionDigits: b < 1e9 ? 2 : 1 })} GB`
/** Arka planda siteden bilgi alan işlerin durumu */
const working = (f: Fill, unit: string, sec: number, site: string, done: string) =>
  f.on && f.left > 0 ? f.until > Date.now() ? `${site} ara verdirdi, ${clock(f.until)} gibi kendiliğinden devam edecek` : `${num(f.left)} ${unit} kaldı, ${about(f.left * sec)}`
    : f.error === "izin" ? "İzin gerekiyor: anahtarı kapatıp yeniden aç" : f.error ? "Bir sorun çıktı, bir saat içinde yeniden denenecek" : done
const LIGHT = "bg-white text-deep hover:bg-tint"
type Job = { name: string; part: number | null; text: string }

export function Settings() {
  const { settings: s, saved, items, videos, scans, live, fill, dates, links, mind, eyes, cloud } = useArchive()
  const [disk, setDisk] = useState({ n: 0, used: 0 })
  const measure = async () => setDisk({ n: (await DB.keys("big")).length, used: (await navigator.storage.estimate()).usage || 0 })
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
  const n = useMemo(() => {
    const c = { checked: 0, gone: 0, seen: 0, text: 0, looked: 0, known: 0, x: 0, named: 0, yt: 0, dated: 0, linked: 0, titled: 0 }
    for (const i of items) {
      if (i.checked) c.checked++
      if (i.gone) c.gone++
      if (i.picRead) c.seen++
      if (i.picText) c.text++
      if (i.eyesAt) c.looked++
      if (i.eyes?.length) c.known++
      if (i.platform === "x") { c.x++; if (i.author) c.named++; if (i.links) c.titled++ }
      if (i.platform === "youtube") { c.yt++; if (i.date) c.dated++ }
    }
    return c
  }, [items])
  const looks = Object.values(scans).map(x => x.last || 0), lastLook = looks.length ? Math.max(...looks) : 0
  const media = saved?.media, big = !!s.bigPics && s.bigPics !== "off"
  const fillState = working(fill, "tweet", 1.4, "X", "Eksik tweet kalmadı"), datesState = working(dates, "video", 2.5, "YouTube", "Tarihi alınacak video kalmadı"), linksState = working(links, "tweet", 1.2, "X", "Başlığı alınacak bağlantı kalmadı")
  const eyesState = eyes.error ? eyesText(eyes) : eyes.phase === "down" ? `İndiriliyor: %${Math.floor(eyes.part * 100)}` : eyes.phase ? `${num(eyes.left)} gönderi kaldı, ${about(eyes.left * (eyes.pace || 1))}` : n.looked ? `${num(n.looked)} gönderinin resmine bakıldı, ${num(n.known)} tanesinde bir şey tanındı` : "Birazdan başlayacak"
  const mindState = !s.mindOn ? "Durduruldu. Okunan gönderilerde aramaya devam edebilirsin." : mind.error ? mindText(mind) : mind.phase === "down" ? `İndiriliyor: %${Math.floor(mind.part * 100)}` : mind.left > 0 ? `${num(mind.left)} gönderi kaldı, ${about(mind.left * (mind.pace || 0.08))}` : mind.ready ? "Hazır, bütün gönderilerin okundu" : "Birazdan başlayacak"
  const watchState = !n.checked ? "Denetim birazdan başlayacak" : `${num(n.checked)} gönderiye bakıldı, ${n.gone ? `${num(n.gone)} tanesi artık görünmüyor` : "hepsi yerinde"}`
  const mediaState = !s.backupOn ? "Önce otomatik yedeği aç" : part ? part.total ? `Yazılıyor: %${Math.floor((100 * part.n) / part.total)}` : "Resimlere bakılıyor…" : media ? `${num(media.parts)} dosya, ${gb(media.bytes)}` : busy ? "Birazdan başlayacak" : "Henüz yazılmadı"

  // Süren işler. part boşsa çubuk çizilmez.
  const share = (left: number, all: number) => (all ? Math.max(0, Math.min(1, 1 - left / all)) : null), scan = live.find(l => l.state !== "wait") || live[0]
  const jobs: Job[] = [
    scan && { name: allLabel(s, scan.key), part: null, text: liveText(scan) },
    cloud.on && cloud.busy && { name: "Google Drive ile eşitle", part: cloud.phase === "in" || cloud.phase === "picsIn" || cloud.phase === "picsOut" ? cloud.part : null, text: cloudText(cloud) },
    busy && { name: s.backupMedia && part ? "Yedeğe resimleri de kat" : "Otomatik yedek", part: part?.total ? part.n / part.total : null, text: part ? mediaState : "Yedek alınıyor…" },
    s.fillOn && fill.on && fill.left > 0 && { name: "Eski tweet’leri tamamla", part: share(fill.left, n.x), text: fillState },
    s.ytDates && dates.on && dates.left > 0 && { name: "YouTube tarihleri", part: share(dates.left, n.yt), text: datesState },
    s.linksOn && links.on && links.left > 0 && { name: "Bağlantı başlıkları", part: share(links.left, links.left + n.titled), text: linksState },
    s.eyesOn && !!eyes.phase && !eyes.error && { name: "Resimlerde ne olduğunu tanı", part: eyes.phase === "down" ? eyes.part : share(eyes.left, eyes.left + n.looked), text: eyesState },
    s.mindOn && !!mind.phase && !mind.error && (mind.phase === "down" || mind.left > 0) && { name: "Anlamına göre arama", part: mind.phase === "down" ? mind.part : share(mind.left, items.length), text: mindState },
    s.watchOn && n.checked > 0 && n.checked < items.length && { name: "Silinenleri işaretle", part: n.checked / items.length, text: watchState },
  ].filter(Boolean) as Job[]

  const age = saved?.last ? (Date.now() - saved.last) / 864e5 : Infinity
  const drive = cloud.ready && !cloud.on ? <Button size="sm" className={LIGHT} onClick={connectCloud}>Google Drive’a bağlan</Button> : null
  const lack = !!cloud.lack && cloud.lack.origins.length + cloud.lack.permissions.length > 0
  const [headline, line, action] = ((): [string, string, React.ReactNode] => {
    const now = <Button size="sm" className={LIGHT} disabled={busy} onClick={() => save()}>Şimdi yedekle</Button>
    if (lack) return ["Bir izin eksik", "Ayarların buluttan geldi. Açık olan özelliklerin bu bilgisayarda da çalışması için Firefox’ta bir kez izin vermen gerekiyor.", <Button size="sm" className={LIGHT} onClick={allowLacking}>İzin ver</Button>]
    if (cloud.on && cloud.error === "giris") return ["Eşitleme durdu", cloudText(cloud), <Button size="sm" className={LIGHT} onClick={connectCloud}>Yeniden bağlan</Button>]
    if (cloud.on && cloud.error) return ["Eşitleme durdu", cloudText(cloud), <Button size="sm" className={LIGHT} onClick={syncCloud}>Yeniden dene</Button>]
    if (cloud.on) return cloud.last ? ["Arşivin güvende", `Bir kopyası Google Drive’ında duruyor. ${cloud.busy ? "Şu an eşitleniyor." : cloudText(cloud)}`, null] : ["Arşivin Drive’a gidiyor", "İlk eşitleme bitince başka bir bilgisayarda da açabilirsin.", null]
    if (!items.length) return ["Arşivin henüz boş", cloud.ready ? "Arşivin başka bir bilgisayardaysa Google Drive’a bağlanıp getirebilirsin." : "İlk sayfanı taratınca gönderilerin gelir.", drive]
    if (busy) return ["Yedek alınıyor", "Bitince burada tarihi yazacak.", null]
    if (s.backupOn && saved?.error) return ["Son yedek alınamadı", saved.error, now]
    if (s.backupOn && age < 15) return ["Yedeğin güncel", `Son yedek: ${day(saved!.last)}, ${num(saved!.count || 0)} gönderi. ${drive ? "Yedek de bu bilgisayarda duruyor. Google Drive’a bağlanırsan bilgisayarın bozulsa da arşivin kalır." : "Yedek de bu bilgisayarda duruyor, arada başka bir diske kopyala."}`, drive]
    if (s.backupOn) return [saved?.last ? "Yedeğin eskidi" : "Henüz yedek yok", saved?.last ? `Son yedek: ${day(saved.last)}.` : "İlk yedek birazdan alınır, istersen beklemeden sen al.", now]
    return ["Arşivinin yedeği yok", "Eklentiyi kaldırırsan ya da bilgisayarın bozulursa arşivin kaybolur.", <>{drive}<Button size="sm" className={drive ? "bg-white/15 hover:bg-white/25" : LIGHT} onClick={() => turnBackup(true)}>Otomatik yedeği aç</Button></>]
  })()

  const sw = (id: string, name: string, on: boolean, turn: (on: boolean) => void, disabled = false) => <Switch id={id} aria-label={name} checked={on} disabled={disabled} onCheckedChange={turn} />
  return (
    <div className="mx-auto max-w-[1240px] pb-6">
      <section aria-label="Durum" className="grid gap-x-14 gap-y-7 rounded-[22px] bg-deep p-6 text-white lg:grid-cols-[5fr_6fr] lg:p-8">
        <div>
          <h3 id="health" className="text-[34px] leading-[1.05] font-bold tracking-[-.035em]">{headline}</h3>
          <p className="mt-2.5 max-w-[46ch] text-deep-soft">{line}</p>
          {action && <div className="mt-5 flex flex-wrap gap-2">{action}</div>}
        </div>
        <div className="flex flex-col justify-center gap-4.5">
          {!jobs.length && <p className="text-deep-soft">Şu an süren bir iş yok.</p>}
          {jobs.slice(0, 3).map(j => (
            <div key={j.name}>
              <p className="flex justify-between gap-3 font-semibold"><span>{j.name}</span>{j.part !== null && <span className="tabular-nums">%{Math.floor(j.part * 100)}</span>}</p>
              {j.part !== null && <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-mint" style={{ width: `${j.part * 100}%` }} /></span>}
              <p className="mt-1 text-sm text-deep-soft">{j.text}</p>
            </div>
          ))}
          {jobs.length > 3 && <p className="text-sm text-deep-soft">{jobs.length - 3} iş daha sürüyor, aşağıdaki kartlarda yazıyor.</p>}
          {items.length > 0 && <p id="space" className="border-t border-white/20 pt-3.5 text-sm text-deep-soft">{num(items.length)} gönderi, bu bilgisayarda {gb(disk.used)} yer tutuyor.</p>}
        </div>
      </section>

      <Group title="Gönderiler" cards={5}>
        <Card icon={Inbox} on={autoDays(s) > 0} name="Yeni beğenileri al" text="Arşivim’i açtığında yeni beğenilerine kendisi bakar." state={lastLook ? `Son bakış: ${day(lastLook)}` : "Önce bir sayfayı taratman gerekiyor"}
          more="Son bakışın üstünden seçtiğin kadar gün geçtiyse, daha önce sonuna kadar taradığın sayfaların yalnızca yenilerine bakar. O sırada birkaç dakikalığına bir tarama sekmesi öne gelir." out="Hiçbir şey" room="Çok az"
          control={<Pick id="autoDays" name="Yeni beğenileri al" value={String(autoDays(s))} turn={v => saveSettings({ autoDays: +v })} options={[["1", "Her gün"], ["3", "3 günde bir"], ["7", "Haftada bir"], ["0", "Kapalı"]]} />} />
        <Card icon={UserRound} on={!!s.fillOn} name="Eski tweet’leri tamamla" text="Kime ait olduğu bilinmeyen tweet’lerin hesabını bulur." id="fillState" state={fillState}
          more="X arşiv dosyasından gelen beğenilerin kime ait olduğunu X’ten öğrenir, kategoriler de buna göre düzelir. Resimleri X artık bu yolla vermiyor." out="X’e yalnızca tweet numaraları gider, hesabın gitmez" room="Çok az"
          control={sw("fillOn", "Eski tweet’leri tamamla", !!s.fillOn, turnFill)} />
        <Card icon={CalendarDays} on={!!s.ytDates} name="YouTube tarihleri" text="Videoların yayın tarihini, açıklamasını ve konusunu ekler." id="datesState" state={datesState}
          more="YouTube listelerinde tarih yazmaz, bu bilgiler videonun kendi sayfasından öğrenilir." out="YouTube’a yalnızca video adresleri gider, hesabın gitmez" room="Çok az"
          control={sw("ytDates", "YouTube tarihleri", !!s.ytDates, turnDates)} />
        <Card icon={Link} on={!!s.linksOn} name="Bağlantı başlıkları" text="Tweet’teki haberin ya da yazının başlığını gösterir, aramaya katar." id="linksState" state={linksState}
          more="Bağlantılar her siteye gidebildiği için Firefox bütün siteler için izin sorar. Sayfalara çerezsiz bakılır." out="O siteler bilgisayarının internet adresini görebilir" room="Çok az"
          control={sw("linksOn", "Bağlantı başlıkları", !!s.linksOn, turnLinks)} />
        <Card icon={Image} on={!!s.xShow} name="Eski tweet resimleri" text="Ekranına gelen eski tweet’lerin resimlerini getirir." state="Sen baktıkça gelir"
          more="Açtığın ve listede ekranına gelen eski tweet’lerin resimleri sırayla X’ten gelir, arşivine de kaydedilir." out="X hangi tweet’lere baktığını görebilir" room="Az"
          control={sw("xShow", "Eski tweet resimleri", !!s.xShow, turnShow)} />
      </Group>

      <Group title="Saklama">
        <Card icon={EyeOff} on={!!s.watchOn} name="Silinenleri işaretle" text="Gönderilerin hâlâ yerinde olup olmadığına bakar." id="watchState" state={watchState}
          more="Firefox açıkken arka planda yavaşça ilerler. X ve YouTube resimlerinin küçük bir kopyasını da saklar ki gönderi silinirse resmi kalsın." out="Sitelere yalnızca gönderi adresleri gider" room="Az"
          control={sw("watchOn", "Silinenleri işaretle", !!s.watchOn, turnWatch)}>
          {!!s.watchOn && n.gone > 0 && <Button size="sm" variant="secondary" onClick={() => go({ kind: "gone" })}>Göster</Button>}
        </Card>
        <Card icon={Images} on={big} name="Büyük resimleri sakla" text="Gönderi silinse de resimleri tam boy sende kalır." id="bigState" state={disk.n ? `${num(disk.n)} gönderiye bakıldı` : "Birazdan başlayacak"} off={disk.n ? `Kapalı, ${num(disk.n)} gönderininki duruyor` : undefined}
          more="Çoklu resimler ve YouTube açıklamaları da saklanır. “Önemliler” favorilerin, notun olanlar ve koleksiyonlarındakilerdir. Bilgisayarında az yer kalırsa kendiliğinden durur." out="Hiçbir şey" room="Çok yer kaplayabilir"
          control={<Pick id="bigPics" name="Büyük resimleri sakla" value={s.bigPics || "off"} turn={turnBig} options={[["all", "Bütün gönderiler"], ["fav", "Yalnızca önemliler"], ["off", "Kapalı"]]} />}>
          {disk.n > 0 && <Button size="sm" variant="secondary" onClick={dropBig}>Büyük resimleri sil</Button>}
        </Card>
        <Card icon={SquarePlay} on={!!s.favVideo} name="Favori videoları sakla" text="Favorilediğin X ve Instagram videolarını saklar." state={videos.size ? `${num(videos.size)} video saklanıyor` : "Saklanan video yok"} off={videos.size ? `Kapalı, ${num(videos.size)} video duruyor` : undefined}
          more="Ötekileri gönderinin içindeki “Videoyu sakla” ile tek tek saklayabilirsin. Çok önemli bir videoyu “Videoyu bilgisayara indir” ile dosya olarak da alabilirsin. YouTube kuralları izin vermediği için YouTube videoları saklanmaz." out="Hiçbir şey" room="Çok yer kaplayabilir"
          control={sw("favVideo", "Favori videoları sakla", !!s.favVideo, turnVideo)} />
      </Group>

      <Group title="Arama">
        <Card icon={ScanText} on={!!s.readPics} name="Resimlerdeki yazıları oku" text="Afiş, tarif ve ekran görüntülerindeki yazılar da aramada çıkar." id="readState" state={`${num(n.seen)} gönderinin resmine bakıldı, ${num(n.text)} tanesinde yazı bulundu`}
          more="Bilgisayarında okunur. Süslü ya da çok küçük yazıları kaçırabilir." out="Hiçbir şey" room="Çok az"
          control={sw("readPics", "Resimlerdeki yazıları oku", !!s.readPics, turnRead)} />
        <Card icon={Cat} on={!!s.eyesOn} name="Resimlerde ne olduğunu tanı" text="“kedi” yazınca yazısı olmayan kedi resimleri de çıkar." id="eyesState" state={eyesState} bad={!!eyes.error}
          more="Kedi, deniz, pizza, ekran görüntüsü gibi yaygın şeyleri tanır, kategorisiz kalanlar yerini bulur. Resimlerine bilgisayarında bir kez bakar. Arada yanılabilir." out="Hiçbir şey" room="Bir kez 63 MB iner"
          control={sw("eyesOn", "Resimlerde ne olduğunu tanı", !!s.eyesOn, turnEyes)} />
        <Card icon={Sparkles} on={!!s.mindOn} name="Anlamına göre arama" text="Kelimeler birebir geçmese de ilgili gönderiyi bulur." id="mindState" state={mindState} bad={!!mind.error} off={mind.ready ? mindState : undefined}
          more="Bilgisayarında çalışan küçük bir yapay zekâ kullanır. Gönderilerin bir kez okunur; sonra yalnızca “Anlamına göre ara”ya basınca ve yeni gönderi gelince çalışır." out="Hiçbir şey" room="Bir kez 130 MB iner"
          control={sw("mindOn", "Anlamına göre arama", !!s.mindOn, turnMind)}>
          {!s.mindOn && mind.ready && <Button size="sm" variant="secondary" onClick={dropMind}>Yapay zekâyı sil</Button>}
        </Card>
      </Group>

      <Group title={cloud.ready ? "Yedek ve eşitleme" : "Yedek"} cards={cloud.ready ? 3 : 2}>
        {cloud.ready && <Card icon={Cloud} on={cloud.on} name="Google Drive ile eşitle" text="Arşivin ve ayarların başka bilgisayarda da aynı olur." id="cloudState" state={cloudText(cloud)} bad={!!cloud.error} off="Bağlı değil"
          more={`Gönderilerin, ayarların, taramaların, resimlerin ve yapay zekânın öğrendikleri Drive’ındaki “Arşivim” klasöründe durur. İki bilgisayar birbirini günceller. Arşivim, Drive’ındaki öteki dosyaları göremez.${cloud.email ? ` Bağlı hesap: ${cloud.email}` : ""}`} out="Arşivin, yalnızca kendi Drive’ına gider" room="Drive’ından yer kullanır"
          control={cloud.on ? <span /> : <Button id="cloudOn" size="sm" onClick={connectCloud}>Bağlan</Button>}>
          {cloud.on && <>
            {cloud.error === "giris" ? <Button size="sm" onClick={connectCloud}>Yeniden bağlan</Button> : <Button size="sm" variant="secondary" disabled={cloud.busy} onClick={syncCloud}>Şimdi eşitle</Button>}
            <Button size="sm" variant="ghost" onClick={leaveCloud}>Bağlantıyı kes</Button>
          </>}
        </Card>}
        <Card icon={HardDriveDownload} on={!!s.backupOn} name="Otomatik yedek" text="Haftada bir bilgisayarına yedek dosyası bırakır." id="backupState" bad={!!saved?.error && !busy} state={busy ? "Yedek alınıyor…" : saved?.error ? `Son yedek alınamadı: ${saved.error}` : saved?.last ? `Son yedek: ${day(saved.last)}, ${num(saved.count || 0)} gönderi` : "Henüz yedek alınmadı"}
          more="Yedekler İndirilenler klasörünün içindeki Arsivim klasöründe durur. Son dört yedek saklanır." out="Hiçbir şey" room="Az"
          control={sw("backupOn", "Otomatik yedek", !!s.backupOn, turnBackup, busy)}>
          {s.backupOn && <Button size="sm" variant="secondary" disabled={busy} onClick={() => save()}>Şimdi yedekle</Button>}
        </Card>
        <Card icon={PackagePlus} on={!!s.backupOn && !!s.backupMedia} name="Yedeğe resimleri de kat" text="Resimler ve sakladığın videolar da yedeğe yazılır." id="mediaState" state={mediaState} off={s.backupOn ? undefined : mediaState}
          more="Aynı klasöre ayrı dosyalar olarak yazılır. Sonraki yedeklerde yalnızca yeni gelenler eklenir, eski dosyaları silme. Hepsini başka bir diske de kopyalarsan bilgisayarın bozulsa da kaybolmaz." out="Hiçbir şey" room="Çok yer kaplayabilir"
          control={sw("backupMedia", "Yedeğe resimleri de kat", !!s.backupOn && !!s.backupMedia, async on => { await saveSettings({ backupMedia: on }); if (on) save() }, busy || !s.backupOn)}>
          {s.backupOn && s.backupMedia && !!media?.parts && !busy && <Button size="sm" variant="secondary" onClick={() => { if (confirm("Bütün resimler yeniden yazılsın mı? Eski resim dosyaların durur, istersen sonra silebilirsin.")) save("backupAgain") }}>Dosyaları kaybettim, baştan yaz</Button>}
        </Card>
      </Group>
    </div>
  )
}
// Sütun sayısı kart sayısına göre seçilir ki satırda tek başına kart kalmasın.
const Group = ({ title, cards = 3, children }: { title: string; cards?: number; children: React.ReactNode }) => (
  <section aria-label={title} className="@container">
    <h3 className="px-1 pt-7 pb-3 text-lg font-bold tracking-[-.02em]">{title}</h3>
    <div className={cn("grid gap-3.5", cards === 2 ? "@[440px]:grid-cols-2" : "@[640px]:grid-cols-3", cards === 5 && "@[1020px]:grid-cols-5")}>{children}</div>
  </section>
)
const Pick = ({ id, name, value, turn, options }: { id: string; name: string; value: string; turn: (v: string) => void; options: [string, string][] }) => (
  <Select value={value} onValueChange={turn}>
    <SelectTrigger id={id} aria-label={name} className="min-w-0 font-medium [&>[data-slot=select-value]]:block [&>[data-slot=select-value]]:truncate"><SelectValue /></SelectTrigger>
    <SelectContent align="end">{options.map(([v, t]) => <SelectItem key={v} value={v}>{t}</SelectItem>)}</SelectContent>
  </Select>
)
/** state açıkken, off kapalıyken yazan durum. more, out ve room "Ayrıntı"da açılır: ne yaptığı, bilgisayardan ne çıktığı, ne kadar yer tuttuğu. */
function Card({ icon: Icon, on, name, text, id, state, off = "Kapalı", bad, more, out, room, control, children }: { icon: LucideIcon; on: boolean; name: string; text: string; id?: string; state: string; off?: string; bad?: boolean; more: string; out: string; room: string; control: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section aria-label={name} className={cn("flex min-h-[196px] min-w-0 flex-col rounded-[18px] p-4.5", on ? "bg-panel" : "bg-panel/55")}>
      <div className="mb-3 flex min-h-10 items-center justify-between gap-2.5">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", on ? "bg-tint text-mark" : "bg-accent text-muted-foreground")}><Icon className="size-5" aria-hidden /></span>
        {control}
      </div>
      <h4 className="leading-snug font-semibold">{name}</h4>
      <p className="mt-0.5 text-sm text-muted-foreground">{text}</p>
      <Popover.Root>
        <Popover.Trigger className="mt-1 self-start rounded-sm py-1 text-sm font-medium text-muted-foreground underline decoration-input underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60" aria-label={`Ayrıntı: ${name}`}>Ayrıntı</Popover.Trigger>
        <Popover.Portal><Popover.Content align="start" sideOffset={6} collisionPadding={16} className="z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border bg-popover p-4 text-sm shadow-lg outline-none">
          <p>{more}</p>
          <dl className="mt-3 grid gap-2 border-t pt-3"><div><dt className="text-muted-foreground">Bilgisayarından ne çıkıyor?</dt><dd className="font-medium">{out}</dd></div><div><dt className="text-muted-foreground">Ne kadar yer tutuyor?</dt><dd className="font-medium">{room}</dd></div></dl>
        </Popover.Content></Popover.Portal>
      </Popover.Root>
      <p id={id} className={cn("mt-auto pt-2.5 text-sm leading-snug", !on ? "text-muted-foreground" : bad ? "font-semibold text-destructive" : "font-semibold text-mark")}>{on ? state : off}</p>
      {children && <div className="flex flex-wrap gap-2 pt-2.5 empty:hidden">{children}</div>}
    </section>
  )
}
