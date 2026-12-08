// 非矩形排布：矩形网格 / 环形 / 蜂窝 / 散点
// 返回值：归一化坐标（0..1）的格子，含左上角与宽高、形状

const PAD = 0.055;
const GAP = 0.016;

export function gridLayout(count, cols, rows, shape = 'round') {
  const c = Math.max(1, cols || Math.ceil(Math.sqrt(count)));
  const r = Math.max(1, rows || Math.ceil(count / c));
  const availW = 1 - PAD * 2;
  const availH = 1 - PAD * 2;
  const cw = (availW - GAP * (c - 1)) / c;
  const ch = (availH - GAP * (r - 1)) / r;
  const size = Math.min(cw, ch);
  const totalW = size * c + GAP * (c - 1);
  const totalH = size * r + GAP * (r - 1);
  const x0 = (1 - totalW) / 2;
  const y0 = (1 - totalH) / 2;
  const cells = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / c);
    const col = i % c;
    cells.push({
      x: x0 + col * (size + GAP),
      y: y0 + row * (size + GAP),
      w: size,
      h: size,
      shape,
    });
  }
  return cells;
}

export function ringLayout(count, shape = 'circle') {
  const cx = 0.5;
  const cy = 0.5;
  const cells = [];
  const rings = count <= 14 ? 1 : count <= 30 ? 2 : 3;
  const perRing = distribute(count, rings);
  for (let r = 0; r < rings; r++) {
    const n = perRing[r];
    if (!n) continue;
    const radius = rings === 1 ? 0.34 : 0.16 + (r * 0.24) / (rings - 1);
    const size = Math.min(rings === 1 ? 0.13 : 0.1, (2 * Math.PI * radius) / n * 0.62);
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n + (r * 0.35);
      cells.push({
        x: cx + radius * Math.cos(ang) - size / 2,
        y: cy + radius * Math.sin(ang) - size / 2,
        w: size,
        h: size,
        shape,
      });
    }
  }
  return cells;
}

function distribute(total, buckets) {
  const out = new Array(buckets).fill(0);
  for (let i = 0; i < total; i++) out[i % buckets]++;
  return out;
}

export function hexLayout(count, shape = 'hex') {
  // 近似蜂窝：行数按 1:1.15 比例，奇数行左右错开
  const rows = Math.max(1, Math.round(Math.sqrt(count * 0.85)));
  const cols = Math.ceil(count / rows);
  const availW = 1 - PAD * 2;
  const availH = 1 - PAD * 2;
  const size = Math.min((availW - GAP * cols) / (cols + 0.5), (availH - GAP * rows) / rows);
  const totalW = size * cols + size * 0.5 + GAP * cols;
  const totalH = size * rows + GAP * rows;
  const x0 = (1 - totalW) / 2;
  const y0 = (1 - totalH) / 2;
  const cells = [];
  let idx = 0;
  for (let r = 0; r < rows && idx < count; r++) {
    const inRow = Math.min(cols, count - idx);
    const offset = (r % 2) * (size * 0.5 + GAP * 0.5);
    for (let c = 0; c < inRow; c++) {
      cells.push({
        x: x0 + offset + c * (size + GAP),
        y: y0 + r * (size + GAP),
        w: size,
        h: size,
        shape,
      });
      idx++;
    }
  }
  return cells;
}

export function scatterLayout(count, rng, shape = 'circle') {
  const size = Math.max(0.075, Math.min(0.15, 1.05 / Math.sqrt(count)));
  const minDist = size * 0.98;
  const pts = [];
  const triesMax = 900;
  for (let i = 0; i < count; i++) {
    let placed = null;
    for (let t = 0; t < triesMax; t++) {
      const x = PAD + rng.next() * (1 - PAD * 2 - size);
      const y = PAD + rng.next() * (1 - PAD * 2 - size);
      const cx = x + size / 2;
      const cy = y + size / 2;
      let ok = true;
      for (const p of pts) {
        const dx = p.cx - cx;
        const dy = p.cy - cy;
        if (Math.hypot(dx, dy) < minDist) { ok = false; break; }
      }
      if (ok) { placed = { x, y, cx, cy }; break; }
    }
    if (!placed) {
      // 兜底：按网格放置，保证不卡死
      const g = gridLayout(count, Math.ceil(Math.sqrt(count)), Math.ceil(count / Math.ceil(Math.sqrt(count))));
      return g.map((c) => ({ ...c, shape }));
    }
    pts.push(placed);
  }
  return pts.map((p) => ({ x: p.x, y: p.y, w: size, h: size, shape }));
}

export function makeLayout(kind, count, opts = {}) {
  const rng = opts.rng;
  switch (kind) {
    case 'ring':
      return ringLayout(count, opts.shape || 'circle');
    case 'hex':
      return hexLayout(count, 'hex');
    case 'scatter':
      return scatterLayout(count, rng || { next: Math.random }, opts.shape || 'circle');
    default:
      return gridLayout(count, opts.cols, opts.rows, opts.shape || 'round');
  }
}
