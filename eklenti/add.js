"use strict";
/* Herhangi bir sitede sağ tık menüsünden "Arşivime ekle". Sayfa yalnızca bu menüye basılınca, o an okunur. */
browser.menus.create({ id: "add", title: "Arşivime ekle", contexts: ["page", "link", "image", "video", "selection"], documentUrlPatterns: ["https://*/*", "http://*/*"] });

// Bu iki işlev sayfanın içinde çalışır.
function readPage(link) {
  const meta = (...names) => { for (const n of names) { const v = document.querySelector(`meta[property="${n}"],meta[name="${n}"],meta[itemprop="${n}"]`)?.content?.trim(); if (v) return v; } return ""; };
  const abs = u => { try { return u ? new URL(u, location.href).href : ""; } catch { return ""; } };
  const big = [...document.querySelectorAll("article img, main img, img")].find(i => i.naturalWidth >= 300 && i.naturalHeight >= 180 && i.getBoundingClientRect().width >= 200);
  const a = link && [...document.querySelectorAll("a[href]")].find(x => x.href === link);
  const id = (link || location.href).match(/\/status\/(\d+)/)?.[1];
  const post = id && [...document.querySelectorAll("article")].find(x => x.querySelector(`a[href*="/status/${id}"]`));
  return {
    title: meta("og:title", "twitter:title") || document.title, desc: meta("og:description", "description", "twitter:description"),
    image: abs(meta("og:image", "og:image:url", "twitter:image")) || big?.currentSrc || "", site: meta("og:site_name") || location.hostname.replace(/^www\./, ""),
    date: Date.parse(meta("article:published_time", "datePublished", "date")) || 0, author: meta("author", "article:author"),
    canonical: document.querySelector('link[rel="canonical"]')?.href || "",
    linkText: (a?.innerText || a?.getAttribute("aria-label") || a?.title || "").trim(), linkImage: a?.querySelector("img")?.currentSrc || "",
    post: post && { text: post.querySelector('[data-testid="tweetText"]')?.innerText || "", thumb: post.querySelector('img[src*="pbs.twimg.com/media"]')?.src || "" },
  };
}
function say(text) {
  document.getElementById("arsivim-haber")?.remove();
  const host = document.createElement("div"), root = host.attachShadow({ mode: "closed" }), box = document.createElement("div"), b = document.createElement("button");
  host.id = "arsivim-haber";
  box.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:2147483647;display:flex;gap:16px;align-items:center;padding:14px 18px;border-radius:12px;background:#161816;color:#fff;font:600 14px/1.4 system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.35)";
  box.setAttribute("role", "status");
  b.style.cssText = "all:unset;cursor:pointer;text-decoration:underline;text-underline-offset:3px";
  b.textContent = "Arşivimi aç";
  b.onclick = () => browser.runtime.sendMessage({ type: "openApp" });
  box.append(text, b); root.append(box); document.documentElement.append(host);
  setTimeout(() => host.remove(), 6000);
}
// Resim, sayfanın kendisi üzerinden alınır ki başka bir siteye izin istemek gerekmesin.
async function grabPic(url) {
  const r = await fetch(url), b = await r.blob();
  if (!r.ok || !b.type.startsWith("image/") || b.size > 15e6) return "";
  return new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => ok(""); f.readAsDataURL(b); });
}
const inPage = async (tab, fn, arg) => (await browser.tabs.executeScript(tab, { code: `(${fn})(${JSON.stringify(arg ?? null)})` }))[0];

/* Reklam ve takip eklerini atar ki aynı sayfa iki kez eklenmesin. */
function cleanUrl(u) {
  const x = new URL(u);
  x.hash = /^#!?\//.test(x.hash) ? x.hash : "";
  for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|igsh|si$|ref$|mc_)/.test(k)) x.searchParams.delete(k);
  return x.href;
}
function itemFor(url, p) {
  const u = new URL(url), host = u.hostname.replace(/^(www|m|mobile)\./, ""), path = u.pathname;
  let m;
  if (host === "instagram.com" && (m = path.match(/^\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]+)/)) && m[2] !== "audio") return Parse.igItem(m[2], { kind: m[1] === "p" ? "" : "video" });
  if (/^(x|twitter)\.com$/.test(host) && (m = path.match(/^\/(\w+)\/status\/(\d+)/))) return Parse.xItem(m[2], { author: m[1] === "i" ? "" : m[1], text: p.post?.text || "", thumb: p.post?.thumb || "", date: Parse.xDate(m[2]), kind: p.post?.thumb ? "photo" : "" });
  const v = host === "youtu.be" ? path.slice(1) : host === "youtube.com" ? (path === "/watch" ? u.searchParams.get("v") : path.match(/^\/(?:shorts|live)\/([\w-]+)/)?.[1]) : "";
  if (/^[\w-]{11}$/.test(v || "")) return Parse.ytItem(v, {});
  return null;
}
async function add(info, tab) {
  if (info.linkUrl) delete info.selectionText; // sayfanın başka yerinde kalmış seçim bağlantıya ait değildir
  const p = (await inPage(tab.id, readPage, info.linkUrl).catch(() => null)) || { title: tab.title || "", site: new URL(tab.url).hostname.replace(/^www\./, "") };
  let url = info.linkUrl || tab.url;
  if (!/^https?:/.test(url)) return "Bu bağlantı eklenemiyor.";
  let item = itemFor(url, p), pic = "";
  if (item?.platform === "youtube") {
    const d = await ytPublic(item).catch(() => ({}));
    Object.assign(item, { text: d.title || (info.linkUrl ? p.linkText : p.title.replace(/ - YouTube$/, "")), author: d.author || "", date: d.date || 0, rich: !!d.title, ...(d.desc && { desc: d.desc }) });
  } else if (item?.platform === "x" && !item.text) {
    const d = await xPublic(item).catch(() => null);
    if (d?.state === "ok") Object.assign(item, { text: d.text, author: item.author || d.author, authorName: d.name, thumb: d.thumb, kind: d.video ? "video" : d.thumb ? "photo" : "text", rich: true });
  } else if (!item) {
    if (!info.linkUrl && p.canonical) { const c = new URL(p.canonical), t = new URL(tab.url); if (c.hostname === t.hostname && c.pathname.length > 1) url = c.href; }
    url = cleanUrl(url);
    const other = !!info.linkUrl, site = other ? new URL(url).hostname.replace(/^www\./, "") : p.site;
    const lines = other ? [p.linkText || url.replace(/^https?:\/\/(www\.)?/, "")] : [p.title, p.desc !== p.title && p.desc];
    pic = (info.mediaType === "image" && info.srcUrl) || (other ? p.linkImage : p.image) || "";
    item = { id: "web:" + url, platform: "web", url, text: [...lines, info.selectionText].filter(Boolean).join("\n\n").slice(0, 8000), author: "", authorName: site, thumb: pic, kind: "", date: other ? 0 : p.date || 0, rich: true };
    const rd = url.match(/^https:\/\/(?:www|old|new|sh)\.reddit\.com\/r\/(\w+)\/comments\/(\w+)/);
    if (rd) item = { ...Parse.rdItem("t3_" + rd[2], { url: url.replace(/\/\/\w+\./, "//www."), author: Parse.rdSub(rd[1]) }), text: item.text, thumb: item.thumb, kind: "", date: item.date, rich: false };
  }
  const old = await DB.get("items", item.id);
  item.date ||= item.platform === "web" ? Date.now() : 0;
  if (info.selectionText && item.platform !== "web") item.note = info.selectionText;
  await DB.upsert([{ ...item, lists: ["saved"], order: Date.now() }]);
  if (old?.hidden) await DB.patch([item.id], { hidden: false });
  if (item.platform === "web" && (pic || !info.linkUrl) && !(await DB.get("thumbs", item.id))) {
    let blob = pic && await inPage(tab.id, grabPic, pic).then(d => (d ? fetch(d).then(r => r.blob()) : null)).catch(() => null);
    // Site resmini vermiyorsa sayfanın o anki görüntüsü saklanır.
    if (!blob && !info.linkUrl && info.mediaType !== "image") blob = await browser.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 80 }).then(d => fetch(d)).then(r => r.blob()).catch(() => null);
    if (blob) await DB.put("thumbs", item.id, await shrink(blob).catch(() => blob));
  }
  notify();
  if (item.platform === "instagram") readDetails();
  keepMedia();
  return old && !old.hidden ? "Bu zaten arşivinde." : "Arşivine eklendi.";
}
browser.menus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "add" || !tab) return;
  let text;
  try { text = await add(info, tab); } catch (e) { console.error(e); text = "Eklenemedi. Sayfayı yenileyip bir daha dene."; }
  // Sayfaya yazı koyulamıyorsa sonuç, araç çubuğundaki simgede görünür.
  inPage(tab.id, say, text).catch(() => {
    browser.browserAction.setBadgeText({ text: /eklendi|zaten/.test(text) ? "✓" : "!" });
    setTimeout(() => browser.browserAction.setBadgeText({ text: fresh.version ? "1" : "" }), 5000);
  });
});
