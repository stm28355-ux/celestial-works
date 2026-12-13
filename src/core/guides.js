// 研究ごとのお手本（ボットが置いて動かす）。at は盤の左上からの位置、layout は配置の文字列。
// drops は手で落とす素の錬金素材：x, y（お手本の左上から）、seq [[素材, 周期の中の刻み]]、every 刻みごと、times 回。
// 最初の区画は x 0〜31・y 32〜47（いちばん下の行が床）。
// before：置く前にすること（区画を買うなど）

import { buySection } from './game.js';

// 1マス幅の縦穴。下に研究机
const SHAFT = `
  # . #
  # . #
  # . #
  # . #
  # 机 #
`;

// 燃料の畑（左の石刃・つる・泉・炉）だけを先に置く段。ほかの錬金素材と図面マスの所は壁にしておく。
// gens：燃料の畑の左端の x（畑ごとに上の端の y を変えるときは [x, gy]）、gy：上の端の y
const GEN = new Set(['4,3', '3,5', '5,5', '2,6']);
function genOnly(layout, gens = [0], gy = 0) {
  const at = gens.map((g) => (Array.isArray(g) ? g : [g, gy]));
  return layout
    .split('\n')
    .map((r, y) =>
      r
        .trim()
        .split(/\s+/)
        .map((tok, x) => (tok.startsWith('図') || (tok.startsWith('*') && !at.some(([g, gy2]) => GEN.has(`${x - g},${y - 1 - gy2}`))) ? '#' : tok))
        .join(' '),
    )
    .join('\n');
}
// 燃料の畑を先に回してから、全部を置く（最初の茎は手で落とす。feed はその後に手で落とす物）
function genFirst(guide) {
  return { ...guide, gen: true, stages: [{ layout: genOnly(guide.layout, guide.gens, guide.gy), drops: guide.drops, ticks: 200 }], drops: guide.feed ?? [] };
}
// 2つのお手本を横に並べる
function besides(a, b) {
  const ra = a.trim().split('\n').map((s) => s.trim());
  const rb = b.trim().split('\n').map((s) => s.trim());
  return '\n' + ra.map((l, y) => `${l} ${rb[y]}`).join('\n') + '\n';
}
// 繊維畑：左は燃料の畑、右のつるの茎を石刃が切り、繊維が研究机へ落ちる
const FARM = `
      # # # # # # # # # # # #
      # # . . . . . . . . # #
      # # . # . # . # . # # #
      # # . . *刃 # . # *刃 . . #
      # # . . # # . # # . . #
      # . . *つ . *玉< . *玉> . *つ . #
      # 売 *火 . # # . # # . 机 #
      # # . . . . . . . . # #
      # # # # # # # # # # # #
    `;
// ガラス板の工房の右側（燃料の畑の右に足す）。溶けたガラスは研究机の上で鱗が固め、石刃が板に切る（はじく先は鱗でふさぐ）
const PANE = `
  # # # # #
  . . . . #
  # # # . #
  # # # . #
  仕:星 # # . #
  . 格 # . #
  *火 . # . #
  *刃 . *鱗 . #
  # 机 # # #
`;
// ガラス板の図面（3×4）：仕入れ口の星砂を炉が溶かし、鱗が固め、石刃が板に切る。出口は下（板だけ通す）。
// お手本の blueprints の frame は、見本の工房の左上（お手本の at から）。画面の「今やること」が枠に使う
export const BP_PANE = {
  id: '板',
  name: 'ガラス板',
  layout: `
    仕:星 # #
    . 格 #
    *火 . #
    *刃 . *鱗
  `,
  ports: [{ side: 'down', at: 1, kind: 'out', item: 'pane' }],
};
// 金糸の図面（8×5）：仕入れ口の鉛が賢者の石の上で金になり、星砂が金粉に砕く。金粉は右へこぼれて落ち、
// ゼリーの左で止まる。右のつるの茎を石刃が切り、繊維がゼリーの右で止まる。金糸は出口から下へ（繊維は通らない）
export const BP_THREAD = {
  id: '糸',
  name: '金糸',
  layout: `
    # 仕:鉛 # # # # # #
    *星 . . # # # # #
    # *賢 . # . . *刃 #
    # # . # . . # #
    # # . *ゼ . *つ . *玉<
  `,
  ports: [{ side: 'down', at: 4, kind: 'out', item: 'thread' }],
};
// 錦の図面（3×1）：上から布、右から金糸を受け取り、ゼリーが錦に合わせる。錦は右の下の出口から
export const BP_BROCADE = {
  id: '錦',
  name: '錦',
  layout: `
    . *ゼ .
  `,
  ports: [
    { side: 'up', at: 0, kind: 'in', item: 'cloth' },
    { side: 'right', at: 0, kind: 'in', item: 'thread' },
    { side: 'down', at: 2, kind: 'out', item: 'brocade' },
  ],
};
// 星の瓶の図面（4×4）：仕入れ口の星砂を炉が溶かし、溶けたガラスを鱗が固める。ゼリーがガラスと左のエーテル液を瓶に合わせる。
// 入口は左（エーテル液）、出口は下（瓶だけ通す）
export const BP_VIAL = {
  id: '瓶',
  name: '星の瓶',
  layout: `
    . # # 仕:星
    . # 格 .
    . # . *火
    . *ゼ . *鱗
  `,
  ports: [
    { side: 'left', at: 0, kind: 'in', item: 'aliquid' },
    { side: 'down', at: 2, kind: 'out', item: 'vial' },
  ],
};
// 星屑の図面（3×1）：上から入ったエーテル液を鱗が結晶にし、星砂が星屑に砕く。出口は下
export const BP_DUST = {
  id: '屑',
  name: '星屑',
  layout: `
    *鱗 . *星
  `,
  ports: [
    { side: 'up', at: 1, kind: 'in', item: 'aliquid' },
    { side: 'down', at: 1, kind: 'out', item: 'stardust' },
  ],
};
// 合わせるだけの図面（3×1）：2つの入口の物を、真ん中のゼリーが合わせる。
// 右のマスの物が固体なら右に、液体なら左にできる。どの合わせる図面も、同じ見本の工房から作る
const mergeBp = (id, name, ports) => ({
  id,
  name,
  layout: `
    . *ゼ .
  `,
  ports: ports.map(([side, at, kind, item]) => ({ side, at, kind, item })),
});
export const BP_DROP = mergeBp('雫', '星の雫', [
  ['up', 0, 'in', 'vial'],
  ['right', 0, 'in', 'elixir'],
  ['down', 0, 'out', 'drop'],
]);
export const BP_LENS = mergeBp('レ', '星のレンズ', [
  ['up', 2, 'in', 'stardust'],
  ['left', 0, 'in', 'pane'],
  ['right', 0, 'out', 'lens'],
]);
export const BP_CORE = mergeBp('核', '星の核', [
  ['up', 2, 'in', 'drop'],
  ['left', 0, 'in', 'lens'],
  ['down', 2, 'out', 'core'],
]);
export const BP_SEED = mergeBp('種', '星の種', [
  ['up', 2, 'in', 'brocade'],
  ['left', 0, 'in', 'core'],
  ['down', 2, 'out', 'seed'],
]);
// エーテル結晶の工房（付与剤の工房の下に倉庫と穴）。hole：穴の右の物。いちばん下の段はエーテルの通り道
const crystalLayout = (hole) => `
  # # # # # # # # # # # # # #
  # # . . . . . . . . . # # #
  # # . # . # . # . # . # # #
  # # . . *刃 # . # *刃 . . # # #
  # # . . # # . # # . . # # #
  # . . *つ . *玉< . *玉> . *つ . # # #
  # 売 *火 . # # . # # . *火 . *鱗 #
  # # . . . . . . . . . 倉:液 # #
  # # # # # # # # # . *鱗 . ${hole} #
  # # # # # # # # # . . 机 . #
  # # # # # # # # # . . . . #
`;
const CRYSTAL = crystalLayout('#');
// ---- 6章の工房 ----
// 上の8行：付与剤の工房（左は燃料の畑、右の小部屋のエーテル液が倉庫にたまる）。右の端の2列はエーテルの通り道
const STAR_TOP = `
  # # # # # # # # # # # # # # # #
  # # . . . . . . . . . . . . . #
  # # . # . # . # . # . # # # . #
  # # . . *刃 # . # *刃 . . # # # . #
  # # . . # # . # # . . # # # . #
  # . . *つ . *玉< . *玉> . *つ . # # # . #
  # 売 *火 . # # . # # . *火 . *鱗 # . #
  # # . . . . . . . . . 倉:液 # # . #
`;
// 下の8行の左（x 0〜8）は見本の工房：星の瓶（1, 9）・ガラス板（5, 9）・合わせる（1, 14）・星屑（5, 14）
const STAR_SAMPLES = [
  '# # # # # # # # #',
  '# . # # 仕:星 仕:星 # # #',
  '# . # 格 . . 格 # #',
  '# . # . *火 *火 . # #',
  '# . *ゼ . *鱗 *刃 . *鱗 #',
  '# # # # # # # # #',
  '# . *ゼ . # *鱗 . *星 #',
  '# # # # # # # # #',
];
const starLayout = (right, samples = STAR_SAMPLES) =>
  STAR_TOP + rowsOf(right).map((r, y) => samples[y] + ' ' + r).join('\n') + '\n';
// 星の雫：倉庫が下のマスにエーテル液を満たし、右の瓶の図面マスが取り込む。瓶は下へ落ちて雫の図面マスへ入る。
// 右の泉は細い穴へ水を出し、下の付与した賢者の石が命の水に変える（穴はふさいで、エーテルが入らないようにする）。雫の図面マスは右の命の水を取り込み、下の研究机へ雫を出す
const DROP_RIGHT = `
  . # . 図瓶 . . #
  . . # . # . .
  . . . 図雫 . *玉< .
  . . . 机 *賢 . .
  # # # # # # #
  # # # # # # #
  # # # # # # #
  # # # # # # #
`;
// 星の核：雫の工房に、星屑・ガラス板・レンズ・核の図面マスを足す。倉庫の下のエーテル液は、右の瓶と下の星屑の図面マスが分けて取り込む。
// 星屑は縦穴を落ちてレンズの図面マスへ入り、左に落ちたガラス板と合わさる。レンズは右の核の図面マスへ直に入り、上から落ちてきた雫と合わさる
const CORE_RIGHT = `
  . # . 図瓶 . . #
  . . 図屑 . # . .
  . . . 図雫 . *玉< .
  . 図板 . . *賢 . .
  . . 図レ 図核 . . .
  . # . 机 . # #
  . . . # # # #
  # # # # # # #
`;
// 星の種：核の工房の核は研究机でなく下の坂へ落ち、右へ運ばれる。右の錦の工房（5章と同じ）の錦の図面マスの下に種の図面マスを置き、
// 上から錦、左から核を受け取って、下の研究机へ種を出す。坂は錦の工房の燃料の畑の下も通る
const SEED_CORE = `
  . # . 図瓶 . . #
  . . 図屑 . # . .
  . . . 図雫 . *玉< .
  . 図板 . . *賢 . .
  . . 図レ 図核 . . .
  . # . . . # #
  . . . . . . .
  # # # 坂> 坂> 坂> 坂>
`;
const seedBrocade = () => {
  const rows = rowsOf(withTemplates(BROCADE_TOP, withGen(BROCADE_PART)));
  rows[14] = '. . . . . . . . . . . . . . . . . 図種 # 坂< 坂< # #';
  rows[15] = '坂> 坂> 坂> 坂> 坂> 坂> 坂> 坂> 坂> 坂> 坂> 坂> 坂> 坂> 坂> 坂> # 机 # # # # #';
  return '\n' + rows.join('\n') + '\n';
};
const VIAL_FRAME = [1, 9];
const MERGE_FRAME = [1, 14];
const DROP_BPS = [
  { ...BP_VIAL, frame: VIAL_FRAME },
  { ...BP_DROP, frame: MERGE_FRAME },
];
const CORE_BPS = [
  ...DROP_BPS,
  { ...BP_DUST, frame: [5, 14] },
  { ...BP_PANE, frame: [5, 9] },
  { ...BP_LENS, frame: MERGE_FRAME },
  { ...BP_CORE, frame: MERGE_FRAME },
];
const SEED_BPS = [
  ...CORE_BPS,
  { ...BP_THREAD, frame: [17, 1] },
  { ...BP_BROCADE, frame: [28, 3] },
  { ...BP_SEED, frame: MERGE_FRAME },
];
// 星のレンズの工房
const LENS = `
  # # # # # # # # # # # # # # # # #
  # # . . . . . . . . . # # # 仕:星 # #
  # # . # . # . # . # . # # 格 . # #
  # # . . *刃 # . # *刃 . . # # . *火 . #
  # # . . # # . # # . . # # . # . #
  # . . *つ . *玉< . *玉> . *つ . # # . # . #
  # 売 *火 . # # . # # . *火 . *鱗 . # . #
  # # . . . . . . . . # 倉:液 # . # . #
  # # # # # # # # # . *鱗 . *ゼ . *刃 . #
  # # # # # # # # # . . *星 . 机 # . #
  # # # # # # # # # . . . . . . . #
`;
// 布の所（2本のつる・ゼリー）。右の列は上と下の通り道をつなぐ
const CLOTH_PART = `
  # # # # # # # # # # #
  . . . . . . . . . . #
  # . # # # # # . # . #
  # *刃 . . # . . *刃 # . #
  # # . . # . . # # . #
  *玉> . *つ . *ゼ . *つ . *玉< . #
  . # . # . 机 . # . . #
  . . . . . . . . . . #
  # # # # # # # # # # #
  # # # # # # # # # # #
  # # # # # # # # # # #
`;
const rowsOf = (t) => t.trim().split('\n').map((r) => r.trim());
const WORKS4 =
  '\n' +
  rowsOf(LENS)
    .map((r, y) => {
      const cells = r.split(/\s+/);
      if (y === 7) cells[16] = '.';
      return cells.join(' ') + ' ' + rowsOf(CLOTH_PART)[y];
    })
    .join('\n') +
  '\n';
// 燃料の畑（左 x 0〜9）。右の x 10〜13 に工房の残りを足す
const BOOT = [{ x: 2, y: 1, seq: [['dryad', 0], ['undine', 8]], every: 24, times: 2 }];
function withGen(right) {
  const left = [
    '# # # # # # # # # #',
    '# # . . . . . . . .',
    '# # . # . # . # # #',
    '# # . . *刃 # . # # #',
    '# # . . # # . # # #',
    '# . . *つ . *玉< . # # #',
    '# 売 *火 . # # . # # .',
    '# # . . . . . . . .',
    '# # # # # # # # # #',
  ];
  const r = right.trim().split('\n').map((s) => s.trim());
  return '\n' + left.map((l, y) => `${l} ${r[y]}`).join('\n') + '\n';
}

// 燃料の畑の上に、見本の工房を置く段（7行）を重ねる
function withTemplates(top, body) {
  const t = top.trim().split('\n').map((r) => r.trim());
  return '\n' + t.join('\n') + body;
}

// 錦の工房：上の7行は金糸と錦の見本の工房（図面にする形）
const BROCADE_TOP = `
  # # # # # # # # # # # # # # # # # # # # # # #
  # # 仕:鉛 # # # # # # # # # # # # # # # # # # # #
  # *星 . . # # # # # # # # # # # # # # # # # # #
  # # *賢 . # . . *刃 # # # # . *ゼ . # # # # # # # #
  # # # . # . . # # # # # # # # # # # # # # # #
  # # # . *ゼ . *つ . *玉< # # # # # # # # # # # # # #
  # # # # # # # # # # # # # # # # # # # # # # #
`;
// 錦の工房の右側（燃料の畑の右に足す）
const BROCADE_PART = `
  # # # # # # # . . . # # #
  . . . . . . . . # . . . #
  . # . . # . . . . *刃 . . #
  # # # *刃 . . . . . # . . #
  # # # # . . . . *つ . *玉< . #
  # # *玉> . *つ . *ゼ . # # 図糸 . #
  . . . # . # . 図錦 . . . # #
  . . . . . . . 机 # 坂< 坂< # #
  # # # # # # # # # # # # #
`;
const BROCADE_BPS = [
  { ...BP_THREAD, frame: [1, 1] },
  { ...BP_BROCADE, frame: [12, 3] },
];
// 命の水の所（錦の工房の右に足す）：泉の口の水が細い穴にたまり、付与した賢者の石が命の水に変える。
// 研究机の右は空ける（4章の倉庫が残っていても置ける）
const ELIXIR_PART = `
  # # # # # #
  . . . . . #
  . . # # . #
  # *玉> . # . #
  # # . *賢 . #
  # # 机 . # #
  # # # # # #
  # # # # # #
  # # # # # #
`;


// 空へ（上の区画）：種は錦の工房の燃料の畑の下で、盤のゼリーが核と錦を合わせて作る。合わせた所の下はエーテルの刻印の羽で、
// 種（エーテルの物）だけを上へ運ぶ。羽は8マスまでなので、角笛が横へ押して隣の列の羽へ渡す（ジグザグ）。いちばん上の羽が天窓へ押し上げる。
// 上の区画は列 1（x 16〜31）を下から4つ買う（銀 10800）。銀は種の工房の研究机を売り口に替えて、星の種を売って稼ぐ。
// 区画の品物（布・ガラス板・錦）と天窓のレンズは、前の章の工房を倉庫につないでためる
const SHAFT_X = 21; // 縦の通り道の左の壁（x 21〜26 の6列）
const SKY_SHAFT = {
  2: '# # # # # #',
  3: '# # 天 # # #',
  11: '# # . . *笛< #',
  12: '# # *羽 . # #',
  18: '# *笛> . . # #',
  19: '# # . *羽 # #',
  25: '# # . . *笛< #',
  26: '# # *羽 . # #',
  32: '# *笛> . . # #',
  33: '# # . *羽 # #',
};
for (let y = 4; y <= 10; y++) SKY_SHAFT[y] = '# # . # # #';
for (let y = 13; y <= 17; y++) SKY_SHAFT[y] = '# # # . # #';
for (let y = 20; y <= 24; y++) SKY_SHAFT[y] = '# # . # # #';
for (let y = 27; y <= 31; y++) SKY_SHAFT[y] = '# # # . # #';
for (let y = 34; y <= 38; y++) SKY_SHAFT[y] = '# # . # # #';
function skyLayout() {
  const low = rowsOf(besides(starLayout(SEED_CORE), seedBrocade())).map((r) => r.split(/\s+/));
  const W = low[0].length;
  const put = (x, y, tok) => {
    low[y - 32][x] = tok;
  };
  // 錦の工房の見本（y 32〜38）は壁に（図面はもうある）
  for (let y = 32; y <= 38; y++) for (let x = 16; x < W; x++) put(x, y, '#');
  for (const [y, row] of Object.entries(SKY_SHAFT)) {
    if (y < 32) continue;
    row.split(' ').forEach((t, k) => put(SHAFT_X + k, Number(y), t));
  }
  // 錦の工房の燃料の畑に、1本目の羽の列（x 24）を通す
  put(23, 39, '.');
  put(24, 39, '.');
  put(25, 39, '*笛<');
  put(23, 40, '*羽');
  for (let y = 41; y <= 45; y++) put(24, y, '.');
  put(23, 45, '.');
  // いちばん下：核は右へ、錦は左へ運ばれ、ゼリーの両側で止まる。種は右（刻印の羽の上）にできる
  put(23, 46, '*ゼ');
  put(24, 46, '.');
  put(33, 46, '.');
  for (let x = 12; x < W; x++) put(x, 47, x <= 21 ? '坂>' : x === 24 ? '@エ羽' : x >= 25 && x <= 33 ? '坂<' : '#');
  const up = [];
  for (let y = 0; y < 32; y++) {
    const row = Array(W).fill('.');
    if (SKY_SHAFT[y]) SKY_SHAFT[y].split(' ').forEach((t, k) => (row[SHAFT_X + k] = t));
    up.push(row);
  }
  return '\n' + [...up, ...low].map((r) => r.join(' ')).join('\n') + '\n';
}

// 空へ：種を合わせるゼリー（x 23, y 46）を置かずに 90 秒回し、羽の列にエーテルを満たしてから全部を置く
function slimeLast(gd) {
  const rows = rowsOf(gd.layout).map((r) => r.split(/\s+/));
  rows[46][23] = '.';
  gd.stages.push({ layout: rows.map((r) => r.join(' ')).join('\n'), drops: [], ticks: 8 * 90 });
  return gd;
}

export const GUIDES = {
  // ---- 1章 素の錬金（手で落とす） ----
  water: { at: [2, 43], layout: SHAFT, drops: [{ x: 1, y: 0, seq: [['undine', 0]], every: 8, times: 2 }] },
  stem: {
    at: [2, 43],
    layout: SHAFT,
    drops: [{ x: 1, y: 0, seq: [['undine', 0], ['dryad', 8]], every: 16, times: 4 }],
  },
  fiber: {
    at: [6, 43],
    layout: `
      # . . #
      # . . #
      # . . #
      # . . #
      # 机 # #
    `,
    drops: [
      { x: 1, y: 0, seq: [['undine', 0], ['dryad', 8]], every: 24, times: 4 },
      { x: 2, y: 0, seq: [['gnome', 16]], every: 24, times: 4 },
    ],
  },
  ice: { at: [2, 43], layout: SHAFT, drops: [{ x: 1, y: 0, seq: [['undine', 0], ['scale', 8]], every: 16, times: 2 }] },
  ash: {
    at: [2, 43],
    layout: SHAFT,
    drops: [{ x: 1, y: 0, seq: [['undine', 0], ['dryad', 8], ['salamander', 16]], every: 24, times: 2 }],
  },

  // ---- 2章 エーテル付与 ----
  // 付与の火種：縦穴の下の横に炉。素のつるを先に、水玉を上に落とすと、茎が炉の隣に落ちて燃える
  furnace: {
    at: [2, 43],
    layout: `
      # . # #
      # . # #
      # . # #
      # . *火 #
      # 机 # #
    `,
    drops: [{ x: 1, y: 0, seq: [['dryad', 0], ['undine', 8]], every: 24, times: 8 }],
  },

  // 付与のつる：左は燃料の畑（泉・つる・石刃で繊維を作り、縦穴から炉へ落として燃やす。灰は売り口かつるの肥やし）。
  // 右のつるは真上の研究机へ茎を伸ばす。エーテルは囲った通り道（上の段・真ん中の縦・下の段）を伝う。
  // つるの茎は上の壁で2段に止める（通り道をふさがない）。最初の茎は手で落とす（素のつるを炉の上に、水玉をその上に）
  vine: genFirst({
    at: [14, 39],
    layout: `
      # # # # # # # # # # # #
      # # . . . . . . . . # #
      # # . # . # . # # # # #
      # # . . *刃 # . # # # # #
      # # . . # # . # # 机 # #
      # . . *つ . *玉< . *玉> . *つ # #
      # 売 *火 . # # . # # . # #
      # # . . . . . . . . # #
      # # # # # # # # # # # #
    `,
    drops: [{ x: 2, y: 1, seq: [['dryad', 0], ['undine', 8]], every: 24, times: 2 }],
  }),
  // 繊維畑：右のつるも石刃で切り、はじいた繊維を右の縦穴から研究机へ落とす
  farm: genFirst({
    at: [14, 39],
    layout: FARM,
    drops: [{ x: 2, y: 1, seq: [['dryad', 0], ['undine', 8]], every: 24, times: 2 }],
  }),
  // 付与剤を作る：右の繊維を2つ目の炉で燃やす。炉は薄いマスから満たすので、横の小部屋にも濃いエーテルがたまる。
  // 小部屋の隣の鱗が、濃くなったエーテル（6 以上）を液にして、下の研究机へ落とす
  agent: genFirst({
    at: [14, 39],
    layout: `
      # # # # # # # # # # # # # #
      # # . . . . . . . . . # # #
      # # . # . # . # . # . # # #
      # # . . *刃 # . # *刃 . . # # #
      # # . . # # . # # . . # # #
      # . . *つ . *玉< . *玉> . *つ . # # #
      # 売 *火 . # # . # # . *火 . *鱗 #
      # # . . . . . . . . # 机 # #
      # # # # # # # # # # # # # #
    `,
    drops: [{ x: 2, y: 1, seq: [['dryad', 0], ['undine', 8]], every: 24, times: 2 }],
  }),
  // 工房を回す：繊維畑に、氷を作る所（泉の口の水を、上の鱗が固める。下の研究机へ落ちる）を足す
  loop: genFirst({
    at: [14, 39],
    layout: `
      # # # # # # # # # # # # # # #
      # # . . . . . . . . . . . . #
      # # . # . # . # . # # # # . #
      # # . . *刃 # . # *刃 . . # # . #
      # # . . # # . # # . . # *鱗 . #
      # . . *つ . *玉< . *玉> . *つ . # . *玉< #
      # 売 *火 . # # . # # . 机 # 机 # #
      # # . . . . . . . . # # # # #
      # # # # # # # # # # # # # # #
    `,
    drops: [{ x: 2, y: 1, seq: [['dryad', 0], ['undine', 8]], every: 24, times: 2 }],
  }),

  // ---- 3章 運ぶ ----
  // 砂：素の星砂は止まると砂になる
  sand: { at: [2, 43], layout: SHAFT, drops: [{ x: 1, y: 0, seq: [['hermes', 0]], every: 4, times: 16 }] },
  // ガラス：仕入れ口が星砂を炉の上へ落とす。砂は溶け、溶けたガラスは格子を抜けて右下へ。鱗が固めてガラスにし、研究机へ落ちる。
  // 炉の上がふさがっている間は仕入れ口が止まる（溶かしすぎない）。鱗のエーテルは右の縦の通り道から
  glass: genFirst({
    at: [14, 39],
    layout: withGen(`
      # # # # #
      . . . . #
      # # # . #
      # # # . #
      仕:星 # # . #
      . 格 # . #
      *火 . *鱗 . #
      # 机 # # #
      # # # # #
    `),
    drops: BOOT,
  }),
  // ガラス板：ガラスの下に石刃。切った板は右へはじかれ、研究机へ落ちる
  pane: genFirst({
    at: [14, 39],
    layout: withGen(PANE),
    drops: BOOT,
  }),
  // 氷を運び上げる：泉が羽の上へ水を出し、鱗が氷にする。羽が氷を上へ運び、角笛が横の研究机へ射出する。
  // エーテルは下の段から、床の段と右の縦の通り道を回って鱗と角笛へ
  carry: genFirst({
    at: [14, 39],
    layout: withGen(`
      # # # # # #
      . # # # # #
      # 机 . *笛< . #
      # # . # . #
      # # . # . #
      # # . # . #
      # *玉> . *鱗 . #
      . . *羽 . . #
      # . . . # #
    `),
    drops: BOOT,
  }),
  // ---- 4章 合わせる ----
  // 紙：つるの茎を石刃が切り、繊維を右の縦穴へはじく。繊維は研究机の上で止まり、隣のゼリーが右の水と合わせて紙にする
  paper: genFirst({
    at: [14, 39],
    layout: withGen(`
      # # # # # # # #
      . . # # # # # #
      # . # # # # # #
      # *刃 . . # # # #
      # # . . # # # #
      *玉> . *つ . *ゼ . *玉< #
      . # . 机 . # . #
      . . . . . . . #
      # # # # # # # #
    `),
    drops: BOOT,
  }),
  // 図面にする：下の見本の所にガラス板の工房（仕入れ口・炉・格子・鱗・石刃）を組み、図面の机で図面にして、
  // 図面マスを3つ並べる。図面マスは上の通り道からエーテルを取り、下の研究机へ板を出す。
  // 見本の工房は壁で囲まれていて動かない（図面にするための形）
  bp: genFirst({
    at: [14, 39],
    layout: withGen(`
      # # # # # # # #
      . . . . . . . #
      # 図板 . 図板 . 図板 # #
      # 机 # 机 # 机 # #
      # # # # # # # #
      # 仕:星 # # # # # #
      # . 格 # # # # #
      # *火 . # # # # #
      # *刃 . *鱗 # # # #
    `),
    drops: BOOT,
    blueprints: [{ ...BP_PANE, frame: [11, 5] }],
  }),
  // 布：2本のつるの繊維を、ゼリーの左右の縦穴へはじく。ゼリーが2つを布に合わせ、右の研究机へ落ちる
  cloth: genFirst({
    at: [10, 39],
    layout: withGen(`
      # # # # # # # # # #
      . . . . . . . . . #
      # . # # # # # . # #
      # *刃 . . # . . *刃 # #
      # # . . # . . # # #
      *玉> . *つ . *ゼ . *つ . *玉< #
      . # . # . 机 . # . #
      . . . . . . . . . #
      # # # # # # # # # #
    `),
    drops: BOOT,
  }),
  // エーテル結晶：付与剤の工房の小部屋の下に倉庫。倉庫はエーテル液を下の穴へ出し、8 たまると左の鱗が結晶に固める
  crystal: genFirst({
    at: [14, 37],
    layout: CRYSTAL,
    drops: BOOT,
  }),
  // 星屑：結晶の穴の右に星砂。研究机の上で止まった結晶を砕く
  stardust: genFirst({
    at: [14, 37],
    layout: crystalLayout('*星'),
    drops: BOOT,
  }),
  // 星の瓶：右上の仕入れ口の星砂を炉が溶かし、溶けたガラスは左の格子を抜けて縦穴を落ちる。
  // 研究机の上で鱗がガラスに固め、左のゼリーが倉庫のエーテル液と合わせて瓶にする
  vial: genFirst({
    at: [14, 37],
    layout: `
      # # # # # # # # # # # # # # # # #
      # # . . . . . . . . . # # # 仕:星 # #
      # # . # . # . # . # . # # 格 . # #
      # # . . *刃 # . # *刃 . . # # . *火 . #
      # # . . # # . # # . . # # . # . #
      # . . *つ . *玉< . *玉> . *つ . # # . # . #
      # 売 *火 . # # . # # . *火 . *鱗 . # . #
      # # . . . . . . . . # 倉:液 # . # . #
      # # # # # # # # # . # . *ゼ . *鱗 . #
      # # # # # # # # # . # # . 机 . . #
      # # # # # # # # # . . . . . . . #
    `,
    drops: BOOT,
  }),
  // 星のレンズ：右上の溶けたガラスは縦穴を落ち、途中で小部屋の鱗がガラスに固める（鱗は小部屋と縦穴の両方に働く）。ガラスは研究机の上で止まり、
  // 右の石刃が板に切る（はじく先はゼリーでふさがっている）。倉庫のエーテル液は穴で結晶になり、下の星砂が星屑に砕く。ゼリーが星屑と板をレンズに合わせる
  lens: genFirst({
    at: [14, 37],
    layout: LENS,
    drops: BOOT,
  }),
  // 合わせる工房：星のレンズの工房の右に、布の所（2本のつるとゼリー）を足す。右の区画を2つ買う
  works4: genFirst({
    at: [14, 37],
    layout: WORKS4,
    drops: BOOT,
    before: [(g) => buySection(g, 2, 4), (g) => buySection(g, 2, 5)],
  }),
  // 運ぶ工房：ガラス板の工房と繊維畑を並べる（燃料の畑は2つ）
  works: genFirst({
    at: [0, 39],
    layout: besides(withGen(PANE), FARM),
    gens: [0, 15],
    drops: [...BOOT, ...BOOT.map((d) => ({ ...d, x: d.x + 15 }))],
  }),
  // ---- 5章 金と刻印 ----
  // 4章の倉庫（x 25, y 44）は中身があると外せないので、5章のお手本は左の端から置いて避ける
  // 金：仕入れ口の鉛が縦穴を落ちて研究机の上で止まり、隣の付与した賢者の石が金に変える。金は研究机に入る
  gold: genFirst({
    at: [0, 39],
    layout: withGen(`
      # # # # # # # #
      . . . . # 仕:鉛 # #
      # # # . # . # #
      # # # . # . # #
      # # # . *賢 . # #
      # # # # # 机 # #
      # # # # # # # #
      # # # # # # # #
      # # # # # # # #
    `),
    drops: BOOT,
  }),
  // 金粉：金の工房の右に付与した星砂を足し、金を砕く。星砂へのエーテルは研究机の下を回して届ける
  gdust: genFirst({
    at: [0, 39],
    layout: withGen(`
      # # # # # # # #
      . . . . # 仕:鉛 # #
      # # # . # . # #
      # # # . # . # #
      # # # . *賢 . *星 #
      # # # . . 机 . #
      # # # # . . . #
      # # # # # # # #
      # # # # # # # #
    `),
    drops: BOOT,
  }),
  // 金箔：金粉の星砂を石刃に替えて、金を切る
  leaf: genFirst({
    at: [0, 39],
    layout: withGen(`
      # # # # # # # #
      . . . . # 仕:鉛 # #
      # # # . # . # #
      # # # . # . # #
      # # # . *賢 . *刃 #
      # # # . . 机 . #
      # # # # . . . #
      # # # # # # # #
      # # # # # # # #
    `),
    drops: BOOT,
  }),
  // 金糸：右でつるの茎を石刃が切り、繊維が研究机の上で止まる。左では鉛を賢者の石が金に、下の星砂が金粉にする。
  // 間の金の刻印のゼリーは、金の物を含む組だけ合わせる（繊維が2つ並んでも布にしない）。金糸は繊維のいたマスに出て研究机に入る。
  // 鉛は縦穴にたまって上の通り道をふさぐので、右の石刃・水玉へのエーテルは右の端の列を回す
  thread: genFirst({
    at: [0, 39],
    layout: withGen(`
      # 仕:鉛 # # # # # #
      . . . . . . . .
      . . # # # . . .
      . . # . . *刃 . .
      . . # . . # . .
      *賢 . @金ゼ . *つ . *玉< .
      . *星 . 机 . # . .
      . . . . . . . .
      # # # # # # # #
    `),
    drops: BOOT,
  }),
  // 命の水：泉の口の水が細い穴にたまり、隣の付与した賢者の石が満杯の水を命の水に変える。命の水は下の研究机に入る
  elixir: genFirst({
    at: [0, 39],
    layout: withGen(`
      # # # # # # # #
      . . . . . . . #
      # . # # # # . #
      # *玉> . . # # . #
      # # . *賢 . . . #
      # # 机 # # # # #
      # # # # # # # #
      # # # # # # # #
      # # # # # # # #
    `),
    drops: BOOT,
  }),
  // 錦：上に金糸と錦の見本の工房。図面にして、金糸の図面マスと錦の図面マスを置く。
  // 左の2本のつるの繊維をゼリーが布に合わせ、布は錦の図面マスの上に止まる。右の金糸の図面マスは下へ金糸を出し、坂で錦の図面マスの右へ運ぶ。
  // 錦の図面マスは布と金糸だけを受け取り（繊維は残る）、下の研究机へ錦を出す。右のつるの茎の上は壁なので、エーテルは上を回って右へ届く
  brocade: genFirst({
    at: [0, 32],
    layout: withTemplates(BROCADE_TOP, withGen(BROCADE_PART)),
    drops: BOOT.map((d) => ({ ...d, y: d.y + 7 })),
    gy: 7,
    blueprints: BROCADE_BPS,
  }),
  // 金の工房：錦の工房の右に、命の水の所を足す
  works5: genFirst({
    at: [0, 32],
    layout: withTemplates(
      BROCADE_TOP.trim().split('\n').map((r) => r.trim() + ' # # # # #').join('\n'),
      withGen(
        rowsOf(BROCADE_PART)
          .map((r, y) => r.split(/\s+/).slice(0, -1).join(' ') + ' ' + rowsOf(ELIXIR_PART)[y])
          .join('\n'),
      ),
    ),
    drops: BOOT.map((d) => ({ ...d, y: d.y + 7 })),
    gy: 7,
    blueprints: BROCADE_BPS,
  }),
  // ---- 6章 星の種 ----
  // 星の雫：付与剤の工房のエーテル液を倉庫から瓶の図面マスへ。瓶と、右の穴の命の水を、雫の図面マスが雫に合わせる
  drop: genFirst({
    at: [0, 32],
    layout: starLayout(DROP_RIGHT, STAR_SAMPLES.map((r, y) => (y >= 1 && y <= 4 ? r.split(' ').map((t, x) => (x >= 5 ? '#' : t)).join(' ') : y === 6 ? '# . *ゼ . # # # # #' : r))),
    drops: BOOT,
    blueprints: DROP_BPS,
  }),
  // 星の核：雫の工房に、星屑とガラス板からレンズを作る所と、核の図面マスを足す。
  // 雫の工房は動かしたまま手を入れる（keep。燃料の畑と付与剤の部屋が止まらない）
  core: {
    at: [0, 32],
    layout: starLayout(CORE_RIGHT),
    keep: true,
    drops: [],
    blueprints: CORE_BPS,
  },
  // 星の種：核の工房と錦の工房を並べ、核を坂で右へ運んで、種の図面マスで錦と合わせる
  seed: genFirst({
    at: [0, 32],
    layout: besides(starLayout(SEED_CORE), seedBrocade()),
    gens: [
      [0, 0],
      [16, 7],
    ],
    drops: [...BOOT, ...BOOT.map((d) => ({ ...d, x: d.x + 16, y: d.y + 7 }))],
    blueprints: SEED_BPS,
    before: [(g) => buySection(g, 2, 4), (g) => buySection(g, 2, 5)],
  }),
  // 空へ：前の章の工房で布・ガラス板・錦・レンズを倉庫にためて、上の区画を4つ買う。種の工房の形を変え、羽と角笛のジグザグで天窓へ。
  // 種を合わせるゼリーは最後に置く（羽の列の上までエーテルが満ちる前に種が来ると、上の羽が止まる）
  sky: slimeLast(genFirst({
    at: [0, 0],
    layout: skyLayout(),
    gens: [
      [0, 32],
      [16, 39],
    ],
    drops: [...BOOT.map((d) => ({ ...d, y: d.y + 32 })), ...BOOT.map((d) => ({ ...d, x: d.x + 16, y: d.y + 39 }))],
    blueprints: SEED_BPS.filter((b) => !['糸', '錦', '種'].includes(b.id)).concat([{ ...BP_THREAD }, { ...BP_BROCADE }]).map((b) => (b.frame ? { ...b, frame: [b.frame[0], b.frame[1] + 32] } : b)),
    prep: [
      { use: 'seed', sell: true, until: { coins: 14000 } },
      { use: 'agent', until: { aliquid: 16 } },
      { use: 'works4', until: { cloth: 12, lens: 4 } },
      { use: 'works', until: { pane: 16 } },
      { use: 'brocade', until: { brocade: 4 } },
    ],
    buy: [
      [1, 3],
      [1, 2],
      [1, 1],
      [1, 0],
    ],
  })),
};
