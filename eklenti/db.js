"use strict";
// Tüm veriler Firefox'un bu eklentiye ayırdığı yerel veritabanında durur.
const DB = (() => {
  let opening;
  const wrap = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const done = tx => new Promise((ok, no) => {
    tx.oncomplete = () => ok();
    tx.onerror = tx.onabort = () => no(tx.error || new Error("Veritabanı işlemi tamamlanamadı"));
  });
  function open() {
    return opening ||= new Promise((ok, no) => {
      const r = indexedDB.open("arsivim", 2);
      r.onupgradeneeded = () => {
        const make = (n, o) => { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, o); };
        make("items", { keyPath: "id" }); make("thumbs"); make("meta");
        make("big"); make("video"); // büyük resimler (gönderi başına bir dizi) ve saklanan videolar
      };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; ok(r.result); };
      r.onerror = () => { opening = null; no(r.error); };
    });
  }

  function merge(old, inc) {
    const it = { ...old };
    // "rich": metin platformun kendi verisinden geldi, sayfadan okunandan daha güvenilir.
    if (inc.text && (!it.text || (inc.rich && !it.rich) || (!!inc.rich === !!it.rich && inc.text.length > it.text.length))) {
      it.text = inc.text;
      if (inc.rich) it.rich = true;
    }
    for (const k of ["author", "authorName", "date", "thumb", "kind", "likedAt", "detail", "desc", "media", "video", "chain", "thread", "picText", "picRead", "filled", "pic", "geo", "looked", "dated", "topic", "links", "eyes", "eyesAt", "eyesCat"]) if (!it[k] && inc[k]) it[k] = inc[k];
    for (const k of ["fav", "later", "note", "place", "seen", "kept"]) if (!it[k] && inc[k]) it[k] = inc[k];
    for (const k of ["lists", "tags", "cols"]) if (inc[k]) it[k] = [...new Set([...(it[k] || []), ...inc[k]])];
    return it;
  }

  // Dönen dizi: her kayıt için { id, isNew } (isNew: bu listede ilk kez görülüyor)
  async function upsert(batch, reorder) {
    stale();
    const tx = (await open()).transaction("items", "readwrite");
    const finished = done(tx);
    const st = tx.objectStore("items");
    const out = [];
    for (const inc of batch) {
      const old = await wrap(st.get(inc.id));
      const isNew = !old || inc.lists.some(l => !old.lists.includes(l));
      let it;
      if (old) {
        it = merge(old, inc);
        if (inc.likedAt) it.order = inc.likedAt;
        else if (reorder && !it.likedAt) it.order = inc.order;
      } else {
        it = { text: "", author: "", ...inc, order: inc.likedAt || inc.order || Date.now(), addedAt: Date.now() };
      }
      st.put(it);
      out.push({ id: inc.id, isNew });
    }
    await finished;
    stale();
    return out;
  }

  const patch = (ids, change) => patchMany(ids.map(id => [id, change]));
  /* list: [kimlik, değişiklik]. Hepsi tek işlemde yazılır. */
  async function patchMany(list) {
    stale();
    const tx = (await open()).transaction("items", "readwrite");
    const finished = done(tx);
    const st = tx.objectStore("items");
    for (const [id, change] of list) {
      const it = await wrap(st.get(id));
      if (it) st.put({ ...it, ...change });
    }
    await finished;
    stale();
  }

  async function get(store, key) { return wrap((await open()).transaction(store).objectStore(store).get(key)); }
  async function put(store, key, val) {
    if (store === "items") stale();
    const tx = (await open()).transaction(store, "readwrite");
    const finished = done(tx);
    if (store === "items") tx.objectStore(store).put(val); else tx.objectStore(store).put(val, key);
    await finished;
    if (store === "items" || key === "settings") stale();
  }
  /* list: [depo, anahtar, değer]. Hepsi tek işlemde yazılır. */
  async function putMany(list) {
    if (!list.length) return;
    const tx = (await open()).transaction([...new Set(list.map(x => x[0]))], "readwrite"), finished = done(tx);
    for (const [store, key, val] of list) tx.objectStore(store).put(val, key);
    await finished;
  }
  /* Okuyup değiştirip yazar, hepsi tek işlemde: araya giren başka bir yazma kaybolmaz. */
  async function change(store, ids, how) {
    const tx = (await open()).transaction(store, "readwrite"), finished = done(tx), st = tx.objectStore(store);
    for (const id of ids) {
      const val = how(id, await wrap(st.get(id)));
      if (store === "items") st.put(val); else st.put(val, id);
    }
    await finished;
    if (store === "items" || ids.includes("settings")) stale();
  }
  async function putItems(items) {
    stale();
    const tx = (await open()).transaction("items", "readwrite");
    const finished = done(tx);
    for (const it of items) tx.objectStore("items").put(it);
    await finished;
    stale();
  }
  async function clear(store, key) {
    if (store === "items") stale();
    const tx = (await open()).transaction(store, "readwrite"), finished = done(tx);
    if (key === undefined) tx.objectStore(store).clear(); else tx.objectStore(store).delete(key);
    await finished;
    if (store === "items") stale();
  }
  /* Arka plandaki işler açılışta art arda arşivin tamamına bakar; büyük arşivde her okuma uygulamayı bir an durdurur.
     Bu yüzden aynı kopyayı paylaşırlar. Buradan bir şey yazılınca ya da bir dakika geçince yeniden okunur. Yalnızca bakmak içindir. */
  let copy = null, drop = 0;
  const forget = () => { copy = null; clearTimeout(drop); };
  // Uygulama penceresi de yazar: her yazma öteki tarafa haber verilir.
  const wire = new BroadcastChannel("arsivim-yazildi");
  wire.onmessage = forget;
  const stale = () => { forget(); wire.postMessage(1); };
  function glance() {
    if (!copy) { const mine = copy = all(); mine.catch(forget); clearTimeout(drop); drop = setTimeout(forget, 60e3); }
    return copy;
  }
  async function all() { return wrap((await open()).transaction("items").objectStore("items").getAll()); }
  async function keys(store) { return wrap((await open()).transaction(store).objectStore(store).getAllKeys()); }
  async function scans() {
    const st = (await open()).transaction("meta").objectStore("meta");
    const range = IDBKeyRange.bound("scan:", "scan:\uffff");
    const [keys, vals] = await Promise.all([wrap(st.getAllKeys(range)), wrap(st.getAll(range))]);
    return Object.fromEntries(keys.map((k, i) => [k.slice(5), vals[i]]));
  }
  return { upsert, patch, patchMany, change, get, put, putMany, putItems, clear, all, keys, scans, merge, glance, forget };
})();
