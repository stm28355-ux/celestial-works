// 物の一覧と表（docs/plan.md の「物」）。画面なしで使う。数値はボットで直す出発点。

// 属性（8）。色と印は画面で使う。
export const ATTRS = {
  water: { name: '水', color: '#3b7be0', mark: 'drop' },
  fire: { name: '火', color: '#e0523b', mark: 'flame' },
  cold: { name: '冷', color: '#8fd8f0', mark: 'snow' },
  wood: { name: '木', color: '#4caf50', mark: 'leaf' },
  earth: { name: '土', color: '#a0703c', mark: 'stone' },
  gold: { name: '金', color: '#e6b422', mark: 'ring' },
  wind: { name: '風', color: '#eef2f5', mark: 'swirl' },
  aether: { name: 'エーテル', color: '#9b6ef0', mark: 'star' },
};

// 普通の素材（28）。phase：solid 固体 / powder 粉 / liquid 液体 / gas 気体 / aether エーテル
// dense：液体・気体の重さ（大きいほど下）。price：売り口の値段（液体・気体は 8 で1つ分の値段）。
export const ITEMS = {
  water: { name: '水', token: '水', attr: 'water', phase: 'liquid', dense: 3, price: 1 },
  steam: { name: '蒸気', token: '蒸', attr: 'water', phase: 'gas', dense: 1, price: 1 },
  ice: { name: '氷', token: '氷', attr: 'water', phase: 'solid', price: 3 },
  elixir: { name: '命の水', token: '命', attr: 'gold', phase: 'liquid', dense: 4, price: 40 },
  stem: { name: '茎', token: '茎', attr: 'wood', phase: 'solid', price: 2 },
  fiber: { name: '繊維', token: '繊', attr: 'wood', phase: 'solid', price: 4 },
  cloth: { name: '布', token: '布', attr: 'wood', phase: 'solid', price: 12 },
  paper: { name: '紙', token: '紙', attr: 'wood', phase: 'solid', price: 10 },
  brocade: { name: '錦', token: '錦', attr: 'wood', phase: 'solid', price: 90 },
  aether: { name: 'エーテル', token: 'エ', attr: 'aether', phase: 'aether', price: 0 },
  ash: { name: '灰', token: '灰', attr: 'earth', phase: 'powder', price: 1 },
  aliquid: { name: 'エーテル液', token: '液', attr: 'aether', phase: 'liquid', dense: 2, price: 10 },
  crystal: { name: 'エーテル結晶', token: '晶', attr: 'aether', phase: 'solid', price: 14 },
  stardust: { name: '星屑', token: '屑', attr: 'aether', phase: 'powder', price: 16 },
  sand: { name: '砂', token: '砂', attr: 'earth', phase: 'powder', price: 1 },
  mglass: { name: '溶けたガラス', token: '溶ガ', attr: 'earth', phase: 'liquid', dense: 5, price: 4 },
  glass: { name: 'ガラス', token: 'ガ', attr: 'earth', phase: 'solid', price: 6 },
  pane: { name: 'ガラス板', token: '板', attr: 'earth', phase: 'solid', price: 9 },
  gold: { name: '金', token: '金', attr: 'gold', phase: 'solid', price: 24 },
  mgold: { name: '溶けた金', token: '溶金', attr: 'gold', phase: 'liquid', dense: 6, price: 24 },
  gdust: { name: '金粉', token: '粉', attr: 'gold', phase: 'powder', price: 24 },
  leaf: { name: '金箔', token: '箔', attr: 'gold', phase: 'solid', price: 28 },
  thread: { name: '金糸', token: '糸', attr: 'gold', phase: 'solid', price: 34 },
  vial: { name: '星の瓶', token: '瓶', attr: 'aether', phase: 'solid', price: 24 },
  lens: { name: '星のレンズ', token: 'レ', attr: 'earth', phase: 'solid', price: 36 },
  drop: { name: '星の雫', token: '雫', attr: 'aether', phase: 'solid', price: 80 },
  core: { name: '星の核', token: '核', attr: 'aether', phase: 'solid', price: 140 },
  seed: { name: '星の種', token: '種', attr: 'aether', phase: 'solid', price: 300 },
};

// 錬金素材（11）。price：店の値段（仕入れ口で1つ落とすときも同じ）。
// dir：向きを持つ（角笛）。fixDir：置いたときだけ向きを持つ（泉の口）。noAether：付与できない（鉛）。
export const ALCH = {
  undine: { name: 'ウンディーネの水玉', short: '水玉', token: '玉', attr: 'water', price: 2, fixDir: true },
  salamander: { name: 'サラマンダーの火種', short: '火種', token: '火', attr: 'fire', price: 3 },
  scale: { name: '氷竜の鱗', short: '鱗', token: '鱗', attr: 'cold', price: 3 },
  dryad: { name: 'ドリアードのつる', short: 'つる', token: 'つ', attr: 'wood', price: 3 },
  gnome: { name: 'ノームの石刃', short: '石刃', token: '刃', attr: 'earth', price: 4 },
  slime: { name: 'スライムゼリー', short: 'ゼリー', token: 'ゼ', attr: 'water', price: 5 },
  hermes: { name: 'ヘルメスの星砂', short: '星砂', token: '星', attr: 'earth', price: 2 },
  sylph: { name: 'シルフの角笛', short: '角笛', token: '笛', attr: 'wind', price: 5, dir: true },
  pegasus: { name: 'ペガサスの羽', short: '羽', token: '羽', attr: 'wind', price: 6 },
  lead: { name: '鉛', short: '鉛', token: '鉛', attr: 'gold', price: 6, noAether: true },
  stone: { name: '賢者の石', short: '賢者の石', token: '賢', attr: 'gold', price: 40 },
};

// 道具。
export const TOOLS = {
  wall: { name: '壁', token: '#' },
  sell: { name: '売り口', token: '売' },
  desk: { name: '研究机', token: '机' },
  feeder: { name: '仕入れ口', token: '仕' },
  grate: { name: '格子', token: '格' },
  store: { name: '倉庫', token: '倉' },
  slope: { name: '坂', token: '坂', dir: true },
  skylight: { name: '天窓', token: '天' },
  source: { name: 'エーテルの源', token: '源', trialOnly: true }, // 試し場だけ：隣のエーテルを満たし続ける
};

export const FLUID_FULL = 8; // 1マスの量の上限。8 で1つ分
// エーテルは中で 1 を 8 に分けて持つ（1マス最大 64）。画面と費用は 1 単位で数える。
// 細かく持つと、隣と差の半分ずつ動かしても遠くまで届く（電力のように通り道を伝う）
export const AE = 8;
export const AETHER_MAX = AE * FLUID_FULL;
// 鱗が液にできる濃いエーテル（6 以上）。薄いエーテルは動力、濃いエーテルは材料
export const AETHER_DENSE = 6 * AE;
// エーテルが広がる回数（1拍に）。1刻みには ceil(これ÷拍の長さ) 回。
// 仕掛けは1拍ごとにエーテルを使うので、拍の長さを変えても届き方が変わらないように拍で数える
export let AETHER_SPREAD = 16;
export function setAetherSpread(n) {
  AETHER_SPREAD = n; // 試しの計算用
}

// 火：1段ゆるめる（固体→液体→気体）。液体・気体は量をそのまま、固体・粉は 8 になる。
export const LOOSEN = {
  ice: 'water', glass: 'mglass', pane: 'mglass', sand: 'mglass', gold: 'mgold', leaf: 'mgold', gdust: 'mgold',
  crystal: 'aliquid', water: 'steam', aliquid: 'aether',
};
// 冷：1段固める。液体→固体は量が 8（満杯）のときだけ。
export const FIRM = {
  steam: 'water', aether: 'aliquid', water: 'ice', mglass: 'glass', mgold: 'gold', aliquid: 'crystal',
};
// 火で燃える木の物：出るエーテルの量。燃えた所に灰が残る。
export const BURN = { stem: 6, fiber: 8, cloth: 8, paper: 8, brocade: 8 };
// 石刃で切る
export const CUT = { stem: 'fiber', glass: 'pane', gold: 'leaf' };
// 星砂で砕く
export const GRIND = { gold: 'gdust', leaf: 'gdust', crystal: 'stardust', glass: 'sand', pane: 'sand' };
// 賢者の石の変成（付与）。素の石は鉛だけ。鉛は流れる錬金素材なので別に扱う。
export const TRANSMUTE = { water: 'elixir' };
// ゼリーの合わせ表（順は問わない）。液体は満杯（8）を1つとして使う。
export const RECIPES = [
  ['fiber', 'fiber', 'cloth'],
  ['fiber', 'water', 'paper'],
  ['gdust', 'fiber', 'thread'],
  ['thread', 'cloth', 'brocade'],
  ['glass', 'aliquid', 'vial'],
  ['pane', 'stardust', 'lens'],
  ['vial', 'elixir', 'drop'],
  ['drop', 'lens', 'core'],
  ['core', 'brocade', 'seed'],
];

// エーテルの使い方
export const AETHER_COST = { default: 1, pegasus: 2 };
export const FURNACE_BUFFER = 16; // 炉が外へ出しきれないエーテルをためておける量
export const FEATHER_RANGE = 8; // 羽の上昇気流が届く高さ
export const ASH_GROWTH = 2; // 灰があるとき、水1つで伸びるマス

export function isItem(id) {
  return Object.hasOwn(ITEMS, id);
}
export function phaseOf(id) {
  return ITEMS[id]?.phase;
}
export function attrOfItem(id) {
  return ITEMS[id]?.attr;
}

const RECIPE_MAP = new Map();
for (const [a, b, out] of RECIPES) {
  RECIPE_MAP.set(`${a}+${b}`, out);
  RECIPE_MAP.set(`${b}+${a}`, out);
}
export function recipeOf(a, b) {
  return RECIPE_MAP.get(`${a}+${b}`) ?? null;
}
