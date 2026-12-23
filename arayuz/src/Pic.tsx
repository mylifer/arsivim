import { memo, useEffect, useState } from "react"
import { Play } from "lucide-react"
import { cn } from "@/lib/utils"
import { body, hasPic, hue, now, type Item } from "./archive"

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
export const Pic = memo(function Pic({ item, large = false, plain = false, className, onFail }: { item: Item; large?: boolean; plain?: boolean; className?: string; onFail?: () => void }) {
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
  if (ok && !bad) return <img src={src || undefined} alt="" draggable={false} onError={() => { if (src) fallBack() }} className={cn("block size-full bg-muted object-cover", !src && "opacity-0", className)} />
  if (plain) return <span className={cn("tile block size-full", className)} style={{ "--h": hue(item.cat || item.maybe) } as React.CSSProperties} />
  return (
    <span className={cn("tile flex size-full items-start overflow-hidden p-3 text-left text-[13px] leading-snug font-medium", large && "p-5 text-base", className)} style={{ "--h": hue(item.cat || item.maybe) } as React.CSSProperties}>
      <span className={cn("line-clamp-6 min-w-0 [overflow-wrap:anywhere]", large && "line-clamp-[9]")}>{body(item)}</span>
    </span>
  )
})

export const VideoMark = ({ item }: { item: Item }) =>
  item.kind === "video" || item.platform === "youtube" ? (
    <span className="pointer-events-none absolute right-2 bottom-2 grid size-6 place-items-center rounded-full bg-black/65 text-white"><Play className="size-3 fill-current" aria-hidden /></span>
  ) : null
