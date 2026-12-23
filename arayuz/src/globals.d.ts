// eklenti/ klasöründeki ortak dosyaların sağladıkları (arka planla paylaşılır, app.html yükler).
import type { Category, Item, Scan, Settings, Source } from "./archive"
declare global {
  const DEFAULT_CATEGORIES: Category[]
  const DB: {
    get(store: string, key: string): Promise<any>
    put(store: string, key: string | undefined, val: unknown): Promise<void>
    putItems(items: Item[]): Promise<void>
    patch(ids: string[], change: Partial<Item>): Promise<void>
    upsert(batch: Item[]): Promise<{ id: string; isNew: boolean }[]>
    merge(old: Item, inc: Item): Item
    all(): Promise<Item[]>
    keys(store: string): Promise<string[]>
    scans(): Promise<Record<string, Scan>>
  }
  const Cat: {
    norm(s: string): string
    authorKey(i: Item): string
    addNew(s: Settings, items: Item[]): Settings | null
    classify(s: Settings, items: Item[], cache?: Map<string, unknown>): Item[]
  }
  const Parse: { igDate(code: string): number; needsDetail(i: Item): boolean }
  const Import: { read(f: File): Promise<{ backup?: { settings: Settings; items: Item[]; scans?: Record<string, Scan> }; items: Item[] }> }
  function allSources(s: Settings): Source[]
}
