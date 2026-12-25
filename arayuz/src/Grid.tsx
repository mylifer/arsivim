import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { Clock, CloudOff, Heart } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"
import { catName, hasPic, lacksPic, meant, num, now, patch, PLATFORMS, set, title, useArchive, who, type Item } from "./archive"
import { Pic, VideoMark } from "./Pic"

type Row = { head: string; cat?: string; items: Item[] } | { cells: Item[] }
const months = new Map<string, string>()
function when(i: Item, byYear: boolean) {
  if (!i.date) return "Tarihi bilinmeyenler"
  if (byYear) return String(new Date(i.date).getFullYear())
  const d = new Date(i.date), k = `${d.getFullYear()}-${d.getMonth()}`
  if (!months.has(k)) { const s = d.toLocaleDateString("tr", { month: "long", year: "numeric" }); months.set(k, s[0].toLocaleUpperCase("tr") + s.slice(1)) }
  return months.get(k)!
}
/** Açık gönderiden listedeki öncekine ya da sonrakine geçer. */
export const nav: { step: ((d: 1 | -1) => void) | null } = { step: null }
let anchor: string | null = null // shift ile aralık seçmek için son işaretlenen
export function pick(list: Item[], id: string, on: boolean, range: boolean) {
  const picked = new Set(now().picked)
  const a = range && anchor ? list.findIndex(i => i.id === anchor) : -1, b = list.findIndex(i => i.id === id)
  for (const i of a < 0 ? [list[b]] : list.slice(Math.min(a, b), Math.max(a, b) + 1)) on ? picked.add(i.id) : picked.delete(i.id)
  anchor = id
  set({ picked })
}

/** Binlerce gönderiyi kasmadan gösterir: yalnızca ekrandaki satırlar çizilir. */
export function Grid({ items, scroller, captions = false }: { items: Item[]; scroller: React.RefObject<HTMLDivElement | null>; captions?: boolean }) {
  const s = useArchive()
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0), [top, setTop] = useState(0)
  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current || !scroller.current) return
      setWidth(box.current.clientWidth)
      setTop(box.current.getBoundingClientRect().top - scroller.current.getBoundingClientRect().top + scroller.current.scrollTop)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(box.current!); ro.observe(box.current!.parentElement!)
    return () => ro.disconnect()
  }, [scroller])
  const gap = captions ? 16 : 8, min = captions ? 230 : 150
  const cols = Math.max(2, Math.floor((width + gap) / (min + gap)))
  const cellW = (width - gap * (cols - 1)) / cols
  const picH = Math.round(captions ? cellW * 0.625 : s.platform === "youtube" ? cellW * 0.5625 : cellW)
  const rowH = picH + (captions ? 66 : 0) + gap
  const rank = meant(s), unsure = s.nav.kind === "unsure"
  const byMonth = s.sort.startsWith("date") && !meant(s)

  // Emin olunamayanlar tahmine göre öbeklenir ki toplu onaylanabilsin.
  const list = useMemo(() => {
    if (!unsure || rank) return items
    const n = new Map<string, number>()
    for (const i of items) n.set(i.maybe!, (n.get(i.maybe!) || 0) + 1)
    return [...items].sort((a, b) => n.get(b.maybe!)! - n.get(a.maybe!)! || a.maybe!.localeCompare(b.maybe!))
  }, [items, unsure, rank])
  const rows = useMemo(() => {
    const out: Row[] = []
    // Aylara bölünce satırlar boş kalıyorsa yıllara bölünür.
    const byYear = byMonth && new Set(list.map(i => when(i, false))).size * cols * 1.5 > list.length
    let head = "", group: Extract<Row, { head: string }> | null = null
    for (const i of list) {
      const h = unsure && !rank ? `${catName(i.maybe)} olabilir` : byMonth ? when(i, byYear) : ""
      const last = out.at(-1)
      if (h && h !== head) { head = h; out.push((group = { head: h, cat: unsure ? i.maybe! : undefined, items: [] })); out.push({ cells: [i] }) }
      else if (last && "cells" in last && last.cells.length < cols) last.cells.push(i)
      else out.push({ cells: [i] })
      group?.items.push(i)
    }
    return out
  }, [list, cols, unsure, byMonth])

  const v = useVirtualizer({
    count: width ? rows.length : 0, getScrollElement: () => scroller.current, scrollMargin: top, overscan: 4,
    estimateSize: n => ("head" in rows[n] ? (n ? 58 : 34) : rowH),
  })
  useLayoutEffect(() => { v.measure() }, [rowH, rows])

  // Kategorisi değişen gönderi listeden düşer: yeri hatırlanır ki gezinme oradan sürsün.
  const place = useRef(0)
  useEffect(() => {
    const at = list.findIndex(i => i.id === s.open)
    if (at >= 0) place.current = at
  }, [list, s.open])
  useEffect(() => {
    nav.step = d => {
      const at = list.findIndex(i => i.id === now().open), next = list[at < 0 ? place.current + (d > 0 ? 0 : -1) : at + d]
      if (!next) return
      set({ open: next.id })
      v.scrollToIndex(rows.findIndex(r => "cells" in r && r.cells.includes(next)), { align: "auto" })
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || !now().open || e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as Element).closest?.("input, textarea, [role=menu], [role=combobox], [role=listbox], [role=dialog]:not([data-detail])")) return
      e.preventDefault()
      nav.step!(e.key === "ArrowRight" ? 1 : -1)
    }
    addEventListener("keydown", onKey)
    return () => { removeEventListener("keydown", onKey); nav.step = null }
  }, [list, rows, v])
  const onPick = useCallback((id: string, on: boolean, range: boolean) => pick(list, id, on, range), [list])
  const picking = s.picked.size > 0

  return (
    <div ref={box} className="relative w-full" style={{ height: v.getTotalSize() }}>
      {v.getVirtualItems().map(r => {
        const row = rows[r.index]
        return (
          <div key={r.key} className="absolute inset-x-0 top-0" style={{ transform: `translateY(${r.start - top}px)`, height: r.size }}>
            {"head" in row ? (
              <div className={cn("flex h-full items-end gap-3 pb-2.5", captions && "pb-3")}>
                <h3 className="text-[15px] font-semibold">{row.head}</h3>
                {row.cat && (
                  <>
                    <span className="text-sm text-muted-foreground">{num(row.items.length)}</span>
                    <Button size="xs" variant="outline" onClick={() => patch(row.items.map(i => i.id), { manualCat: row.cat })}>Hepsi doğru</Button>
                  </>
                )}
              </div>
            ) : (
              <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap }}>
                {row.cells.map(i => <Cell key={i.id} item={i} h={picH} caption={captions} open={s.open === i.id} picked={s.picked.has(i.id)} picking={picking} onPick={onPick} pic={s.pics.has(i.id)} />)}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

const Cell = memo(function Cell({ item: i, h, caption, open, picked, picking, onPick }: {
  item: Item; h: number; caption: boolean; open: boolean; picked: boolean; picking: boolean; pic: boolean; onPick: (id: string, on: boolean, range: boolean) => void
}) {
  return (
    <div className="group relative min-w-0" data-lacks={lacksPic(i) ? i.id : undefined}>
      <button
        type="button" title={caption ? undefined : title(i).slice(0, 160)} aria-label={`${title(i).slice(0, 80)}, ${PLATFORMS[i.platform]}`} aria-pressed={open}
        onClick={e => (picking || e.metaKey || e.ctrlKey || e.shiftKey ? onPick(i.id, !picked, e.shiftKey) : set({ open: i.id }))}
        className="block w-full rounded-[10px] text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
      >
        <span className="relative block overflow-hidden rounded-[10px]" style={{ height: h }}>
          <Pic item={i} />
          <VideoMark item={i} />
          <span className={cn("absolute flex gap-1.5", hasPic(i, now().pics) ? "bottom-2 left-2 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,.7)]" : "right-2.5 bottom-2 text-muted-foreground [&_svg]:size-4")}>
            {i.fav && <Heart className="size-5 fill-current" aria-label="Favori" />}
            {i.later && <Clock className="size-5" aria-label="Sonra bak" />}
            {!!i.gone && <CloudOff className="size-5" aria-label="Silinmiş ya da gizlenmiş" />}
          </span>
          {(open || picked) && <span className="absolute inset-0 rounded-[10px] ring-4 ring-primary ring-inset" />}
        </span>
        {caption && (
          <span className="mt-2 block">
            <span className="line-clamp-1 font-medium [overflow-wrap:anywhere]">{hasPic(i, now().pics) ? title(i) : catName(i.cat)}</span>
            <span className="block truncate text-[13px] text-muted-foreground">{PLATFORMS[i.platform]}</span>
          </span>
        )}
      </button>
      <span className={cn("absolute top-0 right-0 p-2 opacity-0 transition-opacity group-hover:opacity-100 has-focus-visible:opacity-100", (picking || picked) && "opacity-100")}>
        <Checkbox checked={picked} aria-label={"Seç: " + title(i).slice(0, 60)} onClick={e => { e.preventDefault(); onPick(i.id, !picked, e.shiftKey) }} className="size-5 border-white bg-black/35 shadow-[0_0_0_1px_rgba(0,0,0,.25)] dark:bg-black/45 dark:data-[state=checked]:bg-primary" />
      </span>
    </div>
  )
})
