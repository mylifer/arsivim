import { useEffect, useLayoutEffect } from "react"
import { Toaster } from "@/components/ui/sonner"
import { set, useArchive } from "./archive"
import { CatsDialog } from "./CatsDialog"
import { Kitaplik } from "./Kitaplik"
import { Passing } from "./FromX"
import { MindDialog } from "./MindDialog"
import { PhoneDialog } from "./PhoneDialog"
import { ReviewDialog } from "./ReviewDialog"
import { ScanDialog } from "./ScanDialog"
import { SettingsDialog } from "./SettingsDialog"
import { Sinema } from "./Sinema"

/** Arşiv okunurken boş sayfa yerine uygulamanın iskeleti durur. */
function Opening({ sinema }: { sinema: boolean }) {
  const box = "animate-pulse rounded-[18px] bg-panel"
  return (
    <div data-shell role="status" aria-label="Arşivin açılıyor" className="flex h-full bg-desk">
      {!sinema && <div className="hidden w-[250px] shrink-0 border-r bg-sidebar px-[22px] pt-5 text-[19px] font-bold tracking-[-.02em] md:block">Arşivim</div>}
      <div className={sinema ? "flex-1 px-5 pt-4 sm:px-10" : "flex-1 px-5.5 pt-4"}>
        <div className="flex h-10 items-center text-2xl font-bold tracking-[-.03em]">{sinema && "Arşivim"}</div>
        <div className="mt-6 grid grid-cols-12 gap-4"><div className={box + " col-span-12 h-[320px] lg:col-span-8"} /><div className={box + " col-span-12 h-[320px] lg:col-span-4"} /><div className={box + " col-span-7 h-[300px]"} /><div className={box + " col-span-5 h-[300px]"} /></div>
      </div>
    </div>
  )
}
export function App() {
  const s = useArchive()
  const sinema = s.look === "sinema"
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", sinema)
    localStorage.look = s.look
  }, [s.look, sinema])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || (e.target as Element).closest?.("input, textarea, [role=dialog]")) return
      e.preventDefault()
      document.getElementById("q")?.focus()
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  }, [])
  if (!s.ready) return <Opening sinema={sinema} />
  return (
    <>
      {sinema ? <Sinema /> : <Kitaplik />}
      {s.settings.xShow && (!s.open || s.pane) && !s.panel && <Passing />}
      <ScanDialog />
      <CatsDialog />
      <SettingsDialog />
      {s.panel === "phone" && <PhoneDialog />}
      {s.panel === "mind" && <MindDialog />}
      {s.panel === "review" && <ReviewDialog onClose={() => set({ panel: null })} />}
      <Toaster position="bottom-center" offset={s.picked.size ? 96 : 24} />
    </>
  )
}
