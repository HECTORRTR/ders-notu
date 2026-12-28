'use strict';
{
// Çizim motoru: her öğe (kalem, çizgi, şekil, metin, fotoğraf) burada canvas'a çizilir.
// Aynı kod ekranda, küçük önizlemelerde ve dışa aktarmada kullanılır.
const DN = window.DN = {};

DN.FONTS = { sans: "'Not Sans','Segoe UI',Arial,sans-serif", serif: "'Not Serif','Cambria Math','Times New Roman',serif", el: "'Not El','Segoe Print',cursive" };
const mctx = document.createElement('canvas').getContext('2d');
const TAU = Math.PI * 2;

// Kâğıt rengi. Koyu kâğıtta koyu mürekkep açık gösterilir; kayıtlı renk değişmez.
DN.paper = '#ffffff'; DN.dark = false;
const inkC = {};
DN.ink = c => {
  if (!DN.dark || !/^#[0-9a-f]{6}$/i.test(c || '')) return c;
  if (inkC[c]) return inkC[c];
  const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; let l = (M + m) / 2, h = 0, sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  if (d) h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  if (sat < .2 || d < .1) { l = Math.max(l, 1 - l * .75); } else { l = Math.max(l, .68); sat = Math.min(sat, .88); }
  return inkC[c] = `hsl(${(h * 60).toFixed(0)} ${(sat * 100).toFixed(0)}% ${(l * 100).toFixed(0)}%)`;
};

/* ---------- yazı ---------- */
const fontOf = (st, fs, fam) => `${st.i ? 'italic ' : ''}${st.b ? '700 ' : '400 '}${(st.s ? fs * .68 : fs).toFixed(2)}px ${DN.FONTS[fam] || DN.FONTS.sans}`;
DN.fontOf = fontOf;

// "F_A = x^2" gibi etiketleri üs / alt simge parçalarına ayırır
DN.parse = str => {
  const out = []; let s = 0, buf = '';
  const push = () => { if (buf) out.push({ t: buf, s }); buf = ''; };
  for (const ch of String(str || '')) {
    if (ch === '^' || ch === '_') { push(); const n = ch === '^' ? 1 : -1; s = s === n ? 0 : n; }
    else if (/[\s=+\-·/(),]/.test(ch) && s) { push(); s = 0; buf += ch; }
    else buf += ch;
  }
  push(); return out;
};
const segW = (segs, fs, fam) => segs.reduce((w, r) => { mctx.font = fontOf(r, fs, fam); return w + mctx.measureText(r.t).width; }, 0);
const drawSegs = (g, segs, x, y, fs, fam) => {
  for (const r of segs) {
    g.font = fontOf(r, fs, fam);
    g.fillText(r.t, x, y + (r.s > 0 ? -.36 * fs : r.s < 0 ? .17 * fs : 0));
    x += g.measureText(r.t).width;
  }
  return x;
};
// Şekil üstündeki etiket: şekil dönse de aynalansa da yazı düz okunur
const label = (g, str, x, y, o = {}) => {
  if (!str) return;
  const e = g.__e || {}, fs = o.s || e.ls || 17, fam = o.f || 'serif', segs = DN.parse(str), w = segW(segs, fs, fam);
  g.save(); g.translate(x, y);
  if (e.fx) g.scale(-1, 1);
  if (e.r) g.rotate(-e.r);
  let a = o.a || 'c'; if (e.fx) a = a === 'l' ? 'r' : a === 'r' ? 'l' : a;
  g.fillStyle = o.c || g.strokeStyle; g.globalAlpha = 1; g.textBaseline = 'alphabetic';
  drawSegs(g, segs, a === 'l' ? 0 : a === 'r' ? -w : -w / 2, fs * .33, fs, fam);
  g.restore();
};

// Metin kutusu yerleşimi. runs: [{t, b, i, u, s}]
const layCache = new WeakMap();
DN.layout = e => {
  const hit = layCache.get(e); if (hit && hit.v === DN.fontV) return hit;
  const fs = e.fs, fam = e.ff, lh = fs * 1.4, max = e.w || Infinity, lines = [[]];
  let x = 0, word = [], ww = 0, wide = 0;
  const meas = p => { mctx.font = fontOf(p, fs, fam); return mctx.measureText(p.t).width; };
  const put = p => { p.x = x; x += p.w; lines[lines.length - 1].push(p); };
  const nl = () => { wide = Math.max(wide, x); lines.push([]); x = 0; };
  const flush = () => {
    if (!word.length) return;
    if (x && x + ww > max + .5) nl();
    if (ww > max + .5) for (const p of word) for (const ch of p.t) { const q = { ...p, t: ch }; q.w = meas(q); if (x && x + q.w > max) nl(); put(q); }
    else word.forEach(put);
    word = []; ww = 0;
  };
  for (const r of e.runs) for (const tok of r.t.split(/(\n|[^\S\n]+)/)) {
    if (!tok) continue;
    if (tok === '\n') { flush(); nl(); continue; }
    const p = { ...r, t: tok }; p.w = meas(p);
    if (/^\s/.test(tok)) { flush(); put(p); } else { word.push(p); ww += p.w; }
  }
  flush(); wide = Math.max(wide, x);
  mctx.font = fontOf({}, fs, fam); const fm = mctx.measureText('x'), base = (lh - fm.fontBoundingBoxAscent - fm.fontBoundingBoxDescent) / 2 + fm.fontBoundingBoxAscent;
  const res = { v: DN.fontV, base, lines, lh, w: e.w || Math.max(wide, 8), h: lines.length * lh };
  layCache.set(e, res); return res;
};
DN.fontV = 0;
DN.plain = e => e.t === 't' ? e.runs.map(r => r.t).join('') : e.lb || '';

/* ---------- küçük çizim yardımcıları ---------- */
const ln = (g, p, close, fill) => {
  g.beginPath(); g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  if (close) g.closePath(); if (fill) tint(g, fill); g.stroke();
};
const tint = (g, a) => { const e = g.__e; if (e.f === 0) return; g.save(); g.fillStyle = DN.ink(e.f || e.c); g.globalAlpha *= typeof a === 'number' ? a : e.f ? .22 : 0; g.fill(); g.restore(); };
const solid = (g, c) => { g.save(); g.fillStyle = c || g.strokeStyle; g.fill(); g.restore(); };
const circ = (g, x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TAU); if (fill) tint(g, fill); g.stroke(); };
const head = (g, x, y, a, s) => {
  g.save(); g.setLineDash([]); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.lineTo(-s, -s * .36); g.lineTo(-s * .8, 0); g.lineTo(-s, s * .36); g.closePath(); solid(g); g.restore();
};
const arr = (g, x1, y1, x2, y2, s, both) => {
  const a = Math.atan2(y2 - y1, x2 - x1), L = Math.hypot(x2 - x1, y2 - y1); s = Math.min(s || 9 + g.lineWidth * 1.6, L * .8);
  const c = Math.cos(a) * s * .7, d = Math.sin(a) * s * .7;
  ln(g, [x1 + (both ? c : 0), y1 + (both ? d : 0), x2 - c, y2 - d]); head(g, x2, y2, a, s); if (both) head(g, x1, y1, a + Math.PI, s);
};
const hatch = (g, x1, y1, x2, y2, d = 9, n) => { // zemin taraması; d: tarama derinliği (sağ el yönü)
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, k = n || Math.max(2, Math.round(L / 8));
  g.save(); g.lineWidth = Math.max(1, g.lineWidth * .6);
  for (let i = 1; i <= k; i++) { const t = L * i / k, x = x1 + ux * t, y = y1 + uy * t; ln(g, [x, y, x - ux * d - uy * d, y - uy * d + ux * d]); }
  g.restore();
};
const thin = (g, f) => { g.save(); g.lineWidth = Math.max(1, g.lineWidth * .65); f(); g.restore(); };
const zig = (g, x1, y1, x2, y2, amp, n) => { // yay
  const L = Math.hypot(x2 - x1, y2 - y1), a = Math.atan2(y2 - y1, x2 - x1), lead = L * .14; g.save(); g.translate(x1, y1); g.rotate(a);
  const p = [0, 0, lead, 0], st = (L - 2 * lead) / n; for (let i = 0; i < n; i++) p.push(lead + st * (i + .5), i % 2 ? amp : -amp); p.push(L - lead, 0, L, 0); ln(g, p); g.restore();
};
const axes = (g, w, h, X, Y) => { arr(g, 14, h - 14, w, h - 14); arr(g, 14, h - 14, 14, 0); label(g, X, w - 6, h - 2, {}); label(g, Y, 2, 8, { a: 'c' }); };
const dome = (g, w, h, skew) => { // doyma eğrisi
  const y = h - 14, cx = 14 + (w - 14) * (skew ? .36 : .46), top = h * .24;
  g.beginPath(); g.moveTo(14 + (w - 14) * .12, y - 2);
  if (skew) { g.bezierCurveTo(14 + (w - 14) * .15, h * .42, cx - w * .1, top, cx, top); g.bezierCurveTo(cx + w * .13, top, cx + w * .2, h * .72, w * .93, y - 4); }
  else { g.bezierCurveTo(14 + (w - 14) * .24, h * .56, cx - w * .13, top, cx, top); g.bezierCurveTo(cx + w * .13, top, 14 + (w - 14) * .72, h * .56, 14 + (w - 14) * .84, y - 2); }
  g.stroke();
};

/* ---------- hazır şekiller ---------- */
// w,h: ilk boyut (20'lik ızgaraya oturur). lp: etiketin yeri [x oranı, y oranı, dx, dy, hizalama]
const S = DN.SHAPES = {};
const def = (k, n, w, h, d, o = {}) => { S[k] = { k, n, w, h, d, ...o }; };

// Temel
def('rect', 'Dikdörtgen', 120, 80, (g, w, h) => ln(g, [0, 0, w, 0, w, h, 0, h], 1, 'f'), { open: 1 });
def('round', 'Yuvarlak köşeli', 120, 80, (g, w, h) => { g.beginPath(); g.roundRect(0, 0, w, h, Math.min(16, w / 4, h / 4)); tint(g, 'f'); g.stroke(); }, { open: 1 });
def('ell', 'Daire / elips', 80, 80, (g, w, h) => { g.beginPath(); g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, TAU); tint(g, 'f'); g.stroke(); }, { open: 1 });
def('tri', 'Üçgen', 100, 80, (g, w, h) => ln(g, [w / 2, 0, w, h, 0, h], 1, 'f'), { open: 1 });
def('rtri', 'Dik üçgen', 120, 80, (g, w, h) => { ln(g, [0, h, w, h, w, 0], 1, 'f'); thin(g, () => { const s = Math.min(12, w / 5, h / 5); ln(g, [w - s, h, w - s, h - s, w, h - s]); }); }, { open: 1 });
def('para', 'Paralelkenar', 120, 60, (g, w, h) => ln(g, [w * .22, 0, w, 0, w * .78, h, 0, h], 1, 'f'), { open: 1 });
def('dia', 'Eşkenar dörtgen', 100, 80, (g, w, h) => ln(g, [w / 2, 0, w, h / 2, w / 2, h, 0, h / 2], 1, 'f'), { open: 1 });
def('cube', 'Küp / prizma', 100, 100, (g, w, h) => { const d = Math.min(w, h) * .3; ln(g, [0, d, w - d, d, w - d, h, 0, h], 1, 'f'); ln(g, [0, d, d, 0, w, 0, w - d, d]); ln(g, [w, 0, w, h - d, w - d, h]); });
def('cyl', 'Silindir', 80, 100, (g, w, h) => { const r = Math.min(h * .14, 16); g.beginPath(); g.ellipse(w / 2, r, w / 2, r, 0, 0, TAU); g.moveTo(0, r); g.lineTo(0, h - r); g.ellipse(w / 2, h - r, w / 2, r, 0, Math.PI, 0, true); g.lineTo(w, r); tint(g, 'f'); g.stroke(); });
def('carr', 'Eğri ok', 100, 60, (g, w, h) => { g.beginPath(); g.moveTo(0, h); g.quadraticCurveTo(w * .15, 4, w - 8, 5); g.stroke(); head(g, w, 6, .12, 9 + g.lineWidth * 1.6); });
def('ang', 'Açı yayı', 60, 60, (g, w, h) => { ln(g, [w * .77, h * .23, 0, h, w, h]); g.beginPath(); g.ellipse(0, h, w * .55, h * .55, 0, -Math.PI / 4, 0); g.stroke(); }, { lb: 'θ', lp: [.72, .74] });
def('brace', 'Süslü parantez', 20, 100, (g, w, h) => { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w * .9, 0, w * .1, h / 2, w, h / 2); g.bezierCurveTo(w * .1, h / 2, w * .9, h, 0, h); g.stroke(); }, { lp: [1, .5, 8, 0, 'l'] });
def('xy', 'x-y eksenleri', 160, 120, (g, w, h) => axes(g, w, h, 'x', 'y'));
def('xyc', 'Dört bölge', 160, 160, (g, w, h) => { arr(g, 0, h / 2, w, h / 2); arr(g, w / 2, h, w / 2, 0); label(g, 'x', w - 6, h / 2 + 14); label(g, 'y', w / 2 + 13, 6); });
def('xyz', 'x-y-z eksenleri', 120, 120, (g, w, h) => { const x = w * .36, y = h * .62; arr(g, x, y, w, y); arr(g, x, y, x, 0); arr(g, x, y, 0, h); label(g, 'y', w - 4, y + 14); label(g, 'z', x + 12, 6); label(g, 'x', 24, h - 2); });
def('table', 'Tablo 3×3', 180, 90, (g, w, h) => { ln(g, [0, 0, w, 0, w, h, 0, h], 1, 'f'); thin(g, () => { for (const t of [1 / 3, 2 / 3]) { ln(g, [w * t, 0, w * t, h]); ln(g, [0, h * t, w, h * t]); } }); }, { open: 1 });

// Statik
def('beam', 'Kiriş', 240, 20, (g, w, h) => ln(g, [0, 0, w, 0, w, h, 0, h], 1, .12));
def('pin', 'Sabit mafsal', 40, 40, (g, w, h) => { const r = Math.min(4, h / 9), b = h * .76; ln(g, [w / 2, r, w * .86, b, w * .14, b], 1, .12); g.beginPath(); g.arc(w / 2, r, r, 0, TAU); solid(g, DN.paper); g.stroke(); ln(g, [0, b, w, b]); hatch(g, 0, b, w, b, h * .2); }, { lb: 'A', lp: [0, .4, -4, 0, 'r'] });
def('roller', 'Kayar mesnet', 40, 40, (g, w, h) => { const r = Math.min(4, h / 9), b = h * .56, R = h * .1; ln(g, [w / 2, r, w * .86, b, w * .14, b], 1, .12); g.beginPath(); g.arc(w / 2, r, r, 0, TAU); solid(g, DN.paper); g.stroke(); circ(g, w * .3, b + R, R); circ(g, w * .7, b + R, R); ln(g, [0, b + 2 * R, w, b + 2 * R]); hatch(g, 0, b + 2 * R, w, b + 2 * R, h * .2); }, { lb: 'B', lp: [1, .4, 4, 0, 'l'] });
def('fixed', 'Ankastre mesnet', 20, 80, (g, w, h) => { g.save(); g.lineWidth *= 1.5; ln(g, [w, 0, w, h]); g.restore(); hatch(g, w, 0, w, h, w * .6); }, { lb: 'A', lp: [0, .5, -2, 0, 'r'] });
def('hinge', 'Mafsal', 20, 20, (g, w, h) => { g.beginPath(); g.ellipse(w / 2, h / 2, w * .3, h * .3, 0, 0, TAU); solid(g, DN.paper); g.stroke(); }, { lp: [.5, 0, 0, -8] });
def('ground', 'Zemin', 160, 20, (g, w, h) => { ln(g, [0, 2, w, 2]); hatch(g, 0, 2, w, 2, Math.min(h - 3, 12)); });
def('incl', 'Eğik düzlem', 160, 80, (g, w, h) => { ln(g, [0, h, w, h, w, 0], 1, .1); g.beginPath(); const R = Math.min(w * .26, 60); g.arc(0, h, R, -Math.atan2(h, w), 0); g.stroke(); label(g, 'θ', R + 12, h - Math.min(12, h * .16)); });
def('block', 'Blok', 80, 60, (g, w, h) => ln(g, [0, 0, w, 0, w, h, 0, h], 1, .12), { lb: 'm' });
const load = (a, b) => (g, w, h, e) => {
  const y = t => h * (1 - (a + (b - a) * t)), n = Math.max(2, Math.round(w / 24)); ln(g, [0, h, 0, y(0), w, y(1), w, h, 0, h], 0, .08);
  thin(g, () => { for (let i = 0; i <= n; i++) { const t = i / n, Y = y(t); if (h - Y > 6) arr(g, w * t, Y, w * t, h, Math.min(8, (h - Y) * .5)); } });
};
def('udl', 'Düzgün yayılı yük', 200, 40, load(1, 1), { lb: 'w', lp: [.5, 0, 0, -11] });
def('tdl', 'Üçgen yayılı yük', 200, 60, load(0, 1), { lb: 'w_0', lp: [1, 0, 0, -11] });
def('trdl', 'Yamuk yayılı yük', 200, 60, load(.5, 1), { lb: 'w', lp: [.7, .1, 0, -14] });
def('mom', 'Moment', 60, 60, (g, w, h) => { const r = Math.min(w, h) / 2 - 3, x = w / 2, y = h / 2; g.beginPath(); g.arc(x, y, r, Math.PI * .75, Math.PI * 2.1); g.stroke(); const a = Math.PI * 2.1; head(g, x + r * Math.cos(a + .1), y + r * Math.sin(a + .1), a + Math.PI / 2 + .12, 8 + g.lineWidth * 1.8); }, { lb: 'M', lp: [.5, .5] });
def('couple', 'Kuvvet çifti', 80, 80, (g, w, h) => { arr(g, 4, h, 4, 0); arr(g, w - 4, 0, w - 4, h); thin(g, () => { g.setLineDash([4, 4]); ln(g, [4, h / 2, w - 4, h / 2]); }); label(g, 'd', w / 2, h / 2 - 11); }, { lb: 'F', lp: [1, .15, 8, 0, 'l'] });
def('truss', 'Kafes sistem', 240, 80, (g, w, h) => { const n = Math.max(2, Math.round(w / h)), s = w / n; ln(g, [0, h, w, h]); ln(g, [s / 2, 0, w - s / 2, 0]); const p = [0, h]; for (let i = 0; i < n; i++) p.push(s * (i + .5), 0, s * (i + 1), h); ln(g, p); for (let i = 0; i < p.length; i += 2) { g.beginPath(); g.arc(p[i], p[i + 1], 3.2, 0, TAU); solid(g, DN.paper); g.stroke(); } });
def('cable', 'Kablo', 200, 60, (g, w, h) => { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w / 2, h * 2, w, 0); g.stroke(); });
def('pulley', 'Makara', 60, 80, (g, w, h) => { const r = Math.min(w / 2 - 2, h * .36), y = h - r - 2; ln(g, [w * .2, 0, w * .8, 0]); hatch(g, w * .8, 0, w * .2, 0, 6); ln(g, [w / 2, 0, w / 2, y]); circ(g, w / 2, y, r, .12); g.beginPath(); g.arc(w / 2, y, 3, 0, TAU); solid(g); });
def('spring', 'Yay', 120, 20, (g, w, h) => zig(g, 0, h / 2, w, h / 2, h * .42, 8), { lb: 'k', lp: [.5, 0, 0, -10] });
def('cg', 'Ağırlık merkezi', 20, 20, (g, w, h) => { const r = Math.min(w, h) * .4, x = w / 2, y = h / 2; g.beginPath(); g.arc(x, y, r, 0, TAU); solid(g, DN.paper); g.stroke(); for (const a of [0, Math.PI]) { g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, a, a + Math.PI / 2); g.closePath(); solid(g); } }, { lb: 'G', lp: [1, 0, 6, 0, 'l'] });
def('isec', 'I kesit', 80, 100, (g, w, h) => { const t = h * .14, c = w * .09; ln(g, [0, 0, w, 0, w, t, w / 2 + c, t, w / 2 + c, h - t, w, h - t, w, h, 0, h, 0, h - t, w / 2 - c, h - t, w / 2 - c, t, 0, t], 1, .12); });
def('tsec', 'T kesit', 80, 100, (g, w, h) => { const t = h * .18, c = w * .1; ln(g, [0, 0, w, 0, w, t, w / 2 + c, t, w / 2 + c, h, w / 2 - c, h, w / 2 - c, t, 0, t], 1, .12); });
def('lsec', 'L kesit', 80, 100, (g, w, h) => { const t = Math.min(w, h) * .2; ln(g, [0, 0, t, 0, t, h - t, w, h - t, w, h, 0, h], 1, .12); });
def('vdia', 'V diyagramı', 240, 100, (g, w, h) => { arr(g, 14, h / 2, w, h / 2); arr(g, 14, h, 14, 0); label(g, 'x', w - 6, h / 2 + 14); label(g, 'V', 0, 8, { a: 'c' }); });
def('mdia', 'M diyagramı', 240, 100, (g, w, h) => { arr(g, 14, h / 2, w, h / 2); arr(g, 14, h, 14, 0); label(g, 'x', w - 6, h / 2 + 14); label(g, 'M', 0, 8, { a: 'c' }); });

// Termodinamik
const gas = (g, x, y, w, h) => { g.beginPath(); g.rect(x, y, w, h); tint(g, .12); };
def('piston', 'Piston-silindir', 100, 120, (g, w, h) => { const y = h * .36, p = h * .11; gas(g, 0, y + p, w, h - y - p); ln(g, [0, h * .12, 0, h, w, h, w, h * .12]); ln(g, [3, y, w - 3, y, w - 3, y + p, 3, y + p], 1, .35); ln(g, [w / 2, 0, w / 2, y]); }, { lb: 'Gaz', lp: [.5, .74] });
def('pistonh', 'Yatay piston', 140, 80, (g, w, h) => { const x = w * .58, p = w * .09; gas(g, 0, 0, x, h); ln(g, [w * .86, 0, 0, 0, 0, h, w * .86, h]); ln(g, [x, 3, x + p, 3, x + p, h - 3, x, h - 3], 1, .35); ln(g, [x + p, h / 2, w, h / 2]); }, { lb: 'Gaz', lp: [.29, .5] });
def('pistons', 'Yaylı piston', 100, 140, (g, w, h) => { const y = h * .42, p = h * .1; gas(g, 0, y + p, w, h - y - p); ln(g, [0, 0, 0, h, w, h, w, 0]); ln(g, [0, 0, w, 0]); ln(g, [3, y, w - 3, y, w - 3, y + p, 3, y + p], 1, .35); zig(g, w / 2, 0, w / 2, y, w * .11, 7); }, { lb: 'Gaz', lp: [.5, .77] });
def('tank', 'Kapalı kap', 100, 100, (g, w, h) => { g.beginPath(); g.roundRect(0, 0, w, h, Math.min(w, h) * .16); tint(g, .12); g.stroke(); }, { lp: [.5, .5] });
def('turb', 'Türbin', 80, 100, (g, w, h) => ln(g, [0, h * .28, w, 0, w, h, 0, h * .72], 1, .12), { lb: 'Türbin', ls: 15 });
def('comp', 'Kompresör', 80, 100, (g, w, h) => ln(g, [0, 0, w, h * .28, w, h * .72, 0, h], 1, .12), { lb: 'Komp.', ls: 15 });
def('pump', 'Pompa', 60, 60, (g, w, h) => { const r = Math.min(w, h) / 2 - 1; circ(g, w / 2, h / 2, r, .12); ln(g, [w / 2, h / 2 - r, w / 2 + r, h / 2, w / 2, h / 2 + r]); }, { lb: 'Pompa', ls: 15, lp: [.5, 1, 0, 14] });
def('hx', 'Isı değiştirici', 140, 80, (g, w, h) => { ln(g, [0, 0, w, 0, w, h, 0, h], 1, .08); const y = h / 2, n = 6, a = w * .14, s = (w - 2 * a) / n, p = [-w * .0, y, a, y]; for (let i = 0; i < n; i++) p.push(a + s * (i + .5), i % 2 ? y + h * .27 : y - h * .27); p.push(w - a, y, w, y); ln(g, p); }, { lp: [.5, 1, 0, 14], ls: 15 });
def('boiler', 'Kazan', 100, 80, (g, w, h) => { ln(g, [0, 0, w, 0, w, h, 0, h], 1, .12); }, { lb: 'Kazan', ls: 15 });
def('cond', 'Yoğuşturucu', 120, 60, (g, w, h) => { g.beginPath(); g.roundRect(0, 0, w, h, Math.min(h / 2, w / 2)); tint(g, .12); g.stroke(); }, { lb: 'Yoğuşturucu', ls: 15 });
def('valve', 'Kısılma vanası', 40, 40, (g, w, h) => { ln(g, [0, h * .28, w, h * .85, w, h * .28, 0, h * .85], 1, .12); ln(g, [w / 2, h * .56, w / 2, h * .08]); ln(g, [w * .28, h * .08, w * .72, h * .08]); });
def('nozz', 'Lüle', 120, 60, (g, w, h) => { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w * .4, h * .3, w, h * .32); g.lineTo(w, h * .68); g.quadraticCurveTo(w * .4, h * .7, 0, h); tint(g, .12); g.closePath(); g.stroke(); }, { lb: 'Lüle', ls: 15 });
def('diff', 'Yayıcı', 120, 60, (g, w, h) => { g.beginPath(); g.moveTo(w, 0); g.quadraticCurveTo(w * .6, h * .3, 0, h * .32); g.lineTo(0, h * .68); g.quadraticCurveTo(w * .6, h * .7, w, h); tint(g, .12); g.closePath(); g.stroke(); }, { lb: 'Yayıcı', ls: 15 });
def('mix', 'Karışma odası', 100, 80, (g, w, h) => ln(g, [0, 0, w, 0, w, h, 0, h], 1, .12), { lb: 'Karışım', ls: 15 });
const engine = rev => (g, w, h) => {
  const b = h * .19, x = w * .4, r = Math.min(w * .27, h * .15), y = h / 2;
  for (const [Y, t] of [[0, 'T_H'], [h - b, 'T_L']]) { ln(g, [w * .08, Y, w * .72, Y, w * .72, Y + b, w * .08, Y + b], 1, .12); label(g, t, x, Y + b / 2); }
  circ(g, x, y, r, .06); const A = rev ? [[y - r, b], [h - b, y + r]] : [[b, y - r], [y + r, h - b]];
  arr(g, x, A[0][0], x, A[0][1]); arr(g, x, A[1][0], x, A[1][1]); label(g, 'Q_H', x + 9, (b + y - r) / 2, { a: 'l' }); label(g, 'Q_L', x + 9, (h - b + y + r) / 2, { a: 'l' });
  rev ? arr(g, w, y, x + r, y) : arr(g, x + r, y, w, y); label(g, 'W', (x + r + w) / 2, y - 12);
};
def('heng', 'Isı makinesi', 140, 200, engine(0), { lb: 'IM', lp: [.4, .5] });
def('refr', 'Soğutma makinesi', 140, 200, engine(1), { lb: 'SM', lp: [.4, .5] });
def('heat', 'Isı geçişi Q', 80, 20, (g, w, h) => { const s = 9 + g.lineWidth * 1.6, L = w - s; g.beginPath(); g.moveTo(0, h / 2); for (let x = 0; x <= L; x += 2) g.lineTo(x, h / 2 - Math.sin(x / L * TAU * 3) * h * .3); g.stroke(); head(g, w, h / 2, 0, s); }, { lb: 'Q', lp: [.5, 0, 0, -9], c: '#d92d20' });
def('work', 'İş W', 80, 20, (g, w, h) => { const s = Math.min(h, w * .4); ln(g, [0, h * .3, w - s, h * .3, w - s, 0, w, h / 2, w - s, h, w - s, h * .7, 0, h * .7], 1, .15); }, { lb: 'W', lp: [.5, 0, 0, -10] });
def('flow', 'Kütle girişi', 80, 20, (g, w, h) => { thin(g, () => { ln(g, [0, 1, w, 1]); ln(g, [0, h - 1, w, h - 1]); }); arr(g, w * .14, h / 2, w * .86, h / 2); }, { lb: 'ṁ', lp: [.5, 0, 0, -10] });
def('pv', 'P-v eksenleri', 200, 160, (g, w, h) => axes(g, w, h, 'v', 'P'));
def('pvd', 'P-v doyma eğrisi', 200, 160, (g, w, h) => { axes(g, w, h, 'v', 'P'); dome(g, w, h, 1); });
def('ts', 'T-s eksenleri', 200, 160, (g, w, h) => axes(g, w, h, 's', 'T'));
def('tsd', 'T-s doyma eğrisi', 200, 160, (g, w, h) => { axes(g, w, h, 's', 'T'); dome(g, w, h); });
def('tvd', 'T-v doyma eğrisi', 200, 160, (g, w, h) => { axes(g, w, h, 'v', 'T'); dome(g, w, h, 1); });
def('phd', 'P-h doyma eğrisi', 200, 160, (g, w, h) => { axes(g, w, h, 'h', 'P'); dome(g, w, h); });

DN.GROUPS = [
  ['Temel', ['rect', 'round', 'ell', 'tri', 'rtri', 'para', 'dia', 'cube', 'cyl', 'carr', 'ang', 'brace', 'xy', 'xyc', 'xyz', 'table']],
  ['Statik', ['beam', 'pin', 'roller', 'fixed', 'hinge', 'udl', 'tdl', 'trdl', 'mom', 'couple', 'truss', 'cable', 'pulley', 'spring', 'block', 'incl', 'ground', 'cg', 'isec', 'tsec', 'lsec', 'vdia', 'mdia']],
  ['Termo', ['piston', 'pistonh', 'pistons', 'tank', 'turb', 'comp', 'pump', 'boiler', 'cond', 'hx', 'valve', 'nozz', 'diff', 'mix', 'heng', 'refr', 'heat', 'work', 'flow', 'pv', 'pvd', 'ts', 'tsd', 'tvd', 'phd']],
];

// Sayfa zeminleri. Her biri çizgi takımları döndürür: [koyuluk, kalınlık, [x1,y1,x2,y2,…]]; dots: nokta aralığı
const lines = (m, st, o = 0) => { const p = []; for (let x = st; x < m.w; x += st) if (!o || x % o) p.push(x, 0, x, m.h); for (let y = st; y < m.h; y += st) if (!o || y % o) p.push(0, y, m.w, y); return p; };
DN.RULES = {
  plain: ['Düz', () => []],
  grid: ['Kareli', m => [[.13, 1, lines(m, 20)]]],
  small: ['Küçük kareli', m => [[.13, .8, lines(m, 10)]]],
  line: ['Çizgili', m => { const p = []; for (let y = 80; y < m.h - 20; y += 30) p.push(0, y, m.w, y); return [[.2, 1, p]]; }],
  dot: ['Noktalı', () => []],
  mm: ['Milimetrik', m => [[.07, .6, lines(m, 4, 20)], [.14, .8, lines(m, 20, 100)], [.3, 1, lines(m, 100)]]],
  iso: ['İzometrik', m => { const p = [], k = Math.tan(Math.PI / 6), dy = 20, dx = dy / 2 / k; for (let x = dx; x < m.w; x += dx) p.push(x, 0, x, m.h); for (let y = -Math.ceil(m.w * k / dy) * dy; y < m.h; y += dy) { const a = Math.max(0, -y / k), b = Math.min(m.w, (m.h - y) / k); if (b > a) p.push(a, y + a * k, b, y + b * k, m.w - a, y + a * k, m.w - b, y + b * k); } return [[.14, .8, p]]; }],
  cornell: ['Cornell', m => { const t = 90, b = m.h - 170, x = Math.round(m.w * .28 / 20) * 20, p = []; for (let y = t + 30; y < b - 8; y += 30) p.push(x, y, m.w, y); return [[.16, 1, p], [.5, 1.6, [0, t, m.w, t, x, t, x, b, 0, b, m.w, b]]]; }],
};

// Çizgi türleri
DN.LINES = { line: 'Çizgi', arrow: 'Ok', force: 'Kuvvet', dim: 'Ölçü', darrow: 'Çift ok' };

/* ---------- öğe çizimi ---------- */
const penPath = (g, p) => {
  g.beginPath(); g.moveTo(p[0], p[1]);
  if (p.length <= 4) g.lineTo(p[2] ?? p[0] + .1, p[3] ?? p[1]);
  else {
    for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
    g.lineTo(p[p.length - 2], p[p.length - 1]);
  }
  g.stroke();
};
DN.newShape = (k, x, y, w, h, o = {}) => { const s = S[k]; return { t: 's', k, x, y, w: w || s.w, h: h || s.h, r: 0, c: s.c || '#1b1f23', lw: 2, ...(s.lb ? { lb: s.lb } : {}), ...(s.ls ? { ls: s.ls } : {}), ...o }; };

DN.images = {}; // anahtar -> çizilebilir resim; store doldurur
DN.draw = (g, e) => {
  g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = e.hl ? e.c : DN.ink(e.c || '#1b1f23'); g.lineWidth = e.lw || 2; g.__e = e;
  if (e.t === 'p') {
    if (e.hl) { g.globalAlpha *= .38; g.lineCap = 'butt'; }
    penPath(g, e.p);
  } else if (e.t === 'l') {
    const { x1, y1, x2, y2, k } = e, mx = (x1 + x2) / 2, my = (y1 + y2) / 2, L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    if (e.d) g.setLineDash([e.lw * 3 + 3, e.lw * 2 + 3]);
    if (k === 'line') ln(g, [x1, y1, x2, y2]);
    else if (k === 'dim') { arr(g, x1, y1, x2, y2, 9, 1); g.setLineDash([]); for (const [x, y] of [[x1, y1], [x2, y2]]) ln(g, [x - uy * 7, y + ux * 7, x + uy * 7, y - ux * 7]); }
    else arr(g, x1, y1, x2, y2, k === 'force' ? 12 + e.lw * 2 : 0, k === 'darrow');
    if (e.lb) {
      const segs = DN.parse(e.lb), fs = e.ls || 17, w = segW(segs, fs, 'serif');
      // kuvvette etiket okun kuyruğunda, diğerlerinde çizginin ortasının üstünde
      if (k === 'force') label(g, e.lb, x1 - ux * (10 + Math.abs(ux) * w / 2), y1 - uy * (13));
      else { let nx = uy, ny = -ux; if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; } label(g, e.lb, mx + nx * (9 + w / 2 * Math.abs(nx)), my + ny * 13); }
    }
  } else if (e.t === 's') {
    const s = S[e.k]; if (s) {
      g.translate(e.x + e.w / 2, e.y + e.h / 2); if (e.r) g.rotate(e.r); if (e.fx) g.scale(-1, 1); g.translate(-e.w / 2, -e.h / 2);
      if (e.d) g.setLineDash([e.lw * 3 + 3, e.lw * 2 + 3]);
      s.d(g, e.w, e.h, e); g.setLineDash([]);
      if (e.lb) { const p = s.lp || [.5, .5]; label(g, e.lb, e.w * p[0] + (p[2] || 0), e.h * p[1] + (p[3] || 0), { a: p[4] }); }
    }
  } else if (e.t === 't') {
    const L = DN.layout(e); g.translate(e.x + L.w / 2, e.y + L.h / 2); if (e.r) g.rotate(e.r); g.translate(-L.w / 2, -L.h / 2);
    g.textBaseline = 'alphabetic';
    
    L.lines.forEach((line, i) => {
      const y = i * L.lh + L.base;
      for (const p of line) {
        g.font = fontOf(p, e.fs, e.ff); g.fillText(p.t, p.x, y + (p.s > 0 ? -.36 * e.fs : p.s < 0 ? .17 * e.fs : 0));
        if (p.u) g.fillRect(p.x, y + e.fs * .12, p.w, Math.max(1, e.fs * .055));
      }
    });
  } else if (e.t === 'i') {
    const im = DN.images[e.src]; g.translate(e.x + e.w / 2, e.y + e.h / 2); if (e.r) g.rotate(e.r);
    if (im) g.drawImage(im, -e.w / 2, -e.h / 2, e.w, e.h);
    else { g.fillStyle = '#e8ece9'; g.fillRect(-e.w / 2, -e.h / 2, e.w, e.h); g.fillStyle = '#51605d'; g.font = '14px ' + DN.FONTS.sans; g.textAlign = 'center'; g.fillText('Fotoğraf yükleniyor', 0, 4); }
  }
  g.restore();
};

/* ---------- geometri ---------- */
DN.box = e => { // döndürülmemiş kutu
  if (e.t === 'p') { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < e.p.length; i += 2) { a = Math.min(a, e.p[i]); c = Math.max(c, e.p[i]); b = Math.min(b, e.p[i + 1]); d = Math.max(d, e.p[i + 1]); } return { x: a, y: b, w: c - a, h: d - b, r: 0 }; }
  if (e.t === 'l') return { x: Math.min(e.x1, e.x2), y: Math.min(e.y1, e.y2), w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1), r: 0 };
  if (e.t === 't') { const L = DN.layout(e); return { x: e.x, y: e.y, w: L.w, h: L.h, r: e.r || 0 }; }
  return { x: e.x, y: e.y, w: e.w, h: e.h, r: e.r || 0 };
};
const rot = (x, y, cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a); return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]; };
DN.rot = rot;
DN.bounds = els => { // eksenlere paralel ortak kutu
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const e of els) { const q = DN.box(e), cx = q.x + q.w / 2, cy = q.y + q.h / 2; for (const [x, y] of [[q.x, q.y], [q.x + q.w, q.y], [q.x, q.y + q.h], [q.x + q.w, q.y + q.h]]) { const [X, Y] = q.r ? rot(x, y, cx, cy, q.r) : [x, y]; a = Math.min(a, X); b = Math.min(b, Y); c = Math.max(c, X); d = Math.max(d, Y); } }
  return { x: a, y: b, w: c - a, h: d - b, r: 0 };
};
DN.segD = (px, py, x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l)) : 0; return Math.hypot(px - x1 - t * dx, py - y1 - t * dy); };
DN.hit = (e, x, y, tol, strict) => {
  if (e.t === 'p') { const t = tol + e.lw / 2; for (let i = 0; i < e.p.length; i += 2) if (DN.segD(x, y, e.p[i], e.p[i + 1], e.p[i + 2] ?? e.p[i], e.p[i + 3] ?? e.p[i + 1]) < t) return true; return false; }
  if (e.t === 'l') return DN.segD(x, y, e.x1, e.y1, e.x2, e.y2) < tol + e.lw / 2;
  const q = DN.box(e), [X, Y] = q.r ? rot(x, y, q.x + q.w / 2, q.y + q.h / 2, -q.r) : [x, y];
  if (X < q.x - tol || Y < q.y - tol || X > q.x + q.w + tol || Y > q.y + q.h + tol) return false;
  if (e.t === 's' && S[e.k]?.open && !e.f && !strict) { // içi boş şekil yalnızca kenarından (ya da etiketinden) tutulur
    if (e.lb && Math.hypot(X - q.x - q.w / 2, Y - q.y - q.h / 2) < 16) return true;
    const m = tol + 4;
    if (e.k === 'ell') { const a = q.w / 2 || 1, b = q.h / 2 || 1, k = Math.hypot((X - q.x - a) / a, (Y - q.y - b) / b); return Math.abs(k - 1) * Math.min(a, b) < m; }
    const P = { tri: [.5, 0, 1, 1, 0, 1], rtri: [0, 1, 1, 1, 1, 0], para: [.22, 0, 1, 0, .78, 1, 0, 1], dia: [.5, 0, 1, .5, .5, 1, 0, .5] }[e.k] || [0, 0, 1, 0, 1, 1, 0, 1];
    for (let i = 0; i < P.length; i += 2) { const j = (i + 2) % P.length; if (DN.segD(X, Y, q.x + P[i] * q.w, q.y + P[i + 1] * q.h, q.x + P[j] * q.w, q.y + P[j + 1] * q.h) < m) return true; }
    return e.k === 'table' && false;
  }
  return true;
};
DN.move = (e, dx, dy) => e.t === 'p' ? { ...e, p: e.p.map((v, i) => v + (i % 2 ? dy : dx)) } : e.t === 'l' ? { ...e, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy } : { ...e, x: e.x + dx, y: e.y + dy };
DN.scale = (e, ox, oy, sx, sy) => {
  const X = x => ox + (x - ox) * sx, Y = y => oy + (y - oy) * sy, u = Math.sqrt(Math.abs(sx * sy));
  if (e.t === 'p') return { ...e, p: e.p.map((v, i) => i % 2 ? Y(v) : X(v)) };
  if (e.t === 'l') return { ...e, x1: X(e.x1), y1: Y(e.y1), x2: X(e.x2), y2: Y(e.y2) };
  if (e.t === 't') return { ...e, x: X(e.x), y: Y(e.y), fs: Math.max(6, e.fs * u), ...(e.w ? { w: e.w * u } : {}) };
  const cx = X(e.x + e.w / 2), cy = Y(e.y + e.h / 2), w = e.w * (e.r ? u : Math.abs(sx)), h = e.h * (e.r ? u : Math.abs(sy));
  return { ...e, x: cx - w / 2, y: cy - h / 2, w, h };
};
DN.turn = (e, cx, cy, a) => {
  if (e.t === 'p') { const p = []; for (let i = 0; i < e.p.length; i += 2) p.push(...rot(e.p[i], e.p[i + 1], cx, cy, a)); return { ...e, p }; }
  if (e.t === 'l') { const [x1, y1] = rot(e.x1, e.y1, cx, cy, a), [x2, y2] = rot(e.x2, e.y2, cx, cy, a); return { ...e, x1, y1, x2, y2 }; }
  const q = DN.box(e), [X, Y] = rot(q.x + q.w / 2, q.y + q.h / 2, cx, cy, a);
  let r = (q.r + a) % TAU; if (Math.abs(r) < .004 || Math.abs(Math.abs(r) - TAU) < .004) r = 0;
  return { ...e, x: X - q.w / 2, y: Y - q.h / 2, r };
};

/* ---------- saklama biçimi ---------- */
const R = v => Math.round(v * 10) / 10;
DN.pack = els => els.map(e => {
  const o = {}; for (const k in e) if (e[k] !== undefined && e[k] !== null && e[k] !== false) o[k] = typeof e[k] === 'number' && k !== 'r' ? R(e[k]) : e[k];
  if (e.t === 'p') { const q = []; let a = 0, b = 0; for (let i = 0; i < e.p.length; i += 2) { const x = Math.round(e.p[i] * 10), y = Math.round(e.p[i + 1] * 10); q.push(x - a, y - b); a = x; b = y; } o.p = q.join(','); }
  return o;
});
DN.unpack = list => (list || []).map(o => {
  if (o.t !== 'p') return { ...o };
  const q = o.p.split(','), p = []; let a = 0, b = 0; for (let i = 0; i < q.length; i += 2) { a += +q[i]; b += +q[i + 1]; p.push(a / 10, b / 10); } return { ...o, p };
});
}
