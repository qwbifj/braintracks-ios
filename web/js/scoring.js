// 评分、星级、脑力五维
import { clamp } from './rng.js';
import { store } from './store.js';

export const GAME_DIMS = {
  nback: ['wm'],
  wmshelf: ['wm'],
  gonogo: ['inhib'],
  stroop: ['inhib'],
  switching: ['flex'],
  numbers: ['flex'],
  series: ['logic'],
  matrix: ['logic'],
  syllogism: ['logic'],
  analogy: ['logic'],
  spatial: ['logic'],
  puzzle: ['logic'],
};

export const DIM_NAMES = { wm: '工作记忆', inhib: '抑制控制', flex: '认知灵活', logic: '逻辑推理', speed: '加工速度' };
export const MODE_NAMES = { pfc: '前额叶训练', logic: '逻辑能力训练' };
export const DIFF_NAMES = { entry: '入门', improve: '提高', challenge: '挑战' };

export function ruleMet(rule, result) {
  if (!rule) return true;
  for (const key of Object.keys(rule)) {
    const v = rule[key];
    switch (key) {
      case 'accuracy':
        if ((result.accuracy ?? 0) < v) return false;
        break;
      case 'timeUsedSec':
        if ((result.usedSec ?? 0) > v) return false;
        break;
      case 'rtMedianMs':
        if ((result.rtMedian ?? 1e9) > v) return false;
        break;
      default: {
        const got = result.metrics ? result.metrics[key] : undefined;
        if (got === undefined || got === null) return false;
        // 反应时/代价类指标是“越小越好”，其余是“越大越好”
        if (/Ms$|cost$/i.test(key)) { if (got > v) return false; }
        else if (got < v) return false;
      }
    }
  }
  return true;
}

export function computeStars(level, result) {
  const acc = result.accuracy ?? 0;
  const two = (level.starRules && level.starRules.two) ?? 0.8;
  const three = (level.starRules && level.starRules.three) || { accuracy: 0.9 };
  let stars = 1;
  if (acc >= two) stars = 2;
  if (acc >= (three.accuracy ?? 0.9) && ruleMet(three, result)) stars = 3;
  return stars;
}

export function performanceScore(result) {
  const acc = clamp(((result.accuracy ?? 0) - 0.4) / 0.55, 0, 1);
  const rt = result.rtMedian ?? 1200;
  const speed = clamp((1200 - rt) / 1200, 0, 1);
  return clamp(acc * 82 + speed * 13 + 5, 0, 100);
}

export function updateDims(game, result) {
  const perf = performanceScore(result);
  const dims = GAME_DIMS[game] || ['logic'];
  for (const d of dims) {
    store.state.dims[d] = Math.round(store.state.dims[d] * 0.7 + perf * 0.3);
  }
  store.state.dims.speed = Math.round(store.state.dims.speed * 0.75 + perf * 0.25);
  store.save();
}

export function brainIndex() {
  const d = store.state.dims;
  const keys = ['wm', 'inhib', 'flex', 'logic'];
  return Math.round(keys.reduce((s, k) => s + d[k], 0) / keys.length);
}

export function levelScore(level, result) {
  const diffBonus = { entry: 0, improve: 80, challenge: 180 }[level.difficulty] || 0;
  const speed = (result.rtMedian > 0) ? clamp((2000 - result.rtMedian) / 2000, 0, 1) * 150 : 0;
  return Math.round((result.accuracy ?? 0) * 500 + speed + diffBonus + (level.starRules ? 0 : 0));
}

export function recordResult(level, result, stars) {
  const id = level.id;
  const prev = store.state.levels[id] || { stars: 0, best: 0, plays: 0 };
  const score = levelScore(level, result);
  store.state.levels[id] = {
    stars: Math.max(prev.stars, stars),
    best: Math.max(prev.best, score),
    plays: prev.plays + 1,
    acc: result.accuracy,
    rt: Math.round(result.rtMedian || 0),
    ts: Date.now(),
  };
  store.state.history.unshift({
    ts: Date.now(),
    id,
    mode: level.mode,
    game: level.game,
    difficulty: level.difficulty,
    stars,
    acc: Math.round((result.accuracy || 0) * 100),
    rt: Math.round(result.rtMedian || 0),
    score,
  });
  store.state.history = store.state.history.slice(0, 200);
  store.save();
  const today = store.today();
  if (store.state.daily.date !== today) store.state.daily = { date: today, levels: [], done: [] };
  if (!store.state.daily.done.includes(id)) store.state.daily.done.push(id);
  if (store.state.streak.last !== today) {
    const y = new Date(Date.now() - 86400000);
    const ystr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
    store.state.streak.count = store.state.streak.last === ystr ? store.state.streak.count + 1 : 1;
    store.state.streak.last = today;
  }
  store.save();
  return score;
}
