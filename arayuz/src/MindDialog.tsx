import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { num, set, turnMind, useArchive } from "./archive"

/** İlk kullanımda ne olacağını anlatır; kurulum ancak "Kur"a basınca başlar. */
export function MindDialog() {
  const { items } = useArchive(), hours = (items.length * 0.08) / 3600
  return (
    <Dialog open onOpenChange={o => !o && set({ panel: null })}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">Anlamına göre arama</DialogTitle>
          <DialogDescription>Yazdığın kelimeler birebir geçmese de ilgili gönderileri bulur. Bunun için bilgisayarına küçük bir yapay zekâ kurulur.</DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-2 pl-5 text-sm">
          <li>Bir kez 130 MB indirilir.</li>
          <li>{num(items.length)} gönderin bir kez okunur, {hours < 1 ? "bir saatten kısa sürer" : `yaklaşık ${num(Math.round(hours))} saat sürer`}. Firefox açıkken arka planda ilerler, kapatırsan kaldığı yerden devam eder.</li>
          <li>Ondan sonra yalnızca “Anlamına göre ara”ya bastığında ve yeni gönderi gelince çalışır.</li>
          <li>Gönderilerin ve aramaların bilgisayarından çıkmaz.</li>
        </ul>
        <DialogFooter>
          <Button variant="ghost" onClick={() => set({ panel: null })}>Vazgeç</Button>
          <Button id="mindYes" onClick={() => { set({ panel: null }); turnMind(true) }}>Kur</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
