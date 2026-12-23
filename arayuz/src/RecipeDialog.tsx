import { useEffect, useState } from "react"
import { Check, ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { AT, hasPic, title, useArchive, who, type Item } from "./archive"
import { Pic } from "./Pic"
import type { Recipe } from "./recipe"

const Line = ({ k, n, done, flip, children }: { done: Set<string>; flip: (k: string) => void; k: string; n?: number; children: React.ReactNode }) => (
  <li><button type="button" role="checkbox" aria-checked={done.has(k)} onClick={() => flip(k)} className={cn("flex w-full gap-3.5 rounded-lg px-2.5 py-2 text-left text-lg leading-snug outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60", done.has(k) && "text-muted-foreground line-through")}>
    <span aria-hidden className={cn("mt-px grid size-6 shrink-0 place-items-center rounded-full border text-[13px] font-semibold tabular-nums", done.has(k) && "border-primary bg-primary text-primary-foreground")}>{done.has(k) ? <Check className="size-4" /> : n}</span>
    <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
  </button></li>
)
/** Mutfakta uzaktan okunacak sade sayfa: malzemeler işaretlenir, ekran kararmaz. */
export function RecipeDialog({ item: i, recipe: r, onClose }: { item: Item; recipe: Recipe; onClose: () => void }) {
  const { pics } = useArchive()
  const [done, setDone] = useState<Set<string>>(new Set())
  const flip = (k: string) => { const d = new Set(done); d.delete(k) || d.add(k); setDone(d) }
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, on = true
    const take = () => { if (!document.hidden) navigator.wakeLock?.request("screen").then(l => { if (on) lock = l; else l.release() }).catch(() => {}) }
    take()
    document.addEventListener("visibilitychange", take)
    return () => { on = false; document.removeEventListener("visibilitychange", take); lock?.release() }
  }, [])
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent data-recipe className="block max-h-[calc(100vh-2rem)] overflow-y-auto p-6 sm:max-w-5xl sm:p-9">
        <div className="flex items-start gap-5 pr-8">
          {hasPic(i, pics) && <div className="hidden size-28 shrink-0 overflow-hidden rounded-xl sm:block"><Pic item={i} /></div>}
          <div>
            <DialogTitle className="line-clamp-3 text-[28px] leading-tight tracking-[-.02em] [overflow-wrap:anywhere]">{title(i)}</DialogTitle>
            <DialogDescription className="mt-1.5 text-[15px]">{who(i)}. Kullandığın malzemeye ya da bitirdiğin adıma basınca üstü çizilir.</DialogDescription>
          </div>
        </div>
        <div className="mt-7 grid gap-x-10 gap-y-7 md:grid-cols-[2fr_3fr]">
          <section>
            <h3 className="px-2.5 text-xl font-bold">Malzemeler</h3>
            {r.ingredients.map((g, a) => <div key={a} className="mt-2">{g.head && !title(i).startsWith(g.head) && <h4 className="px-2.5 pt-2 pb-1 font-semibold text-muted-foreground">{g.head}</h4>}<ul>{g.list.map((x, b) => <Line done={done} flip={flip} key={b} k={`m${a}-${b}`}>{x}</Line>)}</ul></div>)}
          </section>
          <section>
            <h3 className="px-2.5 text-xl font-bold">Yapılışı</h3>
            {r.steps.length ? <ol className="mt-2">{r.steps.map((x, n) => <Line done={done} flip={flip} key={n} k={"a" + n} n={n + 1}>{x}</Line>)}</ol>
              : <p className="mt-3 px-2.5 text-lg text-muted-foreground">Yapılışı yazıda yok. Büyük olasılıkla {i.kind === "video" || i.platform === "youtube" ? "videoda" : "gönderide"} anlatılıyor.</p>}
            <Button asChild variant="secondary" className="mt-4 ml-2.5"><a href={i.url} target="_blank" rel="noreferrer"><ExternalLink />{AT[i.platform]} aç</a></Button>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  )
}
