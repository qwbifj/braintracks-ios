// 全玩法自动「通关」验收：每个玩法都真跑一局，直到结算页
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8090';
const OUT = '/opt/brain-tracks/qa/shots-play';
const BATCH = process.env.BATCH || '1';
mkdirSync(OUT, { recursive: true });

const PFC = [
  ['numbers', 'pfc-numbers-entry-01', 'hook', 90],
  ['nback', 'pfc-nback-entry-01', 'spam', 90],
  ['gonogo', 'pfc-gonogo-entry-01', 'tap', 100],
  ['stroop', 'pfc-stroop-entry-01', 'spam', 110],
];
const PFC2 = [
  ['switching', 'pfc-switching-entry-01', 'spam', 140],
  ['wmshelf', 'pfc-wmshelf-entry-01', 'spam', 80],
];
const LOGIC = [
  ['series', 'logic-series-entry-01', 'spam', 90],
  ['matrix', 'logic-matrix-entry-01', 'spam', 90],
  ['syllogism', 'logic-syllogism-entry-01', 'spam', 90],
  ['analogy', 'logic-analogy-entry-01', 'spam', 90],
  ['spatial', 'logic-spatial-entry-01', 'spam', 90],
  ['puzzle', 'logic-puzzle-entry-01', 'spam', 90],
];

const LIST = BATCH === '1' ? PFC : BATCH === '2' ? PFC2 : LOGIC;

const DONE = ['完成训练', '达标了', '漂亮'];

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
  locale: 'zh-CN', timezoneId: 'Asia/Shanghai', isMobile: true, hasTouch: true,
});

async function isResult(page) {
  return page.evaluate((words) => {
    if (!document.querySelector('.stars')) return false;
    const t = document.body.innerText;
    return words.some((w) => t.includes(w));
  }, DONE);
}

async function clickNumbersAll(page, capMs) {
  const start = Date.now();
  while (Date.now() - start < capMs) {
    const state = await page.evaluate(() => (window.__numbersState ? window.__numbersState() : null));
    if (!state) { await page.waitForTimeout(300); continue; }
    if (state.pointer >= state.total) return true;
    const t = state.target;
    if (!t) { await page.waitForTimeout(200); continue; }
    const item = state.items.find((it) => !it.done && it.v === t.v && (t.color ? it.color === t.color : true));
    if (!item) { await page.waitForTimeout(200); continue; }
    const size = state.rect.w;
    await page.mouse.click(state.rect.left + (item.x + item.w / 2) * size, state.rect.top + (item.y + item.w / 2) * size);
    await page.waitForTimeout(90);
  }
  return false;
}

const report = [];
for (const [name, levelId, kind, cap] of LIST) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(`${BASE}/?play=${levelId}&auto=1&debug=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  // 关掉首访引导
  try {
    const b = page.locator('.sheet .sheet-in > div:last-child button').last();
    if (await b.count()) { await b.click({ timeout: 1200 }); await page.waitForTimeout(400); }
  } catch {}

  const started = Date.now();
  let finished = false;
  if (kind === 'hook') {
    await clickNumbersAll(page, cap * 1000);
    finished = true;
  } else {
    while (Date.now() - started < cap * 1000) {
      if (await isResult(page)) { finished = true; break; }
      try {
        if (kind === 'tap') {
          await page.mouse.click(195, 500);
        } else {
          const opt = page.locator('.game-stage .opt, .opt').first();
          if (await opt.count()) { try { await opt.click({ timeout: 600, force: true }); } catch {} }
        }
      } catch {}
      await page.waitForTimeout(kind === 'tap' ? 500 : 380);
    }
  }
  await page.waitForTimeout(1200);
  const result = await page.evaluate(() => {
    const t = document.body.innerText;
    const stars = document.querySelectorAll('.stars i.on').length;
    const metrics = [...document.querySelectorAll('.metric')].map((m) => m.innerText.replace(/\s+/g, ' '));
    return { hasResult: !!document.querySelector('.stars'), stars, metrics, text: t.slice(0, 160).replace(/\s+/g, ' ') };
  });
  await page.screenshot({ path: `${OUT}/${name}-${BATCH}-result.png` });
  report.push({ name, levelId, kind, finished, errors, ...result });
  console.log(JSON.stringify({ name, finished, stars: result.stars, hasResult: result.hasResult, errors: errors.length }));
  await page.close();
}

const file = `${OUT}/report-batch${BATCH}.json`;
writeFileSync(file, JSON.stringify(report, null, 1));
console.log('SAVED', file);
await browser.close();
