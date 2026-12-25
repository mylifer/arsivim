import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"
import { body, catName, hasPic, learn, now, num, patch, saveSettings, sorted, useArchive, who, type Item } from "./archive"
import { Pic } from "./Pic"

const open = (i: Item) => !i.cat && !i.manualCat
/** Sorulacak gönderiler. Çok gönderisi olan hesaplar önce gelir: tek cevap hepsini yerleştirir. */
export function questions(items: Item[]) {
  const n = new Map<string, number>(), asked = new Set<string>()
  for (const i of items) if (open(i) && i.author) n.set(Cat.authorKey(i), (n.get(Cat.authorKey(i)) || 0) + 1)
  const list = sorted(items.filter(i => i.maybe), "new"), size = (i: Item) => n.get(Cat.authorKey(i)) || 1
  const first = new Set(list.filter(i => { const k = Cat.authorKey(i); if (size(i) < 2 || asked.has(k)) return false; asked.add(k); return true }).sort((a, b) => size(b) - size(a)))
  return [...first, ...list.filter(i => !first.has(i))]
}
/** Emin olunamayan gönderileri sorar. */
export function ReviewDialog({ onClose }: { onClose: () => void }) {
  const s = useArchive()
  const [queue] = useState(() => questions(now().items).map(i => i.id))
  const [all, setAll] = useState(true)
  const [at, setAt] = useState(0)
  const i = s.items.find(x => x.id === queue[at])
  const key = i ? Cat.authorKey(i) : "", others = i?.author ? s.items.filter(x => x.id !== i.id && open(x) && Cat.authorKey(x) === key) : []
  // Hesapla birlikte yerleşenler bir daha sorulmaz.
  const step = (from: number) => { let n = from + 1; while (n < queue.length && !now().items.find(x => x.id === queue[n])?.maybe) n++; setAt(n) }
  const answer = async (cat: string) => {
    if (!i) return
    await patch([i.id], { manualCat: cat })
    if (all && others.length && cat !== "none") await saveSettings({ authorRules: { ...now().settings.authorRules, [key]: cat } })
    step(at)
  }
  useEffect(() => () => { learn() }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!i || e.repeat || (e.target as Element).closest?.("button") && e.key === "Enter") return
      if (e.key === "Enter" && i.maybe) { e.preventDefault(); answer(i.maybe) }
      if (e.key === "ArrowRight") step(at)
      if (e.key === "ArrowLeft" && at) setAt(at - 1)
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  })
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[calc(100vh-3rem)] overflow-y-auto sm:max-w-3xl" onOpenAutoFocus={e => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="text-xl">{i ? "Bu gönderi nereye ait?" : "Hepsine baktın"}</DialogTitle>
          <DialogDescription>{i ? `${num(s.items.filter(x => x.maybe).length)} gönderi kaldı. Tahmin doğruysa Enter’a bas, bilmiyorsan geç.` : "Geçtiklerin “Emin olamadıklarım” listesinde duruyor."}</DialogDescription>
        </DialogHeader>
        {i ? (
          <div className="grid gap-6 sm:grid-cols-[15rem_1fr]">
            <div>
              <div className="h-60 overflow-hidden rounded-xl"><Pic item={i} large /></div>
              <p className="mt-2 text-sm text-muted-foreground">{who(i)}</p>
              {hasPic(i, s.pics) && <p className="mt-1 max-h-36 overflow-y-auto text-sm whitespace-pre-line [overflow-wrap:anywhere]">{body(i)}</p>}
            </div>
            <div className="flex flex-col gap-3">
              {others.length > 0 && (
                <label className="flex items-center gap-3 rounded-lg bg-muted px-3 py-2.5 text-sm">
                  <Switch checked={all} onCheckedChange={setAll} />
                  <span>Bu hesabın yeri belli olmayan {num(others.length)} gönderisine de uygula</span>
                </label>
              )}
              {i.maybe && <Button size="lg" className="self-start" onClick={() => answer(i.maybe!)}>Evet, {catName(i.maybe)}</Button>}
              {!i.maybe && <p className="text-sm font-medium">Seçtiğin: {catName(i.cat)}</p>}
              <p className="text-sm text-muted-foreground">Değilse doğrusunu seç:</p>
              <div className="flex flex-wrap gap-1.5">
                {s.settings.categories.filter(c => c.id !== i.maybe).map(c => <Button key={c.id} size="sm" variant="secondary" onClick={() => answer(c.id)}>{c.name}</Button>)}
                <Button size="sm" variant="outline" onClick={() => answer("none")}>Hiçbiri</Button>
              </div>
              <div className="mt-auto flex gap-2 pt-3">
                <Button variant="ghost" disabled={!at} onClick={() => setAt(at - 1)}>Geri dön</Button>
                <Button variant="ghost" onClick={() => step(at)}>Geç</Button>
              </div>
            </div>
          </div>
        ) : <Button className="justify-self-start" onClick={onClose}>Kapat</Button>}
      </DialogContent>
    </Dialog>
  )
}
