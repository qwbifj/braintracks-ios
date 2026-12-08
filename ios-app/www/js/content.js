// 内容包加载：manifest → 包（校验 sha256）→ 本地缓存 → 内置兜底
import { api } from './api.js';
import { sha256Hex } from './sha256.js';

const CACHE_KEY = 'bt.pack.v1';
const BUILTIN = 'content/builtin.json';

export const content = {
  version: '',
  levels: [],
  byId: new Map(),
  byMode: { pfc: [], logic: [] },
  source: 'none',
  builtinVersion: '',
};

function validatePack(pack) {
  if (!pack || !Array.isArray(pack.levels) || !pack.levels.length) throw new Error('内容包无关卡');
  const ids = new Set();
  for (const lv of pack.levels) {
    if (!lv.id || !lv.mode || !lv.game || !lv.difficulty) throw new Error('关卡字段缺失: ' + JSON.stringify(lv).slice(0, 80));
    if (ids.has(lv.id)) throw new Error('关卡 ID 重复: ' + lv.id);
    if (!['pfc', 'logic'].includes(lv.mode)) throw new Error('mode 非法: ' + lv.mode);
    if (!['entry', 'improve', 'challenge'].includes(lv.difficulty)) throw new Error('难度非法: ' + lv.difficulty);
    if (typeof lv.params !== 'object' || lv.params === null) throw new Error('params 非法: ' + lv.id);
    ids.add(lv.id);
  }
  return true;
}

function index(levels) {
  const byId = new Map();
  const byMode = { pfc: [], logic: [] };
  for (const lv of levels) {
    byId.set(lv.id, lv);
    byMode[lv.mode].push(lv);
  }
  const order = { entry: 0, improve: 1, challenge: 2 };
  for (const m of Object.keys(byMode)) {
    byMode[m].sort((a, b) => order[a.difficulty] - order[b.difficulty] || (a.chapter || 1) - (b.chapter || 1) || (a.index || 0) - (b.index || 0));
  }
  return { byId, byMode };
}

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj.levels || !obj.levels.length) return null;
    validatePack(obj);
    return obj;
  } catch { return null; }
}

function writeCache(pack) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(pack)); } catch {}
}

export async function loadContent(onStage = () => {}) {
  const cached = readCache();

  // 1) 先尝试网络更新
  try {
    onStage(0.15, '检查内容更新…');
    const m = await api.manifest(cached ? cached.version : '');
    if (m && m.notModified && cached) {
      Object.assign(content, { version: cached.version, levels: cached.levels, source: 'cache' }, index(cached.levels));
      onStage(0.9, '内容已是最新');
      return content;
    }
    if (m && m.contentVersion && (!cached || m.contentVersion !== cached.version)) {
      onStage(0.3, '下载最新关卡…');
      const levels = [];
      const packs = m.packs || [];
      for (let i = 0; i < packs.length; i++) {
        const p = packs[i];
        const text = await api.rawText(p.url);
        if (p.sha256) {
          const got = sha256Hex(text);
          if (got !== p.sha256) throw new Error('内容包校验失败: ' + p.id);
        }
        const pack = JSON.parse(text);
        validatePack(pack);
        levels.push(...pack.levels);
        onStage(0.3 + 0.5 * ((i + 1) / Math.max(1, packs.length)), '校验关卡…');
      }
      const combined = { version: m.contentVersion, levels };
      validatePack(combined);
      writeCache(combined);
      Object.assign(content, { version: combined.version, levels, source: 'network' }, index(levels));
      return content;
    }
    if (m && m.contentVersion && cached) {
      onStage(0.9, '内容已是最新');
      Object.assign(content, { version: cached.version, levels: cached.levels, source: 'cache' }, index(cached.levels));
      return content;
    }
  } catch (e) {
    console.warn('[content] 网络内容不可用，使用本地副本：', e.message);
  }

  // 2) 本地缓存
  if (cached) {
    Object.assign(content, { version: cached.version, levels: cached.levels, source: 'cache' }, index(cached.levels));
    onStage(0.9, '使用本地关卡');
    return content;
  }

  // 3) 内置兜底包
  try {
    const text = await api.rawText(BUILTIN);
    const pack = JSON.parse(text);
    validatePack(pack);
    writeCache(pack);
    Object.assign(content, { version: pack.version, builtinVersion: pack.version, levels: pack.levels, source: 'builtin' }, index(pack.levels));
    onStage(0.95, '使用内置关卡');
    return content;
  } catch (e) {
    throw new Error('关卡内容加载失败：' + e.message);
  }
}

export function levelsOf(mode, difficulty) {
  return content.byMode[mode].filter((l) => l.difficulty === difficulty);
}

export function chaptersOf(mode, difficulty) {
  const list = levelsOf(mode, difficulty);
  const map = new Map();
  for (const lv of list) {
    const c = lv.chapter || 1;
    if (!map.has(c)) map.set(c, []);
    map.get(c).push(lv);
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]);
}
