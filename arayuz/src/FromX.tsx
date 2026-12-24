import { useEffect, useRef, useState } from "react"
import { ImageIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { turnShow, useArchive, type Item } from "./archive"

const embed = (id: string, dark: boolean) => `https://platform.twitter.com/embed/Tweet.html?dnt=true&lang=tr&conversation=none&hideThread=true&theme=${dark ? "dark" : "light"}&id=${id}`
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
        <p className="mt-1 mb-4 text-sm text-muted-foreground">X’in verdiği arşiv dosyası resimleri içermiyor. İzin verirsen açtığın ve listede ekranına gelen eski tweet’lerin resimleri X’ten alınır. X hangi tweet’lere baktığını görebilir.</p>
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
          src={embed(id, dark)} />
      </div>
    </div>
  )
}

const tried = new Set<string>()
let rest = 0, fails = 0
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
/** Listede ekranda duran resimsiz eski tweet'ler, görünmeyen tek bir kutuda sırayla yüklenir. Ekranda olmayan tweet sorulmaz. */
export function Passing() {
  const [id, setId] = useState("")
  useEffect(() => {
    let on = true, done: ((ok: boolean) => void) | null = null, now = ""
    const heard = (m: { type: string; id: string; stop?: boolean }) => { if (m.type === "shown" && m.id === now) done?.(!m.stop) }
    browser.runtime.onMessage.addListener(heard)
    ;(async () => {
      if (!(await browser.permissions.contains({ origins: ["https://platform.twitter.com/*", "https://cdn.syndication.twimg.com/*"] }))) return
      let at = -1
      while (on) {
        await wait(500)
        const top = document.getElementById("scroll")?.scrollTop ?? 0, still = top === at
        at = top
        // Hızla kaydırılıp geçilenler ve arkada duran sekme için bir şey istenmez.
        if (!on || !still || document.hidden || Date.now() < rest) continue
        const cell = [...document.querySelectorAll<HTMLElement>("#scroll [data-lacks]")].find(e => {
          const r = e.getBoundingClientRect()
          return r.height > 0 && r.bottom > 0 && r.top < innerHeight && !tried.has(e.dataset.lacks!)
        })
        if (!cell) continue
        now = cell.dataset.lacks!
        tried.add(now)
        await browser.runtime.sendMessage({ type: "passing", id: now.slice(2) })
        if (!on) { tried.delete(now); break }
        setId(now.slice(2))
        const ok = await Promise.race([new Promise<boolean>(r => { done = r }), wait(12000).then(() => false)])
        done = null
        if (!on) { if (!ok) tried.delete(now); break }
        setId("")
        fails = ok ? 0 : fails + 1
        // X yanıt vermiyorsa üstelenmez.
        if (fails >= 3) { rest = Date.now() + 15 * 60000; fails = 0; tried.clear() }
        await wait(700)
      }
    })()
    return () => { on = false; browser.runtime.onMessage.removeListener(heard) }
  }, [])
  return id ? <iframe key={id} title="" aria-hidden tabIndex={-1} data-passing className="pointer-events-none fixed top-0 -left-[600px] h-[600px] w-[500px] border-0" src={embed(id, false)} /> : null
}
