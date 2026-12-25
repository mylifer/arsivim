// Eklentiyi Mozilla'ya imzalatır ve yayin/ klasörüne imzalı dosyayla güncelleme bilgisini koyar.
// AMO_KEY ve AMO_SECRET, GitHub'daki gizli ayarlardan gelir.
import { createHmac, createHash, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, rmSync, appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const { AMO_KEY, AMO_SECRET, GITHUB_REPOSITORY, GITHUB_OUTPUT, AMO_BASE = "https://addons.mozilla.org", WAIT_MINUTES = "30", POLL_SECONDS = "15" } = process.env;
if (!AMO_KEY || !AMO_SECRET) {
  console.log(`::warning::${[!AMO_KEY && "AMO_KEY", !AMO_SECRET && "AMO_SECRET"].filter(Boolean).join(" ve ")} eksik. GitHub'da Settings > Secrets and variables > Actions altına eklenmeli.`);
  process.exit(0);
}
const { version, browser_specific_settings: { gecko } } = JSON.parse(readFileSync("eklenti/manifest.json", "utf8"));
const sleep = () => new Promise(ok => setTimeout(ok, POLL_SECONDS * 1000));
function fail(msg) { console.log("::error::" + msg.replace(/\s+/g, " ")); process.exit(1); }

function auth() {
  const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url"), now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ iss: AMO_KEY, jti: randomUUID(), iat: now, exp: now + 120 });
  return "JWT " + head + "." + createHmac("sha256", AMO_SECRET).update(head).digest("base64url");
}
async function api(method, path, body) {
  const json = body && !(body instanceof FormData);
  const r = await fetch(`${AMO_BASE}/api/v5/addons/${path}`, {
    method, headers: { Authorization: auth(), ...(json && { "Content-Type": "application/json" }) }, body: json ? JSON.stringify(body) : body,
  });
  if (r.status === 404 && method === "GET") return null;
  const text = await r.text();
  if (r.status === 401 || r.status === 403) fail(`Mozilla anahtarı kabul etmedi (${r.status}): ${text.slice(0, 300)}`);
  if (!r.ok) fail(`Mozilla isteği geri çevirdi (${r.status}): ${text.slice(0, 1500)}`);
  return JSON.parse(text);
}

const versionPath = `addon/${encodeURIComponent(gecko.id)}/versions/v${version}/`;
const deadline = Date.now() + WAIT_MINUTES * 60000;
let sent = await api("GET", versionPath);
if (!sent) {
  rmSync("eklenti.zip", { force: true });
  execFileSync("zip", ["-qr", "../eklenti.zip", ".", "-x", ".*"], { cwd: "eklenti" });
  const form = new FormData();
  form.set("channel", "unlisted");
  form.set("upload", new Blob([readFileSync("eklenti.zip")]), "eklenti.zip");
  let up = await api("POST", "upload/", form);
  while (!up.processed) {
    if (Date.now() > deadline) fail("Mozilla'nın denetimi bitmedi. Daha sonra yeniden çalıştır.");
    await sleep();
    up = await api("GET", `upload/${up.uuid}/`);
  }
  if (!up.valid) fail("Denetimden geçmedi: " + JSON.stringify((up.validation?.messages || []).filter(m => m.type === "error").map(m => m.message)));
  // Arayüz derlenmiş olduğu için Mozilla kaynak kodunu da ister; kaynak yalnızca form olarak gönderilebilir.
  rmSync("kaynak.zip", { force: true });
  execFileSync("zip", ["-qr", "kaynak.zip", "arayuz", "eklenti", "-x", "arayuz/node_modules/*", "eklenti/ui/*"]);
  const ver = new FormData();
  ver.set("upload", up.uuid);
  ver.set("source", new Blob([readFileSync("kaynak.zip")]), "kaynak.zip");
  ver.set("approval_notes", "Personal add-on for a single user. It reads the user's own liked/saved lists on Instagram, X, YouTube and Reddit while the user scans them, and stores the posts locally in IndexedDB. The archive is never sent to any server. If the user turns it on, the add-on asks each platform (Instagram embed page, YouTube and X oEmbed, without cookies) whether a saved post still exists. The map is drawn from bundled data (ui/harita, built by arayuz/harita/veri.mjs) and place names are matched locally; by default there are no map tiles or geocoding requests. Only if the user presses the button Sokakları aç (optional host permissions plus the optional websiteContent data permission), short place strings found in post texts (street, building or address plus city, never the post itself) are looked up at OpenStreetMap Nominatim without cookies, one at a time, slower than 1 per second and cached (finder.js), and street map tiles, fonts and styles are loaded from tiles.openfreemap.org by the bundled, unmodified maplibre-gl 6 (ui/harita/maplibre-gl.mjs and its worker, copied from the npm package by vite.config.ts); all code is bundled, only map data is remote. Categorisation learns from the user's own sorted posts with a small linear model trained and stored locally (categories.js); this training data never leaves the browser. Optional media saving (saver.js) downloads pictures/videos of the user's own saved posts without cookies into IndexedDB, only after the user turns it on or clicks; if no public address exists, the post itself is opened once in a background tab. Optional completion (filler.js) looks up the account names of old liked posts through the official X oEmbed endpoint by post number, slowly, without cookies, only after the user turns it on. Old liked posts imported from the X data archive have no picture address. Only after the user presses X’ten göster or Resimleri getir (optional host permissions), the post the user opens, and the picture-less old posts currently visible on the user's screen in the list (one at a time, never off-screen ones, paused when X does not answer), are loaded in the official X embed iframe (platform.twitter.com/embed/Tweet.html, dnt=true); no remote script runs in the extension page. The response that iframe receives is read with filterResponseData, only when the top frame is the add-on page, to store the picture of that post locally (saver.js). Reddit is optional (optional host permissions, requested when the user presses Al on a Reddit row): in the scan tab the content script requests the signed-in user's own saved and upvoted lists as JSON from www.reddit.com (same site, user's session, about one request per 1.5 seconds, pauses on 429) and stores them locally; preview pictures come from redd.it. The context menu item reads the current page (activeTab) only when the user picks it. Optional local text recognition of saved pictures uses bundled Tesseract.js 7.0.0 (npm, unmodified, copied to ui/okuma by arayuz/okuma.mjs); nothing is downloaded or uploaded. Only eklenti/ui is built (React, Tailwind CSS, shadcn/ui): run `npm ci && npm run build` in arayuz/ with Node 22; output goes to eklenti/ui. All other files are the source as is.");
  await api("POST", `addon/${encodeURIComponent(gecko.id)}/versions/`, ver);
  console.log(`${version} imza için gönderildi.`);
}
// İmza çoğunlukla dakikalar içinde gelir; Mozilla elle incelemeye alırsa günlük çalışma sonra devralır.
while (true) {
  sent = await api("GET", versionPath);
  const status = sent?.file?.status;
  if (status === "public") break;
  if (status === "disabled") fail("Mozilla bu sürümü reddetti. Ayrıntı e-postanda ve " + sent.edit_url + " adresinde.");
  if (Date.now() > deadline) { console.log("::warning::Mozilla henüz imzalamadı. Yarınki çalışma kendiliğinden yeniden bakacak."); process.exit(0); }
  await sleep();
}
const file = await fetch(sent.file.url, { headers: { Authorization: auth() } });
if (!file.ok) fail("İmzalı dosya indirilemedi: " + file.status);
const xpi = Buffer.from(await file.arrayBuffer());
const hash = "sha256:" + createHash("sha256").update(xpi).digest("hex");
if (sent.file.hash?.startsWith("sha256:") && sent.file.hash !== hash) fail("İnen dosya Mozilla'nın bildirdiğiyle aynı değil.");
mkdirSync("yayin", { recursive: true });
writeFileSync("yayin/arsivim.xpi", xpi);
writeFileSync("yayin/updates.json", JSON.stringify({ addons: { [gecko.id]: { updates: [{
  version, update_hash: hash,
  update_link: `https://github.com/${GITHUB_REPOSITORY}/releases/download/v${version}/arsivim.xpi`,
  applications: { gecko: { strict_min_version: gecko.strict_min_version } },
}] } } }, null, 2));
if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, "hazir=1\n");
console.log(`${version} imzalandı.`);
