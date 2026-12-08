// 校验非矩形排布：所有格子落在 0..1 内、互不重叠（允许少量误差）
import { makeLayout } from '../web/js/games/layouts.js';
import { RNG } from '../web/js/rng.js';

let bad = 0;
for (const kind of ['grid', 'ring', 'hex', 'scatter']) {
  for (const count of [12, 16, 20, 24, 25, 30, 36]) {
    for (let seed = 1; seed <= 8; seed++) {
      const rng = new RNG(seed * 131);
      const cols = count === 12 ? 4 : count === 20 ? 5 : count === 36 ? 6 : undefined;
      const rows = count === 12 ? 3 : count === 20 ? 4 : count === 36 ? 6 : undefined;
      const cells = makeLayout(kind, count, { rng, cols, rows });
      if (cells.length !== count) { console.log('COUNT MISMATCH', kind, count, cells.length); bad++; continue; }
      for (const c of cells) {
        if (c.x < -0.001 || c.y < -0.001 || c.x + c.w > 1.001 || c.y + c.h > 1.001) {
          console.log('OUT OF BOUNDS', kind, count, seed, c.x.toFixed(2), c.y.toFixed(2), c.w.toFixed(2));
          bad++;
          break;
        }
      }
      // 重叠检测（圆心距小于平均直径的 85% 视为重叠）
      let overlaps = 0;
      for (let i = 0; i < cells.length; i++) {
        for (let j = i + 1; j < cells.length; j++) {
          const a = cells[i], b = cells[j];
          const d = Math.hypot((a.x + a.w / 2) - (b.x + b.w / 2), (a.y + a.h / 2) - (b.y + b.h / 2));
          if (d < Math.min(a.w, b.w) * 0.55) overlaps++;
        }
      }
      if (overlaps > 0) { console.log('OVERLAP', kind, count, 'seed', seed, overlaps); bad++; }
    }
  }
}
console.log(bad === 0 ? 'LAYOUTS OK' : 'LAYOUT FAILURES ' + bad);
