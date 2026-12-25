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
  const PSEUDO = 0.3, PRIOR = 1, L2 = 1e-3, POOL = 0.5, ENOUGH = 0.55, ALONE = 0.75, SHAKY = 0.4, MAYBE = 0.3;
  // Büyük/küçük harf ve Türkçe karakter farkını ortadan kaldırır: "Şarkı" = "sarki"
  const norm = s => s.toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  // Reddit'te hesap yerine topluluk durur, adı konuyu da söyler: "r/AskHistorians" -> "Ask Historians"
  const nameOf = i => i.platform === "reddit" ? (i.author || "").slice(2).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ") : i.authorName || "";
  // Kelimeler ek alabildiği için 4 harf ve üzeri kelimeler baştan eşleşir: "tarif" -> "tarifleri".
  function compile(categories) {
    const prefix = new Map(), exact = new Map(), phrases = new Map(); // söz öbekleri ilk kelimesine göre aranır
    const add = (m, k, c) => m.has(k) ? m.get(k).push(c) : m.set(k, [c]);
    for (const c of categories) for (const raw of c.keywords) {
      const k = norm(raw);
      if (!k) continue;
      if (k.includes(" ")) add(phrases, k.split(" ", 1)[0], [" " + k, c.id, raw]);
      else add(k.length >= 4 ? prefix : exact, k, { id: c.id, raw });
    }
    const accounts = new Map();
    for (const [id, names] of Object.entries(KNOWN_ACCOUNTS)) if (categories.some(c => c.id === id)) for (const n of names.split(", ")) if (!accounts.has(norm(n))) accounts.set(norm(n), id);
    return { accounts, prefix, exact, phrases, order: categories.map(c => c.id), first: new Set(categories.filter(c => c.first).map(c => c.id)) };
  }
  // Adından konusu belli hesap ya da kanal ("TRT Spor", "… - Topic" ve "…VEVO" YouTube'un müzik kanallarıdır).
  function byName(rules, i) {
    const name = norm(i.authorName || ""), handle = norm(i.author || "");
    if (i.platform === "youtube" && rules.order.includes("muzik") && (/ topic$/.test(name) || /vevo$/.test(name.replace(/ /g, "")))) return "muzik";
    return rules.accounts.get(name) || (handle.length > 3 && rules.accounts.get(handle)) || null;
  }
  // Dönüş: { cat, words, sure, scores }. Bir kategori ötekilerden en az iki puan öndeyse tahmin güvenilirdir
  // (elle düzeltilmiş gönderilerde ölçüldü: önde olunca %93, kıl payı olunca %59 doğru).
  function guess(rules, item) {
    const text = " " + norm(`${item.text || ""} ${nameOf(item)}`.replace(/https?:\/\/\S+/g, " ")) + " ";
    const hits = new Map(); // kategori -> eşleşen farklı kelimeler
    const hit = (id, raw, w) => { if (!hits.has(id)) hits.set(id, new Map()); hits.get(id).set(raw, w); };
    for (const w of new Set(text.split(" "))) {
      // Aynı kelime bir kategoriye bir puan verir: "maç" ve "maçı" listede ayrı ayrı olsa da.
      const one = new Map();
      for (const c of rules.exact.get(w) || []) one.set(c.id, c.raw);
      for (let n = 4; n <= w.length; n++) for (const c of rules.prefix.get(w.slice(0, n)) || []) one.set(c.id, c.raw);
      for (const [id, raw] of one) hit(id, raw, 1);
      for (const [k, id, raw] of rules.phrases.get(w) || []) if (text.includes(k)) hit(id, raw, 2);
    }
    let cat = null, top = 0, second = 0;
    // "first" kategorilerin kelimeleri çok özeldir ("çekildiği yer" gibi): iki puan, genel kelimelerin önüne geçer.
    for (const c of rules.first) {
      const words = hits.get(c), score = [...(words?.values() || [])].reduce((a, b) => a + b, 0);
      if (score >= 2) return { cat: c, words: [...words.keys()], sure: true, first: true, scores: [[c, score]] };
    }
    const scores = [];
    for (const c of rules.order) {
      const score = [...(hits.get(c)?.values() || [])].reduce((a, b) => a + b, 0);
      if (score) scores.push([c, score]);
      if (score > top) { second = top; cat = c; top = score; } else if (score > second) second = score;
    }
    return { cat, words: cat ? [...hits.get(cat).keys()] : [], sure: top - second >= 2, scores };
  }

  /* Öğrenme: yeri belli gönderilerden (elle seçilen, hesap kuralı olan) hangi sözlerin hangi kategoride geçtiğini öğrenir.
     Bütünüyle bu bilgisayarda çalışır. Üretici olması, arayüz donmasın diye işin parça parça yapılabilmesi içindir. */
  const sigOf = i => (i.text || "").length + "|" + (i.authorName || "");
  function features(i) {
    const t = norm(`${i.text || ""} ${nameOf(i)}`.replace(/https?:\/\/\S+/g, " ")).split(" ").filter(w => w.length > 1).slice(0, 150), out = new Set();
    for (const w of t) { out.add(w); if (w.length > 5) out.add(w.slice(0, 5) + "~"); }
    const a = norm(i.author || "").replace(/ /g, "");
    for (let n = 0; n + 4 <= a.length; n++) out.add("#" + a.slice(n, n + 4));
    return out;
  }
  function* learn(settings, items, cache) {
    const rules = compile(settings.categories), order = rules.order, K = order.length, at = new Map(order.map((c, n) => [c, n]));
    const look = i => { let g = cache.get(i.id); if (g?.sig !== sigOf(i)) cache.set(i.id, g = { ...guess(rules, i), sig: sigOf(i) }); return g; };
    const perAuthor = new Map(), rows = [];
    let n = 0;
    for (const i of items) {
      if (++n % 300 === 0) yield;
      const rule = settings.authorRules[authorKey(i)], sureCat = i.manualCat || rule || byName(rules, i), g = look(i);
      const y = at.get(sureCat ?? (g.sure ? g.cat : null));
      if (y === undefined || !(i.text || "").trim()) continue;
      const key = authorKey(i) || i.id;
      perAuthor.set(key, (perAuthor.get(key) || 0) + 1);
      rows.push({ y, key, w: i.manualCat ? 1.5 : sureCat ? 1 : PSEUDO, f: null, i, g });
    }
    if (rows.length < 150) return null;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const mix = a => { for (let x = a.length - 1; x > 0; x--) { const j = (rnd() * (x + 1)) | 0; [a[x], a[j]] = [a[j], a[x]]; } return a; };
    // Çok büyük arşivde öğrenme uzamasın: önce kesin olanlar, sonra kelimeden bulunanlar.
    const train = mix(rows).sort((a, b) => (b.w >= 1) - (a.w >= 1)).slice(0, 16000), df = new Map(), vocab = new Map(), min = train.length > 4000 ? 2 : 1;
    for (const r of train) { r.f = features(r.i); for (const f of r.f) df.set(f, (df.get(f) || 0) + 1); }
    yield;
    for (const [f, c] of df) if (c >= min) vocab.set(f, vocab.size);
    const W = new Float32Array((1 + K + vocab.size) * K), A = new Float32Array(W.length).fill(1e-6), p = new Float64Array(K);
    for (let c = 0; c < K; c++) W[(1 + c) * K + c] = PRIOR; // kelime listesi baştan güvenilir sayılır
    const vec = (f, g) => {
      const x = [0], v = [1], z = [];
      for (const [c, s] of g.scores) { x.push(1 + at.get(c)); v.push(Math.min(3, s)); }
      for (const w of f) { const j = vocab.get(w); if (j !== undefined) z.push(j); }
      const s = 1 / Math.sqrt(z.length || 1);
      for (const j of z) { x.push(1 + K + j); v.push(s); }
      return [x, v];
    };
    const run = ([x, v]) => {
      p.fill(0);
      for (let a = 0; a < x.length; a++) for (let c = 0, o = x[a] * K; c < K; c++) p[c] += W[o + c] * v[a];
      let m = -Infinity, s = 0;
      for (let c = 0; c < K; c++) if (p[c] > m) m = p[c];
      for (let c = 0; c < K; c++) s += p[c] = Math.exp(p[c] - m);
      for (let c = 0; c < K; c++) p[c] /= s;
    };
    for (const r of train) { r.x = vec(r.f, r.g); r.w /= Math.sqrt(perAuthor.get(r.key)); }
    for (let e = 0; e < 12; e++) {
      mix(train);
      for (let t = 0; t < train.length; t++) {
        if (t % 200 === 0) yield;
        const r = train[t], [x, v] = r.x;
        run(r.x);
        for (let a = 0; a < x.length; a++) for (let c = 0, o = x[a] * K; c < K; c++) {
          const j = o + c, d = (p[c] - (c === r.y)) * v[a] * r.w + L2 * W[j];
          A[j] += d * d; W[j] -= (0.3 * d) / Math.sqrt(A[j]);
        }
      }
    }
    return {
      // Her gönderi için [kategori, güven]. Aynı hesabın gönderileri birbirine ipucu verir.
      *predict(list) {
        const logs = new Map(), sums = new Map(), out = new Map();
        let n = 0;
        for (const i of list) {
          if (++n % 200 === 0) yield;
          run(vec(features(i), look(i)));
          const l = Float32Array.from(p, q => Math.log(q + 1e-6)), k = authorKey(i);
          logs.set(i.id, l);
          if (!k) continue;
          if (!sums.has(k)) sums.set(k, { n: 0, s: new Float64Array(K) });
          const u = sums.get(k); u.n++;
          for (let c = 0; c < K; c++) u.s[c] += l[c];
        }
        for (const i of list) {
          const l = logs.get(i.id), u = sums.get(authorKey(i));
          if (u?.n > 1) for (let c = 0; c < K; c++) p[c] = l[c] + POOL * (u.s[c] - l[c]) / Math.sqrt(u.n - 1);
          else p.set(l);
          let m = 0, s = 0;
          for (let c = 1; c < K; c++) if (p[c] > p[m]) m = c;
          for (let c = 0; c < K; c++) s += Math.exp(p[c] - p[m]);
          out.set(i.id, { cat: order[m], p: Math.round(100 / s) / 100, sig: sigOf(i) });
        }
        return out;
      },
    };
  }
  // Kelimeler ve öğrenilen aynı şeyi söylüyorsa ya da öğrenilen çok eminse yerleştirilir; çelişirlerse sorulur.
  function decide(g, l) {
    const words = c => (c === g.cat ? g.words : []);
    if (g.first || (!l && g.sure)) return { cat: g.cat, why: "kelime", words: g.words, maybe: null };
    if (!l) return { cat: null, why: "", words: g.words, maybe: g.cat };
    if (l.p >= (l.cat === g.cat ? ENOUGH : ALONE)) return { cat: l.cat, why: words(l.cat).length ? "kelime" : "ogrenme", words: words(l.cat), maybe: null };
    if (g.sure && (l.cat === g.cat || l.p < SHAKY)) return { cat: g.cat, why: "kelime", words: g.words, maybe: null };
    const maybe = l.p >= 0.4 || !g.cat ? (l.p >= MAYBE || g.cat ? l.cat : null) : g.cat;
    return { cat: null, why: "", words: maybe ? words(maybe) : [], maybe };
  }
  const authorKey = i => i.author ? i.platform + ":" + i.author.toLowerCase() : "";

  // Her gönderiye kategorisini (cat) ve nedenini (why) yazar. Öncelik: elle seçilen > hesap kuralı >
  // adı bilinen kanal > öğrenilen ve kelime tahmininin birlikte kararı > hesabın diğer gönderileri. Hiçbiri yoksa cat boş kalır, tahmin maybe alanına yazılır.
  function classify(settings, items, cache = new Map(), learned = null) {
    const rules = compile(settings.categories), known = new Set(rules.order), byAuthor = new Map();
    const out = items.map(i => {
      const key = authorKey(i), rule = settings.authorRules[key];
      if (i.manualCat) return { ...i, cat: known.has(i.manualCat) ? i.manualCat : null, why: "elle", words: [], maybe: null };
      if (known.has(rule)) return { ...i, cat: rule, why: "hesap", words: [], maybe: null };
      const named = byName(rules, i);
      if (named) return { ...i, cat: named, why: "kanal", words: [], maybe: null };
      const sig = sigOf(i);
      let g = cache.get(i.id);
      if (g?.sig !== sig) cache.set(i.id, g = { ...guess(rules, i), sig });
      const l = learned?.get(i.id)?.sig === sig ? learned.get(i.id) : null;
      const d = decide(g, l && rules.order.includes(l.cat) ? l : null);
      if (d.cat && key) {
        if (!byAuthor.has(key)) byAuthor.set(key, new Map());
        byAuthor.get(key).set(d.cat, (byAuthor.get(key).get(d.cat) || 0) + 1);
      }
      return { ...i, ...d };
    });
    const usual = new Map();
    for (const [k, m] of byAuthor) {
      const [cat, n] = [...m].sort((a, b) => b[1] - a[1])[0];
      if (n >= 2 && n >= 0.6 * [...m.values()].reduce((a, b) => a + b, 0)) usual.set(k, cat);
    }
    for (const i of out) if (!learned && !i.cat && !i.manualCat && usual.has(authorKey(i))) { i.cat = usual.get(authorKey(i)); i.why = "benzer"; i.maybe = null; }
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
  // Yeni kelimeler var olan kategorilere bir kez eklenir. Kullanıcı sonradan silerse geri gelmez.
  function addWords(settings) {
    if (settings.added?.includes("bilgi1")) return null;
    return { ...settings, added: [...(settings.added || []), "bilgi1"], categories: settings.categories.map(c => {
      const have = new Set(c.keywords.map(norm)), more = (EXTRA_WORDS[c.id] || "").split(", ").filter(w => w && !have.has(norm(w)));
      return more.length ? { ...c, keywords: [...c.keywords, ...more] } : c;
    }) };
  }
  return { norm, compile, guess, classify, addNew, addWords, learn, authorKey };
})();
