// Yazıdan sokak, yapı ve açık adres ayıklar. Buradan yalnızca kısa bir arama yazısı çıkar ("Rumeli Caddesi, Şişli, İstanbul");
// gönderinin kendisi hiçbir yere gitmez. Yazı bir yerden yalnızca söz ediyorsa (maç, dava, kurum haberi) yer sayılmaz.
import type { Item } from "./archive"
import { findPlace, label, path, type Atlas, type Place } from "./places"

/** q: sırayla denenecek arama yazıları */
export type Ask = { q: string[]; name: string; near: Place | null; kind: "adres" | "sokak" | "yapi" }
const W = "[\\p{Lu}\\d][\\p{L}\\d.'’-]*", GLUE = "(?:de|da|di|del|della|dei|des|du|la|le|les|al|el|ve|of|the|von|van|do|dos)"
const NAME = `(?:${W})(?:[ -](?:${GLUE}[ ])?${W}){0,4}`
const END = "(?=$|[^\\p{L}\\d]|(?:['’]|n?[dt][ae]|n?[ıiuü]n|y?[ae])(?!\\p{L}{4}))"
// Türkçe ve İngilizcede tür sonda, Fransızca, İtalyanca, İspanyolca ve Portekizcede başta yazılır.
const STREET = new RegExp(`(?<![\\p{L}\\d@#])(${NAME})[ ](Sokağı|Sokak|Sok\\.?|Sk\\.?|Caddesi|Cadde|Cad\\.?|Cd\\.?|Bulvarı|Blv\\.?|Yokuşu|Çıkmazı|Meydanı|Street|St\\.|Avenue|Ave\\.?|Road|Rd\\.|Boulevard|Blvd\\.?|Square)${END}`, "gu")
const ENGLISH = /(?:Street|St\.|Avenue|Ave\.?|Road|Rd\.|Boulevard|Blvd\.?|Square|Station|Market|Hotel|Church|Bridge)$/
const STREET2 = new RegExp(`(?<![\\p{L}\\d@#])((?:Rue|Avenue|Boulevard|Quai|Via|Viale|Piazza|Piazzale|Corso|Vicolo|Calle|Plaza|Carrer|Paseo|Avenida|Rua|Praça|Largo)[ ](?:${GLUE}[ ])*${NAME})${END}`, "gu")
const STREET3 = /(?<![\p{L}\d@#])(\p{Lu}[\p{L}-]*(?:straße|strasse|platz|allee|gasse|straat|gracht|-(?:Straße|Strasse|Platz|Allee|Ufer|Damm|Gasse)))(?!\p{L})/gu
const BUILT = "Camii|Cami|Camisi|Mescidi|Kilisesi|Sinagogu|Müzesi|Köşkü|Konağı|Yalısı|Kasrı|Pasajı|Hanı|Hamamı|Çeşmesi|Medresesi|Külliyesi|Türbesi|Tekkesi|Kışlası|Kalesi|Kulesi|Surları|Sarnıcı|Köprüsü|İskelesi|Garı|Apartmanı|Apt\\.?|Palas|Oteli|Sineması|Sahnesi|Mezarlığı|Çarşısı|Bedesteni|Manastırı|Parkı|Korusu|Plajı|Koyu|Şelalesi|Kanyonu|Feneri|Antik Kenti|Sarayı|Kapısı|İşhanı|Fabrikası"
const BUILDING = new RegExp(`(?<![\\p{L}\\d@#])(${NAME}[ ](?:${BUILT}|Museum|Cathedral|Church|Palace|Castle|Tower|Bridge|Station|Temple|Basilica|Monastery|Library|Hotel|Market|Beach))${END}`, "gu")
const BUILDING2 = new RegExp(`(?<![\\p{L}\\d@#])((?:Musée|Château|Palais|Pont|Église|Cathédrale|Palazzo|Basilica|Chiesa|Museo|Castello|Ponte|Palacio|Iglesia|Catedral|Castillo)[ ](?:${GLUE}[ ])*${NAME})${END}`, "gu")
// Tek başına bir yeri göstermeyen ya da kurum olarak anılanlar
const VAGUE = /^(?:(?:bir|bu|şu|o|her|eski|yeni|büyük|küçük|ana|ara|arka|yan|orta|aynı|tarihi|güzel|merkez|cumhurbaşkanlığı|başbakanlık|çankaya|beyaz|ak|adalet|bakanlık|the|a|this|main|doğu|batı|kuzey|güney|üst|alt|high|times|wall|white|power|black|our|my|first|big|old|new)\s+)+\S+$/iu
const PLACE_LINE = /(?:^|\s)(?:📍|📌|🗺️?)\s*[:|]?|(?:^|\s)(?:adres(?:i|imiz)?|address|konum|location|lokasyon|où|dove|dirección)\s*[:;]/iu
const HOUSE = /\bno\s*[:.]?\s*\d+|\b\d{1,5}[a-z]?\b/iu
const strip = (s: string) => s.replace(/https?:\S+/g, " ").replace(/[@#]\S+/g, " ").replace(/\p{Extended_Pictographic}|\p{Emoji_Component}(?<!\d)/gu, " ").replace(/[|•"“”()[\]]/g, " ").replace(/\s+/g, " ").trim()
const LONG: [RegExp, string][] = [[/\b(?:Sok|Sk)\b\.?/gu, "Sokak"], [/\b(?:Cad|Cd)\b\.?/gu, "Caddesi"], [/\bMah\b\.?/gu, "Mahallesi"], [/\bBlv\b\.?/gu, "Bulvarı"], [/\bApt\b\.?/gu, "Apartmanı"], [/(?<!\p{L})(?:Camisi|Cami)(?!\p{L})/gu, "Camii"]]
// Resmî adı değişen ya da haritada başka adla duran bilinen yerler
const KNOWN: [RegExp, string][] = [[/^(?:Birinci |1\. ?)?Boğaz(?:içi)? Köprüsü$/u, "15 Temmuz Şehitler Köprüsü"], [/^Pera Palas(?: Oteli)?$/u, "Pera Palace Hotel"], [/^Bahariye Caddesi$/u, "General Asım Gündüz Caddesi"]]
const longer = (s: string) => LONG.reduce((a, [r, v]) => a.replace(r, v), s)

/* Yerden söz eden ama orayı göstermeyen yazılar. */
const AWAY = /(?<!\p{L})(?:maç|maçı|gol|golü|derbi|transfer|taraftar\p{L}*|teknik direktör|hakem|lig|kupa|puan|seçim\p{L}*|milletvekil\p{L}*|bakan|bakanı|bakanlığı|cumhurbaşkan\p{L}*|başsavcı\p{L}*|savcı\p{L}*|mahkeme\p{L}*|dava|davası|duruşma\p{L}*|gözaltı\p{L}*|tutukla\p{L}*|büyükşehir|akp|chp|mhp|hdp|dem parti|iyi parti|erdoğan|imamoğlu|demirtaş|terör\p{L}*|operasyon\p{L}*|deprem\p{L}*|son dakika|match|goal|league|election\p{L}*|police|court|breaking|fenerbahçe\p{L}*|galatasaray\p{L}*|trabzonspor\p{L}*|bjk|futbol\p{L}*|football\p{L}*|uefa|topçu\p{L}*|saldırı\p{L}*|öldür\p{L}*|katled\p{L}*|facia\p{L}*|patlama\p{L}*|miting\p{L}*|protesto\p{L}*|istifa\p{L}*|polis\p{L}*|emniyet\p{L}*|belediyesi|belediye başkan\p{L}*|valiliği|kaymakam\p{L}*|otoyol\p{L}*|üniversitesi|gazeteci\p{L}*)(?!\p{L})/giu
const HERE = /(?:hayalleme\p{L}*|#eski\p{L}*|\b1[89]\d\d\b|\b20[0-2]\d\s*(?:$|[).,#])|['’]l[ae]r|\byıllar\p{L}*|\bburası\b|\bburada\b|\bfotoğraf\p{L}*|\bfoto\b|\bgörünü\p{L}*|\bmanzara\p{L}*|\bbakış\b|\bbina\p{L}*|\bapartman\p{L}*|\bmimar\p{L}*|\btarihi\b|\beski\p{L}*|\bköşk\p{L}*|\bsokak\p{L}*|\bsemt\p{L}*|\bmahalle\p{L}*|\brestor\p{L}*|\blokanta\p{L}*|\bkahvaltı\p{L}*|\blezzet\p{L}*|\bmekan\p{L}*|\bmekân\p{L}*|\bmenü\p{L}*|\bkebap\p{L}*|\bcafe\b|\bkafe\p{L}*|\bmust visit\b|\brestaurant\b|\bstreet\b|\bbuilt\b|\barchitect\p{L}*|\bphoto\p{L}*|\bgez\p{L}*|\bplaj\p{L}*|📍|📷|📸|📌)/giu
/** Yazı o yeri mi gösteriyor (>0), yoksa oradan haber mi veriyor (<0)? */
export const presence = (text: string) => Math.min(4, text.match(HERE)?.length || 0) - 1.5 * Math.min(4, text.match(AWAY)?.length || 0)

/** Yazı o yeri gösteriyor sayılır mı? Kısa resim altı yazıları da ("Kınalıada #adalar") sayılır. */
export function shows(text: string) {
  const n = presence(text)
  return n > 0 || (n === 0 && text.replace(/https?:\S+|#\S+/g, "").trim().length <= 45 && !/[?!]|\p{Ll}(?:yor|di|dı|du|dü|ti|tı|miş|mış|cek|cak)(?!\p{L})/u.test(text))
}
const first = (r: RegExp, s: string) => { r.lastIndex = 0; return [...s.matchAll(r)] }
/** Aranacak en belirgin yer; yoksa null. */
const MAYBE = new RegExp(`📍|📌|🗺|adres|address|konum|location|lokasyon|où|dove|direcci|sok|sk\\.|cad|cd\\.|bulvar|blv|yokuş|çıkmaz|meydan|street|st\\.|ave|road|rd\\.|square|rue|quai|via|piazza|corso|calle|plaza|paseo|rua|largo|stra[sß]|platz|allee|${BUILT.toLocaleLowerCase("tr").replace(/\\\.\?/g, "")}|museum|cathedral|church|palace|castle|tower|bridge|station|temple|basilica|monastery|library|hotel|market|beach|musée|château|palais|pont|église|palazzo|chiesa|museo|castello|palacio|iglesia|catedral|castillo`, "iu")
export function askFor(i: Item, atlas: Atlas, near: Place | null = findPlace(i.text, atlas), text = i.text): Ask | null {
  if (!text || text.length > 6000) return null
  if (!MAYBE.test(text)) return null
  const city = (p: Place) => path(p).find(u => u.level === "il" || u.level === "sehir" || u.level === "ulke")!.name, ctx = near ? city(near) : ""
  // Adın hemen ardındaki "…, Roma" ya da "… (Paris)", harita emin olmasa da aramayı daraltır.
  const done = (name: string, kind: Ask["kind"], after = ""): Ask | null => {
    // "Yıl 1998. Taksim Meydanı", "Elmadağ'dan Taksim Meydanı", "Taksim Meydanı ve İstiklal Caddesi": sondaki ad alınır.
    name = longer(name.replace(/^.*(?:\p{L}{4,}|\d)\.\s+/u, "").replace(/^.*\p{L}['’]\p{L}+\s+/u, "").replace(/^.*\sve\s+/u, "")).replace(/['’]\p{L}*$/u, "").trim()
    name = name.replace(/^\d{4}\S*\s+(?:(?:Kışı|Yazı|Yılı|Yılında)\s+)?/u, "").replace(/^(?:Yıl|Sene|Şimdi|Bugün|Eski|Yeni|Tarihi|Burası|Ünlü|Meşhur|Ve|Bir|Hiç|İşte)\s+(?=\S+\s+\S)/u, "")
    // Baştaki semt adı aramayı daraltır: "Kurtuluş Peşkir Ağası Sokak"
    const next = after.match(/^\s*[,(–-]\s*(\p{Lu}[\p{L}]+(?: \p{Lu}\p{L}+)?)/u)?.[1]
    let area = ctx || (next && atlas.names.has(Cat.norm(next).trim()) ? next : ""), near2 = near
    const ws = name.split(" ")
    if (ws.length > 2 && !atlas.names.has(Cat.norm(name))) {
      const all = atlas.names.get(Cat.norm(ws[0]))?.filter(p => p.id.startsWith("TR") && p.level !== "sehir") || []
      const same = near && all.find(p => p === near || path(p.up).includes(near) || path(near).includes(p))
      if (all.length && (same || !near || !near.id.startsWith("TR"))) { name = ws.slice(1).join(" "); if (same) { if (path(same.up).includes(near!)) { near2 = same; area = city(same) } } else { near2 = null; if (all.length === 1) near2 = all[0]; area = all.length === 1 ? city(all[0]) : ws[0] } }
    }
    for (const [r, v] of KNOWN) if (r.test(name)) { name = v; area ||= "İstanbul" }
    if (VAGUE.test(name) || name.length < 6 || name.length > 90 || !/\s/.test(name) && !STREET3.test(name)) return null
    if (ENGLISH.test(name) && !near2 && !area) return null
    if (atlas.names.get(Cat.norm(name))?.some(p => p.level === "semt")) return null // haritada zaten tam yeri var
    const q = [[name, area].filter(Boolean).join(", ")], rest = name.split(" ").slice(1)
    if (rest.length > 1 && /^\p{Lu}/u.test(rest[0]) && (area || rest.length > 2)) q.push([rest.join(" "), area].filter(Boolean).join(", "))
    return { q, name, near: near2, kind }
  }
  // Açık adres satırı
  for (const raw of text.split("\n")) {
    const m = raw.match(PLACE_LINE)
    if (!m) continue
    const line = longer(strip(raw.slice(m.index! + m[0].length))).replace(/^[\s,:;.-]+|[\s,:;.-]+$/g, "")
    if (line.length < 5 || line.length > 130 || line.split(" ").length > 16) continue
    if (/[!?…]|\.\s+\p{Lu}\p{L}{3}.*\s\p{Ll}{4}/u.test(line) || (line.match(/(?<!\p{L})\p{Ll}{3,}/gu)?.length || 0) > 2) continue // adres değil, cümle
    const here = findPlace("📍" + line, atlas), road = [STREET, STREET2, STREET3].map(r => first(r, line)[0]?.[1 as number] && first(r, line)[0][0]).find(Boolean)
    if (road || (here && HOUSE.test(line))) {
      const tail = here ? city(here) : near ? city(near) : "", no = line.match(/\bno\s*[:.]?\s*(\d+)/iu)?.[1], street = road?.replace(/^.*Mahallesi\s+/u, "").replace(/['’]\p{L}*$/u, "")
      return { q: [...new Set([line.replace(/\s*[/|]\s*/g, ", ").replace(/\s+/g, " "), street && [street + (no ? " " + no : ""), tail].filter(Boolean).join(", "), street && [street, tail].filter(Boolean).join(", "), ""].filter(Boolean) as string[])], name: street || line.split(/[,/]/)[0].trim(), near: here || near, kind: "adres" }
    }
    const lead = line.split(",")[0].trim()
    if (here && line.includes(",") && lead.length > 4 && !Cat.norm(label(here)).includes(Cat.norm(lead)) && !atlas.names.has(Cat.norm(lead))) return { q: [[lead, city(here)].join(", ")], name: lead, near: here, kind: "yapi" }
  }
  const say = presence(text), flat = text.replace(/https?:\S+/g, " ")
  if (say < 0) return null
  for (const r of [STREET, STREET2, STREET3]) for (const m of first(r, flat)) {
    const no = flat.slice(m.index! + m[0].length).match(/^[\s,.]*(?:no\s*[:.]?\s*)?(\d{1,4}[a-zA-Z]?)(?![\d.’'])(?!\s*(?:yıl|['’]|tl|lira|kişi))/iu)
    const a = done(m[1] + (m[2] ? " " + m[2] : ""), "sokak", flat.slice(m.index! + m[0].length))
    if (a) return no && /no/iu.test(no[0]) ? { ...a, q: [a.q[0].replace(a.name, `${a.name} ${no[1]}`), ...a.q] } : a
  }
  for (const r of [BUILDING, BUILDING2]) for (const m of first(r, flat)) { const a = done(m[1], "yapi", flat.slice(m.index! + m[0].length)); if (a && (say > 0 || near)) return a }
  return null
}

/* --- Açık adres hizmetinin yanıtı --- */
export type Found = { lon: number; lat: number; name: string; up: string[]; cc: string }
const KM = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot((a.x - b.x) * Math.cos((a.y * Math.PI) / 180), a.y - b.y) * 111
const TURKISH = /(?:Sokağı|Sokak|Caddesi|Cadde|Bulvarı|Yokuşu|Çıkmazı|Meydanı)$/
const REACH = { ulke: 3000, il: 160, sehir: 45, ilce: 25, semt: 3.5, nokta: 1 }
const SAME = /^(sokak|sokagi|caddesi|cadde|bulvari|yokusu|meydani|camii|cami|camisi|apartmani|street|avenue|road|the|st|square|no|mahallesi)$/
const keys = (s: string) => Cat.norm(s).split(" ").filter(w => w.length > 1 && !SAME.test(w) && !/^\d+$/.test(w))
const alike = (a: string, b: string) => a === b || (Math.min(a.length, b.length) > 4 && Math.abs(a.length - b.length) < 4 && (a.startsWith(b) || b.startsWith(a)))
// Latin harfli adı varsa o yazılır (東京タワー yerine Tokyo Tower).
const readable = (f: any): string => [f.namedetails?.["name:tr"], f.name, f.namedetails?.["name:en"], f.namedetails?.int_name].find(n => n && /\p{Script=Latin}/u.test(n)) || f.name
/** Yanıtlardan yazıda geçen yere gerçekten uyanı; şüphedeyse null. */
export function pickFound(a: Ask, answer: any[], home?: Place | null): Found | null {
  const want = keys(a.name), ok: (Found & { rank: number; fame: number })[] = []
  const RANK = ["motorway", "trunk", "primary", "secondary", "tertiary"]
  for (const f of answer) {
    if (/^(state|province|country|county|city|town|administrative|postcode|district)$/.test(f.addresstype)) continue
    const p = f.address || {}, lon = +f.lon, lat = +f.lat, road = p.road || p.pedestrian || p.footway || p.square || ""
    // Yerin öteki dillerdeki ve eski adları da sayılır (Cologne Cathedral = Kölner Dom).
    const names: string[] = a.kind === "yapi" || !road ? [f.name, ...Object.values(f.namedetails || {}) as string[]] : [road, f.name, ...Object.values(f.namedetails || {}) as string[]]
    const fits = (w: string[], more = 2) => names.some(n => { const has = keys(n || ""); return has.length > 0 && w.every(x => has.some(h => alike(h, x))) && has.length <= w.length + more })
    if (!fits(want) && !(want.length > 1 && a.q.length > 1 && fits(want.slice(1), 0)) && !(a.kind === "adres" && keys(road).length && keys(road).every(h => keys(a.q.join(" ")).some(w => alike(h, w))))) continue
    // Büyük şehirlerin ilçeleri küçüktür; komşu ilçedeki aynı adlı sokak sayılmaz.
    if (a.near && KM({ x: lon, y: lat }, a.near) > (a.near.level === "ilce" && /^TR\/(?:İstanbul|Ankara|İzmir)\//.test(a.near.id) ? 9 : REACH[a.near.level])) continue
    if (!a.near && a.kind === "sokak" && TURKISH.test(a.name) && !/^(?:tr|cy)$/i.test(p.country_code || "")) continue
    ok.push({ rank: f.category === "highway" ? RANK.indexOf(String(f.type).replace("_link", "")) : -1, fame: +f.importance || 0, lon, lat, name: a.kind !== "yapi" && p.house_number && road ? `${road} ${p.house_number}` : readable(f) || road, cc: (p.country_code || "").toUpperCase(),
      up: [p.neighbourhood, p.quarter, p.suburb, p.city_district, p.town, p.city, p.municipality, p.county, p.province, p.state].filter(Boolean) })
  }
  if (!ok.length) return null
  // Birden çok parçası olan sokağın yazıdaki semte en yakın parçası
  if (a.near && /semt|ilce/.test(a.near.level)) ok.sort((p, q) => KM({ x: p.lon, y: p.lat }, a.near!) - KM({ x: q.lon, y: q.lat }, a.near!))
  const far = (l: Found[]) => l.length > 0 && l.some(o => KM({ x: o.lon, y: o.lat }, { x: l[0].lon, y: l[0].lat }) > 4)
  // Yeri belirsiz ad birbirinden uzak yerlerde de varsa, arşivin çoğunun geçtiği ildeki alınır; orada da birkaç taneyse bilinemez.
  let list = ok
  if ((!a.near || a.near.level === "ulke" || a.near.level === "il") && a.kind !== "adres" && far(list)) {
    list = home && !a.near ? ok.filter(o => KM({ x: o.lon, y: o.lat }, home) < 60) : []
    // Semti yazılmadan anılan cadde, o adı taşıyanların ana yol olanıdır.
    if (list.length && far(list)) { // en az ikinci derece yol
      const top = Math.min(...list.map(o => (o.rank < 0 ? 99 : o.rank))), big = top < 4 ? list.filter(o => o.rank === top) : []; list = far(big) ? [] : big
    }
    // Dünyaca bilinen yer (Piazza Navona) aynı adlı ara sokaklara karışmaz.
    if (!list.length && !a.near) { const [x, y] = [...ok].sort((p, q) => q.fame - p.fame); if (x.fame > 0.25 && x.fame > (y?.fame || 0) * 2.5) list = [x] }
    if (!list.length) return null
  }
  const { rank: _, fame: __, ...best } = list[0]
  return best
}
