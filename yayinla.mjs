// Eklentiyi Mozilla'ya imzalatır ve yayin/ klasörüne imzalı dosyayla güncelleme bilgisini koyar.
// AMO_KEY ve AMO_SECRET, GitHub'daki gizli ayarlardan gelir.
import { createHmac, createHash, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, rmSync, appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

// Mozilla'nın denetçisine not. En çok 3.000 karakter olabilir, uzunu geri çevrilir.
const NOTE = [
  "Personal add-on. It reads the user's own liked/saved lists on Instagram, X, YouTube and Reddit during a scan into IndexedDB. The archive leaves the computer only through the Google Drive option below. All code is bundled.",
  "Everything below is off until the user turns it on, uses optional permissions and sends no cookies unless stated.",
  "Version check: hourly GET of this repository's latest release at api.github.com.",
  "Google Drive sync (cloud.js, bulut.js): after Bağlan (websiteContent data permission) and a Google sign-in through identity.launchWebAuthFlow with only the drive.file scope, posts, settings and saved media are synced to the user's own Drive folder. No other server is involved.",
  "Checking (Instagram embed page, YouTube/X oEmbed): does a saved post still exist.",
  "Map: drawn from bundled data (arayuz/harita/veri.mjs), places matched locally. After Sokakları aç (websiteContent data permission), short place strings from posts (street plus city) are looked up at Nominatim, under 1 per second (finder.js); tiles come from tiles.openfreemap.org via unmodified maplibre-gl 6 (ui/harita).",
  "Categories: a small model trained locally (categories.js).",
  "Media saving (saver.js): pictures/videos of the user's saved posts into IndexedDB; without a public address the post is opened once in a background tab. Play button: X/Instagram videos stream in a video element; YouTube plays in its embed iframe, where webRequest adds the Referer YouTube requires, only for the add-on's own frame.",
  "Account names (filler.js): old likes are looked up by number at the X oEmbed endpoint. YouTube dates (dater.js): the public page of each saved video is read for its date.",
  "Old X pictures (X’ten göster, Resimleri getir): posts visible on screen load one at a time in the official X embed iframe (platform.twitter.com/embed/Tweet.html, dnt=true). The iframe response is read with filterResponseData, only when the top frame is the add-on page, to store that picture locally.",
  "Link titles (linker.js, optional all-sites permission): links in saved tweets are resolved via t.co and the start of the linked page is fetched for its title and description text; nothing is executed.",
  "Reddit (after Al on a Reddit row): in the scan tab the user's own saved and upvoted lists are requested as JSON with the user's session.",
  "Search by meaning (mind.js, anlam.js) and picture recognition (eyes.js, gorme.js), each after the user turns it on: a fixed revision of a MiniLM / SigLIP2 ONNX model (data only, SHA-256 checked) is downloaded once from huggingface.co. Inference is local, in workers with the bundled, unmodified onnxruntime-web 1.31.1 and @huggingface/tokenizers 0.2.0 (npm, arayuz/anlam.mjs); no post, picture or query is sent.",
  "Context menu item: reads the current page (activeTab). Picture text: bundled Tesseract.js 7.0.0 (npm, unmodified), local.",
  "Build: only eklenti/ui is built (React, Tailwind CSS, shadcn/ui): `npm ci && npm run build` in arayuz/, Node 22. All other files are source.",
].join("\n");
// Mozilla satır sonlarını iki karakter sayar.
const noteSize = NOTE.replace(/\n/g, "\r\n").length;
if (noteSize > 3000) throw new Error(`Denetçi notu çok uzun: ${noteSize}`);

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
  // Arka plan dosyaları aynı alanı paylaşır: iki dosyada aynı ad varsa biri sessizce hiç çalışmaz. Gönderilmeden yakalanır.
  const { background } = JSON.parse(readFileSync("eklenti/manifest.json", "utf8"));
  execFileSync("node", ["--check", "-"], { input: background.scripts.map(f => readFileSync("eklenti/" + f, "utf8")).join("\n;\n") });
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
  ver.set("approval_notes", NOTE);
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
