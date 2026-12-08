// 与服务端通信；断网时降级为本地模式并把成绩排队
import { store } from './store.js';

const TIMEOUT = 9000;

// 打包成安卓 App 时页面来自本地虚拟域，需要显式指向服务端
export const API_BASE = (() => {
  if (typeof window !== 'undefined' && window.__BT_API_BASE__) return window.__BT_API_BASE__;
  if (typeof location === 'undefined') return '';
  if (location.protocol === 'file:' || location.hostname === 'appassets.local') return 'http://211.101.233.9:8090';
  return '';
})();

export function apiUrl(path) {
  if (/^https?:\/\//.test(path)) return path;
  return API_BASE + path;
}

async function req(path, { method = 'GET', body, headers = {}, timeout = TIMEOUT } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(apiUrl(path), {
      method,
      headers: Object.assign(
        { 'content-type': 'application/json' },
        store.state.token ? { authorization: 'Bearer ' + store.state.token } : {},
        headers
      ),
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
      cache: 'no-store',
    });
    if (res.status === 304) return { notModified: true };
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
    if (!res.ok) {
      const err = new Error((data && data.error) || 'HTTP ' + res.status);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  online: true,

  async ensureIdentity() {
    if (store.state.token) return store.state.token;
    try {
      const r = await req('/api/v1/auth/guest', { method: 'POST', body: { nick: store.state.nick || undefined } });
      store.patch({ uid: r.uid, token: r.token, nick: r.nick || store.state.nick });
      return r.token;
    } catch (e) {
      this.online = false;
      // 离线也有本地身份，保证可玩
      if (!store.state.uid) store.patch({ uid: 'local-' + Math.random().toString(36).slice(2, 10) });
      return null;
    }
  },

  async manifest(knownVersion) {
    return req('/api/v1/content/manifest', {
      headers: knownVersion ? { 'if-none-match': knownVersion } : {},
    });
  },

  async rawText(url) {
    const res = await fetch(apiUrl(url), { cache: 'no-cache' });
    if (!res.ok) throw new Error('pack HTTP ' + res.status);
    return res.text();
  },

  async startSession(level) {
    return req('/api/v1/session/start', {
      method: 'POST',
      body: { levelId: level.id, mode: level.mode, game: level.game, difficulty: level.difficulty },
    });
  },

  async finishSession(payload) {
    return req('/api/v1/session/finish', { method: 'POST', body: payload });
  },

  queueResult(payload) {
    store.state.pending.push({ ...payload, queuedAt: Date.now() });
    if (store.state.pending.length > 100) store.state.pending.shift();
    store.save();
  },

  async flushPending() {
    if (!store.state.pending.length) return { flushed: 0 };
    const list = store.state.pending.slice();
    const keep = [];
    let flushed = 0;
    for (const item of list) {
      try {
        await req('/api/v1/session/finish', { method: 'POST', body: item, timeout: 6000 });
        flushed++;
      } catch (e) {
        if (e.status && e.status >= 400 && e.status < 500) { flushed++; continue; } // 明确被拒的不再重试
        keep.push(item);
      }
    }
    store.state.pending = keep;
    store.save();
    return { flushed };
  },

  async profile() {
    return req('/api/v1/profile');
  },

  async register(username, password, nick) {
    return req('/api/v1/auth/register', { method: 'POST', body: { username, password, nick } });
  },

  async login(username, password) {
    return req('/api/v1/auth/login', { method: 'POST', body: { username, password } });
  },

  async logout() {
    try { await req('/api/v1/auth/logout', { method: 'POST', body: {} }); } catch {}
  },

  async updateProfile(patch) {
    return req('/api/v1/profile', { method: 'PATCH', body: patch });
  },

  async history(limit = 30) {
    return req('/api/v1/history?limit=' + limit);
  },

  async progress(levels) {
    return req('/api/v1/progress', { method: 'POST', body: { levels } });
  },

  async leaderboard(scope = 'week') {
    return req('/api/v1/leaderboard?scope=' + scope);
  },
};
