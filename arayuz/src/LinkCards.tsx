import { Link2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { linkText, siteOf, type Item } from "./archive"

/** Tweet'te paylaşılan sayfalar: başlığı ve sitesi. Yeni sekmede açılır. */
export const LinkCards = ({ item, className }: { item: Item; className?: string }) => (
  <ul aria-label="Bağlantılar" className={cn("grid gap-1.5", className)}>
    {item.links!.map(l => (
      <li key={l.u}>
        <a href={/^https?:/.test(l.u) ? l.u : undefined} target="_blank" rel="noreferrer" title={l.d || undefined} className="flex items-start gap-3 rounded-xl border px-3.5 py-2.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/60">
          <Link2 className="mt-0.5 size-4.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0"><span className="line-clamp-2 text-[15px] leading-snug font-semibold [overflow-wrap:anywhere]">{linkText(l)}</span><span className="block truncate text-[13px] text-muted-foreground">{l.s && l.s.toLowerCase() !== siteOf(l) ? `${l.s}, ${siteOf(l)}` : siteOf(l)}</span></span>
        </a>
      </li>
    ))}
  </ul>
)
