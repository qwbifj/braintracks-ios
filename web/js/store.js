// 本地状态：进度、星级、雷达、设置、离线待同步成绩
const KEY = 'bt.v1';

const DIMS = ['wm', 'inhib', 'flex', 'logic', 'speed'];

function defaults() {
  return {
    v: 1,
    uid: null,
    token: null,
    nick: '',
    createdAt: Date.now(),
    levels: {},
    dims: { wm: 50, inhib: 50, flex: 50, logic: 50, speed: 50 },
    streak: { count: 0, last: '' },
    history: [],
    settings: { sound: true, vibrate: true, reduceMotion: false },
    daily: { date: '', levels: [], done: [] },
    pending: [],
    seenIntro: false,
  };
}

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw);
    return Object.assign(defaults(), parsed, {
      settings: Object.assign(defaults().settings, parsed.settings || {}),
      dims: Object.assign(defaults().dims, parsed.dims || {}),
      streak: Object.assign(defaults().streak, parsed.streak || {}),
      daily: Object.assign(defaults().daily, parsed.daily || {}),
    });
  } catch {
    return defaults();
  }
}

export const store = {
  state: read(),
  _subs: [],
  subscribe(fn) { this._subs.push(fn); return () => { this._subs = this._subs.filter((f) => f !== fn); }; },
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch {}
    this._subs.forEach((fn) => fn(this.state));
  },
  patch(obj) { Object.assign(this.state, obj); this.save(); },
  setSetting(k, v) { this.state.settings[k] = v; this.save(); },
  levelRecord(id) { return this.state.levels[id]; },
  setLevelRecord(id, rec) { this.state.levels[id] = rec; this.save(); },
  today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },
  reset() {
    const keep = { uid: this.state.uid, token: this.state.token };
    this.state = defaults();
    Object.assign(this.state, keep);
    this.save();
  },
};

export { DIMS };
