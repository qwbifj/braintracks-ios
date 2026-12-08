// 数字矩阵结算页检查
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:8090';
const OUT = '/opt/brain-tracks/qa/shots-play';
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
  locale: 'zh-CN', timezoneId: 'Asia/Shanghai', isMobile: true, hasTouch: true,
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${BASE}/?play=pfc-numbers-entry-01&auto=1&debug=1`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3800);
try {
  const b = page.locator('.sheet .sheet-in > div:last-child button').last();
  if (await b.count()) { await b.click({ timeout: 1200 }); await page.waitForTimeout(300); }
} catch {}

const start = Date.now();
while (Date.now() - start < 90000) {
  const st = await page.evaluate(() => (window.__numbersState ? window.__numbersState() : null));
  if (st && st.pointer >= st.total) break;
  if (st && st.target) {
    const it = st.items.find((x) => !x.done && x.v === st.target.v);
    if (it) {
      const s = st.rect.w;
      await page.mouse.click(st.rect.left + (it.x + it.w / 2) * s, st.rect.top + (it.y + it.w / 2) * s);
    }
  }
  await page.waitForTimeout(80);
}
await page.waitForTimeout(1500);
const metrics = await page.evaluate(() => ({
  stars: document.querySelectorAll('.stars i.on').length,
  cards: [...document.querySelectorAll('.metric')].map((m) => m.innerText.replace(/\s+/g, ' ')),
  text: document.body.innerText.slice(0, 120).replace(/\s+/g, ' '),
}));
await page.screenshot({ path: `${OUT}/numbers-result-final.png` });
console.log(JSON.stringify({ ...metrics, errors }, null, 1));
await browser.close();
