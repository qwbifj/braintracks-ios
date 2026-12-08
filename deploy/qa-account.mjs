// 账号功能端到端测试（服务器端运行）
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8090';
const OUT = '/opt/brain-tracks/qa/shots-account';
mkdirSync(OUT, { recursive: true });

const report = [];
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctxOpts = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai',
  isMobile: true,
  hasTouch: true,
};

function log(name, data) {
  report.push({ name, ...data });
  console.log(name, JSON.stringify(data));
}

// ---------- 设备 A：游客打一局 → 注册 ----------
const ctxA = await browser.newContext(ctxOpts);
const pageA = await ctxA.newPage();
const errors = [];
pageA.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
pageA.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

await pageA.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await pageA.waitForTimeout(2500);
await pageA.screenshot({ path: `${OUT}/01-home.png` });

// 直接打一关（用调试参数），产生训练数据
await pageA.goto(BASE + '/?play=pfc-nback-entry-01&auto=1', { waitUntil: 'domcontentloaded' });
await pageA.waitForTimeout(2500);
// 作答直到本关结束（nback 单通道约 60 秒）
let finished = false;
for (let i = 0; i < 45; i++) {
  const done = await pageA.evaluate(() => document.body.innerText.includes('完成训练') || document.body.innerText.includes('漂亮！') || document.body.innerText.includes('达标了'));
  if (done) { finished = true; break; }
  const btn = pageA.locator('button', { hasText: '位置匹配' });
  if (await btn.count()) { try { await btn.first().click({ timeout: 600 }); } catch {} }
  await pageA.waitForTimeout(1600);
}
await pageA.screenshot({ path: `${OUT}/02-playing.png` });
log('level-finished', { finished });

// 进入“我的”
await pageA.goto(BASE + '/?screen=mine', { waitUntil: 'domcontentloaded' });
await pageA.waitForTimeout(1500);
await pageA.screenshot({ path: `${OUT}/03-mine-guest.png` });

// 打开注册
await pageA.getByText('注册账号', { exact: true }).click();
await pageA.waitForTimeout(600);
const username = 'qa' + Date.now().toString().slice(-7);
await pageA.locator('input[placeholder^="用户名"]').fill(username);
await pageA.locator('input[placeholder^="密码"]').fill('qa123456');
await pageA.locator('input[placeholder^="昵称"]').fill('质检员');
await pageA.screenshot({ path: `${OUT}/04-register-form.png` });
await pageA.getByText('注册并登录', { exact: true }).click();
await pageA.waitForTimeout(3000);
await pageA.screenshot({ path: `${OUT}/05-after-register.png` });

const stateA = await pageA.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('bt.v1') || '{}');
  return { account: s.account, nick: s.nick, avatar: s.avatar, levels: Object.keys(s.levels || {}).length };
});
log('after-register', { username, state: stateA, errors });

// 改昵称
await pageA.getByText('昵称', { exact: true }).first().click();
await pageA.waitForTimeout(600);
await pageA.locator('.sheet input').fill('逻辑小能手');
await pageA.getByText('保存', { exact: true }).click();
await pageA.waitForTimeout(1500);

// 换头像
await pageA.getByText('头像', { exact: true }).first().click();
await pageA.waitForTimeout(600);
await pageA.locator('.avatar-grid .avatar').nth(3).click();
await pageA.waitForTimeout(1500);
await pageA.screenshot({ path: `${OUT}/06-after-profile-edit.png` });

const stateA2 = await pageA.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('bt.v1') || '{}');
  return { account: s.account, nick: s.nick, avatar: s.avatar };
});
log('after-edit', { state: stateA2 });

// ---------- 设备 B：全新浏览器上下文，登录同一账号 ----------
const ctxB = await browser.newContext(ctxOpts);
const pageB = await ctxB.newPage();
await pageB.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await pageB.waitForTimeout(2200);
await pageB.goto(BASE + '/?screen=mine', { waitUntil: 'domcontentloaded' });
await pageB.waitForTimeout(1200);
await pageB.getByText('登录', { exact: true }).first().click();
await pageB.waitForTimeout(600);
await pageB.locator('input[placeholder^="用户名"]').fill(username);
await pageB.locator('input[placeholder^="密码"]').fill('qa123456');
await pageB.screenshot({ path: `${OUT}/07-login-form.png` });
await pageB.locator('.sheet button.btn.primary').click();
await pageB.waitForTimeout(3500);
await pageB.screenshot({ path: `${OUT}/08-deviceB-profile.png` });

const stateB = await pageB.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('bt.v1') || '{}');
  return {
    account: s.account, nick: s.nick, avatar: s.avatar,
    levels: Object.keys(s.levels || {}).length,
    stars: Object.values(s.levels || {}).reduce((a, b) => a + (b.stars || 0), 0),
    dims: s.dims,
  };
});
log('deviceB-after-login', { state: stateB });

// 云端记录
try {
  await pageB.getByText('云端训练记录', { exact: true }).click();
  await pageB.waitForTimeout(1500);
  await pageB.screenshot({ path: `${OUT}/09-cloud-history.png` });
  const text = await pageB.locator('.sheet-in').innerText();
  log('cloud-history', { text: text.slice(0, 160) });
} catch (e) {
  log('cloud-history', { error: e.message });
}

writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
await browser.close();
