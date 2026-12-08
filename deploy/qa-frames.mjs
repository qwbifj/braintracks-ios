// 关键玩法过程截图（检查新交互）
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8090';
const OUT = '/opt/brain-tracks/qa/shots-frames';
mkdirSync(OUT, { recursive: true });

const shots = [
  ['gonogo-1', 'pfc-gonogo-improve-01', 4300],
  ['gonogo-2', 'pfc-gonogo-improve-01', 6500],
  ['switching-cue', 'pfc-switching-entry-01', 3000],
  ['switching-card', 'pfc-switching-entry-01', 3900],
  ['wmshelf-present', 'pfc-wmshelf-improve-01', 7000],
  ['wmshelf-update', 'pfc-wmshelf-improve-01', 14500],
];

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
  locale: 'zh-CN', timezoneId: 'Asia/Shanghai', isMobile: true, hasTouch: true,
});

for (const [name, levelId, wait] of shots) {
  const page = await ctx.newPage();
  await page.goto(`${BASE}/?play=${levelId}&auto=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
  try {
    const b = page.locator('.sheet .sheet-in > div:last-child button').last();
    if (await b.count()) { await b.click({ timeout: 1000 }); await page.waitForTimeout(300); }
  } catch {}
  await page.screenshot({ path: `${OUT}/${name}.png` });
  await page.close();
}
console.log('frames done');
await browser.close();
