// 生成器离线校验：检查每类题目的选项数与答案合法性
import { generators } from '../web/js/games/generators.js';
import { RNG } from '../web/js/rng.js';

const levels = [
  { game: 'series', params: { questions: 8, ruleDepth: 1, blanks: 1 } },
  { game: 'series', params: { questions: 12, ruleDepth: 3, blanks: 2 } },
  { game: 'matrix', params: { questions: 8, rules: 1, options: 6 } },
  { game: 'matrix', params: { questions: 10, rules: 2, options: 8 } },
  { game: 'matrix', params: { questions: 12, rules: 3, options: 8 } },
  { game: 'syllogism', params: { questions: 8, ruleDepth: 1 } },
  { game: 'syllogism', params: { questions: 12, ruleDepth: 3 } },
  { game: 'analogy', params: { questions: 8, ruleDepth: 1 } },
  { game: 'analogy', params: { questions: 12, ruleDepth: 3 } },
  { game: 'spatial', params: { questions: 8, ruleDepth: 1 } },
  { game: 'spatial', params: { questions: 12, ruleDepth: 3 } },
  { game: 'puzzle', params: { questions: 8, ruleDepth: 1 } },
  { game: 'puzzle', params: { questions: 12, ruleDepth: 3 } },
];

let bad = 0;
for (const lv of levels) {
  const counts = new Map();
  for (let seed = 1; seed <= 60; seed++) {
    const rng = new RNG(seed * 7919);
    const item = generators[lv.game](lv, rng, 0);
    const n = item.options.length;
    counts.set(n, (counts.get(n) || 0) + 1);
    if (!(item.answer >= 0 && item.answer < n)) { console.log('BAD ANSWER', lv.game, seed); bad++; }
    if (n < 2) { console.log('TOO FEW OPTIONS', lv.game, seed); bad++; }
    const texts = item.options.filter((o) => o.text !== undefined).map((o) => o.text);
    if (new Set(texts).size !== texts.length) { console.log('DUP OPTIONS', lv.game, seed, texts); bad++; }
  }
  console.log(lv.game, JSON.stringify([...counts.entries()]));
}
console.log(bad === 0 ? 'ALL OK' : 'FAILURES ' + bad);
