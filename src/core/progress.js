// 章・研究・店・区画の表（docs/plan.md「売る・買う・研究」「章と研究」）。
// 数（研究の数・褒美・値段）はお手本のボット（tools/campaign.mjs）で直す出発点。

// 盤：最後まで広げて 80×48。区画は 16×8 で 5 列 × 6 段。最初は左下の 2×2 区画（32×16）
export const GAME_W = 80;
export const GAME_H = 48;
export const SEC_W = 16;
export const SEC_H = 8;
export const SEC_COLS = GAME_W / SEC_W;
export const SEC_ROWS = GAME_H / SEC_H;
export const START_SECTIONS = [
  [0, 4],
  [1, 4],
  [0, 5],
  [1, 5],
];
export const START_COINS = 200;

// 区画の値段。下の2段（最初の段の横）は銀だけ。上の段は4章から、銀と作った物。
// 5e：上の段は、その章の工房の物を売って数分（4章 約 600 銀/分・5章 約 2000・6章 約 3000）で買える値段にした。銀をためる目当て
const SEC_SILVER = [
  // 段 0（いちばん下）〜 5（いちばん上）、列 0〜4
  [0, 0, 180, 360, 600],
  [0, 0, 240, 450, 720],
  [1000, 1200, 1500, 1900, 2250],
  [1750, 2000, 2400, 2750, 3250],
  [2750, 3100, 3500, 4000, 4500],
  [4000, 4500, 5000, 5750, 6500],
];
const SEC_ITEMS = [null, null, { cloth: 4 }, { pane: 8 }, { cloth: 8, pane: 8 }, { brocade: 4 }];
export function sectionLevel(sy) {
  return SEC_ROWS - 1 - sy;
}
export function sectionCost(sx, sy) {
  const lv = sectionLevel(sy);
  return { coins: SEC_SILVER[lv][sx], items: SEC_ITEMS[lv] ?? {}, upper: lv >= 2 };
}

// 道具の値段（壁はただで何個でも）
// 天窓に使う物（外すと戻る）
export const SKYLIGHT_COST = { lens: 4, leaf: 4 };
export const TOOL_PRICE = { wall: 0, sell: 20, desk: 20, feeder: 30, grate: 4, store: 40, slope: 4, skylight: 0 };

// 章。start：章の始めに開く物。journal：研究日誌（2〜3行、人物は出さない）
export const CHAPTERS = [
  {
    n: 1,
    name: '素の錬金',
    start: { alch: ['undine'], tool: ['wall', 'desk', 'feeder'] },
    journal: [
      '郊外の古い工房を借りた。百年前の錬金素材は、いまは店で安く買える。',
      'まずは素の錬金素材を手で落として、何が起きるかを確かめる。作った物を研究机に入れると研究が進む。',
      '右の「今やること」に見本の形がある。点線のマスに置き、↓ の所に落とせばよい。',
    ],
  },
  {
    n: 2,
    name: 'エーテル付与',
    start: { tool: ['store'], flags: ['enchant'] },
    journal: [
      '燃やした茎から、紫のもやが立った。これがエーテルらしい。',
      '付与剤を付けて置いた錬金素材は、もやを吸って働き続ける。ここからは、手を離しても回る工房を作る。',
    ],
  },
  {
    n: 3,
    name: '運ぶ',
    start: { alch: ['hermes'], tool: ['slope'] },
    journal: ['工房が手狭になってきた。物を横へ、上へ運べれば、もっと広く使える。', '星砂は止まると砂になる。砂は火で溶けるだろうか。'],
  },
  {
    n: 4,
    name: '合わせる',
    start: { alch: ['slime'], flags: ['upper'] },
    journal: [
      'スライムゼリーは、隣り合った2つの物を1つに合わせる。何と何が合うかは、合わせ表に書いておいた。',
      '上の階も借りられることになった。広げるには銀と、作った布や板が要る。',
    ],
  },
  {
    n: 5,
    name: '金と刻印',
    start: { alch: ['lead', 'stone'] },
    journal: [
      '鉛と賢者の石が届いた。素の石を鉛の山に落とすと、つながった鉛が一気に金になる。付与した石は、隣の物を1拍に1つずつ金の姿に変えるらしい。',
      '金を薄く切れば金箔になる。金箔で錬金素材に刻印を付ければ、決めた属性の物にだけ働くようになる。',
    ],
  },
  {
    n: 6,
    name: '星の種',
    start: { tool: ['skylight'] },
    journal: [
      '古い言い伝えでは、星の種は5つの系統を3段で合わせて作る。星の瓶と命の水で星の雫、雫とレンズで星の核、核と錦で星の種。',
      '星の種を天窓から空へ上げれば、新しい星が生まれるという。天窓は工房のいちばん上の段にしか開けられない。',
    ],
  },
];

// 研究。needs：研究机に届ける物と数（液体は 8 で1つ）。unlock：開く物。reward：褒美の銀と付与剤と素材（mats は手元に入る）
export const RESEARCH = [
  // 1章 素の錬金
  { id: 'water', ch: 1, name: '水を届ける', needs: { water: 2 }, unlock: { alch: ['dryad'], tool: ['sell'] }, reward: { coins: 30 } },
  { id: 'stem', ch: 1, name: '茎を育てる', needs: { stem: 4 }, unlock: { alch: ['gnome'] }, reward: { coins: 40 } },
  { id: 'fiber', ch: 1, name: '繊維を切る', needs: { fiber: 4 }, unlock: { alch: ['scale'] }, reward: { coins: 40 } },
  { id: 'ice', ch: 1, name: '氷を作る', needs: { ice: 2 }, unlock: { alch: ['salamander'] }, reward: { coins: 40 } },
  { id: 'ash', ch: 1, name: '燃やしてみる', needs: { ash: 2 }, unlock: {}, reward: { coins: 60, agent: 4 } },
  // 2章 エーテル付与
  { id: 'furnace', ch: 2, name: '付与の火種', needs: { ash: 8 }, unlock: { tool: ['grate'] }, reward: { coins: 60, agent: 3 } },
  { id: 'vine', ch: 2, name: '付与のつる', needs: { stem: 120 }, unlock: {}, reward: { coins: 80, agent: 2 } },
  { id: 'farm', ch: 2, name: '繊維畑', needs: { fiber: 140 }, unlock: {}, reward: { coins: 100, agent: 2 } },
  { id: 'agent', ch: 2, name: '付与剤を作る', needs: { aliquid: 10 }, unlock: {}, reward: { coins: 120 } },
  { id: 'loop', ch: 2, name: '工房を回す', needs: { fiber: 240, ice: 32 }, unlock: {}, reward: { coins: 150 } },
  // 3章 運ぶ
  { id: 'sand', ch: 3, name: '砂', needs: { sand: 16 }, unlock: { alch: ['sylph'] }, reward: { coins: 80 } },
  { id: 'glass', ch: 3, name: 'ガラス', needs: { glass: 24 }, unlock: { alch: ['pegasus'] }, reward: { coins: 100, agent: 2 } },
  { id: 'pane', ch: 3, name: 'ガラス板', needs: { pane: 25 }, unlock: {}, reward: { coins: 120, agent: 2 } },
  { id: 'carry', ch: 3, name: '氷を運び上げる', needs: { ice: 64 }, unlock: {}, reward: { coins: 140, agent: 2 } },
  { id: 'works', ch: 3, name: '運ぶ工房', needs: { pane: 60, fiber: 120 }, unlock: {}, reward: { coins: 200 } },
  // 4章 合わせる
  { id: 'paper', ch: 4, name: '紙', needs: { paper: 12 }, unlock: { flags: ['blueprint'] }, reward: { coins: 150, agent: 2, mats: { paper: 4 } } },
  { id: 'bp', ch: 4, name: '図面にする', needs: { pane: 48 }, unlock: {}, reward: { coins: 150, agent: 2 } },
  { id: 'cloth', ch: 4, name: '布', needs: { cloth: 12 }, unlock: {}, reward: { coins: 150, agent: 2 } },
  { id: 'crystal', ch: 4, name: 'エーテル結晶', needs: { crystal: 8 }, unlock: {}, reward: { coins: 160, agent: 2 } },
  { id: 'stardust', ch: 4, name: '星屑', needs: { stardust: 12 }, unlock: {}, reward: { coins: 160, agent: 2 } },
  { id: 'vial', ch: 4, name: '星の瓶', needs: { vial: 12 }, unlock: {}, reward: { coins: 180, agent: 2 } },
  { id: 'lens', ch: 4, name: '星のレンズ', needs: { lens: 12 }, unlock: {}, reward: { coins: 200, agent: 2 } },
  { id: 'works4', ch: 4, name: '合わせる工房', needs: { lens: 30, cloth: 40 }, unlock: {}, reward: { coins: 300 } },
  // 5章 金と刻印
  { id: 'gold', ch: 5, name: '金', needs: { gold: 16 }, unlock: {}, reward: { coins: 200, agent: 2 } },
  { id: 'gdust', ch: 5, name: '金粉', needs: { gdust: 20 }, unlock: {}, reward: { coins: 200, agent: 2 } },
  { id: 'leaf', ch: 5, name: '金箔', needs: { leaf: 20 }, unlock: { flags: ['rune'] }, reward: { coins: 220, agent: 2, mats: { leaf: 6 } } },
  { id: 'thread', ch: 5, name: '金糸', needs: { thread: 20 }, unlock: {}, reward: { coins: 240, agent: 2 } },
  { id: 'elixir', ch: 5, name: '命の水', needs: { elixir: 12 }, unlock: {}, reward: { coins: 240, agent: 2 } },
  { id: 'brocade', ch: 5, name: '錦', needs: { brocade: 12 }, unlock: {}, reward: { coins: 280, agent: 2 } },
  { id: 'works5', ch: 5, name: '金の工房', needs: { brocade: 20, elixir: 20 }, unlock: {}, reward: { coins: 400, mats: { paper: 4 } } },
  // 6章 星の種。空へは、天窓から空へ上げた星の種で数える（via: 'sky'。研究机は受け取らない）
  { id: 'drop', ch: 6, name: '星の雫', needs: { drop: 12 }, unlock: {}, reward: { coins: 300, agent: 2, mats: { paper: 2 } } },
  { id: 'core', ch: 6, name: '星の核', needs: { core: 6 }, unlock: {}, reward: { coins: 400, agent: 2, mats: { paper: 2 } } },
  { id: 'seed', ch: 6, name: '星の種', needs: { seed: 4 }, unlock: {}, reward: { coins: 600 } },
  { id: 'sky', ch: 6, name: '空へ', needs: { seed: 1 }, via: 'sky', unlock: {}, reward: {} },
];

export const LAST_CHAPTER_NOW = 6;
