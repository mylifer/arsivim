import { useState } from "react"
import { LoaderCircle, Smartphone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { num, set, useArchive } from "./archive"
import { phoneCopy } from "./phone"

export function PhoneDialog() {
  const { items } = useArchive()
  const [which, setWhich] = useState<"all" | "dear">("all")
  const [at, setAt] = useState<string>(""), [out, setOut] = useState<Awaited<ReturnType<typeof phoneCopy>> | null>(null), [bad, setBad] = useState(false)
  const dear = items.filter(i => i.fav || i.later || i.note || i.cols?.length).length
  async function make() {
    setOut(null); setBad(false); setAt("Hazırlanıyor…")
    try { setOut(await phoneCopy(which, (n, all) => setAt(`Resimler hazırlanıyor: ${num(n)} / ${num(all)}`))) } catch (e) { console.error(e); setBad(true) }
    setAt("")
  }
  return (
    <Dialog open onOpenChange={o => !o && set({ panel: null })}>
      <DialogContent className="sm:max-w-lg" onCloseAutoFocus={e => e.preventDefault()}>
        <DialogHeader><DialogTitle>Telefona aktar</DialogTitle>
          <DialogDescription>Arşivinin telefonda açılan bir kopyasını tek dosya olarak indirir. İçinde arama, kategoriler ve küçük resimler var.</DialogDescription></DialogHeader>
        <div role="radiogroup" aria-label="Neler aktarılsın" className="grid gap-2">
          {([["all", "Bütün arşiv", items.length, ""], ["dear", "Yalnızca önemliler", dear, "Favoriler, sonra bakacakların, notların ve koleksiyonların"]] as const).map(([v, name, n, text]) => (
            <button key={v} type="button" role="radio" aria-checked={which === v} disabled={!n || !!at} onClick={() => setWhich(v)}
              className={cn("rounded-xl border px-4 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/60 disabled:opacity-50", which === v ? "border-primary ring-1 ring-primary" : "hover:bg-accent")}>
              <span className="flex justify-between font-medium">{name}<span className="font-normal text-muted-foreground tabular-nums">{num(n)} gönderi</span></span>
              {text && <span className="text-sm text-muted-foreground">{text}</span>}
            </button>
          ))}
        </div>
        <Button size="lg" disabled={!!at} onClick={make}>{at ? <LoaderCircle className="animate-spin" /> : <Smartphone />}{at || "Dosyayı hazırla"}</Button>
        {bad && <p role="status" className="text-sm">Dosya hazırlanamadı. Yeniden dene ya da “Yalnızca önemliler”i seç.</p>}
        {out && <div role="status" className="grid gap-1.5 rounded-xl bg-secondary px-4 py-3 text-sm">
          <p className="font-medium">“Arsivim-telefon” dosyası İndirilenler klasöründe ({num(Math.max(1, Math.round(out.mb)))} MB).</p>
          <p>Dosyayı telefonuna gönder ve üstüne dokun. iPhone dosyayı yalnızca önizleyebilir, o zaman arama çalışmaz. {out.left > 0 && `Dosya çok büyümesin diye ${num(out.left)} gönderi resimsiz aktarıldı.`}</p>
        </div>}
        <p className="text-sm text-muted-foreground">Dosyada bütün gönderilerin ve notların durur, yalnızca kendi telefonuna gönder. Bu bir kopyadır: yeni beğenilerin için dosyayı yeniden alırsın.</p>
      </DialogContent>
    </Dialog>
  )
}
