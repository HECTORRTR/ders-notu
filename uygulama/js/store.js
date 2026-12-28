'use strict';
{
// Kayıt katmanı. Her değişiklik önce bu tarayıcıya (IndexedDB), sonra hesaba bağlı veritabanına yazılır.
// Yollar: lib/folders · notes/{id} · notes/{id}/pages/{pid} · parts/{id} (büyük sayfa parçaları) · files/{key}
const ST = window.ST = { status: 'load', onStatus() {}, onNotes() {}, onPage() {}, onFile() {}, notes: new Map(), folders: null, cloud: null, ready: false };
const DEFAULT_FOLDERS = [{ id: 'statik', name: 'Statik' }, { id: 'termo', name: 'Termodinamik' }];
const uid = ST.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/* ---------- IndexedDB (yoksa bellek) ---------- */
let idb = null; const mem = { docs: new Map(), dirty: new Map(), blobs: new Map() };
const openIdb = () => new Promise(res => {
  try {
    const r = indexedDB.open('ders-notu', 1);
    r.onupgradeneeded = () => ['docs', 'dirty', 'blobs'].forEach(s => r.result.createObjectStore(s));
    r.onsuccess = () => { idb = r.result; res(); }; r.onerror = r.onblocked = () => res();
  } catch { res(); }
});
const tx = (s, mode, f) => new Promise((res, rej) => { try { const t = idb.transaction(s, mode), q = f(t.objectStore(s)); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error); } catch (e) { rej(e); } });
const L = {
  get: (s, k) => idb ? tx(s, 'readonly', o => o.get(k)) : Promise.resolve(mem[s].get(k)),
  put: (s, k, v) => idb ? tx(s, 'readwrite', o => o.put(v, k)) : (mem[s].set(k, v), Promise.resolve()),
  del: (s, k) => idb ? tx(s, 'readwrite', o => o.delete(k)) : (mem[s].delete(k), Promise.resolve()),
  all: async (s, pre) => {
    if (!idb) return [...mem[s]].filter(([k]) => k.startsWith(pre));
    const r = pre ? IDBKeyRange.bound(pre, pre + '\uffff') : undefined;
    const [k, v] = await Promise.all([tx(s, 'readonly', o => o.getAllKeys(r)), tx(s, 'readonly', o => o.getAll(r))]); return k.map((x, i) => [x, v[i]]);
  },
};
ST.local = L;

/* ---------- durum ---------- */
const dirty = new Map(); // yol -> 'set' | 'del' | 'file'
let err = null, connecting = true;
const setStatus = () => {
  const s = err === 'full' ? 'full' : err ? 'retry' : ST.cloud ? (dirty.size ? 'saving' : 'saved') : connecting ? 'connect' : 'local';
  if (s !== ST.status) { ST.status = s; } ST.onStatus(ST.status);
};
ST.pending = () => dirty.size;

/* ---------- buluta gönderme ---------- */
const timers = new Map(), busy = new Set(); let back = 0;
const queue = (path, ms = 900) => { if (!ST.cloud) return; clearTimeout(timers.get(path)); timers.set(path, setTimeout(() => push(path), ms)); };
const LIMIT = 200000;
const encodePage = async (path, d) => {
  const s = JSON.stringify(d.els), bytes = new Blob([s]).size;
  if (bytes < LIMIT) return { n: d.n, u: d.u, els: d.els, parts: null };
  // 256 KB belge sınırı: büyük sayfa parçalara bölünür, ana belge en son yazılır
  const ids = [], step = Math.max(20000, Math.floor(LIMIT * s.length / bytes * .9));
  for (let i = 0; i < s.length; i += step) { const id = uid(); await ST.cloud.doc('parts/' + id).set({ s: s.slice(i, i + step), p: path }); ids.push(id); }
  return { n: d.n, u: d.u, els: null, parts: ids };
};
const decodePage = async d => {
  if (!d.parts) return d;
  const s = (await Promise.all(d.parts.map(id => ST.cloud.doc('parts/' + id).get()))).map(x => { if (!x.exists) throw { code: 'unavailable' }; return x.data().s; }).join('');
  return { ...d, els: JSON.parse(s), parts: null };
};
const partsOf = new Map(); // yol -> buluttaki parça kimlikleri
const push = async path => {
  if (!ST.cloud || !dirty.has(path)) return;
  if (busy.has(path)) return queue(path, 500);
  busy.add(path); const kind = dirty.get(path);
  try {
    if (kind === 'file') { await uploadFile(path); }
    else if (kind === 'del') {
      const old = partsOf.get(path); await ST.cloud.doc(path).delete(); for (const id of old || []) ST.cloud.doc('parts/' + id).delete().catch(() => {});
      if (dirty.get(path) === 'del') { dirty.delete(path); await L.del('dirty', path); }
    } else {
      const d = await L.get('docs', path); if (!d) { dirty.delete(path); await L.del('dirty', path); }
      else {
        const isPage = path.split('/').length === 4, body = isPage ? await encodePage(path, d) : d, old = partsOf.get(path);
        await ST.cloud.doc(path).set(body);
        if (isPage) { partsOf.set(path, body.parts); for (const id of old || []) ST.cloud.doc('parts/' + id).delete().catch(() => {}); }
        const now = await L.get('docs', path);
        if (now && now.u === d.u && dirty.get(path) === 'set') { dirty.delete(path); await L.del('dirty', path); } else queue(path);
      }
    }
    err = null; back = 0;
  } catch (e) {
    const c = e?.code; console.warn('kayıt', path, c, e?.message);
    err = c === 'quota_exceeded' || c === 'quota_or_state' ? 'full' : c || 'x';
    if (['revoked', 'not_granted', 'capability_disabled', 'capability_removed'].includes(c)) { ST.cloud = null; err = null; }
    else { back = Math.min(60000, (back || 1500) * 2); queue(path, back + Math.random() * 800); }
  } finally { busy.delete(path); setStatus(); }
};
const mark = async (path, kind = 'set', ms) => { dirty.set(path, kind); setStatus(); await L.put('dirty', path, kind); queue(path, ms); };
ST.flush = () => { for (const p of dirty.keys()) queue(p, 0); };

/* ---------- yazma ---------- */
const putDoc = (path, d) => { d.u = Math.max(Date.now(), (d.u || 0) + 1); return L.put('docs', path, JSON.parse(JSON.stringify(d))).catch(e => console.warn('yerel kayıt', e)).then(() => mark(path)); };
const fresh = new Set(); // buluttan henüz geri dönmemiş yeni notlar
ST.saveNote = n => { if (!ST.notes.has(n.id)) fresh.add(n.id); ST.notes.set(n.id, n); return putDoc('notes/' + n.id, n); };
ST.saveFolders = () => putDoc('lib/folders', { list: ST.folders, u: ST.foldersU || 0 }).then(() => { ST.foldersU = Date.now(); });
ST.savePage = (nid, pid, page) => { page.u = Math.max(Date.now(), (page.u || 0) + 1); return L.put('docs', `notes/${nid}/pages/${pid}`, { n: nid, u: page.u, els: DN.pack(page.els) }).catch(e => console.warn('yerel kayıt', e)).then(() => mark(`notes/${nid}/pages/${pid}`)); };
ST.purge = async n => { // kalıcı silme
  const pages = new Set((await L.all('docs', `notes/${n.id}/pages/`)).map(x => x[0])); for (const p of n.pages) if (p.c) pages.add(`notes/${n.id}/pages/${p.id}`);
  ST.notes.delete(n.id);
  const used = new Set([...ST.notes.values()].flatMap(m => m.files || []));
  for (const p of pages) { await L.del('docs', p); await mark(p, 'del', 0); }
  await L.del('docs', 'notes/' + n.id); await mark('notes/' + n.id, 'del', 0);
  for (const k of n.files || []) if (!used.has(k)) {
    await L.del('blobs', k); const f = await fileDoc(k); if (f?.asset && ST.assets) ST.assets.delete(f.asset).catch(() => {});
    await L.del('docs', 'files/' + k); await mark('files/' + k, 'del', 0);
  }
};

/* ---------- dosyalar (fotoğraf, PDF) ---------- */
const fileDoc = async k => (await L.get('docs', 'files/' + k)) || (ST.cloud ? await ST.cloud.doc('files/' + k).get().then(s => s.exists ? s.data() : null) : null);
ST.addFile = async (blob, name = '') => {
  const k = uid(); await L.put('blobs', k, blob); await L.put('docs', 'files/' + k, { type: blob.type, size: blob.size, name, u: Date.now() }); await mark('files/' + k, 'file', 50); return k;
};
const uploadFile = async path => {
  const k = path.slice(6), b = await L.get('blobs', k), d = await L.get('docs', path);
  const done = async () => { dirty.delete(path); await L.del('dirty', path); };
  if (!b || !d) return done();
  if (b.size > 32 * 1048576 || !ST.assets) { ST.onFile(k, 'local'); return done(); } // yalnızca bu bilgisayarda kalır
  if (!d.asset) { const r = await ST.assets.upload(b, { type: d.type }); d.asset = r.id; await L.put('docs', path, d); }
  await ST.cloud.doc(path).set(d); await done();
};
ST.file = async k => {
  const b = await L.get('blobs', k); if (b) return b;
  const d = await fileDoc(k); if (!d?.asset) return null;
  const r = await fetch('/_blob/' + d.asset); if (!r.ok) return null;
  const blob = new Blob([await r.arrayBuffer()], { type: d.type }); L.put('blobs', k, blob).catch(() => {}); L.put('docs', 'files/' + k, d).catch(() => {}); return blob;
};

/* ---------- okuma ---------- */
ST.localPages = async nid => { const m = new Map(); for (const [k, d] of await L.all('docs', `notes/${nid}/pages/`)) m.set(k.split('/')[3], d); return m; };
// Açık notun sayfalarını izler; onPage(pid, doc) yalnızca yereldekinden yeni içerik için çağrılır
ST.watchPages = (nid, known, cb, first) => {
  if (!ST.cloud) return () => {};
  return ST.cloud.collection(`notes/${nid}/pages`).limit(1000).onSnapshot(async s => {
    for (const x of s.docs) {
      const d = x.data(), path = `notes/${nid}/pages/${x.id}`; if (!busy.has(path)) partsOf.set(path, d.parts);
      if (dirty.has(path) || (known(x.id) || 0) >= d.u) continue;
      try { const full = await decodePage(d); if (dirty.has(path) || (known(x.id) || 0) >= d.u) continue; await L.put('docs', path, { n: d.n, u: d.u, els: full.els }); cb(x.id, full); } catch { /* sonraki bildirimde yeniden denenir */ }
    }
    if (!s.metadata.fromCache) first();
  }, e => { console.warn('sayfalar', e.code); first(e); });
};
// Bir notun bütün sayfaları (yedek ve dışa aktarma için)
ST.allPages = async n => {
  const m = await ST.localPages(n.id);
  if (ST.cloud && n.pages.some(p => p.c && (m.get(p.id)?.u || 0) < p.c)) {
    const s = await ST.cloud.collection(`notes/${n.id}/pages`).limit(1000).get();
    for (const x of s.docs) if ((m.get(x.id)?.u || 0) < x.data().u) m.set(x.id, await decodePage(x.data()));
  }
  return m;
};

const adopt = (id, d) => { ST.notes.set(id, JSON.parse(JSON.stringify(d))); };
ST.init = async () => {
  await openIdb();
  try { navigator.storage?.persist?.(); } catch {}
  for (const [k, v] of await L.all('dirty', '')) dirty.set(k, v);
  for (const [k, d] of await L.all('docs', 'notes/')) if (k.split('/').length === 2) adopt(k.slice(6), d);
  const f = await L.get('docs', 'lib/folders'); if (f) { ST.folders = f.list; ST.foldersU = f.u; }
  const had = ST.notes.size > 0 || !!f;
  if (had || !window.claude?.use) { ST.folders ||= DEFAULT_FOLDERS.map(x => ({ ...x })); ST.ready = true; ST.onNotes(); }
  setStatus();
  if (!window.claude?.use) { connecting = false; setStatus(); return; }
  const settle = () => { if (!ST.ready) { ST.folders ||= DEFAULT_FOLDERS.map(x => ({ ...x })); ST.ready = true; ST.onNotes(); } };
  const slow = setTimeout(settle, 12000);
  const [db, assets, downloads] = await Promise.all(['db', 'assets', 'downloads'].map(n => window.claude.use(n).catch(() => null)));
  connecting = false; ST.assets = assets; ST.downloads = downloads;
  if (!db) { clearTimeout(slow); settle(); setStatus(); return; }
  ST.cloud = db; setStatus();
  db.doc('lib/folders').onSnapshot(s => {
    if (s.exists && !dirty.has('lib/folders') && s.data().u > (ST.foldersU || 0)) { ST.folders = s.data().list.map(x => ({ ...x })); ST.foldersU = s.data().u; L.put('docs', 'lib/folders', { list: ST.folders, u: ST.foldersU }); ST.onNotes(); }
  }, e => console.warn('klasörler', e.code));
  db.collection('notes').limit(1000).onSnapshot(s => {
    const seen = new Set(); let ch = false;
    for (const x of s.docs) {
      seen.add(x.id); fresh.delete(x.id); const path = 'notes/' + x.id, d = x.data(), cur = ST.notes.get(x.id);
      if (dirty.has(path) || (cur && cur.u >= d.u)) continue;
      adopt(x.id, d); L.put('docs', path, JSON.parse(JSON.stringify(d))); ch = true;
    }
    if (!s.metadata.fromCache) {
      for (const id of [...ST.notes.keys()]) if (!seen.has(id) && !fresh.has(id) && !dirty.has('notes/' + id) && !busy.has('notes/' + id)) { ST.notes.delete(id); L.del('docs', 'notes/' + id); ch = true; }
      clearTimeout(slow); if (!ST.ready) { settle(); ch = false; }
    }
    if (ch && ST.ready) ST.onNotes();
  }, e => { console.warn('notlar', e.code); clearTimeout(slow); settle(); });
  ST.flush();
  ST.onCloud?.();
};
addEventListener('online', () => ST.flush());
}
