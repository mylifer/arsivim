// Verinin arayüzdeki tek kopyası. Kalıcı olan her şey DB'ye (Firefox'un yerel veritabanı) yazılır.
import { useSyncExternalStore } from "react"
import { toast } from "sonner"
import { recipeOf } from "./recipe"
import { findPlace, label, loadAtlas, path, placeById, point, readPoint, wide, type Atlas, type Place } from "./places"
import { askFor, pickFound, shows, type Ask } from "./spots"

export type Platform = "instagram" | "youtube" | "x" | "reddit" | "web"
export type Item = {
  id: string; platform: Platform; url: string; text: string; author: string; authorName?: string
  thumb?: string; kind?: string; date?: number; likedAt?: number; order: number; lists: string[]
  detail?: string; hidden?: boolean; filled?: number; dated?: number; topic?: string; pic?: string; gone?: number; checked?: number; place?: string; geo?: [number, number, string]; looked?: number; manualCat?: string
  desc?: string; picText?: string; picRead?: number; chain?: boolean; thread?: { id: string; text: string; pics?: string[] }[]; media?: string[]; video?: string; goneWhy?: "" | "deleted" | "private" | "account"
  /** Yazısındaki bağlantılar: adres, sayfanın başlığı, sitesi, kısa özeti */ links?: Link[]
  /** Resimde görülenler (gorme.js), bakıldı mı, düşündürdüğü kategori */ eyes?: string[]; eyesAt?: number; eyesCat?: string
  /** İzlendiği an */ seen?: number; /** Günün seçkisinde "kalsın" dendiği an */ kept?: number
  fav?: boolean; later?: boolean; note?: string; tags?: string[]; noTags?: string[]; cols?: string[]
  // classify() ekler:
  cat?: string | null; why?: "" | "elle" | "hesap" | "kelime" | "benzer" | "kanal" | "ogrenme" | "resim"; words?: string[]; maybe?: string | null
}
export type Category = { id: string; name: string; keywords: string[]; first?: boolean; tags?: { name: string; words: string[] }[] }
export type Settings = {
  categories: Category[]; authorRules: Record<string, string>; authorTags?: Record<string, string>; loose?: Record<string, string>; igUser?: string
  playlists: { id: string; name: string; by?: string }[]; collections: { id: string; name: string }[]; added?: string[]
  backupOn?: boolean; backupMedia?: boolean; autoDays?: number; watchOn?: boolean; bigPics?: "off" | "fav" | "all"; favVideo?: boolean; readPics?: boolean; fillOn?: boolean; ytDates?: boolean; linksOn?: boolean; mapOn?: boolean; xShow?: boolean; mindOn?: boolean; eyesOn?: boolean
}
export type Fill = { on: boolean; pace?: number; left: number; until: number; error: string }
/** Anlamına göre aramanın hazırlığı: önce model iner ("down"), sonra gönderiler okunur ("read"). */
export type Mind = { phase: "" | "down" | "read"; part: number; left: number; total: number; pace: number; error: string; ready: boolean }
/** Resim tanımanın durumu, aynı biçimde */
export type Eyes = Omit<Mind, "ready">
/** Google Drive eşitlemesi (cloud.js). phase: in/out gönderiler, means yapay zekânın okudukları, picsIn/picsOut resimler. full: yer kalmayan taraf */
export type Cloud = { ready: boolean; on: boolean; busy: boolean; phase: "" | "in" | "out" | "means" | "picsIn" | "picsOut"; part: number; size: number; error: string; email: string; last: number; full: "" | "disk" | "drive"; /** Bu bilgisayarda henüz verilmemiş izinler */ lack?: { origins: string[]; permissions: string[] } }
export type Backup = { last?: number; count?: number; error?: string; files?: { file: string }[]; /** Resim ve video dosyaları */ media?: { parts: number; count: number; bytes: number; last: number } }
export type Source = { key: string; url(s: Settings): string; platform: Platform; list: string; label: string; needs?: "igUser"; playlist?: string; by?: string; finder?: boolean }
export type Scan = { last: number; found: number; added: number; reason: string; fullDone?: boolean; total?: number }
/** Süren ya da sırada bekleyen tarama */
export type Live = { key: string; state: "run" | "hidden" | "limited" | "login" | "wait"; until?: number; found?: number; added?: number }
export type Nav = { kind: "home" | "all" | "fav" | "notes" | "later" | "unsure" | "none" | "recipes" | "gone" | "twice" | "videos" | "stats" | "map" | "people" | "settings" } | { kind: "cat" | "col" | "place" | "acc"; id: string }
export type Panel = null | "scan" | "cats" | "review" | "phone" | "mind"

export type Layout = "akis" | "liste"
export type State = {
  ready: boolean; settings: Settings; items: Item[]; pics: Set<string>; videos: Set<string>; scans: Record<string, Scan>; live: Live[]; fill: Fill; dates: Fill; links: Fill; spot: Fill; mind: Mind; eyes: Eyes; cloud: Cloud
  /** Anlamına göre arama: hangi yazı için, hangi gönderi ne kadar yakın */
  mean: { q: string; rank: Map<string, number> | null } | null
  reading: null | { left: number; paused?: boolean; until?: number; why?: string }; newVersion: { version: string; ready: boolean; failed?: boolean }; ownWindow: boolean
  nav: Nav; /** Açık kategoride seçilen etiket */ tag: string; q: string; platform: "" | Platform; list: "" | "liked" | "saved"; sort: string; year: number; saved: Backup | null
  atlas: Atlas | null; where: Map<string, Place>
  open: string | null; picked: Set<string>; panel: Panel
  /** Gönderiler akış mı liste mi; pane: listede seçilen gönderi sağda duruyor */ layout: Layout; pane: boolean
}

export const PLATFORMS: Record<Platform, string> = { instagram: "Instagram", youtube: "YouTube", x: "X", reddit: "Reddit", web: "Diğer siteler" }
// "Instagram’da aç" gibi yazılar için
export const AT: Record<Platform, string> = { instagram: "Instagram’da", youtube: "YouTube’da", x: "X’te", reddit: "Reddit’te", web: "Sitede" }
export const num = (n: number) => n.toLocaleString("tr")
export const day = (ms?: number) => (ms ? new Date(ms).toLocaleDateString("tr", { day: "numeric", month: "long", year: "numeric" }) : "")

let state: State = {
  ready: false, settings: { categories: [], authorRules: {}, playlists: [], collections: [] }, items: [], pics: new Set(), videos: new Set(), scans: {}, live: [], fill: { on: false, left: 0, until: 0, error: "" }, dates: { on: false, left: 0, until: 0, error: "" }, links: { on: false, left: 0, until: 0, error: "" }, spot: { on: false, left: 0, until: 0, error: "" },
  mind: { phase: "", part: 0, left: 0, total: 0, pace: 0, error: "", ready: false }, eyes: { phase: "", part: 0, left: 0, total: 0, pace: 0, error: "" }, cloud: { ready: false, on: false, busy: false, phase: "", part: 0, size: 0, error: "", email: "", last: 0, full: "" }, mean: null,
  reading: null, newVersion: { version: "", ready: false }, ownWindow: false, nav: { kind: "home" }, tag: "", q: "", platform: "", list: "",
  layout: localStorage.layout === "liste" ? "liste" : "akis", pane: false,
  sort: localStorage.sort || "dateNew", open: null, picked: new Set(), panel: null, year: 0, saved: null, atlas: null, where: new Map(),
}
const subs = new Set<() => void>()
export const now = () => state
export function set(change: Partial<State>) {
  state = { ...state, ...change }
  for (const f of subs) f()
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useArchive = () => useSyncExternalStore(subscribe, now)

/* ---------- Yükleme ---------- */
type Guess = { cat: string | null; words: string[]; sure: boolean; first?: boolean; scores: [string, number][]; sig: string }
let guesses = new Map<string, Guess>()
/* On binlerce gönderinin kelime tahmini saniyeler sürer; açılışta beklenmesin diye tek bir yazı olarak saklanır. */
let kept = { key: "", n: 0 }
const guessKey = (s: Settings) => hash(Cat.mark + JSON.stringify(s.categories.map(c => [c.id, c.first, c.keywords])))
function recall(text: string) {
  const m = new Map<string, Guess>()
  for (const line of text.split("\u0003")) {
    const [id, sig, cat, how, words, scores] = line.split("\u0001")
    m.set(id, { cat: cat || null, words: words ? words.split("\u0002") : [], sure: how[0] === "1", ...(how[1] === "1" && { first: true }), scores: scores ? scores.split("\u0002").map(x => { const at = x.lastIndexOf(":"); return [x.slice(0, at), +x.slice(at + 1)] }) : [], sig })
  }
  return m
}
async function keepGuesses() {
  const key = guessKey(state.settings), cache = guesses
  if (key === kept.key && cache.size - kept.n < 200) return
  const lines = await pieces((function* () {
    const out: string[] = []
    let n = 0
    for (const [id, g] of cache) {
      if (++n % 500 === 0) yield
      if (!/[\u0001-\u0003]/.test(g.sig)) out.push([id, g.sig, g.cat || "", `${+g.sure}${+!!g.first}`, g.words.join("\u0002"), g.scores.map(x => x.join(":")).join("\u0002")].join("\u0001"))
    }
    return out
  })())
  if (cache !== guesses || !lines.length) return
  await DB.put("meta", "guesses", { key, text: lines.join("\u0003") })
  kept = { key, n: cache.size }
}
const hays = new Map<string, { sig: string; hay: string }>()
export function hay(i: Item) {
  const sig = `${i.text.length}|${i.desc?.length || 0}|${i.thread?.length || 0}|${i.picText?.length || 0}|${i.links?.length || 0}|${i.eyes?.length || 0}|${i.author}|${i.note || ""}|${i.tags || ""}`
  let h = hays.get(i.id)
  if (h?.sig !== sig) hays.set(i.id, (h = { sig, hay: Cat.norm(`${i.text} ${i.desc || ""} ${i.thread?.map(t => t.text).join(" ") || ""} ${i.picText || ""} ${i.links?.map(l => `${linkText(l)} ${l.s || ""} ${l.d || ""}`).join(" ") || ""} ${i.eyes?.join(" ") || ""} ${i.author} ${i.authorName || ""} ${i.note || ""} ${(i.tags || []).join(" ")}`) }))
  return h.hay
}
/* Uygulama yeri belli gönderilerinden öğrenir (bütünüyle bu bilgisayarda). Sonuç saklanır ki açılışta liste oynamasın. */
let learned: Learned | null = null, learnedKey = "", model: { predict(items: Item[]): Generator<void, Learned> } | null = null, modelKey = "", learning = false, more = false, before = -1
const hash = (s: string) => { let h = 5381; for (let n = 0; n < s.length; n++) h = ((h << 5) + h + s.charCodeAt(n)) | 0; return h.toString(36) }
// Firefox, arkada kalan sekmede zamanlayıcıları saniyede bire düşürür: orada iletiyle beklenir, yoksa iş saatler sürer.
const door = new MessageChannel(), waiting: (() => void)[] = []
door.port1.onmessage = () => waiting.shift()?.()
const breath = () => new Promise<void>(ok => { if (document.hidden) { waiting.push(ok); door.port2.postMessage(0) } else setTimeout(ok) })
async function pieces<T>(g: Generator<void, T>): Promise<T> {
  for (;;) {
    const end = performance.now() + 10
    do { const r = g.next(); if (r.done) return r.value } while (performance.now() < end)
    await breath()
  }
}
// Yapay zekânın okuduğu gönderiler: her biri 384 sayı. Aynı gönderi yeniden okunduysa sonuncusu geçerlidir.
async function meanings(blocks: number) {
  const parts: { ids: string[]; vec: Int8Array }[] = [], at = new Map<string, number>()
  for (let b = 0; b < blocks; b++) { const p = await DB.get("meta", "anlam:" + b); if (p) parts.push(p) }
  const vec = new Int8Array(parts.reduce((n, p) => n + p.vec.length, 0))
  let o = 0
  for (const p of parts) { vec.set(p.vec, o); p.ids.forEach((id, n) => at.set(id, o / 384 + n)); o += p.vec.length }
  return { at, vec }
}
export async function learn() {
  if (learning) { more = true; return }
  learning = true
  try {
    do {
      more = false
      const { items, settings } = state, blocks: number = (await DB.get("meta", "anlam"))?.blocks || 0
      const labels = hash("4" + JSON.stringify([settings.categories, settings.authorRules, blocks >> 3, items.reduce((n, i) => n + +!!i.topic, 0) >> 10]) + items.map(i => i.manualCat ? i.id + i.manualCat : "").join(""))
      const key = labels + hash(items.map(i => i.id + i.text.length + (i.authorName || "") + (i.topic || "")).join())
      if (!items.length || key === learnedKey) break
      const cache = guesses
      if (modelKey !== labels) { model = await pieces(Cat.learn(settings, items, cache, blocks ? await meanings(blocks) : null)); modelKey = labels }
      const result = model && (await pieces(model.predict(items)))
      if (cache !== guesses) { modelKey = ""; more = true; continue } // bu sırada kategoriler değişti
      learned = result; learnedKey = key
      await DB.put("meta", "learned", { key, map: result })
      reclassify()
      if (before >= 0) {
        const n = before - state.items.filter(i => !i.cat).length
        before = -1
        if (n > 0) toast(`Kategoriler iyileştirildi: ${num(n)} gönderi daha yerini buldu.`, { duration: 15000 })
      }
    } while (more)
  } finally { learning = false }
}
const defaults = (s: Partial<Settings> = {}): Settings => ({ ...s, categories: s.categories || DEFAULT_CATEGORIES, ...(!s.categories && { added: ["duzen3"] }), authorRules: s.authorRules || {}, playlists: s.playlists || [], collections: s.collections || [] })

/** X arşivinde kapanmış ya da gizli hesapların tweet'lerinde yazı yerine İngilizce bir uyarı durur: yazı sayılmaz, neden olarak saklanır. */
async function tidy(all: Item[]) {
  const hit = all.filter(i => i.platform === "x" && Parse.xNote(i.text))
  for (const i of hit) {
    const { why, author } = Parse.xNote(i.text)!
    Object.assign(i, { text: "", gone: i.gone || Date.now(), goneWhy: why, ...(author && !i.author && { author }) })
  }
  for (let n = 0; n < hit.length; n += 1000) await DB.putItems(hit.slice(n, n + 1000))
}
export async function load() {
  const [saved, old, was, all, keys, videos, scans] = await Promise.all([DB.get("meta", "settings"), learned ? null : DB.get("meta", "learned"), guesses.size ? null : DB.get("meta", "guesses"), DB.all(), DB.keys("thumbs"), DB.keys("video"), DB.scans()])
  await tidy(all)
  let settings = defaults(saved)
  const items = all.filter(i => !i.hidden)
  for (const i of items) if (!i.date && i.platform === "instagram") i.date = Parse.igDate(i.id.slice(10))
  if (was && was.key === guessKey(settings)) { guesses = recall(was.text); kept = { key: was.key, n: guesses.size } }
  if (old?.map) { learned = old.map; learnedKey = old.key }
  const renewed = all.length ? Cat.renew(settings, items) : null
  if (renewed) {
    before = Cat.classify(settings, items, new Map(), learned).filter(i => !i.cat).length
    settings = renewed; guesses = new Map(); learned = null; learnedKey = modelKey = ""
    await DB.put("meta", "settings", settings)
  }
  set({ ready: true, settings, items: Cat.classify(settings, items, guesses, learned), pics: new Set(keys), videos: new Set(videos), scans })
  if (state.atlas) locate()
  loadReading(all)
  learn().then(warm)
}
export async function loadReading(known?: Item[]) {
  const [st = {}, all] = await Promise.all([DB.get("meta", "details"), known || DB.all()])
  const left = all.filter(Parse.needsDetail).length
  set({ reading: left ? { ...st, left } : null })
}
const reclassify = (items = state.items, settings = state.settings) => set({ items: Cat.classify(settings, items, guesses, learned), settings })
export async function saveSettings(change: Partial<Settings>) {
  // Arka plan da (bulunan YouTube listeleri için) ayarlara yazabilir: en son hâlinin üstüne yazılır.
  const settings = defaults({ ...state.settings, ...(await DB.get("meta", "settings")), ...change })
  if (change.categories) guesses = new Map()
  await DB.put("meta", "settings", settings)
  reclassify(state.items, settings)
}

/* ---------- Gönderileri değiştirme ---------- */
export async function patch(ids: string[], change: Partial<Item>) {
  const hit = new Set(ids)
  await DB.patch(ids, change)
  const items = state.items.map(i => (hit.has(i.id) ? { ...i, ...change } : i))
  // Öğrenilmiş sonuç varken her gönderinin yeri kendi başına belli olur: yalnızca değişenlere bakılır.
  if ("manualCat" in change && learned) {
    const next = new Map(Cat.classify(state.settings, items.filter(i => hit.has(i.id)), guesses, learned).map(i => [i.id, i]))
    set({ items: items.map(i => next.get(i.id) || i) })
  } else if ("manualCat" in change) reclassify(items)
  else set({ items })
  if (change.fav || change.note) browser.runtime.sendMessage({ type: "keepMedia" }).catch(() => {})
}
// Liste alanlarında (etiket, koleksiyon) her gönderinin kendi değeri korunur.
export async function toggleIn(items: Item[], key: "tags" | "cols", val: string, on: boolean) {
  const next = new Map(items.map(i => [i.id, on ? [...new Set([...(i[key] || []), val])] : (i[key] || []).filter(v => v !== val)]))
  const groups = new Map<string, string[]>()
  for (const [id, v] of next) groups.set(JSON.stringify(v), [...(groups.get(JSON.stringify(v)) || []), id])
  for (const [v, ids] of groups) await DB.patch(ids, { [key]: JSON.parse(v) })
  set({ items: state.items.map(i => (next.has(i.id) ? { ...i, [key]: next.get(i.id) } : i)) })
}
export const catName = (id?: string | null) => state.settings.categories.find(c => c.id === id)?.name || "Kategorisiz"
export const colName = (id: string) => state.settings.collections.find(c => c.id === id)?.name || "Koleksiyon"

export const tagsOf = (i: Item) => Cat.tagsOf(state.settings, i)
/** Kendiliğinden konan etiket kaldırılınca bir daha konmasın diye yazılır. */
export async function dropTag(i: Item, t: string) {
  if (i.tags?.includes(t)) await toggleIn([i], "tags", t, false)
  await patch([i.id], { noTags: [...new Set([...(i.noTags || []), t])] })
}
/** Kullanıcının seçtiği yer kesindir: düzen yenilenirken esnek bırakılan kural varsa kalkar. */
const firm = (keys: string[]) => ({ loose: Object.fromEntries(Object.entries(state.settings.loose || {}).filter(([k]) => !keys.includes(k))) })
export async function setCat(list: Item[], cat: string) {
  if (list.some(i => state.settings.loose?.["#" + i.id])) await saveSettings(firm(list.map(i => "#" + i.id)))
  await patch(list.map(i => i.id), { manualCat: cat })
  const key = list.length === 1 && cat !== "none" ? Cat.authorKey(list[0]) : ""
  const rest = key ? state.items.filter(i => !i.manualCat && i.cat !== cat && Cat.authorKey(i) === key) : []
  if (!rest.length) return void toast(list.length === 1 ? `Taşındı: ${catName(cat)}` : `${num(list.length)} gönderi taşındı: ${catName(cat)}`)
  // Aynı hesabın diğer gönderilerini de taşımayı öner.
  toast(`${list[0].author} hesabının diğer ${num(rest.length)} gönderisi de "${catName(cat)}" olsun mu?`, {
    duration: 12000,
    action: { label: "Evet, taşı", onClick: () => saveSettings({ authorRules: { ...state.settings.authorRules, [key]: cat }, ...firm([key]) }) },
  })
}
/** Hesabın bütün gönderileri tek kategoriye bağlanır; boşsa kural kalkar. Elle seçilmiş gönderilere dokunulmaz. */
export async function setAccount(key: string, name: string, cat: string) {
  const { [key]: old, ...rest } = state.settings.authorRules
  await saveSettings({ authorRules: cat ? { ...rest, [key]: cat } : rest, ...firm([key]) })
  toast(cat ? `${name} artık hep “${catName(cat)}” kategorisinde.` : `${name} için kural kaldırıldı.`, {
    duration: 8000, action: { label: "Geri al", onClick: () => { const { [key]: _, ...now } = state.settings.authorRules; saveSettings({ authorRules: old ? { ...now, [key]: old } : now }) } },
  })
}
export async function remove(ids: string[]) {
  await DB.patch(ids, { hidden: true })
  set({ picked: new Set(), open: null })
  await load()
  toast(`${num(ids.length)} gönderi arşivden çıkarıldı. Platformdaki beğenin duruyor.`, {
    duration: 12000, action: { label: "Geri al", onClick: async () => { await DB.patch(ids, { hidden: false }); await load() } },
  })
}
export async function newCollection(name: string) {
  const c = { id: "c" + Date.now(), name }
  await saveSettings({ collections: [...state.settings.collections, c] })
  return c.id
}

/* ---------- Listeler ---------- */
export const sameNav = (a: Nav, b: Nav) => a.kind === b.kind && ("id" in a ? a.id : "") === ("id" in b ? b.id : "")
/** Ne yazısı ne resmi kalmış gönderi: yalnızca "Silinen ya da gizlenen" bölümünde gösterilir. */
export const bare = (i: Item) => !!i.gone && !i.thumb && !i.fav && !i.note && !i.cols?.length && !i.text.replace(/https?:\/\/\S+/g, "").trim()
export function inNav(i: Item, n: Nav) {
  if (n.kind !== "gone" && bare(i)) return false
  switch (n.kind) {
    case "fav": return !!i.fav
    case "later": return !!i.later
    case "notes": return !!i.note
    case "unsure": return !!i.maybe
    case "none": return !i.cat && !i.maybe
    case "recipes": return !!recipeOf(i)
    case "gone": return !!i.gone
    case "twice": return twins(state.items).has(i.id)
    case "videos": return plays(i) || state.videos.has(i.id)
    case "cat": return i.cat === n.id
    case "place": return path(state.where.get(i.id)).some(p => p.id === n.id)
    case "col": return !!i.cols?.includes(n.id)
    case "acc": return Cat.authorKey(i) === n.id
    default: return true
  }
}
/** Arşive indirilmeden, kendi sitesinden oynatılabilecek video. Reddit'in videoları ses ve görüntüyü ayrı verir, burada oynamaz. */
export const plays = (i: Item) => !i.gone && (i.platform === "youtube" || (i.kind === "video" && (i.platform === "x" || i.platform === "instagram")))
/* Yarım kalan videoların kaçıncı saniyede kaldığı. En son 300 video hatırlanır. */
const stops = new Map<string, number>((() => { try { return JSON.parse(localStorage.stops || "[]") } catch { return [] } })())
export const stoppedAt = (id: string) => stops.get(id) || 0
export function keepStop(id: string, sec: number, whole: number) {
  stops.delete(id)
  if (sec > 10 && sec < whole * 0.9) stops.set(id, Math.floor(sec))
  while (stops.size > 300) stops.delete(stops.keys().next().value!)
  localStorage.stops = JSON.stringify([...stops])
}
/** Aynı platformda, aynı yazıyla birden çok kez paylaşılmış gönderiler. */
let twinOf: { items: Item[]; ids: Set<string> } | null = null
export function twins(items: Item[]) {
  if (twinOf?.items === items) return twinOf.ids
  const by = new Map<string, string[]>()
  for (const i of items) {
    if (i.text.length < 40) continue
    const k = i.platform + i.text.replace(/\s+/g, " ").trim()
    by.set(k, [...(by.get(k) || []), i.id])
  }
  twinOf = { items, ids: new Set([...by.values()].filter(x => x.length > 1).flat()) }
  return twinOf.ids
}
export function navName(n: Nav) {
  switch (n.kind) {
    case "home": return "Ana sayfa"
    case "fav": return "Favoriler"
    case "later": return "Sonra bak"
    case "notes": return "Notlarım"
    case "unsure": return "Emin olamadıklarım"
    case "none": return "Kategorisiz"
    case "recipes": return "Tarifler"
    case "gone": return "Silinen ya da gizlenen"
    case "twice": return "Tekrarlar"
    case "videos": return "Videolar"
    case "stats": return "İstatistikler"
    case "map": return "Harita"
    case "people": return "Hesaplar"
    case "settings": return "Ayarlar"
    case "acc": { const i = state.items.find(i => Cat.authorKey(i) === n.id); return i ? i.authorName || who(i) : "Hesap" }
    case "place": { const p = placeById(n.id, state.atlas); return p ? label(p) : "Harita" }
    case "cat": return catName(n.id)
    case "col": return colName(n.id)
    default: return "Tüm gönderiler"
  }
}
/* Aranan kelime arşivde hiç geçmiyorsa ona en yakın yazılan kelimeler aranır ("kapadokia" > "kapadokya"). */
let vocab: { n: number; words: Map<string, number> } | null = null
const near = new Map<string, string[]>()
function distance(a: string, b: string, max: number) {
  let p2: number[] = [], p = Array.from({ length: b.length + 1 }, (_, n) => n)
  for (let i = 1; i <= a.length; i++) {
    const c = [i]
    for (let j = 1; j <= b.length; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + +(a[i - 1] !== b[j - 1]))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1)
    }
    if (Math.min(...c) > max) return max + 1
    p2 = p; p = c
  }
  return p[b.length]
}
function closest(w: string, items: Item[]) {
  if (w.length < 4 || items.some(i => hay(i).includes(w))) return [w]
  if (vocab?.n !== items.length) {
    vocab = { n: items.length, words: new Map() }
    near.clear()
    for (const i of items) for (const x of new Set(hay(i).split(" "))) if (x.length > 3 && x.length < 25) vocab.words.set(x, (vocab.words.get(x) || 0) + 1)
  }
  if (!near.has(w)) {
    const max = w.length < 8 ? 1 : 2
    let best = max + 1, out: string[] = []
    // Türkçe ekler sonda olduğu için kelimenin başı da karşılaştırılır ("kapadokia" ile "kapadokyada").
    for (const x of vocab.words.keys()) {
      if (x.length < w.length - max) continue
      const k = Math.min(...[-1, 0, 1].map(e => distance(w, x.slice(0, w.length + e), max)))
      if (k < best) { best = k; out = [] }
      if (k === best && k <= max) out.push(x)
    }
    near.set(w, out.length ? out.sort((a, b) => vocab!.words.get(b)! - vocab!.words.get(a)!).slice(0, 30) : [w])
  }
  return near.get(w)!
}
const plain = (q: string) => Cat.norm(q.replace(/#\S+/g, " ")).split(" ").filter(Boolean)
/** Yazım hatası düzeltildiyse onun yerine aranan kelime. */
export function corrected(s: State) {
  const words = plain(s.q), out = words.map(w => closest(w, s.items)[0])
  return out.join(" ") === words.join(" ") ? "" : out.join(" ")
}
/** Anlamına göre bulunanlar yalnızca arandıkları yazı için geçerlidir; yazı değişince olağan aramaya dönülür. */
export const meant = (s: State, q = s.q) => (s.mean?.rank && s.mean.q === q ? s.mean.rank : null)
// "#kedi" hem elle yazılan hem kendiliğinden konan etiketlerde aranır. Etiketi olamayacak kategorilere hiç bakılmaz.
function hasTag(i: Item, t: string, whole: boolean) {
  const fits = (x: string) => (whole ? Cat.norm(x) === t : Cat.norm(x).startsWith(t))
  return i.tags?.some(fits) || (!!state.settings.categories.find(c => c.id === i.cat)?.tags?.some(x => fits(x.name)) && tagsOf(i).some(fits))
}
export function filtered(s: State) {
  const rank = meant(s)
  const words = rank ? [] : plain(s.q).map(w => closest(w, s.items))
  const names = new Set(s.q.includes("#") ? [...s.settings.categories.flatMap(c => (c.tags || []).map(t => t.name)), ...s.items.flatMap(i => i.tags || [])].map(t => Cat.norm(t)) : [])
  // Tam adı yazılan etiket varken adı onunla başlayan ötekiler gelmez ("#yaz" yazınca "Yazılım").
  const tags = [...s.q.matchAll(/#(\S+)/g)].map(m => Cat.norm(m[1])).filter(Boolean).map(t => ({ t, whole: names.has(t) }))
  return s.items.filter(i =>
    (!s.platform || i.platform === s.platform) && (!s.list || i.lists.includes(s.list)) &&
    (!s.year || (!!i.date && new Date(i.date).getFullYear() === s.year)) &&
    (!rank || rank.has(i.id)) && words.every(alt => alt.some(w => hay(i).includes(w))) && tags.every(({ t, whole }) => hasTag(i, t, whole)))
}
export function sorted(list: Item[], sort: string) {
  // Tarihi bilinmeyenler iki yönde de sona kalır.
  const dated = (a: Item, b: Item, dir: number) => +!a.date - +!b.date || dir * ((a.date || 0) - (b.date || 0)) || b.order - a.order
  const by: Record<string, (a: Item, b: Item) => number> = {
    new: (a, b) => b.order - a.order, old: (a, b) => a.order - b.order, dateOld: (a, b) => dated(a, b, 1), dateNew: (a, b) => dated(a, b, -1),
  }
  return [...list].sort(by[sort] || by.dateNew)
}

/* ---------- Anlamına göre arama ---------- */
const MEANT = { least: 0.42, tail: 0.68, word: 0.15, most: 200 }
/** Düğmeye basılınca bir kez çalışır. Anlamca yakın gönderilere, aranan kelimeler de geçiyorsa biraz öncelik verilir. */
export async function findMeant() {
  const q = state.q, { mind } = state
  if (!state.settings.mindOn && !mind.ready) return set({ panel: "mind" })
  if (!mind.ready) return void toast(mind.error ? mindText(mind) : "Yapay zekâ hâlâ hazırlanıyor. İlk gönderiler okununca arayabilirsin.")
  set({ mean: { q, rank: null } })
  const r: [string, number][] | { error: string } = await browser.runtime.sendMessage({ type: "mindFind", q: q.replace(/#\S+/g, " ").trim() })
  if (state.mean?.q !== q || state.q !== q) return
  if (!Array.isArray(r)) { set({ mean: null }); return void toast("Anlamına göre arama şu an çalışmadı. Biraz sonra yeniden dene.") }
  // Türkçe ekler sonda olduğundan kelimenin başı aranır ("filmleri" > "film"); az geçen kelime daha değerlidir.
  const by = new Map(state.items.map(i => [i.id, i])), near = r.filter(([id]) => by.has(id))
  const words = plain(q).filter(w => w.length > 2).map(w => " " + w.slice(0, Math.max(4, w.length - 4))), hits = words.map(w => near.filter(([id]) => (" " + hay(by.get(id)!)).includes(w)).length)
  const worth = hits.map(n => (n ? Math.log(1 + near.length / n) : 0)), sum = words.reduce((n, _, k) => n + (worth[k] || Math.log(1 + near.length)), 0) || 1
  const out = near.map(([id, p]) => { const h = " " + hay(by.get(id)!); return [id, p + MEANT.word * words.reduce((n, w, k) => n + (h.includes(w) ? worth[k] : 0), 0) / sum] as [string, number] })
  out.sort((a, b) => b[1] - a[1])
  // Baştakilere göre çok uzak kalanlar gösterilmez.
  const least = Math.max(MEANT.least, (out[2]?.[1] || 0) * MEANT.tail)
  set({ mean: { q, rank: new Map(out.filter(x => x[1] >= least).slice(0, MEANT.most)) } })
  document.getElementById("scroll")?.scrollTo(0, 0)
}
const askMind = async () => set({ mind: await browser.runtime.sendMessage({ type: "mind?" }) })
export async function turnMind(on: boolean) {
  await saveSettings({ mindOn: on })
  browser.runtime.sendMessage({ type: "mindNow" }).catch(() => {})
}
const askEyes = async () => set({ eyes: await browser.runtime.sendMessage({ type: "eyes?" }) })
/** Yalnızca X'te duran resimlere de bakılabilsin diye izin sorulur; verilmezse arşivde saklananlarla yetinilir. */
export async function turnEyes(on: boolean) {
  if (on) await browser.permissions.request({ origins: ["https://pbs.twimg.com/*"] }).catch(() => {})
  await saveSettings({ eyesOn: on })
  browser.runtime.sendMessage({ type: "eyesNow" }).catch(() => {})
}
/* ---------- Bulut ---------- */
export const WATCH_HOSTS = ["https://publish.twitter.com/*", "https://publish.x.com/*", "https://pbs.twimg.com/*", "https://i.ytimg.com/*"]
/** Ayarlar buluttan gelir ama Firefox izinleri gelmez: açık olan özelliklerin bu bilgisayarda eksik izinleri. */
async function lacking(s: Settings) {
  const { origins = [], permissions = [] } = await browser.permissions.getAll()
  const want = [
    ...(s.watchOn || (s.bigPics && s.bigPics !== "off") ? WATCH_HOSTS : []), ...((s.bigPics && s.bigPics !== "off") || s.favVideo ? ["https://cdn.syndication.twimg.com/*", "https://video.twimg.com/*"] : []),
    ...(s.fillOn ? FILL_HOSTS : []), ...(s.mapOn ? MAP_HOSTS : []), ...(s.xShow ? ["https://platform.twitter.com/*", "https://cdn.syndication.twimg.com/*", "https://pbs.twimg.com/*"] : []), ...(s.readPics || s.eyesOn ? ["https://pbs.twimg.com/*"] : []), ...(s.linksOn ? ["*://*/*"] : []),
  ]
  const all = origins.some(o => o === "*://*/*" || o === "<all_urls>")
  return { origins: all ? [] : [...new Set(want)].filter(o => !origins.includes(o)), permissions: s.backupOn && !permissions.includes("downloads") ? ["downloads"] : [] }
}
const askCloud = async () => { const cloud = await browser.runtime.sendMessage({ type: "cloud?" }); set({ cloud: { ...cloud, lack: cloud.on && cloud.last ? await lacking((await DB.get("meta", "settings")) || state.settings) : undefined } }) }
/** Düğmeden doğrudan çağrılmalı: izin penceresi yalnızca tıklamayla açılır. */
export async function connectCloud() {
  if (!(await browser.permissions.request({ origins: ["https://www.googleapis.com/*"], data_collection: ["websiteContent"] } as any))) return void toast("İzin verilmediği için Google Drive’a bağlanılmadı.")
  toast("Açılan pencerede Google hesabını seç ve izin ver.")
  if (await browser.runtime.sendMessage({ type: "cloudConnect" })) toast.success("Google Drive’a bağlandın. Arşivin arka planda eşitleniyor.")
  else toast.error("Google Drive’a bağlanılamadı. Pencereyi kapatmadan izin verip yeniden dene.")
  askCloud()
}
export const syncCloud = () => browser.runtime.sendMessage({ type: "cloudSync" }).catch(() => {})
export async function leaveCloud() {
  if (!confirm("Google Drive bağlantısı bu bilgisayarda kesilsin mi? Arşivin hem burada hem Drive’da kalır, ama artık eşitlenmez.")) return
  await browser.runtime.sendMessage({ type: "cloudLeave" })
  askCloud()
}
export async function allowLacking() {
  if (await browser.permissions.request(state.cloud.lack as any)) for (const type of ["fillNow", "linksNow", "eyesNow", "keepMedia", "keep"]) browser.runtime.sendMessage({ type }).catch(() => {})
  askCloud()
}
export function cloudText(c: Cloud) {
  if (c.error) return ({ giris: "Google oturumun kapanmış. Eşitlemenin sürmesi için yeniden bağlan.", ag: "Google Drive’a şu an ulaşılamıyor. Birazdan kendiliğinden yeniden denenecek.", dolu: "Google Drive’ında yer kalmadı, arşivin eşitlenemiyor.", disk: "Bu bilgisayarda yeterli boş yer olmadığı için eşitleme durdu.", kapali: "Google tarafındaki kurulum eksik: Drive hizmeti açılmamış." } as Record<string, string>)[c.error] || "Eşitleme bir sorun yüzünden durdu. Birazdan yeniden denenecek."
  const part = `%${Math.floor(c.part * 100)}`
  if (c.busy) return { in: `Gönderilerin buluttan iniyor: ${part}.`, out: "Gönderilerin ve ayarların buluta gidiyor…", means: "Yapay zekânın okudukları eşitleniyor…", picsIn: `Resimlerin buluttan iniyor: ${part}. O sırada arşivini kullanabilirsin.`, picsOut: `Resimlerin buluta gidiyor: ${part}. Firefox açıkken arka planda ilerler.`, "": "Bulutla karşılaştırılıyor…" }[c.phase]
  const at = c.last ? new Date(c.last).toLocaleString("tr", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : ""
  return `${at ? `Son eşitleme: ${at}.` : "Birazdan başlayacak."}${c.full === "drive" ? " Drive’ında az yer kaldığı için yeni resimler gönderilmiyor, gönderilerin ve ayarların eşitleniyor." : c.full === "disk" ? " Bu bilgisayarda az yer kaldığı için resimlerin bir bölümü inmedi." : ""}`
}
export function eyesText(e: Eyes) {
  if (e.error) return e.error === "yer" ? "Bilgisayarında yeterli boş yer olmadığı için resim tanıma kurulamadı." : e.error === "ag" ? "Resim tanıma internete ulaşamadı. Bağlantına bakıp yeniden dene." : "Resim tanıma bir sorun yüzünden durdu. Yeniden deneyebilirsin."
  if (e.phase === "down") return `Resim tanıma indiriliyor: %${Math.floor(e.part * 100)}.`
  const mins = (e.left * (e.pace || 1)) / 60
  return `Resimlere bakılıyor: ${num(e.left)} gönderi kaldı, yaklaşık ${mins < 60 ? `${Math.max(1, Math.round(mins))} dakika` : `${num(Math.round(mins / 60))} saat`}. Bir kez yapılır, Firefox açıkken arka planda ilerler.`
}
export async function dropMind() {
  await saveSettings({ mindOn: false })
  await browser.runtime.sendMessage({ type: "mindDrop" })
  set({ mean: null })
}
export function mindText(m: Mind) {
  if (m.error) return m.error === "yer" ? "Bilgisayarında yeterli boş yer olmadığı için yapay zekâ kurulamadı." : m.error === "ag" ? "Yapay zekâ indirilemedi. İnternetine bakıp yeniden dene." : "Yapay zekâ bir sorun yüzünden durdu. Yeniden deneyebilirsin."
  if (m.phase === "down") return `Yapay zekâ indiriliyor: %${Math.floor(m.part * 100)}.`
  const mins = (m.left * (m.pace || 0.08)) / 60
  return `Gönderilerin anlamına göre okunuyor: ${num(m.left)} gönderi kaldı, yaklaşık ${mins < 60 ? `${Math.max(1, Math.round(mins))} dakika` : `${num(Math.round(mins / 60))} saat`}. Bir kez yapılır, Firefox açıkken arka planda ilerler.`
}

/* ---------- Yerler ---------- */
const spots = new Map<string, { sig: string; p: Place | null; ask: Ask | null }>()
let got: Record<string, any[]> | null = null, wanted = ""
let locating: Promise<void> | null = null, again = false
/** Haritayı yükler ve her gönderinin yerini bulur. İlk harita ya da gönderi açılışında, parça parça çalışır. */
export function locate() {
  if (locating) { again = true; return locating }
  const run = (async () => {
    const atlas = state.atlas || (await loadAtlas())
    do {
      again = false
      // Tur sürerken yeni yanıt gelirse "got" boşaltılır; bu tur elindekiyle biter, sonra baştan bakılır.
      const known = (got ||= (await DB.get("meta", "spotGot")) || {})!
      const items = state.items, where = new Map<string, Place>(), asks = new Map<string, Ask>(), found = new Map<string, Place | null>(), home = atlas.places.get("TR/İstanbul")
      // Aynı yer birçok gönderide geçer: yanıt bir kez değerlendirilir.
      const exact = (a: Ask) => {
        const key = a.q[0] + "|" + (a.near?.id || "")
        if (!found.has(key)) {
          let p: Place | null = null
          for (const q of a.q) { const f = known[q]?.length ? pickFound(a, known[q], home) : null; if (f) { p = point(atlas, f.lon, f.lat, f.name, f.up, f.cc); break } }
          found.set(key, p)
        }
        return found.get(key)!
      }
      for (let n = 0, t = performance.now(); n < items.length; n++) {
        const i = items[n], sig = `${i.text.length}|${i.place || ""}|${i.geo || ""}|${i.picText?.length || 0}`
        let k = spots.get(i.id)
        if (k?.sig !== sig) spots.set(i.id, (k = { sig, ...placeOf(i, atlas) }))
        const p = (k.ask && exact(k.ask)) || k.p
        if (p) where.set(i.id, p)
        if (k.ask) asks.set(k.ask.q[0], k.ask)
        if (performance.now() - t > 24) { await new Promise(ok => setTimeout(ok)); t = performance.now() }
      }
      set({ atlas, where })
      if (state.settings.mapOn) {
        const rank = { adres: 0, sokak: 1, yapi: 2 }, list = [...asks.values()].sort((a, b) => rank[a.kind] - rank[b.kind]).map(a => a.q), key = hash(JSON.stringify(list))
        if (key !== wanted) { browser.runtime.sendMessage({ type: "wantSpots", list, now: !wanted }).catch(() => {}); wanted = key }
      }
    } while (again)
  })()
  locating = run.finally(() => { locating = null })
  return locating
}
/** Yazıdan ve etiketten bilinen yer; tam adresse ayrıca sorulacak yazı. */
function placeOf(i: Item, atlas: Atlas): { p: Place | null; ask: Ask | null } {
  if (i.place) return { p: i.place[0] === "@" ? readPoint(i.place, atlas) : atlas.places.get(i.place) || null, ask: null }
  // Instagram'da paylaşanın eklediği yer. "İstanbul" gibi geniş etiketler şehrin kendisi sayılır.
  if (i.geo) {
    const [lon, lat, name] = i.geo, same = name && atlas.names.get(Cat.norm(name.split(",")[0]).trim())?.[0]
    return { p: same || point(atlas, lon, lat, name || "Etiketlenen yer"), ask: null }
  }
  let p = findPlace(i.text, atlas)
  const ask = askFor(i, atlas, p) || (i.picText ? askFor(i, atlas, p, i.picText) : null)
  // Yer yalnızca anılıyorsa (maç, dava, kurum haberi) işaretlenmez.
  if (p && !/📍/u.test(i.text) && !shows(i.text)) p = null
  return { p, ask }
}
const MAP_HOSTS = ["https://nominatim.openstreetmap.org/*", "https://tiles.openfreemap.org/*"]
// Yazıdan alınan adres dışarı gittiği için Firefox'un veri izni de istenir.
export const askMap = (hosts = MAP_HOSTS) => browser.permissions.request({ origins: hosts, data_collection: ["websiteContent"] } as any)
/** Düğmeden doğrudan çağrılmalı: izin penceresi yalnızca tıklamayla açılır. */
export async function turnMap(on: boolean) {
  if (on && !(await askMap())) return void toast("İzin verilmediği için sokaklar gösterilmeyecek.")
  wanted = ""
  await saveSettings({ mapOn: on })
  await locate()
}
/** Elle yazılan adresin karşılıkları */
export async function searchSpot(q: string): Promise<Place[] | string> {
  const r = await browser.runtime.sendMessage({ type: "askSpot", q })
  if (!Array.isArray(r)) return "Adres hizmeti şu an yanıt vermiyor. Biraz sonra yeniden dene."
  const out = new Map<string, Place>()
  for (const f of r) {
    const a = f.address || {}, road = a.road || a.pedestrian || "", name = a.house_number && road && !f.name ? `${road} ${a.house_number}` : f.name || road
    if (!name) continue
    const p = point(state.atlas!, f.lon, f.lat, name, [a.neighbourhood, a.quarter, a.suburb, a.city_district, a.town, a.city, a.county, a.province, a.state].filter(Boolean), (a.country_code || "").toUpperCase())
    if (![...out.values()].some(o => label(o) === label(p))) out.set(p.id, p)
  }
  return [...out.values()]
}
export { wide }
export async function setPlace(i: Item, id: string) { await patch([i.id], { place: id }); await locate() }

/* ---------- Gönderi bilgileri ---------- */
/** Resmi arşivde olmayan ama X'te resmi ya da videosu olabilecek tweet. X'in arşiv dosyası resim adreslerini vermez. */
export const lacksPic = (i: Item) => i.platform === "x" && !i.thumb && !i.gone && !i.looked && (!!i.pic || (!i.author && !i.filled && (!i.text || /https:\/\/t\.co\/\w+\s*$/.test(i.text))))
const fresh = new Map<string, Partial<Item>>()
let freshAt: ReturnType<typeof setTimeout> | undefined
function putFresh() {
  clearTimeout(freshAt); freshAt = undefined
  const got = new Map(fresh)
  fresh.clear()
  set({ items: state.items.map(i => (got.has(i.id) ? { ...i, ...got.get(i.id) } : i)) })
}
/** Düğmeden doğrudan çağrılmalı: izin penceresi yalnızca tıklamayla açılır. */
export async function turnShow(on: boolean) {
  if (on && !(await browser.permissions.request({ origins: ["https://platform.twitter.com/*", "https://cdn.syndication.twimg.com/*", "https://pbs.twimg.com/*"] }))) return void toast("İzin verilmediği için resimler X’ten gösterilmeyecek.")
  await saveSettings({ xShow: on })
}
export const hasPic = (i: Item, pics: Set<string>) => (!!i.thumb && i.platform !== "instagram") || ((!!i.thumb || i.platform === "web") && pics.has(i.id))
export const who = (i: Item) => (i.platform === "youtube" || i.platform === "reddit" ? i.author : i.author ? "@" + i.author : i.authorName) || PLATFORMS[i.platform]
// t.co kısaltmaları bir şey anlatmaz; öteki bağlantıların yalnızca sitesi yazılır.
const tidyLinks = (s: string) => s.replace(/\s*https?:\/\/t\.co\/\w+/g, "").replace(/https?:\/\/(?:www\.)?([^\s/?#]+)[^\s]*/g, "$1").trim()
export type Link = { u: string; t?: string; s?: string; d?: string }
export const siteOf = (l: Link) => { try { return new URL(l.u).hostname.replace(/^(www|m|amp)\./, "") } catch { return l.u } }
/** Sayfanın başlığı; yoksa adresindeki kelimeler ("…/kuzey-ormanlari-icin-karar-12345.html"). */
export function linkText(l: Link) {
  if (l.t) return l.t
  const post = l.u.match(/^https?:\/\/(?:twitter|x)\.com\/(\w+)\/status\//)
  if (post) return `@${post[1]} hesabının tweet’i`
  try {
    const best = decodeURIComponent(new URL(l.u).pathname).split("/").map(p => p.replace(/\.\w{2,5}$/, "").split(/[-_+ ]+/).filter(w => /^\p{L}{2,20}$/u.test(w))).sort((a, b) => b.length - a.length)[0]
    if (best?.length > 2) return best.join(" ")
  } catch { /* bozuk adres */ }
  return siteOf(l)
}
export function body(i: Item) {
  const text = i.text.includes("http") ? tidyLinks(i.text) : i.text
  if (!text && i.links?.some(l => l.t)) return i.links.find(l => l.t)!.t!
  if (!text && i.eyes?.length) return `Resimde: ${i.eyes.slice(0, 3).join(", ")}`
  if (!text && i.text) return i.pic ? "Yalnızca resim paylaşmış" : "Yalnızca resim ya da bağlantı paylaşmış"
  return text || (i.platform !== "instagram" ? "Yazısı olmayan gönderi" : i.detail === "gone" ? "Açıklaması okunamadı" : i.detail ? "Açıklaması yok" : "Açıklaması henüz okunmadı")
}
export const title = (i: Item) => body(i).split("\n").map(l => l.trim()).find(Boolean) || body(i)
// Her kategorinin listedeki yerine göre sabit bir rengi olur (komşular birbirinden uzak tonlar alır).
export function hue(id?: string | null) {
  const n = state.settings.categories.findIndex(c => c.id === id)
  return n < 0 ? 100 : Math.round(25 + n * 137.5) % 360
}
export function whyText(i: Item) {
  const w = (i.words || []).slice(0, 3).map(x => `“${x}”`).join(", ")
  if (i.why === "elle") return "Kategoriyi sen seçtin."
  if (i.why === "hesap") return "Bu hesabın gönderileri hep bu kategoriye gidiyor."
  if (i.why === "kelime") return `Neden burada? Yazısında ${w} geçiyor.`
  if (i.why === "benzer") return "Neden burada? Bu hesabın diğer gönderileri çoğunlukla burada."
  if (i.why === "kanal") return `${i.authorName || i.author} bu konuda bilinen bir ${i.platform === "reddit" ? "topluluk" : "hesap"}.`
  if (i.why === "ogrenme") return "Neden burada? Aynı kategorideki gönderilerine çok benziyor."
  if (i.why === "resim") return "Neden burada? Yazısı yeterli değildi, resminde görünenlere bakıldı."
  if (i.maybe && !w) return `Emin değilim. “${catName(i.maybe)}” gönderilerine benziyor.`
  if (i.maybe) return `Emin değilim. Yazısında ${w} geçiyor, “${catName(i.maybe)}” olabilir.`
  return "Yazısında hiçbir kategorinin kelimesi geçmiyor."
}

/* ---------- Benzer gönderiler: ortak ve seyrek kelimelere göre ---------- */
type Index = { n: number; ids: string[]; at: Map<string, number>; posts: Map<string, number[]>; size: number[] }
let index: Index | null = null, building: Promise<Index> | null = null
const stems = (i: Item) => { const t = `${i.text} ${(i.tags || []).join(" ")}`; return [...new Set(Cat.norm(t.includes("http") ? t.replace(/https?:\/\/\S+/g, " ") : t).split(" ").filter(w => w.length > 3).map(w => w.slice(0, 6)))] }
/** Dizin pahalıdır: gönderi sayısı değişince, arayüz donmasın diye parça parça kurulur. */
function indexed(): Promise<Index> {
  const { items } = state
  if (index?.n === items.length) return Promise.resolve(index)
  return building ||= pieces((function* () {
    const words: string[][] = [], posts = new Map<string, number[]>(), at = new Map<string, number>()
    let n = 0
    for (const i of items) {
      const ws = stems(i)
      words.push(ws); at.set(i.id, n)
      for (const w of ws) { const p = posts.get(w); if (p) p.push(n); else posts.set(w, [n]) }
      if (++n % 50 === 0) yield
    }
    const size: number[] = []
    for (const ws of words) {
      let a = 0
      for (const w of ws) a += Math.log(words.length / posts.get(w)!.length) ** 2
      if (size.push(Math.sqrt(a) || 1) % 200 === 0) yield
    }
    return (index = { n: items.length, ids: items.map(i => i.id), at, posts, size })
  })()).finally(() => { building = null })
}
export async function similar(item: Item, count = 6) {
  const { n: total, ids, at, posts, size } = await indexed(), scores = new Map<number, number>()
  const mine = stems(item).filter(w => (posts.get(w)?.length || 0) > 1 && posts.get(w)!.length < total * 0.1)
  for (const w of mine) {
    const p = posts.get(w)!, v = Math.log(total / p.length) ** 2
    for (const n of p) scores.set(n, (scores.get(n) || 0) + v)
  }
  const me = at.get(item.id) ?? -1, own = size[me] || 1
  const best = [...scores].filter(([n]) => n !== me).map(([n, v]) => [n, v / (size[n] * own)] as const).filter(([, v]) => v > 0.12)
    .sort((a, b) => b[1] - a[1]).slice(0, count).map(([n]) => ids[n]), found = new Map<string, Item>()
  for (const i of state.items) if (best.includes(i.id)) found.set(i.id, i)
  return best.map(id => found.get(id)).filter(i => !!i)
}
/** Açılıştan sonra boş anlarda arama, etiketler ve benzer gönderiler hazırlanır ki ilk kullanımda beklenmesin. */
let warming = false
async function warm() {
  if (warming) return
  warming = true
  try {
    await new Promise(ok => setTimeout(ok, 1000))
    await keepGuesses()
    await pieces((function* () { let n = 0; for (const i of state.items) { hay(i); tagsOf(i); if (++n % 50 === 0) yield } })())
    await indexed()
  } finally { warming = false }
}

/* ---------- Geçmişte bugün ---------- */
const COUNT = ["", "Bir", "İki", "Üç", "Dört", "Beş", "Altı", "Yedi", "Sekiz", "Dokuz", "On"]
export type Memory = { item: Item; label: string }
export function memories(items: Item[], pics: Set<string>, today = new Date()): Memory[] {
  const good = items.filter(i => hasPic(i, pics) && i.text.length > 12)
  const year = today.getFullYear(), noon = new Date(year, today.getMonth(), today.getDate(), 12).getTime()
  const near = (span: number) => good.flatMap(item => {
    const ms = item.likedAt || item.date, d = ms && new Date(ms)
    if (!d || d.getFullYear() >= year) return []
    const off = Math.abs(new Date(year, d.getMonth(), d.getDate(), 12).getTime() - noon) / 864e5
    if (off > span + 0.1) return []
    const n = year - d.getFullYear()
    return [{ item, off, label: `${COUNT[n] || n} yıl önce ${off < 0.5 ? "bugün" : "bu hafta"} ${item.likedAt ? "beğendin" : "paylaşılmış"}` }]
  }).sort((a, b) => a.off - b.off || (b.item.date || 0) - (a.item.date || 0))
  const found = near(3).slice(0, 12)
  if (found.length) return found
  return good.length ? [{ item: good[Math.floor(Math.random() * good.length)], label: "Arşivinden" }] : []
}
/* Günün seçkisi: her gün, en az altı aylık on gönderi. Gün içinde aynı onu kalır; "kalsın" denen bir daha sorulmaz. */
export type Daily = { day: string; ids: string[]; labels: Record<string, string>; done: { id: string; what: "keep" | "fav" | "out" }[] }
const stamp = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
export function daily(size = 10): Daily {
  const day = stamp()
  try { const was: Daily = JSON.parse(localStorage.daily); if (was.day === day) return was } catch { /* ilk gün */ }
  let seed = 7
  for (const c of day) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619)
  const roll = (id: string) => { let h = seed; for (let k = 0; k < id.length; k++) h = Math.imul(h ^ id.charCodeAt(k), 16777619); h ^= h >>> 15; return Math.imul(h, 2246822519) >>> 0 }
  const old = Date.now() - 180 * 864e5
  const pool = state.items.filter(i => !i.kept && !i.fav && !i.note && !i.cols?.length && !bare(i) && (i.likedAt || i.date || Infinity) < old && (hasPic(i, state.pics) || i.text.length > 12))
  const out: Item[] = [], labels: Daily["labels"] = {}, n = new Map<string, number>()
  // Önce yıllar önce bugünlerden en çok üçü, sonra karışık; aynı siteden ve kategoriden yığılmasın.
  for (const m of memories(pool, state.pics)) if (out.length < 3 && m.label !== "Arşivinden") { out.push(m.item); labels[m.item.id] = m.label }
  const list = pool.map(i => [roll(i.id), i] as const).sort((a, b) => a[0] - b[0]).map(x => x[1])
  for (const loose of [false, true]) for (const i of list) {
    if (out.length >= size) break
    if (out.includes(i)) continue
    const c = "c" + (i.cat || ""), p = "p" + i.platform
    if (!loose && ((n.get(c) || 0) >= 2 || (n.get(p) || 0) >= 5)) continue
    n.set(c, (n.get(c) || 0) + 1); n.set(p, (n.get(p) || 0) + 1)
    out.push(i)
  }
  const d: Daily = { day, ids: out.map(i => i.id), labels, done: [] }
  if (out.length) localStorage.daily = JSON.stringify(d)
  return d
}
export async function judge(d: Daily, i: Item, what: Daily["done"][number]["what"]) {
  if (what === "out") { await DB.patch([i.id], { hidden: true }); set({ items: state.items.filter(x => x.id !== i.id) }) }
  else await patch([i.id], { kept: Date.now(), ...(what === "fav" && { fav: true }) })
  const next = { ...d, done: [...d.done, { id: i.id, what }] }
  localStorage.daily = JSON.stringify(next)
  return next
}
export async function unjudge(d: Daily) {
  const last = d.done[d.done.length - 1]
  if (last.what === "out") { await DB.patch([last.id], { hidden: false }); await load() }
  else await patch([last.id], { kept: undefined, ...(last.what === "fav" && { fav: false }) })
  const next = { ...d, done: d.done.slice(0, -1) }
  localStorage.daily = JSON.stringify(next)
  return next
}

/* ---------- Dosya ve yedek ---------- */
/** tell: 0 ile 1 arasında ne kadarının eklendiği. */
export async function importFile(f: File, tell: (part: number) => void) {
  const r = await Import.read(f)
  if (r.media) {
    const { added } = await r.media(tell)
    return added ? `Resim yedeği geri yüklendi: ${num(added)} gönderinin resmi ya da videosu eklendi.` : "Bu yedekteki resimlerin hepsi zaten arşivinde."
  }
  if (r.backup) {
    const have = new Map((await DB.all()).map(i => [i.id, i]))
    const all = r.backup.items
    for (let n = 0; n < all.length; n += 1000) {
      await DB.putItems(all.slice(n, n + 1000).map(i => {
        const old = have.get(i.id)
        return old ? { ...DB.merge(old, i), manualCat: i.manualCat || old.manualCat } : i
      }))
      tell(Math.min(1, (n + 1000) / all.length))
    }
    const b = { ...defaults(r.backup.settings), added: r.backup.settings.added || [], loose: r.backup.settings.loose || {}, authorTags: r.backup.settings.authorTags || {} }, mine = state.settings.collections.filter(c => !b.collections.some(x => x.id === c.id))
    await saveSettings({ ...b, collections: [...b.collections, ...mine] })
    const old = await DB.scans()
    for (const [k, v] of Object.entries(r.backup.scans || {})) if (!old[k]) await DB.put("meta", "scan:" + k, v)
    return `Yedek geri yüklendi: ${num(r.backup.items.length)} gönderi.`
  }
  let added = 0
  for (let n = 0; n < r.items.length; n += 500) {
    added += (await DB.upsert(r.items.slice(n, n + 500))).filter(x => x.isNew).length
    tell(Math.min(1, (n + 500) / r.items.length))
  }
  const at = r.items[0].platform
  await DB.put("meta", "scan:file-" + at, { last: Date.now(), found: r.items.length, added, reason: "end", fullDone: true, total: r.items.length })
  return `Dosyada ${num(r.items.length)} gönderi var. ${added === r.items.length ? "Hepsi arşivine eklendi." : added ? `${num(added)} tanesi eklendi, ötekiler zaten arşivindeydi.` : "Hepsi zaten arşivinde, eklenecek yeni gönderi yok."}${at === "reddit" && added ? " Yazılarını ve resimlerini de almak için Reddit’teki “Kaydedilenler”i bir kez al." : ""}`
}
export async function backup() {
  const blob = new Blob([JSON.stringify({ arsivim: 1, settings: state.settings, scans: await DB.scans(), items: await DB.all() })], { type: "application/json" })
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `arsivim-yedek-${new Date().toISOString().slice(0, 10)}.json` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

export const loadSaved = async () => set({ saved: (await DB.get("meta", "backup")) || {} })

/* ---------- Kendiliğinden güncelleme ---------- */
export const autoDays = (s: Settings) => s.autoDays ?? 3
async function autoUpdate() {
  const days = autoDays(state.settings), at = (await DB.get("meta", "autoAt")) || 0
  if (!days || state.live.length || document.hidden || Date.now() - at < 20 * 3600e3) return
  // Yalnızca bir kez sonuna kadar gidilmiş sayfalar: onlarda yenilere bakmak birkaç dakika sürer.
  const keys = allSources(state.settings).filter(x => state.scans[x.key]?.fullDone && Date.now() - state.scans[x.key].last > days * 864e5).map(x => x.key)
  if (!keys.length) return
  toast("Yeni beğenilerine bakılacak", {
    id: "auto", duration: 10000, description: `${keys.length} sayfa birkaç dakikalığına bir sekmede açılır, bitince buraya dönülür.`,
    action: { label: "Şimdi değil", onClick: () => DB.put("meta", "autoAt", Date.now()) },
    onDismiss: () => DB.put("meta", "autoAt", Date.now()),
    onAutoClose: () => { if (!state.live.length) browser.runtime.sendMessage({ type: "start", keys, auto: true }) },
  })
}

/* ---------- Arka plandan gelen haberler ---------- */
let timer = 0, dirty = false
async function refresh() {
  timer = 0
  if (document.hidden) { dirty = true; return } // Tarama sekmesi öndeyken liste boşuna yenilenmez.
  dirty = false
  const t = performance.now()
  await load()
  cost = performance.now() - t
}
let cost = 0
const later = () => { timer ||= window.setTimeout(refresh, Math.max(2500, cost * 10)) }
// Sıradaki sayfa değişince sonuçlar da hemen okunur; gönderilerin yeniden yüklenmesi beklenmez.
const keysOf = (live: Live[]) => live.map(l => l.key).join()
async function applyLive(live: Live[]) {
  if (keysOf(live) === keysOf(state.live)) return set({ live })
  const [scans, saved] = await Promise.all([DB.scans(), DB.get("meta", "settings")])
  set({ live, scans, settings: { ...state.settings, playlists: saved?.playlists || state.settings.playlists } })
}
const askLive = async () => applyLive(await browser.runtime.sendMessage({ type: "live" }))
const askSpots = async () => set({ spot: await browser.runtime.sendMessage({ type: "spot?" }) })
const askDates = async () => set({ dates: await browser.runtime.sendMessage({ type: "dates?" }) })
const askLinks = async () => set({ links: await browser.runtime.sendMessage({ type: "links?" }) })
const askFill = async () => set({ fill: await browser.runtime.sendMessage({ type: "fill?" }) })
export const FILL_HOSTS = ["https://publish.twitter.com/*", "https://publish.x.com/*"]
/** Düğmeden doğrudan çağrılmalı: izin penceresi yalnızca tıklamayla açılır. */
export async function turnFill(on: boolean) {
  if (on && !(await browser.permissions.request({ origins: FILL_HOSTS }))) return void toast("İzin verilmediği için eski tweet’ler tamamlanmayacak.")
  await saveSettings({ fillOn: on })
  browser.runtime.sendMessage({ type: "fillNow" }).catch(() => {})
}
export async function turnDates(on: boolean) {
  await saveSettings({ ytDates: on })
  browser.runtime.sendMessage({ type: "datesNow" }).catch(() => {})
}
/** Bağlantılar her siteye gidebildiği için Firefox bütün siteler için izin sorar. Durdurunca izin geri verilmez:
    Firefox o sırada, bu izin varken açılmış öteki özelliklerin izinlerini de silerdi. */
export async function turnLinks(on: boolean) {
  if (on && !(await browser.permissions.request({ origins: ["*://*/*"] }))) return void toast("İzin verilmediği için bağlantıların başlıkları alınmayacak.")
  await saveSettings({ linksOn: on })
  browser.runtime.sendMessage({ type: "linksNow" }).catch(() => {})
}
export function linksText(f: Fill) {
  if (f.until > Date.now()) return `X ara verdirdi ya da internet kesik, ${clock(f.until)} gibi kendiliğinden devam edecek. ${num(f.left)} tweet kaldı.`
  const mins = (f.left * 1.2) / 60
  return `Bağlantıların başlıkları alınıyor: ${num(f.left)} tweet kaldı, yaklaşık ${mins < 60 ? `${Math.max(1, Math.round(mins))} dakika` : `${num(Math.round(mins / 60))} saat`}. Firefox açıkken arka planda ilerler.`
}
const clock = (t: number) => new Date(t).toLocaleTimeString("tr", { hour: "2-digit", minute: "2-digit" })
export function datesText(f: Fill) {
  if (f.until > Date.now()) return `YouTube ara verdirdi, ${clock(f.until)} gibi kendiliğinden devam edecek. ${num(f.left)} video kaldı.`
  const mins = (f.left * 2.5) / 60
  return `YouTube tarihleri alınıyor: ${num(f.left)} video kaldı, yaklaşık ${mins < 60 ? `${Math.max(1, Math.round(mins))} dakika` : `${num(Math.round(mins / 60))} saat`}. Firefox açıkken arka planda ilerler.`
}
export function fillText(f: Fill) {
  if (f.until > Date.now()) return `X ara verdirdi, ${new Date(f.until).toLocaleTimeString("tr", { hour: "2-digit", minute: "2-digit" })} gibi kendiliğinden devam edecek. ${num(f.left)} tweet kaldı.`
  const mins = (f.left * 1.4) / 60
  return `Eski tweet’lerin hesapları alınıyor: ${num(f.left)} tweet kaldı, yaklaşık ${mins < 60 ? `${Math.max(1, Math.round(mins))} dakika` : `${num(Math.round(mins / 60))} saat`}. Firefox açıkken arka planda ilerler.`
}
export const checkUpdate = async (now = false) => set({ newVersion: await browser.runtime.sendMessage({ type: "newVersion", now }) })
export async function applyUpdate() {
  const r = await browser.runtime.sendMessage({ type: "applyUpdate" })
  if (!r) return
  if (r === "scanning") return void toast("Tarama sürüyor. Bitince yeniden dene.")
  location.assign(r) // bu bir eklenti dosyası: sayfa yerinde kalır, Firefox sorar
  toast("Firefox iki kez soracak, ikisini de onayla. Arşivim yeni sürümle kendiliğinden açılır.", { duration: 20000 })
}
/** Menüdeki sürüm satırından elle bakılır. */
export async function lookForUpdate() {
  await checkUpdate(true)
  toast(state.newVersion.version ? `Arşivim ${state.newVersion.version} hazır. Üstteki “Güncelle”ye bas.` : state.newVersion.failed ? "Şu an bakılamadı. İnternet bağlantını denetle, biraz sonra yeniden dene." : "En yeni sürümü kullanıyorsun.")
}
export function start() {
  browser.runtime.onMessage.addListener((m: any) => {
    if (m.type === "changed") later()
    if (m.type === "detail" && !document.hidden) later()
    if (m.type === "shown" && m.change) {
      // Büyük arşivde listeyi her resimde yeniden kurmak kasar: gelenler toplu işlenir.
      fresh.set(m.id, m.change)
      if (state.open === m.id) putFresh()
      else freshAt ||= setTimeout(putFresh, 3000)
    }
    if (m.type === "update") checkUpdate()
    if (m.type === "keeper") loadSaved()
    if (m.type === "fill" && !document.hidden) set({ fill: m.state })
    if (m.type === "dates" && !document.hidden) set({ dates: m.state })
    if (m.type === "links" && !document.hidden) set({ links: m.state })
    if (m.type === "mind") { if (!document.hidden) set({ mind: m.state }); if (!m.state.phase && !m.state.error) learn() }
    if (m.type === "cloud" && !document.hidden) { const was = state.cloud; set({ cloud: { ...m.state, lack: was.lack } }); if (was.busy && !m.state.busy) askCloud() }
    if (m.type === "eyes" && !document.hidden) set({ eyes: m.state })
    if (m.type === "spot") { if (!document.hidden) set({ spot: m.state }); if (m.fresh) { got = null; if (state.atlas) locate() } }
    if (m.type === "live" && !document.hidden) applyLive(m.live)
  })
  let left = 0
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { left = Date.now(); return }
    askFill(); askDates(); askLinks(); askEyes(); askCloud(); checkUpdate()
    askMind()
    askSpots()
    askLive().then(() => { if (Date.now() - left > 30 * 60e3) autoUpdate() })
    if (dirty) refresh()
  })
  browser.windows.getCurrent().then(w => set({ ownWindow: w.type === "popup" }))
  load().then(() => { checkUpdate(); loadSaved(); askFill(); askDates(); askLinks(); askMind(); askEyes(); askCloud(); askLive().then(autoUpdate) })
}
