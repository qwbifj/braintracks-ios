import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:8090';
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto(BASE + '/?play=logic-matrix-improve-01&auto=1', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
const info = await page.evaluate(() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
  const stage = document.querySelector('.game-stage');
  const opts = document.querySelector('.opts');
  const wrap = stage && stage.firstElementChild;
  const canvas = document.querySelector('.game-stage canvas');
  return {
    viewport: { w: innerWidth, h: innerHeight },
    wrap: r(document.querySelector('.game-wrap')),
    stage: r(stage),
    inner: r(wrap),
    prompt: r(document.querySelector('.game-stage .prompt') || stage.querySelector('div > div')),
    canvas: r(canvas),
    opts: r(opts),
    optsCount: opts ? opts.children.length : 0,
    optsStyle: opts ? getComputedStyle(opts).gridTemplateColumns + ' | ' + getComputedStyle(opts).marginTop : '',
    stageStyle: stage ? getComputedStyle(stage).display + ' overflow=' + getComputedStyle(stage).overflow : '',
    innerStyle: wrap ? getComputedStyle(wrap).display + ' flex=' + getComputedStyle(wrap).flex : '',
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
