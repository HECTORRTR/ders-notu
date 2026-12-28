// Kurulu programı gerçekten açıp dener. Kullanım: node dene.mjs "<Ders Notu.exe yolu>"
import { _electron } from 'playwright-core';
import assert from 'assert/strict'; import fs from 'fs'; import os from 'os'; import path from 'path';

const exe = process.argv[2], here = import.meta.dirname;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ders-notu-'));
const errors = [];
const open = async () => {
  const app = await _electron.launch({ executablePath: exe, args: process.platform === 'linux' ? ['--no-sandbox'] : [], env: { ...process.env, DERSNOTU_DATA: data } });
  const page = await app.firstWindow();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.waitForFunction(() => window.App?.cur, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  return { app, page };
};

let { app, page } = await open();
assert.equal(page.url(), 'dersnotu://app/index.html');

await page.setInputFiles('#f-pdf', path.join(here, 'ornek.pdf'));
await page.locator('.page').nth(1).waitFor({ timeout: 20000 });
const pages = await page.locator('.page').count();
await page.setInputFiles('#f-img', path.join(here, 'ornek.png'));
await page.waitForTimeout(1500);
const pdfSize = await page.evaluate(() => App.buildPdf(App.cur()).then(b => b.size));
assert.ok(pdfSize > 1000, 'PDF dışa aktarılamadı');

await page.evaluate(() => App.autoBackup());
await page.waitForTimeout(800);
assert.equal(fs.readdirSync(path.join(data, 'Ders Notu Yedekleri')).length, 1);

// kapanmadan hemen önce yazılan yazı kaybolmamalı
await page.keyboard.press('Escape'); await page.keyboard.press('t');
await page.locator('.page').first().click({ position: { x: 300, y: 400 } });
await page.keyboard.type('son cümle');
await page.screenshot({ path: 'deneme.png' });
const exited = new Promise(r => app.process().once('exit', r));
await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); }).catch(() => {});
await exited;

({ app, page } = await open());
const texts = await page.evaluate(() => [...App.pages().values()].flatMap(p => p.els).map(e => DN.plain(e)));
assert.ok(texts.some(t => t?.includes('son cümle')), 'yazı yeniden açılınca kayboldu');
assert.equal(await page.locator('.page').count(), pages);
await app.evaluate(({ app }) => app.exit()).catch(() => {});
assert.deepEqual(errors, []);
console.log(`Tamam: ${pages} sayfalık PDF açıldı, ${pdfSize} bayt PDF üretildi, yazı ve yedek korundu.`);
process.exit();
