"use strict";
// Birleştirilen eski kategoriler: eski yedeklerdeki kimlikler yenisine çevrilir, adları da etiket olur.
const OLD_CATS = { papagan: ["hayvan", "Papağan"], yapayzeka: ["yazilim", "Yapay zekâ"] };

const Cat = (() => {
  const PSEUDO = 0.3, PRIOR = 1, DIM = 384, MIND = 1, L2 = 1e-3, POOL = 0.4, ENOUGH = 0.4, ALONE = 0.5, SHAKY = 0.35, MAYBE = 0.2;
  // Büyük/küçük harf ve Türkçe karakter farkını ortadan kaldırır: "Şarkı" = "sarki"
  const slow = s => s.toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ");
  // On binlerce gönderide bu iş açılışı uzatıyordu: her harfin karşılığı bir kez bulunur, sonra tablodan okunur.
  const letters = [];
  function norm(s) {
    if (s.includes("Σ")) return slow(s).trim(); // küçüğü, kelimedeki yerine göre değişen tek harf
    let out = "", gap = true;
    for (let n = 0; n < s.length; n++) {
      let c = s.charCodeAt(n);
      if (c >= 0xd800 && c < 0xdc00 && (c = s.codePointAt(n)) > 0xffff) n++;
      const r = letters[c] ??= slow(String.fromCodePoint(c));
      if (r === " ") { if (!gap) { out += r; gap = true; } }
      else if (r.length === 1) { out += r; gap = false; }
      else for (const x of r) if (x !== " " || !gap) { out += x; gap = x === " "; }
    }
    return gap ? out.trimEnd() : out;
  }

  // Reddit'te hesap yerine topluluk durur, adı konuyu da söyler: "r/AskHistorians" -> "Ask Historians"
  // Paylaşılan haberin başlığı da gönderinin yazısı gibi okunur.
  const linkWords = i => i.links?.length ? " " + i.links.map(l => l.t || "").join(" ") : "";
  const nameOf = i => (i.platform === "reddit" ? (i.author || "").slice(2).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ") : i.authorName || "") + linkWords(i);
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
    for (const [old, names] of Object.entries(KNOWN_ACCOUNTS)) for (const id of [OLD_CATS[old]?.[0] || old]) if (categories.some(c => c.id === id)) for (const n of names.split(", ")) if (!accounts.has(norm(n))) accounts.set(norm(n), id);
    return { accounts, longest: Math.max(0, ...[...prefix.keys()].map(k => k.length)), prefix, exact, phrases, seen: new Map(), order: categories.map(c => c.id), first: new Set(categories.filter(c => c.first).map(c => c.id)) };
  }
  // Adından konusu belli hesap ya da kanal ("TRT Spor", "… - Topic" ve "…VEVO" YouTube'un müzik kanallarıdır).
  function byName(rules, i) {
    const name = norm(i.authorName || ""), handle = norm(i.author || "");
    if (i.platform === "youtube" && rules.order.includes("muzik") && (/ topic$/.test(name) || /vevo$/.test(name.replace(/ /g, "")))) return "muzik";
    return rules.accounts.get(name) || (handle.length > 3 && rules.accounts.get(handle)) || null;
  }
  // Dönüş: { cat, words, sure, scores }. Bir kategori ötekilerden en az iki puan öndeyse tahmin güvenilirdir
  // (elle düzeltilmiş gönderilerde ölçüldü: önde olunca %93, kıl payı olunca %59 doğru).
  const NONE = new Map();
  function match(rules, item) {
    const all = `${item.text || ""} ${nameOf(item)}`, text = " " + norm(all.includes("http") ? all.replace(/https?:\/\/\S+/g, " ") : all) + " ";
    const hits = new Map();
    const hit = (id, raw, w) => { if (!hits.has(id)) hits.set(id, new Map()); hits.get(id).set(raw, w); };
    for (const w of new Set(text.split(" "))) {
      // Aynı kelime bir kategoriye bir puan verir: "maç" ve "maçı" listede ayrı ayrı olsa da.
      let one = rules.seen.get(w);
      if (!one) {
        one = new Map();
        for (const c of rules.exact.get(w) || []) one.set(c.id, c.raw);
        for (let n = 4, end = Math.min(w.length, rules.longest); n <= end; n++) for (const c of rules.prefix.get(w.slice(0, n)) || []) one.set(c.id, c.raw);
        rules.seen.set(w, one = one.size ? one : NONE);
      }
      if (one.size) for (const [id, raw] of one) hit(id, raw, 1);
      const list = rules.phrases.get(w);
      if (list) for (const [k, id, raw] of list) if (text.includes(k)) hit(id, raw, 2);
    }
    return hits;
  }
  function guess(rules, item) {
    const hits = match(rules, item); // kategori -> eşleşen farklı kelimeler
    if (!hits.size) return { cat: null, words: [], sure: false, scores: [] };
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
  const sigOf = i => (i.text || "").length + "|" + (i.authorName || "") + linkWords(i) + (i.topic ? "|" + i.topic : "");
  function features(i) {
    const t = norm(`${i.text || ""} ${nameOf(i)}`.replace(/https?:\/\/\S+/g, " ")).split(" ").filter(w => w.length > 1).slice(0, 150), out = new Set();
    for (const w of t) { out.add(w); if (w.length > 5) out.add(w.slice(0, 5) + "~"); }
    const a = norm(i.author || "").replace(/ /g, "");
    for (let n = 0; n + 4 <= a.length; n++) out.add("#" + a.slice(n, n + 4));
    if (i.topic) out.add("@" + i.topic); // YouTube'un videoya verdiği konu
    return out;
  }
  // mind: yapay zekânın okuduğu gönderilerin anlam sayıları { at: kimlik -> sıra, vec }. Yoksa yalnızca yazıyla öğrenilir.
  function* learn(settings, items, cache, mind = null) {
    const rules = compile(settings.categories), order = rules.order, K = order.length, at = new Map(order.map((c, n) => [c, n]));
    const look = i => { let g = cache.get(i.id); if (g?.sig !== sigOf(i)) cache.set(i.id, g = { ...guess(rules, i), sig: sigOf(i) }); return g; };
    const perAuthor = new Map(), rows = [];
    let n = 0;
    for (const i of items) {
      if (++n % 300 === 0) yield;
      const g = look(i), sureCat = handOf(settings, i, g) || ruleFor(settings, i, g) || byName(rules, i);
      const y = at.get(sureCat ?? (g.sure ? g.cat : null));
      // Eski geniş kategoride kalan ve kelimeleri bir şey söylemeyen gönderi yeni ayrımı yanlış öğretir.
      if (!g.sure && sureCat && SPLIT[sureCat] && (settings.loose?.[i.manualCat ? "#" + i.id : authorKey(i)] === sureCat)) continue;
      if (y === undefined || !(i.text || "").trim()) continue;
      const key = authorKey(i) || i.id;
      perAuthor.set(key, (perAuthor.get(key) || 0) + 1);
      // X'te hesaplar kişilerdir, her konudan yazarlar: hesaptan gelen kategori orada zayıf örnektir.
      rows.push({ y, key, w: i.manualCat ? 3 : sureCat ? (i.platform === "x" ? 0.1 : 1) : PSEUDO, f: null, i, g });
    }
    if (rows.length < 150) return null;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const mix = a => { for (let x = a.length - 1; x > 0; x--) { const j = (rnd() * (x + 1)) | 0; [a[x], a[j]] = [a[j], a[x]]; } return a; };
    // Çok büyük arşivde öğrenme uzamasın: elle seçilenler hep içinde kalır.
    const train = mix(rows).sort((a, b) => !!b.i.manualCat - !!a.i.manualCat).slice(0, 16000), df = new Map(), vocab = new Map(), min = train.length > 4000 ? 2 : 1;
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
    // Anlam sayılarından aynı kategorileri bilen ikinci, küçük bir sınıflayıcı.
    const seen = mind ? train.filter(r => mind.at.has(r.i.id)) : [], D = DIM + 1, x = new Float32Array(D), q = new Float64Array(K);
    const B = seen.length >= 300 ? new Float32Array(D * K) : null, BA = B && new Float32Array(D * K).fill(1e-6);
    const sense = id => {
      const o = mind.at.get(id) * DIM;
      let len = 0, m = -Infinity, s = 0;
      for (let d = 0; d < DIM; d++) { x[d] = mind.vec[o + d]; len += x[d] * x[d]; }
      len = 1 / Math.sqrt(len || 1); x[DIM] = 1;
      for (let d = 0; d < DIM; d++) x[d] *= len;
      for (let c = 0; c < K; c++) { let a = 0; for (let d = 0, o = c * D; d < D; d++) a += B[o + d] * x[d]; q[c] = a; if (a > m) m = a; }
      for (let c = 0; c < K; c++) s += q[c] = Math.exp(q[c] - m);
      for (let c = 0; c < K; c++) q[c] /= s;
    };
    if (B) {
      const size = new Float64Array(K);
      for (const r of seen) size[r.y]++;
      for (let e = 0; e < 5; e++) {
        mix(seen);
        for (let t = 0; t < seen.length; t++) {
          if (t % 200 === 0) yield;
          const r = seen[t], w = r.w * Math.sqrt(perAuthor.get(r.key)) * Math.pow(seen.length / K / size[r.y], 0.3);
          sense(r.i.id);
          for (let c = 0; c < K; c++) {
            const e = (q[c] - (c === r.y)) * w;
            if (Math.abs(e) < 1e-4) continue;
            for (let d = 0, o = c * D; d < D; d++, o++) { const g = e * x[d] + 1e-5 * B[o]; BA[o] += g * g; B[o] -= (0.3 * g) / Math.sqrt(BA[o]); }
          }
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
          if (B && mind.at.has(i.id)) { sense(i.id); for (let c = 0; c < K; c++) l[c] += MIND * Math.log(q[c] + 1e-6); }
          logs.set(i.id, l);
          if (!k) continue;
          if (!sums.has(k)) sums.set(k, { n: 0, s: new Float64Array(K) });
          const u = sums.get(k); u.n++;
          for (let c = 0; c < K; c++) u.s[c] += l[c];
        }
        for (const i of list) {
          const l = logs.get(i.id), u = sums.get(authorKey(i));
          if (u?.n > 1) for (let c = 0; c < K; c++) p[c] = l[c] + POOL * (u.s[c] - l[c]) / (u.n - 1);
          else p.set(l);
          let m = 0, s = 0;
          for (let c = 1; c < K; c++) if (p[c] > p[m]) m = c;
          for (let c = 0; c < K; c++) s += Math.exp(p[c] - p[m]);
          // Konusu olmayan kısa sözler şakaya benzer. İçinde şaka belirtisi yoksa sohbettir: "Günlük hayat".
          const chat = order[m] === "mizah" && at.has("hayat") && s > 1.2 && !look(i).scores.some(x => x[0] === "mizah");
          out.set(i.id, { cat: chat ? "hayat" : order[m], p: Math.round(100 / s) / 100, sig: sigOf(i) });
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
  const wordy = i => ((i.text || "").replace(/https?:\/\/\S+/g, "").match(/\p{L}/gu) || []).length;
  const authorKey = i => i.author ? i.platform + ":" + i.author.toLowerCase() : "";

  // Her gönderiye kategorisini (cat) ve nedenini (why) yazar. Öncelik: elle seçilen > hesap kuralı >
  // adı bilinen kanal > öğrenilen ve kelime tahmininin birlikte kararı > hesabın diğer gönderileri. Hiçbiri yoksa cat boş kalır, tahmin maybe alanına yazılır.
  function classify(settings, items, cache = new Map(), learned = null) {
    const rules = compile(settings.categories), known = new Set(rules.order), byAuthor = new Map();
    const out = items.map(i => {
      const key = authorKey(i), sig = sigOf(i);
      let g = cache.get(i.id);
      if (g?.sig !== sig) cache.set(i.id, g = { ...guess(rules, i), sig });
      const hand = handOf(settings, i, g);
      if (hand) return { ...i, cat: known.has(hand) ? hand : null, why: "elle", words: [], maybe: null };
      const rule = ruleFor(settings, i, g);
      if (known.has(rule)) return rule === g.cat && rule !== nowId(settings.authorRules[key]) ? { ...i, cat: rule, why: "kelime", words: g.words, maybe: null } : { ...i, cat: rule, why: "hesap", words: [], maybe: null };
      const named = byName(rules, i);
      if (named && i.platform !== "x") return { ...i, cat: named, why: "kanal", words: [], maybe: null };
      const l = learned?.get(i.id)?.sig === sig ? learned.get(i.id) : null;
      const d = decide(g, l && rules.order.includes(l.cat) ? l : null);
      // X'teki haber hesapları spordan da siyasetten de yazar: adları yalnızca gönderi bir şey söylemiyorsa sayılır.
      if (named && !d.cat) return { ...i, cat: named, why: "kanal", words: [], maybe: null };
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
    // Yazı bir şey söylemiyorsa ya da kararsızsa resimde görülene bakılır (gorme.js).
    for (const i of out) if (!i.cat && !i.manualCat && known.has(i.eyesCat) && (!i.maybe || i.maybe === i.eyesCat || wordy(i) < 25)) { i.cat = i.eyesCat; i.why = "resim"; i.maybe = null; }
    return out;
  }
  const nowId = id => OLD_CATS[id]?.[0] || id;
  // Bölünen kategoriler: "Haber" kuralı olan hesabın açıkça "Siyaset" olan gönderisi oraya gider. Yalnızca düzen yenilenirken
  // var olan kurallar böyle esner (settings.loose), kullanıcının sonradan koyduğu kural kesindir.
  const SPLIT = { haber: ["siyaset", "dunya", "ekonomi", "saglik"], tasarim: ["sanat", "foto"], bilim: ["kitap", "egitim", "saglik", "istanbul"], is: ["ekonomi"], mimari: ["ev"], ev: ["mimari"], spor: ["saglik"], seyahat: ["doga"], hayvan: ["doga"] };
  const finer = (settings, key, cat, g) => cat && g.sure && settings.loose?.[key] === cat && SPLIT[cat]?.includes(g.cat) ? g.cat : cat;
  const ruleFor = (settings, i, g) => finer(settings, authorKey(i), nowId(settings.authorRules[authorKey(i)]), g);
  const handOf = (settings, i, g) => i.manualCat ? finer(settings, "#" + i.id, nowId(i.manualCat), g) : null;

  /* Etiketler: kategorinin altındaki konular ("Hayvanlar" altında "Kedi"). Yazıdan bulunur, saklanmaz; kullanıcı kaldırırsa noTags'e yazılır. */
  let tagRules = new Map(), tagOwner = null, tagCache = new Map();
  function tagsOf(settings, i) {
    if (tagOwner !== settings.categories) { tagOwner = settings.categories; tagRules = new Map(); tagCache = new Map(); }
    if (!i.cat) return i.tags || [];
    const c = settings.categories.find(c => c.id === i.cat);
    if (!c?.tags?.length) return i.tags || [];
    const sig = i.cat + "|" + sigOf(i) + (i.eyes?.length ? "|" + i.eyes : ""), old = tagCache.get(i.id);
    let auto = old?.sig === sig ? old.auto : null;
    if (!auto) {
      if (!tagRules.has(c.id)) tagRules.set(c.id, { ...compile(c.tags.map(t => ({ id: t.name, keywords: t.words }))), accounts: new Map() });
      const hits = match(tagRules.get(c.id), i.eyes?.length ? { ...i, text: `${i.text || ""} ${i.eyes.join(" ")}` } : i), size = t => [...hits.get(t).values()].reduce((a, b) => a + b, 0);
      auto = [...hits.keys()].sort((a, b) => size(b) - size(a)).slice(0, 3);
      tagCache.set(i.id, { sig, auto });
    }
    const fixed = settings.authorTags?.[authorKey(i)];
    if (!i.tags?.length && !i.noTags?.length && !fixed) return auto;
    return [...new Set([...(i.tags || []), ...(fixed && c.tags.some(t => t.name === fixed) ? [fixed] : []), ...auto])].filter(t => !i.noTags?.includes(t));
  }

  // Kısa adlı, etiketli yeni düzen var olan arşive bir kez uygulanır. Kullanıcının kendi açtığı kategoriler ve değiştirdiği adlar kalır.
  const covers = (list, w) => { const n = norm(w); return list.some(x => x === n || (x.length >= 4 && !x.includes(" ") && n.startsWith(x))); };
  function renew(settings, items) {
    if (settings.added?.includes("duzen3")) return null;
    const names = new Set(Object.values(OLD_NAMES).flat()), have = new Map(settings.categories.map(c => [c.id, c])), own = new Map(DEFAULT_CATEGORIES.map(c => [c.id, c.keywords.map(norm)]));
    // Bir kelime artık başka bir kategorinin konusuysa eskisinden çıkar ("bitcoin": İş -> Ekonomi).
    const kept = (id, words) => words.filter(w => covers(own.get(id), w) || ![...own].some(([o, l]) => o !== id && covers(l, w)));
    const categories = DEFAULT_CATEGORIES.map(c => {
      const old = have.get(c.id), extra = [old, ...Object.entries(OLD_CATS).filter(([, [to]]) => to === c.id).map(([id]) => have.get(id))].filter(Boolean).flatMap(o => o.keywords);
      const seen = new Set(c.keywords.map(norm));
      return { ...c, name: old && !names.has(old.name) ? old.name : c.name, keywords: [...c.keywords, ...kept(c.id, extra).filter(w => !seen.has(norm(w)) && seen.add(norm(w)))] };
    });
    categories.push(...settings.categories.filter(c => !own.has(c.id) && !OLD_CATS[c.id]));
    const authorRules = {}, authorTags = { ...settings.authorTags }, loose = {}, sums = new Map(), rules = compile(categories);
    for (const [k, id] of Object.entries(settings.authorRules)) {
      authorRules[k] = nowId(id);
      if (OLD_CATS[id]) authorTags[k] = OLD_CATS[id][1];
      if (SPLIT[nowId(id)]) loose[k] = nowId(id);
    }
    // Bölünen kategorideki hesap, gönderilerinin çoğu hangi yeni kategoriyi anlatıyorsa ona geçer ("Tasarım" -> "Sanat").
    for (const i of items) {
      const k = authorKey(i), hand = nowId(i.manualCat);
      if (hand && SPLIT[hand]) loose["#" + i.id] = hand;
      if (!loose[k]) continue;
      if (!sums.has(k)) sums.set(k, new Map());
      for (const [c, n] of guess(rules, i).scores) sums.get(k).set(c, (sums.get(k).get(c) || 0) + Math.min(3, n));
    }
    for (const [k, m] of sums) {
      const rule = loose[k], [to, n] = [...m].filter(([c]) => SPLIT[rule].includes(c)).sort((a, b) => b[1] - a[1])[0] || [];
      if (n >= 3 && n >= 1.5 * (m.get(rule) || 0)) { authorRules[k] = to; delete loose[k]; }
    }
    // Mekânlar kategorisi hiç gelmemişse: gönderileri çoğunlukla bir yeri gösteren hesaplar oraya geçer.
    if (!settings.added?.includes("mekan")) {
      const places = compile([DEFAULT_CATEGORIES.find(c => c.id === "mekan")]), seen = new Map();
      for (const i of items) {
        const k = authorKey(i);
        if (!authorRules[k]) continue;
        const n = seen.get(k) || [0, 0];
        seen.set(k, [n[0] + 1, n[1] + guess(places, i).sure]);
      }
      for (const [k, [all, hits]] of seen) if (hits === all || (hits >= 2 && hits / all >= 0.4)) { authorRules[k] = "mekan"; delete loose[k]; }
    }
    return { ...settings, categories, authorRules, authorTags, loose, added: [...new Set([...(settings.added || []), "mekan", "bilgi1", "duzen3"])] };
  }
  // Kelime tahmini yalnızca bu işlevlere ve kelime listesine bağlıdır: ikisi de değişmediyse saklanan tahminler geçerlidir.
  const mark = [slow, norm, nameOf, compile, match, guess].join("");
  return { mark, norm, compile, guess, classify, renew, learn, authorKey, tagsOf };
})();

// Hazır kategoriler. Kullanıcı hepsini arayüzden değiştirebilir.
const DEFAULT_CATEGORIES = Object.entries(TAXONOMY).map(([id, [name, body]]) => {
  const words = [], tags = [], split = s => s.split(",").map(w => w.trim()).filter(Boolean);
  for (const line of body.trim().split("\n")) {
    if (line[0] === "+") { words.push(...split(line.slice(1))); continue; }
    const at = line.indexOf(":"), list = split(line.slice(at + 1));
    tags.push({ name: line.slice(0, at), words: list.map(w => w.replace(/^~/, "")) });
    words.push(...list.filter(w => w[0] !== "~"));
  }
  return { id, name, ...(id === "mekan" && { first: true }), keywords: [...new Set(words)], tags };
});
// Eski geniş kelime listelerinden, artık başka bir kategorinin olmayanlar da katılır.
for (const c of DEFAULT_CATEGORIES) {
  c.all = new Set(c.keywords.map(Cat.norm)); c.heads = new Set(c.keywords.filter(k => !k.includes(" ")).map(Cat.norm).filter(k => k.length >= 4));
}
for (const c of DEFAULT_CATEGORIES) {
  const inTopic = (o, w) => { for (let n = 4; n <= w.length; n++) if (o.heads.has(w.slice(0, n))) return true; return o.all.has(w); };
  const more = [c.id, ...Object.keys(OLD_CATS).filter(k => OLD_CATS[k][0] === c.id)].map(k => EXTRA_WORDS[k] || "").join(", ").split(", ").filter(w => w && !c.keywords.includes(w) && !DEFAULT_CATEGORIES.some(o => o !== c && inTopic(o, Cat.norm(w))));
  c.more = more;
}
for (const c of DEFAULT_CATEGORIES) { c.keywords.push(...c.more); delete c.more; delete c.all; delete c.heads; }
