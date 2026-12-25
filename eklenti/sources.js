"use strict";
// Taranabilecek sayfalar. "needs" alanı, adresi kurmak için gereken kullanıcı adını belirtir.
const SOURCES = [
  { key: "ig-saved", platform: "instagram", list: "saved", label: "Kaydedilenler", needs: "igUser",
    url: s => `https://www.instagram.com/${s.igUser}/saved/all-posts/`, path: "^/[^/]+/saved/" },
  { key: "ig-liked", platform: "instagram", list: "liked", label: "Beğeniler",
    url: () => "https://www.instagram.com/your_activity/interactions/likes/", path: "^/your_activity/interactions/likes" },
  { key: "x-liked", platform: "x", list: "liked", label: "Beğeniler",
    url: () => "https://x.com/i/history/likes", path: "^/i/history/likes" },
  { key: "x-saved", platform: "x", list: "saved", label: "Yer işaretleri",
    url: () => "https://x.com/i/bookmarks", path: "^/i/(bookmarks|history/bookmarks|history/?$)" },
  { key: "yt-liked", platform: "youtube", list: "liked", label: "Beğenilen videolar", playlist: "LL",
    url: () => "https://www.youtube.com/playlist?list=LL", path: "^/playlist" },
  { key: "yt-saved", platform: "youtube", list: "saved", label: "Daha sonra izle", playlist: "WL",
    url: () => "https://www.youtube.com/playlist?list=WL", path: "^/playlist" },
  // Kullanıcının kendi oynatma listelerini bulur; bulunan her liste ayrı bir kaynak olur.
  { key: "yt-lists", platform: "youtube", list: "saved", label: "Oynatma listelerim", finder: true,
    url: () => "https://www.youtube.com/feed/playlists", path: "^/feed/" },
  { key: "rd-saved", platform: "reddit", list: "saved", label: "Kaydedilenler",
    url: () => "https://www.reddit.com/user/me/saved/", path: "^/(user|u)/[^/]+/saved" },
  { key: "rd-liked", platform: "reddit", list: "liked", label: "Yukarı oy verdiklerin",
    url: () => "https://www.reddit.com/user/me/upvoted/", path: "^/(user|u)/[^/]+/upvoted" },
];

// Bulunan ya da elle eklenen YouTube oynatma listeleri de birer kaynaktır. "by": başka kanalın listesi.
function allSources(settings) {
  return SOURCES.concat((settings.playlists || []).map(p => ({
    key: "yt-pl-" + p.id, platform: "youtube", list: "saved", label: p.name, playlist: p.id, by: p.by || "",
    url: () => "https://www.youtube.com/playlist?list=" + encodeURIComponent(p.id), path: "^/playlist",
  })));
}
