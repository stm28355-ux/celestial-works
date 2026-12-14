// 本編の進み（章・研究・店・区画・手持ち・ギルドの補助・保存）。画面なしで動く（ボットとテストも使う）。
//
// 盤は 80×48 の工房。まだ開いていない区画は岩（{ t: 'wall', rock: true }）で、仕掛けからは壁と同じに見える。
// 手持ち（inv）は店で買った物の数。置くと減り、外すと戻る。手持ちが無い物は置くときに店の値段で買う。
// 付与した錬金素材は置くときに付与剤を1つ使う（手持ちの付与剤 → 倉庫のエーテル液 8 の順）。外すと手持ちに戻る。

import { ALCH, ATTRS, FLUID_FULL, ITEMS } from './data.js';
import { createWorld, idx, makeTool } from './world.js';
import { mainOutput, measure, totalCost } from './blueprint.js';
import { step } from './sim.js';
import {
  CHAPTERS,
  GAME_H,
  GAME_W,
  RESEARCH,
  SEC_COLS,
  SEC_H,
  SEC_ROWS,
  SEC_W,
  SKYLIGHT_COST,
  START_COINS,
  START_SECTIONS,
  TOOL_PRICE,
  sectionCost,
} from './progress.js';

export const TICK_RATE = 8; // 刻み/秒（D1）
export const SUBSIDY_BELOW = 20; // これより少ないとき、ギルドの補助を受けられる
export const SUBSIDY_WAIT = TICK_RATE * 180; // 補助のあと、次を受けられるまで（3分）
const SAVE_VERSION = 1;

const ALCH_ORDER = ['undine', 'salamander', 'scale', 'dryad', 'gnome', 'slime', 'hermes', 'sylph', 'pegasus', 'lead', 'stone'];
const TOOL_ORDER = ['wall', 'feeder', 'sell', 'desk', 'store', 'grate', 'slope', 'skylight'];

export function createGame(opts = {}) {
  const w = createWorld(GAME_W, GAME_H, { coins: START_COINS });
  for (let i = 0; i < w.f.length; i++) w.f[i] = { t: 'wall', rock: true };
  const g = {
    v: SAVE_VERSION,
    world: w,
    open: new Array(SEC_COLS * SEC_ROWS).fill(false),
    ch: 1,
    ri: 0,
    unlocked: { alch: [], tool: [] },
    flags: {},
    inv: { 'tool:desk': 1 },
    agent: 0,
    bps: {}, // 図面（id → 図面）
    mats: {}, // 外して戻った素材（図面マスの紙・刻印の金箔）
    rec: { ticks: 0, laps: { 1: 0 }, bestRate: 0, research: 0, earnedAt: [] },
    journal: 1, // まだ見せていない研究日誌の章（0 なら無し）
    subsidyAt: -Infinity,
    done: false,
  };
  w.bps = g.bps;
  for (const [sx, sy] of START_SECTIONS) openSection(g, sx, sy);
  applyUnlock(g, CHAPTERS[0].start);
  setResearch(g);
  if (opts.testCh) skipTo(g, opts.testCh);
  return g;
}

// テストモード：その章の始めまで研究を済ませた状態にする（銀と付与剤を多めに）
function skipTo(g, ch) {
  while (g.ri < RESEARCH.length && RESEARCH[g.ri].ch < ch) completeResearch(g);
  g.world.coins += 600 * (ch - 1);
  g.agent += 4 * (ch - 1);
  g.journal = g.ch;
  // 4章の合わせる工房で買う右の区画（通しのお手本と同じ）
  if (ch >= 5) for (const sy of [4, 5]) if (!g.open[sy * SEC_COLS + 2]) openSection(g, 2, sy);
}

// ---- 開く物 ----
function applyUnlock(g, u = {}) {
  for (const k of ['alch', 'tool']) {
    for (const id of u[k] ?? []) if (!g.unlocked[k].includes(id)) g.unlocked[k].push(id);
  }
  for (const f of u.flags ?? []) g.flags[f] = true;
}
export function unlockedList(g, kind) {
  const order = kind === 'alch' ? ALCH_ORDER : TOOL_ORDER;
  return order.filter((id) => g.unlocked[kind].includes(id));
}
export function isUnlocked(g, kind, id) {
  if (kind === 'bp') return !!g.flags.blueprint && !!g.bps[id];
  return g.unlocked[kind].includes(id);
}
// まだ開いていない物を開く研究（店と手持ちで「どの研究で開くか」を見せる）
export function unlockSource(kind, id) {
  for (const c of CHAPTERS) if ((c.start[kind] ?? []).includes(id)) return { chapter: c.n };
  for (const r of RESEARCH) if ((r.unlock[kind] ?? []).includes(id)) return { research: r.id, chapter: r.ch, name: r.name };
  return null;
}

// ---- 研究 ----
export function currentResearch(g) {
  return g.done ? null : RESEARCH[g.ri];
}
function setResearch(g) {
  const r = currentResearch(g);
  g.world.research = { needs: r ? { ...r.needs } : {}, got: {}, via: r?.via ?? null };
}
export function researchDone(g) {
  const r = currentResearch(g);
  if (!r) return false;
  return Object.entries(r.needs).every(([id, n]) => (g.world.research.got[id] ?? 0) >= n);
}
function completeResearch(g) {
  const r = RESEARCH[g.ri];
  const w = g.world;
  applyUnlock(g, r.unlock);
  w.coins += r.reward.coins ?? 0;
  g.agent += r.reward.agent ?? 0;
  for (const [id, n] of Object.entries(r.reward.mats ?? {})) g.mats[id] = (g.mats[id] ?? 0) + n;
  g.rec.research += 1;
  w.events.push({ t: 'research', id: r.id });
  g.ri += 1;
  const next = RESEARCH[g.ri];
  if (!next) {
    g.done = true;
    g.rec.clearAt = g.rec.ticks;
    w.events.push({ t: 'end' });
  } else if (next.ch !== g.ch) {
    g.ch = next.ch;
    const c = CHAPTERS.find((c) => c.n === g.ch);
    applyUnlock(g, c?.start);
    g.rec.laps[g.ch] = g.rec.ticks;
    g.journal = g.ch;
    w.events.push({ t: 'chapter', n: g.ch });
  }
  setResearch(g);
}

// ---- 進める ----
export function gameStep(g) {
  const w = g.world;
  step(w);
  g.rec.ticks += 1;
  while (researchDone(g)) completeResearch(g);
  // 1時間に上げた星の種の最高（上げた刻みを1時間分だけ持つ）
  if (w.events.some((ev) => ev.t === 'launch')) {
    const a = (g.rec.launchAt ??= []);
    for (const ev of w.events) if (ev.t === 'launch') a.push(g.rec.ticks);
    while (a.length && a[0] <= g.rec.ticks - TICK_RATE * 3600) a.shift();
    g.rec.bestLaunchHour = Math.max(g.rec.bestLaunchHour ?? 0, a.length);
  }
  // 1分あたりの売上の最高（1秒ごとに記録し、60秒の差）
  if (g.rec.ticks % TICK_RATE === 0) {
    const a = g.rec.earnedAt;
    a.push(w.stats.earned);
    if (a.length > 61) a.shift();
    if (a.length === 61) g.rec.bestRate = Math.max(g.rec.bestRate, a[60] - a[0]);
  }
  return w.events;
}

// ---- 区画 ----
export function sectionOf(x, y) {
  return [Math.floor(x / SEC_W), Math.floor(y / SEC_H)];
}
export function isOpen(g, x, y) {
  const [sx, sy] = sectionOf(x, y);
  return g.open[sy * SEC_COLS + sx];
}
function openSection(g, sx, sy) {
  const w = g.world;
  g.open[sy * SEC_COLS + sx] = true;
  for (let y = sy * SEC_H; y < (sy + 1) * SEC_H; y++) {
    for (let x = sx * SEC_W; x < (sx + 1) * SEC_W; x++) {
      const i = idx(w, x, y);
      if (w.f[i]?.rock) w.f[i] = null;
    }
  }
}
// 'open' 開いている / 'buy' 買える / 'poor' 隣だが足りない / 'later' 上の段は4章から / 'far' 開いた区画の隣でない
export function sectionState(g, sx, sy) {
  if (g.open[sy * SEC_COLS + sx]) return 'open';
  const next = [
    [sx - 1, sy],
    [sx + 1, sy],
    [sx, sy - 1],
    [sx, sy + 1],
  ].some(([a, b]) => a >= 0 && b >= 0 && a < SEC_COLS && b < SEC_ROWS && g.open[b * SEC_COLS + a]);
  if (!next) return 'far';
  const cost = sectionCost(sx, sy);
  if (cost.upper && !g.flags.upper) return 'later';
  if (g.world.coins < cost.coins) return 'poor';
  for (const [id, n] of Object.entries(cost.items)) if (matCount(g, id) < n) return 'poor';
  return 'buy';
}
export function buySection(g, sx, sy) {
  if (sectionState(g, sx, sy) !== 'buy') return false;
  const cost = sectionCost(sx, sy);
  g.world.coins -= cost.coins;
  g.world.stats.spent += cost.coins;
  for (const [id, n] of Object.entries(cost.items)) takeMat(g, id, n);
  openSection(g, sx, sy);
  g.world.events.push({ t: 'section', sx, sy });
  return true;
}

// ---- 倉庫の中身（付与剤・区画の費用） ----
function stores(g) {
  const out = [];
  g.world.f.forEach((f) => f?.t === 'tool' && f.k === 'store' && out.push(f));
  return out;
}
// 倉庫にある物の数（液体は 8 で1つ）
export function storedCount(g, id) {
  const fluid = ITEMS[id].phase !== 'solid' && ITEMS[id].phase !== 'powder';
  let n = 0;
  for (const f of stores(g)) n += fluid ? Math.floor((f.stock[id] ?? 0) / FLUID_FULL) : (f.stock[id] ?? 0);
  return n;
}
// 手元（外して戻った分）と倉庫の数
export function matCount(g, id) {
  return (g.mats[id] ?? 0) + storedCount(g, id);
}
function takeMat(g, id, n) {
  const a = Math.min(n, g.mats[id] ?? 0);
  g.mats[id] = (g.mats[id] ?? 0) - a;
  return takeFromStores(g, id, n - a);
}
function takeFromStores(g, id, n) {
  const unit = ITEMS[id].phase === 'solid' || ITEMS[id].phase === 'powder' ? 1 : FLUID_FULL;
  for (const f of stores(g)) {
    while (n > 0 && (f.stock[id] ?? 0) >= unit) {
      f.stock[id] -= unit;
      n -= 1;
    }
  }
  return n === 0;
}
// 使える付与剤（手持ち＋倉庫のエーテル液）
export function agentCount(g) {
  return g.agent + storedCount(g, 'aliquid');
}

// ---- 手持ちと値段 ----
const key = (kind, id) => `${kind}:${id}`;
export function invCount(g, kind, id) {
  if (kind === 'tool' && id === 'wall') return Infinity;
  return g.inv[key(kind, id)] ?? 0;
}
export function priceOf(kind, id) {
  return kind === 'alch' ? ALCH[id].price : TOOL_PRICE[id] ?? 0;
}

// ---- 図面 ----
// 測って、図面として残す。返す物：測った結果（ok なら id つき）
export function makeBlueprint(g, layout, ports, name = null, id = null) {
  const r = measure(layout, ports, g.bps);
  if (!r.ok) return r;
  // 名前と id は主に出す物から（ガラス板・ガラス板2…、id は 板・板2…）
  const main = mainOutput(r);
  let n = 1;
  if (!id) {
    id = ITEMS[main].token;
    while (g.bps[id]) id = ITEMS[main].token + ++n;
  }
  g.bps[id] = { ...r, id, name: name ?? (n > 1 ? `${ITEMS[main].name}${n}` : ITEMS[main].name) };
  return g.bps[id];
}
export function deleteBlueprint(g, id) {
  // 置いてある図面マス・ほかの図面の中にあれば消せない
  if (g.world.f.some((f) => f?.t === 'bp' && f.id === id)) return { ok: false, why: 'placed' };
  if (Object.values(g.bps).some((d) => d.cost.bp[id])) return { ok: false, why: 'nested' };
  delete g.bps[id];
  return { ok: true };
}
// 図面マスを置くのに足りない物。返す物：{ coins（買う銀）, agent, paper, leaf }
export function bpNeeds(g, id) {
  const t = totalCost(g.bps, id);
  let coins = 0;
  for (const [m, n] of Object.entries(t.alch)) coins += Math.max(0, n - invCount(g, 'alch', m)) * ALCH[m].price;
  for (const [k, n] of Object.entries(t.tool)) coins += Math.max(0, n - invCount(g, 'tool', k)) * (TOOL_PRICE[k] ?? 0);
  return { coins, agent: t.agent, paper: t.paper, leaf: t.leaf, total: t };
}

// hand：{ kind: 'alch'|'tool'|'bp', id, dir, mode: 'raw'|'aether'|'rune', rune（属性）, feedM }
// 刻印（mode 'rune'）は付与剤1つと金箔1つを使う（外すと戻る）。5章の金箔の研究で開く
// 返す物：{ ok, why, coins（払う銀）, agent（使う付与剤）}
// why：'rock' 開いていない / 'full' ふさがっている / 'coins' 銀が足りない / 'agent' 付与剤が無い / 'enchant' 付与はまだ / 'locked'
//      'rune' 刻印はまだ / 'leaf' 金箔が無い
export function placeCheck(g, x, y, hand) {
  const w = g.world;
  if (x < 0 || y < 0 || x >= w.W || y >= w.H) return { ok: false, why: 'rock' };
  const i = idx(w, x, y);
  if (w.f[i]?.rock) return { ok: false, why: 'rock' };
  if (!isUnlocked(g, hand.kind, hand.id)) return { ok: false, why: 'locked' };
  const c = w.c[i];
  if (hand.kind === 'bp') {
    if (w.f[i] || (c && c.amt === undefined)) return { ok: false, why: 'full' };
    const nd = bpNeeds(g, hand.id);
    if (w.coins < nd.coins) return { ok: false, why: 'coins', coins: nd.coins };
    if (agentCount(g) < nd.agent) return { ok: false, why: 'agent', coins: nd.coins, agent: nd.agent };
    if (matCount(g, 'paper') < nd.paper) return { ok: false, why: 'paper', coins: nd.coins, agent: nd.agent };
    if (nd.leaf && matCount(g, 'leaf') < nd.leaf) return { ok: false, why: 'leaf', coins: nd.coins, agent: nd.agent };
    return { ok: true, coins: nd.coins, agent: nd.agent };
  }
  const airy = !c || (c.amt !== undefined && (ITEMS[c.id]?.phase === 'gas' || ITEMS[c.id]?.phase === 'aether'));
  if (hand.kind === 'alch' && hand.mode === 'raw') {
    if (w.f[i] || !airy) return { ok: false, why: 'full' };
    const coins = ALCH[hand.id].price;
    if (w.coins < coins) return { ok: false, why: 'coins', coins };
    return { ok: true, coins, agent: 0 };
  }
  if (w.f[i]) return { ok: false, why: 'full' };
  const solid = c && c.amt === undefined;
  if (solid) return { ok: false, why: 'full' };
  if (hand.kind === 'tool' && hand.id === 'feeder' && !isUnlocked(g, 'alch', hand.feedM)) return { ok: false, why: 'locked' };
  if (hand.kind === 'tool' && hand.id === 'skylight') {
    // 天窓：いちばん上の段だけ。星のレンズ4つと金箔4つ（外すと戻る）
    if (sectionOf(x, y)[1] !== 0) return { ok: false, why: 'sky' };
    if (matCount(g, 'lens') < SKYLIGHT_COST.lens) return { ok: false, why: 'lens' };
    if (matCount(g, 'leaf') < SKYLIGHT_COST.leaf) return { ok: false, why: 'leaf' };
  }
  const coins = invCount(g, hand.kind, hand.id) > 0 ? 0 : priceOf(hand.kind, hand.id);
  if (w.coins < coins) return { ok: false, why: 'coins', coins };
  let agent = 0;
  if (hand.kind === 'alch') {
    if (!g.flags.enchant) return { ok: false, why: 'enchant' };
    if (ALCH[hand.id].noAether) return { ok: false, why: 'noAether' };
    if (hand.mode === 'rune') {
      if (!g.flags.rune) return { ok: false, why: 'rune' };
      if (!ATTRS[hand.rune]) return { ok: false, why: 'rune' };
    }
    agent = 1;
    if (agentCount(g) < 1) return { ok: false, why: 'agent', coins, agent };
    if (hand.mode === 'rune' && matCount(g, 'leaf') < 1) return { ok: false, why: 'leaf', coins, agent };
  }
  return { ok: true, coins, agent };
}

export function placeAt(g, x, y, hand) {
  const chk = placeCheck(g, x, y, hand);
  if (!chk.ok) return chk;
  const w = g.world;
  const i = idx(w, x, y);
  w.coins -= chk.coins;
  w.stats.spent += chk.coins;
  if (hand.kind === 'alch' && hand.mode === 'raw') {
    w.c[i] = { re: hand.id, dir: hand.dir ?? 1 };
    w.events.push({ t: 'buy', m: hand.id, coins: chk.coins, i });
    return chk;
  }
  if (hand.kind === 'bp') {
    const t = totalCost(g.bps, hand.id);
    for (const [m, n] of Object.entries(t.alch)) g.inv[key('alch', m)] = Math.max(0, invCount(g, 'alch', m) - n);
    for (const [k, n] of Object.entries(t.tool)) g.inv[key('tool', k)] = Math.max(0, invCount(g, 'tool', k) - n);
    for (let n = 0; n < t.agent; n++) {
      if (g.agent > 0) g.agent -= 1;
      else takeFromStores(g, 'aliquid', 1);
    }
    takeMat(g, 'paper', t.paper);
    if (t.leaf) takeMat(g, 'leaf', t.leaf);
    w.f[i] = { t: 'bp', id: hand.id, p: 0, inb: {}, outb: {}, st: 'idle' };
    w.c[i] = null;
    return chk;
  }
  const k = key(hand.kind, hand.id);
  const have = invCount(g, hand.kind, hand.id);
  if (have > 0 && have !== Infinity) g.inv[k] -= 1; // 手持ちが無ければ買って置いた（値段 0 の物もここ）
  if (hand.kind === 'alch') {
    if (g.agent > 0) g.agent -= 1;
    else takeFromStores(g, 'aliquid', 1);
    if (hand.mode === 'rune') takeMat(g, 'leaf', 1);
    w.f[i] = { t: 'alc', m: hand.id, mode: hand.mode === 'rune' ? 'rune' : 'aether', rune: hand.mode === 'rune' ? hand.rune : null, dir: hand.dir ?? 1 };
    w.c[i] = null;
    return chk;
  }
  if (hand.id === 'skylight') for (const [m, n] of Object.entries(SKYLIGHT_COST)) takeMat(g, m, n);
  if (hand.id === 'wall') w.f[i] = { t: 'wall' };
  else w.f[i] = makeTool(hand.id, hand.id === 'feeder' ? { m: hand.feedM, dir: hand.dir ?? 1 } : { dir: hand.dir ?? 1, out: hand.out ?? null });
  if (hand.id !== 'grate') w.c[i] = null;
  return chk;
}

// 外す。据え付けの物は手持ちに戻る（付与剤も）。流れる物は消える。
// 返す物：{ ok, why }。why：'rock' / 'empty' / 'stock'（中身のある倉庫。force で中身ごと外せる）
export function removeCheck(g, x, y, force = false) {
  const w = g.world;
  if (x < 0 || y < 0 || x >= w.W || y >= w.H) return { ok: false, why: 'rock' };
  const i = idx(w, x, y);
  const f = w.f[i];
  if (f?.rock) return { ok: false, why: 'rock' };
  if (f) {
    if (f.t === 'tool' && f.k === 'store' && !force && Object.values(f.stock).some((n) => n > 0)) return { ok: false, why: 'stock' };
    return { ok: true, what: 'fixture' };
  }
  if (w.c[i]) return { ok: true, what: 'content' };
  return { ok: false, why: 'empty' };
}
// force：中身のある倉庫も外す（中身は消える）
export function removeAt(g, x, y, force = false) {
  const chk = removeCheck(g, x, y, force);
  if (!chk.ok) return chk;
  const w = g.world;
  const i = idx(w, x, y);
  const f = w.f[i];
  if (chk.what === 'fixture') {
    if (f.t === 'alc') {
      g.inv[key('alch', f.m)] = (g.inv[key('alch', f.m)] ?? 0) + 1;
      g.agent += 1;
      if (f.mode === 'rune') g.mats.leaf = (g.mats.leaf ?? 0) + 1;
    } else if (f.t === 'tool') {
      if (f.k !== 'skylight') g.inv[key('tool', f.k)] = (g.inv[key('tool', f.k)] ?? 0) + 1;
      if (f.k === 'skylight') for (const [m, n] of Object.entries(SKYLIGHT_COST)) g.mats[m] = (g.mats[m] ?? 0) + n;
    } else if (f.t === 'bp') {
      const t = totalCost(g.bps, f.id);
      for (const [m, n] of Object.entries(t.alch)) g.inv[key('alch', m)] = invCount(g, 'alch', m) + n;
      for (const [k, n] of Object.entries(t.tool)) g.inv[key('tool', k)] = invCount(g, 'tool', k) + n;
      g.agent += t.agent;
      g.mats.paper = (g.mats.paper ?? 0) + t.paper;
      if (t.leaf) g.mats.leaf = (g.mats.leaf ?? 0) + t.leaf;
    }
    w.f[i] = null;
  } else w.c[i] = null;
  return chk;
}

// ---- ギルドの補助 ----
export function subsidyReady(g) {
  return g.world.coins < SUBSIDY_BELOW && g.rec.ticks - g.subsidyAt >= SUBSIDY_WAIT;
}
export function takeSubsidy(g) {
  if (!subsidyReady(g)) return false;
  g.world.coins = Math.max(g.world.coins, START_COINS);
  g.subsidyAt = g.rec.ticks;
  return true;
}

// ---- 保存 ----
export function saveGame(g) {
  const w = g.world;
  const { events, bps, ...rest } = w;
  return JSON.stringify({ ...g, subsidyAt: Number.isFinite(g.subsidyAt) ? g.subsidyAt : null, world: rest });
}
export function loadGame(text) {
  const d = JSON.parse(text);
  if (!d || d.v !== SAVE_VERSION || !d.world) return null;
  d.world.events = [];
  d.bps = d.bps ?? {};
  d.mats = d.mats ?? {};
  d.world.bps = d.bps;
  d.subsidyAt = d.subsidyAt ?? -Infinity;
  return d;
}
