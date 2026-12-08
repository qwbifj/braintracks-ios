// 冲动刹车：Go/No-Go + Stop-Signal + 规则反转
import { h } from '../ui.js';
import { clear, countdown, createStage } from './base.js';
import { median } from '../rng.js';

export const meta = {
  id: 'gonogo',
  mode: 'pfc',
  name: '冲动刹车',
  short: 'Go/No-Go',
  glyph: '⏻',
  tagline: '该出手时出手，该停手时停手',
  dims: ['inhib'],
  howTo: [
    '屏幕出现“点”的图形：尽快点击。',
    '出现“停”的图形：不要点。',
    '若点完后又冒出“停”字，说明你刹不住了——那一次算失败。',
    '提高/挑战档中途会反转规则，注意顶部提示。',
  ],
};

export function create(host, ctx) {
  const { level, rng, hud, finish } = ctx;
  const p = level.params;
  const trials = p.trials || 40;
  const goRatio = p.goRatio ?? 0.75;
  const stimMs = p.stimulusMs || 700;
  const stopRate = p.stopSignal ? (p.stopRate || 0.3) : 0;
  const ssdStep = p.ssdStepMs || 50;
  let ssd = p.ssdStartMs || 250;
  const reversals = p.ruleReversals || 0;
  const revPoints = [];
  for (let i = 0; i < reversals; i++) revPoints.push(Math.round(trials * (0.42 + i * 0.28)));

  const startAll = performance.now();
  host.innerHTML = '';
  const stage = createStage(host, { square: true });
  const { canvas, ctx: g } = stage;

  const banner = h('div', {
    class: 'game-hint',
    style: { fontSize: '13.5px', fontWeight: '700' },
  }, '');
  host.append(banner);

  let alive = true;
  let reversed = false;
  let responded = false;
  let respAt = 0;
  let stopShownAt = 0;
  let stopTimer = null;
  let trialTimers = [];

  const stats = { go: 0, goHit: 0, goMiss: 0, nogo: 0, nogoFA: 0, nogoOK: 0, stop: 0, stopOK: 0, stopFail: 0 };
  const goRts = [];

  // 生成试次
  const list = [];
  for (let i = 0; i < trials; i++) {
    const isGo = rng.bool(goRatio);
    const isStop = stopRate > 0 && isGo && rng.bool(stopRate);
    list.push({ isGo, isStop });
  }

  function shouldTap(t) { return t.isGo !== reversed; }

  function ruleText() {
    return reversed ? '规则反转：红=点　绿=停' : '绿=点　红=停';
  }

  function drawBase(text, color = '#22d3ee') {
    const s = stage.size;
    clear(g, s);
    g.fillStyle = color;
    g.beginPath();
    g.arc(s / 2, s / 2, s * 0.3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#071018';
    g.font = `800 ${Math.round(s * 0.16)}px -apple-system,sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, s / 2, s / 2 + s * 0.005);
  }

  function drawStopOverlay() {
    const s = stage.size;
    g.save();
    g.strokeStyle = '#f87171';
    g.lineWidth = s * 0.06;
    g.strokeRect(s * 0.03, s * 0.03, s * 0.94, s * 0.94);
    g.fillStyle = 'rgba(248,113,113,.92)';
    g.font = `900 ${Math.round(s * 0.13)}px -apple-system,sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('停', s / 2, s * 0.14);
    g.restore();
  }

  function tap() {
    if (!alive) return;
    if (responded) return;
    responded = true;
    respAt = performance.now();
    if (stopShownAt) { // 已出现停止信号还点 = 失败
      stats.stopFail++;
      drawStopOverlay();
      banner.textContent = '没刹住 ✕';
      banner.style.color = '#f87171';
    } else {
      banner.textContent = '已响应';
      banner.style.color = '#9aa8c4';
    }
  }

  canvas.addEventListener('pointerdown', tap);

  function wait(ms) { return new Promise((r) => { const id = setTimeout(r, ms); trialTimers.push(id); }); }

  async function run() {
    stage.resize();
    drawBase('准备', '#1c2b45');
    banner.textContent = ruleText();
    countdown(stage, { from: 3 });
    await wait(2150);

    for (let i = 0; i < trials && alive; i++) {
      if (revPoints.includes(i)) {
        reversed = !reversed;
        banner.textContent = '⚡ ' + ruleText();
        banner.style.color = '#fbbf24';
        drawBase('反转', '#fbbf24');
        await wait(1100);
        banner.style.color = '#9aa8c4';
      }
      const t = list[i];
      const tapExpected = shouldTap(t);
      responded = false;
      stopShownAt = 0;
      trialTimers = [];
      const onset = performance.now();

      // 初始刺激
      if (tapExpected) drawBase('点', '#22d3ee');
      else drawBase('停', '#f87171');

      if (t.isStop && stopRate > 0) {
        stats.stop++;
        stopTimer = setTimeout(() => {
          if (!alive) return;
          stopShownAt = performance.now();
          drawStopOverlay();
          banner.textContent = '停！';
          banner.style.color = '#f87171';
        }, Math.min(ssd, stimMs - 60));
      }

      await wait(stimMs);
      clearTimeout(stopTimer);
      const doneAt = performance.now();

      // 判定
      if (t.isStop && stopRate > 0) {
        if (!responded) { stats.stopOK++; ssd = Math.min(stimMs - 60, ssd + ssdStep); }
        else if (stopShownAt && respAt >= stopShownAt) { ssd = Math.max(50, ssd - ssdStep); }
        else { stats.goHit++; goRts.push(respAt - onset); ssd = Math.max(50, ssd - ssdStep); }
      } else if (tapExpected) {
        stats.go++;
        if (responded && !stopShownAt) { stats.goHit++; goRts.push(respAt - onset); }
        else { stats.goMiss++; }
      } else {
        stats.nogo++;
        if (responded && (!stopShownAt || respAt < stopShownAt)) { stats.nogoFA++; banner.textContent = '点错了 ✕'; banner.style.color = '#f87171'; }
        else stats.nogoOK++;
      }

      hud.progress((i + 1) / trials);
      hud.count(`${i + 1}/${trials}`);
      await wait(420);
      clear(g, stage.size);
      await wait(120);
    }
    finalize();
  }

  function finalize() {
    const total = stats.go + stats.nogo + stats.stop;
    const correct = stats.goHit + stats.nogoOK + stats.stopOK;
    const accuracy = total ? correct / total : 0;
    finish({
      trials: total,
      correct,
      accuracy,
      rtMedian: goRts.length ? median(goRts) : 0,
      usedSec: (performance.now() - startAll) / 1000,
      metrics: {
        goRtMs: goRts.length ? Math.round(median(goRts)) : 0,
        commissionErrors: stats.nogoFA,
        stopSuccess: stats.stopOK,
        stopFail: stats.stopFail,
        ssd: Math.round(ssd),
        goAccuracy: stats.go ? +(stats.goHit / stats.go).toFixed(2) : 0,
      },
    });
  }

  run();

  return {
    destroy() {
      alive = false;
      clearTimeout(stopTimer);
      trialTimers.forEach(clearTimeout);
      stage.destroy();
    },
  };
}
