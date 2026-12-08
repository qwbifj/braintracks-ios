// 逻辑题正确性校验：数列规律、三段论蕴含、真假话、天平换算
import { generators } from '../web/js/games/generators.js';
import { RNG } from '../web/js/rng.js';

let fails = 0;
const fail = (...a) => { fails++; if (fails <= 12) console.log('FAIL', ...a); };

/* ---------- 1. 数列：还原后必须满足某条已知规律 ---------- */
function isArith(a) { const d = a[1] - a[0]; return a.every((v, i) => i === 0 || v - a[i - 1] === d); }
function isGeom(a) { const r = a[1] / a[0]; return Number.isInteger(r) && r > 1 && a.every((v, i) => i === 0 || v === a[i - 1] * r); }
function isFib(a) { return a.every((v, i) => i < 2 || v === a[i - 1] + a[i - 2]); }
function isAlternate(a) {
  const odd = a.filter((_, i) => i % 2 === 0);
  const even = a.filter((_, i) => i % 2 === 1);
  return odd.length < 3 || isArith(odd) || (even.length < 3 || isArith(even));
}
function isSecondDiffConst(a) {
  const d1 = a.slice(1).map((v, i) => v - a[i]);
  const d2 = d1.slice(1).map((v, i) => v - d1[i]);
  return d2.every((v) => v === d2[0]);
}
function isRecur2(a) { // a[n] = 2*a[n-1] + b
  const b = a[1] - 2 * a[0];
  return a.every((v, i) => i < 2 || v === 2 * a[i - 1] + b);
}
function isPrimeSeq(a) {
  const prime = (n) => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
  if (!a.every(prime)) return false;
  const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37];
  for (let s = 0; s + a.length <= primes.length; s++) {
    if (primes.slice(s, s + a.length).every((p, i) => p === a[i])) return true;
  }
  return false;
}
const PREDICATES = { isArith, isGeom, isFib, isAlternate, isSecondDiffConst, isRecur2, isPrimeSeq };

for (const depth of [1, 2, 3]) {
  for (const blanks of depth === 3 ? [2] : [1]) {
    const level = { params: { questions: 8, ruleDepth: depth, blanks } };
    for (let seed = 1; seed <= 120; seed++) {
      const rng = new RNG(seed * 977);
      const item = generators.series(level, rng, 0);
      const promptLine = item.prompt.split('\n').pop();
      const parts = promptLine.split(',').map((s) => s.trim());
      const blanksShown = parts.filter((p) => p === '?').length;
      if (blanksShown !== blanks) fail('series blanks', seed, promptLine);
      const shown = parts.filter((p) => p !== '?').map(Number);
      const ansOpt = item.options[item.answer].text;
      const answers = ansOpt.split(',').map((s) => Number(s.trim()));
      if (answers.length !== blanks || answers.some((n) => !Number.isFinite(n))) {
        fail('series answer parse', seed, ansOpt);
        continue;
      }
      const full = shown.concat(answers);
      const ok = Object.values(PREDICATES).some((fn) => {
        try { return fn(full); } catch { return false; }
      });
      if (!ok) fail('series no rule', depth, seed, full.join(','));
      // 选项唯一
      const texts = item.options.map((o) => o.text);
      if (new Set(texts).size !== texts.length) fail('series dup options', seed, texts);
    }
  }
}

/* ---------- 2. 三段论：答案必须蕴含，干扰项必须不蕴含 ---------- */
const U = [0, 1, 2];
const subsets = [];
for (let m = 0; m < 8; m++) subsets.push(U.filter((x) => (m >> x) & 1));

function parseAtom(text) {
  const t = text.replace(/\s/g, '');
  let m;
  if ((m = /^所有([ABC])都?是([ABC])$/.exec(t))) return { q: 'all', x: m[1], y: m[2] };
  if ((m = /^有些([ABC])是([ABC])$/.exec(t))) return { q: 'some', x: m[1], y: m[2] };
  if ((m = /^没有([ABC])是([ABC])$/.exec(t))) return { q: 'none', x: m[1], y: m[2] };
  if ((m = /^有些([ABC])不是([ABC])$/.exec(t))) return { q: 'somenot', x: m[1], y: m[2] };
  return null;
}

function holds(atom, env) {
  if (!atom) return null;
  const X = env[atom.x];
  const Y = env[atom.y];
  if (atom.q === 'all') return X.every((e) => Y.includes(e));
  if (atom.q === 'some') return X.some((e) => Y.includes(e));
  if (atom.q === 'none') return !X.some((e) => Y.includes(e));
  if (atom.q === 'somenot') return X.some((e) => !Y.includes(e));
  return null;
}

const models = () => {
  const out = [];
  for (const A of subsets) for (const B of subsets) for (const C of subsets) out.push({ A, B, C });
  return out;
};
const ALL_MODELS = models();

function entails(premises, conclusion) {
  const atoms = premises.map(parseAtom);
  const conc = parseAtom(conclusion);
  if (!conc || atoms.some((a) => !a)) return null;
  let sat = 0;
  for (const env of ALL_MODELS) {
    if (atoms.every((a) => holds(a, env))) {
      sat++;
      if (!holds(conc, env)) return false;
    }
  }
  return sat > 0;
}

const sylLevel = { params: { questions: 8, ruleDepth: 1 } };
for (let seed = 1; seed <= 150; seed++) {
  const rng = new RNG(seed * 613);
  const item = generators.syllogism(sylLevel, rng, 0);
  if (!item.prompt.startsWith('已知：')) continue; // 真假话题另测
  const lines = item.prompt.split('\n').filter(Boolean);
  const premises = lines.filter((l) => l !== '以下哪项必然成立？' && l !== '已知：');
  const answerText = item.options[item.answer].text;
  const ent = entails(premises, answerText);
  if (ent !== true) fail('syllogism answer not entailed', seed, premises, answerText, ent);
  // 其他选项不应被蕴含（否则多解）
  for (let i = 0; i < item.options.length; i++) {
    if (i === item.answer) continue;
    const e = entails(premises, item.options[i].text);
    if (e === true) fail('syllogism distractor also entailed', seed, premises, item.options[i].text);
  }
}

/* ---------- 3. 真假话 ---------- */
const truthLevel = { params: { questions: 12, ruleDepth: 3 } };
for (let seed = 1; seed <= 100; seed++) {
  const rng = new RNG(seed * 787);
  const item = generators.syllogism(truthLevel, rng, 0);
  if (!item.prompt.includes('只有一个人说真话')) continue;
  const people = ['甲', '乙', '丙'];
  const lines = item.prompt.split('\n');
  const stmts = [];
  for (const p of people) {
    const line = lines.find((l) => l.startsWith(p + '说：'));
    if (!line) { fail('truth missing stmt', seed, p); continue; }
    const neg = line.includes('不是');
    const target = people.find((q) => line.includes(q + '干'));
    stmts.push({ neg, target: people.indexOf(target) });
  }
  const counts = [0, 1, 2].map((c) => stmts.filter((s) => (s.neg ? s.target !== c : s.target === c)).length);
  const ones = counts.filter((x) => x === 1).length;
  const culprit = counts.findIndex((x) => x === 1);
  if (ones !== 1) fail('truth not unique', seed, counts);
  if (item.options[item.answer].text !== people[culprit]) fail('truth answer mismatch', seed, item.options[item.answer].text, culprit);
}

/* ---------- 4. 天平换算 ---------- */
const puzzleLevel = { params: { questions: 8, ruleDepth: 1, size: 3 } };
for (let seed = 1; seed <= 120; seed++) {
  const rng = new RNG(seed * 331);
  const item = generators.puzzle(puzzleLevel, rng, 0);
  if (!item.prompt.includes('1 个甲 =')) continue;
  const nums = [...item.prompt.matchAll(/= (\d+) 个/g)].map((m) => Number(m[1]));
  if (nums.length !== 3) { fail('balance parse', seed, item.prompt); continue; }
  const expected = nums[0] * nums[1] * nums[2];
  const ans = Number(item.options[item.answer].text);
  if (ans !== expected) fail('balance answer', seed, nums, ans, expected);
}



/* ---------- 5. 立方体展开图：独立折叠计算相对面 ---------- */
const NET = [[0, 1, '甲'], [1, 1, '乙'], [2, 1, '丙'], [1, 0, '丁'], [1, 2, '戊'], [1, 3, '己']];
function foldNet() {
  const key = (x, y) => x + ',' + y;
  const map = new Map(NET.map(([x, y, label]) => [key(x, y), label]));
  const start = NET[0];
  const seen = new Map();
  const queue = [{ x: start[0], y: start[1], u: [1, 0, 0], v: [0, 1, 0], w: [0, 0, 1] }];
  seen.set(key(start[0], start[1]), queue[0]);
  const neg = (a) => a.map((n) => -n);
  const same = (a, b) => a.every((n, i) => n === b[i]);
  while (queue.length) {
    const cur = queue.shift();
    const moves = [
      { dx: 1, dy: 0, nw: cur.u, nu: neg(cur.w), nv: cur.v },
      { dx: -1, dy: 0, nw: neg(cur.u), nu: cur.w, nv: cur.v },
      { dx: 0, dy: -1, nw: cur.v, nu: cur.u, nv: neg(cur.w) },
      { dx: 0, dy: 1, nw: neg(cur.v), nu: cur.u, nv: cur.w },
    ];
    for (const m of moves) {
      const nx = cur.x + m.dx;
      const ny = cur.y + m.dy;
      if (!map.has(key(nx, ny))) continue;
      if (seen.has(key(nx, ny))) continue;
      const node = { x: nx, y: ny, u: m.nu, v: m.nv, w: m.nw };
      seen.set(key(nx, ny), node);
      queue.push(node);
    }
  }
  const faces = [...seen.entries()].map(([k, n]) => ({ label: map.get(k), w: n.w }));
  const pairs = {};
  for (const a of faces) {
    for (const b of faces) {
      if (a.label !== b.label && same(a.w, neg(b.w))) pairs[a.label] = b.label;
    }
  }
  return pairs;
}
const OPP = foldNet();

const spatialLevel = { params: { questions: 8, ruleDepth: 3 } };
let netCount = 0;
for (let seed = 1; seed <= 200; seed++) {
  const rng = new RNG(seed * 449);
  const item = generators.spatial(spatialLevel, rng, 0);
  const m = /与「(.)」相对的是/.exec(item.prompt);
  if (!m) continue;
  netCount++;
  const asked = m[1];
  const expect = OPP[asked];
  const got = item.options[item.answer].text;
  if (got !== expect) fail('cube net opposite', seed, asked, got, expect);
}
if (netCount < 20) fail('cube net not covered', netCount);
console.log('cube-net items checked:', netCount, 'pairs:', JSON.stringify(OPP));

console.log(fails === 0 ? 'LOGIC CHECKS OK' : 'LOGIC CHECK FAILURES: ' + fails);
