"use strict";
/* Arşivin telefonda açılan kopyası. Veri ya bu dosyanın içindedir ya da seçilen dosyadan okunup telefonda saklanır; hiçbir yere gönderilmez. */
(() => {
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const norm = s => s.toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const num = n => n.toLocaleString("tr"), day = ms => ms ? new Date(ms).toLocaleDateString("tr", { day: "numeric", month: "long", year: "numeric" }) : "";
  const NAMES = { instagram: "Instagram", youtube: "YouTube", x: "X", reddit: "Reddit", web: "Diğer siteler" }, OPEN = { instagram: "Instagram’da aç", youtube: "YouTube’da aç", x: "X’te aç", reddit: "Reddit’te aç", web: "Sitede aç" };
  let data = null, pics = {}, shown = [], drawn = 0, chip = "";

  /* --- Veri --- */
  const between = (t, id) => { const a = t.indexOf(`<script type="application/json" id="${id}">`); if (a < 0) return ""; const b = t.indexOf(">", a) + 1; return t.slice(b, t.indexOf("</" + "script>", b)); };
  const store = () => new Promise((ok, no) => { const r = indexedDB.open("arsivim-telefon", 1); r.onupgradeneeded = () => r.result.createObjectStore("dosya"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const run = async (mode, fn) => { const db = await store(); return new Promise((ok, no) => { const tx = db.transaction("dosya", mode), r = fn(tx.objectStore("dosya")); tx.oncomplete = () => { db.close(); ok(r.result); }; tx.onerror = tx.onabort = () => no(tx.error); }); };
  function use(veri, resim) {
    data = JSON.parse(veri);
    data.items.forEach((i, n) => { i.n = n; i.hay = norm([i.t, i.x, i.a, i.note, (i.tags || []).join(" ")].filter(Boolean).join(" ")); });
    build();
    // Resimler en son çözülür ki yazılar hemen görünsün.
    setTimeout(() => { try { pics = JSON.parse(resim || "{}"); } catch { pics = {}; } draw(true); }, 30);
  }
  async function pickFile(file) {
    const msg = $("msg");
    msg.textContent = "Dosya okunuyor…";
    try {
      const t = await file.text(), veri = between(t, "veri");
      if (!veri) throw new Error("tanınmadı");
      use(veri, between(t, "resim"));
      await run("readwrite", s => s.put({ veri, resim: between(t, "resim") }, "son")).catch(() => alert("Telefonda yeterli yer yok. Arşiv şimdi açık ama sayfayı kapatınca yeniden dosya seçmen gerekecek."));
      navigator.storage?.persist?.();
      msg.textContent = "";
    } catch { $("start").hidden = false; msg.textContent = "Bu dosya açılamadı. Bilgisayardaki Arşivim’den “Telefona aktar” ile aldığın dosyayı seç."; }
  }

  /* --- Liste --- */
  function build() {
    $("start").hidden = true; $("app").hidden = false;
    const n = new Map(), add = k => n.set(k, (n.get(k) || 0) + 1);
    for (const i of data.items) { add(i.c ? "c:" + i.c : "none"); if (i.f) add("fav"); if (i.l) add("later"); for (const c of i.cols || []) add("k:" + c); }
    const all = [["", "Hepsi"], ["fav", "Favoriler"], ["later", "Sonra bak"], ...data.cols.map(c => ["k:" + c.id, c.name]), ...data.cats.map(c => ["c:" + c.id, c.name]).sort((a, b) => (n.get(b[0]) || 0) - (n.get(a[0]) || 0)), ["none", "Kategorisiz"]];
    $("chips").replaceChildren(...all.filter(([k]) => !k || n.has(k)).map(([k, name]) => {
      const b = el("button", "", name);
      b.type = "button"; b.setAttribute("aria-pressed", String(k === chip));
      b.onclick = () => { chip = k; for (const x of $("chips").children) x.setAttribute("aria-pressed", String(x === b)); b.scrollIntoView({ inline: "center", block: "nearest" }); filter(); };
      return b;
    }));
    const have = new Set(data.items.map(i => i.p));
    $("plat").replaceChildren(new Option("Tüm platformlar", ""), ...Object.keys(NAMES).filter(p => have.has(p)).map(p => new Option(NAMES[p], p)));
    $("made").textContent = `${day(data.made)} tarihli kopya`;
    filter();
  }
  function filter() {
    const words = norm($("q").value).split(" ").filter(Boolean), p = $("plat").value, s = $("sort").value;
    shown = data.items.filter(i => (!p || i.p === p) && (!chip || (chip === "fav" ? i.f : chip === "later" ? i.l : chip === "none" ? !i.c : chip[0] === "c" ? i.c === chip.slice(2) : i.cols?.includes(chip.slice(2)))) && words.every(w => i.hay.includes(w)));
    if (s !== "new") shown.sort((a, b) => +!a.d - +!b.d || (s === "old" ? (a.d || 0) - (b.d || 0) : (b.d || 0) - (a.d || 0)));
    $("count").textContent = shown.length ? `${num(shown.length)} gönderi` : "Gönderi bulunamadı";
    draw(true);
    if (scrollY > 0) scrollTo(0, 0);
  }
  const picOf = i => pics[i.n] ? "data:image/webp;base64," + pics[i.n] : i.i || "";
  const head = i => (i.t || i.x || "Yazısı yok").split("\n").map(l => l.trim()).find(Boolean) || "";
  function cell(i) {
    const b = el("button"), src = picOf(i), tile = () => { const t = el("span", "t", head(i).slice(0, 140)); t.style.setProperty("--h", hue(i.c)); return t; };
    b.type = "button"; b.setAttribute("aria-label", head(i).slice(0, 80));
    if (src) { const m = new Image(); m.loading = "lazy"; m.decoding = "async"; m.alt = ""; m.referrerPolicy = "no-referrer"; m.onerror = () => m.replaceWith(tile()); m.src = src; b.append(m); } else b.append(tile());
    if (i.v) b.append(el("span", "v"));
    b.onclick = () => { last = b; open(i); };
    return b;
  }
  const hue = c => { const n = data.cats.findIndex(x => x.id === c); return n < 0 ? 100 : Math.round(25 + n * 137.5) % 360; };
  function draw(fresh) {
    if (fresh) { drawn = 0; $("grid").replaceChildren(); }
    $("grid").append(...shown.slice(drawn, drawn + 90).map(cell));
    drawn = Math.min(shown.length, drawn + 90);
  }

  /* --- Tek gönderi. Telefonun geri tuşu da kapatır. --- */
  let last = null;
  function open(i) {
    const box = $("post"), bar = el("div", "bar"), back = el("button", "btn", "Geri"), src = picOf(i);
    back.type = "button"; back.onclick = () => history.back();
    bar.append(back);
    if (navigator.share) { const s = el("button", "btn", "Paylaş"); s.type = "button"; s.onclick = () => navigator.share({ url: i.u }).catch(() => {}); bar.append(s); }
    box.replaceChildren(bar);
    if (src) { const m = new Image(); m.alt = ""; m.referrerPolicy = "no-referrer"; m.onerror = () => m.remove(); m.src = src; box.append(m); }
    box.append(el("p", "text", i.t || "Yazısı yok"));
    box.append(el("p", "meta", [i.a, day(i.d)].filter(Boolean).join(", ")));
    const where = [data.cats.find(c => c.id === i.c)?.name, ...(i.cols || []).map(c => data.cols.find(x => x.id === c)?.name), ...(i.tags || []).map(t => "#" + t)].filter(Boolean).join(", ");
    if (where) box.append(el("p", "meta", where));
    if (i.g) box.append(el("p", "meta", "Bu gönderi sitesinde artık açılmıyor."));
    if (i.note) box.append(el("p", "note", i.note));
    if (/^https?:/.test(i.u)) { const a = el("a", "btn main", OPEN[i.p]); a.href = i.u; a.target = "_blank"; a.rel = "noreferrer"; box.append(a); }
    box.hidden = false; box.scrollTop = 0; document.body.style.overflow = "hidden"; back.focus({ preventScroll: true });
    if (location.hash !== "#gonderi") location.hash = "gonderi";
  }
  const close = () => { if ($("post").hidden) return; $("post").hidden = true; document.body.style.overflow = ""; last?.focus({ preventScroll: true }); };
  addEventListener("hashchange", () => { if (location.hash !== "#gonderi") close(); });
  addEventListener("keydown", e => { if (e.key === "Escape" && !$("post").hidden) history.back(); });
  if (location.hash === "#gonderi") history.replaceState(null, "", location.pathname + location.search);

  let wait;
  $("q").oninput = () => { clearTimeout(wait); wait = setTimeout(filter, 150); };
  $("q").onkeydown = e => { if (e.key === "Enter") e.target.blur(); };
  $("plat").onchange = $("sort").onchange = filter;
  const more = () => { while (data && drawn < shown.length && $("more").getBoundingClientRect().top < innerHeight * 2.5) draw(); };
  addEventListener("scroll", more, { passive: true }); addEventListener("resize", more);
  for (const f of document.querySelectorAll("input[type=file]")) f.onchange = () => { if (f.files[0]) pickFile(f.files[0]); f.value = ""; };
  if ($("veri")) use($("veri").textContent, $("resim").textContent);
  else $("again").hidden = false, run("readonly", s => s.get("son")).then(d => d ? use(d.veri, d.resim) : ($("start").hidden = false), () => { $("start").hidden = false; });
})();
