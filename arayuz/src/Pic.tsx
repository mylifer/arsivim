import { memo, useEffect, useState } from "react"
import { ImageIcon, Play } from "lucide-react"
import { cn } from "@/lib/utils"
import { body, hasPic, hue, lacksPic, now, who, type Item } from "./archive"

// Instagram resimleri veritabanında durur. Adresleri saklanır ki kaydırırken titremesin.
const urls = new Map<string, string>()
async function stored(id: string) {
  if (!urls.has(id)) {
    const b = await DB.get("thumbs", id)
    if (!b) return ""
    if (urls.size > 2500) for (const k of [...urls.keys()].slice(0, 500)) { URL.revokeObjectURL(urls.get(k)!); urls.delete(k) }
    if (!urls.has(id)) urls.set(id, URL.createObjectURL(b))
  }
  return urls.get(id)!
}
function remote(i: Item, large: boolean) {
  if (!i.thumb) return ""
  if (i.platform !== "x" || !/pbs\.twimg\.com\/media/.test(i.thumb!)) return i.thumb!
  return `${i.thumb!.split("?")[0].replace(/\.(jpg|png)$/, "")}?format=${/png/.test(i.thumb!) ? "png" : "jpg"}&name=${large ? "large" : "small"}`
}

/** Gönderinin resmi. Resmi yoksa yazısı, kategorisinin renginde bir karede görünür. */
export const Pic = memo(function Pic({ item, large = false, plain = false, className, onFail, onShape }: { item: Item; large?: boolean; plain?: boolean; className?: string; onFail?: () => void; /** Resim yüklenince eni bölü boyu */ onShape?: (r: number) => void }) {
  const ok = hasPic(item, now().pics), ig = item.platform === "instagram"
  const [src, setSrc] = useState(() => (!ok ? "" : ig || item.platform === "web" ? urls.get(item.id) || "" : remote(item, large)))
  const [bad, setBad] = useState(false)
  // Silinmiş gönderinin resmi sitede de olmayabilir: saklanan kopyası gösterilir.
  const fallBack = () => { if (!ig && !src.startsWith("blob:") && now().pics.has(item.id)) stored(item.id).then(setSrc); else { setBad(true); onFail?.() } }
  useEffect(() => {
    setBad(false)
    if (!ok) return setSrc("")
    if (!ig && !((item.gone || item.platform === "web") && now().pics.has(item.id))) return setSrc(remote(item, large))
    let on = true
    stored(item.id).then(u => on && setSrc(u))
    return () => { on = false }
  }, [item.id, item.thumb, item.gone, ok, ig, large])
  if (ok && !bad) return <img src={src || undefined} alt="" draggable={false} onLoad={onShape && (e => { const m = e.currentTarget; if (m.naturalHeight) onShape(m.naturalWidth / m.naturalHeight) })} onError={() => { if (src) fallBack() }} className={cn("block size-full bg-muted object-cover", !src && "opacity-0", className)} />
  if (plain) return <span className={cn("tile block size-full", className)} style={{ "--h": hue(item.cat || item.maybe) } as React.CSSProperties} />
  return (
    <TextCard item={item} large={large} className={className} />
  )
})

const dates = new Intl.DateTimeFormat("tr", { day: "numeric", month: "short", year: "numeric" })
/** Hesabın baş harfi; rengi hesaba göre sabittir. */
export function Initial({ name, className }: { name: string; className?: string }) {
  let h = 0
  for (const c of name) h = (h * 31 + c.codePointAt(0)!) % 360
  const letter = [...name.replace(/[^\p{L}\p{N}]/gu, "")][0] || "?"
  return <span aria-hidden className={cn("tile grid shrink-0 place-items-center rounded-full font-semibold", className)} style={{ "--h": h } as React.CSSProperties}>{letter.toLocaleUpperCase("tr")}</span>
}
/** Resmi olmayan gönderi: yazan, yazı, tarih. */
function TextCard({ item: i, large, className }: { item: Item; large: boolean; className?: string }) {
  const text = body(i).replace(/\s+/g, " "), name = i.authorName || i.author
  return (
    <span data-card className={cn("@container flex size-full flex-col gap-1.5 overflow-hidden rounded-[inherit] border bg-card p-3 text-left text-card-foreground", large && "gap-3 p-6", className)}>
      {name && <span className="flex min-w-0 items-center gap-1.5"><Initial name={name} className={large ? "size-9 text-base" : "size-5.5 text-[11px]"} /><span className={cn("truncate font-semibold", large ? "text-base" : "text-[13px]")} title={who(i)}>{name}</span></span>}
      <span className="min-h-0 flex-1 overflow-hidden"><span className={cn("[overflow-wrap:anywhere]", !i.text && "text-muted-foreground", large ? "line-clamp-[8] text-xl leading-snug" : text.length < 55 ? "line-clamp-4 text-[15px] leading-snug font-medium" : "line-clamp-5 text-[13px] leading-[1.35]")}>{text}</span></span>
      <span className={cn("flex items-center gap-1.5 truncate text-muted-foreground", large ? "text-sm" : "text-xs")}>{lacksPic(i) && <ImageIcon className="size-3.5 shrink-0" aria-label="Resmi olabilir" />}{i.date ? dates.format(i.date) : "Tarihi bilinmiyor"}</span>
    </span>
  )
}

export const VideoMark = ({ item }: { item: Item }) =>
  item.kind === "video" || item.platform === "youtube" ? (
    <span className="pointer-events-none absolute right-2 bottom-2 grid size-6 place-items-center rounded-full bg-black/65 text-white"><Play className="size-3 fill-current" aria-hidden /></span>
  ) : null
