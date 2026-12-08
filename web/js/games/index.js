// 游戏注册表：新增玩法只需在此登记
import * as nback from './nback.js';
import * as gonogo from './gonogo.js';
import * as stroop from './stroop.js';
import * as switching from './switching.js';
import * as wmshelf from './wmshelf.js';
import * as numbers from './numbers.js';
import { createMCQ } from './mcq.js';
import { generators } from './generators.js';

function logicModule(id, def) {
  return {
    meta: {
      id,
      mode: 'logic',
      dims: ['logic'],
      howTo: def.howTo,
      name: def.name,
      short: def.short,
      glyph: def.glyph,
      tagline: def.tagline,
    },
    create: (host, ctx) => createMCQ(host, ctx, generators[id]),
  };
}

export const GAMES = {
  nback,
  numbers,
  gonogo,
  stroop,
  switching,
  wmshelf,
  series: logicModule('series', {
    name: '数列规律',
    short: 'Series',
    glyph: '⋯',
    tagline: '从数字里找出那条规则',
    howTo: ['给出一个有规律的数列，末尾缺一到两项。', '从选项中选出能让规律成立的答案。', '难度越高，规律层数越多（如二阶差、交替、递推）。'],
  }),
  matrix: logicModule('matrix', {
    name: '矩阵推理',
    short: 'Matrix',
    glyph: '▦',
    tagline: '九宫格里缺的那块',
    howTo: ['3×3 的图形矩阵缺了右下角。', '观察每一行、每一列的变化规则（形状/数量/颜色）。', '选出同时满足所有规则的图形。'],
  }),
  syllogism: logicModule('syllogism', {
    name: '命题逻辑',
    short: 'Logic',
    glyph: '⊃',
    tagline: '前提为真，什么必然成立',
    howTo: ['给出两到三条前提。', '选出在所有情况下都必然成立的结论。', '挑战档会出现真假话推理。'],
  }),
  analogy: logicModule('analogy', {
    name: '类比推理',
    short: 'Analogy',
    glyph: '≅',
    tagline: '找出两对词之间的同一种关系',
    howTo: ['A 之于 B，如同 C 之于？', '先判断 A 与 B 的关系类型，再找同关系的选项。', '干扰项通常来自同领域但关系不同。'],
  }),
  spatial: logicModule('spatial', {
    name: '空间推理',
    short: 'Spatial',
    glyph: '◇',
    tagline: '旋转、镜像、折叠',
    howTo: ['判断图形旋转/镜像后的样子。', '或根据展开图推断立方体相对面。', '用手指在屏幕上比划一下会有帮助。'],
  }),
  puzzle: logicModule('puzzle', {
    name: '综合谜题',
    short: 'Puzzle',
    glyph: '⌘',
    tagline: '多条线索同时满足',
    howTo: ['补全拉丁方阵中的空格。', '或根据线索推断谁养什么、谁喜欢什么颜色。', '也可以是天平换算。'],
  }),
};

export const MODES = {
  pfc: {
    id: 'pfc',
    name: '前额叶训练',
    sub: '工作记忆 · 抑制控制 · 认知灵活',
    games: ['nback', 'numbers', 'gonogo', 'stroop', 'switching', 'wmshelf'],
  },
  logic: {
    id: 'logic',
    name: '逻辑能力训练',
    sub: '演绎 · 归纳 · 类比 · 空间 · 综合',
    games: ['series', 'matrix', 'syllogism', 'analogy', 'spatial', 'puzzle'],
  },
};

export function gameMeta(id) {
  return GAMES[id] ? GAMES[id].meta : null;
}
