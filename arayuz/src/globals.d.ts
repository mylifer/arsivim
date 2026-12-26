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
    clear(store: string, key?: string): Promise<void>
    all(): Promise<Item[]>
    keys(store: string): Promise<string[]>
    scans(): Promise<Record<string, Scan>>
  }
  type Learned = Map<string, { cat: string; p: number; sig: string }>
  const Cat: {
    mark: string
    norm(s: string): string
    authorKey(i: Item): string
    renew(s: Settings, items: Item[]): Settings | null
    tagsOf(s: Settings, i: Item): string[]
    classify(s: Settings, items: Item[], cache?: Map<string, unknown>, learned?: Learned | null): Item[]
    learn(s: Settings, items: Item[], cache: Map<string, unknown>, mind?: { at: Map<string, number>; vec: Int8Array } | null): Generator<void, { predict(items: Item[]): Generator<void, Learned> } | null>
  }
  const Parse: { igDate(code: string): number; needsDetail(i: Item): boolean; needsFill(i: Item): boolean; needsDate(i: Item): boolean; needsLinks(i: Item): boolean; linksOf(i: Item): string[]; xNote(text: string): { why: "" | "deleted" | "private" | "account"; author: string } | null }
  const Import: { read(f: File): Promise<{ backup?: { settings: Settings; items: Item[]; scans?: Record<string, Scan> }; items: Item[]; media?: (tell: (part: number) => void) => Promise<{ added: number; seen: number }> }> }
  function allSources(s: Settings): Source[]
}
