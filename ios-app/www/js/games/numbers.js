// 数字矩阵（舒尔特方格）：乱序数字，按规则顺序点击
import { h } from '../ui.js';
import { clear, countdown, createStage } from './base.js';
import { makeLayout } from './layouts.js';
import { median } from '../rng.js';

export const meta = {
  id: 'numbers',
  mode: 'pfc',
  name: '数字矩阵',
  short: 'Schulte',
  glyph: '⓵',
  tagline: '乱序数字里，按规则一路点下去',
  dims: ['flex'],
  howTo: [
    '屏幕上是打乱的数字，按规则依次点击：正序 1→N。',
    '提高/挑战档会出现正反交替（1→N→1）或双色交替（红1→黑1→红2→黑2）。',
    '点错会闪红并计入错误；越快越准，星级越高。',
  ],
};

const RED = '#f87171';
const LIGHT = '#e5e7eb';

export function create(host, ctx) {
  const { level, rng, hud, finish } = ctx;
  const p = level.params || {};
  const count = p.count || 16;
  const rule = p.rule || 'asc';
  const timeLimit = p.timeLimit || level.timeLimit || 90;
  const showNext = p.showNext !== false;
  const hideTapped = p.hideTapped !== false;

  const cells = makeLayout(p.layout || 'grid', count, {
    cols: p.cols, rows: p.rows, rng,
  });

  // 数字分配
  const nums = [];
  if (rule === 'dual') {
    const half = Math.floor(count / 2);
    for (let i = 1; i <= half; i++) { nums.push({ v: i, color: 'red' }); nums.push({ v: i, color: 'dark' }); }
  } else {
    for (let i = 1; i <= count; i++) nums.push({ v: i, color: null });
  }
  const shuffled = rng.shuffle(nums);
  const items = cells.map((c, i) => ({ ...c, ...shuffled[i], done: false, wrongAt: 0 }));

  // 目标序列
  let sequence = [];
  if (rule === 'asc') {
    sequence = Array.from({ length: count }, (_, i) => ({ v: i + 1, color: null }));
  } else if (rule === 'alt') {
    for (let i = 1; i <= count; i++) sequence.push({ v: i, color: null });
    for (let i = count - 1; i >= 1; i--) sequence.push({ v: i, color: null });
  } else if (rule === 'dual') {
    const half = Math.floor(count / 2);
    for (let i = 1; i <= half; i++) { sequence.push({ v: i, color: 'red' }); sequence.push({ v: i, color: 'dark' }); }
  }

  const startAll = performance.now();
  host.innerHTML = '';
  const stage = createStage(host, { square: true });
  const { canvas, ctx: g } = stage;

  let pointer = 0;
  let errors = 0;
  let alive = true;
  let started = 0;
  let deadline = 0;
  let finished = false;
  const taps = [];

  function targetNow() { return sequence[pointer] || null; }

  function cellRect(c, s) {
    return { x: c.x * s, y: c.y * s, w: c.w * s, h: c.h * s };
  }

  function drawShape(g2, c, s, fill, stroke) {
    const r = cellRect(c, s);
    g2.beginPath();
    if (c.shape === 'circle') {
      g2.arc(r.x + r.w / 2, r.y + r.h / 2, r.w / 2 - 1, 0, Math.PI * 2);
    } else if (c.shape === 'hex') {
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      const rad = r.w / 2 - 1;
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = cx + rad * Math.cos(a);
        const py = cy + rad * Math.sin(a);
        i ? g2.lineTo(px, py) : g2.moveTo(px, py);
      }
      g2.closePath();
    } else if (g2.roundRect) {
      g2.roundRect(r.x, r.y, r.w, r.h, Math.min(r.w, r.h) * 0.18);
    } else {
      g2.rect(r.x, r.y, r.w, r.h);
    }
    if (fill) { g2.fillStyle = fill; g2.fill(); }
    if (stroke) { g2.strokeStyle = stroke; g2.lineWidth = 1.4; g2.stroke(); }
  }

  function render() {
    const s = stage.size;
    clear(g, s);
    const now = performance.now();
    const tgt = targetNow();
    for (const c of items) {
      const isTapped = c.done;
      const isWrong = c.wrongAt && now - c.wrongAt < 300;
      let fill = '#16223a';
      let stroke = 'rgba(255,255,255,.12)';
      if (isWrong) { fill = 'rgba(248,113,113,.55)'; stroke = '#f87171'; }
      else if (isTapped && hideTapped) { fill = 'rgba(22,34,58,.35)'; stroke = 'rgba(255,255,255,.05)'; }
      else if (isTapped) { fill = 'rgba(52,211,153,.2)'; stroke = 'rgba(52,211,153,.5)'; }
      drawShape(g, c, s, fill, stroke);
      if (isTapped && hideTapped) continue;

      const r = cellRect(c, s);
      const fontSize = Math.max(10, Math.round(Math.min(r.w, r.h) * 0.42));
      g.fillStyle = c.color === 'red' ? RED : c.color === 'dark' ? LIGHT : '#eaf0ff';
      g.font = `700 ${fontSize}px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(c.v), r.x + r.w / 2, r.y + r.h / 2 + 1);
    }

  }

  function tapAt(x, y) {
    if (!alive || finished || !started) return;
    const s = stage.size;
    const tgt = targetNow();
    if (!tgt) return;
    // 从后往前找（重叠时优先上层）
    for (let i = items.length - 1; i >= 0; i--) {
      const c = items[i];
      const r = cellRect(c, s);
      let hit;
      if (c.shape === 'circle' || c.shape === 'hex') {
        hit = Math.hypot(x - (r.x + r.w / 2), y - (r.y + r.h / 2)) <= r.w / 2;
      } else {
        hit = x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
      }
      if (!hit) continue;
      if (c.done) return;
      const colorOk = tgt.color ? c.color === tgt.color : true;
      if (c.v === tgt.v && colorOk) {
        c.done = true;
        const now = performance.now();
        if (taps.length) taps.push(now - taps[taps.length - 1]);
        else taps.push(now - started);
        pointer++;
        ctx.hud.progress(pointer / sequence.length);
        ctx.hud.count(`${Math.min(pointer, sequence.length)}/${sequence.length}`);
        if (pointer >= sequence.length) complete();
      } else {
        errors++;
        c.wrongAt = performance.now();
      }
      render();
      return;
    }
  }

  function onResize() { if (alive) render(); }
  window.addEventListener('resize', onResize);

  // 测试钩子：?debug=1 时暴露只读状态，供自动化验收点击
  if (typeof location !== 'undefined' && location.search.indexOf('debug=1') >= 0) {
    window.__numbersState = () => {
      const r = canvas.getBoundingClientRect();
      return {
        pointer,
        total: sequence.length,
        started,
        rect: { left: r.left, top: r.top, w: r.width, h: r.height },
        target: targetNow(),
        items: items.map((c) => ({ v: c.v, color: c.color, done: c.done, x: c.x, y: c.y, w: c.w })),
      };
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    tapAt(e.clientX - rect.left, e.clientY - rect.top);
  });

  let ticker = null;

  function updateHint() {
    if (!started || finished) return;
    const elapsed = (performance.now() - started) / 1000;
    const left = Math.max(0, timeLimit - elapsed);
    const tgt = targetNow();
    const showTarget = showNext || rule === 'dual';
    const targetTxt = showTarget && tgt
      ? `下一个：${rule === 'dual' ? (tgt.color === 'red' ? '红 ' : '黑 ') : ''}${tgt.v} · `
      : '';
    const phase = rule === 'alt' ? (pointer >= count ? '倒序 ' : '正序 ') : (rule === 'dual' ? '红黑交替 · ' : '正序 1→N · ');
    hud.hint(`${phase}${targetTxt}剩余 ${Math.ceil(left)}s`);
    if (left <= 0) end(false);
  }

  function complete() {
    end(true);
  }

  function end(completed) {
    if (!alive) return;
    alive = false;
    finished = true;
    clearInterval(ticker);
    const usedSec = (performance.now() - startAll) / 1000;
    const done = completed ? pointer : pointer;
    const totalTaps = done + errors;
    const accuracy = totalTaps ? done / totalTaps : 0;
    const intervals = taps.filter((t) => t > 0);
    finish({
      trials: sequence.length,
      correct: done,
      accuracy,
      rtMedian: intervals.length ? median(intervals) : 0,
      usedSec,
      metrics: {
        count,
        rule,
        errors,
        completionMs: completed ? Math.round(performance.now() - started) : Math.round(timeLimit * 1000),
        completed: completed ? 1 : 0,
        layout: p.layout || 'grid',
      },
    });
  }

  function run() {
    stage.resize();
    render();
    hud.hint('准备：记住规则，从下一个数开始');
    countdown(stage, { from: 3 });
    setTimeout(() => {
      if (!alive) return;
      started = performance.now();
      deadline = started + timeLimit * 1000;
      hud.count(`0/${sequence.length}`);
      hud.progress(0);
      render();
      updateHint();
      ticker = setInterval(updateHint, 250);
    }, 2150);
  }

  run();

  return {
    destroy() {
      alive = false;
      clearInterval(ticker);
      stage.destroy();
    },
  };
}
