// 截图验收脚本（服务器端运行）
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8090';
const OUT = process.env.OUT || '/opt/brain-tracks/qa/shots';
mkdirSync(OUT, { recursive: true });

const targets = [
  ['01-home', '/', 1600],
  ['02-mode-pfc', '/?screen=mode&mode=pfc', 1200],
  ['03-levels-pfc-entry', '/?screen=levels&mode=pfc&diff=entry', 1200],
  ['04-levels-logic-challenge', '/?screen=levels&mode=logic&diff=challenge', 1200],
  ['05-data', '/?screen=data', 1200],
  ['06-settings', '/?screen=settings', 1200],
  ['07-result', '/?screen=result', 1200],
  ['10-game-nback', '/?play=pfc-nback-entry-01&auto=1', 5200],
  ['11-game-gonogo', '/?play=pfc-gonogo-improve-01&auto=1', 4800],
  ['12-game-stroop', '/?play=pfc-stroop-improve-01&auto=1', 4500],
  ['13-game-switching', '/?play=pfc-switching-entry-01&auto=1', 4500],
  ['14-game-wmshelf', '/?play=pfc-wmshelf-entry-01&auto=1', 5600],
  ['20-logic-series', '/?play=logic-series-entry-01&auto=1', 2600],
  ['21-logic-matrix', '/?play=logic-matrix-improve-01&auto=1', 2600],
  ['22-logic-syllogism', '/?play=logic-syllogism-challenge-01&auto=1', 2600],
  ['23-logic-analogy', '/?play=logic-analogy-entry-01&auto=1', 2600],
  ['24-logic-spatial', '/?play=logic-spatial-improve-01&auto=1', 2600],
  ['25-logic-puzzle', '/?play=logic-puzzle-challenge-01&auto=1', 2600],
];

const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai',
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
});

const report = [];
for (const [name, path, wait] of targets) {
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  try {
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(wait);
    // 首次进入会有欢迎弹层，先关掉再截图
    try {
      const btn = page.locator('.sheet .sheet-in > div:last-child button').last();
      if (await btn.count()) { await btn.click({ timeout: 1200 }); await page.waitForTimeout(400); }
    } catch {}
    await page.screenshot({ path: `${OUT}/${name}.png` });
    const text = await page.evaluate(() => (document.querySelector('.screen, .game-wrap') || document.body).innerText.slice(0, 260).replace(/\s+/g, ' '));
    const probe = await page.evaluate(() => {
      const row = document.querySelector('.plan-row');
      return row ? row.outerHTML.slice(0, 300) : '';
    });
    report.push({ name, ok: true, errors, text, probe });
  } catch (e) {
    report.push({ name, ok: false, errors: [...errors, String(e.message)] });
    try { await page.screenshot({ path: `${OUT}/${name}.png` }); } catch {}
  }
  await page.close();
}

writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.map((r) => ({ name: r.name, ok: r.ok, errors: r.errors.length, text: (r.text || '').slice(0, 90) })), null, 1));
await browser.close();
