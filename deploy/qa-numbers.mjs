// 数字矩阵（舒尔特）玩法验收截图
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8090';
const OUT = '/opt/brain-tracks/qa/shots-numbers';
mkdirSync(OUT, { recursive: true });

const targets = [
  ['01-numbers-entry-grid', 'pfc-numbers-entry-01'],
  ['02-numbers-entry-ring', 'pfc-numbers-entry-03'],
  ['03-numbers-entry-hex', 'pfc-numbers-entry-05'],
  ['04-numbers-improve-scatter', 'pfc-numbers-improve-05'],
  ['05-numbers-challenge-grid6', 'pfc-numbers-challenge-01'],
  ['06-numbers-challenge-dual', 'pfc-numbers-challenge-05'],
  ['07-nback-improve-4x3', 'pfc-nback-improve-01'],
  ['08-nback-challenge-4x4', 'pfc-nback-challenge-01'],
];

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai',
  isMobile: true,
  hasTouch: true,
});
const report = [];

for (const [name, levelId] of targets) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  try {
    await page.goto(`${BASE}/?play=${levelId}&auto=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(4200);
    await page.screenshot({ path: `${OUT}/${name}.png` });
    const text = await page.evaluate(() => (document.querySelector('.game-wrap') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 120));
    report.push({ name, ok: true, errors, text });
  } catch (e) {
    report.push({ name, ok: false, errors: [...errors, e.message] });
  }
  await page.close();
}

writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.map((r) => ({ name: r.name, ok: r.ok, errors: r.errors.length, text: r.text })), null, 1));
await browser.close();
