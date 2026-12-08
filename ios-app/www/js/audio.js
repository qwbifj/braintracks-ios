// 极简 WebAudio 合成音效，无音频文件
let ctx = null;
let enabled = true;

function ac() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

export function setSound(on) { enabled = !!on; }
export function unlockAudio() {
  const c = ac();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

function tone(freq, dur, type = 'sine', gain = 0.05, delay = 0) {
  if (!enabled) return;
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export const sfx = {
  tap() { tone(520, 0.06, 'triangle', 0.035); },
  ok() { tone(720, 0.09, 'sine', 0.05); tone(1080, 0.12, 'sine', 0.035, 0.07); },
  err() { tone(190, 0.16, 'sawtooth', 0.04); },
  tick() { tone(880, 0.04, 'square', 0.02); },
  start() { tone(440, 0.1, 'sine', 0.05); tone(660, 0.14, 'sine', 0.05, 0.1); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'sine', 0.05, i * 0.1)); },
  pop() { tone(880, 0.07, 'triangle', 0.04); },
};
