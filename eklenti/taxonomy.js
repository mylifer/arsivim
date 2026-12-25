"use strict";
// Kategoriler ve altlarındaki etiketler. Adlar kısa tutulur; ayrıntı ("Kedi", "Tarif") etiketlerdedir.
// "Etiket: kelimeler" satırlarındaki kelimeler kategoriyi de bulur. "~" ile başlayanlar yalnızca etiketi koyar,
// çünkü tek başlarına kategoriyi anlatmazlar. "+" satırı kategorinin etiketi olmayan kelimeleridir.
const TAXONOMY = {
  mekan: ["Mekânlar", `
Tarihi yer: tarihi yer, tarihi mekan, tarihi bina, tarihi yapı, tarihi konak, tarihi köşk, tarihi hamam, tarihi cami, tarihi kilise, antik kent, ören yeri, kaya mezar, kervansaray, medrese, manastır, sarnıç, tapınak, castle, fortress, historic site, historic building, ancient city, tarihi ev, tarihi çeşme, ancient ruins, world heritage, dünya mirası, historic place, historical place, unesco, ~kilise, ~kale, ~saray, ~antik
Film mekânı: çekildiği yer, çekildiği mekan, çekildiği ev, çekildiği sokak, çekildiği bina, çekildiği konak, çekildiği köşk, çekildiği apartman, nerede çekildi, nerede çekilmiş, movie location, filmin çekildiği, sahnenin çekildiği, yeşilçam mekan, filming location, film location, ~film, ~dizi, ~yeşilçam, ~sahne
Olay yeri: crime scene, crash site, where it happened, nerede öldü, nerede vuruldu, yaşandığı yer, işlendiği yer, öldürüldüğü yer, vurulduğu yer, vurulduğu sokak, nerede kaza, nerede trafik, nerede yaşandı, kaza yaptığı yer, gerçekleştiği yer, ~suikast, ~cinayet, ~kaza
Ünlülerin evi: yaşadığı ev, yaşadığı bina, oturduğu ev, doğduğu ev, bu evde yaşadı, bu binada, bu apartmanda, yaşadığı apartman, oturduğu apartman, uzun yıllar yaşadı
Dün ve bugün: then and now, then vs now, exact spot, exact location, vs today, dün bugün, dünü ve bugünü, günümüzdeki hali, bugünkü hali, aynı açıdan
Terk edilmiş: terk edilmiş, abandoned, harabe, ruins`],
  hayvan: ["Hayvanlar", `
Kedi: kedi, cat, cats, kitten, kitty, catsofinstagram, tekir, sarman, meow, ~yavru kedi
Köpek: köpek, köpeğ, dog, dogs, puppy, doggo, dogsofinstagram, golden retriever, labrador, bulldog, husky, corgi
Papağan: papağan, parrot, macaw, cockatoo, cockatiel, budgie, muhabbet kuşu, sultan papağanı, jako, african grey, conure, amazon parrot, lovebird
Kuş: kuş, kuşu, kuşlar, bird, birds, birdsofinstagram, martı, karga, baykuş, owl, kartal yuvası, penguin, penguen, crow, duck, ducks, ördek, pigeon, dove, güvercin, ~serçe
Deniz canlısı: balina, whale, yunus balığı, dolphin, shark, köpekbalığı, octopus, ahtapot, sea lion, deniz aslanı, fok, seal, kaplumbağa, turtle
Yaban hayatı: wildlife, aslan yavru, kaplan yavru, lion, tiger, bear, ayı yavru, fil yavru, elephant, zürafa, giraffe, monkey, maymun, tilki, fox, kurt sürü, belgeselin yıldızı, platypus, echidna, zebra, crocodile, timsah
Çiftlik: horse, horses, at yarış, keçi, goat, inek, cow, eşek, koyun, sheep, çiftlik
+ hayvan, hayvanlar, animal, pets, veteriner, barınak, zoo, hayvanat bahçesi, hamster, rabbit, tavşan`],
  yemek: ["Yemek", `
Tarif: tarif, recipe, malzemeler, nasıl yapılır yemek, yemek kaşığı, çay kaşığı, su bardağı, tablespoon, tsp, tbsp, ingredients, cooking, baking, evde yapımı
Tatlı: tatlı tarif, tatlısı, baklava, künefe, pasta tarif, cheesecake, dessert, chocolate cake, kurabiye, cookies, dondurma, ice cream, sütlaç, tiramisu, brownie, croissant, waffle, pancake
Et: steak, kebap, kebab, döner, burger, hamburger, köfte, kokoreç, ızgara, bbq, barbecue, lahmacun, meatball, ciğer, mangal, brisket, sosis, sucuk
Hamur işi: pizza, makarna, pasta sauce, börek, pide, poğaça, simit, ekmek yapı, bread, noodle, ramen, mantı, spaghetti, lazanya
Kahvaltı: kahvaltı, breakfast, menemen, omlet, omelette, yumurtalı, eggs
Restoran: restoran, restaurant, lokanta, esnaf lokanta, michelin, meyhane, şef, chef, vedat milör, ~mekan, ~cafe, ~kafe
İçecek: viski, whisky, whiskey, vodka, votka, cocktail, kokteyl, şarap, wine, bira, beer, rakı, soda, içecek, coca cola
Kahve: kahve, coffee, espresso, latte, barista, starbucks
Sokak lezzeti: street food, sokak lezzet, sokak yemek, midye, çiğ köfte
+ yemek, yemeğ, food, foodie, delicious, lezzet, lezzetli, mutfak, kitchen, chicken, tavuk, garlic, sarımsak, cheese, peynir, soup, çorba, salata, sushi, sandwich, tofu, rice, pilav, patates, domates`],
  muzik: ["Müzik", `
Rap: rap, rapper, hip hop, hiphop, 2pac, tupac, biggie, eminem, snoop dogg, dr dre, ceza rap, sagopa, kolera, ezhel, death row, freestyle rap, beatbox, kendrick, ice cube, nas illmatic, wu tang, 50 cent, jay z, kanye
Rock: rock, metal müzik, metallica, pink floyd, led zeppelin, nirvana, guns n roses, iron maiden, slipknot, duman konser, mor ve ötesi, şebnem ferah, teoman, punk, grunge, ac dc, black sabbath, kurt cobain, radiohead, mark knopfler, dire straits
Türkçe: türkü, ahmet kaya, neşet ertaş, müslüm gürses, orhan gencebay, sezen aksu, tarkan, barış manço, cem karaca, arabesk, zeki müren, ferdi tayfur, selda bağcan, aşık veysel, kazım koyuncu, sabahat akkiraz, mahsun kırmızıgül
Konser: konser, concert, live at, live performance, live session, canlı performans, unplugged, tiny desk, festival lineup, tour dates
Klip: official video, official music video, official audio, lyric video, music video, klip, klibi, lyrics
Enstrüman: gitar, guitar, piyano, piano, drum cover, davul, bateri, keman, violin, saksafon, saxophone, bağlama, bass cover, tanbur, synth
Klasik ve caz: jazz, caz, orkestra, orchestra, symphony, senfoni, beethoven, mozart, vivaldi, chopin, bach, opera, blues
Elektronik: techno, house music, dj set, edm, remix, boiler room, ambient music
+ müzik, müziğ, music, musician, şarkı, song, songs, albüm, album, playlist, spotify, beste, vokal, vocals, feat, ft, cover song, plak, vinyl`],
  film: ["Film ve dizi", `
Film: film, filmi, filminin, filmin, movie, movies, sinema, cinema, imdb, oscar, cannes, tarantino, kubrick, scorsese, nolan, nuri bilge, yönetmen, director, star wars, yüzüklerin efendisi, lord of the rings, tolkien, hobbit, marvel, batman, joker, fragman, trailer
Dizi: dizi, dizisi, dizinin, series, episode, sezon, season finale, netflix, breaking bad, game of thrones, sopranos, better call saul, the office, friends dizisi, leyla ile mecnun, behzat ç, kurtlar vadisi, avrupa yakası, gibi dizi, sitcom, seinfeld
Yeşilçam: yeşilçam, kemal sunal, adile naşit, şener şen, tarık akan, hababam, cüneyt arkın, türkan şoray, sadri alışık, münir özkul, yılmaz güney, ertem eğilmez, ayhan ışık
Belgesel: belgesel, documentary
Animasyon: anime, animasyon film, cartoon, çizgi film, pixar, disney, ghibli, simpsons, south park, rick and morty, stop motion
Oyuncu: oyuncu kadro, aktör, actor, actress, başrol, oyunculuk, de niro, al pacino, dicaprio, robert, ~interview, ~röportaj
Sahne: sahnesi, movie scene, film scene, scene from, movieclips, replik, repliği
+ senaryo, senarist, spoiler, letterboxd, sinematografi, cinematography, tiyatro, theatre, televizyon, tv show, survivor, talk show`],
  oyun: ["Oyun", `
CS2: cs2, csgo, cs go, counter strike, counterstrike, smoke lineup, molly, dust2, dust 2, mirage, awp, headshot, s1mple, zywoo, navi, faze clan, eternal fire, hltv, flashbang, clutch
GTA: gta, grand theft auto, rockstar games, san andreas, vice city, red dead, rdr2
LoL ve Valorant: league of legends, valorant, riot games, dota, teemo, yasuo, faker
FIFA ve menajerlik: fifa 2, pes 20, football manager, menajerlik oyun, nba 2k, ea fc
Konsol: playstation, ps5, ps4, xbox, nintendo, zelda, mario, switch oyun, steam deck
Eski oyunlar: retro game, atari, tetris, sega, amiga, gameboy, half life, age of empires, quake, doom, knight online, metin2
Rol yapma: skyrim, witcher, elden ring, dark souls, baldur s gate, dungeons, rpg, cyberpunk
+ oyun oyna, oyunu, video game, video oyun, gaming, gamer, gameplay, twitch, steam, esport, espor, speedrun, minecraft, fps, boss fight, multiplayer, pcmasterrace`],
  spor: ["Spor", `
Futbol: futbol, football, soccer, gol, golü, golleri, kaleci, süper lig, premier league, la liga, serie a, bundesliga, şampiyonlar ligi, champions league, uefa, dünya kupası, world cup, messi, ronaldo, maradona, mourinho, fatih terim, van persie, arda turan, barcelona, real madrid, manchester, liverpool, juventus, ac milan, frikik, penaltı, ofsayt, forvet, stoper, teknik direktör, transfer
Basketbol: basketbol, basketball, basket, nba, euroleague, eurobasket, obradovic, lebron, kobe, michael jordan, lakers, celtics, dunk, smaç, üçlük, final four, bogdanovic, vesely, udoh, datome, sloukas, fbbasketbol, ginobili, steph curry, doncic, bryant, buzzer beater
Fenerbahçe: fenerbahçe, fenerbahce, fener, fenerli, aziz yıldırım, ali koç, kadıköy de maç, alex de souza, ülker arena
Galatasaray: galatasaray, cimbom, florya, metin oktay
Beşiktaş: beşiktaş maç, beşiktaş transfer, kara kartal, çarşı grubu, bjk, vodafone park, inönü stad
Trabzonspor: trabzonspor, trabzonlu taraftar
Voleybol: voleybol, volleyball, filenin sultan, vargas, eda erdem
Tenis: tenis, tennis, wimbledon, djokovic, federer, nadal, roland garros
Motor sporları: formula 1, formula1, f1, grand prix, hamilton, verstappen, motogp, schumacher, ferrari f1, rally, toprak razgatlıoğlu
Dövüş: boks, boxing, ufc, mma, güreş, wrestling, mike tyson, muhammed ali, judo, karate, conor mcgregor
Fitness: fitness, workout, gym, antrenman, egzersiz, bodybuilding, squat, deadlift, pilates, yoga, stretching, push up, koşu antrenman, maraton, marathon
Olimpiyat: olimpiyat, olympic, atletizm, jimnastik, gymnast, yüzme yarış
+ spor, maç, maçı, maçın, maçta, taraftar, tribün, stadyum, stadium, deplasman, derbi, hakem, forması, formalar, antrenör, coach, player of the, champions, şampiyon, takım, takımı, skor, federasyon, milli takım`],
  tasit: ["Araçlar", `
Araba: araba, otomobil, car, cars, bmw, mercedes, audi, porsche, ferrari, lamborghini, honda, toyota, volkswagen, renault, togg, tesla, tofaş, crash test, drift, horsepower, v8, supercar, suv, engine sound, lexus, manual transmission
Uçak: uçak, uçağı, airplane, aircraft, airline, flight, boeing, airbus, pilot, cockpit, kokpit, havalimanı, havaalanı, airport, thy, turkish airlines, uçak kaza, plane crash, pan am, concorde, f 16, jet, landing, takeoff
Motosiklet: motosiklet, motorcycle, motorbike, harley, yamaha, kawasaki, ducati, scooter
Tren ve metro: tren istasyon, treni, trenler, trenle, train, metro istasyon, metro hattı, metrobüs, subway, tramvay, tram, lokomotif, railway, marmaray
Otobüs ve taksi: otobüs, taksi, dolmuş, minibüs, uber, taksici, iett
Gemi: gemi, gemisi, ship, tekne, yacht, titanic, denizaltı, submarine, feribot, vapur, cruise
Bisiklet: bisiklet, bicycle, cycling, bike ride
Trafik: trafik, traffic, trafik kaza, sürücü, ehliyet, otopark, plaka
+ araç, vehicle, driving, şoför, kamyon, truck, traktör, helikopter, helicopter`],
  moda: ["Moda", `
Giyim: kombin, outfit, elbise, ceket, takım elbise, suit, menswear, streetwear, gömlek, pantolon, jeans, tshirt, sweatshirt, giyim, fashion, vintage clothing
Ayakkabı: ayakkabı, sneaker, sneakers, nike air, air jordan, yeezy, loafer, boots
Saat: rolex, omega watch, watches, kol saati, seiko, patek philippe, casio, wristwatch
Saç ve sakal: saç kesim, haircut, hairstyle, kuaför, berber, barber, sakal, beard, hair transplant
Makyaj ve bakım: makyaj, makeup, cilt bakım, skincare, parfüm, perfume, güzellik, beauty, ruj
+ moda, gucci, louis vuitton, prada, balenciaga, zara, runway, defile, vogue, takı, jewelry`],
  seyahat: ["Seyahat", `
Uçak bileti: uçak bileti, uçuş fiyat, cheap flights, ucuz uçak, ucuz bilet, bilet fiyat, skyscanner, layover
Konaklama: otel, hotel, airbnb, hostel, resort, bungalov
Kamp ve yürüyüş: kamp yap, camping, hiking, karavan, campervan, trekking, çadır, backpacking, likya yolu
Gezi rotası: gezilecek, gezi rehber, gezi rota, itinerary, places to visit, travel guide, hidden gem, seyahat rehber, görülmesi gereken, gidilecek
Yurt dışı: vize, schengen, passport, pasaport, visa free, abroad, avrupa turu, interrail
Deniz ve tatil: tatil, plaj, beach, ege sahil, bodrum tatil, vacation, holiday
+ seyahat, travel, trip, traveler, turist, tourist, destination, gezgin`],
  istanbul: ["Tarih", `
Eski İstanbul: eski istanbul, eskiistanbul, istanbul 19, eski beyoğlu, eski kadıköy, eski taksim, istanbul fotoğrafları arşivi, köprü 19, sirkeci garı, pangaltı, feriköy, halaskargazi, ~istanbul, ~şişli, ~beyoğlu, ~kadıköy, ~taksim, ~galata
Osmanlı: osmanlı, ottoman, padişah, sultan abdülhamid, sultan süleyman, yeniçeri, topkapı sarayı, abdülhamid, fatih sultan mehmet, sadrazam
Cumhuriyet dönemi: kurtuluş savaşı, atatürk 19, mustafa kemal, ismet inönü, adnan menderes, cumhuriyet dönemi, 12 eylül, 27 mayıs, 28 şubat, 6 7 eylül, varlık vergisi, köy enstitü
Dünya savaşları: world war, dünya savaşı, ikinci dünya, ww2, wwii, ww1, hitler, nazi, stalin, normandy, auschwitz, holocaust, berlin duvarı, soğuk savaş, cold war
Antik çağ: arkeoloji, archaeology, archeology, roma imparator, roman empire, ancient rome, antik yunan, ancient greek, ancient egypt, hitit, bizans, byzantine, mısır pirami, pompei, göbeklitepe, höyük, sümer, selçuklu
Nostalji: nostalji, nostalgia, 90 lar, 90lar, 80 ler, 80ler, 70 ler, 70li yıllar, çocukluğumuz, bir zamanlar, trt arşiv, eski reklam, eski türkiye, eski bayram, old school cool, childhood memories
Eski fotoğraf: eski fotoğraf, old photo, rare photo, vintage photo, renklendirilmiş, colorized, tarihi fotoğraf, historical photo, nadir fotoğraf
+ tarih boyunca, tarih yazım, tarihsel, tarihi eser, tarihte bugün, tarihçi, history, historic, historical, historian, yüzyıl, century, imparatorluğu, müze eser, arşivinden, yıllar önce, 1920, 1930, 1940, 1950, 1960, 1970, 1920ler, 1930lar, 1940lar, 1950ler, 1960lar, 1970ler`],
  mimari: ["Mimari", `
Bina: bina, binası, apartman, apartmanı, building, gökdelen, skyscraper, facade, cephe, konak, köşk, yalı, villa projesi
Mimar: mimar, mimarı, architect, mimar sinan, le corbusier, zaha hadid, frank lloyd, tadao ando
Şehir: kentsel dönüşüm, şehir planla, şehircilik, urbanism, urban planning, kaldırım, meydan düzenle, peyzaj, betonlaşma
Üslup: art deco, art nouveau, brutalist, brutalism, bauhaus, gotik, gothic, barok, neoklasik
Köprü ve yapı: köprü inşa, bridge design, baraj, tünel inşa, construction, inşaat, inşa edil
+ mimari, mimarlık, architecture, architectural, floor plan, kat planı, restorasyon, restoration`],
  ev: ["Ev", `
Dekorasyon: dekorasyon, home decor, interior design, iç mimar, mobilya, furniture, salon dekor, mid century, minimalist ev, interior, koltuk takım
Kendin yap: kendin yap, diy, handmade, el yapımı, marangoz, woodworking, carpentry, tamir, tadilat, renovation, ahşap, workshop build
Bitki ve bahçe: bahçe, garden, gardening, bitki bakım, houseplant, saksı, plants, çiçek bakım
Temizlik ve düzen: temizlik, cleaning, organizer, declutter, çamaşır, bulaşık, leke
+ homedecor, midcentury, dekoratif, koltuk, daire turu, musluk, prizler, kireç çözücü, buzdolabı, matkap, silikon, boya badana, evişleri, pratik bilgiler, faydalıbilgiler, faydalı bilgiler, nasıl tamir, how to replace, how to fix, plumbing, ev dekor, küçük ev, tiny house, house tour, ev turu, kiralık ev, ev sahibi, kiracı, örgü, knitting, crochet`],
  tasarim: ["Tasarım", `
Arayüz: ui design, ux design, uiux, uidesign, ux, figma, web design, app design, landing page, design system, prototype, framer
Logo ve marka: logo, logosu, logo design, branding, brand identity, kurumsal kimlik, amblem, arma tasar
Yazı tipi: tipografi, typography, typeface, font, fonts, hat sanatı, lettering, kaligrafi
Afiş ve grafik: afiş, poster design, graphic design, grafik tasarım, illustrator, illüstrasyon, illustration, kapak tasarım, infografik
Ürün tasarımı: product design, industrial design, endüstriyel tasarım, 3d print, 3d render, blender, concept design
+ tasarım, tasarladığı, tasarlanan, tasarlamış, designer, tasarımcı, design, renk paleti, color palette, adobe, photoshop, canva, dribbble, behance, after effects, motion graphics`],
  sanat: ["Sanat", `
Resim: ressam, painter, painting, yağlı boya, oil painting, suluboya, watercolor, tablosu, tuval, van gogh, picasso, salvador dali, rembrandt, caravaggio, frida kahlo, osman hamdi, monet, hopper, abidin dino, bedri rahmi, minyatür, fikret mualla
Çizim: çizim, drawing, sketch, eskiz, karakalem, karikatür, karikatürist, çizgi roman, comics, pixel art, digital art, manga
Heykel: heykel, heykeli, sculpture, sculptor, statue, michelangelo, bernini, rodin, mermer
Sergi ve müze: sergi, sergisi, exhibition, art gallery, sanat galeri, müze, museum, louvre, istanbul modern, pera müzesi, bienal, biennial
Sokak sanatı: graffiti, grafiti, street art, mural, banksy, duvar resmi
El sanatı: cam işçiliği, glassblowing, glass art, seramik, ceramic, pottery, çömlek, ebru sanatı, craftsmanship, handcrafted, dokuma, origami
Dans ve sahne: dans, dance, dancer, bale, ballet, choreography, koreografi, performance art
+ diorama, linolbaskı, calligraphy, tattoo, dövme, embroidery, mosaic, mozaik, resmi yaptı, resim sanat, da vinci, klimt, dali, frida, çağdaş sanat, çizdi, çizer, sanat, sanatı, sanatçı, artwork, artist, art, sanat eseri, enstalasyon, installation art, basquiat, warhol, hokusai, rönesans, renaissance, avangard, sürreal, surreal`],
  foto: ["Fotoğraf", `
Kamera: kamera, camera, canon, nikon, sony alpha, lens, objektif, leica, fujifilm, diyafram, enstantane, polaroid, gopro, drone çekim, drone footage
Fotoğrafçı: fotoğrafçı, photographer, ara güler, magnum photos, cartier bresson, photograph by, fotoğraf sanatçı, foto muhabir
Sokak: street photo, sokak fotoğraf, street photography
Analog: analog fotoğraf, film photography, 35mm, kodak, portra, darkroom, negatif film
Düzenleme: lightroom, premiere pro, video edit, color grading, preset, video kurgu
+ streetphotography, shutter speed, aperture, dslr, sony a7, fotoğraf, photography, photo, photograph, long exposure, kompozisyon, portrait, portre, kadraj, manzara fotoğraf, selfie`],
  yazilim: ["Teknoloji", `
Yapay zekâ: yapay zeka, chatgpt, openai, claude, gemini, midjourney, llm, ai, artificial intelligence, machine learning, stable diffusion, anthropic, prompt, copilot, grok, deepseek, vibecoding, vibe coding, agent, agents, deepfake
Yazılım: yazılım, kodlama, programlama, developer, programming, coding, software, javascript, python, github, frontend, backend, open source, react, docker, css, html, api, database, linux, kod yaz, algorithm, algoritma
Telefon: iphone, android, samsung, xiaomi, nokia, akıllı telefon, smartphone, huawei, ios, telefon, whatsapp
Bilgisayar: bilgisayar, laptop, macbook, windows, ekran kart, gpu, cpu, nvidia, intel, amd, klavye, keyboard, mouse, monitor, ssd, ram bellek, pc build
İnternet: internet hız, adil kullanım, akk, wifi, türk telekom, turkcell, superonline, fiber, vpn, google, twitter, facebook, instagram algorit, sosyal medya, social media, wikipedia, youtube premium, algoritması, web sitesi, browser
Uygulama: uygulama, uygulaması, app store, google play, mobile app, notion, obsidian, saas, extension, eklenti
Güvenlik: hacker, siber güvenlik, cybersecurity, phishing, şifre, password, veri sızıntı, data breach, malware
Robot ve cihaz: robot, robotics, gadget, drone, smart home, akıllı ev, akıllı saat, apple watch, vr, headset, raspberry pi, arduino, tesla optimus
+ teknoloji, technology, tech, apple, microsoft, meta quest, elon musk, startup, dijital, digital, silicon valley, bug, hata kod, update, güncelleme`],
  bilim: ["Bilim", `
Uzay: uzay, space, nasa, spacex, astronomi, astronomy, galaksi, galaxy, black hole, kara delik, hubble, james webb, mars gezegen, planet, gezegen, solar system, güneş sistemi, asteroid, rocket, roket, moon landing, astronot, astronaut
Fizik: fizik, physics, kuantum, quantum, einstein, isaac newton, feynman, thermodynamics, nükleer, nuclear, atom bomba
Biyoloji ve evrim: biyoloji, biology, evrim, evolution, dna, genetik, genetics, dinozor, dinosaur, fosil, fossil, bakteri, bacteria, charles darwin, homo sapiens, neandertal, avcı toplayıcı
Kimya: kimya, chemistry, chemical, periodic table
Matematik: matematik, math, mathematics, geometri, geometry, denklem, equation, teorem, theorem, istatistik, statistics, calculus, probability
Harita ve coğrafya: harita, haritası, map of, coğrafya, geography, maps, nüfus yoğunluk, population map
Beyin: beyin, brain, neuroscience, nörobilim, nöron
Mühendislik: mühendis, engineering, engineer, inventions, icat, invention, how it works, nasıl çalışır, mekanizma
+ bilim, bilimsel, bilim insanı, science, scientific, scientist, deneyi, experiment, araştırma, araştırmacı, celal şengör, carl sagan, stephen hawking, tübitak, evrim ağacı, laboratuvar, simulation, dilbilim, linguistics, etimoloji, etymology`],
  kitap: ["Kitap", `
Edebiyat: edebiyat, romanı, literature, novel, dostoyevski, dostoevsky, tolstoy, kafka, orhan pamuk, yaşar kemal, sabahattin ali, oğuz atay, camus, orwell, beckett, öykü, savaş ve barış, yusuf atılgan
Şiir: şiir, şiiri, şair, poem, poetry, nazım hikmet, cemal süreya, turgut uyar, edip cansever, orhan veli, attila ilhan, ahmed arif, dizeleri
Felsefe: felsefe, philosophy, philosopher, nietzsche, hegel, platon, sokrates, socrates, aristo, spinoza, schopenhauer, wittgenstein, foucault, adorno, sartre, stoic, marcus aurelius, zizek, diyalektik, varoluş, ontoloji, epistemoloji
Siyasal düşünce: marx, marksizm, marxism, marxist, lenin, kapital, engels, materyalizm, sosyoloji, sosyolog, sociology, frankfurt okulu, gramsci, kapitalizm, capitalism, komünizm
Kitap önerisi: kitap önerisi, okuma listesi, reading list, book recommendation, okunması gereken, kitap tavsiye, books to read
Alıntı: alıntı, quote, quotes, özlü söz
+ filozof, marksist, horkheimer, walter benjamin, althusser, bourdieu, deleuze, derrida, lacan, kant, heidegger, chomsky, edward said, hannah arendt, judith butler, iletişim yayın, ayrıntı yayın, aziz nesin, hakikat, ahlak felsefesi, ideoloji, aydınlanma, modernite, postmodern, neoliberal, ulus devlet, oryantalizm, kitap, kitabı, kitabın, kitabını, kitapları, kitapçı, book, books, yazarı, yazarlar, author, yayınları, yayınevi, kütüphane, library, çeviri, çevirmen, okudum, okuyorum, sahaf`],
  egitim: ["Eğitim", `
Dil öğrenme: ingilizce, english grammar, vocabulary, ielts, toefl, almanca öğren, duolingo, language learning, dil öğren, kelime ezber, phrasal, speaking practice
Üniversite: üniversite, üniversitesi, university, akademik, akademisyen, yüksek lisans, doktora, lisans, tez yaz, phd, professor, profesör, rektör, erasmus, burslu, hacettepe, odtü, boğaziçi üni
Okul ve sınav: okul, öğretmen, öğrenci, sınav, ösym, yks, kpss, lgs, müfredat, student, teacher, school, ödev, homework, meb
Ders ve kurs: ders, dersleri, course, tutorial, online eğitim, udemy, coursera, webinar, seminer, konferans, lecture, khan academy, öğreten, learn how to, roadmap
+ bilgi üniversitesi, english, learnenglish, sempozyum, workshop, tyt, nesin köyü, ali nesin, matematik köyü, akademi, tezi, makale, makalesi, makaleler, sat math, dilbilgisi, eğitim, eğitimi, education, çalışma tekniği, study tips, pomodoro, not alma, ders çalış`],
  saglik: ["Sağlık", `
Beslenme: beslenme, diyet, diet, protein, kalori, calorie, vitamin, magnesium, magnezyum, obezite, kilo ver, weight loss, creatine, intermittent fasting, şeker hastalı, insulin, insülin
Ruh sağlığı: psikoloji, psychology, psikolog, psikiyatr, terapi, therapy, depresyon, depression, anksiyete, anxiety, adhd, dehb, narsis, narcissis, panik atak, travma, trauma, mental health, freud, carl jung
Hastalık ve tedavi: hastalık, tedavi, hastane, hospital, doktor, doctor, ameliyat, surgery, kanser, cancer, kalp krizi, heart attack, ilaç, medicine, ağrısı, pain relief, eczane, semptom, belirtileri, tansiyon
Salgın: covid, corona, korona, pandemi, pandemic, aşısı, aşılar, vaccine, karantina, quarantine, maske takt
Uyku: uyku, sleep, insomnia, melatonin
Ağrı ve duruş: posture, duruş bozuk, bel ağrısı, boyun ağrısı, back pain, fizik tedavi, physiotherapy, mobility exercise
+ psikanaliz, hastalığı, tıp, tıbbi, hekim, antibiyotik, sağlık, sağlığı, health, healthy, wellness, skin problem, bağışıklık, bağırsak, hormone, testosterone, diş hekim, sigara bırak, zehirlen`],
  is: ["İş hayatı", `
Ofis: ofis, office, plaza, beyaz yakalı, toplantı, meeting, mesai, mail at, patron, my boss, iş yeri, iş arkadaş, coworker, excel, linkedin, plaza dili
Kariyer: kariyer, career, iş ilanı, iş görüşmesi, mülakat, job interview, özgeçmiş, resume, cv hazır, insan kaynakları, ik uzmanı, maaş, salary, remote work, uzaktan çalış, işe alım
Girişim: girişim, girişimci, entrepreneur, founder, cofounder, startup kur, side hustle, yatırım aldı, small business
Pazarlama: pazarlama, marketing, seo, reklam metni, copywriting, satış, sales, müşteri, customers, your ad, dijital pazarlama, content creator, influencer
Verimlilik: productivity, üretkenlik, zaman yönetimi, time management, to do list, habit, alışkanlık
+ iş hayatı, işveren, çalışan hak, ceo, freelance, freelancer, yönetici, şirket kültür, istifa mail, business`],
  ekonomi: ["Ekonomi", `
Döviz ve altın: dolar, dolar kuru, euro kuru, döviz, altın fiyat, gram altın, gold price, silver bar, exchange rate, türk lirası, faiz karar
Borsa: borsa, hisse, hisse senedi, temettü, bist, bist100, stock market, stocks, wall street, nasdaq, warren buffett, halka arz, dividend
Kripto: bitcoin, btc, ethereum, kripto, crypto, blockchain, coin, altcoin, binance, nft, thodex, dogecoin
Enflasyon ve zam: enflasyon, inflation, zam, zammı, zamlar, hayat pahalı, asgari ücret, emekli maaş, geçim, fiyatı, fiyatlar, tüik, yoksulluk, açlık sınırı, alım gücü
Vergi: vergi, vergisi, kdv, ötv, tax, taxes, maliye, stopaj
Emlak: emlak, konut fiyat, kira artış, real estate, mortgage, konut kredi, ev fiyat
+ zam geldi, emekli, imf, faiz, yoksul, fonlar, pblk, emeklilik fon, hedge fund, trading, trader, traders, investment bank, private equity, billionaire, millionaire, ekonomi, ekonomik, economy, economics, economist, ekonomist, merkez bankası, tcmb, resesyon, recession, yatırım, yatırımcı, investing, investor, finans, finance, banka, bankası, kredi, bütçe, milyar dolar, milyon dolar, ihale, holding, ihracat, ithalat, cari açık, işsizlik`],
  haber: ["Gündem", `
Son dakika: son dakika, sondakika, breaking, flaş, flaş gelişme, haber ver
Yargı ve polis: gözaltı, gözaltına, tutuklan, tutuklandı, tahliye, mahkeme, mahkemesi, savcı, savcılık, iddianame, duruşma, hapis, cezaevi, soruşturma, polis, polisi, polisler, emniyet, beraat, avukat, baro, davası, yargıtay, danıştay, jandarma, serbest bırak
Suç: cinayet, cinayeti, öldürüldü, öldürülen, katil, katledil, dolandır, hırsız, mafya, uyuşturucu, tecavüz, taciz, silahlı saldırı, murder, serial killer, seri katil, şüpheli, bıçakla, narin, susurluk
Deprem ve afet: deprem, earthquake, afad, enkaz, orman yangın, yangın, sel felaket, naci görür, heyelan, tsunami, kandilli
Medya: gazeteci, gazeteciler, gazetecilik, gazetesi, basın, basın özgür, sansür, manşet, rtük, haberci, medya, medyası, muhabir, anadolu ajansı, röportaj, journalism, köşe yazı
Ölüm ve anma: hayatını kaybet, yaşamını yitir, vefat, başsağlığı, cenaze, rahmetle, saygıyla an, taziye, anısına, toprağa veril
Kadın ve çocuk: kadın cinayet, istanbul sözleşme, kadına şiddet, çocuk istismar, feminist, 8 mart
Hayvan hakları ve çevre: ağaç kesim, maden faciası, kaz dağları, iklim krizi, climate change, çevre kirli, sokak hayvanları yasa
+ haber, haberleri, news, gündem, valilik, kaymakam, belediye, belediyesi, belediyenin, itfaiye, ambulans, iddia, açıkladı, açıklaması, skandal, kaza, kazası, yaralı, patlama, ihbar, zabıta, facia, soma, vatandaş, eylem yap, grev, sendika`],
  siyaset: ["Siyaset", `
Seçim: seçim, seçimi, seçimleri, seçmen, sandık, ysk, referandum, election, oy oran, oy ver, oyu, oylar, ballot, aday, adayı, mazbata, anket, miting
Partiler: chp, akp, ak parti, akparti, mhp, hdp, dem parti, iyi parti, dbp, saadet parti, bbp, muhalefet, iktidar, parti, partisi, partinin, partili
Meclis: meclis, meclisi, tbmm, milletvekil, vekil, vekili, dokunulmazlık, anayasa, kanun teklif, torba yasa, cumhurbaşkanı, başbakan, bakanı, bakanlığı, kabine, khk, kayyum, kayyım
Kürt meselesi: kürt, kürtler, kürdistan, kürtçe, demirtaş, selahattin demirtaş, tahir elçi, roboski, cizre, sur, silopi, kobane, pkk, barış süreci, çözüm süreci, ahmet türk, öcalan, amed, dersim, diyarbakır, rojava, leyla zana
Belediyeler: imamoğlu, ekrem imamoğlu, ibb, mansur yavaş, büyükşehir, belediye başkan, ankapark, melih gökçek
Darbe ve FETÖ: 15 temmuz, darbe, fetö, cemaat, ergenekon, balyoz davası, ohal
Eylem ve hak: gezi parkı, protesto, demokrasi, democracy, özgürlük, insan hakları, human rights, faşist, faşizm, fascist, fascism, ırkçı, racist, racism, laik, adalet yürüyüş, 1 mayıs, aihm, aym
+ atatürk, adalet, cumhuriyet halk, hrant, demirta, tahirelçi, katledi, adil yargılan, hukuksuz, hukuk devleti, direniş, suruç, süleyman soylu, berkin elvan, berkin, madımak, sivas katliam, gazetecilere özgürlük, tutuklu gazeteci, kadri gürsel, nedim şener, can dündar, sırrı süreyya, sedat peker, işkence, oy kullan, cumhurbaşkan, kamu, yolsuzluk, sol parti, komünist, liberal, islamcı, imam hatip, tarikat, işçi, işçiler, işçilerin, greve, emekçi, asker, askeri, savaşa hayır, barış için, ifade özgürlüğü, basın özgürlüğü, vatan hain, vatan, millet, milletin, muhalif, ülkede, ülkeyi, ülkenin, turkish government, gezi direnişi, geziparkı, direngezi, barikat, barış imzacı, barış akademisyen, boğaziçi üniversitesi, boğaziçi direniş, aşağıbakmayacağız, melih bulu, osman kavala, kavala, nuriye, semih özakça, nuriye gülmen, cumartesi anneleri, hizbullah, bahoz, abdullah gül, ali babacan, bülent arınç, bekir bozdağ, gökçek, kemal kılıçdaroğlu, perinçek, cumhur ittifak, millet ittifak, altılı masa, hdpistanbul, hdpli, chp li, akp li, akp nin, chp nin, hdp nin, mhp nin, rt erdoğan, rterdogan, eczozgurozel, hayır de, hayırdiyoruz, hayır cephe, yasayı geri çek, ahmet hakan, hilal kaplan, siyaset, siyasi, siyasetçi, siyasal, erdoğan, tayyip, kılıçdaroğlu, bahçeli, özgür özel, akşener, soylu, davutoğlu, binali yıldırım, meral akşener, ümit özdağ, muharrem ince, deniz baykal, ahmet şık, politics, politician, reis, yandaş, istifa, hükümet, devlet, sosyalist, solcu, sağcı, ülkücü, milliyetçi, diktatör, koalisyon, atatürkçü, diyanet, siyasal islam`],
  dunya: ["Dünya", `
ABD: trump, biden, obama, clinton, kamala, white house, beyaz saray, abd başkan, congress, senate, republicans, democrats, maga, supreme court, pentagon, fbi, cia, us attorney, bernie sanders
Orta Doğu: israil, israel, filistin, palestine, gazze, gaza, netanyahu, suriye, syria, esad, assad, iran, ırak, iraq, işid, isis, hamas, lübnan, suudi, saudi, khashoggi, kaşıkçı, mursi, idlib, afrin, yemen, afganistan, taliban
Rusya ve Ukrayna: rusya, russia, russian, putin, ukrayna, ukraine, zelensky, kiev, moskova, kremlin
Avrupa: avrupa birliği, european union, macron, merkel, brexit, almanya başbakan, fransa cumhurbaşkan, yunanistan başbakan, avrupa parlamento, boris johnson, le pen, juncker
Göç: mülteci, mülteciler, refugee, refugees, sığınmacı, göçmen, immigrants, suriyeliler
Savaş: savaş suç, war crimes, ateşkes, ceasefire, genocide, soykırım, nato, füze saldırı, missile, airstrike, drone strike, işgal
Uzak Doğu: china, çin, xi jinping, japan, japonya, north korea, kuzey kore, south korea, hindistan, india
+ government, iç savaş, ypg, president, protest, minister, abd, kobani, barzani, savaş, birleşmiş milletler, united nations, prime minister, parliament, dışişleri, büyükelçi, konsolos, ambassador, foreign policy, dış politika, venezuela, brezilya devlet`],
  iliski: ["İlişkiler", `
Aşk: sevgilim, sevgilisi, sevgili, eski sevgili, first date, breakup, aşkım, aşkın, aşkı ilan, aşık ol, girlfriend, boyfriend, my ex, tinder, flört, sevgililer günü, relationship, dating
Evlilik: evlen, evlendi, evlilik, evli, boşan, düğün, wedding, my wife, my husband, karısını, karısının, karısına, kocası, married, nişanlı, gelin damat, nikah
Aile: annem, babam, anneannem, babaannem, dedem, anneler günü, babalar günü, ablam, abim, family, my mom, my dad, parents, akraba, kaynana, kayınvalide
Çocuk: bebek, baby, hamile, pregnant, kızım, oğlum, my kid, my daughter, my son, ebeveyn, parenting, toddler, newborn
Arkadaşlık: arkadaşım, dostluk, friendship, best friend`],
  mizah: ["Mizah", `
Caps: caps, capsi, meme, memes, hmmm, shitpost
Skeç ve stand-up: stand up, standup, comedian, komedyen, skeç, sketch comedy, cem yılmaz, comedy, snl, parodi, parody, olacak o kadar
Şaka: şaka, prank, troll, trol, trolle, zaytung, espri, joke, jokes
Komik video: funny, komik, hilarious, lmao, lol, gülmekten, güldüm, güldürdü, try not to laugh, epic fail
Absürt haber: absürt, absurd, bizarre, burhan altıntop
+ mizah, humor, humour, kahkaha, gülüyorum, sjsj, asdf, ahahah, hahaha, random güldü`],
  hayat: ["Günlük hayat", `
Selam ve teşekkür: günaydın, iyi geceler, iyi bayramlar, teşekkürler, teşekkür ederim, thank you all, tebrikler, hoş geldin, iyi haftalar, congratulations, congrats
Kutlama: doğum günü, doğum günüm, happy birthday, mutlu yıllar, happy new year, yeni yıl, kutlu olsun, iyi ki doğdun
Dert ve düşünce: kendimi, bana göre, canım sıkıl, yalnızlık, hayatta, hayatım, uyuyam, düşünüyorum da, insan bazen, yorgun, mutsuz, bıktım
Şehirde yaşam: komşu, market sıra, metroda, vapurda, sokakta yürür, kargo, esnaf, apartman yönetici, hava durumu, kar yağ, yağmur yağ, elektrik kesinti
+ bugün evde, pazar sabah, hafta sonu, akşam akşam, bu sabah, dün gece`],
  urun: ["Markalar", `
Reklam: reklam, reklamı, reklamları, reklam film, commercial, ad campaign, super bowl ad, slogan, kampanyası, viral reklam
İndirim: indirim, indirimli, kupon, black friday, efsane cuma, discount, promosyon, kampanya
Ürün inceleme: ürün inceleme, product review, unboxing, kutu açılım, fiyat performans, worth buying, aliexpress, ürün tavsiye
Müşteri hizmeti: müşteri hizmet, customer service, yurtiçi kargo, trendyol, hepsiburada, yemeksepeti, turkcellhizmet, iade et, şikayetvar
+ marka, markası, markanın, brands, rebranding, amazon prime, ikea, a101, migros, bim market, şok market, nike, adidas, lego, alışveriş, shopping, mağaza`],
  doga: ["Doğa", `
Manzara: manzara, landscape, scenery, gün batımı, sunset, sunrise, gün doğumu, kuzey ışık, aurora borealis, northern lights
Deniz ve göl: salda gölü, van gölü, abant, lake, waterfall, şelale, ocean waves, okyanus, dalga, nehir, river
Dağ ve orman: dağ, dağı, mountain, orman, forest, everest, vadi, kanyon, canyon, milli park, national park, ağaçlar
Hava olayı: fırtına, storm, tornado, lightning, şimşek, volcano, yanardağ, volkan, hurricane, kasırga, kar fırtına
Çiçek ve mantar: çiçek, flowers, tulip, lale, mor salkım, lavanta, mushroom, mantar, sakura
+ doğa, nature, amazing nature, planet earth, mevsim`],
};
// Bizim koyduğumuz eski adlar. Kullanıcı adı değiştirdiyse yenisi uygulanmaz.
const OLD_NAMES = {
  mekan: ["Tarihi yerler ve olay mekânları"], hayvan: ["Hayvanlar", "Kedi, köpek ve diğer hayvanlar"], yemek: ["Yemek ve tarif", "Yemek ve mekân"], muzik: ["Müzik"],
  film: ["Film ve dizi", "Film, dizi ve Yeşilçam"], oyun: ["Oyun", "Oyun ve CS2"], spor: ["Spor ve sağlık", "Spor"], tasit: ["Araba, uçak ve motor"], moda: ["Moda ve güzellik", "Moda ve giyim"],
  seyahat: ["Seyahat", "Gezi ve seyahat"], istanbul: ["Eski İstanbul ve nostalji"], mimari: ["Ev, mimari ve dekorasyon"], ev: ["Ev ve dekorasyon"], tasarim: ["Tasarım ve sanat", "Tasarım, sanat ve fotoğraf"],
  yazilim: ["Yazılım ve teknoloji"], bilim: ["Bilim ve eğitim", "Bilim, kitap ve eğitim"], is: ["Ekonomi ve iş", "İş ve plaza hayatı"], haber: ["Haber ve gündem"], iliski: ["İlişki ve aile"], mizah: ["Mizah"], urun: ["Marka, reklam ve alışveriş"],
};
