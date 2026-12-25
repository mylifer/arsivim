import { useState } from "react"
import { AppWindow, Download, Folder, ListTree, MoreHorizontal, Newspaper, PanelLeft, Pencil, Plus, RefreshCw, Settings, Smartphone, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { backup, colName, newCollection, num, lookForUpdate, patch, PLATFORMS, remove, saveSettings, set, setCat, toggleIn, useArchive, type Item, type Layout, type Look, type State } from "./archive"

export function LookSwitch({ className }: { className?: string }) {
  const { look } = useArchive()
  return (
    <ToggleGroup type="single" value={look} onValueChange={v => v && set({ look: v as Look, open: null, picked: new Set() })} aria-label="Görünüm" className={"rounded-full bg-secondary p-1 " + (className || "")}>
      {([["kitaplik", "Kitaplık"], ["sinema", "Sinema"]] as const).map(([v, l]) => (
        <ToggleGroupItem key={v} value={v} className="h-8 rounded-full! px-3.5 text-[13px] text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm">{l}</ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Gönderileri akış ya da liste olarak gösterir. */
export function LayoutSwitch() {
  const { layout } = useArchive()
  return (
    <ToggleGroup type="single" value={layout} onValueChange={v => { if (v) { localStorage.layout = v; set({ layout: v as Layout }) } }} aria-label="Gönderilerin dizilişi" className="rounded-full bg-secondary p-1">
      {([["akis", "Akış", Newspaper], ["liste", "Liste", PanelLeft]] as const).map(([v, l, Icon]) => (
        <ToggleGroupItem key={v} value={v} className="h-8 gap-1.5 rounded-full! px-3.5 text-[13px] text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm"><Icon className="size-4" aria-hidden />{l}</ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Tek satırlık ad soran küçük pencere (koleksiyon için). */
export function NameDialog({ title, start = "", action, onSave, onClose }: { title: string; start?: string; action: string; onSave: (v: string) => void; onClose: () => void }) {
  const [v, setV] = useState(start)
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-sm" onCloseAutoFocus={e => e.preventDefault()}>
        <form className="grid gap-4" onSubmit={e => { e.preventDefault(); if (v.trim()) { onSave(v.trim()); onClose() } }}>
          <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>Farklı kategorilerden gönderileri aynı koleksiyonda toplayabilirsin.</DialogDescription></DialogHeader>
          <Input autoFocus value={v} onChange={e => setV(e.target.value)} aria-label="Koleksiyon adı" placeholder="Hafta sonu yapılacaklar" />
          <DialogFooter><Button type="submit" disabled={!v.trim()}>{action}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function CollectionMenu({ items, children, side }: { items: Item[]; children: React.ReactNode; side?: "top" }) {
  const { settings } = useArchive()
  const [naming, setNaming] = useState(false)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
        <DropdownMenuContent align="start" side={side} className="max-h-80 min-w-56">
          {settings.collections.map(c => {
            const all = items.every(i => i.cols?.includes(c.id))
            return <DropdownMenuCheckboxItem key={c.id} checked={all} onCheckedChange={() => toggleIn(items, "cols", c.id, !all)}>{c.name}</DropdownMenuCheckboxItem>
          })}
          {settings.collections.length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuItem onSelect={() => setNaming(true)}><Plus />Yeni koleksiyon</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {naming && <NameDialog title="Yeni koleksiyon" action="Oluştur ve ekle" onClose={() => setNaming(false)} onSave={async n => toggleIn(items, "cols", await newCollection(n), true)} />}
    </>
  )
}

/** Açık koleksiyonun adını değiştirme ve silme. */
export function CollectionActions({ id }: { id: string }) {
  const { settings } = useArchive()
  const [naming, setNaming] = useState(false)
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setNaming(true)}><Pencil />Adını değiştir</Button>
      <Button variant="ghost" size="sm" onClick={async () => { set({ nav: { kind: "home" } }); await saveSettings({ collections: settings.collections.filter(c => c.id !== id) }) }}><Trash2 />Koleksiyonu sil</Button>
      {naming && <NameDialog title="Koleksiyonun adı" start={colName(id)} action="Kaydet" onClose={() => setNaming(false)} onSave={n => saveSettings({ collections: settings.collections.map(c => (c.id === id ? { ...c, name: n } : c)) })} />}
    </>
  )
}

export function AppMenu({ children }: { children?: React.ReactNode }) {
  const { ownWindow } = useArchive()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children || <Button variant="ghost" size="icon-lg" aria-label="Diğer"><MoreHorizontal className="size-5" /></Button>}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-60">
        <DropdownMenuItem onSelect={() => set({ panel: "cats" })}><ListTree />Kategorileri düzenle</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => set({ panel: "settings" })}><Settings />Ayarlar</DropdownMenuItem>
        <DropdownMenuItem onSelect={backup}><Download />Yedek indir</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => set({ panel: "phone" })}><Smartphone />Telefona aktar</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => browser.runtime.sendMessage({ type: "ownWindow", on: !ownWindow })}><AppWindow />{ownWindow ? "Firefox sekmesinde aç" : "Ayrı pencerede aç"}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem id="lookUpdate" onSelect={lookForUpdate}><RefreshCw /><span className="flex-1">Yeni sürüm var mı?</span><span className="text-muted-foreground">Sürüm {browser.runtime.getManifest().version}</span></DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const pill = "font-medium data-[size=default]:h-10"
/** Platform, liste ve sıralama süzgeçleri. */
export function Filters() {
  const s = useArchive()
  return (
    <>
      <Select value={s.platform || "hepsi"} onValueChange={v => set({ platform: (v === "hepsi" ? "" : v) as State["platform"] })}>
        <SelectTrigger aria-label="Platform" className={pill}><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="hepsi">Tüm platformlar</SelectItem>{Object.entries(PLATFORMS).map(([k, n]) => <SelectItem key={k} value={k}>{n}</SelectItem>)}</SelectContent>
      </Select>
      <Select value={s.list || "hepsi"} onValueChange={v => set({ list: (v === "hepsi" ? "" : v) as State["list"] })}>
        <SelectTrigger aria-label="Liste" className={pill}><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="hepsi">Beğeni ve kayıt</SelectItem><SelectItem value="liked">Beğenilenler</SelectItem><SelectItem value="saved">Kaydedilenler</SelectItem></SelectContent>
      </Select>
      <Select value={s.sort} onValueChange={v => { localStorage.sort = v; set({ sort: v }) }}>
        <SelectTrigger aria-label="Sıralama" className={pill}><SelectValue /></SelectTrigger>
        <SelectContent align="end">
          <SelectGroup><SelectLabel>Paylaşım tarihi</SelectLabel><SelectItem value="dateNew">Yeniden eskiye</SelectItem><SelectItem value="dateOld">Eskiden yeniye</SelectItem></SelectGroup>
          <SelectGroup><SelectLabel>Beğenme sırası</SelectLabel><SelectItem value="new">Son beğendiğin önce</SelectItem><SelectItem value="old">İlk beğendiğin önce</SelectItem></SelectGroup>
        </SelectContent>
      </Select>
      {s.year > 0 && <Button variant="secondary" className="h-10" aria-label={`${s.year} yılı süzgecini kaldır`} onClick={() => set({ year: 0 })}>{s.year}<X /></Button>}
    </>
  )
}

export function BulkBar() {
  const s = useArchive()
  if (!s.picked.size) return null
  const items = s.items.filter(i => s.picked.has(i.id)), ids = items.map(i => i.id)
  const clear = () => set({ picked: new Set() })
  return (
    <div role="toolbar" aria-label="Seçilenler" className="fixed bottom-6 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-2xl border bg-popover p-2 pl-4 text-popover-foreground shadow-xl">
      <strong className="mr-2 text-sm font-semibold">{num(items.length)} seçildi</strong>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button size="sm">Kategoriye taşı</Button></DropdownMenuTrigger>
        <DropdownMenuContent side="top" className="max-h-96">
          {s.settings.categories.map(c => <DropdownMenuItem key={c.id} onSelect={() => { setCat(items, c.id); clear() }}>{c.name}</DropdownMenuItem>)}
          <DropdownMenuSeparator /><DropdownMenuItem onSelect={() => { setCat(items, "none"); clear() }}>Kategorisiz</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CollectionMenu items={items} side="top"><Button size="sm" variant="secondary"><Folder />Koleksiyona ekle</Button></CollectionMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button size="sm" variant="secondary">İşaretle</Button></DropdownMenuTrigger>
        <DropdownMenuContent side="top">
          <DropdownMenuItem onSelect={() => patch(ids, { fav: true })}>Favorilere ekle</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => patch(ids, { fav: false })}>Favorilerden çıkar</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => patch(ids, { later: true })}>Sonra bak listesine ekle</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => patch(ids, { later: false })}>Sonra bak listesinden çıkar</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button size="sm" variant="ghost" onClick={() => remove(ids)}>Arşivden çıkar</Button>
      <Button size="icon-sm" variant="ghost" aria-label="Seçimi bırak" onClick={clear}><X /></Button>
    </div>
  )
}
