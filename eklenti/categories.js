"use strict";
// Hazır kategoriler ve anahtar kelimeleri. Kullanıcı hepsini arayüzden değiştirebilir.
const DEFAULT_CATEGORIES = [
  ["yemek", "Yemek ve tarif", "tarif, yemek, yemeğ, mutfak, kahvaltı, tatlı tarif, çorba, salata, kurabiye, börek, makarna, fırında, malzemeler, lezzet, restoran, kahve, recipe, cooking, baking, delicious, restaurant, dessert, breakfast, dinner, foodie, chef, şef"],
  ["yazilim", "Yazılım ve teknoloji", "yazılım, kodlama, programlama, geliştirici, teknoloji, bilgisayar, telefon, uygulama, javascript, python, github, developer, programming, coding, software, frontend, backend, startup, android, iphone, linux, tech, gadget, web sitesi, open source"],
  ["yapayzeka", "Yapay zekâ", "yapay zeka, chatgpt, openai, claude, gemini, midjourney, prompt, prompts, machine learning, llm, ai, artificial intelligence, stable diffusion, anthropic"],
  ["tasarim", "Tasarım ve sanat", "tasarım, sanat, çizim, illüstrasyon, grafik, tipografi, logo, sergi, ressam, heykel, figma, design, designer, illustration, typography, branding, artwork, artist, drawing, painting, poster, fotoğrafçı, photography, animasyon, animation"],
  ["muzik", "Müzik", "müzik, şarkı, konser, albüm, gitar, piyano, beste, akustik, klip, official video, official audio, lyrics, remix, music, song, concert, album, guitar, playlist, spotify, live session, feat, ft"],
  ["film", "Film ve dizi", "film, dizi, sinema, yönetmen, fragman, netflix, oyuncu, sahne, belgesel, movie, cinema, trailer, series, episode, documentary, imdb, anime"],
  ["spor", "Spor ve sağlık", "spor, antrenman, egzersiz, fitness, futbol, basketbol, voleybol, maç, gol, koşu, yoga, pilates, sağlık, diyet, beslenme, kilo, protein, workout, exercise, football, health, training, stretching, gym"],
  ["seyahat", "Seyahat", "seyahat, gezi, gezilecek, tatil, rota, otel, uçak bileti, kamp, plaj, müze, turist, vize, travel, trip, vacation, hotel, itinerary, places to visit, destination, camping, hidden gem, backpacking"],
  ["moda", "Moda ve güzellik", "moda, kombin, elbise, ayakkabı, makyaj, cilt bakım, saç, kuaför, parfüm, güzellik, fashion, outfit, makeup, skincare, hairstyle, beauty, sneaker"],
  ["ev", "Ev ve dekorasyon", "dekorasyon, mobilya, ev dekor, bahçe, bitki, iç mimar, mimari, kendin yap, tamir, temizlik, interior, home decor, furniture, garden, architecture, plants, diy, handmade, el yapımı, örgü"],
  ["bilim", "Bilim ve eğitim", "bilim, uzay, fizik, kimya, biyoloji, matematik, psikoloji, felsefe, eğitim, ders, üniversite, sınav, ingilizce, kitap, science, space, physics, history, psychology, philosophy, university, education, learn, lecture, book, explained"],
  ["is", "Ekonomi ve iş", "ekonomi, borsa, yatırım, dolar, enflasyon, girişim, pazarlama, satış, kariyer, maaş, iş ilanı, para kazan, marketing, business, finance, investing, entrepreneur, career, economy, sales, seo, freelance, bitcoin, kripto, crypto"],
  ["haber", "Haber ve gündem", "haber, son dakika, gündem, seçim, meclis, bakan, belediye, açıklama yaptı, deprem, siyaset, news, breaking, election, politics, government"],
  ["mizah", "Mizah", "komik, mizah, caps, şaka, gülmek, güldüm, meme, memes, funny, comedy, joke, lol, stand up, parodi, humor"],
  ["oyun", "Oyun", "oyun, gameplay, gaming, gamer, playstation, xbox, nintendo, steam, minecraft, valorant, league of legends, walkthrough, speedrun, twitch"],
  ["hayvan", "Hayvanlar", "kedi, köpek, hayvan, yavru, kuş, cat, cats, kitten, dog, dogs, puppy, animal, wildlife, pets"],
].map(([id, name, kw]) => ({ id, name, keywords: kw.split(", ") }));
const PLACES = {
  id: "mekan", name: "Tarihi yerler ve olay mekânları", first: true,
  keywords: ("tarihi yer, tarihi mekan, tarihi bina, tarihi yapı, tarihi eser, tarihi ev, tarihi konak, tarihi köşk, tarihi hamam, tarihi cami, tarihi kilise, tarihi çeşme, " +
    "çekildiği yer, çekildiği mekan, çekildiği ev, çekildiği sokak, çekildiği bina, çekildiği konak, çekildiği köşk, filmin çekildiği, filmlerin çekildiği, sahnenin çekildiği, filmde kullanılan, filmdeki ev, filmdeki mekan, filmin mekan, film mekan, mekanı yeşilçam, mekan ı yeşilçam, yeşilçam mekan, neredeçekildi, nerdeçekildi, nerede çekildi, nerede çekilmiş, film location, filming location, movie location, " +
    "then and now, then vs now, vs today, exact spot, exact location, crash site, crime scene, where it happened, dün bugün, dünü ve bugünü, günümüzdeki hali, bugünkü hali, aynı açıdan, hemen hemen aynı, " +
    "nerede öldü, nerede kaza, nerede trafik, nerede yaşandı, nerede vuruldu, kaza yaptığı yer, yaşandığı yer, gerçekleştiği yer, işlendiği yer, öldürüldüğü yer, öldürüldüğü sokak, vurulduğu yer, vurulduğu sokak, " +
    "yaşadığı ev, yaşadığı bina, yaşadığı apartman, oturduğu ev, oturduğu apartman, doğduğu ev, bu evde yaşadı, bu binada yaşadı, bu apartmanda yaşadı, uzun yıllar yaşadı, uzun yıllar yaşadığı, bulunduğu bina, bu binada, bu apartmanda, " +
    "antik kent, ören yeri, kaya mezar, ancient city, ancient ruins, roman empire, historic site, historic place, historical place, historic building, world heritage, dünya mirası, " +
    "arkeoloji, archaeology, archeology, kalıntı, harabe, höyük, kervansaray, medrese, manastır, sarnıç, tapınak, surları, osmanlı, ottoman, bizans, byzantine, selçuklu, hitit, unesco, castle, fortress, ruins, landmark, suikast, assassination").split(", "),
};
DEFAULT_CATEGORIES.unshift(PLACES);

const Cat = (() => {
  // Büyük/küçük harf ve Türkçe karakter farkını ortadan kaldırır: "Şarkı" = "sarki"
  const norm = s => s.toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  // Kelimeler ek alabildiği için 4 harf ve üzeri kelimeler baştan eşleşir: "tarif" -> "tarifleri".
  function compile(categories) {
    const prefix = new Map(), exact = new Map(), phrases = [];
    const add = (m, k, c) => m.has(k) ? m.get(k).push(c) : m.set(k, [c]);
    for (const c of categories) for (const raw of c.keywords) {
      const k = norm(raw);
      if (!k) continue;
      if (k.includes(" ")) phrases.push([" " + k, c.id, raw]);
      else add(k.length >= 4 ? prefix : exact, k, { id: c.id, raw });
    }
    return { prefix, exact, phrases, order: categories.map(c => c.id), first: new Set(categories.filter(c => c.first).map(c => c.id)) };
  }
  // Dönüş: { cat, words, sure }. Bir kategori ötekilerden en az iki puan öndeyse tahmin güvenilirdir
  // (elle düzeltilmiş gönderilerde ölçüldü: önde olunca %93, kıl payı olunca %59 doğru).
  function guess(rules, item) {
    const text = " " + norm(`${item.text || ""} ${item.authorName || ""}`.replace(/https?:\/\/\S+/g, " ")) + " ";
    const hits = new Map(); // kategori -> eşleşen farklı kelimeler
    const hit = (id, raw, w) => { if (!hits.has(id)) hits.set(id, new Map()); hits.get(id).set(raw, w); };
    for (const w of new Set(text.split(" "))) {
      for (const c of rules.exact.get(w) || []) hit(c.id, c.raw, 1);
      for (let n = 4; n <= w.length; n++) for (const c of rules.prefix.get(w.slice(0, n)) || []) hit(c.id, c.raw, 1);
    }
    for (const [k, id, raw] of rules.phrases) if (text.includes(k)) hit(id, raw, 2);
    let cat = null, top = 0, second = 0;
    // "first" kategorilerin kelimeleri çok özeldir ("çekildiği yer" gibi): iki puan, genel kelimelerin önüne geçer.
    for (const c of rules.first) {
      const words = hits.get(c), score = [...(words?.values() || [])].reduce((a, b) => a + b, 0);
      if (score >= 2) return { cat: c, words: [...words.keys()], sure: true };
    }
    for (const c of rules.order) {
      const score = [...(hits.get(c)?.values() || [])].reduce((a, b) => a + b, 0);
      if (score > top) { second = top; cat = c; top = score; } else if (score > second) second = score;
    }
    return { cat, words: cat ? [...hits.get(cat).keys()] : [], sure: top - second >= 2 };
  }
  const authorKey = i => i.author ? i.platform + ":" + i.author.toLowerCase() : "";

  // Her gönderiye kategorisini (cat) ve nedenini (why) yazar. Öncelik: elle seçilen > hesap kuralı >
  // net kelime tahmini > hesabın diğer gönderileri. Hiçbiri yoksa cat boş kalır, tahmin maybe alanına yazılır.
  function classify(settings, items, cache = new Map()) {
    const rules = compile(settings.categories), known = new Set(rules.order), byAuthor = new Map();
    const out = items.map(i => {
      const key = authorKey(i), rule = settings.authorRules[key];
      if (i.manualCat) return { ...i, cat: known.has(i.manualCat) ? i.manualCat : null, why: "elle", words: [], maybe: null };
      if (known.has(rule)) return { ...i, cat: rule, why: "hesap", words: [], maybe: null };
      const sig = (i.text || "").length + "|" + (i.authorName || "");
      let g = cache.get(i.id);
      if (g?.sig !== sig) cache.set(i.id, g = { ...guess(rules, i), sig });
      if (g.sure && key) {
        if (!byAuthor.has(key)) byAuthor.set(key, new Map());
        byAuthor.get(key).set(g.cat, (byAuthor.get(key).get(g.cat) || 0) + 1);
      }
      return { ...i, cat: g.sure ? g.cat : null, why: g.sure ? "kelime" : "", words: g.words, maybe: g.sure ? null : g.cat };
    });
    const usual = new Map();
    for (const [k, m] of byAuthor) {
      const [cat, n] = [...m].sort((a, b) => b[1] - a[1])[0];
      if (n >= 2 && n >= 0.6 * [...m.values()].reduce((a, b) => a + b, 0)) usual.set(k, cat);
    }
    for (const i of out) if (!i.cat && !i.manualCat && usual.has(authorKey(i))) { i.cat = usual.get(authorKey(i)); i.why = "benzer"; i.maybe = null; }
    return out;
  }
  // Sonradan eklenen kategori, var olan arşive bir kez katılır. Kullanıcı silerse geri gelmez.
  // Gönderilerinin çoğu bu kategoriye uyan hesapların kuralı da ona çevrilir. Elle seçilenlere dokunulmaz.
  function addNew(settings, items) {
    if (settings.added?.includes(PLACES.id)) return null;
    const out = { ...settings, added: [...(settings.added || []), PLACES.id], authorRules: { ...settings.authorRules } };
    if (!settings.categories.some(c => c.id === PLACES.id)) out.categories = [PLACES, ...settings.categories];
    const rules = compile([PLACES]), seen = new Map();
    for (const i of items) {
      const k = authorKey(i);
      if (!k || !out.authorRules[k]) continue;
      const n = seen.get(k) || [0, 0];
      seen.set(k, [n[0] + 1, n[1] + guess(rules, i).sure]);
    }
    for (const [k, [all, hits]] of seen) if (hits === all || (hits >= 2 && hits / all >= 0.4)) out.authorRules[k] = PLACES.id;
    return out;
  }
  return { norm, compile, guess, classify, addNew, authorKey };
})();
