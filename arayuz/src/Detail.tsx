import { Fragment, useEffect, useMemo, useRef, useState } from "react"
import { ChefHat, Clock, CloudOff, ExternalLink, Folder, FolderPlus, Heart, NotebookPen, Tag, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { AT, body, colName, day, hasPic, lacksPic, patch, plays, PLATFORMS, set, setCat, similar, title, toggleIn, useArchive, who, whyText, type Item, tagsOf, dropTag } from "./archive"
import { CollectionMenu } from "./menus"
import { PlaceRow } from "./PlaceRow"
import { Elsewhere, Media, MoreMenu, Thread } from "./Media"
import { FromX } from "./FromX"
import { LinkCards } from "./LinkCards"
import { Pic } from "./Pic"
import { recipeOf } from "./recipe"
import { RecipeDialog } from "./RecipeDialog"

const Label = ({ children }: { children: React.ReactNode }) => <p className="mb-1.5 text-[13px] font-semibold text-muted-foreground">{children}</p>

export function CatSelect({ item }: { item: Item }) {
  const { settings } = useArchive()
  return (
    <Select value={item.cat || (item.maybe ? "" : "none")} onValueChange={v => setCat([item], v)}>
      <SelectTrigger aria-label="Kategori" className="w-full font-semibold data-[size=default]:h-10"><SelectValue placeholder="Kategori seç" /></SelectTrigger>
      <SelectContent>
        {settings.categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
        <SelectItem value="none">Kategorisiz</SelectItem>
      </SelectContent>
    </Select>
  )
}

const GONE = {
  "": "Silinmiş ya da gizlenmiş olabilir.", deleted: "Gönderi silinmiş.", account: "Paylaşan hesap kapanmış ya da askıya alınmış.",
  private: "Gizliye alınmış, yeniden açılabilir. Ayda bir yeniden bakılır.",
}
/** wide: resim solda büyük, bilgiler sağda. pane: listenin yanındaki geniş sütun. */
export function Detail({ item: i, wide = false, pane = false }: { item: Item; wide?: boolean; pane?: boolean }) {
  const s = useArchive()
  const [full, setFull] = useState(false)
  const [note, setNote] = useState(i.note || "")
  const [tag, setTag] = useState("")
  const [about, setAbout] = useState(false)
  const [cook, setCook] = useState(false)
  const [adding, setAdding] = useState<"" | "tag" | "note">("")
  const pending = useRef<{ id: string; note: string } | null>(null)
  const flush = () => {
    if (!pending.current) return
    const { id, note } = pending.current
    pending.current = null
    patch([id], { note: note.trim() })
  }
  useEffect(() => { setFull(false); setNote(i.note || ""); setTag(""); setCook(false); setAbout(false); setAdding(""); return flush }, [i.id])
  useEffect(() => { const t = setTimeout(flush, 600); return () => clearTimeout(t) }, [note])
  const [near, setNear] = useState<Item[]>([])
  useEffect(() => { let on = true; setNear([]); similar(i, 6).then(l => { if (on) setNear(l) }); return () => { on = false } }, [i.id, s.items.length])
  const allTags = useMemo(() => [...new Set(s.items.flatMap(x => x.tags || []))].sort((a, b) => a.localeCompare(b, "tr")), [s.items])
  const head = title(i), text = body(i), long = text.length > head.length + 3 || head.length > 140
  const pic = hasPic(i, s.pics) || s.videos.has(i.id)
  // X'ten gösterilen tweet, resmi o sırada arşive girse de açık kaldıkça aynı kutuda kalır.
  const fromX = useRef("")
  if (!pic && lacksPic(i)) fromX.current = i.id
  const live = fromX.current === i.id && !i.gone
  const media = !live && (pic || plays(i))
  const recipe = recipeOf(i), tags = tagsOf(i), cols = (i.cols || []).filter(c => s.settings.collections.some(x => x.id === c))
  const addTag = (e: React.FormEvent) => {
    e.preventDefault()
    const t = tag.replace(/^#/, "").trim().replace(/\s+/g, "-")
    if (t) toggleIn([i], "tags", t, true)
    setTag("")
  }
  const info = (
    <div className={cn("flex flex-col gap-4", wide && "min-h-0 overflow-y-auto p-6 pt-14")}>
      {live && !wide && <div className="h-105 overflow-hidden rounded-xl border"><FromX item={i} /></div>}
      {media && !wide && <div className={cn("relative overflow-hidden rounded-xl", i.platform === "youtube" ? "aspect-video" : pane ? "h-[min(56vh,560px)] bg-muted" : "h-75")}><Media item={i} className={pane ? "object-contain" : undefined} /></div>}
      <div>
        <p className={cn("text-lg leading-snug font-semibold tracking-[-.01em] [overflow-wrap:anywhere]", !full && "line-clamp-4")}>{full ? null : head}</p>
        {full && <p className="max-h-72 overflow-y-auto text-[15px] whitespace-pre-line [overflow-wrap:anywhere]">{text}</p>}
        {long && <button type="button" className="mt-1 text-sm font-medium underline underline-offset-4 hover:no-underline" onClick={() => setFull(!full)}>{full ? "Kısalt" : "Yazının tamamı"}</button>}
        {i.desc && about && <p className="mt-2 max-h-72 overflow-y-auto text-sm whitespace-pre-line [overflow-wrap:anywhere]">{i.desc}</p>}
        {i.desc && <button type="button" className="mt-1 text-sm font-medium underline underline-offset-4 hover:no-underline" onClick={() => setAbout(!about)}>{about ? "Açıklamayı kapat" : "Videonun açıklaması"}</button>}
        <p className="mt-1 text-sm text-muted-foreground">{[who(i), i.likedAt ? `${day(i.likedAt)} beğenildi` : i.platform === "web" && !i.date ? "" : day(i.date)].filter(Boolean).join(", ")}</p>
      </div>
      {i.gone && <p className="flex gap-2.5 rounded-lg bg-secondary px-3 py-2.5 text-sm"><CloudOff className="mt-0.5 size-4 shrink-0" aria-hidden /><span>{day(i.gone)} tarihinde {PLATFORMS[i.platform]} bu gönderiyi artık göstermiyordu. {GONE[i.goneWhy || ""]}{(i.text || pic) && <> Yazısı{s.videos.has(i.id) ? ", resmi ve videosu" : pic && " ve resmi"} arşivinde duruyor.</>}</span></p>}
      {!!i.links?.length && <LinkCards item={i} />}
      {!!i.gone && <Elsewhere item={i} />}
      {!!i.eyes?.length && <p id="eyes" className="text-sm text-muted-foreground">Resimde görünenler: {i.eyes.map((w, n) => <Fragment key={w}>{n > 0 && ", "}<button type="button" className="font-medium text-foreground underline underline-offset-4 hover:no-underline" title="Bunu ara" onClick={() => set({ q: w, nav: { kind: "all" }, tag: "", open: null })}>{w}</button></Fragment>)}</p>}
      {i.picText && <details className="text-sm"><summary className="cursor-pointer font-medium underline underline-offset-4 hover:no-underline">Resimdeki yazı</summary><p className="mt-2 max-h-60 overflow-y-auto whitespace-pre-line select-text [overflow-wrap:anywhere]">{i.picText}</p></details>}
      <Thread item={i} />
      {recipe && <Button size="lg" onClick={() => setCook(true)}><ChefHat />Tarif olarak aç</Button>}
      {recipe && cook && <RecipeDialog item={i} recipe={recipe} onClose={() => setCook(false)} />}
      <div className="flex gap-2">
        <Button asChild size="lg" className="flex-1 bg-foreground text-background hover:bg-foreground/85"><a href={i.url} target="_blank" rel="noreferrer"><ExternalLink />{AT[i.platform]} aç</a></Button>
        <Button variant="outline" size="icon-lg" aria-label="Favori" aria-pressed={!!i.fav} title="Favori" onClick={() => patch([i.id], { fav: !i.fav })}><Heart className={cn("size-5", i.fav && "fill-current")} /></Button>
        <Button variant="outline" size="icon-lg" aria-label="Sonra bak" aria-pressed={!!i.later} title="Sonra bak" className={cn(i.later && "bg-foreground text-background hover:bg-foreground/85 hover:text-background")} onClick={() => patch([i.id], { later: !i.later })}><Clock className="size-5" /></Button>
        <MoreMenu item={i} />
      </div>
      <div>
        <CatSelect item={i} />
        <p className="mt-1.5 text-[13px] text-muted-foreground">{whyText(i)}</p>
      </div>
      <PlaceRow item={i} />
      {cols.length > 0 && <div>
        <Label>Koleksiyonlar</Label>
        <div className="flex flex-wrap gap-1.5">{cols.map(c => (
          <span key={c} className="flex items-center gap-1.5 rounded-md bg-secondary py-1 pr-1 pl-2.5 text-[13px] font-medium"><Folder className="size-3.5" aria-hidden />{colName(c)}
            <Button variant="ghost" size="icon-xs" className="size-5" aria-label={colName(c) + " koleksiyonundan çıkar"} onClick={() => toggleIn([i], "cols", c, false)}><X /></Button></span>
        ))}</div>
      </div>}
      {(tags.length > 0 || adding === "tag") && <div>
        <Label>Etiketler</Label>
        <div className="flex flex-wrap gap-1.5">
          {tags.map(t => (
            <span key={t} className="flex items-center gap-0.5 rounded-md bg-secondary py-1 pr-1 pl-2.5 text-[13px] font-medium">
              <button type="button" className="hover:underline" title="Bu etiketi göster" onClick={() => (i.tags?.includes(t) || !i.cat ? set({ q: "#" + t, nav: { kind: "all" }, tag: "" }) : set({ nav: { kind: "cat", id: i.cat }, tag: t, open: null }))}>{t}</button>
              <Button variant="ghost" size="icon-xs" className="size-5" aria-label={t + " etiketini sil"} onClick={() => dropTag(i, t)}><X /></Button>
            </span>
          ))}
          {adding === "tag" && <form onSubmit={addTag} className="min-w-28 flex-1">
            <Input autoFocus value={tag} onChange={e => setTag(e.target.value)} onBlur={() => !tag && setAdding("")} list="tags" aria-label="Etiket adı" placeholder="Etiket yaz, Enter’a bas" className="h-7 px-2.5 text-[13px] md:text-[13px]" />
            <datalist id="tags">{allTags.map(t => <option key={t} value={t} />)}</datalist>
          </form>}
        </div>
      </div>}
      {(note || adding === "note") && <label className="block"><Label>Notum</Label>
        <Textarea autoFocus={adding === "note"} value={note} rows={2} placeholder="Neden sakladın?" onChange={e => { setAdding("note"); setNote(e.target.value); pending.current = { id: i.id, note: e.target.value } }} className="min-h-16 resize-none text-sm" />
      </label>}
      <div>
        <Label>Ekle</Label>
        <div role="group" aria-label="Ekle" className="flex flex-wrap gap-1.5">
          <CollectionMenu items={[i]}><Button variant="outline" size="xs" className="h-7" aria-label="Koleksiyona ekle"><FolderPlus />Koleksiyon</Button></CollectionMenu>
          {adding !== "tag" && <Button variant="outline" size="xs" className="h-7" aria-label="Etiket ekle" onClick={() => setAdding("tag")}><Tag />Etiket</Button>}
          {!note && adding !== "note" && <Button variant="outline" size="xs" className="h-7" aria-label="Not ekle" onClick={() => setAdding("note")}><NotebookPen />Not</Button>}
          <PlaceRow item={i} add />
        </div>
      </div>
      {near.length > 0 && (
        <div>
          <Label>Benzer gönderiler</Label>
          <div className="grid grid-cols-3 gap-2">
            {near.map(n => <button key={n.id} type="button" aria-label={title(n).slice(0, 80)} title={title(n).slice(0, 160)} onClick={() => set({ open: n.id })} className="relative block aspect-square overflow-hidden rounded-[10px] outline-none focus-visible:ring-3 focus-visible:ring-ring/60 [&_.tile]:p-2 [&_.tile]:text-[11px]"><Pic item={n} /></button>)}
          </div>
        </div>
      )}
    </div>
  )
  if (!wide) return info
  return (
    <div className={cn("grid max-h-[calc(100vh-4rem)] overflow-y-auto md:overflow-hidden", (media || live) && "md:h-[min(700px,calc(100vh-4rem))] md:grid-cols-[minmax(0,1fr)_370px]")}>
      {live && <div className="h-[60vh] bg-muted md:h-full md:min-h-0"><FromX item={i} /></div>}
      {media && <div className="relative h-[45vh] bg-[#161816] md:h-full"><Media item={i} className="bg-transparent object-contain" /></div>}
      {info}
    </div>
  )
}
