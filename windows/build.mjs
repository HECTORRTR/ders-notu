// Kullanım: node build.mjs  (uygulama kaynağını kopyalar, Windows klasörünü ve kurulum dosyasını üretir)
import { packager } from '@electron/packager'; import fs from 'fs'; import { execFileSync } from 'child_process';
process.chdir(import.meta.dirname);
const APP = process.env.APP_SRC || '../uygulama', V = JSON.parse(fs.readFileSync('src/package.json')).version;
fs.rmSync('src/app', { recursive: true, force: true }); fs.cpSync(APP, 'src/app', { recursive: true });
const plats = process.argv[2] ? [process.argv[2]] : ['win32'];
for (const platform of plats) await packager({ dir: 'src', out: 'out', overwrite: true, platform, arch: 'x64', electronVersion: '45.8.2', ...(fs.existsSync('electron-v45.8.2-win32-x64.zip') ? { electronZipDir: '.' } : {}), asar: true, prune: false, icon: 'icon.ico', name: 'Ders Notu', executableName: 'Ders Notu', appCopyright: '', win32metadata: { CompanyName: 'Ders Notu', FileDescription: 'Ders Notu', ProductName: 'Ders Notu', InternalName: 'Ders Notu' } });
for (const platform of plats) { const d = `out/Ders Notu-${platform}-x64/locales`; for (const f of fs.readdirSync(d)) if (!/^(tr|en-US)\.pak/.test(f)) fs.rmSync(d + '/' + f); }
if (plats.includes('win32')) console.log(execFileSync('makensis', ['-V2', '-INPUTCHARSET', 'UTF8', `-DVERSION=${V}`, 'setup.nsi']).toString());
