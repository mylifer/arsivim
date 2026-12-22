"use strict";
const $ = id => document.getElementById(id);
function h(tag, props, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(k => k != null && k !== false));
  return e;
}
const PLATFORMS = { instagram: "Instagram", youtube: "YouTube", x: "X" };
const num = n => n.toLocaleString("tr");
const day = ms => ms ? new Date(ms).toLocaleDateString("tr", { day: "numeric", month: "short", year: "numeric" }) : "";

let settings, havePic = new Set(), items = [], shown = [], drawn = 0;
const view = { cat: "home", platform: "", list: "", sort: localStorage.sort || "dateNew", q: "" };
const picked = new Set();

const saveSettings = () => DB.put("meta", "settings", settings);
// Her kategorinin listedeki yerine göre sabit bir rengi olur (komşular birbirinden uzak tonlar alır).
const hue = id => { const n = settings.categories.findIndex(c => c.id === id); return n < 0 ? null : Math.round(25 + n * 137.5) % 360; };
function tint(el, id) {
  const v = hue(id);
  if (v == null) el.classList.add("plain"); else el.style.setProperty("--h", v);
  return el;
}
const catName = id => settings.categories.find(c => c.id === id)?.name || "Kategorisiz";

async function load() {
  settings = (await DB.get("meta", "settings")) || {};
  settings.categories ||= DEFAULT_CATEGORIES;
  settings.authorRules ||= {};
  settings.playlists ||= [];
  items = (await DB.all()).filter(i => !i.hidden);
  havePic = new Set(await DB.keys("thumbs"));
  for (const i of items) if (!i.date && i.platform === "instagram") i.date = Parse.igDate(i.id.slice(10));
  classify();
}
function classify() {
  const rules = Cat.compile(settings.categories);
  for (const i of items) {
    i.cat = Cat.resolve(rules, settings.authorRules, i);
    i.hay ??= Cat.norm(`${i.text} ${i.author} ${i.authorName || ""}`);
  }
  // Yazısı ipucu vermeyen gönderi, hesabın diğer gönderileri ağırlıkla neredeyse oraya gider.
  const byAuthor = new Map();
  for (const i of items) {
    const k = i.cat && Cat.authorKey(i);
    if (!k) continue;
    if (!byAuthor.has(k)) byAuthor.set(k, new Map());
    byAuthor.get(k).set(i.cat, (byAuthor.get(k).get(i.cat) || 0) + 1);
  }
  for (const [k, m] of byAuthor) {
    const [cat, n] = [...m].sort((a, b) => b[1] - a[1])[0];
    byAuthor.set(k, n >= 3 && n >= 0.6 * [...m.values()].reduce((a, b) => a + b, 0) ? cat : null);
  }
  for (const i of items) if (!i.cat && !i.manualCat) i.cat = byAuthor.get(Cat.authorKey(i)) || null;
}

/* ---------- Liste ---------- */
const hasPic = i => i.thumb && (i.platform !== "instagram" || havePic.has(i.id));
function go(cat) { view.cat = cat; picked.clear(); render(); scrollTo(0, 0); $("viewName").focus({ preventScroll: true }); }
function render(keepPlace) {
  const q = Cat.norm(view.q).split(" ").filter(Boolean);
  const base = items.filter(i => (!view.platform || i.platform === view.platform) && (!view.list || i.lists.includes(view.list)) && q.every(w => i.hay.includes(w)));
  const counts = new Map();
  for (const i of base) counts.set(i.cat, (counts.get(i.cat) || 0) + 1);

  const navBtn = (id, name, n) => {
    const b = h("button", { onclick: () => go(id), className: n === 0 ? "zero" : "" }, h("i"), h("span", { textContent: name }), h("span", { textContent: n == null ? "" : num(n) }));
    if (id !== "home" && id !== "all") tint(b, id); else b.classList.add("top");
    if (view.cat === id) b.setAttribute("aria-current", "true");
    return b;
  };
  const navTop = $("cats").scrollTop;
  $("cats").replaceChildren(
    navBtn("home", "Genel bakış", null), navBtn("all", "Tüm gönderiler", base.length),
    ...settings.categories.map(c => navBtn(c.id, c.name, counts.get(c.id) || 0)), navBtn("none", "Kategorisiz", counts.get(null) || 0));
  $("cats").scrollTop = navTop;
  $("platforms").replaceChildren(...[["", "Tümü"], ...Object.entries(PLATFORMS)].map(([k, n]) => {
    const b = h("button", { textContent: n, onclick: () => { view.platform = k; render(); } });
    b.setAttribute("aria-pressed", view.platform === k);
    return b;
  }));

  const home = view.cat === "home";
  shown = view.cat === "all" || home ? base : base.filter(i => i.cat === (view.cat === "none" ? null : view.cat));
  // Tarihi bilinmeyenler iki yönde de sona kalır.
  const dated = (a, b, dir) => !a.date - !b.date || dir * ((a.date || 0) - (b.date || 0)) || b.order - a.order;
  shown.sort({ new: (a, b) => b.order - a.order, old: (a, b) => a.order - b.order, dateOld: (a, b) => dated(a, b, 1) }[view.sort] || ((a, b) => dated(a, b, -1)));
  $("viewName").textContent = home ? "Arşivin" : view.cat === "all" ? "Tüm gönderiler" : view.cat === "none" ? "Kategorisiz" : catName(view.cat);
  $("viewCount").textContent = num(shown.length) + " gönderi";
  $("heading").hidden = !items.length;
  $("selectAll").hidden = !shown.length || home;
  $("home").hidden = !home || !shown.length;
  $("grid").hidden = home;
  $("grid").classList.toggle("wide", view.platform === "youtube");

  const target = keepPlace ? Math.max(drawn, 60) : 60;
  drawn = 0;
  forgetPics(); // yeni kartlardan önce: yoksa onların izlenmesi de iptal olur
  const frag = document.createDocumentFragment();
  while (!home && drawn < Math.min(target, shown.length)) frag.append(card(shown[drawn++]));
  $("grid").replaceChildren(frag);
  $("home").replaceChildren(...(home ? tiles(counts) : []));
  renderEmpty();
  renderBulk();
}
/* Genel bakış: her kategori, içindeki son üç resimle bir kapak olur. */
function tiles(counts) {
  const covers = new Map();
  for (const i of shown) if (hasPic(i)) { const l = covers.get(i.cat) || []; if (l.length < 3) covers.set(i.cat, [...l, i]); }
  $("home").classList.toggle("nocover", !covers.size);
  return [...settings.categories.map(c => c.id), null].filter(id => counts.get(id)).sort((a, b) => (b !== null) - (a !== null) || counts.get(b) - counts.get(a)).map(id => {
    const pics = covers.get(id) || [];
    return tint(h("button", { className: "tile", onclick: () => go(id || "none") },
      covers.size ? h("span", { className: "shots n" + pics.length }, ...pics.map(picture)) : null,
      h("strong", { textContent: catName(id) }), h("span", { className: "n", textContent: num(counts.get(id)) + " gönderi" })), id);
  });
}
function drawMore() {
  if (view.cat === "home") return;
  const end = Math.min(drawn + 60, shown.length);
  while (drawn < end) $("grid").append(card(shown[drawn++]));
}
new IntersectionObserver(e => { if (e[0].isIntersecting && drawn < shown.length) { drawMore(); } }, { rootMargin: "1200px" }).observe($("more"));

function renderEmpty() {
  const box = $("empty");
  box.hidden = shown.length > 0;
  if (shown.length) return;
  if (!items.length) {
    box.replaceChildren(h("h2", { textContent: "Arşivin henüz boş" }),
      h("p", { textContent: "Beğeni ve kaydedilenler sayfalarını taratınca gönderilerin burada kategorilere ayrılmış olarak görünür." }),
      h("button", { className: "primary", textContent: "İlk sayfayı tara", onclick: openScan }));
  } else {
    box.replaceChildren(h("h2", { textContent: "Burada gönderi yok" }), h("p", { textContent: "Aramayı ya da seçtiğin filtreleri değiştirmeyi dene." }));
  }
}

/* Instagram açıklamalarının okunma durumu */
async function renderReading() {
  const st = (await DB.get("meta", "details")) || {};
  const left = (await DB.all()).filter(Parse.needsDetail).length;
  $("reading").hidden = !left;
  if (!left) return;
  const mins = left * 7 / 60;
  const time = mins < 60 ? `${Math.max(1, Math.round(mins))} dakika` : `${num(Math.round(mins / 60))} saat`;
  $("readingText").textContent = st.paused ? `Instagram açıklamaları duraklatıldı. ${num(left)} gönderi bekliyor.`
    : st.until > Date.now() ? `${st.why === "offline" ? "Instagram'a ulaşılamadı." : "Instagram ara verdirdi."} ${num(left)} gönderi kaldı, ${new Date(st.until).toLocaleTimeString("tr", { hour: "2-digit", minute: "2-digit" })} gibi kendiliğinden devam edecek.`
    : `Instagram açıklamaları okunuyor: ${num(left)} gönderi kaldı, yaklaşık ${time}. Firefox açık olduğu sürece arka planda ilerler.`;
  $("readingBtn").textContent = st.paused ? "Devam et" : "Duraklat";
  $("readingBtn").onclick = async () => { await browser.runtime.sendMessage({ type: "details", paused: !st.paused }); renderReading(); };
}

/* Instagram resimleri veritabanından, ekrana yaklaşınca yüklenir; yenilemede titremesin diye saklanır. */
const urls = new Map();
function forgetPics() {
  pics.disconnect();
  if (urls.size > 1500) { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); }
}
const pics = new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) {
    pics.unobserve(e.target);
    DB.get("thumbs", e.target.dataset.id).then(b => {
      if (!b || !e.target.isConnected) return;
      if (!urls.has(e.target.dataset.id)) urls.set(e.target.dataset.id, URL.createObjectURL(b));
      e.target.src = urls.get(e.target.dataset.id);
    });
  }
}, { rootMargin: "600px" });

function catSelect(sel, item) {
  sel.append(...settings.categories.map(c => h("option", { value: c.id, textContent: c.name })), h("option", { value: "none", textContent: "Kategorisiz" }));
  if (item) { sel.value = item.cat || "none"; sel.className = item.manualCat ? "" : "auto"; }
  return sel;
}
function picture(i) {
  const pic = h("img", { alt: "", loading: "lazy" });
  if (i.platform === "instagram") {
    pic.dataset.id = i.id;
    if (urls.has(i.id)) pic.src = urls.get(i.id); else pics.observe(pic);
  } else {
    pic.src = i.platform === "x" && /pbs\.twimg\.com\/media/.test(i.thumb) ? i.thumb.split("?")[0].replace(/\.(jpg|png)$/, "") + "?format=" + (/png/.test(i.thumb) ? "png" : "jpg") + "&name=small" : i.thumb;
    pic.onerror = () => pic.remove();
  }
  return pic;
}
function card(i) {
  const pic = hasPic(i) ? picture(i) : null;
  const who = i.platform === "youtube" ? i.author : i.author ? "@" + i.author : i.authorName;
  const text = i.text || (i.platform !== "instagram" ? "Gönderiyi aç" : i.detail === "gone" ? "Açıklaması okunamadı, Instagram'da aç" : i.detail ? "Açıklaması yok, Instagram'da aç" : "Açıklaması henüz okunmadı");
  const check = h("input", { type: "checkbox", checked: picked.has(i.id) });
  check.setAttribute("aria-label", "Seç: " + text.slice(0, 60));
  check.onchange = () => { check.checked ? picked.add(i.id) : picked.delete(i.id); box.classList.toggle("on", check.checked); renderBulk(); };
  const sel = catSelect(h("select", { title: i.manualCat ? "Kategoriyi sen seçtin" : "Kategori kendiliğinden seçildi" }), i);
  sel.setAttribute("aria-label", "Kategori");
  sel.onchange = () => setCat([i], sel.value);
  // Yazı resmin altında, resim yoksa kategorinin renginde bir karenin içinde durur.
  const frame = h("div", { className: "pic" + (i.platform === "youtube" ? " yt" : "") }, h("p", { textContent: text }), pic);
  const box = tint(h("article", { className: "card" + (pic ? "" : " nopic") + (picked.has(i.id) ? " on" : "") },
    h("a", { href: i.url, target: "_blank", rel: "noreferrer" }, frame,
      h("div", { className: "who", textContent: who || PLATFORMS[i.platform] }),
      h("div", { className: "text", textContent: text }),
      h("div", { className: "meta", textContent: [PLATFORMS[i.platform], day(i.date || i.likedAt)].filter(Boolean).join(", ") })),
    h("label", { className: "chip" }, h("i"), sel), check), i.cat);
  if (pic && i.platform !== "instagram") pic.onerror = () => { pic.remove(); box.classList.add("nopic"); };
  return box;
}

/* ---------- Kategori değiştirme ---------- */
async function setCat(list, cat) {
  await DB.patch(list.map(i => i.id), { manualCat: cat });
  for (const i of list) i.manualCat = cat;
  classify(); render(true);
  // Aynı hesabın diğer gönderilerini de taşımayı öner.
  const key = list.length === 1 && cat !== "none" && Cat.authorKey(list[0]);
  if (!key) return toast(`${num(list.length)} gönderi taşındı: ${catName(cat)}`);
  const rest = items.filter(i => !i.manualCat && i.cat !== cat && Cat.authorKey(i) === key);
  if (!rest.length) return toast("Taşındı: " + catName(cat));
  toast(`${list[0].author} hesabının diğer ${num(rest.length)} gönderisi de "${catName(cat)}" olsun mu?`, "Evet, taşı", async () => {
    settings.authorRules[key] = cat;
    await saveSettings();
    classify(); render(true);
    toast("Bu hesabın gönderileri artık hep buraya gelecek: " + catName(cat));
  });
}
let toastTimer;
function toast(msg, action, fn) {
  clearTimeout(toastTimer);
  $("toast").replaceChildren(h("span", { textContent: msg }), action ? h("button", { textContent: action, onclick: fn }) : "");
  $("toast").hidden = false;
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, action ? 12000 : 4000);
}

function renderBulk() {
  $("bulk").hidden = !picked.size;
  $("bulkCount").textContent = num(picked.size) + " seçildi";
  $("bulkCat").replaceChildren(h("option", { value: "", textContent: "Kategoriye taşı" }));
  catSelect($("bulkCat"));
}
const pickedItems = () => items.filter(i => picked.has(i.id));
$("bulkCat").onchange = e => { const l = pickedItems(), c = e.target.value; if (c) { picked.clear(); setCat(l, c); } };
$("bulkClear").onclick = () => { picked.clear(); render(true); };
$("selectAll").onclick = () => { for (const i of shown) picked.add(i.id); render(true); };
$("bulkRemove").onclick = async () => {
  const ids = [...picked];
  await DB.patch(ids, { hidden: true });
  picked.clear(); await load(); render(true);
  toast(`${num(ids.length)} gönderi arşivden çıkarıldı. Platformdaki beğenin duruyor.`, "Geri al", async () => {
    await DB.patch(ids, { hidden: false }); await load(); render(true); $("toast").hidden = true;
  });
};

/* ---------- Üst çubuk ---------- */
let typing;
$("q").oninput = e => { clearTimeout(typing); typing = setTimeout(() => { view.q = e.target.value; if (view.q && view.cat === "home") view.cat = "all"; render(); }, 180); };
$("list").onchange = e => { view.list = e.target.value; render(); };
$("sort").value = view.sort;
$("sort").onchange = e => { view.sort = localStorage.sort = e.target.value; if (view.cat === "home") view.cat = "all"; render(); scrollTo(0, 0); };
for (const b of document.querySelectorAll("[data-close]")) b.onclick = () => b.closest("dialog").close();

/* ---------- Tarama penceresi ---------- */
const REASON = { end: "sayfanın sonuna kadar gidildi", caughtup: "yeniler alındı", stopped: "yarıda kaldı", left: "yarıda kaldı", stuck: "yarıda kaldı", blocked: "site yarıda kesti", error: "hata oldu", empty: "gönderi bulunamadı" };
async function renderSources() {
  const scans = await DB.scans();
  $("sources").replaceChildren(...allSources(settings).map(s => {
    const r = scans[s.key];
    const start = (label, mode, primary) => h("button", { textContent: label, className: primary ? "primary" : "", onclick: () => scan(s, mode) });
    return h("div", { className: "src" },
      h("div", {}, h("b", { textContent: `${PLATFORMS[s.platform]}: ${s.label}` }),
        h("small", { textContent: r ? `Son tarama ${day(r.last)}, ${REASON[r.reason]}. ${num(r.found)} görüldü, ${num(r.added)} yeni.` : "Henüz taranmadı" })),
      r?.fullDone ? start("Baştan sona tara", "full") : h("span"),
      r?.fullDone ? start("Yenileri al", "new", true) : start("Hepsini tara", "full", true));
  }));
}
async function openScan() {
  $("igUser").value = settings.igUser || "";
  await renderSources();
  if (!$("scanDlg").open) $("scanDlg").showModal();
}
$("openScan").onclick = openScan;
function readUser(id) {
  const v = $(id).value.trim().replace(/^https?:\/\/[^/]+\//, "").replace(/^@/, "").replace(/[/?].*$/, "");
  return /^[\w.]{1,30}$/.test(v) ? v : "";
}
$("igUser").onchange = () => { settings.igUser = $("igUser").value = readUser("igUser"); saveSettings(); };
async function scan(s, mode) {
  // X yeni sitesinde veriyi bu adresten alır. İzin verilmezse sayfada görünen kısım okunur.
  if (s.platform === "x") await browser.permissions.request({ origins: ["https://api.x.com/*"] }).catch(() => {});
  if (s.needs) {
    settings[s.needs] = readUser(s.needs);
    await saveSettings();
    const el = $(s.needs);
    if (!settings[s.needs]) {
      el.setCustomValidity(`Önce ${PLATFORMS[s.platform]} kullanıcı adını yaz.`);
      el.oninput = () => el.setCustomValidity("");
      el.focus();
      return el.reportValidity();
    }
  }
  await browser.runtime.sendMessage({ type: "start", key: s.key, mode });
}
$("plForm").onsubmit = async e => {
  e.preventDefault();
  const id = $("plUrl").value.match(/[?&]list=([\w-]+)/)?.[1];
  $("plUrl").setCustomValidity(id ? "" : "İçinde \"list=\" geçen bir YouTube adresi yapıştır.");
  if (!id) return $("plUrl").reportValidity();
  if (!allSources(settings).some(s => s.playlist === id)) {
    settings.playlists.push({ id, name: "Oynatma listesi " + (settings.playlists.length + 1) });
    await saveSettings();
  }
  $("plUrl").value = "";
  renderSources();
};
$("plUrl").oninput = () => $("plUrl").setCustomValidity("");

/* ---------- Dosyadan ekleme ve yedek ---------- */
async function importFiles(files) {
  const msg = $("importMsg");
  msg.className = "";
  const lines = [];
  for (const f of files) {
    msg.textContent = `${f.name} okunuyor…`;
    try {
      const r = await Import.read(f);
      if (r.backup) { await restore(r.backup); lines.push(`Yedek geri yüklendi: ${num(r.backup.items.length)} gönderi.`); continue; }
      let added = 0;
      for (let n = 0; n < r.items.length; n += 500) added += (await DB.upsert(r.items.slice(n, n + 500))).filter(x => x.isNew).length;
      lines.push(`${f.name}: ${num(r.items.length)} gönderi bulundu, ${num(added)} tanesi yeni.`);
    } catch (e) {
      console.error(e);
      msg.className = "bad";
      lines.push(`${f.name} eklenemedi. ${e instanceof SyntaxError ? "Dosya bozuk ya da beklenen türde değil." : e.message}`);
    }
  }
  msg.textContent = lines.join(" ");
  await load(); render(true);
  browser.runtime.sendMessage({ type: "details" }); renderReading();
}
async function restore(b) {
  const now = new Map((await DB.all()).map(i => [i.id, i]));
  await DB.putItems(b.items.map(i => now.has(i.id) ? { ...DB.merge(now.get(i.id), i), manualCat: i.manualCat || now.get(i.id).manualCat } : i));
  settings = b.settings;
  await saveSettings();
}
$("pick").onclick = () => $("file").click();
$("file").onchange = async e => { await importFiles([...e.target.files]); e.target.value = ""; };
const drop = $("drop");
drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
drop.ondragleave = () => drop.classList.remove("over");
drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); importFiles([...e.dataTransfer.files]); };
$("backup").onclick = async () => {
  const blob = new Blob([JSON.stringify({ arsivim: 1, settings, items: await DB.all() })], { type: "application/json" });
  const a = h("a", { href: URL.createObjectURL(blob), download: `arsivim-yedek-${new Date().toISOString().slice(0, 10)}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};

/* ---------- Kategori düzenleme ---------- */
function catRow(c) {
  const name = h("input", { value: c.name, placeholder: "Kategori adı" }), kw = h("textarea", { value: c.keywords.join(", "), placeholder: "kelime, başka kelime" });
  name.setAttribute("aria-label", "Kategori adı"); kw.setAttribute("aria-label", "Anahtar kelimeler");
  const row = h("div", { className: "catRow" }, name, kw, h("button", { className: "quiet", textContent: "Sil", onclick: () => row.remove() }));
  row.read = () => ({ id: c.id, name: name.value.trim(), keywords: kw.value.split(/[,\n]/).map(s => s.trim()).filter(Boolean) });
  return row;
}
$("editCats").onclick = () => { $("catRows").replaceChildren(...settings.categories.map(catRow)); $("catDlg").showModal(); };
$("addCat").onclick = () => { const r = catRow({ id: "k" + Date.now(), name: "", keywords: [] }); $("catRows").prepend(r); r.querySelector("input").focus(); };
$("saveCats").onclick = async () => {
  settings.categories = [...$("catRows").children].map(r => r.read()).filter(c => c.name);
  await saveSettings();
  if (!["home", "all", "none"].includes(view.cat) && !settings.categories.some(c => c.id === view.cat)) view.cat = "all";
  classify(); render(); $("catDlg").close();
  toast("Kategoriler kaydedildi, gönderiler yeniden dağıtıldı.");
};

/* Tarama sürerken arayüz kendini yeniler. */
let refresh;
async function reload() {
  refresh = null;
  if (document.activeElement?.closest?.(".card select")) return void (refresh = setTimeout(reload, 2000));
  await load(); render(true); renderReading();
  if ($("scanDlg").open) renderSources();
}
/* Yeni sürüm bildirimi */
$("version").textContent = "Sürüm " + browser.runtime.getManifest().version;
async function renderUpdate() {
  const v = await browser.runtime.sendMessage({ type: "newVersion" });
  $("update").hidden = !v;
  if (v) $("updateText").textContent = `Arşivim ${v} hazır. Arşivin olduğu gibi kalır.`;
}
$("updateBtn").onclick = async () => {
  if (await browser.runtime.sendMessage({ type: "applyUpdate" }) === "scanning") toast("Tarama sürüyor. Bitince yeniden dene.");
};
browser.runtime.onMessage.addListener(m => { if (m.type === "update") renderUpdate(); if (m.type === "detail") renderReading(); if (m.type === "changed" && !refresh) refresh = setTimeout(reload, 1500); });

load().then(() => { render(); renderReading(); renderUpdate(); });
