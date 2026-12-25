import { useState } from "react"
import { ChevronDown, Plus, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { now, saveSettings, set, useArchive } from "./archive"

export function CatsDialog() {
  const { panel } = useArchive()
  return (
    <Dialog open={panel === "cats"} onOpenChange={o => set({ panel: o ? "cats" : null })}>
      <DialogContent className="flex max-h-[calc(100vh-3rem)] flex-col sm:max-w-3xl"><Body /></DialogContent>
    </Dialog>
  )
}
type Row = { id: string; name: string; words: string; first?: boolean; tags: { key: number; name: string; words: string; old: string[] }[] }
const split = (s: string) => s.split(/[,\n]/).map(w => w.trim()).filter(Boolean)
let key = 0
function Body() {
  const [rows, setRows] = useState<Row[]>(() => now().settings.categories.map(c => ({ id: c.id, name: c.name, words: c.keywords.join(", "), first: c.first, tags: (c.tags || []).map(t => ({ key: ++key, name: t.name, words: t.words.join(", "), old: t.words })) })))
  const [open, setOpen] = useState("")
  const edit = (id: string, change: Partial<Row>) => setRows(rows.map(r => (r.id === id ? { ...r, ...change } : r)))
  async function save() {
    const categories = rows.map(r => {
      const tags = r.tags.map(t => ({ name: t.name.trim(), words: split(t.words), old: t.old })).filter(t => t.name && t.words.length)
      // Etikete yeni yazılan kelime gönderiyi kategoriye de sokar.
      const keywords = [...new Set([...split(r.words), ...tags.flatMap(t => t.words.filter(w => !t.old.includes(w)))])]
      return { id: r.id, ...(r.first && { first: true }), name: r.name.trim(), keywords, tags: tags.map(({ name, words }) => ({ name, words })) }
    }).filter(c => c.name)
    const { nav } = now()
    set({ panel: null, tag: "", ...(nav.kind === "cat" && !categories.some(c => c.id === nav.id) && { nav: { kind: "home" } as const }) })
    await saveSettings({ categories })
    toast("Kategoriler kaydedildi, gönderiler yeniden dağıtıldı.")
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl">Kategorileri düzenle</DialogTitle>
        <DialogDescription>Yazısında bu kelimeler geçen gönderi kategoriye kendiliğinden girer. Kelimeleri virgülle ayır. Etiketler kategorinin altındaki konulardır: “Hayvanlar” altında “Kedi” gibi.</DialogDescription>
      </DialogHeader>
      <ul className="-mx-6 min-h-0 flex-1 divide-y overflow-y-auto border-y px-6">
        {rows.map(r => (
          <li key={r.id} className="py-3">
            <div className="grid gap-2 sm:grid-cols-[12rem_1fr_auto]">
              <Input value={r.name} aria-label="Kategori adı" placeholder="Kategori adı" onChange={e => edit(r.id, { name: e.target.value })} className="font-semibold" />
              <Textarea value={r.words} aria-label={`${r.name} kelimeleri`} placeholder="kelime, başka kelime" onChange={e => edit(r.id, { words: e.target.value })} className="max-h-28 min-h-9 text-sm" />
              <Button variant="ghost" size="icon" aria-label={`${r.name} kategorisini sil`} onClick={() => setRows(rows.filter(x => x.id !== r.id))}><Trash2 /></Button>
            </div>
            <Button variant="ghost" size="sm" aria-expanded={open === r.id} className="mt-1 -ml-2.5 max-w-full" onClick={() => setOpen(open === r.id ? "" : r.id)}>
              <ChevronDown className={cn("transition-transform", open !== r.id && "-rotate-90")} />Etiketler<span className="min-w-0 truncate font-normal text-muted-foreground">{r.tags.map(t => t.name).join(", ") || "yok"}</span>
            </Button>
            {open === r.id && (
              <div className="mt-1 grid gap-2">
                {r.tags.map(t => {
                  const change = (c: object) => edit(r.id, { tags: r.tags.map(x => (x.key === t.key ? { ...x, ...c } : x)) })
                  return (
                    <div key={t.key} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[12rem_1fr_auto]">
                      <Input value={t.name} aria-label="Etiket adı" placeholder="Etiket adı" onChange={e => change({ name: e.target.value })} />
                      <Textarea value={t.words} aria-label={`${t.name} kelimeleri`} placeholder="kelime, başka kelime" onChange={e => change({ words: e.target.value })} className="col-span-2 row-start-2 max-h-24 min-h-9 text-sm sm:col-span-1 sm:row-start-auto" />
                      <Button variant="ghost" size="icon" aria-label={`${t.name} etiketini sil`} className="row-start-1 sm:row-start-auto" onClick={() => edit(r.id, { tags: r.tags.filter(x => x.key !== t.key) })}><X /></Button>
                    </div>
                  )
                })}
                <Button variant="outline" size="sm" className="justify-self-start" onClick={() => edit(r.id, { tags: [...r.tags, { key: ++key, name: "", words: "", old: [] }] })}><Plus />Etiket ekle</Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <DialogFooter className="sm:justify-between">
        <Button variant="secondary" onClick={() => setRows([{ id: "k" + Date.now(), name: "", words: "", tags: [] }, ...rows])}>Kategori ekle</Button>
        <Button onClick={save}>Kaydet</Button>
      </DialogFooter>
    </>
  )
}
