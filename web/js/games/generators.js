// 逻辑题目生成器：数列、矩阵、命题、类比、空间、综合谜题
// 每题返回 { prompt, options:[{text}|{draw}], answer, cols, canvasDraw?, cw, ch }

const LETTERS = ['A', 'B', 'C'];

function shufflePick(rng, arr, n) { return rng.shuffle(arr).slice(0, n); }

function uniqueOptions(correct, distractors, rng) {
  const set = new Set([correct]);
  const out = [correct];
  for (const d of distractors) {
    if (out.length >= 4) break;
    if (set.has(d)) continue;
    set.add(d);
    out.push(d);
  }
  return rng.shuffle(out);
}

/* ============ 1. 数列规律 ============ */
function seqArith(rng, depth) {
  const a = 1 + rng.int(12);
  const d = (1 + rng.int(6)) * (rng.bool(0.2) ? -1 : 1);
  const len = 6;
  return Array.from({ length: len }, (_, i) => a + i * d);
}
function seqGeom(rng) {
  const a = 1 + rng.int(4);
  const r = rng.bool(0.5) ? 2 : 3;
  return Array.from({ length: 6 }, (_, i) => a * Math.pow(r, i));
}
function seqSquare(rng) {
  const c = rng.bool(0.5) ? 1 : 2;
  const start = 1 + rng.int(3);
  return Array.from({ length: 6 }, (_, i) => Math.pow(start + i, 2) + c);
}
function seqSecond(rng) {
  const a = 2 + rng.int(10);
  const d = 1 + rng.int(5);
  const dd = 1 + rng.int(3);
  const out = [a];
  let cur = a, delta = d;
  for (let i = 1; i < 6; i++) { cur += delta; delta += dd; out.push(cur); }
  return out;
}
function seqFib(rng) {
  const a = 1 + rng.int(4);
  const b = a + 1 + rng.int(4);
  const out = [a, b];
  for (let i = 2; i < 6; i++) out.push(out[i - 1] + out[i - 2]);
  return out;
}
function seqAlt(rng) {
  const a1 = 1 + rng.int(9), d1 = 1 + rng.int(4);
  const a2 = 2 + rng.int(20), d2 = 2 + rng.int(6);
  const out = [];
  for (let i = 0; i < 7; i++) out.push(i % 2 === 0 ? a1 + (i / 2) * d1 : a2 + ((i - 1) / 2) * d2);
  return out;
}
function seqRecur(rng) {
  const k = 2;
  let cur = 1 + rng.int(4);
  const b = 1 + rng.int(5);
  const out = [cur];
  for (let i = 1; i < 6; i++) { cur = cur * k + b; out.push(cur); }
  return out;
}
function seqPrime(rng) {
  const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37];
  const start = rng.int(3);
  return primes.slice(start, start + 6);
}

function genSeries(level, rng) {
  const depth = level.params.ruleDepth || 1;
  const blanks = level.params.blanks || 1;
  const makers = depth <= 1 ? [seqArith, seqGeom, seqSquare]
    : depth === 2 ? [seqSecond, seqAlt, seqFib, seqArith]
      : [seqRecur, seqAlt, seqSecond, seqPrime];
  const maker = rng.pick(makers);
  const terms = maker(rng, depth);
  const shown = terms.slice(0, terms.length - blanks);
  const answers = terms.slice(terms.length - blanks);

  const fmt = (n) => String(n);
  const prompt = shown.map(fmt).join(',  ') + ',  ' + Array(blanks).fill('?').join(',  ');

  const answerText = answers.map(fmt).join(', ');
  const cands = [];
  if (blanks === 1) {
    const v = answers[0];
    const step = terms[1] - terms[0];
    const pool = [v + 1, v - 1, v + 2, v - 2, v + 3, v * 2, v + step, v - step, v + step * 2];
    for (const d of pool) {
      const t = fmt(d);
      if (d !== v && !cands.includes(t)) cands.push(t);
    }
  } else {
    const v1 = answers[0], v2 = answers[1];
    const delta = v2 - v1;
    cands.push([v1 + 1, v2 + 1].map(fmt).join(', '));
    cands.push([v1, v2 - 1].map(fmt).join(', '));
    cands.push([v1 - 1, v2 + 1].map(fmt).join(', '));
    cands.push([v1 + delta, v2 + delta].map(fmt).join(', '));
  }
  const opts = uniqueOptions(answerText, cands, rng);
  return {
    prompt: '按规律补全：\n' + prompt,
    options: opts.map((t) => ({ text: t })),
    answer: opts.indexOf(answerText),
    cols: 2,
  };
}

/* ============ 2. 矩阵推理 ============ */
const SHAPES = ['circle', 'square', 'triangle'];
const MCOLORS = ['#22d3ee', '#a855f7', '#fbbf24'];

function drawShape(g, x, y, r, shape, color) {
  g.fillStyle = color;
  g.beginPath();
  if (shape === 'circle') g.arc(x, y, r, 0, Math.PI * 2);
  else if (shape === 'square') g.rect(x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76);
  else {
    g.moveTo(x, y - r);
    g.lineTo(x + r * 0.95, y + r * 0.78);
    g.lineTo(x - r * 0.95, y + r * 0.78);
    g.closePath();
  }
  g.fill();
}

function drawMatrixCell(g, x, y, size, cell) {
  const gap = size * 0.06;
  const n = cell.count;
  const r = n === 1 ? size * 0.3 : n === 2 ? size * 0.19 : size * 0.15;
  let pts;
  if (n === 1) pts = [[0, 0]];
  else if (n === 2) pts = [[-size * 0.22, 0], [size * 0.22, 0]];
  else pts = [[-size * 0.24, size * 0.16], [0, -size * 0.2], [size * 0.24, size * 0.16]];
  for (const [dx, dy] of pts) drawShape(g, x + dx, y + dy, r, cell.shape, MCOLORS[cell.color]);
}

function cellKey(c) { return c.shape + '|' + c.color + '|' + c.count; }

function genMatrix(level, rng) {
  const rules = level.params.rules || 1;
  const baseShape = rng.int(3);
  const baseColor = rng.int(3);
  const cells = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      let shape, color, count;
      if (rules === 1) {
        shape = SHAPES[(baseShape + c) % 3];
        color = baseColor;
        count = 1;
      } else if (rules === 2) {
        shape = SHAPES[(baseShape + c) % 3];
        color = baseColor;
        count = r + 1;
      } else {
        shape = SHAPES[(baseShape + c + r) % 3];
        color = (baseColor + c) % 3;
        count = r + 1;
      }
      cells.push({ shape, color, count, r, c });
    }
  }
  const answerCell = cells[8];

  const makeOpt = (cell) => ({
    draw: (g, w, h) => {
      g.fillStyle = '#0d1524';
      g.fillRect(0, 0, w, h);
      drawMatrixCell(g, w / 2, h / 2, w * 0.9, cell);
    },
  });

  const distractorCells = [];
  const sIdx = SHAPES.indexOf(answerCell.shape);
  for (let d = 1; d <= 2; d++) {
    const shape = SHAPES[(sIdx + d) % 3];
    const color = (answerCell.color + d) % 3;
    const count = ((answerCell.count - 1 + d) % 3) + 1;
    distractorCells.push({ ...answerCell, shape });
    distractorCells.push({ ...answerCell, color });
    distractorCells.push({ ...answerCell, count });
    distractorCells.push({ ...answerCell, shape, color });
    distractorCells.push({ ...answerCell, shape, count });
  }
  const wantOpts = level.params.options || 6;
  const pool = [answerCell];
  for (const d of rng.shuffle(distractorCells)) {
    if (pool.length >= wantOpts) break;
    if (!pool.some((x) => cellKey(x) === cellKey(d))) pool.push(d);
  }
  const order = rng.shuffle(pool);

  return {
    prompt: '选出缺失的图形',
    cw: 320,
    ch: 320,
    canvasDraw: (g, w, h) => {
      const pad = w * 0.04;
      const cs = (w - pad * 2) / 3;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const x = pad + c * cs, y = pad + r * cs;
          g.fillStyle = '#0d1524';
          g.strokeStyle = 'rgba(255,255,255,.08)';
          g.lineWidth = 1.5;
          g.beginPath();
          g.roundRect ? g.roundRect(x + 3, y + 3, cs - 6, cs - 6, 10) : g.rect(x + 3, y + 3, cs - 6, cs - 6);
          g.fill();
          g.stroke();
          if (r === 2 && c === 2) {
            g.fillStyle = 'rgba(154,168,196,.7)';
            g.font = `700 ${Math.round(cs * 0.4)}px -apple-system,sans-serif`;
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText('?', x + cs / 2, y + cs / 2);
          } else {
            drawMatrixCell(g, x + cs / 2, y + cs / 2, cs * 0.8, cells[r * 3 + c]);
          }
        }
      }
    },
    options: order.map(makeOpt),
    answer: order.indexOf(answerCell),
    cols: 3,
  };
}

/* ============ 3. 命题逻辑 ============ */
const FORMS = [
  {
    premises: ['所有 A 都是 B', '所有 B 都是 C'],
    valid: '所有 A 都是 C',
    invalid: ['所有 C 都是 A', '有些 A 不是 C', '有些 C 不是 A'],
  },
  {
    premises: ['所有 A 都是 B', '有些 C 是 A'],
    valid: '有些 C 是 B',
    invalid: ['所有 C 都是 B', '有些 B 不是 C', '所有 A 都是 C'],
  },
  {
    premises: ['所有 A 都是 B', '没有 B 是 C'],
    valid: '没有 A 是 C',
    invalid: ['有些 A 是 C', '所有 C 都是 A', '有些 C 是 A'],
  },
  {
    premises: ['有些 A 是 B', '所有 B 都是 C'],
    valid: '有些 A 是 C',
    invalid: ['所有 A 都是 C', '没有 A 是 C', '所有 C 都是 A'],
  },
  {
    premises: ['所有 A 都是 B', '有些 C 不是 B'],
    valid: '有些 C 不是 A',
    invalid: ['有些 C 是 A', '所有 C 都是 A', '没有 C 是 A'],
  },
];

function genTruthTeller(rng) {
  const people = ['甲', '乙', '丙'];
  for (let attempt = 0; attempt < 400; attempt++) {
    const culprit = rng.int(3);
    const stmts = people.map(() => {
      const target = rng.int(3);
      const neg = rng.bool(0.5);
      return { target, neg };
    });
    const truthCount = (c) => stmts.filter((s) => (s.neg ? s.target !== c : s.target === c)).length;
    const counts = [0, 1, 2].map(truthCount);
    const ones = counts.filter((x) => x === 1).length;
    if (counts[culprit] !== 1 || ones !== 1) continue;
    const text = stmts.map((s, i) => `${people[i]}说：${s.neg ? '不是' : '是'}${people[s.target]}干的。`);
    const opts = people.slice();
    return {
      prompt: '三人中只有一个人说真话。\n' + text.join('\n') + '\n是谁干的？',
      options: opts.map((t) => ({ text: t })),
      answer: culprit,
      cols: 3,
    };
  }
  return {
    prompt: '三人中只有一个人说真话。\n甲说：是乙干的。\n乙说：不是丙干的。\n丙说：是甲干的。\n是谁干的？',
    options: people.map((t) => ({ text: t })),
    answer: 2,
    cols: 3,
  };
}

function genSyllogism(level, rng) {
  const depth = level.params.ruleDepth || 1;
  if (depth >= 3 && rng.bool(0.45)) return genTruthTeller(rng);
  const form = rng.pick(FORMS.slice(0, depth <= 1 ? 3 : 5));
  const opts = uniqueOptions(form.valid, form.invalid, rng);
  return {
    prompt: '已知：\n' + form.premises.join('\n') + '\n以下哪项必然成立？',
    options: opts.map((t) => ({ text: t })),
    answer: opts.indexOf(form.valid),
    cols: 1,
  };
}

/* ============ 4. 类比推理 ============ */
const ANALOGY = [
  { rel: '种属', pairs: [['苹果', '水果'], ['玫瑰', '花'], ['老虎', '动物'], ['沙发', '家具'], ['钢琴', '乐器']] },
  { rel: '功能', pairs: [['笔', '写字'], ['刀', '切割'], ['镜子', '照影'], ['钥匙', '开锁'], ['伞', '挡雨']] },
  { rel: '部分整体', pairs: [['手指', '手'], ['车轮', '汽车'], ['叶子', '树'], ['屏幕', '手机'], ['房间', '房子']] },
  { rel: '反义', pairs: [['冷', '热'], ['快', '慢'], ['高', '低'], ['明亮', '昏暗'], ['开始', '结束']] },
  { rel: '因果', pairs: [['下雨', '地湿'], ['熬夜', '疲惫'], ['努力', '进步'], ['火', '烟'], ['运动', '出汗']] },
  { rel: '顺序', pairs: [['春', '夏'], ['播种', '收获'], ['起跑', '冲刺'], ['原料', '成品'], ['问题', '答案']] },
];

function genAnalogy(level, rng) {
  const depth = level.params.ruleDepth || 1;
  const relIdx = rng.int(ANALOGY.length);
  const rel = ANALOGY[relIdx];
  const [p1, p2] = rng.shuffle(rel.pairs).slice(0, 2);
  const answerWord = p2[1];
  const others = [];
  for (let i = 0; i < ANALOGY.length; i++) {
    if (i === relIdx) continue;
    for (const pr of ANALOGY[i].pairs) others.push(pr[1]);
  }
  const cands = shufflePick(rng, others, 6).filter((w) => w !== answerWord);
  const opts = uniqueOptions(answerWord, cands, rng);
  return {
    prompt: `${p1[0]} 之于 ${p1[1]}，如同 ${p2[0]} 之于 ？`,
    options: opts.map((t) => ({ text: t })),
    answer: opts.indexOf(answerWord),
    cols: 2,
    sub: depth >= 3 ? '注意识别关系类型' : '',
  };
}

/* ============ 5. 空间推理 ============ */
function drawF(g, w, h, rotDeg, mirrored) {
  const s = Math.min(w, h) * 0.34;
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate((rotDeg * Math.PI) / 180);
  g.scale(mirrored ? -1 : 1, 1);
  g.fillStyle = '#22d3ee';
  g.strokeStyle = 'rgba(34,211,238,.35)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-s * 0.55, -s);
  g.lineTo(-s * 0.05, -s);
  g.lineTo(-s * 0.05, s * 0.15);
  g.lineTo(s * 0.75, s * 0.15);
  g.lineTo(s * 0.75, s * 0.62);
  g.lineTo(-s * 0.55, s * 0.62);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#a855f7';
  g.beginPath();
  g.arc(s * 0.35, s * 0.38, s * 0.13, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function genSpatial(level, rng) {
  const depth = level.params.ruleDepth || 1;
  const type = depth <= 1 ? rng.pick(['rotate', 'mirror', 'series'])
    : rng.pick(['rotate', 'mirror', 'series', 'net']);

  if (type === 'net') {
    const letters = ['甲', '乙', '丙', '丁', '戊', '己'];
    const pick = rng.int(3);
    // 十字展开图：中间一列 4 面（丁/乙/戊/己），左右两翼（甲/丙）相对
    const pairs = [['甲', '丙'], ['丁', '戊'], ['乙', '己']];
    const [a, b] = pairs[pick];
    const ask = rng.bool(0.5) ? a : b;
    const ans = ask === a ? b : a;
    const opts = uniqueOptions(ans, letters.filter((x) => x !== ans), rng).slice(0, 4);
    return {
      prompt: `展开图折成立方体后，与「${ask}」相对的是？`,
      cw: 300,
      ch: 200,
      canvasDraw: (g, w, h) => {
        const cs = Math.min(w, h) / 3.4;
        const ox = (w - cs * 3) / 2, oy = (h - cs * 3) / 2;
        const layout = [[0, 1, '甲'], [1, 1, '乙'], [2, 1, '丙'], [1, 0, '丁'], [1, 2, '戊'], [1, 3, '己']];
        for (const [cx, cy, label] of layout) {
          const x = ox + cx * cs, y = oy + cy * cs;
          g.fillStyle = '#12203a';
          g.strokeStyle = 'rgba(255,255,255,.18)';
          g.lineWidth = 1.5;
          g.beginPath();
          g.rect(x + 2, y + 2, cs - 4, cs - 4);
          g.fill();
          g.stroke();
          g.fillStyle = '#eaf0ff';
          g.font = `700 ${Math.round(cs * 0.4)}px -apple-system,sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(label, x + cs / 2, y + cs / 2);
        }
      },
      options: opts.map((t) => ({ text: t })),
      answer: opts.indexOf(ans),
      cols: 2,
    };
  }

  if (type === 'series') {
    const step = 30 + rng.int(3) * 15;
    const base = rng.int(4) * 15;
    const next = base + step * 3;
    const mk = (rot, mir) => ({
      draw: (g, w, h) => {
        g.fillStyle = '#0d1524';
        g.fillRect(0, 0, w, h);
        drawF(g, w, h, rot, mir);
      },
    });
    const pool = [mk(next, false), mk(next + 90, false), mk(next, true), mk(next - step, false), mk(next + 45, true)];
    const order = rng.shuffle([pool[0], pool[1], pool[2], pool[3]]);
    return {
      prompt: '图形按固定角度顺时针旋转，下一个是？',
      cw: 300,
      ch: 110,
      canvasDraw: (g, w, h) => {
        const cw = w / 4;
        for (let i = 0; i < 3; i++) {
          g.save();
          g.translate(i * cw, 0);
          drawF(g, cw, h, base + step * i, false);
          g.restore();
        }
        g.fillStyle = 'rgba(154,168,196,.8)';
        g.font = `700 ${Math.round(h * 0.4)}px -apple-system,sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('?', (w / 4) * 3.5, h / 2);
      },
      options: order.map((o) => o),
      answer: order.indexOf(pool[0]),
      cols: 4,
    };
  }

  const angle = rng.pick([90, 180, 270]);
  const mirrored = type === 'mirror';
  const mk = (rot, mir) => ({
    draw: (g, w, h) => {
      g.fillStyle = '#0d1524';
      g.fillRect(0, 0, w, h);
      drawF(g, w, h, rot, mir);
    },
  });
  const correct = mk(mirrored ? 0 : angle, mirrored);
  const pool = [correct, mk(angle, !mirrored), mk((angle + 90) % 360, mirrored), mk((angle + 180) % 360, false)];
  const order = rng.shuffle(pool);
  return {
    prompt: mirrored ? '左图沿竖直轴镜像后是？' : `左图顺时针旋转 ${angle}° 后是？`,
    cw: 300,
    ch: 96,
    canvasDraw: (g, w, h) => {
      drawF(g, w * 0.45, h, 0, false);
      g.strokeStyle = 'rgba(255,255,255,.18)';
      g.setLineDash([5, 5]);
      g.beginPath();
      g.moveTo(w * 0.5, 6);
      g.lineTo(w * 0.5, h - 6);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = 'rgba(154,168,196,.8)';
      g.font = `700 ${Math.round(h * 0.34)}px -apple-system,sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('?', w * 0.78, h / 2);
    },
    options: order,
    answer: order.indexOf(correct),
    cols: 4,
  };
}

/* ============ 6. 综合谜题 ============ */
function genLatin(level, rng) {
  const n = (level.params.size || 3);
  const symbols = ['●', '▲', '■', '◆'].slice(0, n);
  const perm = rng.shuffle([...Array(n).keys()]);
  const grid = [];
  for (let r = 0; r < n; r++) {
    const row = [];
    for (let c = 0; c < n; c++) row.push(symbols[perm[(r + c) % n]]);
    grid.push(row);
  }
  const br = rng.int(n), bc = rng.int(n);
  const answer = grid[br][bc];
  const opts = uniqueOptions(answer, symbols.filter((s) => s !== answer), rng).slice(0, 4);
  return {
    prompt: '按“每行每列不重复”补全空格',
    cw: 280,
    ch: 280,
    canvasDraw: (g, w) => {
      const pad = w * 0.06;
      const cs = (w - pad * 2) / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const x = pad + c * cs, y = pad + r * cs;
          g.fillStyle = r === br && c === bc ? 'rgba(34,211,238,.12)' : '#0d1524';
          g.strokeStyle = 'rgba(255,255,255,.14)';
          g.lineWidth = 1.5;
          g.beginPath();
          g.rect(x, y, cs, cs);
          g.fill();
          g.stroke();
          g.fillStyle = '#eaf0ff';
          g.font = `700 ${Math.round(cs * 0.42)}px -apple-system,sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(r === br && c === bc ? '?' : grid[r][c], x + cs / 2, y + cs / 2);
        }
      }
    },
    options: opts.map((t) => ({ text: t })),
    answer: opts.indexOf(answer),
    cols: 4,
  };
}

function genBalance(level, rng) {
  const a = 2 + rng.int(3);
  const b = 2 + rng.int(3);
  const c = 2 + rng.int(2);
  const total = a * b * c;
  const answer = String(total);
  const cands = [String(total + b), String(total - c), String(a * b), String(total + a)];
  const opts = uniqueOptions(answer, cands, rng);
  return {
    prompt: `1 个甲 = ${a} 个乙\n1 个乙 = ${b} 个丙\n1 个丙 = ${c} 个丁\n那么 1 个甲 = 几个丁？`,
    options: opts.map((t) => ({ text: t })),
    answer: opts.indexOf(answer),
    cols: 2,
  };
}

const ZEBRA_PEOPLE = ['甲', '乙', '丙'];
const ZEBRA_COLORS = ['红', '蓝', '绿'];
const ZEBRA_PETS = ['猫', '狗', '鱼'];

function zebraSolve(clues) {
  const results = [];
  for (const cp of permute([0, 1, 2])) {
    for (const ct of permute([0, 1, 2])) {
      const colorOf = (p) => cp[p];
      const petOf = (p) => ct[p];
      if (clues.every((f) => f({ colorOf, petOf }))) results.push({ colorOf, petOf });
    }
  }
  return results;
}
function permute(arr) {
  if (arr.length <= 1) return [arr];
  const out = [];
  arr.forEach((v, i) => {
    const rest = arr.slice(0, i).concat(arr.slice(i + 1));
    for (const p of permute(rest)) out.push([v, ...p]);
  });
  return out;
}

function genZebra(level, rng) {
  for (let t = 0; t < 300; t++) {
    const cp = rng.shuffle([0, 1, 2]); // 每个人喜欢的颜色
    const ct = rng.shuffle([0, 1, 2]); // 每个人养的宠物
    const p1 = rng.int(3);
    let p2 = rng.int(3);
    if (p2 === p1) p2 = (p2 + 1) % 3;
    const colorIdx = rng.int(3);
    const owner = cp.indexOf(colorIdx);
    const petIdx = ct[owner];

    const clues = [
      ({ petOf }) => petOf(p1) === ct[p1],
      ({ colorOf }) => colorOf(p2) === cp[p2],
      ({ petOf }) => petOf(owner) === petIdx,
    ];
    const texts = [
      `${ZEBRA_PEOPLE[p1]}养${ZEBRA_PETS[ct[p1]]}`,
      `${ZEBRA_PEOPLE[p2]}喜欢${ZEBRA_COLORS[cp[p2]]}`,
      `喜欢${ZEBRA_COLORS[colorIdx]}的人养${ZEBRA_PETS[petIdx]}`,
    ];

    const sols = zebraSolve(clues);
    if (sols.length !== 1) continue;

    const ask = rng.int(3);
    const ans = ZEBRA_PETS[ct[ask]];
    const opts = ZEBRA_PETS.slice();
    return {
      prompt: `三人分别喜欢红/蓝/绿，分别养猫/狗/鱼（各不相同）。\n已知：${texts.join('；')}。\n${ZEBRA_PEOPLE[ask]}养什么？`,
      options: opts.map((x) => ({ text: x })),
      answer: opts.indexOf(ans),
      cols: 3,
    };
  }
  return {
    prompt: '三人分别喜欢红/蓝/绿，分别养猫/狗/鱼（各不相同）。\n已知：甲养狗；乙喜欢蓝；喜欢红的人养鱼。\n丙养什么？',
    options: ZEBRA_PETS.map((x) => ({ text: x })),
    answer: 0,
    cols: 3,
  };
}

function genPuzzle(level, rng) {
  const depth = level.params.ruleDepth || 1;
  const type = depth <= 1 ? rng.pick(['latin', 'balance'])
    : depth === 2 ? rng.pick(['latin', 'balance', 'zebra'])
      : rng.pick(['latin', 'zebra', 'balance']);
  if (type === 'latin') return genLatin(level, rng);
  if (type === 'balance') return genBalance(level, rng);
  return genZebra(level, rng);
}

export const generators = {
  series: genSeries,
  matrix: genMatrix,
  syllogism: genSyllogism,
  analogy: genAnalogy,
  spatial: genSpatial,
  puzzle: genPuzzle,
};
