// 应用主体：路由、界面、关卡流程
import { h, sheet, toast, starsHtml, fmtPct, fmtMs, feedback, vibrate } from './ui.js';
import { store } from './store.js';
import { loadContent, content, levelsOf, chaptersOf } from './content.js';
import { api } from './api.js';
import { GAMES, MODES } from './games/index.js';
import {
  computeStars, recordResult, updateDims, brainIndex, DIM_NAMES, DIFF_NAMES, MODE_NAMES,
} from './scoring.js';
import { setSound, unlockAudio, sfx } from './audio.js';

const APP = document.getElementById('app');
const CLIENT_VERSION = '1.2.2';
const APK_URL = '/app/BrainTracks-1.2.2.apk';
const IS_NATIVE_APP = typeof location !== 'undefined' && location.hostname === 'appassets.local';
const state = { tab: 'train', route: { name: 'home' }, level: null, inst: null, session: null, result: null };

/* ---------------- 通用 ---------------- */
function modeColor(mode) { return mode === 'pfc' ? '#22d3ee' : '#a855f7'; }

function starsOfMode(mode) {
  return content.byMode[mode].reduce((s, l) => s + ((store.state.levels[l.id] || {}).stars || 0), 0);
}
function totalStars() { return starsOfMode('pfc') + starsOfMode('logic'); }

function diffUnlocked(mode, diff) {
  if (diff === 'entry') return true;
  const prev = diff === 'improve' ? 'entry' : 'improve';
  const stars = levelsOf(mode, prev).reduce((s, l) => s + ((store.state.levels[l.id] || {}).stars || 0), 0);
  return stars >= 6;
}
function levelList(mode, diff) { return levelsOf(mode, diff); }
function levelUnlocked(level) {
  // 每个玩法（章节）的首关默认开放，章内按顺序解锁
  if ((level.index || 1) === 1) return diffUnlocked(level.mode, level.difficulty);
  const list = levelList(level.mode, level.difficulty);
  const idx = list.findIndex((l) => l.id === level.id);
  if (idx <= 0) return true;
  const prev = store.state.levels[list[idx - 1].id];
  return !!(prev && prev.stars >= 1);
}
function nextLevel(level) {
  const list = levelList(level.mode, level.difficulty);
  const idx = list.findIndex((l) => l.id === level.id);
  return list[idx + 1] || null;
}
function currentLevelFor(mode, diff) {
  const list = levelList(mode, diff);
  return list.find((l) => levelUnlocked(l) && !(store.state.levels[l.id] && store.state.levels[l.id].stars > 0)) || list[0];
}

function setRoute(route) { state.route = route; render(); window.scrollTo(0, 0); }

/* ---------------- 首页 ---------------- */
function header(title, sub, { back = null, right = null } = {}) {
  return h('div', { class: 'hd' },
    back ? h('button', { class: 'icon-btn back', onclick: () => setRoute(back) }, '‹') : null,
    h('div', { class: 'grow' },
      h('h1', {}, title),
      sub ? h('div', { class: 'sub' }, sub) : null),
    right || null
  );
}

function navBar() {
  const items = [
    ['train', '🏋', '训练'],
    ['data', '📊', '数据'],
    ['mine', '👤', '我的'],
    ['settings', '⚙', '设置'],
  ];
  return h('div', { class: 'nav' },
    ...items.map(([k, ic, label]) => h('button', {
      class: state.tab === k ? 'on' : '',
      onclick: () => { state.tab = k; setRoute({ name: k === 'train' ? 'home' : k }); },
    }, h('span', { class: 'ic' }, ic), label))
  );
}

/* ---------------- 头像 ---------------- */
const AVATAR_COLORS = [
  ['#22d3ee', '#0891b2'], ['#a855f7', '#6d28d9'], ['#f59e0b', '#b45309'],
  ['#34d399', '#047857'], ['#f472b6', '#be185d'], ['#60a5fa', '#1d4ed8'],
  ['#f87171', '#b91c1c'], ['#facc15', '#a16207'], ['#818cf8', '#4338ca'],
  ['#2dd4bf', '#0f766e'], ['#fb923c', '#c2410c'], ['#94a3b8', '#475569'],
];
const AVATARS = [
  { e: '🦊', c: 0 }, { e: '🐼', c: 1 }, { e: '🐯', c: 2 }, { e: '🦉', c: 3 },
  { e: '🐳', c: 4 }, { e: '🦄', c: 5 }, { e: '🍀', c: 6 }, { e: '⚡', c: 7 },
  { e: '🔥', c: 8 }, { e: '🌙', c: 9 }, { e: '☀️', c: 10 }, { e: '🎯', c: 11 },
];

function currentAvatar() {
  const a = store.state.avatar;
  if (a && a.e) return a;
  return { e: '👤', c: store.state.account ? 0 : 11 };
}

function avatarEl(size = 64, avatar = currentAvatar(), onclick = null) {
  const c = AVATAR_COLORS[avatar.c % AVATAR_COLORS.length];
  return h('div', {
    class: 'avatar' + (onclick ? ' tappable' : ''),
    style: {
      width: size + 'px', height: size + 'px', borderRadius: '50%',
      background: `linear-gradient(140deg, ${c[0]}, ${c[1]})`,
      fontSize: Math.round(size * 0.5) + 'px',
    },
    onclick: onclick || undefined,
  }, avatar.e || '👤');
}


function screen(...children) {
  return h('div', { class: 'screen' }, ...children);
}

function dailyPlan() {
  const today = store.today();
  if (store.state.daily.date !== today) {
    const pfc = content.byMode.pfc.filter((l) => levelUnlocked(l));
    const logic = content.byMode.logic.filter((l) => levelUnlocked(l));
    const pick = (arr) => arr.length ? arr[Math.floor(Math.random() * arr.length)] : null;
    const plan = [pick(pfc), pick(logic), pick(pfc.concat(logic))].filter(Boolean);
    const ids = [...new Set(plan.map((l) => l.id))];
    store.state.daily = { date: today, levels: ids, done: [] };
    store.save();
  }
  return store.state.daily.levels.map((id) => content.byId.get(id)).filter(Boolean);
}

function renderHome() {
  const plan = dailyPlan();
  const doneCount = store.state.daily.done.length;
  const brain = brainIndex();
  const streak = store.state.streak.last === store.today() ? store.state.streak.count : 0;

  const hero = h('div', { class: 'hero' },
    h('h2', {}, '今天练点什么'),
    h('p', {}, `双轨训练：前额叶 ${starsOfMode('pfc')}★ · 逻辑 ${starsOfMode('logic')}★`),
    h('div', { class: 'row' },
      h('div', { class: 'kpi' }, h('b', {}, brain), h('span', {}, '脑力指数')),
      h('div', { class: 'kpi' }, h('b', {}, String(streak)), h('span', {}, '连续天数')),
      h('div', { class: 'kpi' }, h('b', {}, `${doneCount}/${plan.length}`), h('span', {}, '今日计划')),
    )
  );

  const modes = h('div', { class: 'mode-grid' },
    ...['pfc', 'logic'].map((m) => {
      const meta = MODES[m];
      const total = content.byMode[m].length * 3;
      const got = starsOfMode(m);
      return h('button', {
        class: 'mode-card ' + m,
        onclick: () => setRoute({ name: 'mode', mode: m }),
      },
      h('div', { class: 'glyph' }, m === 'pfc' ? '◎' : '⌘'),
      h('div', { style: { flex: '1', minWidth: '0' } },
        h('div', { class: 't' }, meta.name),
        h('div', { class: 'd' }, meta.sub),
        h('div', { class: 'tags' },
          h('span', { class: 'tag' }, `★ ${got}/${total}`),
          h('span', { class: 'tag' }, `${content.byMode[m].length} 关`)),
      ),
      h('div', { style: { color: 'var(--txt3)', fontSize: '20px' } }, '›')
      );
    })
  );

  const planEl = h('div', { class: 'plan' },
    ...(plan.length ? plan.map((lv) => {
      const rec = store.state.levels[lv.id];
      const done = store.state.daily.done.includes(lv.id);
      return h('div', { class: 'plan-row' + (done ? ' done' : '') },
        h('span', { class: 'dot', style: { background: modeColor(lv.mode) } }),
        h('span', { class: 'nm' }, lv.title || lv.id),
        h('span', { class: 'lv' }, `${DIFF_NAMES[lv.difficulty]} · ${(rec && rec.stars) || 0}★`),
        h('button', {
          class: 'btn sm ghost', style: { border: '1px solid var(--line2)' },
          onclick: () => openLevel(lv),
        }, done ? '再练' : '开始'),
      );
    }) : [h('div', { class: 'note' }, '暂无可练关卡')])
  );

  return screen(
    header('脑力双轨', 'BrainTracks · 成人认知训练'),
    hero,
    modes,
    IS_NATIVE_APP ? null : h('a', {
      class: 'btn ghost',
      href: APK_URL,
      style: { marginTop: '12px', textDecoration: 'none', border: '1px solid var(--line2)', fontSize: '13px' },
    }, '⬇ 下载安卓 App（APK）'),
    h('div', { class: 'sec' },
      h('div', { class: 'sec-hd' }, h('h3', {}, '今日训练计划'), h('span', {}, '约 10 分钟')),
    planEl),
    h('div', { class: 'sec' },
      h('div', { class: 'sec-hd' }, h('h3', {}, '科学说明'), h('span', {}, '必读')),
      h('div', { class: 'note' },
        '本产品用于执行功能与逻辑推理的日常训练与测量，不构成医疗建议，也不能替代诊断或治疗。' +
        '认知训练能提升任务内表现与近迁移，但对智力测验等远迁移的效应有限。')),
    navBar()
  );
}

/* ---------------- 难度选择 ---------------- */
function renderMode() {
  const { mode } = state.route;
  const meta = MODES[mode];
  const diffs = ['entry', 'improve', 'challenge'];
  const desc = {
    entry: '无时间压力，带引导，适合第一次练',
    improve: '加入干扰与时限，接近日常挑战',
    challenge: '多规则复合，追求极限与排行',
  };

  const cards = diffs.map((d, i) => {
    const list = levelList(mode, d);
    const got = list.reduce((s, l) => s + ((store.state.levels[l.id] || {}).stars || 0), 0);
    const total = list.length * 3;
    const unlocked = diffUnlocked(mode, d);
    const cur = currentLevelFor(mode, d);
    return h('button', {
      class: `diff-card e${i + 1}`,
      style: unlocked ? {} : { opacity: 0.5 },
      onclick: () => {
        if (!unlocked) { toast('先在前一难度拿到 6★ 解锁'); return; }
        setRoute({ name: 'levels', mode, diff: d });
      },
    },
    h('div', { class: 'idx' }, unlocked ? String(i + 1) : '🔒'),
    h('div', { class: 'grow' },
      h('div', { class: 't' }, DIFF_NAMES[d]),
      h('div', { class: 'd' }, desc[d]),
      h('div', { class: 'meta' }, `${list.length} 关 · ★ ${got}/${total}${unlocked ? '' : ' · 未解锁'}`)
    ),
    h('div', { style: { color: 'var(--txt3)' } }, '›')
    );
  });

  return screen(
    header(meta.name, meta.sub, { back: { name: 'home' } }),
    h('div', { class: 'diff-list' }, ...cards),
    h('div', { class: 'sec' },
      h('div', { class: 'sec-hd' }, h('h3', {}, '包含玩法')),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } },
        ...meta.games.map((g) => h('span', { class: 'chip' }, `${GAMES[g].meta.glyph} ${GAMES[g].meta.name}`)))),
    navBar()
  );
}

/* ---------------- 关卡列表 ---------------- */
function renderLevels() {
  const { mode, diff } = state.route;
  const chapters = chaptersOf(mode, diff);
  const got = levelList(mode, diff).reduce((s, l) => s + ((store.state.levels[l.id] || {}).stars || 0), 0);

  const body = chapters.map(([ch, list]) => {
    const chStars = list.reduce((s, l) => s + ((store.state.levels[l.id] || {}).stars || 0), 0);
    return h('div', { class: 'chapter' },
      h('div', { class: 'chapter-hd' },
        h('span', { class: 't' }, `第 ${ch} 章 · ${GAMES[list[0].game].meta.name}`),
        h('span', { class: 's' }, `★ ${chStars}/${list.length * 3}`)),
      h('div', { class: 'lv-grid' },
        ...list.map((lv) => {
          const rec = store.state.levels[lv.id] || { stars: 0 };
          const locked = !levelUnlocked(lv);
          return h('button', {
            class: 'lv' + (locked ? ' locked' : '') + (rec.stars === 0 && !locked ? ' cur' : ''),
            onclick: () => { if (locked) toast('先通过上一关'); else openLevel(lv); },
          },
          h('div', { class: 'n' }, String(lv.index || 1).padStart(2, '0')),
          h('div', { class: 'nm' }, GAMES[lv.game].meta.short),
          h('div', { class: 'st', html: starsHtml(rec.stars || 0) }),
          );
        }))
    );
  });

  return screen(
    header(`${MODE_NAMES[mode]} · ${DIFF_NAMES[diff]}`, `★ ${got} · 共 ${levelList(mode, diff).length} 关`,
      { back: { name: 'mode', mode } }),
    ...(body.length ? body : [h('div', { class: 'note' }, '暂无关卡，请检查内容包')]),
    navBar()
  );
}

/* ---------------- 关卡开始前 ---------------- */
function openLevel(level) {
  state.level = level;
  setRoute({ name: 'prematch', mode: level.mode, diff: level.difficulty });
}

function renderPrematch() {
  const lv = state.level;
  const meta = GAMES[lv.game].meta;
  const p = lv.params || {};
  const paramText = Object.entries(p).slice(0, 6).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join('/') : v}`).join('　');

  return screen(
    header(lv.title || meta.name, `${MODE_NAMES[lv.mode]} · ${DIFF_NAMES[lv.difficulty]}`, {
      back: { name: 'levels', mode: lv.mode, diff: lv.difficulty },
    }),
    h('div', { style: { textAlign: 'center', padding: '8px 0 14px' }, html: `<div style="font-size:44px;color:${modeColor(lv.mode)}">${meta.glyph}</div>` }),
    h('div', { class: 'plan' },
      h('div', { class: 'plan-row' }, h('span', { class: 'nm' }, '目标'), h('span', { class: 'lv', style: { flex: '2', textAlign: 'right' } }, lv.goal || meta.tagline)),
      h('div', { class: 'plan-row' }, h('span', { class: 'nm' }, '时长'), h('span', { class: 'lv' }, `约 ${lv.timeLimit || 90} 秒`)),
      h('div', { class: 'plan-row' }, h('span', { class: 'nm' }, '达标'), h('span', { class: 'lv' }, `正确率 ≥ ${Math.round(((lv.starRules && lv.starRules.two) || 0.8) * 100)}% 拿 2★`)),
    ),
    h('div', { class: 'sec' },
      h('div', { class: 'sec-hd' }, h('h3', {}, '怎么玩')),
      h('div', { class: 'plan' }, ...meta.howTo.map((t, i) => h('div', { class: 'plan-row' },
        h('span', { class: 'nm' }, `${i + 1}. ${t}`)))),
    ),
    h('div', { class: 'note', style: { marginTop: '12px' } }, paramText),
    h('div', { style: { marginTop: '20px' } },
      h('button', { class: 'btn ' + (lv.mode === 'pfc' ? 'primary' : 'logic'), onclick: () => startGame(lv) }, '开始训练')),
    navBar()
  );
}

/* ---------------- 游戏 ---------------- */
function startGame(level) {
  unlockAudio();
  sfx.start();
  state.route = { name: 'game', mode: level.mode, diff: level.difficulty };
  document.querySelectorAll('.screen').forEach((n) => n.remove());

  const wrap = h('div', { class: 'game-wrap' + (level.mode === 'logic' ? ' logic' : '') });
  const bar = h('i');
  const cnt = h('div', { class: 'cnt' }, `0/${level.params.trials || level.params.questions || 0}`);
  const hint = h('div', { class: 'game-hint' }, '');
  const stage = h('div', { class: 'game-stage' });

  const top = h('div', { class: 'game-top' },
    h('button', {
      class: 'icon-btn', onclick: () => {
        if (state.inst) { state.inst.destroy(); state.inst = null; }
        wrap.remove();
        setRoute({ name: 'levels', mode: level.mode, diff: level.difficulty });
      },
    }, '✕'),
    h('div', { class: 'bar' }, bar),
    cnt
  );
  wrap.append(top, hint, stage);
  APP.append(wrap);

  const hud = {
    progress(p) { bar.style.width = Math.round(Math.min(1, Math.max(0, p)) * 100) + '%'; },
    count(t) { cnt.textContent = t; },
    hint(t) { hint.textContent = t; },
  };

  let finished = false;
  const ctx = {
    level,
    rng: null,
    settings: store.state.settings,
    hud,
    finish: (result) => {
      if (finished) return;
      finished = true;
      onFinish(level, result, wrap);
    },
  };

  // 延迟导入 RNG 以免顶层循环依赖
  import('./rng.js').then(({ RNG, hashSeed }) => {
    ctx.rng = new RNG(level.seed || hashSeed(level.id));
    if (!stage.isConnected) return;
    try {
      state.inst = GAMES[level.game].create(stage, ctx);
    } catch (e) {
      console.error(e);
      toast('玩法加载失败：' + e.message);
    }
  });

  api.startSession(level).then((r) => { state.session = r; }).catch(() => { state.session = null; });
}

function onFinish(level, result, wrapEl) {
  state.result = { level, result };
  const stars = computeStars(level, result);
  const before = brainIndex();
  updateDims(level.game, result);
  recordResult(level, result, stars);
  const after = brainIndex();

  try { sfx.win(); } catch {}
  vibrate([12, 40, 12]);
  if (wrapEl) wrapEl.remove();
  if (state.inst) { try { state.inst.destroy(); } catch {} state.inst = null; }

  const payload = {
    levelId: level.id,
    mode: level.mode,
    game: level.game,
    difficulty: level.difficulty,
    accuracy: +Number(result.accuracy || 0).toFixed(3),
    rtMedian: Math.round(result.rtMedian || 0),
    metrics: result.metrics || {},
    stars,
    durationMs: Math.round((result.usedSec || 0) * 1000),
    nonce: (state.session && state.session.nonce) || null,
    contentVersion: content.version,
    clientVersion: CLIENT_VERSION,
    seed: level.seed,
  };
  api.finishSession(payload).catch(() => api.queueResult(payload));
  if (store.state.account) {
    api.updateProfile({ dims: store.state.dims, streak: store.state.streak }).catch(() => {});
  }

  setRoute({ name: 'result', mode: level.mode, diff: level.difficulty, stars, result, level, delta: after - before });
}

function metricCards(level, result) {
  const m = result.metrics || {};
  const cards = [];
  cards.push([fmtPct(result.accuracy), '正确率']);
  if (level.game === 'nback') cards.push([String(m.dPrime ?? '-'), "d′ 辨别力"]);
  else if (level.game === 'gonogo') cards.push([String(m.commissionErrors ?? '-'), '冲动错误']);
  else if (level.game === 'stroop') cards.push([fmtMs(m.interferenceMs), '干扰代价']);
  else if (level.game === 'switching') cards.push([fmtMs(m.switchCostMs), '切换代价']);
  else if (level.game === 'wmshelf') cards.push([String(m.span ?? '-'), '记忆广度']);
  else if (level.game === 'numbers') cards.push([m.completed ? (m.completionMs / 1000).toFixed(1) + 's' : '未完成', '完成用时']);
  else cards.push([`${result.correct ?? 0}/${result.trials ?? 0}`, '答对题数']);
  cards.push([fmtMs(result.rtMedian), '平均反应']);
  return cards;
}

function renderResult() {
  const { level, result, stars } = state.route;
  const meta = GAMES[level.game].meta;
  const cards = metricCards(level, result);
  const nl = nextLevel(level);

  return screen(
    h('div', { class: 'result' },
      h('div', { style: { fontSize: '13px', color: 'var(--txt3)' } }, `${MODE_NAMES[level.mode]} · ${DIFF_NAMES[level.difficulty]}`),
      h('div', { class: 'stars', html: starsHtml(stars) }),
      h('h2', {}, stars === 3 ? '漂亮！' : stars === 2 ? '达标了' : '完成训练'),
      h('div', { class: 'sub' }, stars === 3 ? '进入下一关，或挑战更高难度' : '稳住正确率，再快一点就能拿满星'),
      h('div', { class: 'metrics' },
        ...cards.map(([v, k]) => h('div', { class: 'metric' + (k === '正确率' ? ' hl' : '') }, h('b', {}, v), h('span', {}, k)))),
      stars < 3 ? h('div', { class: 'note', style: { marginTop: '6px' } },
        `目标：正确率 ≥ ${Math.round(((level.starRules && level.starRules.three && level.starRules.three.accuracy) || 0.9) * 100)}% 可得 3★`) : null,
      h('div', { class: 'actions' },
        h('button', { class: 'btn ghost', onclick: () => startGame(level) }, '再来一次'),
        nl ? h('button', { class: 'btn ' + (level.mode === 'pfc' ? 'primary' : 'logic'), onclick: () => openLevel(nl) }, '下一关')
          : h('button', { class: 'btn primary', onclick: () => setRoute({ name: 'levels', mode: level.mode, diff: level.difficulty }) }, '返回关卡')),
      h('div', { style: { marginTop: '10px', width: '100%' } },
        h('button', { class: 'btn ghost', onclick: () => setRoute({ name: 'levels', mode: level.mode, diff: level.difficulty }) }, '回到关卡列表')),
    ),
    navBar()
  );
}

/* ---------------- 账号 ---------------- */
function applyServerProfile(p) {
  if (!p) return;
  const levels = p.levels || {};
  for (const id of Object.keys(levels)) {
    const rec = levels[id] || {};
    const prev = store.state.levels[id];
    store.state.levels[id] = {
      stars: Math.max((prev && prev.stars) || 0, rec.stars || 0),
      best: Math.max((prev && prev.best) || 0, rec.best || 0),
      plays: Math.max((prev && prev.plays) || 0, rec.plays || 0),
      acc: (prev && prev.acc) || undefined,
      rt: (prev && prev.rt) || undefined,
      ts: (prev && prev.ts) || undefined,
    };
  }
  if (p.dims) {
    for (const k of Object.keys(p.dims)) {
      const v = Number(p.dims[k]);
      if (Number.isFinite(v)) store.state.dims[k] = Math.max(store.state.dims[k] || 0, v);
    }
  }
  if (p.nick) store.state.nick = p.nick;
  if (p.avatar) {
    try { store.state.avatar = typeof p.avatar === 'string' ? JSON.parse(p.avatar) : p.avatar; } catch {}
  }
  store.state.account = p.username || null;
  if (p.uid) store.state.uid = p.uid;
  store.state.cloudSyncedAt = Date.now();
  store.save();
}

function localLevelsPayload() {
  const levels = {};
  for (const [id, rec] of Object.entries(store.state.levels)) {
    levels[id] = { stars: rec.stars || 0, best: rec.best || 0, acc: rec.acc || 0, rt: rec.rt || 0 };
  }
  return levels;
}

async function syncAll() {
  try { await api.progress(localLevelsPayload()); } catch {}
  try {
    await api.updateProfile({
      dims: store.state.dims,
      streak: store.state.streak,
      nick: store.state.nick || undefined,
      avatar: store.state.avatar || undefined,
    });
  } catch {}
  try {
    const p = await api.profile();
    applyServerProfile(p);
    return p;
  } catch { return null; }
}

function modal(title, content, opts = {}) {
  const close = () => { wrap.remove(); if (opts.onClose) opts.onClose(); };
  const wrap = h('div', { class: 'sheet', onclick: (e) => { if (e.target === wrap) close(); } },
    h('div', { class: 'sheet-in' },
      h('h3', {}, title),
      content,
      h('div', { style: { marginTop: '14px' } }, h('button', { class: 'btn ghost', onclick: close }, '关闭'))));
  document.body.append(wrap);
  return { close, wrap };
}

function openAuth(initial = 'login') {
  let tab = initial;
  const user = h('input', { class: 'auth-input', placeholder: '用户名（3–20 位字母/数字/中文）', autocomplete: 'username' });
  const pass = h('input', { class: 'auth-input', type: 'password', placeholder: '密码（至少 6 位）', autocomplete: 'current-password' });
  const nick = h('input', { class: 'auth-input', placeholder: '昵称（可选，默认与用户名相同）' });
  const msg = h('div', { class: 'auth-msg' }, '');
  const submit = h('button', { class: 'btn primary', style: { width: '100%' } }, '登录');
  const tabLogin = h('button', { class: 'tab on' }, '登录');
  const tabReg = h('button', { class: 'tab' }, '注册');
  const tabs = h('div', { class: 'tab-row' }, tabLogin, tabReg);
  const tip = h('div', { class: 'note', style: { marginTop: '10px' } }, '注册后训练数据保存在服务器，换设备登录即可取回。');

  function setTab(t) {
    tab = t;
    tabLogin.classList.toggle('on', t === 'login');
    tabReg.classList.toggle('on', t === 'register');
    nick.style.display = t === 'register' ? 'block' : 'none';
    submit.textContent = t === 'register' ? '注册并登录' : '登录';
    msg.textContent = '';
  }
  tabLogin.addEventListener('click', () => setTab('login'));
  tabReg.addEventListener('click', () => setTab('register'));
  setTab(initial);

  async function doSubmit() {
    msg.textContent = '';
    const u = user.value.trim();
    const pw = pass.value;
    if (!u || !pw) { msg.textContent = '请填写用户名和密码'; return; }
    submit.disabled = true;
    submit.textContent = '请稍候…';
    try {
      const r = tab === 'login' ? await api.login(u, pw) : await api.register(u, pw, nick.value.trim());
      if (!r || !r.token) throw new Error('服务器未返回登录凭证');
      store.patch({ token: r.token, uid: (r.profile && r.profile.uid) || store.state.uid });
      applyServerProfile(r.profile);
      const p = await syncAll();
      if (p) applyServerProfile(p);
      m.close();
      toast(tab === 'login' ? '登录成功，数据已同步' : '注册成功，数据已上传');
      render();
    } catch (e) {
      msg.textContent = e.message || '操作失败';
      submit.disabled = false;
      setTab(tab);
    }
  }
  submit.addEventListener('click', doSubmit);

  const content = h('div', {},
    tabs,
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' } }, user, nick, pass),
    msg, submit, tip);
  const m = modal(tab === 'login' ? '登录 / 注册' : '创建账号', content);
  setTimeout(() => user.focus(), 200);
  return m;
}

function openAvatarPicker() {
  const grid = h('div', { class: 'avatar-grid' },
    ...AVATARS.map((a) => avatarEl(56, a, async () => {
      store.patch({ avatar: a });
      m.close();
      render();
      if (store.state.account) {
        try { await api.updateProfile({ avatar: a }); } catch { toast('头像已保存到本地，联网后同步'); }
      }
      toast('头像已更新');
    })));
  const m = modal('选择头像', h('div', {}, grid,
    h('div', { class: 'note', style: { marginTop: '10px' } }, '登录后头像会保存到账号，换设备自动带回。')));
}

function openNickEdit() {
  const input = h('input', { class: 'auth-input', placeholder: '昵称（最多 12 字）', value: store.state.nick || '', maxlength: '12' });
  const msg = h('div', { class: 'auth-msg' }, '');
  const save = h('button', { class: 'btn primary', style: { width: '100%', marginTop: '10px' } }, '保存');
  const m = modal('修改昵称', h('div', {}, input, msg, save));
  save.addEventListener('click', async () => {
    const v = input.value.trim();
    if (!v) { msg.textContent = '昵称不能为空'; return; }
    store.patch({ nick: v });
    m.close();
    render();
    if (store.state.account) {
      try { await api.updateProfile({ nick: v }); toast('昵称已同步'); }
      catch { toast('已保存到本地，联网后同步'); }
    } else {
      toast('昵称已更新');
    }
  });
}

function renderMine() {
  const logged = !!store.state.account;
  const avatar = currentAvatar();
  const stats = {
    plays: store.state.history.length,
    stars: totalStars(),
    brain: brainIndex(),
  };

  const card = h('div', { class: 'profile-card' },
    avatarEl(72, avatar, openAvatarPicker),
    h('div', { class: 'grow', style: { minWidth: '0' } },
      h('div', { class: 'profile-name' }, store.state.nick || '训练者'),
      h('div', { class: 'profile-sub' }, logged ? `账号：${store.state.account}` : '游客模式（数据仅存在本机）'),
      h('div', { class: 'profile-badge' + (logged ? ' ok' : '') },
        logged ? '☁ 已开启云端同步' : '未登录 · 换设备会丢失进度')),
  );

  const statRow = h('div', { class: 'stat-grid', style: { marginTop: '14px' } },
    h('div', { class: 'stat' }, h('b', {}, String(stats.plays)), h('span', {}, '累计训练')),
    h('div', { class: 'stat' }, h('b', {}, String(stats.stars)), h('span', {}, '累计星星')),
    h('div', { class: 'stat' }, h('b', {}, String(stats.brain)), h('span', {}, '脑力指数')),
    h('div', { class: 'stat' }, h('b', {}, String(store.state.streak.count || 0)), h('span', {}, '连续天数')),
  );

  const actions = logged
    ? h('div', { style: { display: 'flex', gap: '10px', marginTop: '14px' } },
      h('button', { class: 'btn ghost', style: { flex: '1' }, onclick: async () => {
        toast('正在同步…');
        const p = await syncAll();
        render();
        toast(p ? '同步完成' : '同步失败，请检查网络');
      } }, '立即同步'),
      h('button', { class: 'btn ghost', style: { flex: '1', color: 'var(--bad)' }, onclick: async () => {
        if (!confirm('退出登录？本机数据会保留。')) return;
        await api.logout();
        store.patch({ token: null, account: null });
        render();
        toast('已退出登录');
      } }, '退出登录'))
    : h('div', { style: { display: 'flex', gap: '10px', marginTop: '14px' } },
      h('button', { class: 'btn primary', style: { flex: '1' }, onclick: () => openAuth('login') }, '登录'),
      h('button', { class: 'btn ghost', style: { flex: '1' }, onclick: () => openAuth('register') }, '注册账号'));

  const settingsList = h('div', { class: 'list', style: { marginTop: '18px' } },
    h('div', { class: 'item', onclick: () => openNickEdit() },
      h('div', { class: 'grow' }, h('div', { class: 't' }, '昵称'), h('div', { class: 'd' }, store.state.nick || '未设置')),
      h('span', { style: { color: 'var(--txt3)' } }, '›')),
    h('div', { class: 'item', onclick: () => openAvatarPicker() },
      h('div', { class: 'grow' }, h('div', { class: 't' }, '头像'), h('div', { class: 'd' }, '12 款可选，登录后云端保存')),
      h('span', { style: { color: 'var(--txt3)' } }, '›')),
    logged ? h('div', { class: 'item', onclick: async () => {
      try {
        const r = await api.history(30);
        const rows = (r && r.rows) || [];
        const list = rows.length
          ? h('div', { class: 'list' }, ...rows.map((x) => h('div', { class: 'item' },
            h('div', { class: 'grow' },
              h('div', { class: 't' }, `${x.level_id}`),
              h('div', { class: 'd' }, `${new Date(x.created_at).toLocaleString()} · 正确率 ${Math.round(x.accuracy * 100)}%`)),
            h('span', { style: { color: 'var(--gold)' } }, '★'.repeat(x.stars || 0)))))
          : h('div', { class: 'note' }, '还没有云端记录，去练一关吧');
        modal('云端训练记录', list);
      } catch { toast('获取失败，请检查网络'); }
    } }, h('div', { class: 'grow' }, h('div', { class: 't' }, '云端训练记录'), h('div', { class: 'd' }, '查看账号下的历史成绩')), h('span', { style: { color: 'var(--txt3)' } }, '›')) : null,
  );

  return screen(
    header('我的', logged ? '账号与训练数据' : '游客模式'),
    card,
    statRow,
    actions,
    settingsList,
    h('div', { class: 'note', style: { marginTop: '14px' } },
      '登录后，训练成绩、星级、五维评分与连续天数都会保存在服务器；换手机或重装后登录同一账号即可取回。'),
    navBar()
  );
}

/* ---------------- 数据 ---------------- */
function radarCanvas(dims) {
  const size = 240;
  const c = h('canvas');
  c.width = size * 2;
  c.height = size * 2;
  c.style.width = '100%';
  c.style.maxWidth = size + 'px';
  const g = c.getContext('2d');
  g.setTransform(2, 0, 0, 2, 0, 0);
  const cx = size / 2, cy = size / 2 + 4, R = size * 0.34;
  const keys = ['wm', 'inhib', 'flex', 'logic', 'speed'];
  const n = keys.length;
  const ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  for (let ring = 1; ring <= 4; ring++) {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const r = (R * ring) / 4;
      const x = cx + r * Math.cos(ang(i));
      const y = cy + r * Math.sin(ang(i));
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath();
    g.strokeStyle = 'rgba(255,255,255,.07)';
    g.stroke();
  }
  g.beginPath();
  keys.forEach((k, i) => {
    const v = Math.max(4, Math.min(100, dims[k] || 0)) / 100;
    const x = cx + R * v * Math.cos(ang(i));
    const y = cy + R * v * Math.sin(ang(i));
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  });
  g.closePath();
  g.fillStyle = 'rgba(34,211,238,.18)';
  g.strokeStyle = '#22d3ee';
  g.lineWidth = 2;
  g.fill();
  g.stroke();
  keys.forEach((k, i) => {
    const x = cx + R * 1.28 * Math.cos(ang(i));
    const y = cy + R * 1.28 * Math.sin(ang(i));
    g.fillStyle = '#9aa8c4';
    g.font = '600 11px -apple-system,"Microsoft YaHei",sans-serif';
    g.textAlign = Math.abs(Math.cos(ang(i))) < 0.2 ? 'center' : Math.cos(ang(i)) > 0 ? 'left' : 'right';
    g.textBaseline = 'middle';
    g.fillText(DIM_NAMES[k], x, y);
  });
  return c;
}

function renderData() {
  const dims = store.state.dims;
  const hist = store.state.history.slice(0, 12);
  const totalSessions = store.state.history.length;
  const days = store.state.streak.count || 0;

  return screen(
    header('训练数据', '五维脑力与最近记录'),
    h('div', { class: 'radar-box' }, radarCanvas(dims)),
    h('div', { class: 'dim-list' },
      ...Object.keys(DIM_NAMES).map((k) => h('div', { class: 'dim' },
        h('span', { class: 'nm' }, DIM_NAMES[k]),
        h('div', { class: 'bar' }, h('i', { style: { width: Math.min(100, dims[k]) + '%' } })),
        h('span', { class: 'v' }, String(dims[k]))
      ))),
    h('div', { class: 'stat-grid' },
      h('div', { class: 'stat' }, h('b', {}, String(totalSessions)), h('span', {}, '累计训练次数')),
      h('div', { class: 'stat' }, h('b', {}, `${totalStars()}`), h('span', {}, '累计星星')),
      h('div', { class: 'stat' }, h('b', {}, String(days)), h('span', {}, '连续天数')),
      h('div', { class: 'stat' }, h('b', {}, String(brainIndex())), h('span', {}, '脑力指数')),
    ),
    h('div', { class: 'sec' },
      h('div', { class: 'sec-hd' }, h('h3', {}, '最近记录')),
      h('div', { class: 'list' },
        ...(hist.length ? hist.map((r) => {
          const lv = content.byId.get(r.id);
          return h('div', { class: 'item' },
            h('span', { class: 'dot', style: { width: '8px', height: '8px', borderRadius: '50%', background: modeColor(r.mode) } }),
            h('div', { class: 'grow' },
              h('div', { class: 't' }, (lv && lv.title) || r.id),
              h('div', { class: 'd' }, `${DIFF_NAMES[r.difficulty]} · 正确率 ${r.acc}% · ${r.rt}ms`)),
            h('div', { style: { color: 'var(--gold)', fontSize: '12px' } }, '★'.repeat(r.stars))
          );
        }) : [h('div', { class: 'note' }, '还没有训练记录，去练一关吧')])),
    ),
    navBar()
  );
}

/* ---------------- 设置 ---------------- */
function renderSettings() {
  const s = store.state.settings;
  const toggle = (k, label, desc) => h('div', { class: 'item' },
    h('div', { class: 'grow' }, h('div', { class: 't' }, label), h('div', { class: 'd' }, desc)),
    h('div', {
      class: 'switch' + (s[k] ? ' on' : ''),
      onclick: (e) => {
        store.setSetting(k, !s[k]);
        setSound(store.state.settings.sound);
        e.currentTarget.classList.toggle('on');
      },
    })
  );

  return screen(
    header('设置', `内容版本 ${content.version || '-'}`),
    h('div', { class: 'list' },
      toggle('sound', '音效', '按键与判定音'),
      toggle('vibrate', '震动', '答对/答错的触感反馈'),
    ),
    h('div', { class: 'sec' },
      h('div', { class: 'sec-hd' }, h('h3', {}, '关于')),
      h('div', { class: 'note' },
        `客户端 ${CLIENT_VERSION}｜关卡来源：${content.source}｜关卡数：${content.levels.length}\n` +
        '训练建议：每次 10–15 分钟，每周 4–5 次，连续 8 周。\n' +
        '免责声明：本应用是认知训练工具，不是医疗器械，不用于诊断或治疗任何疾病。')
    ),
    h('div', { class: 'sec', style: { display: 'flex', gap: '10px' } },
      h('button', {
        class: 'btn ghost', onclick: () => {
          sheet({
            title: '科学说明',
            bodyHtml: '<p>前额叶相关训练在本作中落地为执行功能三成分：工作记忆、抑制控制、认知灵活性；逻辑训练覆盖演绎、归纳、类比、空间与综合求解。</p>'
              + '<p>训练能明显提升被训练任务的表现，并对同类任务有中等程度的近迁移；但对智力测验、学业成绩等"远迁移"，大规模研究的结论是效应很小。因此我们不承诺"提高智商"。</p>'
              + '<p>建议把它当作每天 10 分钟的大脑体操：稳定、可测量、不焦虑。</p>',
            actions: [],
          });
        },
      }, '科学说明'),
    ),
    h('div', { class: 'sec', style: { display: 'flex', gap: '10px' } },
      h('button', {
        class: 'btn ghost', style: { color: 'var(--bad)' }, onclick: () => {
          if (confirm('确定清空本地训练数据？此操作不可恢复。')) { store.reset(); toast('已清空'); render(); }
        },
      }, '清空本地数据'),
    ),
    navBar()
  );
}

/* ---------------- 启动 ---------------- */
function render() {
  const route = state.route;
  let node;
  if (route.name === 'home') { state.tab = 'train'; node = renderHome(); }
  else if (route.name === 'mode') node = renderMode();
  else if (route.name === 'levels') node = renderLevels();
  else if (route.name === 'prematch') node = renderPrematch();
  else if (route.name === 'result') node = renderResult();
  else if (route.name === 'data') { state.tab = 'data'; node = renderData(); }
  else if (route.name === 'mine') { state.tab = 'mine'; node = renderMine(); }
  else if (route.name === 'settings') { state.tab = 'settings'; node = renderSettings(); }
  else node = renderHome();

  APP.querySelectorAll('.screen').forEach((n) => n.remove());
  APP.append(node);
}

async function boot() {
  const bootBar = document.getElementById('bootBar');
  const bootTip = document.getElementById('bootTip');
  const setBar = (p, tip) => {
    if (bootBar) bootBar.style.width = Math.round(p * 100) + '%';
    if (bootTip && tip) bootTip.textContent = tip;
  };
  try {
    setBar(0.1, '正在装载训练内容…');
    await loadContent(setBar);
    setBar(0.95, '准备就绪');
    api.ensureIdentity().then(() => api.flushPending()).catch(() => {});
    if (store.state.token && store.state.account) {
      api.profile().then((p) => { if (p) applyServerProfile(p); }).catch(() => {});
    }
    setSound(store.state.settings.sound);

    const bootEl = document.getElementById('boot');
    if (bootEl) bootEl.remove();
    render();

    // 调试 / 截图入口
    const qs = new URLSearchParams(location.search);
    if (qs.get('play')) {
      const lv = content.byId.get(qs.get('play'));
      if (lv) openLevel(lv);
      if (qs.get('auto') === '1') setTimeout(() => startGame(lv), 300);
    } else if (qs.get('screen')) {
      const scr = qs.get('screen');
      if (scr === 'levels') setRoute({ name: 'levels', mode: qs.get('mode') || 'pfc', diff: qs.get('diff') || 'entry' });
      else if (scr === 'mode') setRoute({ name: 'mode', mode: qs.get('mode') || 'pfc' });
      else if (scr === 'data') setRoute({ name: 'data' });
      else if (scr === 'settings') setRoute({ name: 'settings' });
      else if (scr === 'mine') setRoute({ name: 'mine' });
      else if (scr === 'result') {
        const lv = content.byId.get(qs.get('play') || 'pfc-nback-entry-01') || content.levels[0];
        state.result = {
          level: lv,
          result: { accuracy: 0.93, rtMedian: 640, trials: 20, correct: 18, metrics: { dPrime: 2.4 }, usedSec: 60 },
        };
        setRoute({ name: 'result', level: lv, result: state.result.result, stars: 3, delta: 2 });
      }
    }

    if (!store.state.seenIntro) {
      store.state.seenIntro = true;
      store.save();
      setTimeout(() => sheet({
        title: '欢迎来到脑力双轨',
      bodyHtml: '<p>这里有两条训练线：<b>前额叶训练</b>（工作记忆 / 抑制控制 / 认知灵活）和 <b>逻辑能力训练</b>（演绎 / 归纳 / 类比 / 空间 / 综合）。</p>'
        + '<p>每关 1–2 分钟，难度分入门、提高、挑战；系统会根据你的表现持续调整。</p>'
        + '<p>说明：本应用是训练与测量工具，不是医疗器械，不能替代诊断或治疗。请勿在驾驶等需要专注的场景使用。</p>',
        actions: [],
      }), 400);
    }

    if ('serviceWorker' in navigator && !IS_NATIVE_APP) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  } catch (e) {
    setBar(1, '加载失败：' + e.message);
    console.error(e);
    APP.innerHTML = `<div class="screen"><div class="note" style="margin-top:40px">内容加载失败：${e.message}<br><br>请检查网络后刷新，或联系管理员。</div></div>`;
  }
}

window.addEventListener('error', (e) => { console.error('[app error]', e.message); });

boot();
