// 校验：规则提示必须在画面上方（canvas 之上）
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8090';
const OUT = '/opt/brain-tracks/qa/shots-cue';
mkdirSync(OUT, { recursive: true });

const cases = [
  ['switching', 'pfc-switching-improve-01'],
  ['stroop', 'pfc-stroop-challenge-01'],
  ['gonogo', 'pfc-gonogo-improve-01'],
];

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
  locale: 'zh-CN', timezoneId: 'Asia/Shanghai', isMobile: true, hasTouch: true,
});
const out = [];
for (const [name, levelId] of cases) {
  const page = await ctx.newPage();
  await page.goto(`${BASE}/?play=${levelId}&auto=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3800);
  try {
    const btn = page.locator('.sheet .sheet-in > div:last-child button').last();
    if (await btn.count()) { await btn.click({ timeout: 1500 }); await page.waitForTimeout(600); }
  } catch {}
  const geo = await page.evaluate(() => {
    const cue = document.querySelector('.game-cue');
    const canvas = document.querySelector('.game-stage canvas');
    const hint = document.querySelector('.game-hint');
    const r = (el) => (el ? { y: Math.round(el.getBoundingClientRect().top), h: Math.round(el.getBoundingClientRect().height), text: el.innerText.slice(0, 24) } : null);
    return { cue: r(cue), canvas: r(canvas), hint: r(hint) };
  });
  await page.screenshot({ path: `${OUT}/${name}.png` });
  const ok = geo.cue && geo.canvas && geo.cue.y + geo.cue.h <= geo.canvas.y + 2;
  out.push({ name, ok, ...geo });
  await page.close();
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
