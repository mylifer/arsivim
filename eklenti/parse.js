"use strict";
// Platformların verisini ortak bir gönderi biçimine çevirir.
const Parse = (() => {
  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  // Instagram'da gönderinin sayısal kimliği ile adresindeki kısa kod aynı sayının iki yazılışıdır.
  function igCode(pk) {
    let n = BigInt(pk), s = "";
    while (n > 0n) { s = B64[Number(n % 64n)] + s; n /= 64n; }
    return s;
  }
  function igPkFromImage(url) {
    try {
      const k = new URL(url).searchParams.get("ig_cache_key");
      const pk = k && atob(k.split(".")[0]);
      return pk && /^\d{15,20}$/.test(pk) ? pk : null;
    } catch { return null; }
  }
  // Instagram gönderi kodunun içinde yayınlanma anı da saklıdır; tarihi gelmeyen gönderide kullanılır.
  function igDate(code) {
    let n = 0n;
    for (const c of code.slice(0, 11)) { const k = B64.indexOf(c); if (k < 0) return 0; n = n * 64n + BigInt(k); }
    const ms = Number(n >> 23n) + 1314220021721;
    return code.length >= 10 && ms < Date.now() ? ms : 0;
  }
  const igItem = (code, extra) => ({ id: "instagram:" + code, platform: "instagram", url: `https://www.instagram.com/p/${code}/`, ...extra });

  function walk(o, visit, key = "") {
    if (!o || typeof o !== "object") return;
    if (visit(o, key)) return;
    if (Array.isArray(o)) for (const v of o) walk(v, visit, key);
    else for (const k in o) walk(o[k], visit, k);
  }

  function igMedia(m) {
    const imgs = (m.image_versions2 || m.carousel_media?.[0]?.image_versions2)?.candidates || [];
    const img = imgs.filter(c => c.width >= 300).sort((a, b) => a.width - b.width)[0] || imgs[0];
    return igItem(m.code, {
      text: m.caption?.text || "", rich: !!m.caption?.text,
      author: m.user?.username || "", authorName: m.user?.full_name || "",
      date: m.taken_at ? m.taken_at * 1000 : 0, thumb: img?.url || "",
      kind: m.media_type === 2 ? "video" : m.media_type === 8 ? "album" : "photo",
    });
  }
  const isIgMedia = o => typeof o.code === "string" && (o.pk || o.id) && o.user && (o.image_versions2 || o.carousel_media);

  // Kaydedilenler sayfasının verisi. Öneriler vb. karışmasın diye yalnızca "saved" altına bakılır.
  function igSaved(json, urlIsSaved) {
    const out = [];
    const take = o => isIgMedia(o) ? (out.push(igMedia(o)), true) : false;
    if (urlIsSaved) walk(json, take);
    else walk(json, (o, k) => /saved|collection/i.test(k) ? (walk(o, take), true) : false);
    return out;
  }

  // Beğeniler sayfasının verisi düz JSON değildir; içinden gönderi kimlikleri ayıklanır.
  function igLiked(raw) {
    const t = raw.replace(/\\+u0026/gi, "&").replace(/\\+\//g, "/").replace(/&amp;/g, "&");
    const ids = [...new Set([...t.matchAll(/(?<!\d)(\d{17,20})_\d{3,}(?!\d)/g)].map(m => m[1]))];
    const imgs = [...new Set([...t.matchAll(/https:\/\/[^\s"'\\<>]*(?:cdninstagram\.com|fbcdn\.net)\/[^\s"'\\<>]+/g)].map(m => m[0]))]
      .filter(u => /\/t51\.\d+-15\//.test(u) || igPkFromImage(u));
    const byPk = new Map(imgs.map(u => [igPkFromImage(u), u]));
    const paired = ids.length === imgs.length;
    return ids.map((pk, i) => igItem(igCode(pk), { thumb: byPk.get(pk) || (paired ? imgs[i] : "") }));
  }

  const entities = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  function xTimeline(json) {
    const out = [];
    walk(json, o => {
      if (!o.tweet_results) return false;
      if (o.promotedMetadata || o.promoted_metadata) return true;
      // X'in eski sitesi gönderiyi "legacy" altında, 2026'daki yeni sitesi "details" altında verir.
      const r = o.tweet_results.result?.tweet || o.tweet_results.result;
      const l = r?.legacy || {}, n = r?.details;
      if (!r?.rest_id || !(n || l.full_text !== undefined)) return true;
      const u = r.core?.user_results?.result || {};
      const author = u.core?.screen_name || u.legacy?.screen_name || "";
      const media = (n ? r.media_entities2 : (l.extended_entities || l.entities)?.media)?.[0];
      let text = r.note_tweet?.note_tweet_results?.result?.text || n?.full_text || l.full_text || "";
      for (const e of (n ? r.url_entities : l.entities?.urls) || []) if (e.url && e.expanded_url) text = text.split(e.url).join(e.expanded_url);
      out.push(xItem(r.rest_id, {
        text: entities(text.replace(/\s*https:\/\/t\.co\/\w+\s*$/, "")), rich: true,
        author, authorName: u.core?.name || u.legacy?.name || "",
        date: n?.created_at_ms || Date.parse(l.created_at) || xDate(r.rest_id), thumb: media?.media_url_https || "",
        kind: media ? (media.type === "photo" ? "photo" : "video") : "text",
      }));
      return true;
    });
    return out;
  }
  const xItem = (id, e) => ({ id: "x:" + id, platform: "x", url: `https://x.com/${e.author || "i"}/status/${id}`, ...e });
  const xDate = id => { try { return Number((BigInt(id) >> 22n) + 1288834974657n); } catch { return 0; } };

  const ytItem = (v, e) => ({
    id: "youtube:" + v, platform: "youtube", url: "https://www.youtube.com/watch?v=" + v,
    thumb: `https://i.ytimg.com/vi/${v}/mqdefault.jpg`, kind: "video", ...e,
  });

  // YouTube'un "Oynatma listeleri" sayfası: hem sayfaya gömülü veriden hem görünen kutulardan okunur ki biri değişirse öteki kalsın.
  function ytLists(doc) {
    const out = new Map();
    const put = (id, name, by) => {
      if (!/^(PL|FL|OLAK5uy_)[\w-]+$/.test(id || "")) return; // beğenilenler, daha sonra izle ve karışımlar değil
      const o = out.get(id) || { id, name: "", by: "" };
      o.name ||= (name || "").trim(); o.by ||= (by || "").trim();
      out.set(id, o);
    };
    const channel = o => { let by = ""; walk(o, t => { if (!by && t.text?.content && /"browseId":"UC/.test(JSON.stringify(t.text.commandRuns || ""))) by = t.text.content; return !!by; }); return by; };
    for (const s of doc.scripts) {
      const t = s.textContent;
      if (!/^\s*(var |window\[")ytInitialData/.test(t)) continue;
      let data; try { data = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { continue; }
      walk(data, o => {
        const v = o.lockupViewModel, g = o.gridPlaylistRenderer || o.playlistRenderer;
        if (v) put(v.contentId, v.metadata?.lockupMetadataViewModel?.title?.content, channel(v.metadata));
        if (g) put(g.playlistId, g.title?.simpleText || g.title?.runs?.[0]?.text, (g.shortBylineText?.runs || []).find(x => /^UC/.test(x.navigationEndpoint?.browseEndpoint?.browseId || ""))?.text);
        return !!(v || g);
      });
    }
    const id = a => { try { return new URL(a.getAttribute("href"), "https://www.youtube.com").searchParams.get("list"); } catch { return ""; } };
    for (const row of doc.querySelectorAll("yt-lockup-view-model, ytd-grid-playlist-renderer, ytd-playlist-renderer")) {
      const a = row.querySelector('a[href*="list="]'), h = row.querySelector("h3, #video-title");
      if (a) put(id(a), h?.getAttribute("title") || h?.textContent, row.querySelector('a[href^="/@"], a[href^="/channel/"]')?.textContent);
    }
    if (!out.size) for (const a of doc.querySelectorAll('ytd-guide-entry-renderer a[href*="list="]')) put(id(a), a.getAttribute("title") || a.textContent, "");
    return [...out.values()];
  }

  // Instagram'ın başka sitelere gömülen gönderi sayfası: herkese açıktır, giriş gerektirmez.
  function igEmbed(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    if (doc.querySelector(".EmbedBrokenMedia")) return { state: "gone" };
    const author = (doc.querySelector(".UsernameText") || doc.querySelector(".Username"))?.textContent.trim() || "";
    if (!/^[\w.]{1,30}$/.test(author)) return { state: "unknown" };
    const cap = doc.querySelector(".Caption");
    let text = "";
    if (cap) {
      for (const e of cap.querySelectorAll(".CaptionUsername, .CaptionComments")) e.remove();
      for (const e of cap.querySelectorAll("br")) e.replaceWith("\n");
      text = cap.textContent.trim();
    }
    if (!text) {
      const m = html.match(/"contextJSON":("(?:[^"\\]|\\.)*")/);
      try { text = JSON.parse(JSON.parse(m[1])).gql_data.shortcode_media.edge_media_to_caption.edges[0].node.text; } catch { /* açıklaması olmayan gönderi */ }
    }
    return { state: "ok", author, text, thumb: doc.querySelector(".EmbeddedMediaImage")?.getAttribute("src") || "" };
  }
  const needsDetail = i => i.platform === "instagram" && !i.hidden && !i.rich && !i.detail;

  return { igEmbed, needsDetail, igItem, igCode, igDate, igPkFromImage, igSaved, igLiked, xTimeline, xItem, xDate, ytItem, ytLists, walk };
})();
