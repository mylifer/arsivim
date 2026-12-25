import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { ChevronRight } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { catName, num, PLATFORMS, setAccount, useArchive, who, type Item } from "./archive"
import { Initial } from "./Pic"
import { go } from "./shared"

type Account = { key: string; one: Item; n: number; none: number; last: number; cats: [string, number][] }
const SORT = { n: "En çok beğenilen", none: "En çok kategorisizi olan", last: "Son beğenilen", name: "Ada göre" }

/** Hesabın bütün gönderilerini tek seferde bir kategoriye bağlar. */
export function AccountCat({ id, name, className }: { id: string; name: string; className?: string }) {
  const { settings } = useArchive()
  return (
    <Select value={settings.authorRules[id] || "auto"} onValueChange={v => setAccount(id, name, v === "auto" ? "" : v)}>
      <SelectTrigger size="sm" aria-label={`${name} hesabının kategorisi`} className={className || "w-56"}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="auto">Kendiliğinden ayrılsın</SelectItem>
        <SelectSeparator />
        {settings.categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

export function People({ items, scroller }: { items: Item[]; scroller: React.RefObject<HTMLDivElement | null> }) {
  const [sort, setSort] = useState<keyof typeof SORT>("n")
  const list = useDeferredValue(items), box = useRef<HTMLUListElement>(null), [top, setTop] = useState(0)
  const { all, unknown } = useMemo(() => {
    const m = new Map<string, Account & { by: Map<string, number> }>()
    let unknown = 0
    for (const i of list) {
      const key = i.author && Cat.authorKey(i)
      if (!key) { unknown++; continue }
      let a = m.get(key)
      if (!a) m.set(key, (a = { key, one: i, n: 0, none: 0, last: 0, cats: [], by: new Map() }))
      a.n++
      if (i.order > a.last) { a.last = i.order; if (i.authorName || !a.one.authorName) a.one = i }
      if (i.cat) a.by.set(i.cat, (a.by.get(i.cat) || 0) + 1); else a.none++
    }
    for (const a of m.values()) a.cats = [...a.by].sort((x, y) => y[1] - x[1])
    return { all: [...m.values()], unknown }
  }, [list])
  const rows = useMemo(() => {
    const name = (a: Account) => a.one.authorName || a.one.author
    return [...all].sort((a, b) => (sort === "name" ? name(a).localeCompare(name(b), "tr") : (b[sort] as number) - (a[sort] as number)) || b.n - a.n)
  }, [all, sort])
  useLayoutEffect(() => {
    const el = box.current, page = scroller.current
    if (!el || !page) return
    const measure = () => setTop(el.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop)
    measure()
    const ro = new ResizeObserver(measure)
    for (const x of el.parentElement!.parentElement!.children) ro.observe(x)
    return () => ro.disconnect()
  }, [])
  const v = useVirtualizer({ count: rows.length, getScrollElement: () => scroller.current, scrollMargin: top, overscan: 8, estimateSize: () => 68 })
  return (
    <div id="people" className="max-w-5xl pt-2">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 basis-80 text-sm text-muted-foreground">{num(rows.length)} hesap. Birine basınca gönderileri açılır, sağdan seçtiğin kategori bütün gönderilerine uygulanır.{unknown > 0 && ` ${num(unknown)} gönderinin hesabı bilinmiyor.`}</p>
        <Select value={sort} onValueChange={x => setSort(x as "n")}>
          <SelectTrigger aria-label="Hesapları sırala" className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent align="end">{Object.entries(SORT).map(([k, t]) => <SelectItem key={k} value={k}>{t}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <ul ref={box} className="relative" style={{ height: v.getTotalSize() }}>
        {v.getVirtualItems().map(r => {
          const a = rows[r.index], i = a.one, name = i.authorName || i.author, handle = i.platform === "youtube" ? "" : who(i)
          const mix = a.cats.slice(0, 2).map(([c, n]) => `${catName(c)} ${num(n)}`).concat(a.none ? [`Kategorisiz ${num(a.none)}`] : []).join(", ")
          return (
            <li key={a.key} data-acc={a.key} className="absolute inset-x-0 top-0 flex h-[68px] items-center gap-4 border-b" style={{ transform: `translateY(${r.start - top}px)` }}>
              <button type="button" onClick={() => go({ kind: "acc", id: a.key })} className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60">
                <Initial name={name} className="size-10 text-base" />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-baseline gap-2"><span className="truncate font-semibold">{name}</span><span className="shrink truncate text-sm text-muted-foreground">{[handle !== "@" + name && handle !== name && handle, PLATFORMS[i.platform]].filter(Boolean).join(", ")}</span></span>
                  <span className="block truncate text-[13px] text-muted-foreground">{mix}</span>
                </span>
                <span className="text-sm font-semibold tabular-nums">{num(a.n)}</span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
              <AccountCat id={a.key} name={name} className="w-44 sm:w-56" />
            </li>
          )
        })}
      </ul>
    </div>
  )
}
