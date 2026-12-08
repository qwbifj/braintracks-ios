// 选择题通用引擎：文本题与图形题共用
import { h } from '../ui.js';
import { median } from '../rng.js';
import { clear } from './base.js';

export function createMCQ(host, ctx, generator) {
  const { level, rng, hud, finish } = ctx;
  const p = level.params || {};
  const questions = p.questions || 8;
  const limitSec = level.timeLimit || 90;
  const perQ = p.perQuestionMs
    ? Math.max(8000, Math.min(120000, p.perQuestionMs))
    : Math.min(120000, Math.max(15000, Math.round((limitSec * 1000) / questions)));
  const startAll = performance.now();

  host.innerHTML = '';
  const wrap = h('div', { style: { flex: '1', display: 'flex', flexDirection: 'column', minHeight: '0', gap: '8px' } });
  const promptBox = h('div', {
    style: {
      flex: '1', display: 'flex', flexDirection: 'column', justifyContent: 'center',
      minHeight: '0', paddingBottom: '3vh', overflow: 'hidden',
    },
  });
  const promptText = h('div', {
    style: {
      fontSize: '17px', lineHeight: '1.65', fontWeight: '600', textAlign: 'center',
      padding: '10px 8px', whiteSpace: 'pre-wrap',
    },
  });
  const canvasWrap = h('div', { style: { display: 'flex', justifyContent: 'center', padding: '4px 0' } });
  const optWrap = h('div', { class: 'opts', style: { marginTop: 'auto' } });
  promptBox.append(promptText, canvasWrap);
  wrap.append(promptBox, optWrap);
  host.append(wrap);

  let idx = 0;
  let correct = 0;
  let answered = false;
  let timer = null;
  let ticker = null;
  let alive = true;
  let onset = 0;
  let remaining = perQ;
  const rts = [];

  function renderOptions(item) {
    optWrap.innerHTML = '';
    const cols = item.cols || 2;
    optWrap.style.gridTemplateColumns = `repeat(${cols},1fr)`;
    optWrap.classList.toggle('dense', item.options.length > 6);
    const optSize = cols >= 4 ? 72 : cols === 3 ? 86 : 94;
    item.options.forEach((op, i) => {
      const btn = h('button', { class: 'opt' + (op.draw ? ' canvas-opt' : '') });
      if (op.draw) {
        const c = h('canvas');
        c.width = optSize * 2;
        c.height = optSize * 2;
        c.style.width = '100%';
        c.style.height = 'auto';
        btn.append(c);
        const g = c.getContext('2d');
        g.setTransform(2, 0, 0, 2, 0, 0);
        clear(g, optSize, optSize, true);
        op.draw(g, optSize, optSize);
      } else {
        btn.textContent = op.text;
      }
      btn.addEventListener('pointerdown', () => choose(i, btn));
      optWrap.append(btn);
    });
  }

  function renderItem(item) {
    promptText.style.fontSize = (item.prompt || '').length > 56 ? '15.5px' : '17px';
    promptText.textContent = item.prompt || '';
    canvasWrap.innerHTML = '';
    renderOptions(item);

    if (item.canvasDraw) {
      const ratio = item.cw && item.ch ? item.ch / item.cw : 1;
      const canvas = h('canvas');
      canvas.style.borderRadius = '14px';
      canvasWrap.append(canvas);
      requestAnimationFrame(() => {
        if (!canvas.isConnected) return;
        // 用实际剩余空间决定画布尺寸，保证选项永远不被挤出屏幕
        const availH = Math.max(110, wrap.clientHeight - promptText.offsetHeight - optWrap.offsetHeight - 26);
        const availW = Math.min(window.innerWidth - 52, 330);
        const cw = Math.round(Math.min(availW, availH / ratio));
        const chh = Math.round(cw * ratio);
        canvas.width = cw * 2;
        canvas.height = chh * 2;
        canvas.style.width = cw + 'px';
        canvas.style.height = chh + 'px';
        const g = canvas.getContext('2d');
        g.setTransform(2, 0, 0, 2, 0, 0);
        clear(g, cw, chh, true);
        item.canvasDraw(g, cw, chh);
      });
    }
  }

  function choose(i, btn) {
    if (!answered || !alive) return;
    answered = false;
    clearTimeout(timer);
    const ok = i === current.answer;
    const rt = performance.now() - onset;
    rts.push(rt);
    if (ok) correct++;
    [...optWrap.children].forEach((b, k) => {
      if (k === current.answer) b.classList.add('correct');
      else if (b === btn) b.classList.add('wrong');
      else b.classList.add('dim');
    });
    idx++;
    hud.progress(idx / questions);
    hud.count(`${idx}/${questions}`);
    setTimeout(() => next(), ok ? 420 : 720);
  }

  function timeout() {
    if (!answered) return;
    answered = false;
    rts.push(perQ);
    [...optWrap.children].forEach((b, k) => {
      b.classList.add('dim');
      if (k === current.answer) b.classList.add('correct');
    });
    idx++;
    hud.progress(idx / questions);
    hud.count(`${idx}/${questions}`);
    setTimeout(() => next(), 620);
  }

  let current = null;

  function next() {
    if (!alive) return;
    if (idx >= questions) return finalize();
    current = generator(level, rng, idx);
    renderItem(current);
    onset = performance.now();
    answered = true;
    clearTimeout(timer);
    timer = setTimeout(timeout, perQ);
    let left = perQ;
    clearInterval(ticker);
    ticker = setInterval(() => {
      left -= 500;
      hud.hint(left > 0 ? `本题剩余 ${Math.ceil(left / 1000)}s` : '');
    }, 500);
  }

  function finalize() {
    clearInterval(ticker);
    finish({
      trials: questions,
      correct,
      accuracy: questions ? correct / questions : 0,
      rtMedian: rts.length ? median(rts) : 0,
      usedSec: (performance.now() - startAll) / 1000,
      metrics: {
        questions,
        accuracyPct: Math.round((questions ? correct / questions : 0) * 100),
        rtMedianMs: Math.round(rts.length ? median(rts) : 0),
      },
    });
  }

  function run() {
    hud.hint('答题开始');
    next();
  }

  run();

  return {
    destroy() {
      alive = false;
      clearTimeout(timer);
      clearInterval(ticker);
    },
  };
}
