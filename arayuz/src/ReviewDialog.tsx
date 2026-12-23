import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { body, catName, hasPic, now, num, patch, sorted, useArchive, who } from "./archive"
import { Pic } from "./Pic"

/** Emin olunamayan gönderileri tek tek sorar. */
export function ReviewDialog({ onClose }: { onClose: () => void }) {
  const s = useArchive()
  const [queue] = useState(() => sorted(now().items.filter(i => i.maybe), "new").map(i => i.id))
  const [at, setAt] = useState(0)
  const i = s.items.find(x => x.id === queue[at])
  const answer = async (cat: string) => { if (i) { await patch([i.id], { manualCat: cat }); setAt(at + 1) } }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!i || e.repeat || (e.target as Element).closest?.("button") && e.key === "Enter") return
      if (e.key === "Enter" && i.maybe) { e.preventDefault(); answer(i.maybe) }
      if (e.key === "ArrowRight") setAt(at + 1)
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
          <DialogDescription>{i ? `${num(at + 1)} / ${num(queue.length)}. Tahmin doğruysa Enter’a bas, bilmiyorsan geç.` : "Geçtiklerin “Emin olamadıklarım” listesinde duruyor."}</DialogDescription>
        </DialogHeader>
        {i ? (
          <div className="grid gap-6 sm:grid-cols-[15rem_1fr]">
            <div>
              <div className="h-60 overflow-hidden rounded-xl"><Pic item={i} large /></div>
              <p className="mt-2 text-sm text-muted-foreground">{who(i)}</p>
              {hasPic(i, s.pics) && <p className="mt-1 max-h-36 overflow-y-auto text-sm whitespace-pre-line [overflow-wrap:anywhere]">{body(i)}</p>}
            </div>
            <div className="flex flex-col gap-3">
              {i.maybe && <Button size="lg" className="self-start" onClick={() => answer(i.maybe!)}>Evet, {catName(i.maybe)}</Button>}
              {!i.maybe && <p className="text-sm font-medium">Seçtiğin: {catName(i.cat)}</p>}
              <p className="text-sm text-muted-foreground">Değilse doğrusunu seç:</p>
              <div className="flex flex-wrap gap-1.5">
                {s.settings.categories.filter(c => c.id !== i.maybe).map(c => <Button key={c.id} size="sm" variant="secondary" onClick={() => answer(c.id)}>{c.name}</Button>)}
                <Button size="sm" variant="outline" onClick={() => answer("none")}>Hiçbiri</Button>
              </div>
              <div className="mt-auto flex gap-2 pt-3">
                <Button variant="ghost" disabled={!at} onClick={() => setAt(at - 1)}>Geri dön</Button>
                <Button variant="ghost" onClick={() => setAt(at + 1)}>Geç</Button>
              </div>
            </div>
          </div>
        ) : <Button className="justify-self-start" onClick={onClose}>Kapat</Button>}
      </DialogContent>
    </Dialog>
  )
}
