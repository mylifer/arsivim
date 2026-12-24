import { useEffect, useRef, useState } from "react"
import { ImageIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { turnShow, useArchive, type Item } from "./archive"

/** Resmi arşivde olmayan tweet, X'in başka siteler için sunduğu resmî kutuda. Kullanıcı bir kez açmadıkça X'e bağlanılmaz. */
export function FromX({ item: i }: { item: Item }) {
  const { settings, look } = useArchive()
  const frame = useRef<HTMLIFrameElement>(null), [tall, setTall] = useState(0), [none, setNone] = useState(false), [stuck, setStuck] = useState(false)
  const id = i.id.slice(2), dark = look === "sinema" || document.documentElement.classList.contains("dark")
  useEffect(() => {
    setTall(0); setNone(false); setStuck(false)
    if (!settings.xShow) return
    // Firefox'un sıkı izleme koruması ya da bir reklam engelleyici kutuyu durdurabilir.
    const late = setTimeout(() => setStuck(true), 15000)
    const on = (e: MessageEvent) => {
      if (e.origin !== "https://platform.twitter.com" || e.source !== frame.current?.contentWindow) return
      const m = e.data?.["twttr.embed"]
      if (m) { clearTimeout(late); setStuck(false) }
      if (m?.method === "twttr.private.resize") setTall(m.params?.[0]?.height || 0)
      if (m?.method === "twttr.private.no_results") setNone(true)
    }
    addEventListener("message", on)
    return () => { clearTimeout(late); removeEventListener("message", on) }
  }, [id, settings.xShow])
  if (!settings.xShow) return (
    <div className="grid size-full place-items-center p-6 text-center">
      <div className="max-w-80">
        <ImageIcon className="mx-auto mb-3 size-8 text-muted-foreground" aria-hidden />
        <p className="font-semibold">Bu tweet’in resmi arşivinde yok</p>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">X’in verdiği arşiv dosyası resimleri içermiyor. Açtığın eski tweet’ler X’ten gösterilebilir. X o sırada hangi tweet’e baktığını görebilir.</p>
        <Button id="xShowOn" onClick={() => turnShow(true)}>X’ten göster</Button>
      </div>
    </div>
  )
  // Kutu, tweet silinmişse de yanıt engellenmişse de aynı şeyi söyler; hangisi olduğu bilinemez.
  if (none || stuck) return (
    <div className="grid size-full place-items-center p-6 text-center">
      <div className="max-w-84 text-sm text-muted-foreground">
        <p className="mb-1 text-base font-semibold text-foreground">X bu tweet’i göstermedi</p>
        <p>{none ? "Silinmiş ya da gizlenmiş olabilir. Başka tweet’ler de açılmıyorsa" : "İnternetin kesik değilse"} Firefox’un sıkı izleme koruması ya da bir reklam engelleyici durduruyor olabilir.</p>
      </div>
    </div>
  )
  return (
    <div className="size-full overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-[550px] items-center px-4 py-2">
        <iframe ref={frame} key={id} title="Tweet" className="block w-full border-0 bg-transparent" style={{ height: tall || 420, colorScheme: "normal" }}
          src={`https://platform.twitter.com/embed/Tweet.html?dnt=true&lang=tr&conversation=none&hideThread=true&theme=${dark ? "dark" : "light"}&id=${id}`} />
      </div>
    </div>
  )
}
