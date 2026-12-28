'use strict';
const { app, BrowserWindow, protocol, session, ipcMain, shell, Menu, nativeTheme } = require('electron');
const path = require('path'), fs = require('fs'), fsp = fs.promises;
const ROOT = path.join(__dirname, 'app'), HOME = 'dersnotu://app/';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'";

app.setName('Ders Notu'); app.setAppUserModelId('tr.dersnotu.app');
if (process.env.DERSNOTU_DATA) app.setPath('userData', process.env.DERSNOTU_DATA); // yalnızca deneme için
for (const s of ['disable-component-update', 'disable-background-networking']) app.commandLine.appendSwitch(s); // program internete çıkmaz
protocol.registerSchemesAsPrivileged([{ scheme: 'dersnotu', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } }]);
const backups = () => path.join(process.env.DERSNOTU_DATA || app.getPath('documents'), 'Ders Notu Yedekleri');
const stateFile = () => path.join(app.getPath('userData'), 'pencere.json');
let win = null, closing = false;

const create = () => {
  let st = {}; try { st = JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch {}
  win = new BrowserWindow({
    width: st.width || 1360, height: st.height || 860, minWidth: 560, minHeight: 460, show: false, title: 'Ders Notu', backgroundColor: nativeTheme.shouldUseDarkColors ? '#12191a' : '#d3dcda', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  if (st.max !== false) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, u) => { if (!u.startsWith(HOME)) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.webContents.on('context-menu', (e, p) => { if (!p.isEditable) return; Menu.buildFromTemplate([{ label: 'Kes', role: 'cut', enabled: p.editFlags.canCut }, { label: 'Kopyala', role: 'copy', enabled: p.editFlags.canCopy }, { label: 'Yapıştır', role: 'paste', enabled: p.editFlags.canPaste }, { type: 'separator' }, { label: 'Tümünü seç', role: 'selectAll' }]).popup({ window: win }); });
  win.on('close', e => {
    if (closing) return; e.preventDefault(); closing = true;
    try { const b = win.getNormalBounds(); fs.writeFileSync(stateFile(), JSON.stringify({ width: b.width, height: b.height, max: win.isMaximized() })); } catch {}
    const end = () => { clearTimeout(t); if (win) win.destroy(); }, t = setTimeout(end, 4000); // yanıt gelmezse yine de kapanır
    ipcMain.once('quit-ok', end); win.webContents.send('quit');
  });
  win.on('closed', () => { win = null; });
  win.loadURL(HOME + 'index.html');
};

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle('dersnotu', async req => {
      const f = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url).pathname)));
      if (!f.startsWith(ROOT + path.sep)) return new Response('', { status: 403 });
      try { return new Response(await fsp.readFile(f), { headers: { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'content-security-policy': CSP } }); } catch { return new Response('', { status: 404 }); }
    });
    session.defaultSession.setSpellCheckerEnabled(false);
    session.defaultSession.setPermissionRequestHandler((w, p, cb) => cb(['clipboard-sanitized-write', 'persistent-storage', 'fullscreen'].includes(p)));
    session.defaultSession.on('will-download', (e, it) => { it.setSaveDialogOptions({ title: 'Kaydet', defaultPath: path.join(app.getPath('downloads'), it.getFilename()) }); });
    ipcMain.handle('backup', async (e, name, data) => {
      if (!/^otomatik yedek \d{4}-\d\d-\d\d\.json$/.test(name)) throw new Error('ad');
      const d = backups(); await fsp.mkdir(d, { recursive: true }); const f = path.join(d, name); await fsp.writeFile(f + '.tmp', Buffer.from(data)); await fsp.rename(f + '.tmp', f);
      const old = (await fsp.readdir(d)).filter(x => /^otomatik yedek \d{4}-\d\d-\d\d\.json$/.test(x)).sort().slice(0, -5); for (const x of old) await fsp.unlink(path.join(d, x));
    });
    ipcMain.handle('open-backups', async () => { await fsp.mkdir(backups(), { recursive: true }); await shell.openPath(backups()); });
    create();
  });
  app.on('window-all-closed', () => app.quit());
}
