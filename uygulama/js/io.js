'use strict';
{
// Dosya işleri: fotoğraf ekleme, PDF açma, PDF / resim / yedek indirme
const A = window.App, $ = A.$, base = new URL('.', document.baseURI).href;
const fname = (s, ext) => (String(s || 'Adsız not').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 80) || 'Not') + '.' + ext;
const save = async (name, blob) => {
  if (ST.downloads) {
    try { await ST.downloads.save({ filename: name, data: blob }); A.toast(`${name} indirildi.`); }
    catch (e) { if (e?.code === 'declined') return; A.toast(e?.code === 'rate_limited' ? 'Açık bir indirme penceresi var. Onu kapatıp yeniden dene.' : 'Dosya indirilemedi. Biraz sonra yeniden dene.', 5000); console.warn('indirme', e); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};

/* ---------- PDF okuma ---------- */
let pj; const pdfjs = () => pj ||= import(base + 'lib/pdf.js').then(m => { m.GlobalWorkerOptions.workerSrc = base + 'lib/pdf.worker.js'; return m; }).catch(e => { pj = null; throw e; });
const docs = new Map();
const openDoc = async data => (await pdfjs()).getDocument({ data, isEvalSupported: false }).promise;
const docOf = k => { if (!docs.has(k)) { const p = ST.file(k).then(async b => { if (!b) throw new Error('PDF bulunamadı'); return openDoc(new Uint8Array(await b.arrayBuffer())); }); docs.set(k, p); p.catch(() => docs.delete(k)); } return docs.get(k); };
A.pdfForget = () => { for (const p of docs.values()) p.then(d => d.destroy()).catch(() => {}); docs.clear(); };
A.pdfPage = async (k, n, scale, m) => { // PDF sayfasını ayrı bir canvas'a çizer
  const d = await docOf(k), p = await d.getPage(n), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: scale * m.w / v0.width }), c = document.createElement('canvas');
  c.width = Math.round(m.w * scale); c.height = Math.round(m.h * scale); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: g, viewport: v }).promise; return c;
};
A.openPdf = async file => {
  if (!file) return; let mode = 'new';
  if (A.cur() && !A.cur().trash) { mode = await A.dialog({ title: 'PDF nasıl açılsın?', text: file.name, buttons: [{ t: 'Vazgeç', v: null }, { t: 'Bu nota ekle', v: 'add' }, { t: 'Yeni not olarak aç', v: 'new', main: 1 }] }); if (!mode) return; }
  const pr = A.progress('PDF açılıyor');
  try {
    const buf = await file.arrayBuffer(), d = await openDoc(new Uint8Array(buf.slice(0))), k = await ST.addFile(new Blob([buf], { type: 'application/pdf' }), file.name), pages = [];
    for (let i = 1; i <= d.numPages; i++) { const v = (await d.getPage(i)).getViewport({ scale: 96 / 72 }), f = Math.min(1, 1600 / v.width); pages.push(A.newPage({ pdf: k, pn: i, bg: undefined, w: Math.round(v.width * f), h: Math.round(v.height * f) })); if (i % 10 === 0) pr.set(i / d.numPages, `${i} / ${d.numPages} sayfa`); }
    d.destroy(); pr.end();
    if (mode === 'new') { await A.addNote(file.name.replace(/\.pdf$/i, ''), pages, [k]); } else { const n = A.cur(); n.files = [...(n.files || []), k]; A.commit({}, [...n.pages, ...pages]); }
    if (file.size > 32 * 1048576) A.toast('Bu PDF 32 MB sınırını aşıyor; yalnızca bu bilgisayarda saklanacak.', 6000);
  } catch (e) { pr.end(); console.warn('pdf', e); A.toast(e?.name === 'PasswordException' ? 'Bu PDF parolalı. Parolasız kopyasını kaydedip yeniden dene.' : 'PDF açılamadı. Dosya bozuk olabilir.', 6000); }
};

/* ---------- fotoğraf ---------- */
A.addImages = async files => {
  const n = A.cur(); if (!n) return A.toast('Önce bir not aç.'); const pid = A.curPid(), m = n.pages.find(p => p.id === pid), els = []; let [cx, cy] = A.center(pid);
  for (const f of files) {
    try {
      const im = await createImageBitmap(f), k = Math.min(1, 2200 / Math.max(im.width, im.height)); let blob = f;
      if (k < 1 || f.size > 1.5e6 || !/^image\/(png|jpeg|webp)$/.test(f.type)) { const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const g = c.getContext('2d'); const png = f.type === 'image/png' && f.size < 1.5e6; if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(im, 0, 0, c.width, c.height); blob = await new Promise(r => c.toBlob(r, png ? 'image/png' : 'image/jpeg', .88)); }
      const src = await ST.addFile(blob, f.name); DN.images[src] = await createImageBitmap(blob);
      const s = Math.min(1, m.w * .6 / im.width, m.h * .5 / im.height), w = im.width * s, h = im.height * s, x = Math.max(0, Math.min(m.w - w, cx - w / 2)), y = Math.max(0, Math.min(m.h - h, cy - h / 2)); els.push({ t: 'i', id: ST.uid(), src, x, y, w, h, r: 0 }); cx += 24; cy += 24;
    } catch (e) { console.warn('fotoğraf', e); A.toast(`${f.name || 'Fotoğraf'} açılamadı. JPG veya PNG olarak kaydedip yeniden dene (iPhone HEIC dosyaları açılmaz).`, 6000); }
  }
  if (els.length && A.cur() === n) A.addEls(pid, els);
};
$('f-img').addEventListener('change', e => { A.addImages([...e.target.files]); e.target.value = ''; });
$('f-pdf').addEventListener('change', e => { A.openPdf(e.target.files[0]); e.target.value = ''; });
let over = 0; const hasFiles = e => e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', e => { if (hasFiles(e)) { over++; $('drop').hidden = false; } }); addEventListener('dragleave', e => { if (hasFiles(e) && --over <= 0) { over = 0; $('drop').hidden = true; } });
addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); over = 0; $('drop').hidden = true; const f = [...e.dataTransfer.files], im = f.filter(x => x.type.startsWith('image/')), p = f.find(x => x.type === 'application/pdf' || /\.pdf$/i.test(x.name)), j = f.find(x => /\.json$/i.test(x.name)); if (p) A.openPdf(p); else if (im.length) A.addImages(im); else if (j) restore(j); });

/* ---------- dışa aktarma ---------- */
const canvasOf = (m, s) => { const c = document.createElement('canvas'); c.width = Math.round(m.w * s); c.height = Math.round(m.h * s); const g = c.getContext('2d'); g.scale(s, s); return [c, g]; };
const ready = async els => { for (const e of els) if (e.src && !DN.images[e.src]) await A.loadImage(e.src); };
const flat = async (m, els, s) => { const [c, g] = canvasOf(m, s); if (m.pdf) { const b = await A.pdfPage(m.pdf, m.pn, s, m); g.drawImage(b, 0, 0, m.w, m.h); } else A.paper(g, m, 1); TH.look(m, 1); els.forEach(e => DN.draw(g, e)); return c; };
const toBlob = (c, t, q) => new Promise((r, j) => c.toBlob(b => b ? r(b) : j(new Error('resim oluşturulamadı')), t, q));
A.exportPng = async pid => { const n = A.cur(), i = n.pages.findIndex(p => p.id === pid), els = A.pages().get(pid)?.els || []; try { await ready(els); await save(fname(`${n.title || 'Not'} s${i + 1}`, 'png'), await toBlob(await flat(n.pages[i], els, 2), 'image/png')); } catch (e) { console.warn(e); A.toast('Sayfa resme çevrilemedi.'); } };

const deflate = async u8 => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
const S = 2.6; // yaklaşık 250 dpi
// Yalnız çizimleri saydam, kayıpsız resim olarak PDF'e gömer; alttaki PDF sayfası olduğu gibi kalır
const overlay = async (pdf, m, els) => {
  const b = DN.bounds(els), pad = 40, x = Math.max(0, Math.floor(b.x - pad)), y = Math.max(0, Math.floor(b.y - pad)), w = Math.min(m.w, Math.ceil(b.x + b.w + pad)) - x, h = Math.min(m.h, Math.ceil(b.y + b.h + pad)) - y; if (w <= 0 || h <= 0) return null;
  const [c, g] = canvasOf({ w, h }, S); g.translate(-x, -y); TH.look(m, 1); els.forEach(e => DN.draw(g, e)); const d = g.getImageData(0, 0, c.width, c.height).data, N = c.width * c.height, rgb = new Uint8Array(N * 3), al = new Uint8Array(N);
  for (let i = 0, j = 0, k = 0; i < N; i++, j += 4) { rgb[k++] = d[j]; rgb[k++] = d[j + 1]; rgb[k++] = d[j + 2]; al[i] = d[j + 3]; }
  const [cz, az] = await Promise.all([deflate(rgb), deflate(al)]), D = { Type: 'XObject', Subtype: 'Image', Width: c.width, Height: c.height, BitsPerComponent: 8, Filter: 'FlateDecode' }, cx = pdf.context;
  const sm = cx.register(cx.stream(az, { ...D, ColorSpace: 'DeviceGray' })), ref = cx.register(cx.stream(cz, { ...D, ColorSpace: 'DeviceRGB', SMask: sm })); return { ref, u0: x / m.w, v0: 1 - (y + h) / m.h, us: w / m.w, vs: h / m.h };
};
const stamp = (page, o) => { // döndürülmüş ve kırpılmış sayfalarda da görünen yere oturur
  const L = PDFLib, r = ((page.getRotation().angle % 360) + 360) % 360, B = page.getCropBox(), { x, y, width: W, height: H } = B;
  const [ox, oy, ux, uy, vx, vy] = { 0: [x, y, W, 0, 0, H], 90: [x + W, y, 0, H, -W, 0], 180: [x + W, y + H, -W, 0, 0, -H], 270: [x, y + H, 0, -H, W, 0] }[r] || [x, y, W, 0, 0, H];
  const name = page.node.newXObject('Cizim', o.ref); page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(ux * o.us, uy * o.us, vx * o.vs, vy * o.vs, ox + ux * o.u0 + vx * o.v0, oy + uy * o.u0 + vy * o.v0), L.drawObject(name), L.popGraphicsState());
};
const loadLib = () => window.PDFLib ? Promise.resolve() : new Promise((r, j) => { const s = document.createElement('script'); s.src = base + 'lib/pdf-lib.min.js'; s.onload = r; s.onerror = () => j(new Error('pdf-lib')); document.head.append(s); });
A.buildPdf = async (n, only, pr) => {
  await loadLib(); const L = PDFLib, out = await L.PDFDocument.create(), all = await A.allPages(n), list = only ? n.pages.filter(p => p.id === only) : n.pages, src = {}, K = 72 / 96; out.setTitle(n.title || 'Not');
  for (const k of new Set(list.filter(m => m.pdf).map(m => m.pdf))) { const b = await ST.file(k); if (!b) throw new Error('PDF dosyası bulunamadı'); try { const d = await L.PDFDocument.load(await b.arrayBuffer()), ms = list.filter(m => m.pdf === k), cp = await out.copyPages(d, ms.map(m => m.pn - 1)); src[k] = new Map(ms.map((m, i) => [m.id, cp[i]])); } catch (e) { console.warn('pdf kopyalanamadı, resim olarak eklenecek', e); } }
  let i = 0;
  for (const m of list) {
    const els = all.get(m.id) || []; await ready(els); const orig = m.pdf && src[m.pdf]?.get(m.id);
    if (orig) { out.addPage(orig); if (els.length) { const o = await overlay(out, m, els); if (o) stamp(orig, o); } }
    else {
      const page = out.addPage([m.w * K, m.h * K]);
      if (m.pdf || els.some(e => e.t === 'i')) { const im = await out.embedJpg(await (await toBlob(await flat(m, els, 2.4), 'image/jpeg', .92)).arrayBuffer()); page.drawImage(im, { x: 0, y: 0, width: m.w * K, height: m.h * K }); }
      else {
        const H = m.h * K, pc = TH.look(m, 1), rgb = c => L.rgb(...TH.rgb(c).map(v => v / 255)), line = TH.mix(pc, DN.dark ? '#ffffff' : '#0f4a47', DN.dark ? .5 : .75), ops = [L.pushGraphicsState(), L.setFillingColor(rgb(pc)), L.rectangle(0, 0, m.w * K, H), L.fill()];
        if (m.bg === 'dot') { ops.push(L.setFillingColor(rgb(TH.mix(pc, line, .5)))); for (let x = 20; x < m.w; x += 20) for (let y = 20; y < m.h; y += 20) ops.push(L.rectangle(x * K - .7, H - y * K - .7, 1.4, 1.4)); ops.push(L.fill()); }
        else for (const [k, w, q] of (DN.RULES[m.bg] || DN.RULES.grid)[1](m)) { if (!q.length) continue; ops.push(L.setStrokingColor(rgb(TH.mix(pc, line, k * 1.25))), L.setLineWidth(w * .6)); for (let i = 0; i < q.length; i += 4) ops.push(L.moveTo(q[i] * K, H - q[i + 1] * K), L.lineTo(q[i + 2] * K, H - q[i + 3] * K)); ops.push(L.stroke()); }
        ops.push(L.popGraphicsState()); page.pushOperators(...ops);
        if (els.length) { const o = await overlay(out, m, els); if (o) stamp(page, o); }
      }
    }
    pr?.set(++i / list.length, `${i} / ${list.length} sayfa`); await new Promise(r => setTimeout(r));
  }
  return new Blob([await out.save()], { type: 'application/pdf' });
};
A.exportPdf = async (n, only) => { if (A.cur() === n) A.flush(); const pr = A.progress('PDF hazırlanıyor'); let b; try { b = await A.buildPdf(n, only, pr); } catch (e) { console.warn(e); pr.end(); return A.toast('PDF hazırlanamadı. Bağlantını kontrol edip yeniden dene.', 5000); } pr.end(); await save(fname(n.title, 'pdf'), b); };

/* ---------- yedek ---------- */
const b64 = b => new Promise((r, j) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.onerror = j; f.readAsDataURL(b); });
const buildBackup = async (list, step) => { // tek dosyalık yedek: notlar, çizimler, fotoğraflar ve PDF'ler
  const parts = [JSON.stringify({ app: 'ders-notu', v: 1, folders: ST.folders }).slice(0, -1) + ',"notes":[']; let miss = 0, i = 0, c = 0;
  for (const n of list) { const pg = {}; for (const [k, els] of await A.allPages(n)) if (els.length && n.pages.some(p => p.id === k)) pg[k] = DN.pack(els); parts.push((i ? ',' : '') + JSON.stringify({ meta: n, pages: pg })); step?.(.5 * ++i / list.length, `${i} / ${list.length} not`); }
  parts.push('],"files":{'); const ks = [...new Set(list.flatMap(n => n.files || []))];
  for (const [j, k] of ks.entries()) { const b = await ST.file(k).catch(() => null); if (b) { parts.push((c++ ? ',' : '') + JSON.stringify(k) + ':{"type":' + JSON.stringify(b.type) + ',"data":"', await b64(b), '"}'); } else miss++; step?.(.5 + .5 * (j + 1) / ks.length, 'Fotoğraf ve PDF dosyaları ekleniyor'); }
  parts.push('}}'); return { blob: new Blob(parts, { type: 'application/json' }), miss };
};
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
A.backup = async list => {
  if (A.cur()) await A.flush(); const pr = A.progress('Yedek hazırlanıyor'); let r;
  try { r = await buildBackup(list, pr.set); } catch (e) { console.warn(e); pr.end(); return A.toast('Yedek hazırlanamadı. Bağlantını kontrol edip yeniden dene.', 5000); }
  pr.end(); await save(fname(list.length === 1 ? (list[0].title || 'Not') + ' yedek' : 'Ders notları yedek ' + today(), 'json'), r.blob); if (r.miss) A.toast(`${r.miss} dosya bulunamadığı için yedeğe girmedi.`, 6000);
};
const restore = async file => {
  const pr = A.progress('Yedek yükleniyor');
  try {
    const d = JSON.parse(await file.text()); if (d.app !== 'ders-notu' || !Array.isArray(d.notes)) throw new Error('biçim'); const fk = {}, fo = {};
    for (const [k, f] of Object.entries(d.files || {})) { const s = atob(f.data), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); fk[k] = await ST.addFile(new Blob([u], { type: f.type })); }
    let ch = 0; for (const f of d.folders || []) { let q = ST.folders.find(x => x.name === f.name); if (!q && d.notes.some(n => n.meta.folder === f.id)) { q = { id: ST.uid(), name: f.name }; ST.folders.push(q); ch = 1; } if (q) fo[f.id] = q.id; } if (ch) ST.saveFolders();
    let i = 0, last; for (const { meta, pages } of d.notes) { const n = { ...A.makeNote(meta.title, []), folder: fo[meta.folder] || null, files: (meta.files || []).map(k => fk[k]).filter(Boolean) }; for (const m of meta.pages) { const q = { ...m, id: ST.uid() }; delete q.c; if (q.pdf) q.pdf = fk[q.pdf]; n.pages.push(q); if (pages[m.id]) { const o = { els: DN.unpack(pages[m.id]).map(e => e.src ? { ...e, src: fk[e.src] } : e), u: 0 }; await ST.savePage(n.id, q.id, o); q.c = o.u; } } ST.saveNote(n); last = n; pr.set(++i / d.notes.length); }
    pr.end(); ST.onNotes(); if (last && d.notes.length === 1) A.openNote(last.id); A.toast(`${d.notes.length} not geri yüklendi.`);
  } catch (e) { console.warn(e); pr.end(); A.toast('Bu dosya okunamadı. "Ders notu" yedeği (.json) seçtiğinden emin ol.', 5000); }
};
$('f-json').addEventListener('change', e => { if (e.target.files[0]) restore(e.target.files[0]); e.target.value = ''; });
A.start();

/* ---------- Windows programı ---------- */
if (window.dnApp) {
  // Kapanmadan önce son değişiklikler diske yazılır
  dnApp.onQuit(() => A.quit());
  $('b-bfold').hidden = false; $('b-bfold').onclick = () => dnApp.openBackups();
  // Günde bir, değişiklik varsa Belgeler klasörüne yedek alınır; son 5 yedek tutulur
  const auto = async () => {
    try {
      const l = [...ST.notes.values()], last = Math.max(0, ...l.map(n => n.u || 0)), done = JSON.parse(localStorage.getItem('dn-auto') || '{}');
      if (!ST.ready || !l.length || done.day === today() || done.u >= last) return;
      const { blob } = await buildBackup(l); await dnApp.writeBackup(`otomatik yedek ${today()}.json`, await blob.arrayBuffer()); localStorage.setItem('dn-auto', JSON.stringify({ day: today(), u: last }));
    } catch (e) { console.warn('otomatik yedek', e); }
  };
  setTimeout(auto, 20000); setInterval(auto, 30 * 60000); A.autoBackup = auto;
}
}
