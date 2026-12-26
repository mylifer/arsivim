import { useEffect, useRef, useState } from "react"
import { ArchiveX, Check, Heart, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { daily, day, hasPic, judge, lacksPic, num, PLATFORMS, title, unjudge, useArchive, who, type Daily as Set10, type Item } from "./archive"
import { Pic, VideoMark } from "./Pic"

const RING = "outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
/** Günün seçkisi: eski beğenilerden on tanesi, tek tıkla ya da 1, 2, 3 tuşlarıyla ayıklanır. */
export function Daily({ onOpen }: { onOpen: (i: Item) => void }) {
  const { items, pics } = useArchive()
  const [d, setD] = useState<Set10>(daily), box = useRef<HTMLElement>(null), busy = useRef(false)
  useEffect(() => {
    // Gece yarısından sonra açık kalan sayfa yeni günün onunu gösterir.
    const t = setInterval(() => setD(was => { const n = daily(); return n.day === was.day && was.ids.length ? was : n }), 60000)
    return () => clearInterval(t)
  }, [])
  const past = new Set(d.done.map(x => x.id)), left = d.ids.flatMap(id => (past.has(id) ? [] : items.find(i => i.id === id) || []))
  const i = left[0], total = d.done.length + left.length
  if (!total) return null
  const run = async (f: () => Promise<Set10>) => { if (busy.current) return; busy.current = true; try { setD(await f()) } finally { busy.current = false } }
  const say = (what: "keep" | "fav" | "out") => i && run(() => judge(d, i, what))
  const n = (w: string) => d.done.filter(x => x.what === w).length
  const undo = d.done.length > 0 && <Button size="lg" variant="ghost" onClick={() => run(() => unjudge(d))}><Undo2 />Geri al</Button>
  const onKey = (e: React.KeyboardEvent) => {
    const what = ({ 1: "keep", 2: "fav", 3: "out" } as const)[e.key as "1"]
    if (what && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); say(what) }
  }
  return (
    <section ref={box} id="daily" tabIndex={-1} onKeyDown={onKey} aria-label="Günün seçkisi" className="col-span-12 flex min-w-0 flex-col overflow-hidden rounded-[18px] bg-tint outline-none @2xl:flex-row">
      {i && <button type="button" data-lacks={lacksPic(i) ? i.id : undefined} onClick={() => onOpen(i)} aria-label="Gönderiyi aç" className={cn("relative h-[260px] shrink-0 overflow-hidden @2xl:h-auto @2xl:min-h-[290px] @2xl:w-[42%]", RING)}><span className="absolute inset-0"><Pic key={i.id} item={i} large={i.platform === "x"} /></span><VideoMark item={i} /></button>}
      <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-2 px-6 py-6 @2xl:px-9">
        <div className="flex w-full items-baseline justify-between gap-3"><h3 className="text-xl leading-tight font-bold tracking-[-.02em]">Günün seçkisi</h3><span role="status" className="text-muted-foreground">{num(d.done.length)} / {num(total)}</span></div>
        {i ? <>
          <p className="mt-2 text-sm font-semibold text-mark">{d.labels[i.id] || "Eski beğenilerinden"}</p>
          <p className={cn("line-clamp-3 min-h-[2lh] font-bold tracking-[-.02em] [overflow-wrap:anywhere]", title(i).length > 70 ? "text-lg leading-snug" : "text-2xl leading-[1.2]")}>{hasPic(i, pics) || title(i).length < 200 ? title(i) : who(i)}</p>
          <p className="text-sm text-muted-foreground">{[who(i), PLATFORMS[i.platform], day(i.likedAt || i.date)].filter(Boolean).join(", ")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="lg" onClick={() => say("keep")}><Check />Kalsın</Button>
            <Button size="lg" variant="secondary" className="bg-background hover:bg-background/70" onClick={() => say("fav")}><Heart />Favori</Button>
            <Button size="lg" variant="secondary" className="bg-background hover:bg-background/70" onClick={() => say("out")}><ArchiveX />Çıkar</Button>
            {undo}
          </div>
          <p className="mt-1 text-[13px] text-muted-foreground">Klavyede 1 kalsın, 2 favori, 3 çıkar. Çıkarsan da sitedeki beğenin durur.</p>
        </> : <>
          <p className="mt-2 text-2xl leading-[1.2] font-bold tracking-[-.02em]">Bugünlük bu kadar</p>
          <p className="text-muted-foreground">{[n("keep") && `${n("keep")} tanesi kaldı`, n("fav") && `${n("fav")} tanesi favorilere eklendi`, n("out") && `${n("out")} tanesi arşivden çıktı`].filter(Boolean).join(", ")}. Yarın yenileri gelecek.</p>
          <div className="mt-2">{undo}</div>
        </>}
      </div>
    </section>
  )
}
