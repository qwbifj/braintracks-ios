// 色彩冲突：Stroop + Flanker + 规则切换
import { h } from '../ui.js';
import { clear, countdown, createStage } from './base.js';
import { median } from '../rng.js';

export const meta = {
  id: 'stroop',
  mode: 'pfc',
  name: '色彩冲突',
  short: 'Stroop',
  glyph: '◑',
  tagline: '别被字面意思带跑，看墨色',
  dims: ['inhib'],
  howTo: [
    '屏幕出现一个彩色汉字，例如蓝墨水写的“红”。',
    '默认按“字的颜色”作答；部分关卡会临时切换成“字的意思”，顶部有提示。',
    '越快越准越好，超时算错。',
  ],
};

const COLORS = [
  { name: '红', hex: '#ef4444' },
  { name: '黄', hex: '#f59e0b' },
  { name: '蓝', hex: '#3b82f6' },
  { name: '绿', hex: '#22c55e' },
  { name: '紫', hex: '#a855f7' },
];

export function create(host, ctx) {
  const { level, rng, hud, finish } = ctx;
  const p = level.params;
  const trials = p.trials || 32;
  const nColors = Math.min(p.colors || 4, COLORS.length);
  const nOpts = Math.min(p.options || 4, nColors);
  const responseMs = p.responseMs || 1500;
  const congruentRatio = p.congruentRatio ?? 0.5;
  const flanker = !!p.flanker;
  const ruleSwitch = !!p.ruleSwitch;
  const startAll = performance.now();

  const palette = COLORS.slice(0, nColors);

  host.innerHTML = '';
  // 规则提示固定在画面最上方
  const prompt = h('div', { class: 'game-cue', style: { fontWeight: '800', minHeight: '30px' } }, '');
  host.append(prompt);
  const stage = createStage(host, { square: true });
  const { canvas, ctx: g } = stage;
  const optWrap = h('div', {
    class: 'opts',
    style: { gridTemplateColumns: `repeat(${nOpts <= 2 ? 2 : nOpts},1fr)`, marginTop: '10px' },
  });
  host.append(optWrap);

  let alive = true;
  let answered = false;
  let answerIdx = -1;
  let onset = 0;
  let timer = null;
  let idx = 0;
  let correct = 0;
  const rtsAll = [];
  const rtsCong = [];
  const rtsInc = [];

  function drawWord(wordIdx, inkIdx, ruleNow) {
    const s = stage.size;
    clear(g, s);
    g.fillStyle = 'rgba(154,168,196,.85)';
    g.font = `600 ${Math.round(s * 0.045)}px -apple-system,sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.fillText(ruleNow === 'ink' ? '看颜色' : '看字义', s / 2, s * 0.05);

    if (flanker) {
      g.fillStyle = 'rgba(148,163,184,.25)';
      g.font = `700 ${Math.round(s * 0.11)}px -apple-system,sans-serif`;
      g.textBaseline = 'middle';
      g.fillText('»»', s * 0.12, s * 0.55);
      g.fillText('««', s * 0.88, s * 0.55);
    }
    g.fillStyle = palette[inkIdx].hex;
    g.font = `800 ${Math.round(s * 0.36)}px "PingFang SC","Microsoft YaHei",sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(palette[wordIdx].name, s / 2, s * 0.54);
  }

  function buildOptions(targetIdx) {
    const idxs = [targetIdx];
    const pool = palette.map((_, i) => i).filter((i) => i !== targetIdx);
    for (const v of rng.shuffle(pool)) {
      if (idxs.length >= nOpts) break;
      idxs.push(v);
    }
    const order = rng.shuffle(idxs);
    optWrap.innerHTML = '';
    const btns = order.map((ci) => {
      const b = h('button', { class: 'opt', style: { minHeight: '56px' } },
        h('span', { style: { color: palette[ci].hex, fontSize: '18px', marginRight: '4px' } }, '●'),
        palette[ci].name);
      b.addEventListener('pointerdown', () => choose(ci, b));
      optWrap.append(b);
      return b;
    });
    return btns;
  }

  function choose(ci, btn) {
    if (!answered || !alive) return;
    answered = false;
    clearTimeout(timer);
    const rt = performance.now() - onset;
    const ok = ci === answerIdx;
    rtsAll.push(rt);
    (congruentNow ? rtsCong : rtsInc).push(rt);
    if (ok) correct++;
    if (btn) btn.classList.add(ok ? 'correct' : 'wrong');
    idx++;
    hud.progress(idx / trials);
    hud.count(`${idx}/${trials}`);
    setTimeout(() => next(), ok ? 190 : 340);
  }

  let congruentNow = true;

  function timeout() {
    if (!answered) return;
    answered = false;
    idx++;
    rtsAll.push(responseMs + 200);
    (congruentNow ? rtsCong : rtsInc).push(responseMs + 200);
    [...optWrap.children].forEach((b) => b.classList.add('dim'));
    hud.progress(idx / trials);
    hud.count(`${idx}/${trials}`);
    setTimeout(() => next(), 240);
  }

  function next() {
    if (!alive) return;
    if (idx >= trials) return finalize();
    answered = false;
    congruentNow = rng.bool(congruentRatio);
    const wordIdx = rng.int(nColors);
    let inkIdx = wordIdx;
    if (!congruentNow) inkIdx = (wordIdx + 1 + rng.int(nColors - 1)) % nColors;

    let ruleNow = 'ink';
    if (ruleSwitch) ruleNow = rng.bool(0.28) ? 'word' : 'ink';

    const target = ruleNow === 'ink' ? inkIdx : wordIdx;
    prompt.textContent = ruleNow === 'ink' ? '按「字的颜色」作答' : '按「字的意思」作答';
    prompt.style.color = ruleNow === 'ink' ? '#22d3ee' : '#a855f7';

    buildOptions(target);
    answerIdx = target;
    drawWord(wordIdx, inkIdx, ruleNow);
    onset = performance.now();
    answered = true;
    clearTimeout(timer);
    timer = setTimeout(timeout, responseMs);
  }

  function finalize() {
    const con = rtsCong.length ? median(rtsCong) : 0;
    const inc = rtsInc.length ? median(rtsInc) : 0;
    finish({
      trials,
      correct,
      accuracy: trials ? correct / trials : 0,
      rtMedian: rtsAll.length ? median(rtsAll) : 0,
      usedSec: (performance.now() - startAll) / 1000,
      metrics: {
        interferenceMs: Math.round(Math.max(0, inc - con)),
        congruentRt: Math.round(con),
        incongruentRt: Math.round(inc),
      },
    });
  }

  function run() {
    stage.resize();
    clear(g, stage.size);
    hud.hint('准备：看墨色，不看字义');
    countdown(stage, { from: 3 });
    setTimeout(() => { if (alive) { hud.hint(''); next(); } }, 2150);
  }

  run();

  return { destroy() { alive = false; clearTimeout(timer); stage.destroy(); } };
}
