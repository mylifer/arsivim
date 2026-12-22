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
      if (k.includes(" ")) phrases.push([" " + k, c.id]);
      else add(k.length >= 4 ? prefix : exact, k, c.id);
    }
    return { prefix, exact, phrases, order: categories.map(c => c.id) };
  }
  function guess(rules, item) {
    const text = " " + norm(`${item.text || ""} ${item.authorName || ""}`.replace(/https?:\/\/\S+/g, " ")) + " ";
    const hits = new Map(); // kategori -> eşleşen farklı kelimeler
    const hit = (cs, k, w) => { for (const c of cs) { if (!hits.has(c)) hits.set(c, new Map()); hits.get(c).set(k, w); } };
    for (const w of new Set(text.split(" "))) {
      if (rules.exact.has(w)) hit(rules.exact.get(w), w, 1);
      for (let n = 4; n <= w.length; n++) { const k = w.slice(0, n); if (rules.prefix.has(k)) hit(rules.prefix.get(k), k, 1); }
    }
    for (const [k, c] of rules.phrases) if (text.includes(k)) hit([c], k, 2);
    let best = null, top = 0;
    for (const c of rules.order) {
      const score = [...(hits.get(c)?.values() || [])].reduce((a, b) => a + b, 0);
      if (score > top) { best = c; top = score; }
    }
    return best;
  }
  const authorKey = i => i.author ? i.platform + ":" + i.author.toLowerCase() : "";
  // Öncelik: elle seçilen > hesap kuralı > anahtar kelime
  function resolve(rules, authorRules, item) {
    if (item.manualCat) return item.manualCat === "none" || !rules.order.includes(item.manualCat) ? null : item.manualCat;
    const a = authorRules[authorKey(item)];
    return a && rules.order.includes(a) ? a : guess(rules, item);
  }
  return { norm, compile, guess, resolve, authorKey };
})();
