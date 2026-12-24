import { useMemo, useState } from "react"
import { cn } from "@/lib/utils"
import { catName, num, PLATFORMS, set, twins, useArchive, who, type Item, type Platform } from "./archive"
import { go } from "./shared"

const count = <K,>(items: Item[], key: (i: Item) => K | "" | null | undefined | 0) => {
  const m = new Map<K, number>()
  for (const i of items) { const k = key(i); if (k) m.set(k as K, (m.get(k as K) || 0) + 1) }
  return m
}
const Tile = ({ n, label, onClick }: { n: number; label: string; onClick?: () => void }) => {
  const inner = <><span className="block text-[28px] leading-tight font-semibold tracking-[-.02em]">{num(n)}</span><span className="text-sm text-muted-foreground">{label}</span></>
  return onClick && n ? <button type="button" onClick={onClick} className="rounded-xl bg-secondary px-4 py-3 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60">{inner}</button> : <div className="rounded-xl bg-secondary px-4 py-3">{inner}</div>
}
/** Seçili süzgeçlere uyan gönderilerin dökümü. Her çubuğa basınca o gönderiler açılır. */
export function Stats({ items }: { items: Item[] }) {
  const s = useArchive()
  const d = useMemo(() => {
    const years = count(items, i => i.date && new Date(i.date).getFullYear())
    const known = [...years.keys()], from = Math.min(...known), to = Math.max(...known)
    const twin = twins(s.items)
    return {
      years: known.length ? Array.from({ length: to - from + 1 }, (_, n) => [from + n, years.get(from + n) || 0] as const) : [],
      undated: items.filter(i => !i.date).length,
      cats: [...count(items, i => i.cat)].sort((a, b) => b[1] - a[1]),
      plats: [...count(items, i => i.platform)].sort((a, b) => b[1] - a[1]),
      people: [...count(items, i => i.author && `${i.platform}|${i.author}`)].sort((a, b) => b[1] - a[1]),
      videos: items.filter(i => i.kind === "video" || i.platform === "youtube").length,
      open: items.filter(i => !i.cat).length,
      twins: items.filter(i => twin.has(i.id)).length,
    }
  }, [items, s.items])
  const one = new Map(items.map(i => [`${i.platform}|${i.author}`, i]))
  return (
    <div id="stats" className="grid max-w-6xl gap-x-12 gap-y-10 pt-3 lg:grid-cols-2">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-2 lg:grid-cols-5">
        <Tile n={items.length} label="gönderi" onClick={() => go({ kind: "all" })} />
        <Tile n={d.people.length} label="farklı hesap" onClick={() => go({ kind: "people" })} />
        <Tile n={d.videos} label="video" />
        <Tile n={d.open} label="kategorisi belli olmayan" onClick={() => go({ kind: items.some(i => i.maybe) ? "unsure" : "none" })} />
        <Tile n={d.twins} label="aynı yazıyla tekrar eden" onClick={() => go({ kind: "twice" })} />
      </div>
      {d.years.length > 0 && <Years years={d.years} undated={d.undated} />}
      <Bars title="Kategoriler" rows={d.cats.map(([id, n]) => ({ key: id, label: catName(id), n, open: () => go({ kind: "cat", id }) }))} />
      <div className="grid content-start gap-10">
        <Bars title="Platformlar" rows={d.plats.map(([p, n]) => ({ key: p, label: PLATFORMS[p as Platform], n, open: () => { set({ platform: p as Platform }); go({ kind: "all" }) } }))} />
        <Bars title="En çok sakladığın hesaplar" rows={d.people.slice(0, 12).map(([k, n]) => { const i = one.get(k)!; return { key: k, label: who(i), hint: PLATFORMS[i.platform], n, open: () => go({ kind: "acc", id: Cat.authorKey(i) }) } })} />
      </div>
    </div>
  )
}

function Bars({ title, rows }: { title: string; rows: { key: string; label: string; hint?: string; n: number; open: () => void }[] }) {
  const max = Math.max(...rows.map(r => r.n), 1), all = rows.reduce((a, r) => a + r.n, 0)
  if (!rows.length) return null
  return (
    <section>
      <h3 className="mb-2 text-lg font-semibold">{title}</h3>
      <ul>
        {rows.map(r => (
          <li key={r.key}><button type="button" onClick={r.open} title={r.hint || `%${num(Math.round((r.n / all) * 100))}`} className="group grid w-full grid-cols-[minmax(0,11rem)_1fr] items-center gap-3 rounded-md py-1 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
            <span className="truncate group-hover:underline">{r.label}</span>
            <span className="flex items-center gap-2"><span className="h-4 min-w-0.5 rounded-r-[4px] bg-bar group-hover:brightness-110" style={{ width: `calc((100% - 3.5rem) * ${r.n / max})` }} /><span className="tabular-nums">{num(r.n)}</span></span>
          </button></li>
        ))}
      </ul>
    </section>
  )
}

function Years({ years, undated }: { years: (readonly [number, number])[]; undated: number }) {
  const [at, setAt] = useState<number | null>(null)
  const top = Math.max(...years.map(y => y[1])), unit = 10 ** Math.floor(Math.log10(top)), step = [1, 2, 5, 10].map(k => (k * unit) / 2).find(k => top / k <= 4) || unit * 5
  const max = Math.ceil(top / step) * step, ticks = Array.from({ length: max / step + 1 }, (_, n) => n * step).filter(Number.isInteger)
  const best = years.reduce((a, b) => (b[1] > a[1] ? b : a))
  return (
    <section className="lg:col-span-2">
      <h3 className="text-lg font-semibold">Gönderilerin paylaşıldığı yıllar</h3>
      <p className="mb-5 text-sm text-muted-foreground">Bir yıla basınca o yılın gönderileri açılır.{undated > 0 && ` ${num(undated)} gönderinin tarihi bilinmiyor.`}</p>
      <div className="relative ml-11 h-52 border-b">
        {ticks.map(t => <div key={t} className={cn("absolute inset-x-0", t > 0 && "border-t")} style={{ bottom: `${(t / max) * 100}%` }}><span className="absolute right-full mr-2 -translate-y-1/2 text-xs text-muted-foreground tabular-nums">{num(t)}</span></div>)}
        <div className="absolute inset-0 flex">
          {years.map(([y, n]) => (
            <button key={y} type="button" disabled={!n} aria-label={`${y}: ${num(n)} gönderi`} onMouseEnter={() => setAt(y)} onMouseLeave={() => setAt(null)} onFocus={() => setAt(y)} onBlur={() => setAt(null)} onClick={() => { set({ year: y }); go({ kind: "all" }) }}
              className="group relative flex h-full flex-1 items-end justify-center rounded-t-md outline-none focus-visible:ring-2 focus-visible:ring-ring/60 enabled:hover:bg-accent/50">
              <span className="relative w-[60%] max-w-6 rounded-t-[4px] bg-bar group-hover:brightness-110" style={{ height: `${(n / max) * 100}%` }}>
                {(at === null ? y === best[0] : at === y) && <span className="absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 rounded bg-background px-1 text-[13px] font-semibold tabular-nums">{num(n)}</span>}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="ml-11 flex pt-1.5 text-xs text-muted-foreground tabular-nums" aria-hidden>{years.map(([y], n) => <span key={y} className={cn("flex-1 text-center", (years.length - 1 - n) % Math.ceil(years.length / 14) && "invisible")}>{y}</span>)}</div>
    </section>
  )
}
