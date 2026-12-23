// Gönderi yazısından tarif çıkarır: malzemeler ve yapılışı. Emin olunamıyorsa tarif sayılmaz.
import type { Item } from "./archive"

export type Recipe = { ingredients: { head?: string; list: string[] }[]; steps: string[]; count: number }
const UNIT = /(su barda[ğg]|[çc]ay barda[ğg]|bardak|yemek ka[şs][ıi][ğg]|tatl[ıi] ka[şs][ıi][ğg]|[çc]ay ka[şs][ıi][ğg]|kahve fincan|(^|[\d\s])(adet|paket|gr|gram|g|kg|ml|lt|litre|di[şs]|demet|dal|dilim|tutam|avu[çc]|sb|yk|tk|[çc]k|cups?|tbsps?|tsps?|tablespoons?|teaspoons?|oz|ounces?|lbs?|pounds?|grams?|cloves?|sticks?|cans?|slices?|q\.b)(?![\p{L}]))/iu
const COUNT = /^(\d|[½¼¾⅓⅔]|yar[ıi]m |bir |iki |üç |dört |half |one |two |a (few|pinch|handful) )/iu
const HEAD = /^(gerekli )?(malzeme(ler|si|leri|miz)?|i[çc]indekiler|ingredients?|ingredienti|what you need|you.?ll need)(?![\p{L}])/iu
const STEPS = /^(yap[ıi]l[ıi][şs][ıi]?|haz[ıi]rlan[ıi][şs][ıi]?|yap[ıi]m[ıi]|nas[ıi]l yap[ıi]l[ıi]r|tarif[ıi]?\s*:|instructions?|directions?|method|preparation|how to( make)?|steps?|procedimento)(?![\p{L}])/iu
const NOISE = /^([#@]|[.\-_•·—–\s]*$|(follow|takip|link|kaydet|save)(?![\p{L}]))/iu
// Baştaki madde imi, emoji ve sıra numarası
const strip = (l: string) => l.replace(/^(?:[\s•·▪◾◽*\-–—➖✔✅☑👉👇🏻🏼🏽🏾🏿]|\p{Extended_Pictographic}|\uFE0F|\u200D)+/u, "").replace(/(?:\s|\p{Extended_Pictographic}|\uFE0F|\u200D|👇|[🏻🏼🏽🏾🏿])+$/u, "").trim()
const TITLED = /^(.{2,40}?)\s+(i[çc]in\s+)?(malzeme(ler|leri|si)?|ingredients)\s*[:;]?$/iu
const ends = (l: string) => /[:;]$/.test(l) || /(^|\s)i[çc]in\s*[:;]?$/iu.test(l) || /ingredients\s*:?$/i.test(l)
const isIng = (l: string) => l.length < 80 && !/[.!?]$/.test(l.replace(/q\.b\.$/, "")) && (COUNT.test(l) || (UNIT.test(l) && /\d|[½¼¾]|yar[ıi]m/i.test(l)))

export function readRecipe(text: string): Recipe | null {
  if (text.split("\n", 4).length < 4) return null
  const groups: Recipe["ingredients"] = [{ list: [] }], steps: string[] = []
  let at: "" | "ing" | "steps" = "", named = false, units = 0
  const add = (l: string) => { groups.at(-1)!.list.push(l); if (UNIT.test(l)) units++ }
  const group = (l: string) => { const g = groups.at(-1)!, head = l.replace(/\s*[:;]+$/, ""); if (!g.list.length) g.head = head; else groups.push({ head, list: [] }) }
  for (const raw of text.split("\n")) {
    const numbered = /^\s*(\d+[.)]\s|\d\uFE0F?\u20E3)/u.test(raw)
    let l = strip(raw.replace(/^\s*(\d\uFE0F?\u20E3)+\s*/u, ""))
    if (numbered && isIng(l.replace(/^\d+[.)]\s+/, ""))) l = l.replace(/^\d+[.)]\s+/, "")
    if (!l || NOISE.test(l)) continue
    if (STEPS.test(l) && l.length < 60 && (at || ends(l) || l.split(" ").length < 4)) { if (named || groups[0].list.length > 1) { at = "steps"; continue } }
    if (at === "steps") { if (ends(l) && isIng(l)) group(l); else steps.push(l.replace(/^\d+[.)]\s*/, "")); continue }
    const titled = l.match(TITLED)
    if (titled) { named = true; at = "ing"; group(titled[1]); continue }
    if (HEAD.test(l)) {
      named = true; at = "ing"
      const rest = l.replace(/^[^:]*:\s*/, "")
      if (l.includes(":") && rest && rest.includes(",")) rest.split(/,\s+/).forEach(x => add(x.trim()))
      continue
    }
    const step = (numbered && l.split(" ").length > 4 && !isIng(l)) || l.length > 95 || (/[.!]$/.test(l) && l.split(" ").length > 5)
    if (at === "ing") {
      if (step) { if (groups[0].list.length) { at = "steps"; steps.push(l.replace(/^\d+[.)]\s*/, "")) } }
      else if (ends(l)) group(l)
      else add(l)
    } else if (isIng(l)) { at = "ing"; add(l) }
    else if (ends(l) && l.length < 50) group(l)
  }
  const ingredients = groups.filter(g => g.list.length), count = ingredients.reduce((a, g) => a + g.list.length, 0)
  if (count < 3 || count > 60 || (named ? units < 1 && !steps.length : units < 3)) return null
  // Tek parça uzun anlatım cümlelere bölünür ki mutfakta takip edilebilsin.
  const split = steps.flatMap(l => (l.length > 220 ? l.split(/(?<=[.!])\s+(?=[\p{Lu}\d])/u) : [l])).filter(l => l.length > 3)
  return { ingredients, steps: split, count }
}
const known = new Map<string, { text: string; r: Recipe | null }>()
export function recipeOf(i: Item) {
  let k = known.get(i.id)
  if (k?.text !== i.text) known.set(i.id, (k = { text: i.text, r: i.text.length > 60 ? readRecipe(i.text) : null }))
  return k.r
}
