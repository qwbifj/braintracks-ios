// 回声矩阵：双 N-back
import { h } from '../ui.js';
import { clear, countdown, createStage } from './base.js';
import { median } from '../rng.js';

export const meta = {
  id: 'nback',
  mode: 'pfc',
  name: '回声矩阵',
  short: 'N-Back',
  glyph: '◎',
  tagline: '记住 N 步之前的位置与字母',
  dims: ['wm'],
  howTo: [
    '方块会在网格中依次亮起（入门 3×3、提高 4×3、挑战 4×4），提高/挑战档同时出现一个字母。',
    '如果当前位置与 N 步之前相同，点“位置匹配”；如果字母与 N 步之前相同，点“字母匹配”。',
    '同一轮可能两个都匹配，也可能都不匹配；不确定时不要点。',
  ],
};

const LETTERS = ['B', 'D', 'G', 'K', 'P', 'T'];

function z(p) {
  const pp = Math.min(0.99, Math.max(0.01, p));
  // Acklam 近似
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let q, r;
  if (pp < pl) {
    q = Math.sqrt(-2 * Math.log(pp));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (pp <= 1 - pl) {
    q = pp - 0.5; r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  q = Math.sqrt(-2 * Math.log(1 - pp));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}

export function create(host, ctx) {
  const { level, rng, hud, finish } = ctx;
  const startAll = performance.now();
  const p = level.params;
  const N = p.n || 2;
  const trials = p.trials || 20;
  const isi = p.isi || 2500;
  const stimMs = p.stimulusMs || 600;
  const matchRate = p.matchRate || 0.3;
  const dual = (p.channels || ['position']).includes('letter');
  const cols = Math.max(2, p.cols || 3);
  const rows = Math.max(2, p.rows || 3);
  const cellCount = cols * rows;

  // 生成刺激序列
  const positions = [];
  const letters = [];
  for (let i = 0; i < trials; i++) {
    if (i >= N && rng.bool(matchRate)) positions.push(positions[i - N]);
    else {
      let v;
      do { v = rng.int(cellCount); } while (i >= N && v === positions[i - N]);
      positions.push(v);
    }
    if (dual) {
      if (i >= N && rng.bool(matchRate)) letters.push(letters[i - N]);
      else {
        let v;
        do { v = rng.pick(LETTERS); } while (i >= N && v === letters[i - N]);
        letters.push(v);
      }
    } else letters.push(null);
  }

  host.innerHTML = '';
  const stage = createStage(host, { square: true });
  const { canvas, ctx: g } = stage;

  const btnWrap = h('div', { class: 'opts c2', style: { marginTop: '12px' } });
  const bPos = h('button', { class: 'opt', disabled: 'true' }, '位置匹配');
  const bLet = h('button', { class: 'opt', disabled: 'true' }, dual ? '字母匹配' : '（单通道）');
  btnWrap.append(bPos, bLet);
  host.append(btnWrap);
  if (!dual) bLet.classList.add('dim');

  const resp = { pos: false, let: false, posRt: 0, letRt: 0 };
  let respondOpen = false;
  let t0 = 0;
  let alive = true;
  let timer = null;
  let curIdx = -1;

  const hits = { pos: 0, let: 0 };
  const misses = { pos: 0, let: 0 };
  const fa = { pos: 0, let: 0 };
  const cr = { pos: 0, let: 0 };
  const rts = [];

  function press(which) {
    if (!respondOpen) return;
    if (which === 'pos' && resp.pos) return;
    if (which === 'let' && (resp.let || !dual)) return;
    resp[which] = true;
    resp[which + 'Rt'] = performance.now() - t0;
    rts.push(resp[which + 'Rt']);
    if (which === 'pos') bPos.classList.add('correct');
    else bLet.classList.add('correct');
  }

  bPos.addEventListener('pointerdown', () => press('pos'));
  bLet.addEventListener('pointerdown', () => press('let'));

  function drawTrial(idx, visible) {
    const s = stage.size;
    clear(g, s);
    const pad = s * 0.08;
    const gap = Math.max(3, s * 0.012);
    const cellW = (s - pad * 2 - gap * (cols - 1)) / cols;
    const cellH = (s - pad * 2 - gap * (rows - 1)) / rows;
    const cell = Math.min(cellW, cellH);
    const totalW = cell * cols + gap * (cols - 1);
    const totalH = cell * rows + gap * (rows - 1);
    const x0 = (s - totalW) / 2;
    const y0 = (s - totalH) / 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = x0 + c * (cell + gap);
        const y = y0 + r * (cell + gap);
        g.fillStyle = '#152036';
        g.strokeStyle = 'rgba(255,255,255,.06)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.roundRect ? g.roundRect(x, y, cell, cell, Math.min(14, cell * 0.18)) : g.rect(x, y, cell, cell);
        g.fill();
        g.stroke();
      }
    }
    if (visible && idx >= 0) {
      const pos = positions[idx];
      const r = Math.floor(pos / cols), c = pos % cols;
      const x = x0 + c * (cell + gap), y = y0 + r * (cell + gap), w = cell, h = cell;
      const grad = g.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, '#22d3ee');
      grad.addColorStop(1, '#0891b2');
      g.fillStyle = grad;
      g.beginPath();
      g.roundRect ? g.roundRect(x, y, w, h, Math.min(14, cell * 0.18)) : g.rect(x, y, w, h);
      g.fill();
    }
    if (dual && visible && letters[idx]) {
      g.fillStyle = 'rgba(234,240,255,.92)';
      g.font = `700 ${Math.round(s * 0.13)}px -apple-system,sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(letters[idx], s / 2, s - s * 0.045);
    }
    // N 提示
    g.fillStyle = 'rgba(154,168,196,.75)';
    g.font = `600 ${Math.round(s * 0.042)}px -apple-system,sans-serif`;
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(`${N}-back`, s * 0.05, s * 0.02);
  }

  async function run() {
    stage.resize();
    drawTrial(-1, false);
    hud.hint(dual ? '位置与字母都要记，判断与 N 步前是否相同' : '判断位置是否与 N 步前相同');
    countdown(stage, { from: 3 });
    await new Promise((r) => setTimeout(r, 2150));
    for (let i = 0; i < trials && alive; i++) {
      if (i >= N) {
        bPos.disabled = false; bLet.disabled = !dual;
      }
      bPos.classList.remove('correct');
      bLet.classList.remove('correct');
      resp.pos = false; resp.let = false;
      curIdx = i;
      drawTrial(i, true);
      t0 = performance.now();
      // N 以下的试次也开放作答（作答即虚报）
      respondOpen = true;
      await wait(stimMs);
      drawTrial(i, false);
      await wait(Math.max(120, isi - stimMs));
      respondOpen = false;
      bPos.disabled = true; bLet.disabled = true;
      evaluate(i);
      hud.progress((i + 1) / trials);
      hud.count(`${i + 1}/${trials}`);
    }
    finishResult();
  }

  function evaluate(i) {
    for (const ch of dual ? ['pos', 'let'] : ['pos']) {
      const arr = ch === 'pos' ? positions : letters;
      const isMatch = i >= N && arr[i] === arr[i - N];
      const pressed = resp[ch];
      if (isMatch && pressed) hits[ch]++;
      else if (isMatch && !pressed) misses[ch]++;
      else if (!isMatch && pressed) fa[ch]++;
      else cr[ch]++;
    }
  }

  function wait(ms) {
    return new Promise((res) => { timer = setTimeout(res, ms); });
  }

  function finishResult() {
    const chs = dual ? ['pos', 'let'] : ['pos'];
    let correct = 0, total = 0;
    let dSum = 0;
    for (const ch of chs) {
      const hh = hits[ch], mm = misses[ch], ff = fa[ch], cc = cr[ch];
      correct += hh + cc;
      total += hh + mm + ff + cc;
      const hr = hh + mm > 0 ? hh / (hh + mm) : 0;
      const fr = ff + cc > 0 ? ff / (ff + cc) : 0;
      dSum += z(hr) - z(fr);
    }
    const accuracy = total ? correct / total : 0;
    finish({
      trials: total,
      correct,
      accuracy,
      rtMedian: rts.length ? median(rts) : 0,
      metrics: {
        dPrime: +(dSum / chs.length).toFixed(2),
        hits: hits.pos + (dual ? hits.let : 0),
        misses: misses.pos + (dual ? misses.let : 0),
        falseAlarms: fa.pos + (dual ? fa.let : 0),
        n: N,
      },
      usedSec: (performance.now() - startAll) / 1000,
    });
  }

  run();

  return {
    destroy() {
      alive = false;
      clearTimeout(timer);
      stage.destroy();
    },
  };
}
