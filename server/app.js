#!/usr/bin/env node
/**
 * 脑力双轨 服务端
 * 零第三方依赖：node:http + node:sqlite + node:crypto
 * 接口：游客身份 / 内容清单 / 关卡包 / 会话 / 成绩 / 排行榜 / 管理后台
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.BT_ROOT || path.resolve(__dirname, '..');
const PORT = Number(process.env.BT_PORT || 3210);
const HOST = process.env.BT_HOST || '127.0.0.1';
const DATA_DIR = process.env.BT_DATA || path.join(ROOT, 'data');
const CONTENT_DIR = process.env.BT_CONTENT || path.join(ROOT, 'content');
const WEB_DIR = process.env.BT_WEB || path.join(ROOT, 'web');
const LEVELS_DIR = path.join(CONTENT_DIR, 'levels');
const VERSIONS_DIR = path.join(CONTENT_DIR, 'versions');
const ADMIN_PASSWORD = process.env.BT_ADMIN_PASSWORD || 'braintracks2026';
const SECRET = process.env.BT_SECRET || 'change-me-brain-tracks-secret';
const CLIENT_MIN = '1.0.0';

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(VERSIONS_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'braintracks.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, nick TEXT, created_at INTEGER, last_seen INTEGER,
  dims_json TEXT, token_hash TEXT, token_issued INTEGER
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, user_id TEXT, level_id TEXT, mode TEXT, game TEXT, difficulty TEXT,
  nonce TEXT, started_at INTEGER, status TEXT
);
CREATE TABLE IF NOT EXISTS results (
  id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT, user_id TEXT, level_id TEXT,
  mode TEXT, game TEXT, difficulty TEXT, stars INTEGER, accuracy REAL, rt_median INTEGER,
  duration_ms INTEGER, score INTEGER, metrics_json TEXT, created_at INTEGER
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, name TEXT, payload_json TEXT, created_at INTEGER
);
CREATE TABLE IF NOT EXISTS content_versions (
  version TEXT PRIMARY KEY, status TEXT, rollout INTEGER, packs_json TEXT, created_at INTEGER, note TEXT
);
CREATE INDEX IF NOT EXISTS idx_results_user ON results(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_results_level ON results(level_id, created_at);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, started_at);
CREATE TABLE IF NOT EXISTS auth_tokens (
  token_hash TEXT PRIMARY KEY, user_id TEXT, created_at INTEGER, last_seen INTEGER
);
CREATE INDEX IF NOT EXISTS idx_tokens_user ON auth_tokens(user_id);
`);

/* 轻量迁移：给已有库补账号字段 */
function ensureColumn(table, name, ddl) {
  try {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name === name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  } catch (e) {
    console.error('[migrate]', table, name, e.message);
  }
}
ensureColumn('users', 'username', 'username TEXT');
ensureColumn('users', 'password_hash', 'password_hash TEXT');
ensureColumn('users', 'avatar', 'avatar TEXT');
ensureColumn('users', 'streak_json', 'streak_json TEXT');
try {
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username) WHERE username IS NOT NULL');
} catch (e) {
  console.error('[migrate] username index', e.message);
}

/* ---------------- 内容包 ---------------- */
const state = { contentVersion: '', packs: [], levels: new Map(), manifest: null };

function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function sign(payload) { return crypto.createHmac('sha256', SECRET).update(payload).digest('hex'); }

function loadPacks() {
  const files = fs.existsSync(LEVELS_DIR)
    ? fs.readdirSync(LEVELS_DIR).filter((f) => f.endsWith('.json'))
    : [];
  const packs = [];
  const levels = new Map();
  let version = '';
  for (const file of files) {
    const filePath = path.join(LEVELS_DIR, file);
    const buf = fs.readFileSync(filePath);
    let pack;
    try { pack = JSON.parse(buf.toString('utf8')); } catch (e) {
      console.error('[content] 解析失败', file, e.message);
      continue;
    }
    if (!Array.isArray(pack.levels) || !pack.levels.length) continue;
    for (const lv of pack.levels) levels.set(lv.id, lv);
    version = pack.version || version;
    const digest = sha256(buf);
    packs.push({
      id: pack.id || file.replace(/\.json$/, ''),
      name: pack.name || pack.id,
      version: pack.version,
      url: '/content/' + file,
      file,
      sha256: digest,
      size: buf.length,
      sig: sign(`${pack.id}|${pack.version}|${digest}`),
      count: pack.levels.length,
    });
  }
  state.packs = packs;
  state.levels = levels;
  state.contentVersion = version || '0.0.0';
  state.manifest = {
    contentVersion: state.contentVersion,
    minClientVersion: CLIENT_MIN,
    publishedAt: new Date().toISOString(),
    packs: packs.map(({ id, version, url, sha256, size, sig, count, name }) => ({ id, version, url, sha256, size, sig, count, name })),
    totalLevels: levels.size,
  };
  console.log(`[content] 版本 ${state.contentVersion}，${packs.length} 个包，${levels.size} 关`);
}
loadPacks();

/* ---------------- 工具 ---------------- */
function json(res, code, obj, extra = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    ...extra,
  });
  res.end(body);
}

function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('payload too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve({});
      try { resolve(JSON.parse(text)); } catch { reject(Object.assign(new Error('bad json'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function tokenHash(t) { return crypto.createHash('sha256').update(t).digest('hex'); }
function newId(prefix) { return prefix + '_' + crypto.randomBytes(9).toString('hex'); }

function authUser(req) {
  const h = req.headers.authorization || '';
  const m = /^Bearer\s+([a-f0-9]{32,128})$/i.exec(h);
  if (!m) return null;
  const th = tokenHash(m[1]);
  const joined = db.prepare('SELECT u.* FROM auth_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?').get(th);
  if (joined) {
    db.prepare('UPDATE auth_tokens SET last_seen = ? WHERE token_hash = ?').run(Date.now(), th);
    return joined;
  }
  // 兼容早期仅存在 users.token_hash 的游客 token
  return db.prepare('SELECT * FROM users WHERE token_hash = ?').get(th) || null;
}

function requireUser(req, res) {
  const u = authUser(req);
  if (!u) { json(res, 401, { error: 'unauthorized' }); return null; }
  db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(Date.now(), u.id);
  return u;
}

/* ---------------- 账号与密码 ---------------- */
const USERNAME_RE = /^[A-Za-z0-9_\u4e00-\u9fa5]{3,20}$/;
const loginAttempts = new Map(); // ip -> {count, resetAt}

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pw), salt, 32);
  return 's1$' + salt.toString('hex') + '$' + hash.toString('hex');
}

function verifyPassword(pw, stored) {
  if (!stored) return false;
  const parts = String(stored).split('$');
  if (parts.length !== 3 || parts[0] !== 's1') return false;
  try {
    const hash = crypto.scryptSync(String(pw), Buffer.from(parts[1], 'hex'), 32);
    const want = Buffer.from(parts[2], 'hex');
    return hash.length === want.length && crypto.timingSafeEqual(hash, want);
  } catch {
    return false;
  }
}

function issueToken(userId) {
  const token = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  db.prepare('INSERT INTO auth_tokens (token_hash, user_id, created_at, last_seen) VALUES (?,?,?,?)')
    .run(tokenHash(token), userId, now, now);
  return token;
}

function publicUser(u) {
  const levels = {};
  for (const row of db.prepare('SELECT level_id, MAX(stars) AS stars, MAX(score) AS best, COUNT(*) AS plays FROM results WHERE user_id = ? GROUP BY level_id').all(u.id)) {
    levels[row.level_id] = { stars: row.stars, best: row.best, plays: row.plays };
  }
  const total = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(stars),0) AS s FROM results WHERE user_id = ?').get(u.id);
  return {
    uid: u.id,
    username: u.username || null,
    nick: u.nick || '',
    avatar: u.avatar || null,
    isGuest: !u.username,
    dims: JSON.parse(u.dims_json || '{}'),
    levels,
    totalPlays: total.n,
    totalStars: total.s,
    streak: JSON.parse(u.streak_json || 'null'),
  };
}

function normalizeAvatar(raw) {
  if (!raw) return null;
  let a = raw;
  if (typeof raw === 'string') {
    try { a = JSON.parse(raw); } catch { return null; }
  }
  if (!a || typeof a !== 'object') return null;
  const e = String(a.e || '').slice(0, 8);
  const c = Number.isInteger(a.c) ? Math.max(0, Math.min(11, a.c)) : 0;
  if (!e) return null;
  return JSON.stringify({ e, c });
}


/* ---------------- 评分（服务端复算） ---------------- */
function ruleMet(rule, r) {
  if (!rule) return true;
  for (const key of Object.keys(rule)) {
    const v = rule[key];
    if (key === 'accuracy') { if ((r.accuracy || 0) < v) return false; continue; }
    if (key === 'timeUsedSec') { if ((r.usedSec || 0) > v) return false; continue; }
    const got = r.metrics ? r.metrics[key] : undefined;
    if (got === undefined || got === null) return false;
    if (/Ms$|cost$/i.test(key)) { if (got > v) return false; } else if (got < v) return false;
  }
  return true;
}

function computeStars(level, r) {
  const acc = r.accuracy || 0;
  const two = (level.starRules && level.starRules.two) ?? 0.8;
  const three = (level.starRules && level.starRules.three) || { accuracy: 0.9 };
  let stars = 1;
  if (acc >= two) stars = 2;
  if (acc >= (three.accuracy ?? 0.9) && ruleMet(three, r)) stars = 3;
  return stars;
}

function levelScore(level, r) {
  const diffBonus = { entry: 0, improve: 80, challenge: 180 }[level.difficulty] || 0;
  const speed = r.rtMedian > 0 ? Math.max(0, Math.min(1, (2000 - r.rtMedian) / 2000)) * 150 : 0;
  return Math.round((r.accuracy || 0) * 500 + speed + diffBonus);
}

/* ---------------- 路由 ---------------- */
const adminTokens = new Map(); // token -> expiry

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  const method = req.method;

  // 健康检查
  if (p === '/api/health') return json(res, 200, { ok: true, version: state.contentVersion, levels: state.levels.size, uptime: process.uptime() });

  /* --- 认证 --- */
  if (p === '/api/v1/auth/guest' && method === 'POST') {
    const body = await readBody(req);
    const nick = (body.nick || '').toString().slice(0, 20) || '训练者' + Math.floor(Math.random() * 9000 + 1000);
    const id = newId('u');
    const token = issueToken(id);
    const now = Date.now();
    db.prepare('INSERT INTO users (id, nick, created_at, last_seen, dims_json) VALUES (?,?,?,?,?)')
      .run(id, nick, now, now, JSON.stringify({ wm: 50, inhib: 50, flex: 50, logic: 50, speed: 50 }));
    return json(res, 200, { uid: id, token, nick, isGuest: true });
  }

  if (p === '/api/v1/auth/register' && method === 'POST') {
    const body = await readBody(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const nick = String(body.nick || '').trim().slice(0, 12) || username;
    if (!USERNAME_RE.test(username)) return json(res, 400, { error: '用户名需 3–20 位字母/数字/下划线/中文' });
    if (password.length < 6 || password.length > 64) return json(res, 400, { error: '密码需 6–64 位' });
    const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (exists) return json(res, 409, { error: '用户名已被注册' });

    const current = authUser(req);
    const now = Date.now();
    const upgraded = !!(current && !current.username);
    let uid;
    let token;
    if (upgraded) {
      // 游客升级为正式账号，保留已有训练数据
      uid = current.id;
      db.prepare('UPDATE users SET username = ?, password_hash = ?, nick = ?, created_at = ? WHERE id = ?')
        .run(username, hashPassword(password), nick, now, uid);
      token = issueToken(uid);
      db.prepare('DELETE FROM auth_tokens WHERE user_id = ? AND token_hash != ?').run(uid, tokenHash(token));
    } else {
      uid = newId('u');
      token = issueToken(uid);
      db.prepare('INSERT INTO users (id, nick, username, password_hash, created_at, last_seen, dims_json) VALUES (?,?,?,?,?,?,?)')
        .run(uid, nick, username, hashPassword(password), now, now, JSON.stringify({ wm: 50, inhib: 50, flex: 50, logic: 50, speed: 50 }));
    }
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
    return json(res, 200, { token, upgraded, profile: publicUser(u) });
  }

  if (p === '/api/v1/auth/login' && method === 'POST') {
    const ip = req.socket.remoteAddress || 'x';
    const now = Date.now();
    const rec = loginAttempts.get(ip);
    if (rec && rec.resetAt > now && rec.count >= 10) {
      return json(res, 429, { error: '尝试次数过多，请 10 分钟后再试' });
    }
    const body = await readBody(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const u = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!u || !verifyPassword(password, u.password_hash)) {
      const next = rec && rec.resetAt > now ? { count: rec.count + 1, resetAt: rec.resetAt } : { count: 1, resetAt: now + 10 * 60_000 };
      loginAttempts.set(ip, next);
      return json(res, 401, { error: '用户名或密码不正确' });
    }
    loginAttempts.delete(ip);
    const token = issueToken(u.id);
    return json(res, 200, { token, profile: publicUser(u) });
  }

  if (p === '/api/v1/auth/logout' && method === 'POST') {
    const h = req.headers.authorization || '';
    const m = /^Bearer\s+([a-f0-9]{32,128})$/i.exec(h);
    if (m) db.prepare('DELETE FROM auth_tokens WHERE token_hash = ?').run(tokenHash(m[1]));
    return json(res, 200, { ok: true });
  }

  /* --- 内容 --- */
  if (p === '/api/v1/content/manifest' && method === 'GET') {
    const etag = req.headers['if-none-match'];
    if (etag && etag.replace(/"/g, '') === state.contentVersion) {
      res.writeHead(304, { etag: `"${state.contentVersion}"`, 'cache-control': 'no-cache' });
      return res.end();
    }
    return json(res, 200, state.manifest, { etag: `"${state.contentVersion}"`, 'cache-control': 'no-cache' });
  }

  if (p.startsWith('/content/') && method === 'GET') {
    const name = path.basename(p);
    const file = path.join(LEVELS_DIR, name);
    if (!fs.existsSync(file)) return json(res, 404, { error: 'not found' });
    const buf = fs.readFileSync(file);
    const etag = '"' + sha256(buf).slice(0, 16) + '"';
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { etag });
      return res.end();
    }
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': buf.length,
      etag,
      'cache-control': 'public, max-age=60, must-revalidate',
    });
    return res.end(buf);
  }

  /* --- 档案 --- */
  if (p === '/api/v1/profile' && method === 'GET') {
    const u = requireUser(req, res); if (!u) return;
    return json(res, 200, publicUser(u));
  }

  if (p === '/api/v1/profile' && (method === 'PATCH' || method === 'POST')) {
    const u = requireUser(req, res); if (!u) return;
    const body = await readBody(req);
    const sets = [];
    const args = [];
    if (body.nick !== undefined) {
      const nick = String(body.nick || '').trim().slice(0, 12);
      if (!nick) return json(res, 400, { error: '昵称不能为空' });
      sets.push('nick = ?'); args.push(nick);
    }
    if (body.avatar !== undefined) {
      const av = normalizeAvatar(body.avatar);
      if (!av) return json(res, 400, { error: '头像格式不正确' });
      sets.push('avatar = ?'); args.push(av);
    }
    if (body.dims && typeof body.dims === 'object') {
      const dims = {};
      for (const k of ['wm', 'inhib', 'flex', 'logic', 'speed']) {
        const v = Number(body.dims[k]);
        if (Number.isFinite(v)) dims[k] = Math.max(0, Math.min(100, Math.round(v)));
      }
      if (Object.keys(dims).length) { sets.push('dims_json = ?'); args.push(JSON.stringify(dims)); }
    }
    if (body.streak && typeof body.streak === 'object') {
      sets.push('streak_json = ?');
      args.push(JSON.stringify({ count: Number(body.streak.count) || 0, last: String(body.streak.last || '').slice(0, 10) }));
    }
    if (!sets.length) return json(res, 400, { error: '没有可更新的字段' });
    args.push(u.id);
    db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...args);
    const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(u.id);
    return json(res, 200, publicUser(fresh));
  }

  if (p === '/api/v1/history' && method === 'GET') {
    const u = requireUser(req, res); if (!u) return;
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get('limit')) || 30));
    const rows = db.prepare('SELECT id, level_id, mode, game, difficulty, stars, accuracy, rt_median, score, created_at FROM results WHERE user_id = ? ORDER BY id DESC LIMIT ?').all(u.id, limit);
    return json(res, 200, { rows });
  }

  if (p === '/api/v1/progress' && method === 'POST') {
    const u = requireUser(req, res); if (!u) return;
    const body = await readBody(req);
    const levels = body && body.levels ? body.levels : {};
    let merged = 0;
    for (const [levelId, rec] of Object.entries(levels)) {
      if (!state.levels.has(levelId)) continue;
      const stars = Math.max(0, Math.min(3, Number(rec.stars) || 0));
      if (!stars) continue;
      const exists = db.prepare('SELECT id FROM results WHERE user_id = ? AND level_id = ? LIMIT 1').get(u.id, levelId);
      if (exists) continue;
      db.prepare('INSERT INTO results (session_id, user_id, level_id, mode, game, difficulty, stars, accuracy, rt_median, duration_ms, score, metrics_json, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run('import', u.id, levelId, state.levels.get(levelId).mode, state.levels.get(levelId).game, state.levels.get(levelId).difficulty, stars, rec.acc || 0, rec.rt || 0, 0, rec.best || 0, '{}', Date.now());
      merged++;
    }
    return json(res, 200, { merged });
  }

  /* --- 一局训练 --- */
  if (p === '/api/v1/session/start' && method === 'POST') {
    const u = requireUser(req, res); if (!u) return;
    const body = await readBody(req);
    const level = state.levels.get(body.levelId);
    if (!level) return json(res, 404, { error: 'level not found' });
    const id = newId('s');
    const nonce = crypto.randomBytes(16).toString('hex');
    db.prepare('INSERT INTO sessions (id, user_id, level_id, mode, game, difficulty, nonce, started_at, status) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(id, u.id, level.id, level.mode, level.game, level.difficulty, nonce, Date.now(), 'open');
    return json(res, 200, { sessionId: id, nonce, levelId: level.id, serverTime: Date.now() });
  }

  if (p === '/api/v1/session/finish' && method === 'POST') {
    const u = requireUser(req, res); if (!u) return;
    const body = await readBody(req);

    // 频控：每小时最多 120 局
    const hourCount = db.prepare('SELECT COUNT(*) AS n FROM results WHERE user_id = ? AND created_at > ?').get(u.id, Date.now() - 3600_000).n;
    if (hourCount > 120) return json(res, 429, { error: 'too many results' });

    const level = state.levels.get(body.levelId);
    if (!level) return json(res, 404, { error: 'level not found' });

    let session = null;
    if (body.nonce) {
      session = db.prepare('SELECT * FROM sessions WHERE nonce = ? AND user_id = ?').get(body.nonce, u.id);
      if (!session) return json(res, 400, { error: 'invalid nonce' });
      if (session.status !== 'open') return json(res, 409, { error: 'session closed' });
      if (session.level_id !== body.levelId) return json(res, 400, { error: 'level mismatch' });
    }

    const accuracy = Number(body.accuracy);
    const rtMedian = Number(body.rtMedian) || 0;
    const durationMs = Number(body.durationMs) || 0;
    if (!(accuracy >= 0 && accuracy <= 1)) return json(res, 400, { error: 'bad accuracy' });
    if (rtMedian < 0 || rtMedian > 60000) return json(res, 400, { error: 'bad rt' });
    if (durationMs < 2000 || durationMs > 900000) return json(res, 400, { error: 'bad duration' });

    const payload = {
      accuracy, rtMedian,
      usedSec: durationMs / 1000,
      metrics: body.metrics && typeof body.metrics === 'object' ? body.metrics : {},
    };
    const serverStars = computeStars(level, payload);
    const claimed = Number(body.stars) || 0;
    const stars = Math.min(serverStars, claimed || serverStars);
    const score = levelScore(level, payload);
    const now = Date.now();

    db.prepare('INSERT INTO results (session_id, user_id, level_id, mode, game, difficulty, stars, accuracy, rt_median, duration_ms, score, metrics_json, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(session ? session.id : 'client', u.id, level.id, level.mode, level.game, level.difficulty,
        stars, +accuracy.toFixed(4), Math.round(rtMedian), Math.round(durationMs), score,
        JSON.stringify(payload.metrics).slice(0, 4000), now);

    if (session) db.prepare('UPDATE sessions SET status = ? WHERE id = ?').run('closed', session.id);

    // 更新五维（服务端也存一份，便于跨设备）
    const dims = JSON.parse(u.dims_json || '{"wm":50,"inhib":50,"flex":50,"logic":50,"speed":50}');
    const map = { nback: ['wm'], wmshelf: ['wm'], gonogo: ['inhib'], stroop: ['inhib'], switching: ['flex'], numbers: ['flex'] };
    const perf = Math.max(0, Math.min(100, ((accuracy - 0.4) / 0.55) * 82 + Math.max(0, Math.min(1, (1200 - rtMedian) / 1200)) * 13 + 5));
    for (const d of (map[level.game] || ['logic'])) dims[d] = Math.round((dims[d] || 50) * 0.7 + perf * 0.3);
    dims.speed = Math.round((dims.speed || 50) * 0.75 + perf * 0.25);
    db.prepare('UPDATE users SET dims_json = ? WHERE id = ?').run(JSON.stringify(dims), u.id);

    const best = db.prepare('SELECT MAX(score) AS b FROM results WHERE user_id = ? AND level_id = ?').get(u.id, level.id).b;
    const rank = db.prepare('SELECT COUNT(*) AS n FROM (SELECT MAX(score) AS s FROM results WHERE level_id = ? GROUP BY user_id) WHERE s > ?').get(level.id, score).n + 1;
    return json(res, 200, { ok: true, stars, serverStars, score, best, rank, dims });
  }

  /* --- 排行榜 --- */
  if (p === '/api/v1/leaderboard' && method === 'GET') {
    const scope = url.searchParams.get('scope') || 'week';
    const since = scope === 'day' ? Date.now() - 86400_000 : scope === 'week' ? Date.now() - 7 * 86400_000 : 0;
    const rows = db.prepare(`
      SELECT u.nick AS nick, u.id AS uid, SUM(r.score) AS total, COUNT(*) AS plays, SUM(r.stars) AS stars
      FROM results r JOIN users u ON u.id = r.user_id
      WHERE r.created_at >= ?
      GROUP BY r.user_id ORDER BY total DESC LIMIT 50
    `).all(since);
    return json(res, 200, { scope, rows: rows.map((r, i) => ({ rank: i + 1, ...r })) });
  }

  /* --- 埋点 --- */
  if (p === '/api/v1/event' && method === 'POST') {
    const u = authUser(req);
    const body = await readBody(req);
    db.prepare('INSERT INTO events (user_id, name, payload_json, created_at) VALUES (?,?,?,?)')
      .run(u ? u.id : null, String(body.name || '').slice(0, 64), JSON.stringify(body.payload || {}).slice(0, 2000), Date.now());
    return json(res, 200, { ok: true });
  }

  /* --- 管理后台 --- */
  if (p === '/api/admin/login' && method === 'POST') {
    const body = await readBody(req);
    if (body.password !== ADMIN_PASSWORD) return json(res, 401, { error: '密码错误' });
    const token = crypto.randomBytes(24).toString('hex');
    adminTokens.set(token, Date.now() + 8 * 3600_000);
    return json(res, 200, { token });
  }

  if (p.startsWith('/api/admin/')) {
    const h = req.headers.authorization || '';
    const token = h.replace(/^Bearer\s+/i, '');
    const exp = adminTokens.get(token);
    if (!exp || exp < Date.now()) return json(res, 401, { error: 'admin unauthorized' });

    if (p === '/api/admin/overview') {
      const totalUsers = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
      const totalResults = db.prepare('SELECT COUNT(*) AS n FROM results').get().n;
      const today = db.prepare('SELECT COUNT(*) AS n FROM results WHERE created_at > ?').get(Date.now() - 86400_000).n;
      const hardLevels = db.prepare(`
        SELECT level_id, COUNT(*) AS plays, ROUND(AVG(accuracy)*100,1) AS acc, ROUND(AVG(stars),2) AS stars
        FROM results GROUP BY level_id HAVING plays >= 3 ORDER BY acc ASC LIMIT 10
      `).all();
      const byDay = db.prepare(`
        SELECT strftime('%m-%d', created_at/1000, 'unixepoch', '+8 hours') AS day, COUNT(*) AS n
        FROM results WHERE created_at > ? GROUP BY day ORDER BY day DESC LIMIT 14
      `).all(Date.now() - 14 * 86400_000);
      return json(res, 200, { totalUsers, totalResults, today, hardLevels, byDay, contentVersion: state.contentVersion });
    }

    if (p === '/api/admin/content') {
      return json(res, 200, {
        version: state.contentVersion,
        packs: state.packs,
        levels: [...state.levels.values()].map((l) => ({ id: l.id, mode: l.mode, game: l.game, difficulty: l.difficulty, title: l.title })),
      });
    }

    if (p === '/api/admin/level' && method === 'GET') {
      const id = url.searchParams.get('id');
      const lv = state.levels.get(id);
      if (!lv) return json(res, 404, { error: 'not found' });
      const pack = state.packs.find((pk) => pk.file && fs.readFileSync(path.join(LEVELS_DIR, pk.file), 'utf8').includes(`"${id}"`));
      return json(res, 200, { level: lv, packId: pack ? pack.id : null });
    }

    if (p === '/api/admin/level' && method === 'POST') {
      const body = await readBody(req);
      const lv = body.level;
      if (!lv || !lv.id) return json(res, 400, { error: '缺少 level.id' });
      const pack = state.packs.find((pk) => {
        const data = JSON.parse(fs.readFileSync(path.join(LEVELS_DIR, pk.file), 'utf8'));
        return data.levels.some((x) => x.id === lv.id);
      });
      if (!pack) return json(res, 404, { error: '关卡不存在，v1 仅支持修改已有参数' });
      const file = path.join(LEVELS_DIR, pack.file);
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const idx = data.levels.findIndex((x) => x.id === lv.id);
      data.levels[idx] = { ...data.levels[idx], ...lv };
      fs.writeFileSync(file, JSON.stringify(data));
      return json(res, 200, { ok: true, saved: true, note: '已写入文件，调用 publish 后生效' });
    }

    if (p === '/api/admin/publish' && method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      const now = new Date();
      const stamp = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}.${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      const prevVersion = state.contentVersion;
      const version = body.version || stamp;
      if (version === prevVersion) return json(res, 409, { error: '版本号与当前一致，无需发布' });
      // 先按“当前生效的内容”归档，保证回滚能拿到上一版真实内容
      if (prevVersion && prevVersion !== '0.0.0') {
        const prevArchive = path.join(VERSIONS_DIR, prevVersion);
        fs.mkdirSync(prevArchive, { recursive: true });
        for (const file of fs.readdirSync(LEVELS_DIR).filter((f) => f.endsWith('.json'))) {
          fs.copyFileSync(path.join(LEVELS_DIR, file), path.join(prevArchive, file));
        }
      }
      // 再写入新版本号
      for (const file of fs.readdirSync(LEVELS_DIR).filter((f) => f.endsWith('.json'))) {
        const fp = path.join(LEVELS_DIR, file);
        const data = JSON.parse(fs.readFileSync(fp, 'utf8'));
        data.version = version;
        fs.writeFileSync(fp, JSON.stringify(data));
      }
      loadPacks();
      db.prepare('INSERT OR REPLACE INTO content_versions (version, status, rollout, packs_json, created_at, note) VALUES (?,?,?,?,?,?)')
        .run(version, 'stable', 100, JSON.stringify(state.packs.map((x) => ({ id: x.id, sha256: x.sha256 }))), Date.now(), (body.note || '').slice(0, 200));
      return json(res, 200, { ok: true, version, manifest: state.manifest });
    }

    if (p === '/api/admin/rollback' && method === 'POST') {
      const rows = db.prepare('SELECT version, created_at FROM content_versions ORDER BY created_at DESC LIMIT 2').all();
      if (rows.length < 2) return json(res, 400, { error: '没有可回滚的版本' });
      const target = rows[1];
      const archive = path.join(VERSIONS_DIR, target.version);
      if (!fs.existsSync(archive)) return json(res, 400, { error: '归档不存在：' + target.version });
      for (const file of fs.readdirSync(archive).filter((f) => f.endsWith('.json'))) {
        fs.copyFileSync(path.join(archive, file), path.join(LEVELS_DIR, file));
      }
      loadPacks();
      return json(res, 200, { ok: true, version: state.contentVersion, manifest: state.manifest });
    }

    if (p === '/api/admin/versions') {
      const rows = db.prepare('SELECT version, status, created_at, note FROM content_versions ORDER BY created_at DESC LIMIT 20').all();
      return json(res, 200, { rows });
    }

    return json(res, 404, { error: 'admin route not found' });
  }

  /* --- 管理后台页面 --- */
  if ((p === '/admin' || p === '/admin/' || p === '/admin/index.html') && method === 'GET') {
    const file = path.join(__dirname, 'admin.html');
    const buf = fs.readFileSync(file);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': buf.length, 'cache-control': 'no-cache' });
    return res.end(buf);
  }

  /* --- 静态文件（本地调试；线上由 Nginx 提供） --- */
  if (method === 'GET' || method === 'HEAD') {
    let rel = decodeURIComponent(p);
    if (rel === '/' || rel === '') rel = '/index.html';
    const file = path.join(WEB_DIR, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(WEB_DIR)) return json(res, 403, { error: 'forbidden' });
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      const ext = path.extname(file).toLowerCase();
      const types = {
        '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
        '.webmanifest': 'application/manifest+json; charset=utf-8', '.svg': 'image/svg+xml',
        '.png': 'image/png', '.ico': 'image/x-icon',
      };
      const buf = fs.readFileSync(file);
      res.writeHead(200, {
        'content-type': types[ext] || 'application/octet-stream',
        'content-length': buf.length,
        'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
      });
      return res.end(buf);
    }
    // SPA 兜底
    const index = path.join(WEB_DIR, 'index.html');
    if (fs.existsSync(index)) {
      const buf = fs.readFileSync(index);
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': buf.length });
      return res.end(buf);
    }
  }

  return json(res, 404, { error: 'not found' });
}

const server = http.createServer((req, res) => {
  // 安卓 App 从本地虚拟域发起请求，需要放行跨域
  const origin = req.headers.origin;
  res.setHeader('Access-Control-Allow-Origin', origin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type,authorization,if-none-match,if-modified-since');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (origin) res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  handle(req, res).catch((e) => {
    console.error('[error]', req.method, req.url, e);
    if (!res.headersSent) json(res, e.status || 500, { error: e.message || 'server error' });
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[brain-tracks] listening on http://${HOST}:${PORT}  content=${state.contentVersion}`);
});

process.on('SIGTERM', () => { server.close(() => process.exit(0)); });
process.on('SIGINT', () => { server.close(() => process.exit(0)); });
