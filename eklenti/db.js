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
    for (const k of ["author", "authorName", "date", "thumb", "kind", "likedAt", "detail", "desc", "media", "video", "chain", "thread", "picText", "picRead", "filled", "pic", "geo", "looked", "dated", "topic"]) if (!it[k] && inc[k]) it[k] = inc[k];
    for (const k of ["fav", "later", "note", "place"]) if (!it[k] && inc[k]) it[k] = inc[k];
    for (const k of ["lists", "tags", "cols"]) if (inc[k]) it[k] = [...new Set([...(it[k] || []), ...inc[k]])];
    return it;
  }

  // Dönen dizi: her kayıt için { id, isNew } (isNew: bu listede ilk kez görülüyor)
  async function upsert(batch, reorder) {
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
    return out;
  }

  async function patch(ids, change) {
    const tx = (await open()).transaction("items", "readwrite");
    const finished = done(tx);
    const st = tx.objectStore("items");
    for (const id of ids) {
      const it = await wrap(st.get(id));
      if (it) st.put({ ...it, ...change });
    }
    await finished;
  }

  async function get(store, key) { return wrap((await open()).transaction(store).objectStore(store).get(key)); }
  async function put(store, key, val) {
    const tx = (await open()).transaction(store, "readwrite");
    const finished = done(tx);
    if (store === "items") tx.objectStore(store).put(val); else tx.objectStore(store).put(val, key);
    await finished;
  }
  async function putItems(items) {
    const tx = (await open()).transaction("items", "readwrite");
    const finished = done(tx);
    for (const it of items) tx.objectStore("items").put(it);
    await finished;
  }
  async function clear(store, key) {
    const tx = (await open()).transaction(store, "readwrite"), finished = done(tx);
    if (key === undefined) tx.objectStore(store).clear(); else tx.objectStore(store).delete(key);
    await finished;
  }
  async function all() { return wrap((await open()).transaction("items").objectStore("items").getAll()); }
  async function keys(store) { return wrap((await open()).transaction(store).objectStore(store).getAllKeys()); }
  async function scans() {
    const st = (await open()).transaction("meta").objectStore("meta");
    const range = IDBKeyRange.bound("scan:", "scan:\uffff");
    const [keys, vals] = await Promise.all([wrap(st.getAllKeys(range)), wrap(st.getAll(range))]);
    return Object.fromEntries(keys.map((k, i) => [k.slice(5), vals[i]]));
  }
  return { upsert, patch, get, put, putItems, clear, all, keys, scans, merge };
})();
