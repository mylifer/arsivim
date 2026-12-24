"use strict";
/* Haritadaki tam yerler. Arayüz, yazılarda geçen sokak, yapı ve adresleri ayıklayıp buraya sıraya koyar; burada her biri
   OpenStreetMap'in açık adres hizmetine (Nominatim) çerezsiz sorulur. Yalnızca adres yazısı gider ("Rumeli Caddesi, İstanbul"),
   gönderinin kendisi ya da kime ait olduğu gitmez. Hizmetin kuralları (https://operations.osmfoundation.org/policies/nominatim/):
   saniyede birden az istek, tek sıra, yanıtlar saklanır ve bir daha sorulmaz; ilk toplu aramadan sonra gelen birkaç yer
   dakikada dörtten seyrek sorulur; hizmet engellerse (403) sormak bırakılır. */
const SPOT = { gap: 1300, few: 30, calm: 16000, rest: 10 * 60e3, longest: 2 * HOUR, save: 20 };
const SPOT_HOSTS = ["https://nominatim.openstreetmap.org/*"];
const spotState = { on: false, pace: SPOT.gap + 300, left: 0, until: 0, error: "" };
const tellSpot = fresh => browser.runtime.sendMessage({ type: "spot", state: spotState, fresh: !!fresh }).catch(() => {});
const SPOT_NAMES = ["name", "name:tr", "name:en", "name:de", "name:fr", "alt_name", "old_name", "short_name", "official_name", "loc_name", "int_name"];
let spotLast = 0, spotLine = Promise.resolve();
// Bütün istekler tek sıradan geçer: elle arama da otomatik arama da aynı hız sınırına uyar.
const askSpot = q => (spotLine = spotLine.catch(() => {}).then(async () => {
  await new Promise(ok => setTimeout(ok, Math.max(0, spotLast + SPOT.gap - Date.now())));
  spotLast = Date.now();
  const r = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&namedetails=1&accept-language=tr&limit=10&q=" + encodeURIComponent(q),
    { credentials: "omit", headers: { "User-Agent": "firefox-map-addon/1.0" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return (await r.json()).map(f => ({
    lat: +f.lat, lon: +f.lon, category: f.category, type: f.type, addresstype: f.addresstype, importance: f.importance, name: f.name || "", address: f.address,
    namedetails: Object.fromEntries(SPOT_NAMES.filter(k => f.namedetails?.[k] && f.namedetails[k] !== f.name).map(k => [k, f.namedetails[k]])),
  }));
}));
let finding = false, wakeSpot = null;
async function findSpots() {
  if (finding) return;
  finding = true;
  let rest = SPOT.rest, fails = 0, dirty = 0, calm = true, pace = SPOT.gap + 300;
  const got = (await DB.get("meta", "spotGot")) || {};
  const keep = async () => { if (dirty) { dirty = 0; await DB.put("meta", "spotGot", got); tellSpot(true); } };
  try {
    while ((await settingsNow()).mapOn && (await mayUse({ origins: SPOT_HOSTS }))) {
      // Her soru, sırayla denenecek yazılardır; yanıt veren ilk yazıda durulur.
      const next = qs => { for (const q of qs) { if (!got[q]) return q; if (got[q].length) return ""; } return ""; };
      const queue = ((await DB.get("meta", "spotAsk")) || []).filter(next);
      Object.assign(spotState, { on: true, left: queue.length, until: 0, error: "" });
      if (!queue.length) break;
      if (queue.length > SPOT.few) calm = false;
      spotState.pace = calm ? SPOT.calm + 1000 : pace;
      tellSpot();
      const q = next(queue[0]);
      const t0 = Date.now();
      try { got[q] = await askSpot(q); pace = pace * 0.8 + (Date.now() - t0) * 0.2; fails = 0; rest = SPOT.rest; if (++dirty >= (calm ? 1 : SPOT.save)) await keep(); if (calm && queue.length > 1) await new Promise(ok => setTimeout(ok, SPOT.calm)); }
      catch (e) {
        if (/HTTP 403/.test(e.message)) { spotState.error = "kapali"; break; }
        if (++fails < 3) continue;
        await keep();
        spotState.until = Date.now() + rest;
        tellSpot();
        await new Promise(ok => { const t = setTimeout(ok, rest); wakeSpot = () => { clearTimeout(t); ok(); }; });
        rest = Math.min(SPOT.longest, rest * 2); fails = 0;
      }
    }
    await keep();
  } catch (e) { console.error(e); spotState.error = String(e.message || e); }
  finding = false;
  Object.assign(spotState, { on: false, until: 0 });
  tellSpot(true);
}
async function wantSpots(list, now) {
  await DB.put("meta", "spotAsk", list);
  if (!finding) findSpots(); else if (now) wakeSpot?.(); // elle yeniden açılınca ara beklenmez
}
setTimeout(findSpots, 25000);
