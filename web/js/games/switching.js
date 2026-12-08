// 规则换挡：任务切换
import { h } from '../ui.js';
import { clear, countdown, createStage } from './base.js';
import { median } from '../rng.js';

export const meta = {
  id: 'switching',
  mode: 'pfc',
  name: '规则换挡',
  short: 'Task Switch',
  glyph: '⇄',
  tagline: '规则随时变，跟上它',
  dims: ['flex'],
  howTo: [
    '每张卡片同时有颜色、形状（挑战档还有数量）。',
    '顶部提示按哪个维度分类，点下方对应选项。',
    '提示会突然切换，切换后的第一张通常更慢，这很正常。',
  ],
};

const SHAPES = [
  { id: 'circle', name: '圆' },
  { id: 'square', name: '方' },
  { id: 'triangle', name: '三角' },
];
const COLORS = [
  { name: '红', hex: '#ef4444' },
  { name: '蓝', hex: '#3b82f6' },
  { name: '黄', hex: '#f59e0b' },
];
const COUNTS = [1, 2, 3];

export function create(host, ctx) {
  const { level, rng, hud, finish } = ctx;
  const p = level.params;
  const trials = p.trials || 40;
  const nRules = p.rules || 2;
  const switchRate = p.switchRate ?? 0.25;
  const cueLeadMs = p.cueLeadMs || 500;
  const startAll = performance.now();

  host.innerHTML = '';
  // 规则提示放在最上方（卡片之上），与「看顶部提示」的说明一致
  const cue = h('div', {
    class: 'game-cue',
    style: { fontWeight: '800', fontSize: '16px', minHeight: '30px' },
  }, '');
  host.append(cue);
  const stage = createStage(host, { square: true });
  const { canvas, ctx: g } = stage;
  const optWrap = h('div', { class: 'opts c3', style: { marginTop: '8px' } });
  host.append(optWrap);

  const rulePool = ['color', 'shape'].concat(nRules >= 3 ? ['count'] : []);
  let rule = rulePool[0];
  let prevRule = null;
  let answered = false;
  let answerVal = -1;
  let onset = 0;
  let timer = null;
  let alive = true;
  let idx = 0;
  let correct = 0;
  const rtSwitch = [];
  const rtRepeat = [];
  const rtsAll = [];
  let isSwitch = false;

  const ruleLabel = { color: '按颜色分类', shape: '按形状分类', count: '按数量分类' };

  function drawCard(card) {
    const s = stage.size;
    clear(g, s);
    const cx = s / 2, cy = s / 2;
    // 卡片底
    g.fillStyle = '#111a2b';
    g.strokeStyle = 'rgba(255,255,255,.1)';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect ? g.roundRect(s * 0.18, s * 0.16, s * 0.64, s * 0.68, 20) : g.rect(s * 0.18, s * 0.16, s * 0.64, s * 0.68);
    g.fill();
    g.stroke();

    const color = COLORS[card.color].hex;
    g.fillStyle = color;
    const n = card.count;
    const positions = n === 1 ? [[0, 0]] : n === 2 ? [[-0.09, 0], [0.09, 0]] : [[-0.11, 0.04], [0, -0.07], [0.11, 0.04]];
    const size = n === 1 ? s * 0.16 : s * 0.1;
    for (const [dx, dy] of positions) {
      const x = cx + dx * s, y = cy + dy * s;
      g.beginPath();
      if (card.shape === 0) g.arc(x, y, size, 0, Math.PI * 2);
      else if (card.shape === 1) {
        g.rect(x - size * 0.9, y - size * 0.9, size * 1.8, size * 1.8);
      } else {
        g.moveTo(x, y - size);
        g.lineTo(x + size * 0.95, y + size * 0.75);
        g.lineTo(x - size * 0.95, y + size * 0.75);
        g.closePath();
      }
      g.fill();
    }
  }

  function drawWaiting() {
    const s = stage.size;
    clear(g, s);
    g.save();
    g.setLineDash([8, 8]);
    g.strokeStyle = 'rgba(255,255,255,.12)';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect ? g.roundRect(s * 0.18, s * 0.16, s * 0.64, s * 0.68, 20) : g.rect(s * 0.18, s * 0.16, s * 0.64, s * 0.68);
    g.stroke();
    g.restore();
    g.fillStyle = 'rgba(154,168,196,.55)';
    g.font = `600 ${Math.round(s * 0.06)}px -apple-system,sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('准备…', s / 2, s / 2);
  }

  function buildOptions(ruleNow, card) {
    optWrap.innerHTML = '';
    let items;
    if (ruleNow === 'color') items = COLORS.map((c, i) => ({ i, label: c.name, color: c.hex }));
    else if (ruleNow === 'shape') items = SHAPES.map((s, i) => ({ i, label: s.name }));
    else items = COUNTS.map((c, i) => ({ i, label: String(c) + ' 个' }));

    const target = ruleNow === 'color' ? card.color : ruleNow === 'shape' ? card.shape : card.count - 1;
    answerVal = target;

    items.forEach((it) => {
      const b = h('button', {
        class: 'opt',
        style: it.color ? { color: it.color, borderColor: it.color + '55' } : {},
      }, it.label);
      b.addEventListener('pointerdown', () => choose(it.i, b));
      optWrap.append(b);
    });
  }

  function choose(val, btn) {
    if (!answered || !alive) return;
    answered = false;
    clearTimeout(timer);
    const rt = performance.now() - onset;
    const ok = val === answerVal;
    rtsAll.push(rt);
    (isSwitch ? rtSwitch : rtRepeat).push(rt);
    if (ok) correct++;
    if (btn) btn.classList.add(ok ? 'correct' : 'wrong');
    idx++;
    hud.progress(idx / trials);
    hud.count(`${idx}/${trials}`);
    setTimeout(() => next(), ok ? 180 : 330);
  }

  function next() {
    if (!alive) return;
    if (idx >= trials) return finalize();
    answered = false;

    // 规则切换决策
    const doSwitch = rng.bool(switchRate);
    prevRule = rule;
    if (idx === 0) { rule = rng.pick(rulePool); isSwitch = false; }
    else if (doSwitch) {
      const others = rulePool.filter((r) => r !== rule);
      rule = rng.pick(others);
      isSwitch = true;
    } else isSwitch = false;

    const card = { color: rng.int(3), shape: rng.int(3), count: 1 + rng.int(3) };
    // 先给线索、后给卡片：切换试次留出准备时间
    cue.textContent = ruleLabel[rule];
    cue.style.color = isSwitch ? '#fbbf24' : '#9aa8c4';
    buildOptions(rule, card);
    drawWaiting();

    const delay = isSwitch ? cueLeadMs : Math.min(cueLeadMs, 250);
    answered = false;
    setTimeout(() => {
      if (!alive) return;
      drawCard(card);
      onset = performance.now();
      answered = true;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!answered) return;
        answered = false;
        rtsAll.push(2600);
        (isSwitch ? rtSwitch : rtRepeat).push(2600);
        idx++;
        hud.progress(idx / trials);
        hud.count(`${idx}/${trials}`);
        [...optWrap.children].forEach((b) => b.classList.add('dim'));
        setTimeout(() => next(), 200);
      }, 2600);
    }, delay);
  }

  function finalize() {
    const sw = rtSwitch.length ? median(rtSwitch) : 0;
    const rp = rtRepeat.length ? median(rtRepeat) : 0;
    finish({
      trials,
      correct,
      accuracy: trials ? correct / trials : 0,
      rtMedian: rtsAll.length ? median(rtsAll) : 0,
      usedSec: (performance.now() - startAll) / 1000,
      metrics: {
        switchCostMs: Math.round(Math.max(0, sw - rp)),
        switchRt: Math.round(sw),
        repeatRt: Math.round(rp),
        switchErrors: Math.max(0, rtSwitch.length - rtSwitch.filter((x) => x < 2500).length),
      },
    });
  }

  function run() {
    stage.resize();
    clear(g, stage.size);
    hud.hint('先看顶部提示，再作答');
    countdown(stage, { from: 3 });
    setTimeout(() => { if (alive) { hud.hint(''); next(); } }, 2150);
  }

  run();

  return { destroy() { alive = false; clearTimeout(timer); stage.destroy(); } };
}
