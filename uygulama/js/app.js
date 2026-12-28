'use strict';
{
const $ = id => document.getElementById(id), DPR = () => Math.min(3, window.devicePixelRatio || 1);
const A = window.App = {}, uid = ST.uid;
const PW = 794, PH = 1123, GRID = 20, TAU = Math.PI * 2;
const INK = ['#1b1f23', '#d92d20', '#1d5fd1', '#15803d', '#e8710a', '#7c3aed'], HL = ['#ffd400', '#5fd068', '#ff7ab8', '#4cb5ff', '#ff9d2e'];
const ico = n => `<svg><use href="#i-${n}"/></svg>`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
A.esc = esc; A.$ = $;

/* ---------- ayarlar ---------- */
const pref = { tool: 'sel', pen: { c: INK[0], w: 2.5 }, hl: { c: HL[0], w: 16 }, er: { m: 'whole', w: 18 }, line: { k: 'line', c: INK[0], w: 2 }, arrow: { k: 'force', c: INK[1], w: 2.5 }, text: { fs: 18, ff: 'sans', c: INK[0] }, shape: { c: INK[0], lw: 2 }, snap: true, bg: 'grid', pc: null, tab: 'Temel', side: true, folder: '*', note: null, z: 0 };
try { const o = JSON.parse(localStorage.getItem('dn-pref') || '{}'); for (const k in o) if (k in pref) pref[k] = typeof pref[k] === 'object' && pref[k] ? { ...pref[k], ...o[k] } : o[k]; } catch {}
const savePref = () => { try { localStorage.setItem('dn-pref', JSON.stringify(pref)); } catch {} };

let cur = null, P = new Map(), V = new Map(), z = 1, tool = 'sel', armed = null, panel = null;
let sel = null; // {pid, ids:Set}
let undo = [], redo = [], ed = null, drag = null, unwatch = () => {}, clip = null, space = false;
A.cur = () => cur; A.pages = () => P;

/* ---------- küçük pencereler ---------- */
let toastT; const toast = A.toast = (m, ms = 3200) => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { $('toast').hidden = true; }, ms); };
const dialog = A.dialog = ({ title, text = '', html = '', after = '', hold = '', input, buttons }) => new Promise(res => {
  const d = $('dlg'); d.innerHTML = `<form method="dialog"><h2></h2>${text ? '<p></p>' : ''}${html}${input !== undefined ? '<input type="text" id="dlg-in" autocomplete="off" maxlength="120" placeholder="' + esc(hold) + '">' : ''}${after}<div class="row">${buttons.map((b, i) => `<button type="${b.main ? 'submit' : 'button'}" class="cta ${b.main ? '' : 'alt'}" data-i="${i}">${esc(b.t)}</button>`).join('')}</div></form>`;
  d.querySelector('h2').textContent = title; if (text) d.querySelector('p').textContent = text;
  const inp = d.querySelector('#dlg-in'); if (inp) { inp.value = input; } d.className = '';
  let done = false; const end = v => { if (done) return; done = true; if (d.open) d.close(); res(v); };
  d.querySelector('form').onsubmit = ev => { ev.preventDefault(); end(input !== undefined ? inp.value.trim() : buttons.find(b => b.main)?.v); };
  d.querySelectorAll('.row button').forEach(b => { b.onclick = ev => { const x = buttons[b.dataset.i]; if (!x.main) { ev.preventDefault(); end(x.v ?? null); } }; });
  d.onclose = () => end(null); if (d.open) d.close(); d.showModal(); inp?.select();
});
const ask = (title, value, ok = 'Tamam') => dialog({ title, input: value, buttons: [{ t: 'Vazgeç' }, { t: ok, main: 1 }] });
const sure = (title, text, ok) => dialog({ title, text, buttons: [{ t: 'Vazgeç' }, { t: ok, main: 1, v: true }] });
A.progress = title => { const d = $('dlg'); d.onclose = null; d.innerHTML = `<h2></h2><p>Hazırlanıyor…</p><div class="bar"><i></i></div>`; d.querySelector('h2').textContent = title; if (!d.open) d.showModal(); d.oncancel = e => e.preventDefault(); return { set(f, t) { d.querySelector('.bar i').style.width = Math.round(f * 100) + '%'; if (t) d.querySelector('p').textContent = t; }, end() { d.oncancel = null; if (d.open) d.close(); } }; };
const menu = (x, y, items) => {
  const m = $('menu'); m.innerHTML = items.map((i, n) => i ? `<button role="menuitem" data-n="${n}" class="${i.del ? 'del' : ''}" ${i.off ? 'disabled' : ''}><span>${esc(i.t)}</span>${i.k ? `<small>${esc(i.k)}</small>` : ''}</button>` : '<hr>').join(''); m.hidden = false;
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
  m.onclick = e => { const b = e.target.closest('button'); if (!b) return; m.hidden = true; items[b.dataset.n].f(); };
};
A.menu = menu;
addEventListener('pointerdown', e => { if (!$('menu').hidden && !e.target.closest('#menu')) $('menu').hidden = true; }, true);

/* ---------- çizim yüzeyleri ---------- */
const pageOf = pid => P.get(pid) || (P.set(pid, { els: [], u: 0 }), P.get(pid));
const meta = pid => cur.pages.find(p => p.id === pid);
const paper = A.paper = (g, m, exp) => { // sayfa zemini
  const c = TH.look(m, exp); g.fillStyle = c; g.fillRect(0, 0, m.w, m.h); if (m.pdf) return;
  const line = TH.mix(c, DN.dark ? '#ffffff' : TH.s.base, DN.dark ? .5 : .75);
  if (m.bg === 'dot') { g.fillStyle = TH.mix(c, line, m.hi ? 1 : .5); for (let x = GRID; x < m.w; x += GRID) for (let y = GRID; y < m.h; y += GRID) g.fillRect(x - .9, y - .9, 1.8, 1.8); return; }
  for (const [k, w, q] of (DN.RULES[m.bg] || DN.RULES.grid)[1](m)) { g.strokeStyle = TH.mix(c, line, Math.min(1, k * 1.25 * (m.hi || 1))); g.lineWidth = w; g.beginPath(); for (let i = 0; i < q.length; i += 4) { g.moveTo(q[i], q[i + 1]); g.lineTo(q[i + 2], q[i + 3]); } g.stroke(); }
};
const pxScale = m => { const s = z * DPR(); return Math.min(s, Math.sqrt(14e6 / (m.w * m.h))); };
const surf = (v, k) => { // canvas'ı boyutlandırıp temizler
  const m = v.m, s = pxScale(m), c = v[k], w = Math.round(m.w * s), h = Math.round(m.h * s);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(s, 0, 0, s, 0, 0); return g;
};
const drawMain = v => { if (!v.vis) return; const g = surf(v, 'main'); TH.look(v.m); const hide = v.hide; for (const e of pageOf(v.m.id).els) if (!hide?.has(e.id)) DN.draw(g, e); };
const drawLive = (v, f) => { if (!v.vis) return; const g = surf(v, 'live'); TH.look(v.m); f?.(g); };
const drawBg = v => {
  if (!v.vis) return; const m = v.m, s = pxScale(m);
  if (!m.pdf) return paper(surf(v, 'bg'), m);
  if (v.bgS === s) return; const run = v.run = (v.run || 0) + 1;
  if (!v.bgS) paper(surf(v, 'bg'), m);
  A.pdfPage(m.pdf, m.pn, s, m).then(c => { if (v.run !== run || !v.vis) return; v.bg.width = c.width; v.bg.height = c.height; v.bg.getContext('2d').drawImage(c, 0, 0); v.bgS = s; v.err?.remove(); v.err = null; })
    .catch(e => { if (e?.name === 'RenderingCancelledException' || v.run !== run) return; console.warn('pdf', e); if (!v.err) { v.err = document.createElement('div'); v.err.className = 'wait'; v.err.textContent = 'PDF sayfası yüklenemedi. Bağlantını kontrol edip notu yeniden aç.'; v.el.append(v.err); } });
};
const tone = v => { const c = TH.paper(v.m); v.el.style.setProperty('--pp', v.m.pdf ? '#fff' : c); v.el.classList.toggle('inv', !!v.m.pdf && c !== '#ffffff'); };
const redraw = v => { if (!v) return; tone(v); if (!v.vis) return; drawBg(v); drawMain(v); drawLive(v); };
const io = new IntersectionObserver(es => { for (const e of es) { const v = V.get(e.target.dataset.pid); if (!v) continue; if (e.isIntersecting && !v.vis) { v.vis = true; redraw(v); } else if (!e.isIntersecting && v.vis) { v.vis = false; v.bgS = 0; v.run = (v.run || 0) + 1; for (const k of ['bg', 'main', 'live']) v[k].width = v[k].height = 0; } } }, { root: $('stage'), rootMargin: '900px 0px' });
const known = pid => { const m = meta(pid); return !m?.c || pageOf(pid).u >= m.c; }; // içerik elimizde mi
const setWait = v => { const w = !known(v.m.id); if (w && !v.wait) { v.wait = document.createElement('div'); v.wait.className = 'wait'; v.wait.textContent = 'Sayfa yükleniyor…'; v.el.append(v.wait); } else if (!w && v.wait) { v.wait.remove(); v.wait = null; } };
const buildPages = () => {
  const host = $('pages'), keep = new Set(cur.pages.map(p => p.id));
  for (const [id, v] of V) if (!keep.has(id)) { io.unobserve(v.el); v.el.remove(); V.delete(id); }
  let prev = null;
  for (const m of cur.pages) {
    let v = V.get(m.id);
    if (!v) {
      const el = document.createElement('div'); el.className = 'page'; el.dataset.pid = m.id; el.innerHTML = `<canvas></canvas><canvas></canvas><canvas></canvas><button class="pgbtn" data-a="pgmenu" title="Sayfa işlemleri" aria-label="Sayfa işlemleri">${ico('more')}</button>`;
      const [bg, main, live] = el.children; v = { el, bg, main, live, m, vis: false }; V.set(m.id, v);
    }
    v.m = m; tone(v); v.el.style.width = m.w * z + 'px'; v.el.style.height = m.h * z + 'px'; setWait(v);
    if (prev ? prev.nextSibling !== v.el : host.firstChild !== v.el) host.insertBefore(v.el, prev ? prev.nextSibling : host.firstChild);
    prev = v.el; io.observe(v.el);
  }
  let add = host.querySelector('.addpg'); if (!add) { add = document.createElement('button'); add.className = 'addpg'; add.dataset.a = 'pg-add'; add.textContent = 'Sayfa ekle'; } host.append(add); add.style.width = Math.min(PW, cur.pages.at(-1)?.w || PW) * z + 'px';
  pageInfo();
};
let zt; const setZoom = (nz, cx, cy) => {
  nz = Math.max(.25, Math.min(4, nz)); const st = $('stage'), r = st.getBoundingClientRect(); cx ??= r.left + r.width / 2; cy ??= r.top + r.height / 2;
  const v = viewAt(cx, cy) || V.get(curPid()); const b = v?.el.getBoundingClientRect(), fx = b ? (cx - b.left) / b.width : 0, fy = b ? (cy - b.top) / b.height : 0;
  if (ed) closeEd(); z = nz; for (const q of V.values()) { q.el.style.width = q.m.w * z + 'px'; q.el.style.height = q.m.h * z + 'px'; } const add = $('pages').querySelector('.addpg'); if (add) add.style.width = PW * z + 'px';
  if (v) { const n = v.el.getBoundingClientRect(); st.scrollLeft += n.left + fx * n.width - cx; st.scrollTop += n.top + fy * n.height - cy; }
  $('zoomv').textContent = Math.round(z * 100) + '%'; placeSel(); clearTimeout(zt); zt = setTimeout(() => V.forEach(redraw), 110);
};
const fitZoom = () => { const w = $('stage').clientWidth - (innerWidth < 560 ? 16 : 44), m = V.get(curPid())?.m || cur?.pages[0]; return Math.max(.3, Math.min(1.5, w / (m?.w || PW))); };
const viewAt = (x, y) => { const el = document.elementsFromPoint(x, y).find(e => e.classList?.contains('page')); return el && V.get(el.dataset.pid); };
const curPid = () => { // ekranda en çok görünen sayfa
  if (!cur) return null; const r = $('stage').getBoundingClientRect(); let best = null, bh = 0;
  for (const m of cur.pages) { const v = V.get(m.id); if (!v) continue; const b = v.el.getBoundingClientRect(), h = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top); if (h > bh + 1) { bh = h; best = m.id; } } return best || cur.pages[0]?.id;
};
A.curPid = curPid;
let lastP = null; const pageInfo = () => { if (!cur) return; const id = curPid(), i = cur.pages.findIndex(p => p.id === id); if (id !== lastP) { lastP = id; if (panel === 'page' && scope === 'one') pagePanel(); if (!ed && !sel) renderProps(); } if (document.activeElement !== $('pgno')) $('pgno').value = i + 1; $('pgtot').textContent = '/ ' + cur.pages.length; };
const goPage = i => { const m = cur.pages[Math.max(0, Math.min(cur.pages.length - 1, i))]; if (m) { const st = $('stage'); st.scrollTop += V.get(m.id).el.getBoundingClientRect().top - st.getBoundingClientRect().top - 12; } };
let sct; $('stage').addEventListener('scroll', () => { cancelAnimationFrame(sct); sct = requestAnimationFrame(() => { pageInfo(); if (cur) try { sessionStorage.setItem('dn-scroll', cur.id + '|' + $('stage').scrollTop / z); } catch {} }); }, { passive: true });

/* ---------- kayıt ve geri alma ---------- */
const pageTimers = new Map(); let noteTimer;
const saveNoteSoon = (n = cur) => { if (n !== cur) return ST.saveNote(n).then(() => renderNotes()); clearTimeout(noteTimer); noteTimer = setTimeout(() => { noteTimer = 0; ST.saveNote(n).then(renderNotes); }, 350); };
const savePageNow = (n, pid, pg) => {
  clearTimeout(pageTimers.get(pid)); pageTimers.delete(pid); const m = n.pages.find(p => p.id === pid); if (!m) return;
  const done = ST.savePage(n.id, pid, pg); m.c = pg.u; m.x = pg.els.map(DN.plain).filter(Boolean).join(' ').slice(0, 400) || undefined;
  const f = new Set(n.files || []); for (const e of pg.els) if (e.src) f.add(e.src); n.files = [...f]; return done;
};
const touch = pid => { const n = cur, pg = pageOf(pid); clearTimeout(pageTimers.get(pid)); pageTimers.set(pid, setTimeout(() => { savePageNow(n, pid, pg); saveNoteSoon(n); }, 300)); };
const flushAll = () => { if (!cur) return Promise.resolve(); const w = []; for (const pid of [...pageTimers.keys()]) { w.push(savePageNow(cur, pid, pageOf(pid))); if (!noteTimer) noteTimer = 1; } if (noteTimer) { clearTimeout(noteTimer); noteTimer = 0; w.push(ST.saveNote(cur)); } ST.flush(); return Promise.all(w); };
A.quit = () => { if (ed) closeEd(); return flushAll(); };
A.flush = flushAll;
addEventListener('pagehide', () => { if (ed) syncEd(); flushAll(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (ed) syncEd(); flushAll(); } });
const setEls = (pid, els) => { pageOf(pid).els = els; touch(pid); const v = V.get(pid); if (v) { drawMain(v); drawLive(v); } };
// changes: {pid: yeni öğe listesi}, pages: yeni sayfa listesi
const commit = A.commit = (changes, pages) => {
  const h = { c: [], pages: null };
  for (const pid in changes) { h.c.push([pid, pageOf(pid).els, changes[pid]]); }
  if (pages) { h.pages = [cur.pages, pages]; }
  undo.push(h); if (undo.length > 300) undo.shift(); redo = []; apply(h, 1);
};
const apply = (h, i) => {
  if (h.pages) { cur.pages = h.pages[i].map(p => ({ ...p, c: meta(p.id)?.c ?? p.c, x: meta(p.id)?.x ?? p.x })); }
  for (const c of h.c) setEls(c[0], c[i + 1]);
  if (h.pages) { buildPages(); saveNoteSoon(); V.forEach(v => { v.bgS = 0; redraw(v); }); }
  if (sel) { const s = new Set(P.get(sel.pid)?.els.map(e => e.id)); sel.ids = new Set([...sel.ids].filter(x => s.has(x))); if (!sel.ids.size || !meta(sel.pid)) sel = null; }
  refresh();
};
const doUndo = () => { if (ed) closeEd(); const h = undo.pop(); if (h) { redo.push(h); apply(h, 0); } }, doRedo = () => { if (ed) closeEd(); const h = redo.pop(); if (h) { undo.push(h); apply(h, 1); } };
const refresh = () => { if (panel === 'page') pagePanel(); $('b-undo').disabled = !undo.length; $('b-redo').disabled = !redo.length; placeSel(); renderProps(); };

/* ---------- seçim ---------- */
const selEls = () => sel ? pageOf(sel.pid).els.filter(e => sel.ids.has(e.id)) : [];
const select = (pid, ids) => { ids = [...ids]; const g = new Set(pageOf(pid).els.filter(e => ids.includes(e.id) && e.g).map(e => e.g)); if (g.size) ids = pageOf(pid).els.filter(e => ids.includes(e.id) || g.has(e.g)).map(e => e.id); sel = ids.length ? { pid, ids: new Set(ids) } : null; refresh(); };
const clearSel = () => { if (sel) { sel = null; refresh(); } };
let selEl = null;
const placeSel = (list) => {
  selEl?.remove(); selEl = null; const els = list || selEls(); if (!els.length || ed) return; const v = V.get(sel.pid); if (!v) return;
  const d = selEl = document.createElement('div'); d.className = 'sel'; const one = els.length === 1 ? els[0] : null;
  if (one?.t === 'l') { d.className = 'sel ln'; d.style.cssText = 'left:0;top:0'; d.innerHTML = `<b class="end" data-h="p1" style="left:${one.x1 * z}px;top:${one.y1 * z}px"></b><b class="end" data-h="p2" style="left:${one.x2 * z}px;top:${one.y2 * z}px"></b>`; }
  else {
    const b = one ? DN.box(one) : DN.bounds(els), pad = one && one.t !== 's' ? 4 : 0;
    d.style.cssText = `left:${b.x * z - pad}px;top:${b.y * z - pad}px;width:${b.w * z + 2 * pad}px;height:${b.h * z + 2 * pad}px;${b.r ? `transform:rotate(${b.r}rad)` : ''}`;
    const all = one && ['s', 'i'].includes(one.t) ? ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] : one?.t === 't' ? ['nw', 'ne', 'e', 'se', 'sw'] : ['nw', 'ne', 'se', 'sw'], cr = { nw: 'nwse', se: 'nwse', ne: 'nesw', sw: 'nesw', n: 'ns', s: 'ns', e: 'ew', w: 'ew' };
    const small = b.w * z < 36, low = b.h * z < 36;
    d.innerHTML = all.filter(h => !(small && 'ns'.includes(h)) && !(low && 'ew'.includes(h) && one?.t !== 't')).map(h => `<b data-h="${h}" style="left:${h.includes('w') ? 0 : h.includes('e') ? 100 : 50}%;top:${h.includes('n') ? 0 : h.includes('s') ? 100 : 50}%;cursor:${cr[h]}-resize"></b>`).join('') + '<b class="rot" data-h="rot" title="Döndür"></b>';
  }
  v.el.append(d);
};
const mutate = f => { if (!sel) return; const els = pageOf(sel.pid).els; commit({ [sel.pid]: els.map(e => sel.ids.has(e.id) ? f(e) : e) }); };
const removeSel = () => { if (sel) commit({ [sel.pid]: pageOf(sel.pid).els.filter(e => !sel.ids.has(e.id)) }); };
const reId = els => { const g = {}; return els.map(e => ({ ...e, id: uid(), ...(e.g ? { g: g[e.g] ||= uid() } : {}) })); };
const addEls = A.addEls = (pid, els, keep) => { commit({ [pid]: [...pageOf(pid).els, ...els] }); if (!keep) { setTool('sel'); select(pid, els.map(e => e.id)); } };
const duplicate = () => { if (sel) addEls(sel.pid, reId(selEls().map(e => DN.move(e, GRID, GRID)))); };
const order = top => { const els = pageOf(sel.pid).els, a = els.filter(e => sel.ids.has(e.id)), b = els.filter(e => !sel.ids.has(e.id)); commit({ [sel.pid]: top ? [...b, ...a] : [...a, ...b] }); };
const group = () => { const es = selEls(), un = es.length > 1 && es.every(e => e.g && e.g === es[0].g), g = uid(); mutate(e => ({ ...e, g: un ? undefined : g })); };
const flip = () => { const b = DN.bounds(selEls()), cx = b.x + b.w / 2; mutate(e => e.t === 'p' ? { ...e, p: e.p.map((v, i) => i % 2 ? v : 2 * cx - v) } : e.t === 'l' ? { ...e, x1: 2 * cx - e.x1, x2: 2 * cx - e.x2 } : { ...e, x: 2 * cx - e.x - DN.box(e).w, ...(e.t === 's' ? { fx: !e.fx, r: -(e.r || 0) } : {}) }); };
const copySel = dt => { const els = selEls(); if (!els.length) return; clip = { els, at: 0 }; const s = JSON.stringify(DN.pack(els)); try { dt?.setData('application/x-dersnotu', s); dt?.setData('text/plain', els.filter(e => e.t === 't').map(DN.plain).join('\n') || '\u200b'); } catch {} };
const center = pid => { const v = V.get(pid), b = v.el.getBoundingClientRect(), r = $('stage').getBoundingClientRect(); return [Math.max(0, Math.min(v.m.w, ((Math.max(b.left, r.left) + Math.min(b.right, r.right)) / 2 - b.left) / z)), Math.max(0, Math.min(v.m.h, ((Math.max(b.top, r.top) + Math.min(b.bottom, r.bottom)) / 2 - b.top) / z))]; };
A.center = center;
const pasteEls = els => { const pid = curPid(); clip = { els, at: (clip?.at || 0) + 1 }; let L = els; const b = DN.bounds(els), [cx, cy] = center(pid), m = meta(pid), v = V.get(pid), r = v.el.getBoundingClientRect(), s = $('stage').getBoundingClientRect(); const see = r.top + b.y * z < s.bottom - 40 && r.top + (b.y + b.h) * z > s.top + 40; const k = clip.at * GRID; L = L.map(e => see ? DN.move(e, k, k) : DN.move(e, 0, Math.round((cy - b.y - b.h / 2) / GRID) * GRID)); addEls(pid, reId(L)); };

/* ---------- araçlar ---------- */
const TOOLS = [['sel', 'Seç ve düzenle', 'V'], ['hand', 'Kaydır', 'H'], 0, ['text', 'Yazı', 'T'], ['pen', 'Kalem', 'P'], ['hl', 'Fosforlu kalem', 'F'], ['er', 'Silgi', 'E'], ['line', 'Çizgi', 'L'], ['arrow', 'Ok, kuvvet, ölçü', 'O'], 0, ['shape', 'Hazır şekiller', 'S'], ['sym', 'Semboller', 'G'], ['page', 'Sayfa türü ve rengi', 'B'], ['img', 'Fotoğraf ekle', 'R'], ['pdf', 'PDF aç', '']];
$('tools').innerHTML = TOOLS.map(t => t ? `<button data-t="${t[0]}" title="${t[1]}${t[2] ? ` (${t[2]})` : ''}" aria-label="${t[1]}">${ico(t[0])}${t[2] ? `<kbd aria-hidden="true">${t[2]}</kbd>` : ''}</button>` : '<i></i>').join('');
const setTool = t => {
  if (t === 'img') return $('f-img').click(); if (t === 'pdf') return $('f-pdf').click();
  if (t === 'sym' || t === 'page') { panel = panel === t ? null : t; renderPanel(); return; }
  if (t === 'shape') { if (panel === 'shape' && !armed) { panel = null; renderPanel(); return; } panel = 'shape'; if (tool !== 'shape') armed = null; if (!armed) { renderPanel(); setTool(tool === 'shape' ? 'sel' : tool); return; } }
  else if (armed) armed = null;
  if (ed && t !== 'text') closeEd(); if (t !== 'sel') sel = null;
  tool = t; $('stage').className = 't-' + t; ring(null); V.forEach(v => { if (v.vis) drawLive(v); }); renderPanel(); refresh();
};
const lit = () => document.querySelectorAll('#tools button').forEach(b => b.classList.toggle('on', b.dataset.t === tool || b.dataset.t === panel));
const sn = (v, ev) => pref.snap && !ev?.altKey ? Math.round(v / (GRID / 2)) * (GRID / 2) : v;

/* ---------- seçenek çubuğu ---------- */
const sws = (list, on, act, none) => { const m = meta(sel?.pid || ed?.v.m.id || curPid()); if (m) TH.look(m); const show = act === 'c' && list === INK ? DN.ink : c => c; return (none ? `<button class="sw none ${on === undefined ? 'on' : ''}" data-p="${act}" data-v="" title="Yok" aria-label="Dolgu yok"></button>` : '') + list.map(c => `<button class="sw ${on === c ? 'on' : ''}" style="--c:${show(c)}" data-p="${act}" data-v="${c}" aria-label="Renk ${c}"></button>`).join('') + `<span class="sw pick ${on && !list.includes(on) ? 'on' : ''}" title="Başka renk"><input type="color" data-p="${act}" value="${/^#[0-9a-f]{6}$/i.test(on) ? on : '#1b1f23'}" aria-label="Başka renk"></span>`; };
const rng = (l, act, v, a, b, st = .5) => `<label>${l}<input type="range" data-p="${act}" min="${a}" max="${b}" step="${st}" value="${v}"><span class="wv">${v}</span></label>`;
const bt = (act, html, title, on, cls = '') => `<button class="bt ${on ? 'on' : ''} ${cls}" data-p="${act}" title="${title}" aria-label="${title}">${html}</button>`;
const SEP = '<span class="sep"></span>', hint = (k, t) => `<span class="hint">${k.split(' ').map(x => `<kbd>${esc(x)}</kbd>`).join('')}${t}</span>`, HX = hint('^', 'üs') + hint('_', 'alt simge') + hint('\\theta Boşluk', '<q>θ</q>') + hint('Esc', 'bitir');
const textBar = (t, editing) => sws(INK, t.c, 'c') + SEP + `<select data-p="ff" aria-label="Yazı tipi">${[['sans', 'Düz'], ['serif', 'Matematik'], ['el', 'El yazısı']].map(f => `<option value="${f[0]}" ${t.ff === f[0] ? 'selected' : ''}>${f[1]}</option>`).join('')}</select>` + bt('fs-', '−', 'Yazıyı küçült') + `<span class="wv" style="text-align:center">${Math.round(t.fs)}</span>` + bt('fs+', '+', 'Yazıyı büyüt') + (editing ? SEP + bt('x-bold', '<b>B</b>', 'Kalın (Ctrl+B)') + bt('x-italic', '<i>I</i>', 'İtalik (Ctrl+I)') + bt('x-underline', '<u>U</u>', 'Altı çizili (Ctrl+U)') + bt('x-superscript', 'x²', 'Üs: ^ yaz, boşlukla çık') + bt('x-subscript', 'x₂', 'Alt simge: _ yaz, boşlukla çık') : '');
const renderProps = () => {
  lit(); const p = $('props'); if (!cur) { p.innerHTML = ''; return; }
  if (p.contains(document.activeElement) && document.activeElement.matches('input[type=text],input[type=range],input[type=color]') && p.dataset.live) return;
  const snap = SEP + bt('snap', ico('snap') + 'Izgara', 'Izgaraya yapış (geçici kapatmak için Alt)', pref.snap); let h = '';
  const es = selEls();
  if (ed) h = textBar(ed.st, 1) + SEP + HX;
  else if (es.length) {
    const e = es[0], one = es.length === 1, draw = es.filter(x => 'pls'.includes(x.t));
    if (es.every(x => x.t === 't')) h = textBar(e) + (one ? SEP + bt('edit', 'Yazıyı düzenle', 'Yazıyı düzenle (Enter)') : '');
    else {
      if (es.some(x => x.t !== 'i')) h = sws(INK, e.c, 'c'); if (draw.length) h += SEP + rng('Kalınlık', 'w', draw[0].lw, .5, draw[0].hl ? 40 : 12);
      if (es.some(x => 'ls'.includes(x.t))) h += bt('dash', '- - -', 'Kesikli çizgi', e.d);
      if (one && e.t === 'l') h += `<select data-p="k" aria-label="Çizgi türü">${Object.entries(DN.LINES).map(([k, n]) => `<option value="${k}" ${k === e.k ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
      if (one && 'ls'.includes(e.t)) h += `<label>Etiket<input type="text" data-p="lb" id="p-lb" value="${esc(e.lb || '')}" placeholder="F_A = 10 kN" autocomplete="off"></label>`;
      if (es.some(x => x.t === 's')) h += SEP + '<label>Dolgu</label>' + sws(INK.slice(1, 5), es.find(x => x.t === 's').f || undefined, 'f', 1);
    }
    h = bt('dup', ico('dup'), 'Çoğalt (Ctrl+D)') + bt('del', ico('del'), 'Sil (Delete)', 0, 'del') + SEP + (h ? h + SEP : '') + (es.some(x => x.t !== 't') ? bt('flip', ico('flip'), 'Aynala') : '') + bt('front', ico('front'), 'Öne getir') + bt('back', ico('back'), 'Arkaya gönder') + (one ? '' : bt('group', ico('group') + (es.every(x => x.g && x.g === e.g) ? 'Grubu çöz' : 'Grupla'), 'Grupla veya grubu çöz')) + snap;
  }
  else if (tool === 'pen' || tool === 'hl') { const o = pref[tool]; h = sws(tool === 'pen' ? INK : HL, o.c, 'c') + SEP + rng('Kalınlık', 'w', o.w, tool === 'pen' ? .5 : 6, tool === 'pen' ? 12 : 40) + SEP + hint('Shift', 'düz çizgi'); }
  else if (tool === 'er') h = bt('er-whole', 'Çizgiyi sil', 'Dokunduğun çizimi tümüyle siler', pref.er.m === 'whole') + bt('er-part', 'Parça sil', 'Kalem çizgisinin yalnız geçtiğin yerini siler', pref.er.m === 'part') + SEP + rng('Boyut', 'w', pref.er.w, 6, 60, 2);
  else if (tool === 'line' || tool === 'arrow') { const o = pref[tool]; h = (tool === 'arrow' ? ['force', 'arrow', 'darrow', 'dim'].map(k => bt('k-' + k, DN.LINES[k], DN.LINES[k], o.k === k)).join('') + SEP : '') + sws(INK, o.c, 'c') + SEP + rng('Kalınlık', 'w', o.w, .5, 12) + bt('dash', '- - -', 'Kesikli çizgi', o.d) + SEP + hint('Shift', '15° adım') + snap; }
  else if (tool === 'text') h = textBar(pref.text) + SEP + hint('Tıkla', 'yazmaya başla') + HX;
  else if (tool === 'shape') h = sws(INK, pref.shape.c, 'c') + SEP + rng('Kalınlık', 'w', pref.shape.lw, .5, 8) + SEP + `<b>${esc(DN.SHAPES[armed]?.n || TPL[armed]?.[0] || '')}</b>` + hint('Tıkla', 'yerleştir') + hint('Sürükle', 'boyut ver') + hint('Esc', 'vazgeç') + snap;
  else if (tool === 'hand') h = hint('Sürükle', 'sayfayı kaydır') + hint('Boşluk Sürükle', 'başka araç seçiliyken kaydır');
  else h = hint('Tıkla', 'seç') + hint('Sürükle', 'çoklu seç') + hint('Çift_tık'.replace('_', '\u00a0'), 'yazıyı ya da etiketi değiştir') + snap;
  p.innerHTML = h; delete p.dataset.live; for (const q of [...p.querySelectorAll('.hint')].reverse()) if (p.scrollWidth > p.clientWidth) q.remove(); // sığmayan ipuçları gizlenir
};
const target = () => tool === 'shape' ? pref.shape : pref[tool];
const setProp = (k, v, live) => {
  if (ed) {
    if (k === 'c' || k === 'ff') { ed.st[k] = v; pref.text[k] = v; } else if (k === 'fs+' || k === 'fs-') { ed.st.fs = Math.max(8, Math.min(120, ed.st.fs + (k === 'fs+' ? 2 : -2))); pref.text.fs = ed.st.fs; }
    else if (k.startsWith('x-')) { document.execCommand(k.slice(2)); return; } styleEd(); savePref(); renderProps(); return;
  }
  if (k === 'snap') { pref.snap = !pref.snap; savePref(); return renderProps(); }
  const es = selEls();
  if (es.length) {
    const base = live && propBase || pageOf(sel.pid).els, on = e => sel.ids.has(e.id);
    const f = { c: e => e.t === 'i' ? e : { ...e, c: v }, w: e => 'pls'.includes(e.t) ? { ...e, lw: v } : e, f: e => e.t === 's' ? { ...e, f: v || undefined } : e, dash: e => 'ls'.includes(e.t) ? { ...e, d: !es[0].d } : e, k: e => ({ ...e, k: v }), lb: e => ({ ...e, lb: v }), ff: e => e.t === 't' ? { ...e, ff: v } : e, 'fs+': e => e.t === 't' ? { ...e, fs: Math.min(160, e.fs + 2) } : e, 'fs-': e => e.t === 't' ? { ...e, fs: Math.max(8, e.fs - 2) } : e }[k];
    if (f) { if (live) { propBase = base; setEls(sel.pid, base.map(e => on(e) ? f(e) : e)); placeSel(); } else { if (propBase) { pageOf(sel.pid).els = propBase; propBase = null; } mutate(f); } return; }
    ({ dup: duplicate, flip, front: () => order(1), back: () => order(0), group, del: removeSel, edit: () => openEd(V.get(sel.pid), es[0]) })[k]?.(); return;
  }
  const o = target(); if (k.startsWith('er-')) pref.er.m = k.slice(3); else if (k.startsWith('k-')) o.k = k.slice(2); else if (k === 'dash') o.d = !o.d; else if (k === 'fs+' || k === 'fs-') o.fs = Math.max(8, Math.min(120, o.fs + (k === 'fs+' ? 2 : -2))); else if (o) o[k === 'w' && tool === 'shape' ? 'lw' : k] = v;
  savePref(); if (!live) renderProps();
};
let propBase = null;
{
  const p = $('props');
  p.addEventListener('mousedown', e => { if (ed && !e.target.closest('select,input')) e.preventDefault(); });
  p.addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (b) setProp(b.dataset.p, b.dataset.v || undefined); });
  p.addEventListener('input', e => { const i = e.target; if (!i.dataset.p || i.tagName === 'SELECT') return; p.dataset.live = 1; const v = i.type === 'range' ? +i.value : i.value; if (i.type === 'range') i.nextElementSibling.textContent = v; setProp(i.dataset.p, v, 1); });
  p.addEventListener('change', e => { const i = e.target; if (!i.dataset.p) return; delete p.dataset.live; setProp(i.dataset.p, i.type === 'range' ? +i.value : i.value); if (ed) focusEd(); });
  p.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.type === 'text') { e.target.blur(); $('stage').focus(); } });
}

/* ---------- şekil ve sembol paneli ---------- */
const SYM = [['Yunan harfleri', 'α β γ δ ε θ λ μ ν π ρ σ τ φ ω η κ ψ χ ζ Δ Σ Ω Γ Θ Φ Ψ Λ Π Ξ'], ['İşlemler', '± × · ÷ √ ∛ ∫ ∬ ∮ ∂ ∇ ∑ ∏ ∞ ° ′ ″ ‰ % ⁄'], ['İlişkiler', '= ≠ ≈ ≅ ≡ < > ≤ ≥ ≪ ≫ ∝ ∴ ∵ ∈ ∉ ⊂ ∪ ∩ ∅'], ['Oklar', '→ ← ↑ ↓ ↔ ⇒ ⇔ ↻ ↺ ⟂ ∥ ∠'], ['Üs ve alt simge', '⁰ ¹ ² ³ ⁴ ⁻ ⁺ ⁿ ₀ ₁ ₂ ₃ ₄ ½ ¼ ¾ ⅓'], ['Noktalı ve çizgili', 'ṁ Q̇ Ẇ v̄ x̄ ȳ h̄ F⃗ r⃗ î ĵ k̂']];
const TPL = { simple: ['Basit kiriş', () => [['s', 'udl', 80, 60, 160, 40, { lb: 'w' }], ['s', 'beam', 0, 100, 320, 20], ['s', 'pin', -20, 120], ['s', 'roller', 300, 120], ['l', 'force', 260, 40, 260, 100, { lb: 'P' }], ['l', 'dim', 0, 190, 320, 190, { lb: 'L' }]]], cant: ['Konsol kiriş', () => [['s', 'fixed', -20, 70], ['s', 'beam', 0, 100, 280, 20], ['l', 'force', 280, 30, 280, 100, { lb: 'P' }], ['l', 'dim', 0, 160, 280, 160, { lb: 'L' }]]], rankine: ['Rankine çevrimi', () => [['s', 'boiler', 40, 60, 100, 80], ['s', 'turb', 300, 60, 80, 100], ['s', 'cond', 260, 260, 160, 60], ['s', 'pump', 60, 260, 60, 60], ['l', 'arrow', 140, 80, 300, 80, { lb: '3' }], ['l', 'arrow', 360, 160, 360, 260, { lb: '4' }], ['l', 'arrow', 260, 290, 120, 290, { lb: '1' }], ['l', 'arrow', 90, 260, 90, 140, { lb: '2' }], ['l', 'arrow', -20, 100, 40, 100, { lb: 'Q_g', c: INK[1] }], ['l', 'arrow', 380, 110, 440, 110, { lb: 'W_t' }], ['l', 'arrow', 420, 290, 480, 290, { lb: 'Q_ç', c: INK[2] }]]] };
const tplEls = k => { const g = uid(); return TPL[k][1]().map(a => a[0] === 's' ? { ...DN.newShape(a[1], a[2], a[3], a[4], a[5], a[6] || {}), id: uid(), g } : { t: 'l', k: a[1], x1: a[2], y1: a[3], x2: a[4], y2: a[5], c: INK[0], lw: 2, ...(a[1] === 'force' ? { c: INK[1], lw: 2.5 } : {}), ...a[6], id: uid(), g }); };
const thumb = (c, k) => { DN.dark = TH.dark(); DN.paper = DN.dark ? TH.DARKPAPER() : '#ffffff'; c.parentNode.style.setProperty('--thumb', DN.paper);
  const W = 104, H = 62, s = DPR(); c.width = W * s; c.height = H * s; const g = c.getContext('2d'); g.scale(s, s);
  const els = TPL[k] ? tplEls(k) : [DN.newShape(k, 0, 0, 0, 0, { lb: DN.SHAPES[k].lb && DN.SHAPES[k].lb.length > 3 && !'turb comp'.includes(k) ? '' : DN.SHAPES[k].lb })], b = DN.bounds(els), f = Math.min((W - 26) / b.w, (H - 20) / b.h, 1.1); g.translate(W / 2 - (b.x + b.w / 2) * f, H / 2 - (b.y + b.h / 2) * f); g.scale(f, f); els.forEach(e => DN.draw(g, TPL[k] ? e : { ...e, lw: Math.min(3, 1.5 / f), ls: Math.min(30, 11 / f) }));
};
let shown = '';
const renderPanel = () => {
  const p = $('panel'); const was = p.hidden; p.hidden = !panel || !cur; if (was !== p.hidden && cur && !pref.z && innerWidth > 900) requestAnimationFrame(() => cur && setZoom(fitZoom())); lit(); const key = panel + pref.tab; if (p.hidden) return;
  if (shown !== key) {
    shown = key;
    if (panel === 'shape') {
      const G = DN.GROUPS.find(g => g[0] === pref.tab) || DN.GROUPS[0], tp = { Statik: ['simple', 'cant'], Termo: ['rankine'] }[G[0]] || [], b = (k, n) => `<button class="shp" data-k="${k}" title="${n}"><canvas></canvas>${n}</button>`;
      p.innerHTML = `<div class="tabs">${DN.GROUPS.map(g => `<button data-tab="${g[0]}" class="${g[0] === G[0] ? 'on' : ''}">${g[0]}</button>`).join('')}<button class="ic" data-a="panel-x" style="flex:0 0 36px" aria-label="Paneli kapat" title="Kapat">${ico('close')}</button></div><div class="grid">${G[1].map(k => b(k, DN.SHAPES[k].n)).join('')}${tp.length ? '<h2>Hazır düzenler</h2>' + tp.map(k => b(k, TPL[k][0])).join('') : ''}</div>`;
      p.querySelectorAll('.shp').forEach(x => thumb(x.firstChild, x.dataset.k));
    } else if (panel === 'page') {
      p.innerHTML = `<div class="tabs"><button class="on" tabindex="-1">Sayfa</button><button class="ic" data-a="panel-x" style="flex:0 0 36px" aria-label="Paneli kapat" title="Kapat">${ico('close')}</button></div><div class="pp"></div>`; pagePanel();
    } else p.innerHTML = `<div class="tabs"><button class="on" tabindex="-1">Semboller</button><button class="ic" data-a="panel-x" style="flex:0 0 36px" aria-label="Paneli kapat" title="Kapat">${ico('close')}</button></div><div class="syms">${SYM.map(([n, s]) => `<h2>${n}</h2>` + s.split(' ').map(c => `<button data-sym="${esc(c)}">${esc(c)}</button>`).join('')).join('')}</div>`;
  }
  p.querySelectorAll('.shp').forEach(x => x.classList.toggle('on', x.dataset.k === armed));
};
$('panel').addEventListener('mousedown', e => { if (e.target.closest('[data-sym]')) e.preventDefault(); });
$('panel').addEventListener('click', e => {
  const t = e.target.closest('[data-tab]'), k = e.target.closest('[data-k]'), s = e.target.closest('[data-sym]');
  if (t) { pref.tab = t.dataset.tab; savePref(); renderPanel(); }
  if (k) { if (ed) closeEd(); const on = armed === k.dataset.k; armed = null; if (on) setTool('sel'); else { armed = k.dataset.k; tool = 'shape'; setTool('shape'); } }
  if (s) { const c = s.dataset.sym; if (ed) { focusEd(); document.execCommand('insertText', false, c); } else { const f = document.activeElement; if (f?.id === 'p-lb') { f.setRangeText(c, f.selectionStart, f.selectionEnd, 'end'); f.dispatchEvent(new Event('input', { bubbles: true })); } else { const es = selEls(); if (es.length === 1 && es[0].t === 't') { openEd(V.get(sel.pid), es[0]); document.execCommand('insertText', false, c); } else { const pid = curPid(), [x, y] = center(pid); openEd(V.get(pid), null, x, y); document.execCommand('insertText', false, c); } } } }
});

/* ---------- sayfa türü ve rengi ---------- */
const ruleThumb = (c, k, pc) => { const s = DPR(), z0 = k === 'cornell' ? 60 / PW : k === 'line' ? .25 : .5; c.width = 60 * s; c.height = 76 * s; const g = c.getContext('2d'); g.scale(s * z0, s * z0); paper(g, { w: 60 / z0, h: 76 / z0, bg: k, pc, hi: 2.4 }); };
const rulesHtml = on => `<div class="pt">${Object.entries(DN.RULES).map(([k, r]) => `<button type="button" data-bg="${k}" class="${on === k ? 'on' : ''}"><canvas></canvas>${r[0]}</button>`).join('')}</div>`;
const papersHtml = on => `<div class="ps"><button type="button" class="sw auto ${!on ? 'on' : ''}" data-pc="" title="Temaya uy" aria-label="Temaya uy"></button>${TH.PAPERS.map(([n, c]) => `<button type="button" class="sw ${on === c ? 'on' : ''}" style="--c:${c}" data-pc="${c}" title="${n}" aria-label="${n}"></button>`).join('')}<span class="sw pick ${on && !TH.PAPERS.some(q => q[1] === on) ? 'on' : ''}" title="Başka renk"><input type="color" data-pcx value="${on || '#ffffff'}" aria-label="Başka kâğıt rengi"></span></div>`;
const wirePages = (root, st, done) => { // iki yerde kullanılır: yan panel ve yeni not penceresi
  const paint = () => { root.querySelectorAll('[data-bg]').forEach(b => { b.classList.toggle('on', b.dataset.bg === st.bg); ruleThumb(b.firstChild, b.dataset.bg, st.pc); }); root.querySelectorAll('[data-pc]').forEach(b => b.classList.toggle('on', (b.dataset.pc || undefined) === st.pc)); root.querySelector('.pick').classList.toggle('on', !!st.pc && !TH.PAPERS.some(q => q[1] === st.pc)); };
  root.addEventListener('click', e => { const a = e.target.closest('[data-bg]'), c = e.target.closest('[data-pc]'); if (a) st.bg = a.dataset.bg; else if (c) st.pc = c.dataset.pc || undefined; else return; paint(); done?.(a ? 'bg' : 'pc'); });
  root.addEventListener('change', e => { if ('pcx' in e.target.dataset) { st.pc = e.target.value; paint(); done?.('pc'); } }); paint();
};
let scope = 'one';
const pagePanel = () => {
  const h = $('panel').querySelector('.pp'); if (!h || !cur) return; const m = meta(curPid()), n = document.createElement('div'), st = { bg: m.pdf ? null : m.bg, pc: m.pc };
  n.innerHTML = `<div class="seg" style="margin-bottom:14px"><button type="button" data-sc="one" class="${scope === 'one' ? 'on' : ''}">Bu sayfa</button><button type="button" data-sc="all" class="${scope === 'all' ? 'on' : ''}">Tüm sayfalar</button></div><div class="fs"><h3>Sayfa türü</h3>${rulesHtml(st.bg)}</div><div class="fs"><h3>Kâğıt rengi</h3>${papersHtml(st.pc)}<small>İlk seçenek temayı izler. PDF sayfalarının zemini değişmez.</small></div>`;
  n.addEventListener('click', e => { const b = e.target.closest('[data-sc]'); if (b) { scope = b.dataset.sc; n.querySelectorAll('[data-sc]').forEach(x => x.classList.toggle('on', x === b)); } });
  wirePages(n, st, k => { if (ed) closeEd(); const id = curPid(); if (scope === 'one' && meta(id).pdf) return toast('PDF sayfasının zemini değiştirilemez.'); if (k === 'bg') { pref.bg = st.bg; savePref(); } else { pref.pc = st.pc || null; savePref(); } commit({}, cur.pages.map(p => p.pdf || (scope === 'one' && p.id !== id) ? p : { ...p, [k]: st[k] })); });
  h.replaceChildren(n);
};
const newNoteDlg = async () => {
  const st = { bg: pref.bg, pc: pref.pc || undefined }, p = dialog({ title: 'Yeni not', input: '', hold: 'Not başlığı', html: '', after: `<div class="fs" style="margin-top:16px"><h3>Sayfa türü</h3>${rulesHtml(st.bg)}</div><div class="fs" style="margin:0"><h3>Kâğıt rengi</h3>${papersHtml(st.pc)}</div>`, buttons: [{ t: 'Vazgeç' }, { t: 'Oluştur', main: 1 }] });
  wirePages($('dlg').querySelector('form'), st, () => $('dlg-in')?.focus()); const t = await p; if (t === null) return; pref.bg = st.bg; pref.pc = st.pc || null; savePref(); await addNote(t); setTool('sel');
};

/* ---------- görünüm penceresi ---------- */
const wide = (title, extra, body) => { const d = $('dlg'); if (d.open) d.close(); d.onclose = () => { d.className = ''; d.onclick = null; }; d.className = 'wide'; d.innerHTML = `<div class="dh"><h2>${title}</h2>${extra}<button class="ic" data-x aria-label="Kapat" title="Kapat (Esc)">${ico('close')}</button></div>${body}`; d.onclick = e => { if (e.target === d || e.target.closest('[data-x]')) d.close(); }; d.showModal(); return d; };
const themeDlg = () => {
  const s = TH.s, own = !TH.PRESETS.some(p => p[1] === s.base);
  const d = wide('Görünüm', '', `<div style="padding:20px 22px 6px"><div class="fs"><h3>Tema</h3><div class="seg">${[['auto', 'Otomatik'], ['light', 'Açık'], ['dark', 'Koyu']].map(m => `<button data-mode="${m[0]}">${m[1]}</button>`).join('')}</div></div>
  <div class="fs"><h3>Tema rengi</h3><div class="themes">${TH.PRESETS.map(p => `<button data-base="${p[1]}" style="--a:${p[1]};--b:${p[2]}"><i></i><span>${p[0]}</span></button>`).join('')}<label data-own style="--a:${own ? s.base : '#3a6ea5'};--b:${own ? s.hot : '#ff5a3c'}"><i></i><span>Kendi rengin</span><input type="color" id="own-c" value="${s.base}" aria-label="Kendi tema rengin"></label></div></div>
  <div class="fs"><h3>Kâğıt</h3>${papersHtml(s.paper === 'auto' ? undefined : s.paper)}<small>İlk seçenek temayı izler: koyu temada kâğıt da koyu olur, siyah kalem açık renkte görünür. Bir sayfaya ayrı renk verdiysen o geçerli kalır.</small></div>
  <label class="chk"><input type="checkbox" id="pdfd" ${s.pdfDark ? 'checked' : ''}>Koyu temada PDF sayfalarını da karart</label><p style="margin:8px 0 16px;font-size:14px">İndirdiğin PDF ve resimlerde kâğıt beyaz olur, böylece çıktı almak kolaylaşır.</p></div>`);
  const mark = () => { d.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === s.mode)); d.querySelectorAll('[data-base]').forEach(b => b.classList.toggle('on', b.dataset.base === s.base)); const o = d.querySelector('[data-own]'), w = !TH.PRESETS.some(p => p[1] === s.base); o.classList.toggle('on', w); if (w) { o.style.setProperty('--a', s.base); o.style.setProperty('--b', s.hot); } d.querySelectorAll('[data-pc]').forEach(b => b.classList.toggle('on', (b.dataset.pc || 'auto') === s.paper)); };
  d.querySelector('div:nth-child(2)').addEventListener('click', e => { const m = e.target.closest('[data-mode]'), b = e.target.closest('[data-base]'), c = e.target.closest('[data-pc]'); if (m) s.mode = m.dataset.mode; else if (b) TH.setBase(b.dataset.base); else if (c) s.paper = c.dataset.pc || 'auto'; else return; TH.save(); mark(); });
  d.querySelector('div:nth-child(2)').addEventListener('input', e => { if (e.target.id === 'own-c') TH.setBase(e.target.value); else if ('pcx' in e.target.dataset) s.paper = e.target.value; else if (e.target.id === 'pdfd') s.pdfDark = e.target.checked; else return; TH.save(); mark(); }); mark();
};
TH.on = () => { shown = ''; renderPanel(); V.forEach(v => { v.bgS = 0; redraw(v); }); if (ed) styleEd(); if (!$('empty').hidden) { $('empty').innerHTML = ''; if (!cur && ST.ready) showEmpty(); } if (cur) renderProps(); };

/* ---------- kısayollar ---------- */
const KEYS = [
  ['Araçlar', TOOLS.filter(t => t && t[2]).map(t => [t[1], t[2], '', t[0]])],
  ['Yazarken', [['Üs', '^', 'x^2'], ['Alt simge', '_', 'F_A'], ['Üsten ya da alt simgeden çık', 'Boşluk'], ['Yunan harfi', '\\theta Boşluk', 'θ'], ['Toplam, integral, kök', '\\sum \\int \\sqrt', '∑ ∫ √'], ['Madde işareti (satır başında)', '- Boşluk', '•'], ['Kalın, italik, altı çizili', 'Ctrl B I U'], ['Yazıyı bitir', 'Esc']]],
  ['Seçme ve düzenleme', [['Birden çok öğe seç', 'Shift Tıkla'], ['Sayfadaki her şeyi seç', 'Ctrl A'], ['Yazıyı ya da etiketi değiştir', 'Çift\u00a0tık'], ['Boş yere yazı ekle', 'Çift\u00a0tık'], ['Çoğalt', 'Ctrl D'], ['Sürükleyerek kopyala', 'Ctrl Sürükle'], ['Kopyala, kes, yapıştır', 'Ctrl C X V'], ['Grupla ya da grubu çöz', 'Ctrl G'], ['Küçük adımlarla taşı', '← ↑ → ↓'], ['Sil', 'Delete']]],
  ['Çizerken', [['Düz çizgi, 15° adım', 'Shift Sürükle'], ['Orantılı boyutlandır', 'Shift Sürükle'], ['Izgaraya yapışmadan', 'Alt Sürükle'], ['Vazgeç', 'Esc']]],
  ['Sayfa ve görünüm', [['Geri al', 'Ctrl Z'], ['Yinele', 'Ctrl Y'], ['Yakınlaştır, uzaklaştır', 'Ctrl Tekerlek'], ['Genişliğe sığdır', 'Ctrl 0'], ['Sayfayı kaydır', 'Boşluk Sürükle'], ['Bu pencereyi aç', 'F1']]],
];
const helpDlg = () => {
  const row = r => `<div class="kr" data-s="${esc(r[0] + ' ' + r[1])}">${r[3] ? ico(r[3]) : ''}<span>${esc(r[0])}</span><span>${r[1].split(' ').map(k => `<kbd>${esc(k)}</kbd>`).join('')}${r[2] ? `<q>${r[2] === '•' || !/[\^_]/.test(r[2]) ? esc(r[2]) : DN.parse(r[2]).map(q => q.s > 0 ? `<sup>${esc(q.t)}</sup>` : q.s < 0 ? `<sub>${esc(q.t)}</sub>` : esc(q.t)).join('')}</q>` : ''}</span></div>`;
  const d = wide('Kısayollar', '<input id="kq" type="search" placeholder="Kısayol ara" aria-label="Kısayol ara" autocomplete="off">', `<div class="kg">${KEYS.map(([n, l]) => `<section><h3>${n}</h3>${l.map(row).join('')}</section>`).join('')}</div>`);
  d.querySelector('#kq').addEventListener('input', e => { const q = fold(e.target.value.trim()); d.querySelectorAll('section').forEach(x => { let any = false; x.querySelectorAll('.kr').forEach(r => { const ok = fold(r.dataset.s).includes(q); r.hidden = !ok; any ||= ok; }); x.hidden = !any; }); });
};

/* ---------- yazı düzenleyici ---------- */
const runsHtml = runs => runs.map(r => { let h = esc(r.t); if (r.s) h = r.s > 0 ? `<sup>${h}</sup>` : `<sub>${h}</sub>`; if (r.b) h = `<b>${h}</b>`; if (r.i) h = `<i>${h}</i>`; if (r.u) h = `<u>${h}</u>`; return h; }).join('');
const readRuns = root => {
  const out = []; const add = (t, st) => { const l = out.at(-1); if (l && (l.b | 0) === (st.b | 0) && (l.i | 0) === (st.i | 0) && (l.u | 0) === (st.u | 0) && (l.s | 0) === (st.s | 0)) l.t += t; else { const r = { t }; for (const k of 'bius') if (st[k]) r[k] = st[k]; out.push(r); } };
  const walk = (n, st) => {
    if (n.nodeType === 3) { if (n.data) add(n.data.replace(/\u00a0/g, ' ').replace(/[\u200b\r]/g, ''), st); return; } if (n.nodeType !== 1) return; const t = n.tagName;
    if (t === 'BR') return add('\n', st); if (/^(DIV|P)$/.test(t) && n !== root && out.length && !out.at(-1).t.endsWith('\n')) add('\n', {});
    const q = { ...st }, y = n.style; if (t === 'B' || t === 'STRONG' || y.fontWeight === 'bold' || +y.fontWeight >= 600) q.b = 1; if (t === 'I' || t === 'EM' || y.fontStyle === 'italic') q.i = 1; if (t === 'U' || /underline/.test(y.textDecoration)) q.u = 1;
    if (t === 'SUP' || y.verticalAlign === 'super') q.s = 1; if (t === 'SUB' || y.verticalAlign === 'sub') q.s = -1; if (n !== root && y.verticalAlign === 'baseline') q.s = 0; n.childNodes.forEach(c => walk(c, q));
  };
  walk(root, {}); while (out.length && !out.at(-1).t.replace(/\n+$/, '')) out.pop(); if (out.length) out.at(-1).t = out.at(-1).t.replace(/\n+$/, ''); return out.filter(r => r.t);
};
const styleEd = () => { const s = ed.st, d = ed.div; d.style.font = `400 ${s.fs * z}px/1.4 ${DN.FONTS[s.ff]}`; TH.look(ed.v.m); d.style.color = DN.ink(s.c); const mw = ed.w || Math.max(60, ed.v.m.w - ed.x - 16); if (ed.w) d.style.width = ed.w * z + 1 + 'px'; else d.style.maxWidth = mw * z + 1 + 'px'; };
const focusEd = () => { if (!ed) return; const r = ed.rng; ed.div.focus({ preventScroll: true }); if (r) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); } };
document.addEventListener('selectionchange', () => { const s = getSelection(); if (ed && s.rangeCount && ed.div.contains(s.anchorNode)) ed.rng = s.getRangeAt(0).cloneRange(); });
const openEd = (v, e, x, y) => {
  if (ed) closeEd(); if (!known(v.m.id)) return; sel = null;
  const st = e ? { fs: e.fs, ff: e.ff, c: e.c } : { ...pref.text }, d = document.createElement('div'); d.className = 'ed'; d.contentEditable = 'true'; d.spellcheck = false; d.setAttribute('aria-label', 'Yazı kutusu');
  ed = { v, id: e?.id || uid(), old: e, div: d, st, x: e ? e.x : x, y: e ? e.y : y, w: e?.w, r: e?.r || 0, base: pageOf(v.m.id).els };
  d.innerHTML = e ? runsHtml(e.runs) : ''; d.style.left = ed.x * z + 'px'; d.style.top = ed.y * z + 'px'; if (ed.r) { d.style.transform = `rotate(${ed.r}rad)`; d.style.transformOrigin = '50% 50%'; }
  v.el.append(d); styleEd(); v.hide = new Set([ed.id]); drawMain(v); drawLive(v); try { document.execCommand('styleWithCSS', false, false); } catch {}
  d.focus({ preventScroll: true }); const s = getSelection(), r = document.createRange(); r.selectNodeContents(d); r.collapse(false); s.removeAllRanges(); s.addRange(r); refresh();
  d.addEventListener('keydown', edKey); d.addEventListener('input', () => { clearTimeout(ed?.t); if (ed) ed.t = setTimeout(syncEd, 500); });
  d.addEventListener('paste', ev => { ev.stopPropagation(); const f = [...ev.clipboardData.files].filter(q => q.type.startsWith('image/')); ev.preventDefault(); if (f.length) { closeEd(); A.addImages(f); } else document.execCommand('insertText', false, ev.clipboardData.getData('text/plain').replace(/\u200b/g, '')); });
};
const edElement = () => {
  const runs = readRuns(ed.div); if (!runs.length) return null; const o = ed.old || {}; const e = { ...o, t: 't', id: ed.id, x: ed.x, y: ed.y, runs, ...ed.st, ...(ed.w ? { w: ed.w } : {}) };
  if (!e.w) { const mw = Math.max(60, ed.v.m.w - ed.x - 16); if (DN.layout(e).w > mw) e.w = mw; }
  if (ed.r && ed.old) { const a = DN.box(ed.old), b = DN.box(e), [cx, cy] = [a.x + a.w / 2, a.y + a.h / 2]; e.x = cx - b.w / 2; e.y = cy - b.h / 2; } return e;
};
const withEd = e => e ? (ed.base.some(q => q.id === ed.id) ? ed.base.map(q => q.id === ed.id ? e : q) : [...ed.base, e]) : ed.base.filter(q => q.id !== ed.id);
const syncEd = () => { if (!ed) return; pageOf(ed.v.m.id).els = withEd(edElement()); touch(ed.v.m.id); };
const closeEd = pick => {
  if (!ed) return; const q = ed, e = edElement(), list = withEd(e), pid = q.v.m.id; clearTimeout(q.t); ed = null; q.div.remove(); q.v.hide = null; getSelection()?.removeAllRanges(); pageOf(pid).els = q.base;
  if (JSON.stringify(e) !== JSON.stringify(q.old || null)) commit({ [pid]: list }); else { drawMain(q.v); refresh(); } if (pick && e) select(pid, [e.id]);
};
const TEX = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', eps: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', nu: 'ν', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', omega: 'ω', eta: 'η', kappa: 'κ', psi: 'ψ', chi: 'χ', zeta: 'ζ', Delta: 'Δ', Sigma: 'Σ', Omega: 'Ω', Gamma: 'Γ', Theta: 'Θ', Phi: 'Φ', Psi: 'Ψ', Lambda: 'Λ', Pi: 'Π', sum: '∑', int: '∫', sqrt: '√', partial: '∂', nabla: '∇', inf: '∞', infty: '∞', pm: '±', times: '×', cdot: '·', div: '÷', neq: '≠', approx: '≈', leq: '≤', geq: '≥', to: '→', deg: '°', derece: '°', perp: '⟂', angle: '∠', toplam: '∑', integral: '∫', kok: '√', ok: '→' };
const edKey = ev => {
  ev.stopPropagation(); const k = ev.key, cmd = ev.ctrlKey || ev.metaKey, X = (c, v) => { ev.preventDefault(); document.execCommand(c, false, v); };
  if (k === 'Escape') { ev.preventDefault(); closeEd(1); setTool('sel'); $('stage').focus(); return; } if (cmd && k === 'Enter') { ev.preventDefault(); return closeEd(1); }
  if (cmd && k.toLowerCase() === 's') { ev.preventDefault(); syncEd(); return; }
  if (cmd && k === '.') return X('superscript'); if (cmd && k === ',') return X('subscript');
  if (k === 'Tab') return X('insertText', '    ');
  const S = getSelection(), n = S.anchorNode, before = n?.nodeType === 3 ? n.data.slice(0, S.anchorOffset) : '', up = document.queryCommandState('superscript'), dn = document.queryCommandState('subscript');
  const off = () => { if (up) document.execCommand('superscript'); if (dn) document.execCommand('subscript'); };
  if (k === 'Enter') { ev.preventDefault(); off(); document.execCommand('insertLineBreak'); return; }
  if (k === '^' || k === '_') { if (before.endsWith('\\')) { S.modify('extend', 'backward', 'character'); return X('insertText', k); } ev.preventDefault(); const was = k === '^' ? up : dn; off(); if (!was) document.execCommand(k === '^' ? 'superscript' : 'subscript'); return; }
  if (k === 'ArrowRight' && (up || dn) && S.isCollapsed && !cmd && !ev.shiftKey && n?.nodeType === 3 && S.anchorOffset === n.length) { ev.preventDefault(); off(); return; }
  if (k === ' ' || /^[=+*/(),.;:-]$/.test(k)) {
    const m = /\\([A-Za-z]+)$/.exec(before);
    if (m && TEX[m[1]]) { ev.preventDefault(); for (let i = 0; i < m[0].length; i++) S.modify('extend', 'backward', 'character'); document.execCommand('insertText', false, TEX[m[1]] + k); return; }
    if (k === ' ' && /(^|\n)-$/.test(before) && !/[^\n]$/.test(n.previousSibling?.data ?? n.previousSibling?.textContent ?? '')) { S.modify('extend', 'backward', 'character'); return X('insertText', '• '); }
    if (k === ' ' && (up || dn)) { ev.preventDefault(); off(); document.execCommand('insertText', false, ' '); }
  }
};

/* ---------- fare / kalem ---------- */
const pt = (v, ev) => { const r = v.el.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * v.m.w, (ev.clientY - r.top) / r.height * v.m.h]; };
const tip = (ev, s) => { const t = $('tip'); t.hidden = !s; if (s) { t.textContent = s; t.style.left = Math.min(innerWidth - t.offsetWidth - 6, ev.clientX + 16) + 'px'; t.style.top = ev.clientY + 18 + 'px'; } };
let ringEl = null; const ring = (v, x, y) => { if (!v) { ringEl?.remove(); ringEl = null; return; } if (!ringEl) { ringEl = document.createElement('div'); ringEl.className = 'ring'; } if (ringEl.parentNode !== v.el) v.el.append(ringEl); const w = pref.er.w * z; ringEl.style.cssText = `left:${x * z}px;top:${y * z}px;width:${w}px;height:${w}px`; };
const hitAt = (v, x, y, f) => { const a = pageOf(v.m.id).els, t = 5 / z; for (let i = a.length - 1; i >= 0; i--) if ((!f || f(a[i])) && DN.hit(a[i], x, y, t)) return a[i]; return null; };
const lineSnap = (ev, x1, y1, x, y) => { if (!ev.shiftKey) return [sn(x, ev), sn(y, ev)]; const L = Math.hypot(x - x1, y - y1), a = Math.round(Math.atan2(y - y1, x - x1) / (Math.PI / 12)) * Math.PI / 12; return [x1 + L * Math.cos(a), y1 + L * Math.sin(a)]; };
const readout = (x1, y1, x2, y2) => { const L = Math.hypot(x2 - x1, y2 - y1) / GRID; let a = -Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI; if (a < -.05) a += 360; return `${(Math.round(L * 10) / 10).toLocaleString('tr')} kare, ${(Math.round(a * 10) / 10 + 0).toLocaleString('tr')}°`; };

const dragPen = (v, x, y, ev) => {
  const o = pref[tool], hl = tool === 'hl', pid = v.m.id, e = { t: 'p', id: uid(), c: o.c, lw: o.w, p: [x, y], ...(hl ? { hl: 1 } : {}) }; let sx = x, sy = y, lx = x, ly = y;
  const show = () => drawLive(v, g => DN.draw(g, e)); show();
  return {
    move(ev2) { const evs = ev2.getCoalescedEvents?.() || []; for (const c of evs.length ? evs : [ev2]) { const [a, b] = pt(v, c); lx = a; ly = b; if (ev2.shiftKey) { const L = Math.hypot(a - x, b - y), r = Math.round(Math.atan2(b - y, a - x) / (Math.PI / 12)) * Math.PI / 12; e.p = [x, y, x + L * Math.cos(r), y + L * Math.sin(r)]; continue; } sx += (a - sx) * .45; sy += (b - sy) * .45; const n = e.p.length; if (Math.hypot(sx - e.p[n - 2], sy - e.p[n - 1]) > 1.1 / Math.max(1, z)) e.p.push(sx, sy); } show(); },
    up(ev2) { if (!ev2.shiftKey && Math.hypot(lx - sx, ly - sy) > .3) e.p.push(lx, ly); const els = pageOf(pid).els; if (hl) { let i = 0; while (i < els.length && (els[i].hl || els[i].t === 'i')) i++; commit({ [pid]: [...els.slice(0, i), e, ...els.slice(i)] }); } else commit({ [pid]: [...els, e] }); },
    cancel() { drawLive(v); },
  };
};
const dragErase = (v, x, y) => {
  const pid = v.m.id, start = pageOf(pid).els, r = pref.er.w / 2; let px = x, py = y;
  const wipe = (a, b) => {
    let ch = false; const out = [];
    for (const e of pageOf(pid).els) {
      if (pref.er.m === 'whole') { if ('pls'.includes(e.t) && DN.hit(e, a, b, r * .8)) { ch = true; if (e.g) continue; continue; } out.push(e); continue; }
      if (e.t !== 'p' || !DN.hit(e, a, b, r)) { out.push(e); continue; }
      const q = []; for (let i = 0; i < e.p.length; i += 2) { const X = e.p[i], Y = e.p[i + 1], X2 = e.p[i + 2] ?? X, Y2 = e.p[i + 3] ?? Y, n = Math.max(1, Math.ceil(Math.hypot(X2 - X, Y2 - Y) / 3)); for (let j = 0; j < n; j++) q.push([X + (X2 - X) * j / n, Y + (Y2 - Y) * j / n]); }
      let run = []; const parts = []; for (const s of q) if (Math.hypot(s[0] - a, s[1] - b) < r) { if (run.length > 3) parts.push(run); run = []; } else run.push(...s); if (run.length > 3) parts.push(run); ch = true; parts.forEach(p => out.push({ ...e, id: uid(), p }));
    }
    if (ch) { pageOf(pid).els = out; drawMain(v); }
  };
  wipe(x, y);
  return { move(ev) { const [a, b] = pt(v, ev), n = Math.max(1, Math.ceil(Math.hypot(a - px, b - py) / Math.max(3, r * .7))); for (let i = 1; i <= n; i++) wipe(px + (a - px) * i / n, py + (b - py) * i / n); px = a; py = b; ring(v, a, b); }, up() { const now = pageOf(pid).els; if (now !== start) { pageOf(pid).els = start; commit({ [pid]: now }); } }, cancel() { pageOf(pid).els = start; drawMain(v); } };
};
const dragLine = (v, x, y, ev) => {
  const o = pref[tool], x1 = sn(x, ev), y1 = sn(y, ev), e = { t: 'l', id: uid(), k: o.k, x1, y1, x2: x1, y2: y1, c: o.c, lw: o.w, ...(o.d ? { d: 1 } : {}) };
  return { move(ev2) { [e.x2, e.y2] = lineSnap(ev2, x1, y1, ...pt(v, ev2)); drawLive(v, g => DN.draw(g, e)); tip(ev2, readout(x1, y1, e.x2, e.y2)); }, up() { tip(); if (Math.hypot(e.x2 - x1, e.y2 - y1) < 4) return drawLive(v); const t = tool; commit({ [v.m.id]: [...pageOf(v.m.id).els, e] }); if (t === 'arrow' && e.k !== 'arrow') { setTool('sel'); select(v.m.id, [e.id]); requestAnimationFrame(() => $('p-lb')?.focus()); } }, cancel() { tip(); drawLive(v); } };
};
const placed = (k, x, y, ev) => { // imleç noktasına ortalanmış şekil
  if (TPL[k]) { const els = tplEls(k), b = DN.bounds(els), dx = sn(x - b.x - b.w / 2, ev), dy = sn(y - b.y - b.h / 2, ev); return els.map(e => DN.move(e, dx, dy)); }
  const s = DN.SHAPES[k]; return [DN.newShape(k, sn(x - s.w / 2, ev), sn(y - s.h / 2, ev), 0, 0, { id: 'x', ...pref.shape, ...(s.c && pref.shape.c === INK[0] ? { c: s.c } : {}) })];
};
const dragShape = (v, x, y, ev) => {
  const k = armed, x1 = sn(x, ev), y1 = sn(y, ev); let els = placed(k, x, y, ev);
  return {
    move(ev2) { let [a, b] = pt(v, ev2); if (TPL[k]) { els = placed(k, a, b, ev2); } else { if (Math.hypot(a - x, b - y) < 8) return; a = sn(a, ev2); b = sn(b, ev2); const s = DN.SHAPES[k]; let w = Math.abs(a - x1), h = Math.abs(b - y1); if (ev2.shiftKey) { const f = Math.max(w / s.w, h / s.h); w = s.w * f; h = s.h * f; } els = [{ ...els[0], x: a < x1 ? x1 - w : x1, y: b < y1 ? y1 - h : y1, w: Math.max(8, w), h: Math.max(8, h) }]; } drawLive(v, g => els.forEach(e => DN.draw(g, e))); },
    up() { addEls(v.m.id, TPL[k] ? els : els.map(e => ({ ...e, id: uid() }))); }, cancel() { drawLive(v); },
  };
};
const lift = (v, ids) => { v.hide = ids; drawMain(v); };
const dragMove = (v, x, y, ev) => {
  const pid = v.m.id, base = selEls(), b0 = DN.bounds(base); let now = base, on = false, dup = ev.ctrlKey || ev.metaKey; const lineOnly = base.length === 1 && base[0].t === 'l';
  return {
    move(ev2) {
      const [a, b] = pt(v, ev2); let dx = a - x, dy = b - y; if (!on && Math.hypot(dx, dy) * z < 3) return; if (!on) { on = true; if (!dup) lift(v, sel.ids); selEl?.remove(); }
      if (ev2.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const ax = lineOnly ? base[0].x1 : b0.x, ay = lineOnly ? base[0].y1 : b0.y; if (pref.snap && !ev2.altKey && base.some(e => 'ls'.includes(e.t))) { dx = sn(ax + dx) - ax; dy = sn(ay + dy) - ay; }
      now = base.map(e => DN.move(e, dx, dy)); drawLive(v, g => now.forEach(e => DN.draw(g, e)));
    },
    up(ev2) {
      v.hide = null; if (!on) { drawMain(v); return; } const els = pageOf(pid).els, m = new Map(now.map(e => [e.id, e])), t = viewAt(ev2.clientX, ev2.clientY);
      if (t && t !== v && known(t.m.id)) { const A1 = v.el.getBoundingClientRect(), B = t.el.getBoundingClientRect(), dx = (A1.left - B.left) / z, dy = (A1.top - B.top) / z, mv = reId(now.map(e => DN.move(e, dx, dy))); commit({ ...(dup ? {} : { [pid]: els.filter(e => !m.has(e.id)) }), [t.m.id]: [...pageOf(t.m.id).els, ...mv] }); select(t.m.id, mv.map(e => e.id)); }
      else if (dup) { const c = reId(now); commit({ [pid]: [...els, ...c] }); select(pid, c.map(e => e.id)); } else commit({ [pid]: els.map(e => m.get(e.id) || e) });
    },
    cancel() { v.hide = null; drawMain(v); drawLive(v); placeSel(); },
  };
};
const dragHandle = (v, h, ev) => {
  const pid = v.m.id, base = selEls(), one = base.length === 1 ? base[0] : null, b = one ? DN.box(one) : DN.bounds(base), cx = b.x + b.w / 2, cy = b.y + b.h / 2; let now = base; lift(v, sel.ids);
  const hx = h.includes('w') ? -1 : h.includes('e') ? 1 : 0, hy = h.includes('n') ? -1 : h.includes('s') ? 1 : 0;
  const show = ev2 => { drawLive(v, g => now.forEach(e => DN.draw(g, e))); placeSel(now); };
  show();
  return {
    move(ev2) {
      let [a, c] = pt(v, ev2);
      if (h === 'p1' || h === 'p2') { const o = h === 'p1' ? [one.x2, one.y2] : [one.x1, one.y1];[a, c] = lineSnap(ev2, o[0], o[1], a, c); const e = h === 'p1' ? { ...one, x1: a, y1: c } : { ...one, x2: a, y2: c }; now = [e]; tip(ev2, readout(e.x1, e.y1, e.x2, e.y2)); }
      else if (h === 'rot') { let r = Math.atan2(c - cy, a - cx) + Math.PI / 2 - b.r; const st = Math.PI / 36; let tot = b.r + r; if (!ev2.altKey) tot = Math.round(tot / st) * st; r = tot - b.r; now = base.map(e => DN.turn(e, cx, cy, r)); let d = Math.round(-tot * 180 / Math.PI) % 360; if (d > 180) d -= 360; if (d <= -180) d += 360; tip(ev2, `${d}°`); }
      else {
        if (!b.r && one && one.t === 's') { a = sn(a, ev2); c = sn(c, ev2); } if (b.r) [a, c] = DN.rot(a, c, cx, cy, -b.r);
        const fx = hx < 0 ? b.x + b.w : b.x, fy = hy < 0 ? b.y + b.h : b.y;
        if (one?.t === 't' && !hy) { const w = Math.max(30, a - b.x); let e = { ...one, w }; now = [e]; if (b.r) { const nb = DN.box(e), [X, Y] = DN.rot(b.x + nb.w / 2, b.y + nb.h / 2, cx, cy, b.r); now = [{ ...e, x: X - nb.w / 2, y: Y - nb.h / 2 }]; } return show(); }
        let w = hx ? Math.max(6, (a - fx) * hx) : b.w, H = hy ? Math.max(6, (c - fy) * hy) : b.h; const lock = hx && hy && (one?.t === 's' ? ev2.shiftKey : one?.t === 'i' ? !ev2.shiftKey : true);
        if (lock) { const f = Math.max(w / (b.w || 1), H / (b.h || 1)); w = b.w * f; H = b.h * f; }
        if (one && 'si'.includes(one.t)) { const nx = hx < 0 ? fx - w : hx ? fx : b.x, ny = hy < 0 ? fy - H : hy ? fy : b.y; let X = nx + w / 2, Y = ny + H / 2; if (b.r) [X, Y] = DN.rot(X, Y, cx, cy, b.r); now = [{ ...one, x: X - w / 2, y: Y - H / 2, w, h: H }]; }
        else { const f = w / (b.w || 1), k = b.w ? f : H / (b.h || 1); if (one?.t === 't' && b.r) { let e = DN.scale(one, cx, cy, k, k); now = [e]; } else now = base.map(e => DN.scale(e, fx, fy, k, k)); }
      }
      show(ev2);
    },
    up() { tip(); v.hide = null; const m = new Map(now.map(e => [e.id, e])); if (now !== base) commit({ [pid]: pageOf(pid).els.map(e => m.get(e.id) || e) }); else { drawMain(v); drawLive(v); } },
    cancel() { tip(); v.hide = null; drawMain(v); drawLive(v); placeSel(); },
  };
};
const dragMarq = (v, x, y, ev) => {
  const d = document.createElement('div'); d.className = 'marq'; v.el.append(d); const keep = ev.shiftKey && sel?.pid === v.m.id ? [...sel.ids] : []; if (!keep.length) clearSel(); let q = null;
  return { move(ev2) { const [a, b] = pt(v, ev2); q = { x: Math.min(a, x), y: Math.min(b, y), w: Math.abs(a - x), h: Math.abs(b - y) }; d.style.cssText = `left:${q.x * z}px;top:${q.y * z}px;width:${q.w * z}px;height:${q.h * z}px`; }, up() { d.remove(); if (q && q.w + q.h > 6) select(v.m.id, [...keep, ...pageOf(v.m.id).els.filter(e => { const b = DN.bounds([e]); return b.x >= q.x - 2 && b.y >= q.y - 2 && b.x + b.w <= q.x + q.w + 2 && b.y + b.h <= q.y + q.h + 2; }).map(e => e.id)]); }, cancel() { d.remove(); } };
};
const dragPan = ev => { const st = $('stage'), l = st.scrollLeft + ev.clientX, t = st.scrollTop + ev.clientY; st.classList.add('panning'); const end = () => st.classList.remove('panning'); return { move(e) { st.scrollLeft = l - e.clientX; st.scrollTop = t - e.clientY; }, up: end, cancel: end }; };

let lastClick = { t: 0, x: 0, y: 0 };
$('pages').addEventListener('pointerdown', ev => {
  if (ev.target.closest('.ed,button') || drag) return; const v = V.get(ev.target.closest('.page')?.dataset.pid);
  if (ev.button === 1 || (ev.button === 0 && (space || tool === 'hand'))) { ev.preventDefault(); drag = dragPan(ev); return grab(ev); }
  if (ev.button !== 0 || !v) { if (ev.button === 0) { if (ed) closeEd(); clearSel(); } return; }
  if (!known(v.m.id)) return toast('Bu sayfa hâlâ yükleniyor.');
  document.activeElement?.blur?.(); $('stage').focus({ preventScroll: true }); const [x, y] = pt(v, ev), wasEd = !!ed; ev.preventDefault();
  const dbl = ev.timeStamp - lastClick.t < 380 && Math.hypot(ev.clientX - lastClick.x, ev.clientY - lastClick.y) < 6; lastClick = { t: dbl ? 0 : ev.timeStamp, x: ev.clientX, y: ev.clientY };
  const h = ev.target.closest('.sel b'); if (h && sel) { drag = dragHandle(V.get(sel.pid), h.dataset.h, ev); return grab(ev); }
  if (tool === 'text') { const e = hitAt(v, x, y, q => q.t === 't' && (!ed || q.id !== ed.id)); if (e) return openEd(v, e); if (wasEd) { const had = readRuns(ed.div).length; closeEd(); if (had) return; } const y0 = y - pref.text.fs * .7; return openEd(v, null, Math.max(4, x), Math.max(0, y0)); }
  if (ed) { closeEd(); }
  if (tool === 'sel') {
    let e = hitAt(v, x, y); if (!e && sel?.pid === v.m.id) { const b = DN.bounds(selEls()); if (x > b.x && y > b.y && x < b.x + b.w && y < b.y + b.h && selEls().some(q => DN.hit(q, x, y, 4, 1))) e = selEls()[0]; }
    if (dbl) { if (!e) return openEd(v, null, Math.max(4, x), Math.max(0, y - pref.text.fs * .7)); if (e.t === 't') return openEd(v, e); if ('ls'.includes(e.t)) { sel = { pid: v.m.id, ids: new Set([e.id]) }; refresh(); requestAnimationFrame(() => { $('p-lb')?.focus(); $('p-lb')?.select(); }); return; } }
    if (!e) drag = dragMarq(v, x, y, ev);
    else { if (ev.shiftKey) { const s = new Set(sel?.pid === v.m.id ? sel.ids : []); s.has(e.id) ? s.delete(e.id) : s.add(e.id); select(v.m.id, s); return; } if (sel?.pid !== v.m.id || !sel.ids.has(e.id)) select(v.m.id, [e.id]); drag = dragMove(v, x, y, ev); }
  }
  else if (tool === 'pen' || tool === 'hl') drag = dragPen(v, x, y, ev); else if (tool === 'er') drag = dragErase(v, x, y); else if (tool === 'line' || tool === 'arrow') drag = dragLine(v, x, y, ev); else if (tool === 'shape' && armed) drag = dragShape(v, x, y, ev);
  if (drag) grab(ev);
});
let pidDown = null; const grab = ev => { pidDown = ev.pointerId; try { $('stage').setPointerCapture(ev.pointerId); } catch {} };
addEventListener('pointermove', ev => {
  if (drag) { if (ev.pointerId === pidDown) drag.move(ev); return; }
  const v = V.get(ev.target.closest?.('.page')?.dataset.pid);
  if (tool === 'er') return v ? ring(v, ...pt(v, ev)) : ring(null);
  if (tool === 'shape' && armed) { if (ghost && ghost !== v) drawLive(ghost); ghost = v; if (v) { const els = placed(armed, ...pt(v, ev), ev); drawLive(v, g => { g.globalAlpha = .45; els.forEach(e => DN.draw(g, e)); }); } }
});
let ghost = null;
const endDrag = (ev, k) => { if (!drag || ev.pointerId !== pidDown) return; const d = drag; drag = null; d[k](ev); };
addEventListener('pointerup', ev => endDrag(ev, 'up')); addEventListener('pointercancel', ev => endDrag(ev, 'cancel'));
$('stage').addEventListener('wheel', ev => { if (!(ev.ctrlKey || ev.metaKey)) return; ev.preventDefault(); setZoom(z * Math.exp(-Math.max(-60, Math.min(60, ev.deltaY)) * .0035), ev.clientX, ev.clientY); }, { passive: false });
$('pages').addEventListener('contextmenu', ev => {
  if (ev.target.closest('.ed')) return; ev.preventDefault(); const v = V.get(ev.target.closest('.page')?.dataset.pid); if (!v || !known(v.m.id)) return; if (ed) closeEd(); if (tool !== 'sel') setTool('sel');
  const [x, y] = pt(v, ev), e = hitAt(v, x, y); if (e && !(sel?.pid === v.m.id && sel.ids.has(e.id))) select(v.m.id, [e.id]); if (!e) clearSel();
  const paste = { t: 'Yapıştır', k: 'Ctrl+V', off: !clip, f: () => pasteEls(clip.els) };
  menu(ev.clientX, ev.clientY, e ? [{ t: 'Kes', k: 'Ctrl+X', f: () => { copySel(); removeSel(); } }, { t: 'Kopyala', k: 'Ctrl+C', f: () => copySel() }, paste, { t: 'Çoğalt', k: 'Ctrl+D', f: duplicate }, null, { t: 'Öne getir', f: () => order(1) }, { t: 'Arkaya gönder', f: () => order(0) }, { t: 'Aynala', f: flip }, ...(sel.ids.size > 1 ? [{ t: 'Grupla / grubu çöz', f: group }] : []), null, { t: 'Sil', k: 'Delete', del: 1, f: removeSel }]
    : [paste, { t: 'Buraya yazı ekle', f: () => openEd(v, null, x, Math.max(0, y - 12)) }, { t: 'Fotoğraf ekle', f: () => $('f-img').click() }, null, { t: 'Sayfadaki her şeyi seç', k: 'Ctrl+A', f: () => select(v.m.id, pageOf(v.m.id).els.map(q => q.id)) }]);
});

/* ---------- klavye ---------- */
addEventListener('keydown', ev => {
  const t = ev.target, typing = t.matches?.('input,select,textarea,[contenteditable]'), cmd = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
  if (k === 'f1') { ev.preventDefault(); return helpDlg(); }
  if (cmd && k === 's') { ev.preventDefault(); if (ed) syncEd(); flushAll(); toast('Notların zaten otomatik kaydediliyor.'); return; }
  if (!cur || $('dlg').open) return; if (cmd && (k === '+' || k === '=')) { ev.preventDefault(); return setZoom(z * 1.15); } if (cmd && k === '-') { ev.preventDefault(); return setZoom(z / 1.15); } if (cmd && k === '0') { ev.preventDefault(); return setZoom(fitZoom()); }
  if (typing) return;
  if (k === 'escape') { if (!$('menu').hidden) { $('menu').hidden = true; return; } if (drag) { const d = drag; drag = null; d.cancel(); return; } if (sel) return clearSel(); return setTool('sel'); }
  if (cmd) { const f = { z: () => ev.shiftKey ? doRedo() : doUndo(), y: doRedo, d: duplicate, a: () => { const p = curPid(); setTool('sel'); select(p, pageOf(p).els.map(e => e.id)); }, g: () => sel?.ids.size > 1 && group() }[k]; if (f) { ev.preventDefault(); f(); } return; }
  if (k === ' ') { if (t.matches?.('button')) return; ev.preventDefault(); space = true; return; }
  if (sel) {
    if (k === 'delete' || k === 'backspace') { ev.preventDefault(); return removeSel(); }
    if (k === 'enter' && selEls().length === 1) { ev.preventDefault(); const e = selEls()[0]; if (e.t === 't') openEd(V.get(sel.pid), e); else { $('p-lb')?.focus(); $('p-lb')?.select(); } return; }
    const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]; if (d) { ev.preventDefault(); const s = ev.shiftKey ? GRID : pref.snap ? GRID / 2 : 1; return mutate(e => DN.move(e, d[0] * s, d[1] * s)); }
  }
  if (t.matches?.('button') && k === 'enter') return; const q = TOOLS.find(x => x && x[2] && x[2].toLowerCase() === k); if (q && !ev.altKey) { ev.preventDefault(); setTool(q[0]); }
});
addEventListener('keyup', ev => { if (ev.key === ' ') space = false; }); addEventListener('blur', () => { space = false; });
const inField = () => document.activeElement?.matches?.('input,select,textarea,[contenteditable]') || $('dlg').open;
document.addEventListener('copy', ev => { if (inField() || !sel) return; ev.preventDefault(); copySel(ev.clipboardData); });
document.addEventListener('cut', ev => { if (inField() || !sel) return; ev.preventDefault(); copySel(ev.clipboardData); removeSel(); });
document.addEventListener('paste', ev => {
  if (inField() || !cur) return; ev.preventDefault(); const d = ev.clipboardData, own = d.getData('application/x-dersnotu'), im = [...d.files].filter(f => f.type.startsWith('image/')), tx = d.getData('text/plain').replace(/\u200b/g, '');
  if (own) try { const els = DN.unpack(JSON.parse(own)); if (JSON.stringify(DN.pack(clip?.els || [])) !== own) clip = { els, at: 0 }; return pasteEls(els); } catch {}
  if (im.length) return A.addImages(im); if (tx.trim()) { const pid = curPid(), [x, y] = center(pid), m = meta(pid), e = { t: 't', id: uid(), x: 60, y: Math.max(20, y - 60), runs: [{ t: tx.replace(/\r/g, '').replace(/\t/g, '    ') }], ...pref.text }; if (DN.layout(e).w > m.w - 100) e.w = m.w - 100; addEls(pid, [e]); } else if (clip) pasteEls(clip.els);
});

/* ---------- not listesi ---------- */
const live = () => [...ST.notes.values()].filter(n => !n.trash).sort((a, b) => (b.m || 0) - (a.m || 0));
const fold = s => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
const when = t => { const d = new Date(t || Date.now()), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString('tr', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('tr', { day: 'numeric', month: 'short', ...(d.getFullYear() !== n.getFullYear() ? { year: 'numeric' } : {}) }); };
const renderNotes = () => {
  if (!ST.ready) { $('notes').innerHTML = '<p>Notların yükleniyor…</p>'; return; }
  const all = live(), trash = [...ST.notes.values()].filter(n => n.trash), F = ST.folders; if (pref.folder !== '*' && pref.folder !== '#' && !F.some(f => f.id === pref.folder)) pref.folder = '*';
  const row = (id, n, c, ic, dots) => `<div class="fold ${pref.folder === id ? 'on' : ''}" data-f="${esc(id)}"><button data-a="folder">${ico(ic)}<span>${esc(n)}</span><b>${c || ''}</b></button>${dots ? `<button class="dots" data-a="fmenu" aria-label="Klasör işlemleri">${ico('more')}</button>` : ''}</div>`;
  $('folders').innerHTML = row('*', 'Tüm notlar', all.length, 'menu') + F.map(f => row(f.id, f.name, all.filter(n => n.folder === f.id).length, 'folder', 1)).join('') + (trash.length || pref.folder === '#' ? row('#', 'Çöp kutusu', trash.length, 'del') : '') + `<div class="fold add"><button data-a="fadd">${ico('plus')}<span>Klasör ekle</span></button></div>`;
  const q = fold($('q').value.trim()), list = (pref.folder === '#' ? trash : pref.folder === '*' || q ? all : all.filter(n => n.folder === pref.folder)).filter(n => !q || fold(n.title + ' ' + n.pages.map(p => p.x || '').join(' ')).includes(q));
  $('notes').innerHTML = list.map(n => { let sub = `${n.pages.length} sayfa, ${when(n.m)}`; if (q) { const p = n.pages.find(p => p.x && fold(p.x).includes(q)); if (p) { const i = fold(p.x).indexOf(q); sub = '…' + p.x.slice(Math.max(0, i - 14), i + 34); } } return `<div class="note ${cur?.id === n.id ? 'on' : ''}" data-n="${esc(n.id)}" draggable="true"><button data-a="open"><strong>${esc(n.title || 'Adsız not')}</strong><small>${esc(sub)}</small></button><button class="dots" data-a="nmenu" aria-label="Not işlemleri">${ico('more')}</button></div>`; }).join('') || `<p>${q ? 'Eşleşen not yok.' : pref.folder === '#' ? 'Çöp kutusu boş.' : 'Burada henüz not yok.'}</p>`;
  if (!cur) showEmpty();
};
const newPage = (o = {}) => ({ id: uid(), w: PW, h: PH, bg: pref.bg, pc: pref.pc || undefined, ...o });
const makeNote = A.makeNote = (title, pages, files = []) => ({ id: uid(), title, folder: pref.folder === '*' || pref.folder === '#' ? null : pref.folder, m: Date.now(), created: Date.now(), pages, files });
const addNote = async (title = '', pages = [newPage()], files) => { const n = makeNote(title, pages, files); ST.saveNote(n); if (pref.folder === '#') pref.folder = '*'; $('q').value = ''; await openNote(n.id); return n; };
A.addNote = addNote; A.newPage = newPage;
let openSeq = 0;
const openNote = A.openNote = async id => {
  const n = ST.notes.get(id); if (!n || cur?.id === id) { if (innerWidth <= 900) setSide(false); return; }
  closeNote(); const my = ++openSeq; cur = n; pref.note = id; savePref(); $('empty').hidden = true; $('title').value = n.title; $('title').disabled = false;
  const loc = await ST.localPages(id); if (my !== openSeq) return; for (const [pid, d] of loc) P.set(pid, { els: DN.unpack(d.els), u: d.u });
  if (!pref.z) { z = 1; z = fitZoom(); } else z = pref.z; $('zoomv').textContent = Math.round(z * 100) + '%'; buildPages(); if (innerWidth <= 900) setSide(false);
  let top = 0; try { const [a, b] = (sessionStorage.getItem('dn-scroll') || '').split('|'); if (a === id) top = +b * z; } catch {} $('stage').scrollTop = top; $('stage').scrollLeft = 0; setTool(n.trash ? 'hand' : tool); renderNotes(); refresh(); watch(); ST.onStatus(ST.status);
  for (const f of n.files || []) if (!DN.images[f]) loadImage(f);
};
const watch = () => { unwatch(); if (!cur) return; const n = cur; unwatch = ST.watchPages(n.id, pid => P.get(pid)?.u, (pid, d) => { if (cur !== n) return; if (ed?.v.m.id === pid || pageTimers.has(pid)) return; P.set(pid, { els: DN.unpack(d.els), u: d.u }); undo = undo.filter(h => !h.c.some(c => c[0] === pid)); redo = []; if (sel?.pid === pid) sel = null; for (const e of P.get(pid).els) if (e.src && !DN.images[e.src]) loadImage(e.src); const v = V.get(pid); if (v) { setWait(v); drawMain(v); } refresh(); }, e => { for (const v of V.values()) if (v.wait) v.wait.textContent = 'Bu sayfanın içeriği alınamadı. Bağlantını kontrol edip notu yeniden aç.'; }); };
const closeNote = () => { if (!cur) return; closeEd(); flushAll(); unwatch(); unwatch = () => {}; cur = null; P = new Map(); for (const v of V.values()) { io.unobserve(v.el); } V.clear(); $('pages').innerHTML = ''; undo = []; redo = []; sel = null; selEl = null; ringEl = null; ghost = null; A.pdfForget?.(); };
const loadImage = A.loadImage = async k => { if (DN.images[k] === null) return; try { const b = await ST.file(k); if (!b || !b.type.startsWith('image/')) return; DN.images[k] = await createImageBitmap(b); V.forEach(v => { if (v.vis && pageOf(v.m.id).els.some(e => e.src === k)) drawMain(v); }); } catch (e) { console.warn('fotoğraf', e); } };
const setSide = on => { pref.side = on; savePref(); $('app').classList.toggle('noside', !on); };
const showEmpty = () => {
  const e = $('empty'); $('title').value = ''; $('title').disabled = true; $('status').textContent = ''; $('pgno').value = ''; $('pgtot').textContent = ''; $('panel').hidden = true; $('props').innerHTML = ''; if (!e.hidden && e.firstChild) return; e.hidden = false;
  e.innerHTML = `<canvas width="1440" height="560" aria-hidden="true"></canvas><h2>Yaz, çiz, şekil yerleştir</h2><p>Yeni bir sayfa aç ya da ders PDF'ini açıp üzerine çiz. Yaptığın her şey kendiliğinden kaydedilir.</p><div><button class="cta" data-a="new">${ico('plus')}Yeni not</button><button class="cta alt" data-a="pdf">${ico('pdf')}PDF aç</button><button class="cta alt" data-a="sample">Örnek notu aç</button></div>`;
  const c = e.querySelector('canvas'), g = c.getContext('2d'); g.scale(2, 2); paper(g, { w: 720, h: 280, bg: 'grid', pc: undefined }); g.save(); g.translate(60, 40); tplEls('simple').forEach(q => DN.draw(g, q)); g.restore(); g.save(); g.translate(480, 60); DN.draw(g, DN.newShape('tsd', 0, 0, 200, 160)); DN.draw(g, { t: 'p', c: INK[1], lw: 2.5, p: [48, 130, 52, 112, 58, 100, 66, 88, 90, 88, 130, 88, 134, 130, 100, 130, 48, 130] }); g.restore();
};
const sample = async () => {
  const pg = newPage({ bg: 'grid' }), T = (x, y, runs, o = {}) => ({ t: 't', id: uid(), x, y, runs, fs: 18, ff: 'sans', c: INK[0], ...o }), r = s => DN.parse(s).map(q => q.s ? q : { t: q.t });
  const els = [T(60, 40, [{ t: 'Örnek: basit kiriş mesnet tepkileri', b: 1 }], { fs: 26 }), T(60, 86, r('w = 2 kN/m (4 m boyunca), P = 6 kN, L = 8 m')), ...tplEls('simple').map(e => DN.move(e, 200, 140)), T(60, 370, r('ΣM_A = 0:   B_y ·8 − 6·6,5 − (2·4)·4 = 0'), { ff: 'serif', fs: 20 }), T(60, 410, r('B_y = (39 + 32)/8 = 8,875 kN'), { ff: 'serif', fs: 20 }), T(60, 450, r('ΣF_y = 0:   A_y = 6 + 8 − 8,875 = 5,125 kN'), { ff: 'serif', fs: 20 }), { t: 'l', id: uid(), k: 'force', x1: 220, y1: 340, x2: 220, y2: 300, c: INK[2], lw: 2.5 }, T(60, 520, [{ t: 'Dene: ', b: 1 }, { t: 'bir şekle tıkla, taşı, köşesinden boyutlandır. Etiketi değiştirmek için çift tıkla.\nSoldaki S ile şekiller, T ile yazı, P ile kalem açılır.' }], { w: 640 })];
  const n = makeNote('Örnek: basit kiriş', [pg]); P = new Map(); ST.saveNote(n); await openNote(n.id); commit({ [pg.id]: els.filter(e => !(e.k === 'force' && e.y1 === 340)) }); undo = []; setTool('sel');
};
const trashNote = n => { n.trash = Date.now(); if (cur === n) { closeNote(); pref.note = null; savePref(); } ST.saveNote(n).then(renderNotes); renderNotes(); toast('Not çöp kutusuna taşındı.'); };
const noteMenu = (n, x, y) => n.trash ? menu(x, y, [{ t: 'Geri yükle', f: () => { delete n.trash; ST.saveNote(n).then(renderNotes); renderNotes(); } }, { t: 'Kalıcı olarak sil', del: 1, f: async () => { if (await sure('Not kalıcı olarak silinsin mi?', `"${n.title || 'Adsız not'}" ve içindeki çizimler geri getirilemez.`, 'Kalıcı sil')) { if (cur === n) closeNote(); await ST.purge(n); renderNotes(); } } }])
  : menu(x, y, [{ t: 'Adını değiştir', f: async () => { const s = await ask('Notun adı', n.title); if (s) { n.title = s; if (cur === n) $('title').value = s; touchNote(n); } } }, { t: 'Klasöre taşı', f: () => menu(x, y, [{ t: 'Klasörsüz', f: () => { n.folder = null; touchNote(n); } }, ...ST.folders.map(f => ({ t: f.name, k: n.folder === f.id ? 'şu an' : '', f: () => { n.folder = f.id; touchNote(n); } }))]) }, { t: 'Kopyasını oluştur', f: () => copyNote(n) }, null, { t: 'PDF olarak indir', f: () => A.exportPdf(n) }, { t: 'Yedek dosyası indir', f: () => A.backup([n]) }, null, { t: 'Çöp kutusuna taşı', del: 1, f: () => trashNote(n) }]);
const touchNote = n => { ST.saveNote(n).then(renderNotes); renderNotes(); };
const copyNote = async n => { if (cur === n) flushAll(); const pg = await A.allPages(n), c = { ...makeNote((n.title || 'Adsız not') + ' (kopya)', [], n.files), folder: n.folder }; for (const m of n.pages) { const id = uid(), q = { ...m, id }; delete q.c; c.pages.push(q); const s = pg.get(m.id); if (s?.length) { const o = { els: s, u: 0 }; await ST.savePage(c.id, id, o); q.c = o.u; } } ST.saveNote(c); renderNotes(); openNote(c.id); };
A.allPages = async n => { const m = new Map(); for (const [k, d] of await ST.allPages(n)) m.set(k, DN.unpack(d.els)); if (cur === n) for (const [k, d] of P) if (known(k)) m.set(k, d.els); return m; };

/* ---------- sayfa işlemleri ---------- */
const addPage = (after, o) => { if (ed) closeEd(); const i = after ? cur.pages.findIndex(p => p.id === after) : cur.pages.length - 1, ref = cur.pages[i] || {}, p = newPage({ ...(ref.pdf ? {} : { bg: ref.bg || pref.bg, pc: ref.pc }), ...o }); commit({}, [...cur.pages.slice(0, i + 1), p, ...cur.pages.slice(i + 1)]); cur.m = Date.now(); goPage(i + 1); };
const pageMenu = (pid, x, y) => {
  const i = cur.pages.findIndex(p => p.id === pid), m = cur.pages[i], put = f => { const a = [...cur.pages]; f(a); commit({}, a); };
  menu(x, y, [{ t: 'Altına boş sayfa ekle', f: () => addPage(pid) }, { t: 'Sayfayı çoğalt', f: () => { const c = { ...m, id: uid(), c: undefined }; const a = [...cur.pages]; a.splice(i + 1, 0, c); commit({ [c.id]: reId(pageOf(pid).els) }, a); } }, { t: 'Yukarı taşı', off: !i, f: () => put(a => a.splice(i - 1, 0, a.splice(i, 1)[0])) }, { t: 'Aşağı taşı', off: i === cur.pages.length - 1, f: () => put(a => a.splice(i + 1, 0, a.splice(i, 1)[0])) }, null, ...(m.pdf ? [] : [{ t: 'Sayfa türü ve rengi…', k: 'B', f: () => { goPage(i); requestAnimationFrame(() => { panel = 'page'; shown = ''; renderPanel(); }); } }, null]), { t: 'Bu sayfayı resim olarak indir', f: () => A.exportPng(pid) }, { t: 'Sayfadaki çizimleri temizle', off: !pageOf(pid).els.length, f: () => commit({ [pid]: [] }) }, { t: 'Sayfayı sil', del: 1, off: cur.pages.length < 2, f: () => { put(a => a.splice(i, 1)); toast('Sayfa silindi. Ctrl+Z ile geri alabilirsin.'); } }]);
};

/* ---------- tıklamalar ---------- */
const ACT = {
  side: () => setSide($('app').classList.contains('noside')), new: newNoteDlg, theme: themeDlg, help: helpDlg, pdf: () => $('f-pdf').click(), sample, undo: doUndo, redo: doRedo, 'zoom-in': () => userZoom(z * 1.15), 'zoom-out': () => userZoom(z / 1.15), 'zoom-fit': () => { pref.z = 0; savePref(); setZoom(fitZoom()); },
  'pg-add': () => addPage(), 'pg-prev': () => goPage(cur.pages.findIndex(p => p.id === curPid()) - 1), 'pg-next': () => goPage(cur.pages.findIndex(p => p.id === curPid()) + 1), 'panel-x': () => { panel = null; if (armed) setTool('sel'); renderPanel(); },
  pgmenu: (b) => { const r = b.getBoundingClientRect(); pageMenu(b.closest('.page').dataset.pid, r.left - 150, r.bottom + 4); }, folder: b => { pref.folder = b.parentNode.dataset.f; savePref(); renderNotes(); }, open: b => openNote(b.parentNode.dataset.n),
  nmenu: b => { const r = b.getBoundingClientRect(); noteMenu(ST.notes.get(b.parentNode.dataset.n), r.left, r.bottom + 2); },
  fmenu: b => { const r = b.getBoundingClientRect(), f = ST.folders.find(q => q.id === b.parentNode.dataset.f); menu(r.left, r.bottom + 2, [{ t: 'Adını değiştir', f: async () => { const s = await ask('Klasörün adı', f.name); if (s) { f.name = s; ST.saveFolders(); renderNotes(); } } }, { t: 'Klasörü sil', del: 1, f: async () => { const ns = [...ST.notes.values()].filter(n => n.folder === f.id); if (ns.length && !await sure('Klasör silinsin mi?', `İçindeki ${ns.length} not silinmez, "Tüm notlar" altında kalır.`, 'Klasörü sil')) return; ST.folders = ST.folders.filter(q => q !== f); ST.saveFolders(); ns.forEach(n => { n.folder = null; ST.saveNote(n); }); renderNotes(); } }]); },
  fadd: async () => { const s = await ask('Yeni klasör', '', 'Ekle'); if (s) { const f = { id: uid(), name: s }; ST.folders.push(f); pref.folder = f.id; savePref(); ST.saveFolders(); renderNotes(); } },
  export: b => { if (!cur) return; const r = b.getBoundingClientRect(); menu(r.right - 260, r.bottom + 4, [{ t: 'Notu PDF olarak indir', f: () => A.exportPdf(cur) }, { t: 'Bu sayfayı PDF olarak indir', f: () => A.exportPdf(cur, curPid()) }, { t: 'Bu sayfayı resim olarak indir', f: () => A.exportPng(curPid()) }, null, { t: 'Düzenlenebilir yedek indir', f: () => A.backup([cur]) }]); },
  'backup-all': () => { const l = live(); l.length ? A.backup(l) : toast('Yedeklenecek not yok.'); }, restore: () => $('f-json').click(),
};
const userZoom = q => { setZoom(q); pref.z = z; savePref(); };
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && ACT[b.dataset.a]) ACT[b.dataset.a](b); const t = e.target.closest('#tools [data-t]'); if (t) { if (!cur && t.dataset.t !== 'pdf') return toast('Önce bir not aç.'); setTool(t.dataset.t); } });
$('tools').addEventListener('mousedown', e => { if (ed && e.target.closest('[data-t=sym]')) e.preventDefault(); });
$('title').addEventListener('input', () => { if (cur) { cur.title = $('title').value; cur.m = Date.now(); saveNoteSoon(); } }); $('title').addEventListener('keydown', e => { if (e.key === 'Enter') $('stage').focus(); });
$('q').addEventListener('input', renderNotes); $('pgno').addEventListener('change', () => { goPage(+$('pgno').value - 1); $('pgno').blur(); }); $('pgno').addEventListener('keydown', e => { if (e.key === 'Enter') $('pgno').blur(); });
$('notes').addEventListener('contextmenu', e => { const n = e.target.closest('.note'); if (n) { e.preventDefault(); noteMenu(ST.notes.get(n.dataset.n), e.clientX, e.clientY); } });
$('notes').addEventListener('dragstart', e => { const n = e.target.closest('.note'); if (n) e.dataTransfer.setData('application/x-dersnotu-not', n.dataset.n); });
$('folders').addEventListener('dragover', e => { const f = e.target.closest('[data-f]'); document.querySelectorAll('.fold.over').forEach(x => x.classList.remove('over')); if (f && e.dataTransfer.types.includes('application/x-dersnotu-not')) { e.preventDefault(); f.classList.add('over'); } });
$('folders').addEventListener('drop', e => { const f = e.target.closest('[data-f]'), n = ST.notes.get(e.dataTransfer.getData('application/x-dersnotu-not')); if (!f || !n) return; e.preventDefault(); if (f.dataset.f === '#') return trashNote(n); n.folder = f.dataset.f === '*' ? null : f.dataset.f; touchNote(n); });

/* ---------- başlangıç ---------- */
const origSave = ST.savePage; ST.savePage = (...a) => { const n = ST.notes.get(a[0]); if (n) n.m = Date.now(); return origSave(...a); };
ST.onStatus = s => { const t = { load: '', connect: 'Bağlanıyor…', saving: 'Kaydediliyor…', saved: 'Kaydedildi', local: 'Bu bilgisayarda kayıtlı', retry: 'Buluta ulaşılamadı, bu bilgisayarda kayıtlı', full: 'Depolama alanı doldu, eski notları sil' }[s]; $('status').textContent = cur ? t : ''; $('status').classList.toggle('bad', s === 'full' || s === 'retry'); };
ST.onNotes = () => {
  if (cur) { const n = ST.notes.get(cur.id); if (!n) { closeNote(); } else if (n !== cur) { const old = cur; if (pageTimers.size || noteTimer) { ST.notes.set(cur.id, cur); } else { cur = n; if (document.activeElement !== $('title')) $('title').value = n.title; if (JSON.stringify(old.pages.map(p => [p.id, p.bg, p.pc])) !== JSON.stringify(n.pages.map(p => [p.id, p.bg, p.pc]))) { undo = []; redo = []; if (ed) closeEd(); buildPages(); V.forEach(v => { v.bgS = 0; redraw(v); }); } else for (const v of V.values()) { v.m = meta(v.m.id) || v.m; setWait(v); } } } }
  renderNotes(); if (!cur && !A.booted) { A.booted = 1; const n = ST.notes.get(pref.note); if (n && !n.trash) openNote(n.id); else showEmpty(); } ST.onStatus(ST.status);
};
ST.onCloud = () => watch();
ST.onFile = (k, w) => { if (w === 'local') toast('Bu dosya 32 MB sınırını aşıyor ya da hesaba yüklenemiyor; yalnızca bu bilgisayarda saklanacak.', 6000); };
addEventListener('resize', () => { if (cur && !pref.z) setZoom(fitZoom()); else pageInfo(); });
setSide(innerWidth > 900 && pref.side); setTool('sel'); if (!ST.ready) renderNotes();
Promise.all(['sans', 'serif', 'el'].flatMap(f => ['400 16px ', 'italic 400 16px ', '700 16px '].map(s => document.fonts.load(s + DN.FONTS[f], 'aşĞθΣ').catch(() => {})))).then(() => { DN.fontV++; V.forEach(drawMain); shown = ''; renderPanel(); $('empty').innerHTML = ''; if (!cur && ST.ready) showEmpty(); });
A.start = () => ST.init();
}
