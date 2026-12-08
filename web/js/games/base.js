// 游戏公共底座：舞台、画布、倒计时、判定反馈
import { h } from '../ui.js';

export function createStage(host, { square = true, cap = 1 } = {}) {
  const box = h('div', {
    style: {
      flex: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
      minHeight: '0', position: 'relative', width: '100%',
    },
  });
  const canvas = h('canvas', { style: { borderRadius: '18px' } });
  box.append(canvas);
  host.append(box);

  const c2d = canvas.getContext('2d');
  let size = 300;

  function resize() {
    const r = box.getBoundingClientRect();
    const w = Math.max(160, r.width || (window.innerWidth - 28));
    const hgt = Math.max(160, r.height || (window.innerHeight * 0.55));
    let s = square ? Math.min(w, hgt) : w;
    s = Math.min(s * 0.97, 520 * cap);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(s * dpr);
    canvas.height = Math.round(s * dpr);
    canvas.style.width = s + 'px';
    canvas.style.height = Math.round(square ? s : s) + 'px';
    c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    size = s;
    return s;
  }

  const onResize = () => { resize(); };
  window.addEventListener('resize', onResize);
  resize();
  // 等一帧后再按真实布局校正
  requestAnimationFrame(() => { resize(); });

  return {
    box, canvas, ctx: c2d,
    get size() { return size; },
    resize,
    destroy() { window.removeEventListener('resize', onResize); box.remove(); },
  };
}

export function clear(ctx, w, h, dark = true) {
  if (h === undefined) h = w;
  ctx.clearRect(0, 0, w, h);
  if (dark) {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0e1728');
    g.addColorStop(1, '#0a1120');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
}

export function countdown(stage, { from = 3, color = '#22d3ee', onDone } = {}) {
  let n = from;
  let raf = 0;
  let alive = true;
  const start = performance.now();
  function frame(t) {
    if (!alive) return;
    const elapsed = t - start;
    const idx = Math.floor(elapsed / 700);
    clear(stage.ctx, stage.size);
    const s = stage.size;
    stage.ctx.save();
    stage.ctx.fillStyle = color;
    stage.ctx.textAlign = 'center';
    stage.ctx.textBaseline = 'middle';
    if (idx >= from) {
      stage.ctx.restore();
      alive = false;
      onDone && onDone();
      return;
    }
    const label = String(from - idx);
    const p = (elapsed % 700) / 700;
    stage.ctx.globalAlpha = 1 - p * 0.55;
    stage.ctx.font = `700 ${Math.round(s * 0.28)}px -apple-system,sans-serif`;
    stage.ctx.fillText(label, s / 2, s / 2);
    stage.ctx.restore();
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return { stop() { alive = false; cancelAnimationFrame(raf); } };
}

export function flash(stage, color, ms = 180) {
  const { ctx, size } = stage;
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();
  setTimeout(() => {
    // 由各自的绘制循环覆盖，无需清理
  }, ms);
}

// 通用“作答按钮”区
export function buttonRow(labels, onClick, { cls = '' } = {}) {
  const row = h('div', { class: 'opts ' + cls, style: { marginTop: '12px' } });
  const btns = labels.map((l, i) => {
    const b = h('button', { class: 'opt', onclick: () => onClick(i, b) }, l);
    row.append(b);
    return b;
  });
  return { row, btns };
}
