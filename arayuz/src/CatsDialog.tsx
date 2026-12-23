import { useState } from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { now, saveSettings, set, useArchive } from "./archive"

export function CatsDialog() {
  const { panel } = useArchive()
  return (
    <Dialog open={panel === "cats"} onOpenChange={o => set({ panel: o ? "cats" : null })}>
      <DialogContent className="flex max-h-[calc(100vh-3rem)] flex-col sm:max-w-3xl"><Body /></DialogContent>
    </Dialog>
  )
}
function Body() {
  const [rows, setRows] = useState(() => now().settings.categories.map(c => ({ id: c.id, name: c.name, words: c.keywords.join(", "), first: c.first })))
  const edit = (id: string, change: object) => setRows(rows.map(r => (r.id === id ? { ...r, ...change } : r)))
  async function save() {
    const categories = rows.map(r => ({ id: r.id, ...(r.first && { first: true }), name: r.name.trim(), keywords: r.words.split(/[,\n]/).map(w => w.trim()).filter(Boolean) })).filter(c => c.name)
    const { nav } = now()
    set({ panel: null, ...(nav.kind === "cat" && !categories.some(c => c.id === nav.id) && { nav: { kind: "home" } as const }) })
    await saveSettings({ categories })
    toast("Kategoriler kaydedildi, gönderiler yeniden dağıtıldı.")
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl">Kategorileri düzenle</DialogTitle>
        <DialogDescription>Yazısında bu kelimeler geçen gönderi kategoriye kendiliğinden girer. Kelimeleri virgülle ayır. İki kategori yarışırsa gönderi “Emin olamadıklarım” listesine düşer.</DialogDescription>
      </DialogHeader>
      <ul className="-mx-6 min-h-0 flex-1 divide-y overflow-y-auto border-y px-6">
        {rows.map(r => (
          <li key={r.id} className="grid gap-2 py-3 sm:grid-cols-[12rem_1fr_auto]">
            <Input value={r.name} aria-label="Kategori adı" placeholder="Kategori adı" onChange={e => edit(r.id, { name: e.target.value })} className="font-semibold" />
            <Textarea value={r.words} aria-label={`${r.name} kelimeleri`} placeholder="kelime, başka kelime" onChange={e => edit(r.id, { words: e.target.value })} className="max-h-28 min-h-9 text-sm" />
            <Button variant="ghost" size="icon" aria-label={`${r.name} kategorisini sil`} onClick={() => setRows(rows.filter(x => x.id !== r.id))}><Trash2 /></Button>
          </li>
        ))}
      </ul>
      <DialogFooter className="sm:justify-between">
        <Button variant="secondary" onClick={() => setRows([{ id: "k" + Date.now(), name: "", words: "", first: undefined }, ...rows])}>Kategori ekle</Button>
        <Button onClick={save}>Kaydet</Button>
      </DialogFooter>
    </>
  )
}
