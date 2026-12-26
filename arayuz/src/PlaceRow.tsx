import { useEffect, useMemo, useState } from "react"
import { MapPin, Pencil, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { askMap, locate, searchSpot, setPlace, useArchive, type Item } from "./archive"
import { focusPlace } from "./MapView"
import { addressOf, label, type Place } from "./places"
import { go } from "./shared"

/** Gönderinin haritadaki yeri: göster, düzelt, kaldır. add: yeri yoksa görünen "Yer ekle" düğmesi. */
export function PlaceRow({ item: i, add = false }: { item: Item; add?: boolean }) {
  const { where, atlas } = useArchive()
  const [editing, setEditing] = useState(false)
  useEffect(() => { if (!atlas && !add) locate() }, [])
  if (!atlas) return null
  const p = where.get(i.id)
  if (add) return p ? null : <>
    <Button variant="outline" size="xs" className="h-7" aria-label="Yer ekle" onClick={() => setEditing(true)}><MapPin />Yer</Button>
    {editing && <PlaceDialog onClose={() => setEditing(false)} onPick={id => { setEditing(false); setPlace(i, id) }} />}
  </>
  if (!p) return null
  return (
    <div data-place>
      <p className="mb-1.5 text-[13px] font-semibold text-muted-foreground">Yer</p>
      {(
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="secondary" size="xs" className="h-auto min-h-7 max-w-full shrink py-1 text-left text-[13px] whitespace-normal" title="Haritada göster" onClick={() => { focusPlace(p); go({ kind: "map" }) }}><MapPin />{label(p)}</Button>
          <Button variant="ghost" size="icon-xs" className="size-7" aria-label="Yeri değiştir" title="Yeri değiştir" onClick={() => setEditing(true)}><Pencil /></Button>
          <a href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(addressOf(i) || label(p))} target="_blank" rel="noreferrer" className="text-[13px] font-medium underline underline-offset-4 hover:no-underline">Google Haritalar’da ara</a>
        </div>
      )}
      {editing && <PlaceDialog now={p} onClose={() => setEditing(false)} onPick={id => { setEditing(false); setPlace(i, id) }} />}
    </div>
  )
}
const RANK = { il: 0, ilce: 1, ulke: 2, semt: 3, sehir: 4, nokta: 5 }
function PlaceDialog({ now, onPick, onClose }: { now?: Place; onPick: (id: string) => void; onClose: () => void }) {
  const { atlas } = useArchive()
  const [q, setQ] = useState(""), [exact, setExact] = useState<Place[] | string | null>(null), [busy, setBusy] = useState(false)
  // Haritadan kopyalanan "41.0487, 28.9902" biçimindeki konum
  const at = q.match(/^\s*\(?(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})\)?\s*$/)
  const search = async () => {
    if (!(await askMap(["https://nominatim.openstreetmap.org/*"]))) return
    setBusy(true)
    setExact(await searchSpot(q.trim()).catch(() => "Adres hizmeti şu an yanıt vermiyor. Biraz sonra yeniden dene."))
    setBusy(false)
  }
  const row = (p: Place, id = p.id) => <li key={id}><button type="button" onClick={() => onPick(id)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"><MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden />{label(p)}</button></li>
  const found = useMemo(() => {
    const words = Cat.norm(q).split(" ").filter(Boolean)
    if (!words.length || words.join("").length < 2) return []
    const out: [number, Place][] = []
    // İngilizce ve kısa adlar da bulunur (London, Antep).
    const exact = new Set(atlas!.names.get(words.join(" ")) || [])
    for (const p of exact) if (!(" " + p.key).includes(" " + words[0])) out.push([RANK[p.level], p])
    for (const p of atlas!.places.values()) {
      const own = " " + p.key
      if (!words.some(w => own.includes(" " + w))) continue
      if (words.length > 1) { const all = " " + Cat.norm(label(p)); if (!words.every(w => all.includes(" " + w))) continue }
      out.push([(exact.has(p) || p.key === words.join(" ") ? 0 : 10) + (words.some(w => p.key.startsWith(w)) ? 0 : 5) + (p.level === "il" && words.length > 1 ? 9 : 0) + RANK[p.level] - (p.pop || 0) / 1e5, p])
    }
    return out.sort((a, b) => a[0] - b[0]).slice(0, 30).map(x => x[1])
  }, [q])
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={e => e.preventDefault()}>
        <DialogHeader><DialogTitle>Bu gönderi nerede?</DialogTitle><DialogDescription>Semt ya da şehir adı, sokak adresi veya haritadan kopyaladığın konumu yaz.</DialogDescription></DialogHeader>
        <div className="relative"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden /><Input id="placeQ" autoFocus value={q} onChange={e => { setQ(e.target.value); setExact(null) }} onKeyDown={e => { if (e.key !== "Enter") return; if (at) onPick(`@${at[1]},${at[2]}|Seçilen yer`); else if (found[0]) onPick(found[0].id); else if (q.trim().length > 3) search() }} aria-label="Yer ara" placeholder="Kadıköy" className="pl-9" /></div>
        <ul className="-mx-2 max-h-72 min-h-24 overflow-y-auto">
          {at ? <li><Button variant="secondary" size="sm" onClick={() => onPick(`@${at[1]},${at[2]}|Seçilen yer`)}><MapPin />Bu konumu kullan</Button></li> : <>
            {Array.isArray(exact) && exact.map(p => row(p, `${p.id}|${label(p).split(", ").slice(1).join(", ")}`))}
            {exact && !exact.length && <li className="px-2 py-2 text-sm text-muted-foreground">Bu adres bulunamadı. Kapı numarasını silip sokak ve şehirle dene.</li>}
            {typeof exact === "string" && exact && <li className="px-2 py-2 text-sm text-muted-foreground">{exact}</li>}
            {!exact && found.map(p => row(p))}
            {!exact && q.trim().length > 3 && <li className="px-2 py-2"><Button variant="secondary" size="sm" disabled={busy} onClick={search}><Search />{busy ? "Aranıyor…" : "Adres olarak ara"}</Button><p className="mt-1.5 text-[13px] text-muted-foreground">Yazdığın adres OpenStreetMap’e sorulur.</p></li>}
          </>}
        </ul>
        {now && <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => onPick("yok")}>Bu gönderinin yeri yok</Button>}
      </DialogContent>
    </Dialog>
  )
}
