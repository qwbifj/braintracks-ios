// 数字矩阵交互验收：真实点击前 N 个目标，校验进度与命中
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8090';
const OUT = '/opt/brain-tracks/qa/shots-numbers';
mkdirSync(OUT, { recursive: true });

const cases = [
  ['grid-entry', 'pfc-numbers-entry-01'],
  ['ring-entry', 'pfc-numbers-entry-03'],
  ['hex-entry', 'pfc-numbers-entry-05'],
  ['dual-challenge', 'pfc-numbers-challenge-05'],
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

for (const [name, levelId] of cases) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(`${BASE}/?play=${levelId}&auto=1&debug=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4200);

  const clicks = [];
  for (let step = 0; step < 6; step++) {
    const st = await page.evaluate(() => window.__numbersState && window.__numbersState());
    if (!st || !st.target) { clicks.push({ step, error: 'no state' }); break; }
    const item = st.items.find((it) => !it.done && it.v === st.target.v && (st.target.color ? it.color === st.target.color : true));
    if (!item) { clicks.push({ step, error: 'target not found', target: st.target }); break; }
    const size = st.rect.w;
    const x = st.rect.left + (item.x + item.w / 2) * size;
    const y = st.rect.top + (item.y + item.w / 2) * size;
    const before = st.pointer;
    await page.mouse.click(x, y);
    await page.waitForTimeout(180);
    const after = await page.evaluate(() => window.__numbersState().pointer);
    clicks.push({ step, target: st.target.v, color: st.target.color, before, after, ok: after === before + 1 });
  }
  await page.screenshot({ path: `${OUT}/10-${name}.png` });

  // 点错一次，确认错误被记录（进度不变）
  const st = await page.evaluate(() => window.__numbersState());
  if (st && st.target) {
    const wrong = st.items.find((it) => !it.done && it.v !== st.target.v);
    if (wrong) {
      const size = st.rect.w;
      await page.mouse.click(st.rect.left + (wrong.x + wrong.w / 2) * size, st.rect.top + (wrong.y + wrong.w / 2) * size);
      await page.waitForTimeout(150);
      const after = await page.evaluate(() => window.__numbersState().pointer);
      clicks.push({ step: 'wrong-tap', pointerAfter: after, ok: after === st.pointer });
    }
  }
  await page.screenshot({ path: `${OUT}/11-${name}-after.png` });

  report.push({ name, levelId, clicks, errors });
  await page.close();
}

writeFileSync(`${OUT}/interaction.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
await browser.close();
