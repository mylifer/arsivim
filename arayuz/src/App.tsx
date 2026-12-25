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
  if (!s.ready) return null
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
