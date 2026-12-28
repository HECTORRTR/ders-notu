'use strict';
{
// Görünüm: açık/koyu, tema rengi, kâğıt rengi. Sayfa çizilmeden önce uygulanır.
const TH = window.TH = { on() {} };
TH.PRESETS = [['Kesme matı', '#0f4a47', '#ff5a3c'], ['Lacivert', '#1f3a78', '#ff7a2f'], ['Mürdüm', '#5b2a5e', '#ff6b5e'], ['Bordo', '#7a2233', '#2aa79b'], ['Orman', '#2f5a34', '#f0643c'], ['Kahve', '#5a4032', '#e8632b'], ['Grafit', '#34393f', '#ff5a3c'], ['Gül', '#a83a66', '#1f9e95']];
TH.PAPERS = [['Beyaz', '#ffffff'], ['Krem', '#fbf3df'], ['Sarı', '#fff6b8'], ['Açık mavi', '#e6f1fb'], ['Açık yeşil', '#e6f4e6'], ['Pembe', '#fdeaf0'], ['Gri', '#e9ebee'], ['Koyu', '#1c2226'], ['Siyah', '#0c0e10'], ['Kara tahta', '#1d3b33']];
const s = TH.s = { mode: 'auto', base: '#0f4a47', hot: '#ff5a3c', paper: 'auto', pdfDark: false };
try { Object.assign(s, JSON.parse(localStorage.getItem('dn-theme') || '{}')); } catch {}
const rgb = TH.rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), hex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = TH.mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
const lum = TH.lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const mq = matchMedia('(prefers-color-scheme:dark)');
TH.dark = () => s.mode === 'dark' || (s.mode === 'auto' && (document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && mq.matches)));
// tema rengi seçilince vurgu rengi de ona uyar
TH.setBase = c => { s.base = c; const p = TH.PRESETS.find(q => q[1] === c), [r, g, b] = rgb(c); s.hot = p ? p[2] : r > 110 && r > g * 1.6 && r > b * 1.25 ? '#1f9e95' : '#ff5a3c'; };
TH.apply = () => {
  const D = TH.dark(), b = s.base, light = lum(b) > .35, m = D && !light ? mix(b, '#000000', .3) : b, st = document.documentElement.style, to = light ? '#000000' : '#ffffff';
  const v = {
    mat: m, mat2: mix(m, light ? '#ffffff' : '#000000', light ? .45 : .26), matline: mix(m, to, .1), onmat: light ? '#14181a' : mix(b, '#ffffff', .94), onmat2: light ? mix(b, '#000000', .62) : mix(b, '#ffffff', .68), matink: light ? '#14181a' : mix(b, '#000000', .1),
    pick: light ? '#ffffff' : mix(b, '#ffffff', .94), hot: s.hot, hotink: lum(s.hot) > .5 ? '#14181a' : '#ffffff',
    desk: D ? mix('#0c0f10', b, .14) : mix('#dfe3e4', b, .13), bar: D ? mix('#171b1d', b, .13) : '#ffffff', ink: D ? '#e9eeee' : '#16201f', ink2: D ? '#a3b0b0' : '#52605f', line: D ? mix('#2b3234', b, .22) : mix('#dde2e3', b, .06), soft: D ? mix('#22282a', b, .22) : mix('#f1f3f4', b, .07), on: D ? mix('#2d3638', b, .42) : mix('#ffffff', b, .16),
  };
  for (const k in v) st.setProperty('--' + k, v[k]); document.documentElement.dataset.dn = D ? 'dark' : 'light'; TH.on();
};
TH.save = () => { try { localStorage.setItem('dn-theme', JSON.stringify(s)); } catch {} TH.apply(); };
TH.DARKPAPER = () => mix('#181d20', s.base, .1);
// Bir sayfanın kâğıt rengi. exp: dışa aktarırken yalnızca sayfaya özel renk korunur
TH.paper = (m, exp) => m.pdf ? (!exp && s.pdfDark && TH.dark() ? TH.DARKPAPER() : '#ffffff') : m.pc || (exp ? '#ffffff' : s.paper === 'auto' ? (TH.dark() ? TH.DARKPAPER() : '#ffffff') : s.paper);
TH.look = (m, exp) => { const p = DN.paper = TH.paper(m, exp); DN.dark = lum(p) < .25; return p; };
mq.addEventListener('change', TH.apply); new MutationObserver(TH.apply).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
TH.apply();
}
