// 生成 198 关内容包：content/levels/*.json + web/content/builtin.json
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = process.env.CONTENT_VERSION || '2026.12.08.1';

const PFC_GAMES = ['nback', 'numbers', 'gonogo', 'stroop', 'switching', 'wmshelf'];
const LOGIC_GAMES = ['series', 'matrix', 'syllogism', 'analogy', 'spatial', 'puzzle'];

const NAMES = {
  nback: '回声矩阵', numbers: '数字矩阵', gonogo: '冲动刹车', stroop: '色彩冲突', switching: '规则换挡', wmshelf: '记忆货架',
  series: '数列规律', matrix: '矩阵推理', syllogism: '命题逻辑', analogy: '类比推理', spatial: '空间推理', puzzle: '综合谜题',
};

const GOALS = {
  'nback-entry': '判断位置是否与 N 步之前相同',
  'numbers-entry': '乱序数字按 1→N 依次点击，越快越准',
  'numbers-improve': '更大矩阵/环形/蜂窝排布，仍按 1→N 点击',
  'numbers-challenge': '正反交替与红黑双色交替，极限搜索',
  'nback-improve': '位置与字母双通道，判断 N 步前是否相同',
  'nback-challenge': '双通道 3-back，含 N±1 诱惑项',
  'gonogo-entry': '看到“点”立刻点，看到“停”别点',
  'gonogo-improve': '加入停止信号，随时准备刹车',
  'gonogo-challenge': '规则会反转，连续两次反转也要跟住',
  'stroop-entry': '按字的颜色作答，忽略字义',
  'stroop-improve': '四色四选一，冲突试次更多',
  'stroop-challenge': '规则随机切换 + 侧翼干扰',
  'switching-entry': '按提示维度分类，规则变化较少',
  'switching-improve': '切换更频繁，准备时间更短',
  'switching-challenge': '三个维度轮换，切换率 50%',
  'wmshelf-entry': '按出现顺序复现物品',
  'wmshelf-improve': '中途会换货，按换过的内容复现',
  'wmshelf-challenge': '倒序复现 + 算术干扰',
  'series-entry': '找出单一规律，补全数列',
  'series-improve': '两条规律交替，补全数列',
  'series-challenge': '复合/递推规律，补全两个空位',
  'matrix-entry': '按一条规则补全九宫格',
  'matrix-improve': '两条规则叠加，补全九宫格',
  'matrix-challenge': '三条规则叠加，排除近似干扰',
  'syllogism-entry': '判断哪项结论必然成立',
  'syllogism-improve': '含否定与量词的前提推理',
  'syllogism-challenge': '真假话推理，只有一人说真话',
  'analogy-entry': '找出两对词之间的同一种关系',
  'analogy-improve': '抽象关系与同域干扰',
  'analogy-challenge': '嵌套类比，关系需自行识别',
  'spatial-entry': '旋转、镜像与图形序列',
  'spatial-improve': '加入立方体展开图推理',
  'spatial-challenge': '多步旋转、镜像与展开图混合',
  'puzzle-entry': '拉丁方阵与天平换算',
  'puzzle-improve': '加入三人多属性线索题',
  'puzzle-challenge': '更大规模的约束求解',
};

function seedOf(id) {
  const buf = createHash('sha256').update(id).digest();
  return buf.readUInt32BE(0);
}

function clampInt(v) { return Math.max(1, Math.round(v)); }

const PFC_PARAMS = {
  nback: {
    entry: (i) => ({ n: 1, channels: ['position'], cols: 3, rows: 3, isi: clampInt(3000 - (i - 1) * 80), stimulusMs: 700, trials: 20, matchRate: 0.3 }),
    improve: (i) => ({ n: 2, channels: ['position', 'letter'], cols: 4, rows: 3, isi: clampInt(2500 - (i - 1) * 60), stimulusMs: 600, trials: 24, matchRate: 0.33 }),
    challenge: (i) => ({ n: 3, channels: ['position', 'letter'], cols: 4, rows: 4, isi: clampInt(2000 - (i - 1) * 50), stimulusMs: 500, trials: 30, matchRate: 0.36 }),
  },
  numbers: {
    entry: (i) => {
      const table = [
        { count: 12, layout: 'grid', cols: 4, rows: 3, rule: 'asc', timeLimit: 70 },
        { count: 16, layout: 'grid', cols: 4, rows: 4, rule: 'asc', timeLimit: 70 },
        { count: 16, layout: 'ring', rule: 'asc', timeLimit: 75 },
        { count: 20, layout: 'grid', cols: 5, rows: 4, rule: 'asc', timeLimit: 80 },
        { count: 16, layout: 'hex', rule: 'asc', timeLimit: 75 },
        { count: 20, layout: 'scatter', rule: 'asc', timeLimit: 85 },
      ];
      return { ...table[i - 1], showNext: true, hideTapped: true };
    },
    improve: (i) => {
      const table = [
        { count: 25, layout: 'grid', cols: 5, rows: 5, rule: 'asc', timeLimit: 80 },
        { count: 25, layout: 'grid', cols: 5, rows: 5, rule: 'asc', timeLimit: 75 },
        { count: 20, layout: 'ring', rule: 'asc', timeLimit: 75 },
        { count: 25, layout: 'hex', rule: 'asc', timeLimit: 85 },
        { count: 24, layout: 'scatter', rule: 'asc', timeLimit: 95 },
        { count: 25, layout: 'grid', cols: 5, rows: 5, rule: 'alt', timeLimit: 150 },
      ];
      return { ...table[i - 1], showNext: false, hideTapped: true };
    },
    challenge: (i) => {
      const table = [
        { count: 36, layout: 'grid', cols: 6, rows: 6, rule: 'asc', timeLimit: 110 },
        { count: 30, layout: 'hex', rule: 'asc', timeLimit: 105 },
        { count: 25, layout: 'ring', rule: 'asc', timeLimit: 90 },
        { count: 24, layout: 'scatter', rule: 'asc', timeLimit: 105 },
        { count: 16, layout: 'grid', cols: 4, rows: 4, rule: 'dual', timeLimit: 90 },
        { count: 20, layout: 'scatter', rule: 'dual', timeLimit: 110 },
      ];
      return { ...table[i - 1], showNext: false, hideTapped: true };
    },
  },
  gonogo: {
    entry: (i) => ({ trials: 40, goRatio: 0.75, stimulusMs: clampInt(900 - (i - 1) * 20), stopSignal: false, ruleReversals: 0 }),
    improve: (i) => ({ trials: 56, goRatio: 0.75, stimulusMs: clampInt(700 - (i - 1) * 15), stopSignal: true, stopRate: 0.25, ssdStartMs: 250, ssdStepMs: 50, ruleReversals: 1 }),
    challenge: (i) => ({ trials: 72, goRatio: 0.7, stimulusMs: clampInt(550 - (i - 1) * 10), stopSignal: true, stopRate: 0.3, ssdStartMs: 200, ssdStepMs: 50, ruleReversals: 2 }),
  },
  stroop: {
    entry: (i) => ({ trials: 32, colors: 3, options: 2, responseMs: 1500, congruentRatio: 0.5 }),
    improve: (i) => ({ trials: 48, colors: 4, options: 4, responseMs: clampInt(1200 - (i - 1) * 20), congruentRatio: 0.3 }),
    challenge: (i) => ({ trials: 64, colors: 5, options: 4, responseMs: clampInt(900 - (i - 1) * 15), congruentRatio: 0.3, flanker: true, ruleSwitch: true }),
  },
  switching: {
    entry: (i) => ({ trials: 40, rules: 2, switchRate: 0.2, cueLeadMs: 800 }),
    improve: (i) => ({ trials: 48, rules: 2, switchRate: 0.35, cueLeadMs: clampInt(500 - (i - 1) * 20) }),
    challenge: (i) => ({ trials: 60, rules: 3, switchRate: 0.5, cueLeadMs: 200 }),
  },
  wmshelf: {
    entry: (i) => ({ span: 4, presentMs: 900, updates: 0, reverse: false, interference: false }),
    improve: (i) => ({ span: 6, presentMs: clampInt(800 - (i - 1) * 15), updates: 1, reverse: false, interference: false }),
    challenge: (i) => ({ span: 7, presentMs: clampInt(650 - (i - 1) * 10), updates: 2, reverse: true, interference: true }),
  },
};

const PFC_STARS = {
  numbers: { two: 0.8, three: { accuracy: 0.95, completionMs: 40000 } },
  nback: { two: 0.72, three: { accuracy: 0.9, dPrime: 1.8 } },
  gonogo: { two: 0.78, three: { accuracy: 0.9, goRtMs: 700 } },
  stroop: { two: 0.72, three: { accuracy: 0.9, interferenceMs: 160 } },
  switching: { two: 0.72, three: { accuracy: 0.9, switchCostMs: 220 } },
  wmshelf: { two: 0.5, three: { accuracy: 0.85 } },
};

const LOGIC_PARAMS = {
  series: { entry: () => ({ questions: 8, ruleDepth: 1, blanks: 1, perQuestionMs: 25000 }), improve: () => ({ questions: 10, ruleDepth: 2, blanks: 1, perQuestionMs: 22000 }), challenge: () => ({ questions: 12, ruleDepth: 3, blanks: 2, perQuestionMs: 18000 }) },
  matrix: { entry: () => ({ questions: 8, rules: 1, options: 6, perQuestionMs: 28000 }), improve: () => ({ questions: 10, rules: 2, options: 8, perQuestionMs: 24000 }), challenge: () => ({ questions: 12, rules: 3, options: 8, perQuestionMs: 20000 }) },
  syllogism: { entry: () => ({ questions: 8, ruleDepth: 1, perQuestionMs: 22000 }), improve: () => ({ questions: 10, ruleDepth: 2, perQuestionMs: 20000 }), challenge: () => ({ questions: 12, ruleDepth: 3, perQuestionMs: 18000 }) },
  analogy: { entry: () => ({ questions: 8, ruleDepth: 1, perQuestionMs: 20000 }), improve: () => ({ questions: 10, ruleDepth: 2, perQuestionMs: 18000 }), challenge: () => ({ questions: 12, ruleDepth: 3, perQuestionMs: 16000 }) },
  spatial: { entry: () => ({ questions: 8, ruleDepth: 1, perQuestionMs: 24000 }), improve: () => ({ questions: 10, ruleDepth: 2, perQuestionMs: 22000 }), challenge: () => ({ questions: 12, ruleDepth: 3, perQuestionMs: 20000 }) },
  puzzle: { entry: () => ({ questions: 8, ruleDepth: 1, size: 3, perQuestionMs: 28000 }), improve: () => ({ questions: 10, ruleDepth: 2, size: 4, perQuestionMs: 26000 }), challenge: () => ({ questions: 12, ruleDepth: 3, size: 4, perQuestionMs: 24000 }) },
};

const PFC_TIME = { entry: 110, improve: 130, challenge: 150 };
const LOGIC_TIME = { entry: 220, improve: 240, challenge: 240 };
const LOGIC_STARS = { entry: { two: 0.7, three: { accuracy: 0.9, timeUsedSec: 170 } }, improve: { two: 0.75, three: { accuracy: 0.9, timeUsedSec: 190 } }, challenge: { two: 0.78, three: { accuracy: 0.9, timeUsedSec: 210 } } };

const DIFFS = ['entry', 'improve', 'challenge'];
const levels = [];

PFC_GAMES.forEach((game, gi) => {
  DIFFS.forEach((diff) => {
    for (let i = 1; i <= 6; i++) {
      const id = `pfc-${game}-${diff}-${String(i).padStart(2, '0')}`;
      const params = PFC_PARAMS[game][diff](i);
      let starRules = JSON.parse(JSON.stringify(PFC_STARS[game]));
      if (game === 'numbers') {
        const factor = params.rule === 'dual' ? 2.6 : diff === 'entry' ? 2.2 : diff === 'improve' ? 2.0 : 1.8;
        starRules = {
          two: 0.8,
          three: { accuracy: 0.95, completionMs: Math.round(params.count * factor * 1000) },
        };
      }
      levels.push({
        id,
        mode: 'pfc',
        game,
        difficulty: diff,
        chapter: gi + 1,
        index: i,
        title: `${NAMES[game]} · ${diff === 'entry' ? '入门' : diff === 'improve' ? '提高' : '挑战'} ${i}`,
        goal: GOALS[`${game}-${diff}`],
        timeLimit: game === 'numbers' ? params.timeLimit : PFC_TIME[diff],
        seed: seedOf(id),
        params,
        starRules,
      });
    }
  });
});

LOGIC_GAMES.forEach((game, gi) => {
  DIFFS.forEach((diff) => {
    for (let i = 1; i <= 6; i++) {
      const id = `logic-${game}-${diff}-${String(i).padStart(2, '0')}`;
      const params = LOGIC_PARAMS[game][diff](i);
      levels.push({
        id,
        mode: 'logic',
        game,
        difficulty: diff,
        chapter: gi + 1,
        index: i,
        title: `${NAMES[game]} · ${diff === 'entry' ? '入门' : diff === 'improve' ? '提高' : '挑战'} ${i}`,
        goal: GOALS[`${game}-${diff}`],
        timeLimit: LOGIC_TIME[diff],
        seed: seedOf(id),
        params,
        starRules: JSON.parse(JSON.stringify(LOGIC_STARS[diff])),
      });
    }
  });
});

// 校验
const ids = new Set();
const byGame = {};
for (const lv of levels) {
  if (ids.has(lv.id)) throw new Error('重复 ID ' + lv.id);
  ids.add(lv.id);
  if (!/^(pfc|logic)-[a-z0-9]+-(entry|improve|challenge)-\d{2}$/.test(lv.id)) throw new Error('ID 格式错误 ' + lv.id);
  byGame[lv.game] = (byGame[lv.game] || 0) + 1;
  if (lv.timeLimit < 30 || lv.timeLimit > 300) throw new Error('时限越界 ' + lv.id);
  if (lv.starRules.two >= 1 || lv.starRules.two <= 0) throw new Error('两星阈值非法 ' + lv.id);
}

const pfcLevels = levels.filter((l) => l.mode === 'pfc');
const logicLevels = levels.filter((l) => l.mode === 'logic');

const packs = [
  { id: 'pfc-core', version: VERSION, mode: 'pfc', name: '前额叶训练关卡包', levels: pfcLevels },
  { id: 'logic-core', version: VERSION, mode: 'logic', name: '逻辑训练关卡包', levels: logicLevels },
];

const dir = join(ROOT, 'content', 'levels');
mkdirSync(dir, { recursive: true });
mkdirSync(join(ROOT, 'web', 'content'), { recursive: true });

for (const p of packs) {
  const text = JSON.stringify(p, null, 0);
  writeFileSync(join(dir, `${p.id}.json`), text, 'utf8');
}

const builtin = { version: VERSION, levels };
const builtinText = JSON.stringify(builtin);
writeFileSync(join(ROOT, 'web', 'content', 'builtin.json'), builtinText, 'utf8');

console.log(`内容版本 ${VERSION}`);
console.log(`总关卡 ${levels.length}（前额叶 ${pfcLevels.length} / 逻辑 ${logicLevels.length}）`);
console.log('各玩法关卡数：', JSON.stringify(byGame));
console.log(`builtin.json ${(Buffer.byteLength(builtinText) / 1024).toFixed(1)} KB`);
