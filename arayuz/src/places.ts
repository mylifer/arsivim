// Gönderinin yazısından yer bulur. Tamamı bilgisayarda çalışır, hiçbir siteye bir şey sorulmaz.
// Belirsizse daha geniş yere (semt yerine ilçe, ilçe yerine il) çekilir, hiç emin değilse yer yazılmaz.
import { feature, mesh } from "topojson-client"
import type { Item } from "./archive"

export type Place = { id: string; name: string; level: "ulke" | "il" | "sehir" | "ilce" | "semt" | "nokta"; x: number; y: number; up?: Place; key: string; weak: boolean; pop?: number }
export type Topo = { objects: Record<string, any>; bbox: number[] }
export type Atlas = { places: Map<string, Place>; names: Map<string, Place[]>; starts: Set<string>; world: Topo; tr: Topo; ist: Topo }

const norm = (s: string) => Cat.norm(s).trim()
const list = (s: string) => new Set(s.split(/[,\n]/).map(norm).filter(Boolean))
// Başka anlama da gelen adlar: yalnızca adres satırında, "Van'da" gibi ekle ya da ili de geçince sayılır.
const WEAK = list(`of,ordu,van,kale,merkez,batman,bozkurt,çay,ula,tire,güzelyurt,pazar,kemer,demirci,sincan,aydın,kartal,fatih,adalar,yıldız,levent,ulus,mercan,muradiye,konak,kuleli,çukur,bülbül,yayla,maden,huzur,ferah,poligon,paşa,kaş,side,ani,vefa,fener,zorlu,şehitlik,kuzey,ova,selçuk,ergani,urla,ermenek,çiçekdağı,korkut,korkuteli,ahlat,altınordu,altıeylül,yunusemre,şehzadeler,karaman,siirt,ağrı,mut,sur,
çaycuma,yalova,çatalca,akyurt,evren,elmadağ,gölbaşı,altındağ,yenice,yeşilova,kaynarca,karasu,çınar,dicle,silvan,bismil,hani,kuşadası körfezi,eğitim,hürriyet,kültür,mecidiye,sinanpaşa,ortaköy,türkali,bebek,akat,etiler,meşrutiyet,harbiye,teşvikiye,çamlıca,topkapı,laleli,moda,maçka,kurtuluş,çağlayan,barbaros,ergenekon,eskişehir mahallesi,inönü,duatepe,poyraz,esenler,gebze,sason,kağızman,ayder,mudanya sahili,hamur,bala,kazan,ilgın,
çamlık,akçay,sarıkaya,sorgun,gerede,mengen,göynük,ağın,maden,sivrice,palu,bulanık,güroymak,karlıova,genç,solhan,çüngüş,kiraz,beydağ,karaburun,dikili,selendi,köprübaşı,sarıgöl,alaca,sungurlu,boyabat,durağan,gerze,ayancık,erfelek,türkeli,dikmen,çiftlik,altunhisar,ortaköy,sultanhanı,gülağaç,araban,karkamış,oğuzeli,musabeyli,sarız,talas,develi,hacılar,incesu,özvatan,bünyan,felahiye,tomarza,akkışla,sarıoğlan,kocasinan,melikgazi,cihanbeyli,taşkent,emirgazi,halkapınar,hüyük,derebucak,ahırlı,çeltik,tuzlukçu,yalıhüyük,kulu,sultandağı,çobanlar,bayat,başmakçı,evciler,hocalar,kızılören,ihsaniye,iscehisar,şuhut,emirdağ,dazkırı,dinar,sandıklı,
keles,harmancık,orhaneli,orhangazi,yenişehir,kestel,gürsu,yıldırım,nilüfer,karacabey,şahinbey,şehitkamil,alaplı,ereğli,gökçebey,kilimli,kozlu,pınarbaşı,cide,azdavay,abana,ağlı,araç,doğanyurt,hanönü,küre,şenpazar,seydiler,taşköprü,tosya,çatalzeytin,daday,devrekani,bozdoğan,buharkent,çine,germencik,incirliova,karacasu,karpuzlu,koçarlı,köşk,kuyucak,nazilli,sultanhisar,yenipazar,söke,efeler,artuklu,yeşilli,savur,
nice,bari,split,cork,reading,bath,mobile,orange,lima,victoria,angel,male,same,jordan,georgia,chad,çad,mali,mal,niger,nijer,cuba,turkey,togo,gine,guinea,peru,oman,umman,london ontario,santiago,leon,valencia,florence,vienna,troy,sofya,varna,paris,roma,milan,lucas,san jose,medina,mecca,bağdat,kingston,hamilton,lincoln,jackson,houston,austin,madison,dallas,denver,sydney,adelaide,lyon,como,siena,pisa,most,brest,anna,ella,alma,santa,salem,hope,delhi,bali,ada,aba,bulan,cali,surat,agra,pune,puebla,barcelona,kano,rio,
karabağ,kerkük,batı,doğu,güney,cumhuriyet,yeni,barış,atatürk,mimar sinan,mehmet akif ersoy,19 mayıs,hacıhüsrev,istiklal,bostan,kocatepe,yavuz sultan selim,fatih sultan mehmet,ali kuşçu,akşemsettin,bahçelievler,yenimahalle,yenişehir,merter,aksaray,tepebaşı,odunpazarı,gülhane,palandöken,aziziye,yakutiye,onikişubat,dulkadiroğlu,haliliye,eyyübiye,karaköprü,atakum,canik,ilkadım,tekkeköy,altınova,armutlu,çiftlikköy,termal,çınarcık,gemlik körfezi,seyhan,yüreğir,sarıçam,çukurova,toroslar,akdeniz,mezitli,bulgurlu,kısıklı,selimiye,ahmediye,esentepe,gülbahar,yunus,istasyon,zafer,şirinevler,hacıahmet,yalvaç,menemen,karatay,queens,akhisar altı,aralık,çarşamba,perşembe,olur,elmalı,karadeniz,defne,ulaş,kangal,büyükşehir,eskişehir mahallesi,havana,amman,kobe,caracas,çiğli,ceylan,sururi,kuloğlu,firuzağa,evliya çelebi,bedrettin`)
// Türkçe adları farklı olan ya da kısa yazılan yerler
const ALSO: Record<string, string> = {}
for (const p of `Londra=London GB,Roma=Rome IT,Floransa=Florence IT,Venedik=Venice IT,Milano=Milan IT,Napoli=Naples IT,Torino=Turin IT,Cenova=Genoa IT,Bolonya=Bologna IT,Atina=Athens GR,Selanik=Thessaloníki GR,Viyana=Vienna AT,Prag=Prague CZ,Budapeşte=Budapest HU,Varşova=Warsaw PL,Bükreş=Bucharest RO,Sofya=Sofia BG,Belgrad=Belgrade RS,Saraybosna=Sarajevo BA,Üsküp=Skopje MK,Kahire=Cairo EG,İskenderiye=Alexandria EG,Şam=Damascus SY,Beyrut=Beirut LB,Kudüs=Jerusalem IL,Bağdat=Baghdad IQ,Erbil=Erbil IQ,Tahran=Tehran IR,Bakü=Baku AZ,Tiflis=Tbilisi GE,Batum=Batumi GE,Erivan=Yerevan AM,Moskova=Moscow RU,St Petersburg=Saint Petersburg RU,Kiev=Kyiv UA,Berlin=Berlin DE,Münih=Munich DE,Köln=Köln DE,Hamburg=Hamburg DE,Zürih=Zürich CH,Cenevre=Genève CH,Brüksel=Brussels BE,Lizbon=Lisbon PT,Madrid=Madrid ES,Barselona=Barcelona ES,Sevilla=Sevilla ES,Marsilya=Marseille FR,Kopenhag=Copenhagen DK,Stokholm=Stockholm SE,Pekin=Beijing CN,Şanghay=Shanghai CN,Seul=Seoul KR,Singapur=Singapore SG,Yeni Delhi=New Delhi IN,Bombay=Mumbai IN,Dubai=Dubai AE,Cidde=Jeddah SA,Mekke=Mecca SA,Medine=Medina SA,Marakeş=Marrakesh MA,New York=New York City US,NYC=New York City US,Los Angeles=Los Angeles US,Las Vegas=Las Vegas US,San Francisco=San Francisco US,Lefkoşa=Nicosia CY,Meksiko=Mexico City MX`.split(",")) { const [a, b] = p.split("="); ALSO[norm(a)] = b }
const SHORT: Record<string, string> = { antep: "gaziantep", urfa: "sanliurfa", maras: "kahramanmaras", eyup: "eyupsultan", "sultan ahmet": "sultanahmet", "akat": "akatlar", izmit: "kocaeli", adapazari: "sakarya", antakya: "hatay", cappadocia: "kapadokya", ephesus: "efes", "bosphorus": "istanbul", "bogaz": "", "nisantasi": "nisantasi" }

export async function loadAtlas(): Promise<Atlas> {
  const get = async (f: string) => (await fetch("ui/harita/" + f + ".json")).json()
  const [world, tr, ist, rest] = await Promise.all(["dunya", "turkiye", "istanbul", "yerler"].map(get))
  const places = new Map<string, Place>(), names = new Map<string, Place[]>()
  const add = (p: Omit<Place, "key" | "weak">, ...more: string[]) => {
    const key = norm(p.name), it: Place = { ...p, key, weak: key.length <= 4 || WEAK.has(key) }
    if (places.has(it.id)) return places.get(it.id)!
    places.set(it.id, it)
    for (const k of new Set([key, key.replace(/ /g, ""), ...more.map(norm)])) if (k) names.set(k, [...(names.get(k) || []), it])
    return it
  }
  const settled = new Set(rest.sehirler.map((c: any[]) => c[1])) // ıssız adalar atlanır
  for (const [k, trName, en, x, y] of rest.ulkeler) if (k !== "TR" && settled.has(k)) add({ id: k, name: trName, level: "ulke", x, y }, en)
  const props = (t: Topo): any[] => Object.values(t.objects)[0].geometries.map((g: any) => g.properties)
  const il = new Map<string, any[]>()
  for (const d of props(tr)) il.set(d.il, [...(il.get(d.il) || []), d])
  for (const [ad, ds] of il) {
    const c = ds.find(d => d.ilce === ad + " Merkez"), mid = (k: string) => ds.reduce((a, d) => a + d[k], 0) / ds.length
    const up = add({ id: "TR/" + ad, name: ad, level: "il", x: ad === "İstanbul" ? 28.93 : c?.x ?? mid("x"), y: ad === "İstanbul" ? 40.945 : c?.y ?? mid("y") })
    for (const d of ds) if (d !== c) add({ id: `TR/${ad}/${d.ilce}`, name: d.ilce, level: "ilce", x: d.x, y: d.y, up })
  }
  const trUp = (i: string, d: string) => places.get(`TR/${i}/${d}`) || places.get("TR/" + i)
  for (const [ad, x, y, i, d] of rest.semtler) add({ id: `TR/${i}/${d}/${ad}`, name: ad, level: "semt", x, y, up: trUp(i, d) })
  // İstanbul geneli denizde durur ki semtlerin üstüne binmesin.
  const known = new Set(rest.semtler.map((s: string[]) => s[4] + norm(s[0])))
  for (const m of props(ist)) if (m.ilce && m.ad !== m.ilce && !il.has(m.ad) && !known.has(m.ilce + norm(m.ad))) {
    const p = add({ id: `TR/İstanbul/${m.ilce}/${m.ad}`, name: m.ad, level: "semt", x: m.x, y: m.y, up: trUp("İstanbul", m.ilce) })
    p.pop = -1 // resmî mahalle: tek başına yeterli kanıt sayılmaz
  }
  for (const [ad, k, x, y, pop, st] of rest.sehirler) add({ id: `${k}/${ad}${st ? "/" + st : ""}`, name: ad, level: "sehir", x, y, pop, up: places.get(k) })
  for (const [k, v] of Object.entries(ALSO)) {
    const cc = v.slice(-2), hit = (names.get(norm(v.slice(0, -3))) || []).filter(p => p.level === "sehir" && p.id.startsWith(cc + "/")).sort((a, b) => b.pop! - a.pop!)[0]
    if (!hit) { console.warn("Yer adı bulunamadı:", v); continue }
    const nice = Object.entries(NICE).find(([n]) => n === k)?.[1]
    if (nice) { hit.name = nice; hit.key = k }
    names.set(k, [hit, ...(names.get(k) || []).filter(p => p !== hit)])
  }
  for (const [k, v] of Object.entries(SHORT)) if (v && names.has(v)) names.set(k, names.get(v)!)
  return { places, names, starts: new Set([...names.keys()].map(k => k.split(" ", 1)[0])), world, tr, ist }
}
const NICE: Record<string, string> = Object.fromEntries("Londra,Roma,Floransa,Venedik,Milano,Napoli,Torino,Cenova,Bolonya,Atina,Selanik,Viyana,Prag,Budapeşte,Varşova,Bükreş,Sofya,Belgrad,Saraybosna,Üsküp,Kahire,İskenderiye,Şam,Beyrut,Kudüs,Bağdat,Tahran,Bakü,Tiflis,Batum,Erivan,Moskova,Münih,Zürih,Cenevre,Brüksel,Lizbon,Barselona,Marsilya,Kopenhag,Stokholm,Pekin,Şanghay,Seul,Singapur,Yeni Delhi,Bombay,Cidde,Mekke,Medine,Marakeş,New York,Lefkoşa,Meksiko".split(",").map(n => [norm(n), n]))

export const path = (p?: Place): Place[] => (p ? [p, ...path(p.up)] : [])
export const label = (p: Place) => path(p).filter((x, n, a) => !n || x.name !== a[n - 1].name).map(x => x.name).join(", ")
export const shapes = (t: Topo) => feature(t as any, Object.values(t.objects)[0]) as any
export const lines = (t: Topo, f?: (a: any, b: any) => boolean) => mesh(t as any, Object.values(t.objects)[0], f as any) as any

const ADDRESS = /📍|(^|\s)(adres|konum|location|address|yer|mekan|mekân|ulaşım|şube)\s*[:;]|(^|\s)(mah(allesi|\.)|cad(desi|\.|de)|cd\.|sok(ak|ağı|\.)|sk\.|bulvarı|blv\.?|no\s*:)/iu
const LOC = /^['’](n?[dt][ae](ki|n)?|[dt][ae]yiz|[dt][ae]y[ıi]m)$/iu
const STREET = /^(cad|cd|caddesi|cadde|sok|sk|sokak|sokagi|bulvari|blv|apartmani|apt|apartman|lisesi|universitesi|spor|sk|fk|koprusu|bey|hanim|usta|pasa|hoca|sultan|manco|street|avenue|ave|st|road|steak|strip|usulu|koftesi|kebabi|turkusu|kati|katinda|katindan)$/
const STATE = new Map("al alabama,ak alaska,az arizona,ca california,co colorado,fl florida,ga georgia,hi hawaii,il illinois,la louisiana,ma massachusetts,mi michigan,mn minnesota,nv nevada,nj jersey,ny york,nc carolina,oh ohio,or oregon,pa pennsylvania,tn tennessee,tx texas,ut utah,wa washington".split(",").map(s => { const [a, b] = s.split(" "); return [b, a.toUpperCase()] }))

type Hit = { p: Place[]; score: number; loc: boolean; addr: boolean; hash: boolean }
const normed = new Map<string, string>()
function word(w: string) {
  let n = normed.get(w)
  if (n === undefined) { if (normed.size > 60000) normed.clear(); normed.set(w, (n = norm(w))) }
  return n
}
const CUT = /n?[dt][ae](ki|n)?$/
function hits(text: string, atlas: Atlas): Hit[] {
  const out: Hit[] = []
  for (const line of text.split("\n")) {
    const addr = ADDRESS.test(line) && line.length < 260
    const ws = [...line.matchAll(/([#@]?)([\p{L}\d]+(?:[-.][\p{L}]+)*)(['’]\p{L}+)?/gu)].map(m => ({ hash: m[1] === "#", at: m[1] === "@", w: m[2], suf: m[3] || "", big: /^[\p{Lu}\d]/u.test(m[2]), end: m.index! + m[0].length, start: m.index!, n: word(m[2]) }))
    for (let i = 0; i < ws.length; i++) {
      if (ws[i].at || !ws[i].n || (!ws[i].big && !ws[i].hash) || !(atlas.starts.has(ws[i].n.split(" ", 1)[0]) || CUT.test(ws[i].n))) continue
      let len = ws[i].hash ? 1 : Math.min(4, ws.length - i)
      for (; len > 0; len--) {
        const part = ws.slice(i, i + len), last = part.at(-1)!
        if (part.some((w, n) => (n && (w.hash || w.at)) || (n < len - 1 && w.suf) || (n && /[^\s-]/.test(line.slice(part[n - 1].end, w.start))))) continue
        let key = part.map(w => w.n).join(" "), found = atlas.names.get(key), loc = LOC.test(last.suf)
        if (!found && !last.suf && last.big && !last.hash) { const cut = key.replace(CUT, ""); if (cut.length > 4 && atlas.names.has(cut)) { found = atlas.names.get(cut); loc = true } }
        if (!found || key.length < 2 || (!last.hash && !part[0].big)) continue
        const next = ws[i + len], after = next && !/[^\s]/.test(line.slice(last.end, next.start)) ? next.n : ""
        if (!last.suf && !last.hash && (STREET.test(after) || /^(cad|cd|sok|sk$|bulvar)/.test(ws[i + len + 1]?.n || "") && !addr)) break
        if (last.suf && !loc && !addr) { out.push({ p: found, score: 1, loc: false, addr: false, hash: false }); break }
        // Tümü büyük harfli satırda baş harf bir şey anlatmaz.
        const shout = part.every(w => w.w.length > 1 && w.w === w.w.toLocaleUpperCase("tr"))
        out.push({ p: found, score: addr ? 10 : loc ? 5 : last.hash || shout ? 1.5 : 2, loc, addr, hash: last.hash })
        break
      }
      if (len > 1) i += len - 1
    }
  }
  return out
}
// Kişi adı olarak çok geçen yerler: ili de yazılmadıkça sayılmaz.
const SURNAME = list("imamoğlu,çelebi,buldan,akpınar,menderes,atatürk,özal,erbakan,demirel,yavuz,yıldırım,kılıç,kaya,polat,gökçek,karaman,soylu,aydın,mardin,urfalı,tekin,güney,altan,sinan")
/** Yazıda geçen en belirgin yer; emin olunamıyorsa boş. */
export function findPlace(text: string, atlas: Atlas): Place | null {
  if (!text) return null
  const all = hits(text, atlas)
  if (!all.length) return null
  const seen = new Set(all.flatMap(h => h.p.map(p => p.id))), said = norm(text)
  const states = new Set([...STATE].filter(([n]) => said.includes(n)).map(x => x[1]).concat([...text.matchAll(/,\s*([A-Z]{2})(?![\p{L}])/gu)].map(m => m[1])))
  const backed = (p: Place) => path(p.up).some(u => seen.has(u.id)) || (p.id.startsWith("US/") && states.has(p.id.split("/")[2]))
  const score = new Map<Place, { n: number; hash: boolean }>()
  for (const h of all) {
    let good = h.p.filter(p => {
      const up = backed(p)
      if (SURNAME.has(p.key)) return up || h.addr
      if (p.level === "ulke") return h.addr || (h.loc && !p.weak)
      if (p.level === "sehir") return up ? h.addr || p.pop! > 100 : (h.addr && p.pop! > (p.weak ? 500 : 150)) || (p.pop! > 900 && (p.weak ? h.loc : !h.hash || p.pop! > 2000))
      if (p.pop === -1) return up && (!p.weak || h.addr) // resmî mahalle
      return h.addr || h.loc || !p.weak || (up && p.level !== "semt")  || (up && h.hash)
    })
    if (!good.length) continue
    // Aynı adlı yerler: üstü de geçen, yoksa Türkiye'deki, yoksa kalabalık olan.
    const rank = (p: Place) => (backed(p) ? 4 : 0) + (p.id.startsWith("TR") ? 2 : 0) + (p.level === "il" ? 1 : 0)
    good = [...good].sort((a, b) => rank(b) - rank(a) || (b.pop || 0) - (a.pop || 0))
    if (good.length > 1 && good[0].id.startsWith("TR") && good[1].id.startsWith("TR") && rank(good[0]) === rank(good[1]) && good[0].up !== good[1]) continue
    const s = score.get(good[0]) || { n: 0, hash: true }
    score.set(good[0], { n: s.n + h.score * (backed(good[0]) ? 1.2 : 1), hash: s.hash && h.hash })
  }
  const DEEP = { ulke: 0, il: 1, sehir: 1, ilce: 2, semt: 3, nokta: 4 }
  const list = [...score].map(([p, s]) => ({ p, own: s.n, n: s.n + path(p.up).reduce((a, u) => a + (score.get(u)?.n || 0) * 0.5, 0) }))
  if (!list.length) return null
  // Altında daha belirgin bir yer varsa üstü yarışmaz.
  const tips = list.filter(a => !list.some(b => b.p !== a.p && path(b.p.up).includes(a.p) && b.own >= 1.5)).sort((a, b) => b.n - a.n || DEEP[b.p.level] - DEEP[a.p.level])
  const best = (tips.length ? tips : list)[0], rivals = tips.filter(t => t.n >= best.n * 0.8)
  if (rivals.length === 1) return best.own >= 1.5 ? best.p : null
  // Birbirine yakın birden çok yer: hepsini kapsayan en dar yer.
  const common = path(best.p.up).find(u => u.level !== "ulke" && rivals.every(r => r.p === u || path(r.p.up).includes(u)))
  return common || (rivals[0].own >= 5 && rivals[1].own < 5 ? best.p : null)
}
/* --- Tam noktalar: "@enlem,boylam|ad|üst yer" --- */
const points = new Map<string, Place>()
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot((a.x - b.x) * Math.cos((a.y * Math.PI) / 180), a.y - b.y) * 111
/** Koordinatı belli bir yer; üstü olarak haritadaki en dar yer bulunur (semt, ilçe, il, şehir ya da ülke). */
export function point(atlas: Atlas, lon: number, lat: number, name: string, up: string[] = [], cc = ""): Place {
  const id = `@${lat.toFixed(5)},${lon.toFixed(5)}|${name}`
  const old = points.get(id)
  if (old) return old
  const at = { x: lon, y: lat }, reach: Record<string, number> = { semt: 6, ilce: 45, il: 200, sehir: 40, ulke: 0, nokta: 0 }
  let over: Place | undefined
  for (const u of up) {
    const key = norm(u.replace(/\s+Mahallesi$/u, ""))
    over = atlas.names.get(key)?.filter(p => p.key !== norm(name) && far(p, at) < reach[p.level]).sort((a, b) => far(a, at) - far(b, at))[0]
    if (over) break
  }
  over ||= atlas.places.get(cc)
  if (!over && !cc) { let best = 12; for (const p of atlas.places.values()) if (p.level === "semt" || p.level === "sehir") { const d = far(p, at); if (d < best) { best = d; over = p } } }
  const it: Place = { id, name, key: norm(name), level: "nokta", x: lon, y: lat, up: over, weak: false }
  points.set(id, it)
  return it
}
export function readPoint(id: string, atlas: Atlas): Place | null {
  const m = id.match(/^@(-?[\d.]+),(-?[\d.]+)\|([^|]*)(?:\|(.*))?$/)
  return m ? point(atlas, +m[2], +m[1], m[3] || "Seçilen yer", m[4]?.split(", ") || []) : null
}
export const placeById = (id: string, atlas: Atlas | null) => atlas?.places.get(id) || points.get(id) || null
export const wide = (p: Place) => p.level === "il" || p.level === "ulke" || p.level === "sehir"
/** Adres satırı (varsa): harita uygulamasında aramak için. */
export function addressOf(i: Item) {
  const l = i.text.split("\n").find(l => /(mah|cad|cd\.|sok|sk\.|blv|bulvar|no\s*:|street|ave)/iu.test(l) && ADDRESS.test(l) && /\d/.test(l) && l.length < 200)
  return l?.replace(/^.*?(📍|adres\s*:|address\s*:)/iu, "").replace(/[@#]\S+/g, "").replace(/\p{Extended_Pictographic}/gu, "").trim() || ""
}
