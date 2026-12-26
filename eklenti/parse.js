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
      // Paylaşanın eklediği yer etiketi: [boylam, enlem, ad]
      ...(Number.isFinite(m.location?.lat) && Number.isFinite(m.location?.lng) && { geo: [m.location.lng, m.location.lat, m.location.name || ""] }),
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

  // Gönderinin bütün resimleri ve en iyi videosu.
  const bestVideo = vs => (vs || []).filter(v => /mp4/.test(v.content_type || v.type || "mp4") && /^https:/.test(v.url || v.src || "")).sort((a, b) => (b.bitrate || b.width || 0) - (a.bitrate || a.width || 0)).map(v => v.url || v.src)[0] || "";
  function xMedia(list) {
    const pics = list.filter(m => !m.video_info).map(m => m.media_url_https).filter(Boolean), video = list.map(m => bestVideo(m.video_info?.variants)).find(Boolean);
    return { ...(pics.length > 1 && { media: pics }), ...(video && { video }) };
  }
  // X'in resmî gömme hizmetinin (oEmbed) yanıtı.
  function xCard(j) {
    const author = String(j?.author_url || "").match(/^https:\/\/(?:twitter|x)\.com\/(\w+)\/?$/)?.[1];
    if (!author) return { state: "unknown" };
    const text = new DOMParser().parseFromString(j.html || "", "text/html").querySelector("p")?.textContent.trim() || "";
    return { state: "ok", author, name: j.author_name || "", pic: text.match(/pic\.(?:twitter|x)\.com\/\w+/)?.[0] || "", text: text.replace(/\s*pic\.(?:twitter|x)\.com\/\w+/g, "") };
  }
  // X arşivinde görünmeyen tweet'in yazısı yerine konan uyarı. Uyarıysa { why, author }, değilse null.
  function xNote(text) {
    if (!/\{learnmore\}\s*$/.test(text || "")) return null;
    return { why: /suspended|no longer exists/i.test(text) ? "account" : /limits who|protected/i.test(text) ? "private" : /deleted/i.test(text) ? "deleted" : "", author: text.match(/^This post from @(\w+)/i)?.[1] || "" };
  }
  const needsDate = i => i.platform === "youtube" && !i.date && !i.dated && !i.gone && !i.hidden;
  const needsFill = i => i.platform === "x" && !i.author && !i.filled && !i.gone && !i.hidden && !xNote(i.text);
  /* Tweet'in yazısındaki bağlantılar; tweet'in kendi resmini gösteren kısaltma sayılmaz. */
  function linksOf(i) {
    const own = i.pic?.split("/").pop();
    return [...new Set((i.text || "").match(/https?:\/\/[^\s<>"”’…]+/g) || [])].map(u => u.replace(/[).,;:!?'\]]+$/, "")).filter(u => (/^https?:\/\/t\.co\//.test(u) ? /^https?:\/\/t\.co\/\w{10}$/.test(u) && !(own && u.endsWith("/" + own)) : /^https?:\/\/[^/]+\.[^/]+\/./.test(u)));
  }
  const needsLinks = i => i.platform === "x" && !i.links && !i.hidden && (i.text || "").includes("http") && linksOf(i).length > 0;
  // t.co tarayıcılara yönlendirme yerine küçük bir sayfa verir; gidilecek adres içinde yazar.
  const tcoTarget = html => { const u = new DOMParser().parseFromString(html, "text/html"), m = html.match(/http-equiv=["']?refresh["']?[^>]*?url=([^"'>]+)/i)?.[1]; const t = m ? new DOMParser().parseFromString(m, "text/html").documentElement.textContent.trim() : u.title.trim(); return /^https?:\/\//.test(t) ? t : ""; };
  // Bir sayfanın başlığı, sitesinin adı ve kısa özeti. Hata ve doğrulama sayfalarının başlığı alınmaz.
  const NOPAGE = /^(just a moment|attention required|access denied|forbidden|error\b|40[34]\b|50\d\b|not found|page not found|sayfa bulunamad|aradığınız sayfa|before you continue|are you a robot|robot|redirecting|yönlendiril|loading|untitled|home ?page|ana ?sayfa$|log ?in|sign ?in|giriş|one moment|security check|ddos|verify|bir dakika|üzgünüz|this domain|domain|is for sale|suspended|account suspended|index of)|(is for sale|not found|bulunamadı|satılık)[.!]?$|\b404\b/i;
  function pageHead(html, host) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const meta = (...n) => { for (const x of n) { const v = doc.querySelector(`meta[property="${x}"],meta[name="${x}"]`)?.getAttribute("content")?.replace(/\s+/g, " ").trim(); if (v) return v; } return ""; };
    const site = meta("og:site_name").slice(0, 60);
    let t = meta("og:title", "twitter:title") || (doc.querySelector("title")?.textContent || "").replace(/\s+/g, " ").trim();
    // "Haberin başlığı - Site Adı" sonundaki site adı ayrıca yazıldığı için atılır.
    const tail = t.match(/^(.{12,}?)\s+[-–—|»:]\s+([^-–—|»]{2,40})$/), plain = s => s.toLowerCase().replace(/[^\p{L}\d]/gu, "");
    if (tail && (plain(tail[2]) === plain(site) || plain(host).includes(plain(tail[2]).replace(/com(tr)?$/, "")))) t = tail[1];
    if (t.length < 3 || NOPAGE.test(t) || plain(t) === plain(site) || plain(t) === plain(host.replace(/^www\./, ""))) return site ? { s: site } : {};
    const d = meta("og:description", "description", "twitter:description");
    return { t: t.slice(0, 200), ...(site && { s: site }), ...(d && d !== t && { d: d.slice(0, 200) }) };
  }
  // X'in başka sitelere gömülen gönderi verisi. Gönderi yoksa nedenini de söyler.
  function xEmbed(j) {
    if (j?.__typename === "TweetTombstone" || j?.tombstone) {
      const t = JSON.stringify(j);
      if (/age.restricted|sensitive|might not be appropriate/i.test(t)) return { state: "closed" }; // duruyor ama herkese açık değil
      return { state: "gone", why: /suspended|no longer exists/i.test(t) ? "account" : /limits who|protected/i.test(t) ? "private" : /deleted/i.test(t) ? "deleted" : "" };
    }
    if (!j?.id_str) return { state: "unknown" };
    const list = j.mediaDetails || [];
    return { state: "ok", text: entities(j.text || "").replace(/\s*https:\/\/t\.co\/\w+\s*$/, ""), author: j.user?.screen_name || "", name: j.user?.name || "", thumb: list[0]?.media_url_https || "", pics: list.filter(m => !m.video_info).map(m => m.media_url_https).filter(Boolean), video: list.map(m => bestVideo(m.video_info?.variants)).find(Boolean) || bestVideo(j.video?.variants) };
  }
  // YouTube izleme sayfasından açıklama ya da videonun neden açılmadığı.
  function ytPage(html) {
    const at = html.search(/ytInitialPlayerResponse\s*=\s*\{/);
    if (at < 0) return { state: "blocked" };
    const from = html.indexOf("{", at);
    let n = 0, q = false, end = from;
    for (; end < html.length; end++) {
      const c = html[end];
      if (q) { if (c === "\\") end++; else if (c === '"') q = false; } else if (c === '"') q = true; else if (c === "{") n++; else if (c === "}" && !--n) break;
    }
    let j; try { j = JSON.parse(html.slice(from, end + 1)); } catch { return { state: "blocked" }; }
    const st = j.playabilityStatus || {}, t = [st.reason, ...(st.messages || []), JSON.stringify(st.errorScreen || "")].join(" ");
    const m = j.microformat?.playerMicroformatRenderer || {}, date = Date.parse(m.publishDate || html.match(/itemprop="datePublished" content="([^"]+)"/)?.[1]) || 0;
    if (/not a bot/i.test(t)) return date ? { state: "ok", date } : { state: "blocked" };
    if (j.videoDetails?.shortDescription !== undefined) return { state: "ok", title: j.videoDetails.title || "", author: j.videoDetails.author || "", date, topic: m.category || "", desc: j.videoDetails.shortDescription.slice(0, 5000) };
    if (/private/i.test(t)) return { state: "gone", why: "private" };
    if (/terminated|account.{0,40}closed/i.test(t)) return { state: "gone", why: "account" };
    if (st.status === "ERROR") return { state: "gone", why: /removed|copyright|violat/i.test(t) ? "deleted" : "" };
    return { state: "ok", date };
  }
  // Gönderinin kendi sayfasının verisinden videonun adresi.
  function videoIn(body, item) {
    const json = s => { try { return JSON.parse(s.replace(/^for \(;;\);/, "")); } catch { return null; } }, code = item.id.split(":")[1];
    let parts = [json(body)];
    if (!parts[0]) parts = /^\s*</.test(body) ? [...new DOMParser().parseFromString(body, "text/html").querySelectorAll('script[type="application/json"]')].map(s => json(s.textContent)) : body.split("\n").map(json);
    let url = "";
    for (const p of parts) walk(p, o => {
      if (url) return true;
      if (item.platform === "instagram") { if (o.code === code) url = [o, ...(o.carousel_media || [])].map(m => bestVideo(m.video_versions)).find(Boolean) || ""; }
      else if (o.rest_id === code) url = xMedia(o.media_entities2 || (o.legacy?.extended_entities || o.legacy?.entities)?.media || []).video || "";
      return !!url;
    });
    return url;
  }

  const entities = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  // Yanıtlanan gönderinin numarası (alıntılanan gönderinin içine bakılmaz).
  function replyTo(r) {
    let id = "";
    walk(r, (o, k) => {
      if (id || /quoted|retweeted/.test(k)) return true;
      id = o.in_reply_to_status_id_str || o.in_reply_to_tweet_id_str || o.reply_to_results?.rest_id || "";
      return !!id;
    });
    return String(id);
  }
  /* Zincir: gönderiyi yazanın birbirine bağlı kendi gönderileri, baştan sona. */
  function xThread(jsons, item) {
    const all = new Map();
    for (const j of jsons) xTimeline(j, (i, r) => all.set(i.id, { ...i, to: "x:" + replyTo(r) }));
    const me = all.get(item.id);
    if (!me) return [];
    const mine = i => i && i.author === me.author, chain = new Set([me.id]);
    for (let i = all.get(me.to); mine(i) && !chain.has(i.id); i = all.get(i.to)) chain.add(i.id);
    for (let n = -1; n !== chain.size;) { n = chain.size; for (const i of all.values()) if (mine(i) && chain.has(i.to)) chain.add(i.id); }
    return [...chain].map(id => all.get(id)).sort((a, b) => a.date - b.date || (BigInt(a.id.slice(2)) < BigInt(b.id.slice(2)) ? -1 : 1))
      .map(i => ({ id: i.id, text: i.text, ...(i.thumb && { pics: i.media || [i.thumb] }) }));
  }
  function xTimeline(json, seen) {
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
      const all = (n ? r.media_entities2 : (l.extended_entities || l.entities)?.media) || [], media = all[0];
      let text = r.note_tweet?.note_tweet_results?.result?.text || n?.full_text || l.full_text || "";
      for (const e of (n ? r.url_entities : l.entities?.urls) || []) if (e.url && e.expanded_url) text = text.split(e.url).join(e.expanded_url);
      out.push(xItem(r.rest_id, {
        text: entities(text.replace(/\s*https:\/\/t\.co\/\w+\s*$/, "")), rich: true,
        author, authorName: u.core?.name || u.legacy?.name || "",
        date: n?.created_at_ms || Date.parse(l.created_at) || xDate(r.rest_id), thumb: media?.media_url_https || "",
        ...xMedia(all),
        kind: media ? (media.type === "photo" ? "photo" : "video") : "text",
        ...((l.self_thread || r.self_thread) && { chain: true }),
      }));
      seen?.(out[out.length - 1], r);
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
    let post = null;
    try { post = JSON.parse(JSON.parse(html.match(/"contextJSON":("(?:[^"\\]|\\.)*")/)[1])).gql_data.shortcode_media; } catch { /* veri her sayfada bulunmaz */ }
    text ||= post?.edge_media_to_caption?.edges?.[0]?.node?.text || "";
    const img = doc.querySelector(".EmbeddedMediaImage"), thumb = img?.getAttribute("src") || "";
    const nodes = post ? [post, ...(post.edge_sidecar_to_children?.edges || []).map(e => e.node)] : [];
    const best = (img?.getAttribute("srcset") || "").split(/,\s+(?=https)/).map(x => x.trim().split(/\s+/)).filter(x => x[0]).sort((a, b) => parseInt(b[1]) - parseInt(a[1]))[0]?.[0];
    const pics = [...new Set((nodes.length > 1 ? nodes.slice(1) : nodes).map(n => n.display_url).filter(Boolean))], type = html.match(/data-media-type="Graph(\w+)"/)?.[1] || post?.__typename || "";
    return { state: "ok", author, text, thumb, pics: pics.length ? pics : [best || thumb].filter(Boolean), video: nodes.map(n => n.video_url).find(Boolean) || "",
      kind: /Video/.test(type) || post?.is_video ? "video" : /Sidecar/.test(type) ? "album" : /Image/.test(type) ? "photo" : "" };
  }
  /* Reddit gönderileri ve yorumları. "Hesap" olarak topluluk yazılır: konuyu en iyi o anlatır. */
  const rdSub = s => (/^u_/i.test(s) ? "u/" + s.slice(2) : "r/" + s);
  const rdItem = (id, e) => ({ id: "reddit:" + id, platform: "reddit", url: "https://www.reddit.com/comments/" + id.replace(/^t3_/, "") + "/", ...e });
  const rdBody = s => (/^\[(removed|deleted)[^\]]*\]$/i.test((s || "").trim()) ? "" : (s || "").trim());
  const web = u => (/^https?:\/\//.test(u || "") ? u : "");
  function rdThing(c) {
    const d = c?.data;
    if (!d?.id || !d.permalink || !/^t[13]$/.test(c.kind)) return null;
    const base = { url: "https://www.reddit.com" + d.permalink, author: rdSub(d.subreddit || "reddit"), date: (d.created_utc || 0) * 1000, rich: true };
    if (c.kind === "t1") return rdItem("t1_" + d.id, { ...base, kind: "text", thumb: "", text: [d.link_title && "Yorum: " + d.link_title, rdBody(d.body)].filter(Boolean).join("\n\n") });
    // Başka topluluktan aktarılan gönderinin resmi asıl gönderide durur.
    const from = d.crosspost_parent_list?.[0] || d, pv = from.preview?.images?.[0];
    const best = list => list?.find(x => (x.width || x.x) >= 600) || list?.at(-1);
    const album = (from.gallery_data?.items || []).map(g => from.media_metadata?.[g.media_id]).filter(m => m?.status === "valid");
    const media = album.map(m => web(m.s?.u) || web(best(m.p)?.u)).filter(Boolean);
    const thumb = web(best(album[0]?.p)?.u) || media[0] || web(best(pv?.resolutions)?.url) || web(pv?.source?.url) || web(from.thumbnail);
    const video = !!from.is_video || /video/.test(from.post_hint || ""), photo = !!album.length || from.post_hint === "image";
    const link = !d.is_self && !video && !photo && !/(^|\.)(reddit\.com|redd\.it)$/.test(d.domain || "") ? web(d.url) : "";
    if (photo && !media.length && web(from.url)) media.push(from.url);
    return rdItem("t3_" + d.id, { ...base, text: [d.title, rdBody(d.selftext), link].filter(Boolean).join("\n\n"), thumb, kind: video ? "video" : photo ? "photo" : "text", ...(media.length && { media }) });
  }
  const rdList = j => (j?.data?.children || []).map(rdThing).filter(Boolean);
  // Reddit'ten indirilen dosyada yalnızca numara ve adres vardır; yazısı sonradan alınır.
  const rdNeeds = i => i.platform === "reddit" && !i.rich && !i.looked && !i.hidden && /^reddit:t[13]_/.test(i.id);

  const needsDetail = i => i.platform === "instagram" && !i.hidden && !i.rich && !i.detail;

  return { igEmbed, xThread, xEmbed, xCard, xNote, needsFill, needsDate, linksOf, needsLinks, tcoTarget, pageHead, ytPage, videoIn, needsDetail, igItem, igCode, igDate, igPkFromImage, igSaved, igLiked, xTimeline, xItem, xDate, ytItem, ytLists, rdItem, rdSub, rdList, rdNeeds, walk };
})();
