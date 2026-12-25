"use strict";
// Yalnızca Arşivim'den açılan sekmede çalışır: sayfayı aşağı kaydırır, görünen gönderileri toplar.
(async () => {
  const scan = await browser.runtime.sendMessage({ type: "hello" });
  if (!scan) return;
  const sleep = ms => new Promise(ok => setTimeout(ok, ms));
  const rand = (a, b) => a + Math.random() * (b - a);

  /* --- Köşedeki bilgi paneli --- */
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  const el = (tag, css, text) => { const e = document.createElement(tag); e.style.cssText = css; if (text) e.textContent = text; return e; };
  const box = el("div", "position:fixed;right:20px;bottom:20px;z-index:2147483647;width:300px;box-sizing:border-box;padding:18px;border-radius:14px;background:#10182c;color:#fff;font:14px/1.45 system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.4)");
  const title = el("div", "font-weight:650;font-size:15px");
  const info = el("div", "margin:6px 0 14px;color:#c3cbdf");
  const btn = el("button", "all:unset;box-sizing:border-box;width:100%;text-align:center;padding:10px;border-radius:9px;background:#fff;color:#10182c;font-weight:600;cursor:pointer");
  title.setAttribute("role", "status");
  box.append(title, info, btn);
  const skip = el("button", "all:unset;box-sizing:border-box;width:100%;text-align:center;padding:10px 10px 0;color:#c3cbdf;font-weight:600;cursor:pointer;display:none", "Bunu atla");
  skip.onclick = () => browser.runtime.sendMessage({ type: "skip" });
  box.append(skip);
  root.append(box);
  document.documentElement.append(host);
  const show = (t, i, b, fn) => { title.textContent = t; info.textContent = i; btn.textContent = b; btn.onclick = fn; };

  // Arşivim penceresi taramanın ne durumda olduğunu buradan öğrenir.
  let told = "";
  const tell = (state, until = 0) => { if (told !== state + until) { told = state + until; browser.runtime.sendMessage({ type: "state", state, until }).catch(() => {}); } };

  const onPage = () => new RegExp(scan.path).test(location.pathname);
  await sleep(1500);
  if (!onPage()) {
    tell("login");
    if (scan.more || scan.auto) skip.style.display = "block";
    // Kullanıcının başlatmadığı güncelleme, giriş yapılmamış sitede beklemesin.
    if (scan.auto) setTimeout(() => skip.onclick(), 15000);
    show("Doğru sayfa açılmadı", "Bu sitede giriş yapman gerekiyor olabilir. Giriş yaptıktan sonra aşağıdaki düğmeye bas.",
      "Taramaya devam et", () => browser.runtime.sendMessage({ type: "back" }));
    return;
  }

  /* --- Sayfadan okuma --- */
  const txt = e => (e?.textContent || "").trim();
  const collectors = {
    instagram() {
      const out = [];
      for (const a of document.querySelectorAll('main a[href*="/p/"], main a[href*="/reel/"]')) {
        const m = a.getAttribute("href").match(/^(?:https:\/\/www\.instagram\.com)?(?:\/([\w.]+))?\/(p|reel)\/([\w-]+)/);
        const img = a.querySelector("img");
        if (m && img) out.push(Parse.igItem(m[3], { author: m[1] || "", text: img.alt || "", thumb: img.currentSrc || img.src, kind: m[2] === "reel" ? "video" : "" }));
      }
      if (scan.list === "liked" && !out.length) {
        for (const img of document.querySelectorAll("img")) {
          const pk = img.width >= 80 && Parse.igPkFromImage(img.src);
          if (pk) out.push(Parse.igItem(Parse.igCode(pk), { thumb: img.src, weak: true }));
        }
      }
      return out;
    },
    x() {
      const out = [];
      for (const t of document.querySelectorAll("article")) {
        if (t.parentElement.closest('article, [data-slot="embedded-tweet-frame"]')) continue; // alıntılanan gönderi
        const own = sel => [...t.querySelectorAll(sel)].find(e => !e.closest('[data-slot="embedded-tweet-frame"]'));
        const old = t.dataset.testid === "tweet";
        const path = old ? own('a[href*="/status/"] time')?.closest("a").getAttribute("href") // reklamların tarihi olmaz
          : t.closest("[data-href]")?.dataset.href || own('a[href*="/status/"]')?.getAttribute("href");
        const m = path?.match(/^(?:https:\/\/x\.com)?\/(\w+)\/status\/(\d+)/);
        if (!m) continue;
        const img = own('[data-testid="tweetPhoto"] img, img[src*="twimg.com/media/"], img[src*="video_thumb"]');
        const vid = own("video[poster]");
        out.push(Parse.xItem(m[2], {
          author: m[1], authorName: txt(own('[data-testid="User-Name"] a')), text: txt(own('[data-testid="tweetText"], [lang]')),
          date: Parse.xDate(m[2]), thumb: vid?.poster || img?.src || "", kind: vid ? "video" : img ? "photo" : "text",
        }));
      }
      return out;
    },
    youtube() {
      const by = new Map();
      for (const a of document.querySelectorAll('a[href*="list="]')) {
        let u; try { u = new URL(a.href); } catch { continue; }
        const v = u.searchParams.get("v");
        if (!v || u.searchParams.get("list") !== scan.playlist) continue;
        const row = a.closest("ytd-playlist-video-renderer, yt-lockup-view-model");
        if (!row || by.has(v)) continue;
        const ch = row.querySelector('ytd-channel-name a, a[href^="/@"], a[href^="/channel/"]');
        const title = txt(row.querySelector("#video-title")) || row.querySelector("h3")?.title || txt(row.querySelector("h3"));
        by.set(v, Parse.ytItem(v, { text: title, author: txt(ch) || txt(row.querySelector("ytd-channel-name #text")) }));
      }
      return [...by.values()];
    },
    // Yalnızca veri yolu kapanırsa kullanılır: sayfadaki kutuların kendi bilgileri.
    reddit() {
      const out = [];
      for (const e of document.querySelectorAll("shreddit-feed shreddit-post, main shreddit-post")) {
        const at = n => e.getAttribute(n) || "", path = at("permalink"), m = path.match(/^\/(r|u|user)\/([\w-]+)\/comments\/(\w+)/);
        if (!m || out.some(i => i.id === "reddit:t3_" + m[3])) continue;
        const img = [...e.querySelectorAll("img")].find(x => /(preview|external-preview|i)\.redd\.it/.test(x.src)), type = at("post-type");
        out.push(Parse.rdItem("t3_" + m[3], { url: "https://www.reddit.com" + path, author: m[1] === "r" ? "r/" + m[2] : "u/" + m[2], text: at("post-title"), thumb: img?.src || "",
          date: Date.parse(at("created-timestamp").replace(/(\.\d{3})\d*/, "$1").replace(/([+-]\d\d)(\d\d)$/, "$1:$2")) || 0, kind: /video/.test(type) ? "video" : /image|gallery/.test(type) ? "photo" : "text" }));
      }
      return out;
    },
  };

  /* --- Reddit ---
     Reddit bu iki listeyi hesabın sahibine düzenli veri olarak da verir: sayfa sayfa istenir, kaydırmak gerekmez.
     Son 1.000 kayıttan eskisini vermez; onlar Reddit'ten indirilen dosyayla gelir ve yazıları burada tamamlanır. */
  const ask = async path => {
    for (let n = 0; ; n++) {
      const r = await fetch(location.origin + path, { credentials: "include", headers: { accept: "application/json" } }).catch(() => null);
      if (r?.status !== 429 && (r?.status || 500) < 500) return { status: r.status, json: r.ok ? await r.json().catch(() => null) : null };
      if (stop || n >= 5) return { status: r?.status || 0, json: null };
      await pause(r?.status === 429 ? Math.min(600, Number(r.headers.get("x-ratelimit-reset")) || 90) : 20);
    }
  };
  // Dönüş: bitiş nedeni; veri alınamıyorsa "" (o zaman sayfa kaydırılarak okunur).
  async function reddit() {
    const me = await ask("/api/me.json"), name = me.json?.data?.name;
    seen.push("me " + me.status + (name ? "+" : "-"));
    if (!name) return me.json ? "login" : "";
    const where = scan.list === "saved" ? "saved" : "upvoted";
    let after = "", why = "end";
    do {
      const r = await ask(`/user/${encodeURIComponent(name)}/${where}.json?limit=100&raw_json=1${after && "&after=" + after}`);
      seen.push(where + " " + r.status);
      if (!r.json?.data) { if (!after) return stop ? "stopped" : ""; why = "blocked"; break; }
      p = await browser.runtime.sendMessage({ type: "items", items: Parse.rdList(r.json) });
      if (!p) return "gone";
      if (p.error) return "error";
      after = r.json.data.after || "";
      tell("run");
      show("Reddit'ten alınıyor", count() + (scan.more ? ` Sırada ${scan.more} sayfa daha var.` : ""), "Durdur", onStop);
      if (scan.mode === "new" && p.knownRun >= 40) { why = "caughtup"; break; }
      await sleep(rand(1200, 2000));
    } while (after && !stop);
    if (stop) return "stopped";
    const need = why === "blocked" ? [] : await browser.runtime.sendMessage({ type: "rdNeeds" }) || [];
    for (let n = 0; n < need.length && !stop; n += 100) {
      show("Eski gönderilerin yazıları alınıyor", `Dosyadan gelen ${(need.length - n).toLocaleString("tr")} gönderi kaldı.`, "Durdur", onStop);
      const ids = need.slice(n, n + 100), r = await ask("/api/info.json?raw_json=1&id=" + ids.join(","));
      if (!r.json?.data) break;
      await browser.runtime.sendMessage({ type: "rdFill", ids, items: Parse.rdList(r.json) });
      await sleep(rand(1200, 2000));
    }
    return why;
  }
  const seen = [];

  const sent = new Map();
  async function collect() {
    if (scan.finder) return browser.runtime.sendMessage({ type: "lists", lists: Parse.ytLists(document) });
    const items = collectors[scan.platform]().filter(i => {
      const sig = (i.text || "").length + "|" + (i.thumb ? 1 : 0);
      if (sent.get(i.id) === sig) return false;
      sent.set(i.id, sig);
      return true;
    });
    return browser.runtime.sendMessage({ type: "items", items });
  }

  /* --- Kaydırma --- */
  function scroller() {
    const page = document.scrollingElement;
    let best = page, room = page.scrollHeight - page.clientHeight;
    if (scan.platform === "youtube" || room > 400) return page;
    for (const e of document.querySelectorAll("div, main, section")) {
      const r = e.scrollHeight - e.clientHeight;
      if (r > room && e.clientHeight > 200 && e.clientWidth > 250 && /auto|scroll/.test(getComputedStyle(e).overflowY)) { best = e; room = r; }
    }
    return best;
  }
  const retryButton = () => [...document.querySelectorAll('main button, main [role="button"]')]
    .find(b => /^(retry|try again|yeniden dene|tekrar dene)$/i.test(txt(b)));
  const busy = () => [...document.querySelectorAll('[role="progressbar"], tp-yt-paper-spinner[active], ytd-continuation-item-renderer')]
    .some(e => e.getBoundingClientRect().height > 0);

  let stop = false, p = null, lastChange = Date.now(), lastSize = 0, lastFound = 0, handledLimit = 0, retries = 0, nudge = 0;
  const onStop = () => { stop = true; };
  const count = () => scan.finder ? `${p?.found || 0} oynatma listesi bulundu.` : `${(p?.found || 0).toLocaleString("tr")} gönderi görüldü, ${(p?.added || 0).toLocaleString("tr")} tanesi yeni.`;

  async function pause(seconds) {
    tell("limited", Date.now() + seconds * 1000);
    for (let s = seconds; s > 0 && !stop; s--) {
      show("Site kısa bir ara istedi", `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} sonra kendiliğinden devam edecek. ${count()}`, "Durdur", onStop);
      await sleep(1000);
    }
    lastChange = Date.now();
  }

  let reason = "stopped", read = "";
  try {
    if (scan.platform === "reddit") read = await reddit();
    if (read === "gone") return;
    if (read === "login") {
      tell("login");
      if (scan.more || scan.auto) skip.style.display = "block";
      if (scan.auto) setTimeout(() => skip.onclick(), 15000);
      return show("Reddit'e giriş yapman gerekiyor", "Giriş yaptıktan sonra aşağıdaki düğmeye bas.", "Taramaya devam et", () => browser.runtime.sendMessage({ type: "back" }));
    }
    if (read) reason = read;
    lastChange = Date.now();
    while (!stop && !read) {
      if (document.hidden) { tell("hidden"); await sleep(1000); lastChange = Date.now(); continue; }
      if (!onPage()) { reason = "left"; break; }
      p = await collect();
      if (!p) return;
      if (p.error) { reason = "error"; break; }
      tell("run");
      show("Taranıyor, bu sekmeyi açık tut", count() + (scan.more ? ` Sırada ${scan.more} sayfa daha var.` : ""), "Durdur", onStop);

      const retry = retryButton();
      if (p.limitedAt > handledLimit || retry) {
        if (++retries > 12) { reason = "blocked"; break; }
        const limited = p.limitedAt > handledLimit;
        handledLimit = Math.max(handledLimit, p.limitedAt);
        await pause(limited ? 300 : 45);
        if (!stop) retryButton()?.click();
        await sleep(4000);
        continue;
      }
      if (scan.mode === "new" && p.knownRun >= 40) { reason = "caughtup"; break; }

      const s = scroller();
      const bottom = s.scrollTop + s.clientHeight >= s.scrollHeight - 60;
      if (s.scrollHeight !== lastSize || p.found !== lastFound || !bottom) {
        if (p.found !== lastFound) retries = 0;
        lastSize = s.scrollHeight; lastFound = p.found; lastChange = Date.now();
      }
      const idle = Date.now() - lastChange;
      if (idle > (busy() ? 75000 : scan.platform === "x" ? 40000 : scan.finder ? 8000 : 20000)) { reason = busy() ? "stuck" : "end"; break; }
      if (bottom) {
        // Bazı sayfalar yeni içeriği ancak biraz yukarı çıkıp inince yükler.
        if (idle > 5000 && nudge++ % 4 === 0) { s.scrollTop -= 500; await sleep(400); }
        s.scrollTop = s.scrollHeight;
        await sleep(rand(1200, 2000));
      } else {
        s.scrollTop += scan.platform === "youtube" ? s.scrollHeight : s.clientHeight * 0.85;
        await sleep(rand(700, 1300));
      }
    }
    if (reason !== "error" && !read) { await sleep(500); await collect(); }
  } catch (e) { console.error("Arşivim:", e); reason = "error"; }

  if (reason === "end" && !(p?.found)) reason = "empty";
  p = (await browser.runtime.sendMessage({ type: "finish", reason }).catch(() => null)) || p;
  const messages = {
    end: ["Sayfanın sonuna gelindi", ""], caughtup: ["Yeni gönderiler alındı", ""], stopped: ["Tarama durduruldu", ""],
    left: ["Sayfadan ayrıldın", "Tarama burada kaldı. "], stuck: ["Sayfa yüklenmeyi bıraktı", "Daha eski gönderiler kalmış olabilir, sonra yeniden dene. "],
    blocked: ["Site daha fazlasını göstermedi", "Birkaç saat sonra yeniden dene. "], error: ["Bir sorun çıktı", "Buraya kadar bulunanlar kaydedildi. " + (p?.error || "") + " "],
    empty: scan.finder ? ["Oynatma listesi bulunamadı", "YouTube'a giriş yaptığından emin ol. "] : ["Hiç gönderi bulunamadı", "Giriş yaptığından ve bu sayfada gönderi göründüğünden emin ol. "],
  }[reason];
  // Site yapısını değiştirdiğinde nedeni ekran görüntüsünden anlaşılsın; kişisel bilgi içermez.
  const n = sel => document.querySelectorAll(sel).length;
  const clue = reason !== "empty" ? "" : `Tanı: ${[scan.platform + " " + scan.list, p?.version, n("article"), n("[data-href]"), n('a[href*="/status/"]'), n('[data-testid="tweet"]'), n("yt-lockup-view-model"), n('a[href*="list="]'), p?.api, p?.ops || "istek yok", ...seen, ...(scan.platform === "reddit" ? [n("shreddit-post")] : [])].join(" / ")}`;
  if (p?.next) return show(messages[0], `${count()} Birazdan sıradaki sayfaya geçilecek: ${p.next}`, "Burada bırak", () => {
    browser.runtime.sendMessage({ type: "cancel" });
    show("Tarama bitti", "Kalan sayfaları sonra Arşivim'den alabilirsin.", "Arşivime dön", () => browser.runtime.sendMessage({ type: "openApp" }));
  });
  show(messages[0], messages[1] + (clue || count()), "Arşivime dön", () => browser.runtime.sendMessage({ type: "openApp" }));
})();
