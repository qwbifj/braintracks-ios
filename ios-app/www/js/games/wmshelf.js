// 记忆货架：序列记忆 + 中途更新 + 倒序/双任务
import { h } from '../ui.js';
import { clear, countdown, createStage } from './base.js';

export const meta = {
  id: 'wmshelf',
  mode: 'pfc',
  name: '记忆货架',
  short: 'WM Span',
  glyph: '▤',
  tagline: '记住顺序，还要跟上中途换货',
  dims: ['wm'],
  howTo: [
    '物品会一个一个出现，记住它们的顺序。',
    '提高/挑战档会出现「换货」：某个物品被换掉，最后要按换过之后的内容作答。',
    '挑战档需要倒序复现，中间还有一道算术干扰。',
  ],
};

const ICONS = ['🍎', '🍋', '🍇', '🍒', '🥝', '🍑', '🥑', '🌽', '🍄', '🥕', '🍩', '🍪'];
const CELLS = 9;

export function create(host, ctx) {
  const { level, rng, hud, finish } = ctx;
  const p = level.params;
  const span = p.span || 4;
  const presentMs = p.presentMs || 900;
  const updates = p.updates || 0;
  const reverse = !!p.reverse;
  const interference = !!p.interference;
  const startAll = performance.now();

  host.innerHTML = '';
  const stage = createStage(host, { square: true });
  const { canvas, ctx: g } = stage;
  const optWrap = h('div', {
    class: 'opts',
    style: { gridTemplateColumns: 'repeat(3,1fr)', marginTop: '10px', gap: '8px' },
  });
  host.append(optWrap);

  const pool = rng.shuffle(ICONS).slice(0, CELLS + 2);
  let sequence = rng.sample(pool, span);
  const updated = sequence.slice();
  const replaced = [];

  // 中途换货：逐个替换不同位置的物品，并逐个展示
  if (updates > 0) {
    const spare = pool.filter((x) => !sequence.includes(x));
    const n = Math.min(updates, spare.length);
    const positions = rng.shuffle([...Array(span).keys()]).slice(0, n);
    positions.forEach((pos, k) => {
      updated[pos] = spare[k];
      replaced.push({ pos, icon: spare[k] });
    });
  }

  const target = reverse ? updated.slice().reverse() : updated;

  let alive = true;
  let picking = false;
  let picked = [];
  let correctPositions = 0;
  const t0 = performance.now();

  function drawItem(icon, label) {
    const s = stage.size;
    clear(g, s);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `${Math.round(s * 0.42)}px -apple-system,"Segoe UI Emoji",sans-serif`;
    g.fillText(icon, s / 2, s * 0.5);
    if (label) {
      g.fillStyle = 'rgba(251,191,36,.95)';
      g.font = `700 ${Math.round(s * 0.06)}px -apple-system,sans-serif`;
      g.fillText(label, s / 2, s * 0.12);
    }
  }

  function drawBlank(text = '') {
    const s = stage.size;
    clear(g, s);
    if (text) {
      g.fillStyle = 'rgba(154,168,196,.9)';
      g.font = `600 ${Math.round(s * 0.07)}px -apple-system,sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, s / 2, s / 2);
    }
  }

  function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

  function buildOptions() {
    optWrap.innerHTML = '';
    const opts = rng.shuffle(pool.slice(0, CELLS));
    for (const icon of opts) {
      const b = h('button', {
        class: 'opt',
        style: { fontSize: '28px', minHeight: '58px', padding: '6px' },
      }, icon);
      b.dataset.icon = icon;
      b.addEventListener('pointerdown', () => pick(icon, b));
      optWrap.append(b);
    }
  }

  function pick(icon, btn) {
    if (!picking || !alive) return;
    if (picked.length >= target.length) return;
    picked.push(icon);
    btn.classList.add('dim');
    btn.disabled = true;
    hud.count(`${picked.length}/${target.length}`);
    if (picked.length >= target.length) {
      picking = false;
      setTimeout(submit, 180);
    }
  }

  function submit() {
    correctPositions = 0;
    for (let i = 0; i < target.length; i++) if (picked[i] === target[i]) correctPositions++;
    const accuracy = correctPositions / target.length;
    finish({
      trials: target.length,
      correct: correctPositions,
      accuracy,
      rtMedian: (performance.now() - t0) / target.length,
      usedSec: (performance.now() - startAll) / 1000,
      metrics: {
        span,
        updates,
        reverse: reverse ? 1 : 0,
        interference: interference ? 1 : 0,
        replacedAt: replaced.map((r) => r.pos).join(','),
      },
    });
  }

  function askArithmetic() {
    const a = 2 + rng.int(8);
    const b = 1 + rng.int(8);
    const ans = a + b;
    const opts = new Set([ans]);
    while (opts.size < 3) opts.add(Math.max(1, ans + rng.int(9) - 4));
    const list = rng.shuffle([...opts]);
    optWrap.innerHTML = '';
    const s = stage.size;
    clear(g, s);
    g.fillStyle = '#eaf0ff';
    g.font = `700 ${Math.round(s * 0.12)}px -apple-system,sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`${a} + ${b} = ?`, s / 2, s * 0.36);
    g.fillStyle = 'rgba(154,168,196,.75)';
    g.font = `500 ${Math.round(s * 0.05)}px -apple-system,sans-serif`;
    g.fillText('先答完这道题', s / 2, s * 0.2);

    return new Promise((resolve) => {
      list.forEach((v) => {
        const b = h('button', { class: 'opt', style: { fontSize: '22px' } }, String(v));
        b.addEventListener('pointerdown', () => {
          [...optWrap.children].forEach((x) => (x.disabled = true));
          resolve();
        });
        optWrap.append(b);
      });
    });
  }

  async function run() {
    stage.resize();
    drawBlank('准备');
    hud.hint('记住出现顺序');
    countdown(stage, { from: 3 });
    await wait(2150);

    for (let i = 0; i < sequence.length && alive; i++) {
      drawItem(sequence[i], `${i + 1} / ${sequence.length}`);
      hud.progress((i + 1) / (sequence.length + replaced.length + 1));
      await wait(presentMs);
      drawBlank();
      hud.hint('');
      await wait(260);
    }

    if (updates > 0 && alive) {
      hud.hint('换货！注意变了什么');
      for (let k = 0; k < replaced.length && alive; k++) {
        drawItem(replaced[k].icon, `换货 ${k + 1}/${replaced.length}`);
        await wait(presentMs + 200);
        drawBlank();
        await wait(200);
      }
      hud.hint('');
    }

    if (interference && alive) {
      await askArithmetic(); // eslint-disable-line no-await-in-loop
      drawBlank();
      await wait(300);
    }

    if (!alive) return;
    hud.hint(reverse ? '按「倒序」点选物品' : '按顺序点选物品');
    buildOptions();
    picking = true;
    hud.count(`0/${target.length}`);
    drawBlank(reverse ? '倒序复现' : '按顺序复现');
  }

  run();

  return { destroy() { alive = false; stage.destroy(); } };
}
