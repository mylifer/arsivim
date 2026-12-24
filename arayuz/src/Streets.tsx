// Yakından bakınca açılan sokak haritası (OpenFreeMap). Yalnızca kullanıcı açtıysa yüklenir; baktığı bölgenin harita
// parçaları indirilir. İğneler ve hareketler MapView'dadır, burası yalnızca arkadaki resimdir.
import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

let lib: Promise<any> | null = null
const load = () => (lib ||= import(/* @vite-ignore */ new URL("ui/harita/maplibre-gl.mjs", location.href).href).then(m => { m.setWorkerUrl(new URL("ui/harita/maplibre-gl-worker.mjs", location.href).href); return m }).catch(e => { lib = null; throw e }))

export function Streets({ lon, lat, zoom, shown, onState }: { lon: number; lat: number; zoom: number; shown: boolean; onState: (ok: boolean | null) => void }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<any>(null), at = useRef({ lon, lat, zoom }), [ready, setReady] = useState(false)
  at.current = { lon, lat, zoom }
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"))
  useEffect(() => {
    const mo = new MutationObserver(() => setDark(document.documentElement.classList.contains("dark")))
    mo.observe(document.documentElement, { attributeFilter: ["class"] })
    return () => mo.disconnect()
  }, [])
  useEffect(() => {
    if (!shown || map.current) return
    let dead = false
    load().then(m => {
      if (dead || !box.current || map.current) return
      const it = new m.Map({ container: box.current, style: `https://tiles.openfreemap.org/styles/${document.documentElement.classList.contains("dark") ? "dark" : "bright"}`, center: [at.current.lon, at.current.lat], zoom: at.current.zoom, interactive: false, attributionControl: false, fadeDuration: 0, maxZoom: 20 })
      map.current = it
      it.on("load", () => { setReady(true); onState(true) })
      it.on("error", (e: any) => { if (!it.isStyleLoaded() && !e.tile) onState(false) })
    }).catch(() => onState(false))
    return () => { dead = true }
  }, [shown])
  useEffect(() => () => { map.current?.remove(); map.current = null; onState(null) }, [])
  useEffect(() => { if (shown) map.current?.jumpTo({ center: [lon, lat], zoom }) }, [lon, lat, zoom, shown, ready])
  const was = useRef(dark)
  useEffect(() => { if (map.current && was.current !== dark) { was.current = dark; map.current.setStyle(`https://tiles.openfreemap.org/styles/${dark ? "dark" : "bright"}`) } }, [dark, ready])
  return <div data-streets={ready && shown ? "" : undefined} className={cn("absolute inset-0", "dark:brightness-[2.1]", !(shown && ready) && "invisible")} aria-hidden><div ref={box} className="size-full" /></div>
}
