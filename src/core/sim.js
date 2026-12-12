// 刻みの処理（docs/plan.md「盤と時間」）。同じ配置は必ず同じ結果になる（乱数を使わない）。
//
// 1刻みの中の順
//   1. 拍の刻みなら、錬金素材が働く：消える → 変わる → 増える → 動かす
//   2. 落ちる（固体・粉・素の錬金素材。下の行から1マス）。角笛に射出された物は、支えがあれば横へ1マス
//   3. 流れる（液体）。つながった液体は水位がそろう
//   4. 広がる（気体は昇り、エーテルは上下左右へ）
//   5. 拍の刻みなら、道具が出す（仕入れ口・倉庫）
// 受け取る道具（売り口・研究机・倉庫・天窓）は、物が入ってきたときに受け取る。
// 左右の順は刻みごとに入れ替えて、偏りをなくす。

import {
  AE,
  AETHER_COST,
  AETHER_DENSE,
  AETHER_MAX,
  AETHER_SPREAD,
  ALCH,
  ASH_GROWTH,
  BURN,
  CUT,
  FEATHER_RANGE,
  FIRM,
  FLUID_FULL,
  FURNACE_BUFFER,
  GRIND,
  ITEMS,
  LOOSEN,
  TRANSMUTE,
  recipeOf,
} from './data.js';

// ---- 見分け ----
const phaseOf = (c) => (c && !c.re ? ITEMS[c.id].phase : null);
const isSolidLike = (c) => !!c && (!!c.re || phaseOf(c) === 'solid' || phaseOf(c) === 'powder');
const isLiquid = (c) => phaseOf(c) === 'liquid';
const isGas = (c) => phaseOf(c) === 'gas';
const isAether = (c) => phaseOf(c) === 'aether';
const isAiry = (c) => isGas(c) || isAether(c); // 気体とエーテル（物が来ると押しのけられる）
const attrOf = (c) => (c.re ? ALCH[c.re].attr : ITEMS[c.id].attr);
const dense = (c) => ITEMS[c.id].dense ?? 0;
const capOf = (c) => (isAether(c) ? AETHER_MAX : FLUID_FULL);

// 液体・気体・エーテルが入れるマス（空きか格子）
function fluidOK(w, j) {
  const f = w.f[j];
  return !f || (f.t === 'tool' && f.k === 'grate');
}

// 上・右・下・左（盤の外は -1）
function around(w, i) {
  const x = i % w.W;
  const y = (i - x) / w.W;
  return [y > 0 ? i - w.W : -1, x < w.W - 1 ? i + 1 : -1, y < w.H - 1 ? i + w.W : -1, x > 0 ? i - 1 : -1];
}

function noteMade(w, id, n = 1) {
  w.stats.made[id] = (w.stats.made[id] ?? 0) + n;
}

// ---- 受け取る道具 ----
// 受け取れるか（中身は変えない）
// 受け取る物（道具と図面マス）
const rcv = (f) => !!f && (f.t === 'tool' || f.t === 'bp');
// 動いてきた向きから、入る面（右へ動いてきた物は左の面から入る）
const sideFrom = (dir) => (dir > 0 ? 'left' : 'right');
function accepts(w, j, c, side = 'up') {
  const f = w.f[j];
  if (!f || !c || c.re) return false;
  if (f.t === 'bp') return bpRoom(w, f, c.id, side) > 0;
  if (f.t !== 'tool') return false;
  if (f.k === 'port') return !f.item || c.id === f.item;
  if (f.k === 'sell' || f.k === 'store') return true;
  if (f.k === 'desk') return !w.research.via && (w.research.needs[c.id] ?? 0) - (w.research.got[c.id] ?? 0) > 0;
  if (f.k === 'skylight') return c.id === 'seed';
  return false;
}
function receive(w, j, c, side = 'up') {
  if (!accepts(w, j, c, side)) return false;
  const f = w.f[j];
  const fluid = c.amt !== undefined;
  if (f.t === 'bp') {
    f.inb[side] = (f.inb[side] ?? 0) + (fluid ? c.amt : 1);
    return true;
  }
  if (f.k === 'port') {
    countPort(w, f.side, c.id, fluid ? c.amt : 1);
    return true;
  }
  if (f.k === 'sell') {
    if (fluid) {
      f.fl[c.id] = (f.fl[c.id] ?? 0) + c.amt;
      while (f.fl[c.id] >= FLUID_FULL) {
        f.fl[c.id] -= FLUID_FULL;
        sold(w, c.id, j);
      }
    } else sold(w, c.id, j);
    return true;
  }
  if (f.k === 'desk') {
    if (fluid) {
      f.fl[c.id] = (f.fl[c.id] ?? 0) + c.amt;
      while (f.fl[c.id] >= FLUID_FULL && (w.research.got[c.id] ?? 0) < w.research.needs[c.id]) {
        f.fl[c.id] -= FLUID_FULL;
        delivered(w, c.id, j);
      }
    } else delivered(w, c.id, j);
    return true;
  }
  if (f.k === 'store') {
    f.stock[c.id] = (f.stock[c.id] ?? 0) + (fluid ? c.amt : 1);
    return true;
  }
  if (f.k === 'skylight') {
    w.stats.launched = (w.stats.launched ?? 0) + 1;
    if (w.research.via === 'sky' && (w.research.got.seed ?? 0) < (w.research.needs.seed ?? 0)) w.research.got.seed = (w.research.got.seed ?? 0) + 1;
    w.events.push({ t: 'launch', i: j });
    return true;
  }
  return false;
}

function sold(w, id, i) {
  const p = ITEMS[id].price;
  w.coins += p;
  w.stats.earned += p;
  w.stats.sold[id] = (w.stats.sold[id] ?? 0) + 1;
  w.events.push({ t: 'sell', id, coins: p, i });
}

function delivered(w, id, i) {
  w.research.got[id] = (w.research.got[id] ?? 0) + 1;
  w.stats.delivered[id] = (w.stats.delivered[id] ?? 0) + 1;
  w.events.push({ t: 'desk', id, i });
}

// ---- 動かす部品 ----

// 固体・粉・素を i から j へ。j に液体・気体があれば入れ替わる（沈む・押しのける）
function enterSolid(w, i, j) {
  if (w.f[j]) return false;
  const t = w.c[j];
  if (t && isSolidLike(t)) return false;
  w.c[j] = w.c[i];
  w.c[i] = t;
  w.c[j].mv = w.tick;
  if (t) t.mv = w.tick;
  return true;
}

// j の気体・エーテルを隣へ逃がす。全部逃がせたときだけ動かす。
// airyPlan は逃がし方（逃がせなければ null）。中身は変えない
function airyPlan(w, j) {
  const g = w.c[j];
  if (!g) return [];
  if (!isAiry(g)) return null;
  const [u, r, d, l] = around(w, j);
  const cap = capOf(g);
  let left = g.amt;
  const plan = [];
  for (const n of [u, l, r, d]) {
    if (left === 0) break;
    if (n < 0 || !fluidOK(w, n)) continue;
    const t = w.c[n];
    if (!t) {
      plan.push([n, left, true]);
      left = 0;
    } else if (t.id === g.id && t.amt < cap) {
      const d2 = Math.min(left, cap - t.amt);
      plan.push([n, d2, false]);
      left -= d2;
    }
  }
  return left > 0 ? null : plan;
}
// 押し込む：逃がせるだけ隣へ逃がし、残りは消える（図面マスの出口が、満ちた通り道へ物を出すとき）
function forceAiry(w, j) {
  const g = w.c[j];
  if (!g || !isAiry(g)) return !g;
  const [u, r, d, l] = around(w, j);
  const cap = capOf(g);
  let left = g.amt;
  for (const n of [u, l, r, d]) {
    if (left === 0) break;
    if (n < 0 || !fluidOK(w, n)) continue;
    const t = w.c[n];
    if (!t) {
      w.c[n] = { id: g.id, amt: left, mv: w.tick };
      left = 0;
    } else if (t.id === g.id && t.amt < cap) {
      const d2 = Math.min(left, cap - t.amt);
      t.amt += d2;
      left -= d2;
    }
  }
  if (left > 0 && g.id === 'aether') w.stats.aetherFaded = (w.stats.aetherFaded ?? 0) + left / AE;
  w.c[j] = null;
  return true;
}
function pushAiry(w, j) {
  const g = w.c[j];
  if (!g) return true;
  const plan = airyPlan(w, j);
  if (!plan) return false;
  for (const [n, a, fresh] of plan) {
    if (fresh) w.c[n] = { id: g.id, amt: a, mv: w.tick };
    else w.c[n].amt += a;
  }
  w.c[j] = null;
  return true;
}

// 素の錬金素材が止まっているか（下へ落ちられない）
function resting(w, i, held) {
  if (held.has(i)) return true;
  const y = Math.floor(i / w.W);
  if (y === w.H - 1) return true;
  const j = i + w.W;
  if (w.f[j]) return true;
  const t = w.c[j];
  return !!t && isSolidLike(t);
}

// ---- エーテルを使う ----
// keep：できれば使わないマス（鱗が液にしたい満ちたエーテル）
// cost は 1 単位で数える
// 仕掛けが使えるエーテル：隣のマスから、エーテルの通れるマス（空き・エーテル・格子）をたどり、
// 近い方から AETHER_REACH マスの中にあるエーテルを使う（電力のように通り道から使う）
export const AETHER_REACH = 64;
const reachDist = new Map();
function passable(w, n) {
  const f = w.f[n];
  if (f && !(f.t === 'tool' && f.k === 'grate')) return false;
  return !w.c[n] || isAether(w.c[n]);
}
// 羽は運んでいる列のマスを、角笛は押す物のマスを通してもエーテルを使える（風は物の間を通る）
function aetherReach(w, i) {
  reachDist.clear();
  const out = [];
  const queue = [];
  const f = w.f[i];
  const col = f?.t === 'alc' && f.m === 'pegasus' ? new Set(featherColumn(w, i)) : f?.t === 'alc' && f.m === 'sylph' && f.dir ? new Set([i + f.dir]) : null;
  const open = (n) => passable(w, n) || (col !== null && col.has(n));
  for (const n of around(w, i)) {
    if (n >= 0 && open(n) && !reachDist.has(n)) {
      reachDist.set(n, 1);
      queue.push(n);
    }
  }
  for (let q = 0; q < queue.length && q < AETHER_REACH; q++) {
    const n = queue[q];
    if (w.c[n] && isAether(w.c[n])) out.push(n);
    for (const m of around(w, n)) {
      if (m < 0 || m === i || reachDist.has(m) || !open(m)) continue;
      reachDist.set(m, reachDist.get(n) + 1);
      queue.push(m);
    }
  }
  return out;
}
function drawAether(w, i, cost, keep = null) {
  // 試し場の源の隣なら、いつでも使える
  if (around(w, i).some((n) => n >= 0 && w.f[n]?.k === 'source')) {
    w.stats.aetherUsed += cost;
    return true;
  }
  const ns = aetherReach(w, i);
  const sum = ns.reduce((s, n) => s + w.c[n].amt, 0);
  if (sum < cost * AE) {
    // 図面を測る小さな盤：足りない分は外から来たことにして数える
    if (w.extAether === undefined) return false;
    w.extAether += cost;
    w.stats.aetherUsed += cost;
    return true;
  }
  let need = cost * AE;
  // 残したいマスは後。ほかは近いマスから、同じ近さなら濃いマスから
  const kept = (n) => (keep && keep.has(n) ? 1 : 0);
  const order = ns.map((n, k) => [n, k]).sort((a, b) => kept(a[0]) - kept(b[0]) || dist(a[0]) - dist(b[0]) || w.c[b[0]].amt - w.c[a[0]].amt || a[1] - b[1]);
  function dist(n) {
    return reachDist.get(n);
  }
  for (const [n] of order) {
    if (need === 0) break;
    const take = Math.min(need, w.c[n].amt);
    w.c[n].amt -= take;
    need -= take;
    if (w.c[n].amt === 0) w.c[n] = null;
  }
  w.stats.aetherUsed += cost;
  return true;
}

// エーテルを使わずに働いた（炉が燃やすだけのとき）
function work(w, f) {
  f.st = 'work';
  f.wt = w.tick;
  return true;
}

function power(w, i, f, keep = null) {
  const cost = AETHER_COST[f.m] ?? AETHER_COST.default;
  if (drawAether(w, i, cost, keep)) {
    f.st = 'work';
    f.wt = w.tick; // 働いた刻み（画面の光）
    return true;
  }
  f.st = 'starve';
  return false;
}

// 炉にたまったエーテルを隣へ出す。薄いマスから先に満たす（炉の横の小部屋は満ちるまで先に入る）
function emitAether(w, i, f) {
  if (!f.buf) return 0;
  const before = f.buf;
  const [u, r, d, l] = around(w, i);
  const ns = [u, l, r, d].filter((n) => n >= 0 && fluidOK(w, n));
  const outs = ns.filter((n) => !w.c[n] || isAether(w.c[n]));
  const amt = (n) => (w.c[n] ? w.c[n].amt : 0);
  // 1 ずつ、いちばん薄いマスへ（同じなら上・左・右・下の順）
  while (f.buf > 0) {
    let best = -1;
    for (const n of outs) if (amt(n) < AETHER_MAX && (best < 0 || amt(n) < amt(best))) best = n;
    if (best < 0) break;
    if (!w.c[best]) w.c[best] = { id: 'aether', amt: 0, mv: w.tick };
    w.c[best].amt += 1;
    f.buf -= 1;
  }
  return before - f.buf;
}

// 炉のたまったエーテルは、毎刻み出せるだけ出す。出せなかったら clog（つかえの印）
function furnacePhase(w) {
  for (let i = 0; i < w.f.length; i++) {
    const f = w.f[i];
    if (!f || f.t !== 'alc' || f.m !== 'salamander' || !f.buf) continue;
    f.clog = emitAether(w, i, f) === 0;
  }
}

// ---- はたらきの中身（付与と素で共通） ----
function runeOK(f, c) {
  return !f || f.mode !== 'rune' || attrOf(c) === f.rune;
}

// 火：1段ゆるめる。燃える物は 'burn' を返す（呼ぶ側でエーテルを扱う）
function loosenKind(c) {
  if (c.re) return c.re === 'scale' ? 'melt' : null;
  if (BURN[c.id]) return 'burn';
  return LOOSEN[c.id] ? 'loosen' : null;
}
function applyLoosen(w, n) {
  const c = w.c[n];
  if (c.re === 'scale') {
    w.c[n] = { id: 'water', amt: FLUID_FULL, mv: w.tick };
    return;
  }
  const to = LOOSEN[c.id];
  const ph = phaseOf(c);
  const amt = ph === 'solid' || ph === 'powder' ? FLUID_FULL : c.amt;
  if (to === 'aether') {
    w.c[n] = { id: to, amt: amt * AE, mv: w.tick };
    return;
  }
  w.c[n] = { id: to, amt, mv: w.tick };
  noteMade(w, to, amt);
}

// 冷：1段固める。液体→固体は満杯のときだけ。格子の中では固体にしない
function canFirm(w, n) {
  const c = w.c[n];
  if (!c || c.re) return false;
  const to = FIRM[c.id];
  if (!to) return false;
  const toPh = ITEMS[to].phase;
  if (toPh === 'solid') return c.amt === FLUID_FULL && !w.f[n];
  // 薄いエーテルは動力。小部屋（4方が壁・道具・錬金素材で囲まれたマス。格子は抜ける）の濃いエーテル（6 以上）だけ液になる
  if (c.id === 'aether') return c.amt >= AETHER_DENSE && around(w, n).every((m) => m < 0 || (w.f[m] && !(w.f[m].t === 'tool' && w.f[m].k === 'grate')));
  return true;
}
function applyFirm(w, n) {
  const c = w.c[n];
  const to = FIRM[c.id];
  if (ITEMS[to].phase === 'solid') {
    w.c[n] = { id: to, mv: w.tick };
    noteMade(w, to);
  } else {
    const amt = c.id === 'aether' ? Math.floor(c.amt / AE) : c.amt; // 1 に満たない端は消える
    w.c[n] = { id: to, amt, mv: w.tick };
    noteMade(w, to, amt);
  }
}

function canConvert(table, c) {
  return !!c && !c.re && !!table[c.id];
}
const CUT_OUT = new Set(Object.values(CUT));
function canKnock(w, n, dx) {
  if (dx !== 1 && dx !== -1) return false;
  const x = n % w.W;
  if (x + dx < 0 || x + dx >= w.W) return false;
  const far = n + dx;
  return !w.f[far] && !isSolidLike(w.c[far]);
}
// 石刃は切った物を向こう側（石刃と反対の横）へはじく。ふさがっていればその場に残す
function applyConvert(w, n, table, from) {
  const to = table[w.c[n].id];
  w.c[n] = { id: to, mv: w.tick };
  noteMade(w, to);
  if (table !== CUT) return;
  const dx = n - from;
  if (dx !== 1 && dx !== -1) return;
  const x = n % w.W;
  if (x + dx < 0 || x + dx >= w.W) return;
  knockAside(w, n, n + dx);
}
// はじく：はじく先のエーテルは、入れ替えずにつながった通り道へ逃がす（切った後のマスに閉じ込めない）
function knockAside(w, n, far) {
  if (w.f[far] || isSolidLike(w.c[far])) return false;
  if (isAether(w.c[far])) displace(w, far);
  return enterSolid(w, n, far);
}

function canTransmute(c) {
  if (!c) return false;
  if (c.re === 'lead') return true;
  return !c.re && !!TRANSMUTE[c.id] && c.amt === FLUID_FULL;
}
function applyTransmute(w, n) {
  const c = w.c[n];
  if (c.re === 'lead') {
    w.c[n] = { id: 'gold', mv: w.tick };
    noteMade(w, 'gold');
  } else {
    const to = TRANSMUTE[c.id];
    w.c[n] = { id: to, amt: FLUID_FULL, mv: w.tick };
    noteMade(w, to, FLUID_FULL);
  }
}

// ゼリー：隣の2つで合わせ表にある組を探す（液体は満杯を1つ）
function findPair(w, i, f, changed) {
  const ns = around(w, i).filter((n) => n >= 0 && !changed.has(n) && w.c[n] && !w.c[n].re);
  for (let a = 0; a < ns.length; a++) {
    for (let b = a + 1; b < ns.length; b++) {
      const ca = w.c[ns[a]];
      const cb = w.c[ns[b]];
      if (ca.amt !== undefined && ca.amt !== FLUID_FULL) continue;
      if (cb.amt !== undefined && cb.amt !== FLUID_FULL) continue;
      const out = recipeOf(ca.id, cb.id);
      if (!out) continue;
      if (f && f.mode === 'rune' && attrOf(ca) !== f.rune && attrOf(cb) !== f.rune) continue;
      return { a: ns[a], b: ns[b], out };
    }
  }
  return null;
}
function applyPair(w, p, changed) {
  const ca = w.c[p.a];
  // 液体のマスは空き、固体のマスに出す
  const keep = ca.amt !== undefined ? p.b : p.a;
  const gone = keep === p.a ? p.b : p.a;
  w.c[keep] = { id: p.out, mv: w.tick };
  w.c[gone] = null;
  changed.add(p.a);
  changed.add(p.b);
  noteMade(w, p.out);
}

// 角笛：口の前の物を横へ射出する。すぐ1マス進み、その後は落ちるのと同じく1刻みに1マス進む（slidePhase）
// 先に canSlide で、1マスは進めると確かめてから呼ぶ
function launch(w, m, dir) {
  const c = w.c[m];
  c.vx = dir;
  const j = m + dir;
  if (rcv(w.f[j]) && receive(w, j, c, sideFrom(dir))) {
    w.c[m] = null;
    return;
  }
  if (!enterSolid(w, m, j)) return;
  if (!supported(w, j, null)) c.vx = 0;
}

// 1マスでもすべらせられるか（中身は変えない）
function canSlide(w, m, dir) {
  const x = m % w.W;
  if (x + dir < 0 || x + dir >= w.W) return false;
  const nxt = m + dir;
  if (accepts(w, nxt, w.c[m], sideFrom(dir))) return true;
  return !w.f[nxt] && !isSolidLike(w.c[nxt]);
}
// 列のどれか1つでも上げられるか
function canLift(w, cells, f = null) {
  if (cells.length && liftInto(w, cells[cells.length - 1], f)) return true;
  for (let k = 0; k < cells.length - 1; k++) {
    const c = w.c[cells[k]];
    if (!isSolidLike(c) || c.att === w.tick || !runeOK(f, c)) continue;
    const t = w.c[cells[k + 1]];
    if (!t || isAiry(t) || isLiquid(t)) return true;
  }
  return false;
}

// 羽：上の列（壁などまで、最大 FEATHER_RANGE）
function featherColumn(w, i) {
  const cells = [];
  let k = i - w.W;
  while (k >= 0 && cells.length < FEATHER_RANGE && !w.f[k]) {
    cells.push(k);
    k -= w.W;
  }
  return cells; // 下から上の順
}
// 羽の列のいちばん上の物を、真上の受け取る道具（天窓・研究机・倉庫・売り口・図面マス）へ押し上げられるか。つるの茎と同じ
function liftInto(w, top, f = null) {
  const c = w.c[top];
  const k = top - w.W;
  return k >= 0 && isSolidLike(c) && !c.re && c.att !== w.tick && runeOK(f, c) && rcv(w.f[k]) && accepts(w, k, c, 'down');
}
// 刻印の羽（f.mode 'rune'）は、その属性の物だけを上げる。ほかの物は列にいても動かさない
function lift(w, cells, f = null) {
  let moved = false;
  const top = cells[cells.length - 1];
  if (liftInto(w, top, f) && receive(w, top - w.W, w.c[top], 'down')) {
    w.c[top] = null;
    moved = true;
  }
  // 上から順に1マスずつ上げる。列のいちばん上の物はそこで止まる
  for (let k = cells.length - 2; k >= 0; k--) {
    const p = cells[k];
    const q = cells[k + 1];
    const c = w.c[p];
    if (!isSolidLike(c) || c.att === w.tick || !runeOK(f, c)) continue;
    const t = w.c[q];
    // 上が液体・気体・エーテルなら入れ替わって上がる（固体が液体の中を沈むのと逆向き。気体は下へ回る）
    if (t && (isLiquid(t) || isAiry(t)) && !t.re) {
      w.c[q] = c;
      w.c[p] = t;
      t.mv = w.tick;
      c.mv = w.tick;
      c.vx = 0;
      moved = true;
      continue;
    }
    if (t && !isAiry(t)) continue;
    if (t && !pushAiry(w, q)) continue;
    w.c[q] = c;
    w.c[p] = null;
    c.mv = w.tick;
    c.vx = 0;
    moved = true;
  }
  return moved;
}

// つる：茎の列のいちばん上の上のマス
// 茎の伸びる先が、茎を受け取る道具（売り口・倉庫・研究机）か
function stemInto(w, k) {
  return k >= 0 && rcv(w.f[k]) && accepts(w, k, { id: 'stem' }, 'down');
}
function vineTop(w, i) {
  let k = i - w.W;
  while (k >= 0 && !w.f[k] && w.c[k] && w.c[k].id === 'stem') k -= w.W;
  return k;
}
// 茎が伸びられるか。気体・エーテルは押しのけ、液体は1マス上へ押し上げる
function stemRoom(w, k) {
  if (k < 0 || w.f[k]) return false;
  const t = w.c[k];
  if (!t || isAiry(t)) return true;
  if (!isLiquid(t)) return false;
  const u = k - w.W;
  if (u < 0 || !fluidOK(w, u)) return false;
  const v = w.c[u];
  return !v || isAiry(v) || (v.id === t.id && v.amt + t.amt <= FLUID_FULL);
}
// k のエーテルを、つながった通り道の近いマスへ移す（入りきらない分は消える）。k は空になる
function displace(w, k) {
  const t = w.c[k];
  w.c[k] = null;
  if (!isAether(t)) return;
  let left = t.amt;
  const seen = new Set([k]);
  const queue = around(w, k).filter((n) => n >= 0 && passable(w, n));
  queue.forEach((n) => seen.add(n));
  for (let q = 0; q < queue.length && q < AETHER_REACH && left > 0; q++) {
    const n = queue[q];
    const a = Math.min(left, AETHER_MAX - (w.c[n]?.amt ?? 0));
    if (a > 0) {
      if (!w.c[n]) w.c[n] = { id: 'aether', amt: 0, mv: w.tick };
      w.c[n].amt += a;
      left -= a;
    }
    for (const m of around(w, n)) {
      if (m < 0 || seen.has(m) || !passable(w, m)) continue;
      seen.add(m);
      queue.push(m);
    }
  }
}
function placeStem(w, k) {
  if (!stemRoom(w, k)) return false;
  const t = w.c[k];
  // 気体・エーテルは押しのける。隣に逃がせなければ、エーテルはつながった通り道の近い所へ移す（気体は消える）
  if (t && isAiry(t) && !pushAiry(w, k)) displace(w, k);
  if (t && isLiquid(t)) {
    const u = k - w.W;
    const v = w.c[u];
    if (v && isAiry(v) && !pushAiry(w, u)) return false;
    if (w.c[u]) w.c[u].amt += t.amt;
    else w.c[u] = { id: t.id, amt: t.amt, mv: w.tick };
  }
  w.c[k] = { id: 'stem', mv: w.tick };
  noteMade(w, 'stem');
  return true;
}
function waterAround(w, i, f) {
  return around(w, i)
    .filter((n) => n >= 0 && w.c[n] && w.c[n].id === 'water' && runeOK(f, w.c[n]))
    .reduce((s, n) => s + w.c[n].amt, 0);
}
// 隣の水を 8 使う（足りなければ使わない）。上のマスから先に使うので、上の水が空けばそこへ伸びられる
function takeWater(w, i) {
  const ns = around(w, i).filter((n) => n >= 0 && w.c[n] && w.c[n].id === 'water');
  const sum = ns.reduce((s, n) => s + w.c[n].amt, 0);
  if (sum < FLUID_FULL) return false;
  let need = FLUID_FULL;
  for (const n of ns) {
    const take = Math.min(need, w.c[n].amt);
    w.c[n].amt -= take;
    need -= take;
    if (w.c[n].amt === 0) w.c[n] = null;
    if (need === 0) break;
  }
  return true;
}

// ---- 拍：錬金素材が働く ----
function beatPhase(w, held) {
  const machines = [];
  const reagents = [];
  for (let i = 0; i < w.c.length; i++) {
    const f = w.f[i];
    if (f && f.t === 'alc') machines.push(i);
    const c = w.c[i];
    if (c && c.re && resting(w, i, held)) reagents.push(i);
  }
  const changed = new Set();
  const gone = (i) => {
    w.c[i] = null;
  };

  // 1. 消える：素の火種と水
  for (const i of reagents) {
    const c = w.c[i];
    if (!c || c.re !== 'salamander') continue;
    const n = around(w, i).find((n) => n >= 0 && !changed.has(n) && w.c[n] && (w.c[n].id === 'water' || w.c[n].re === 'undine'));
    if (n === undefined) continue;
    gone(i);
    gone(n);
    changed.add(i);
    changed.add(n);
  }

  // 2. 変わる
  for (const i of machines) {
    const f = w.f[i];
    const ns = around(w, i).filter((n) => n >= 0 && !changed.has(n) && w.c[n] && runeOK(f, w.c[n]));
    if (f.m === 'salamander') {
      const targets = ns.filter((n) => {
        const k = loosenKind(w.c[n]);
        if (k === 'burn') return (f.buf ?? 0) + BURN[w.c[n].id] * AE <= FURNACE_BUFFER * AE;
        return !!k;
      });
      const burnable = ns.some((n) => loosenKind(w.c[n]) === 'burn');
      // 燃やすのはエーテルを作る働きなので、エーテルを使わない。ゆるめるときだけ 1 使う
      const melt = targets.some((n) => loosenKind(w.c[n]) !== 'burn');
      if (targets.length && (melt ? power(w, i, f) : work(w, f))) {
        for (const n of targets) {
          const c = w.c[n];
          if (loosenKind(c) === 'burn') {
            if ((f.buf ?? 0) + BURN[c.id] * AE > FURNACE_BUFFER * AE) continue;
            f.buf = (f.buf ?? 0) + BURN[c.id] * AE;
            w.stats.aetherMade += BURN[c.id];
            w.c[n] = { id: 'ash', mv: w.tick };
            noteMade(w, 'ash');
          } else applyLoosen(w, n);
          changed.add(n);
        }
      } else if (!targets.length) f.st = (burnable || f.clog) && f.buf ? 'jam' : 'idle'; // 出口が無くて燃やせない／たまったまま
    } else if (f.m === 'scale') {
      // 濃いエーテルを液にするときの動力は、ほかのエーテルから先に取り、無ければ液にするマスから取る
      // （そのとき、取った後も濃いままのマスだけ液にする。取るだけで液にならない空回りをしない）
      let targets = ns.filter((n) => canFirm(w, n));
      const cost = AETHER_COST.default * AE;
      const other = aetherReach(w, i).filter((n) => !targets.includes(n)).reduce((s, n) => s + w.c[n].amt, 0);
      if (other < cost) targets = targets.filter((n) => w.c[n].id !== 'aether' || w.c[n].amt >= AETHER_DENSE + cost);
      if (targets.length && power(w, i, f, new Set(targets))) {
        for (const n of targets) {
          if (!w.c[n] || !canFirm(w, n)) continue; // 使ったエーテルのマスが消えたとき
          applyFirm(w, n);
          changed.add(n);
        }
      } else if (!targets.length) f.st = 'idle';
    } else if (f.m === 'gnome' || f.m === 'hermes') {
      const table = f.m === 'gnome' ? CUT : GRIND;
      const targets = ns.filter((n) => canConvert(table, w.c[n]));
      // 石刃は、はじけずに前に残った切った物を、向こうが空けばはじき直す
      const knock = f.m === 'gnome' ? ns.filter((n) => CUT_OUT.has(w.c[n].id) && canKnock(w, n, n - i)) : [];
      if ((targets.length || knock.length) && power(w, i, f)) {
        for (const n of targets) {
          if (!canConvert(table, w.c[n])) continue;
          applyConvert(w, n, table, i);
          changed.add(n);
        }
        for (const n of knock) {
          if (changed.has(n) || !w.c[n] || !canKnock(w, n, n - i)) continue;
          knockAside(w, n, n + (n - i));
          changed.add(n + (n - i));
        }
      } else if (!targets.length && !knock.length) f.st = 'idle';
    } else if (f.m === 'slime') {
      const p = findPair(w, i, f, changed);
      if (p && power(w, i, f)) applyPair(w, p, changed);
      else if (!p) f.st = 'idle';
    } else if (f.m === 'stone') {
      const n = ns.find((n) => canTransmute(w.c[n]));
      if (n !== undefined && power(w, i, f)) {
        applyTransmute(w, n);
        changed.add(n);
      } else if (n === undefined) f.st = 'idle';
    }
  }
  for (const i of reagents) {
    const c = w.c[i];
    if (!c || changed.has(i)) continue;
    const ns = around(w, i).filter((n) => n >= 0 && !changed.has(n) && w.c[n]);
    if (c.re === 'undine') {
      w.c[i] = { id: 'water', amt: FLUID_FULL, mv: w.tick };
      noteMade(w, 'water', FLUID_FULL);
      changed.add(i);
    } else if (c.re === 'hermes') {
      w.c[i] = { id: 'sand', mv: w.tick };
      noteMade(w, 'sand');
      changed.add(i);
    } else if (c.re === 'salamander') {
      const n = ns.find((n) => loosenKind(w.c[n]));
      if (n === undefined) continue;
      if (loosenKind(w.c[n]) === 'burn') {
        const a = BURN[w.c[n].id];
        w.c[n] = { id: 'ash', mv: w.tick };
        noteMade(w, 'ash');
        w.c[i] = { id: 'aether', amt: a * AE, mv: w.tick };
        w.stats.aetherMade += a;
      } else {
        applyLoosen(w, n);
        gone(i);
      }
      changed.add(n);
      changed.add(i);
    } else if (c.re === 'scale') {
      const n = ns.find((n) => canFirm(w, n));
      if (n === undefined) continue;
      applyFirm(w, n);
      gone(i);
      changed.add(n);
      changed.add(i);
    } else if (c.re === 'gnome') {
      const n = ns.find((n) => canConvert(CUT, w.c[n]));
      if (n === undefined) continue;
      applyConvert(w, n, CUT, i);
      gone(i);
      changed.add(n);
      changed.add(i);
    } else if (c.re === 'slime') {
      const p = findPair(w, i, null, changed);
      if (!p) continue;
      applyPair(w, p, changed);
      gone(i);
      changed.add(i);
    } else if (c.re === 'stone') {
      const n = ns.find((n) => w.c[n].re === 'lead');
      if (n === undefined) continue;
      // つながった鉛へ一気に広がる
      const stack = [n];
      const seen = new Set([n]);
      while (stack.length) {
        const p = stack.pop();
        w.c[p] = { id: 'gold', mv: w.tick };
        noteMade(w, 'gold');
        changed.add(p);
        for (const q of around(w, p)) {
          if (q >= 0 && !seen.has(q) && w.c[q] && w.c[q].re === 'lead') {
            seen.add(q);
            stack.push(q);
          }
        }
      }
      gone(i);
      changed.add(i);
    }
  }

  // 3. 増える：泉・つる
  for (const i of machines) {
    const f = w.f[i];
    if (f.m === 'undine') {
      // 口（左か右）のマスへ出す。空き・満ちていない水・気体かエーテル（押しのける）のとき
      const x = i % w.W;
      const mouth = x + f.dir >= 0 && x + f.dir < w.W ? i + f.dir : -1;
      const spots = [mouth].filter((n) => n >= 0 && fluidOK(w, n) && (!w.c[n] || (w.c[n].id === 'water' && w.c[n].amt < FLUID_FULL) || (isAiry(w.c[n]) && airyPlan(w, n))));
      if (!spots.length) {
        f.st = 'jam'; // 口がふさがっている
        continue;
      }
      if (!power(w, i, f)) continue;
      let left = FLUID_FULL;
      for (const n of spots) {
        if (left === 0) break;
        if (w.c[n] && isAiry(w.c[n]) && !pushAiry(w, n)) continue;
        if (!w.c[n]) {
          w.c[n] = { id: 'water', amt: left, mv: w.tick };
          left = 0;
        } else if (w.c[n].id === 'water') {
          const a = Math.min(left, FLUID_FULL - w.c[n].amt);
          w.c[n].amt += a;
          left -= a;
        }
      }
      if (left < FLUID_FULL) noteMade(w, 'water', FLUID_FULL - left);
      // 置けなかった分は出さない
    } else if (f.m === 'dryad') {
      const top = vineTop(w, i);
      const free = (k) => stemRoom(w, k) || stemInto(w, k);
      const hasWater = waterAround(w, i, f) >= FLUID_FULL;
      if (!free(top) || !hasWater) {
        f.st = free(top) ? 'idle' : 'jam'; // 水を待つ／上がふさがってつかえ
        continue;
      }
      if (!power(w, i, f)) continue;
      takeWater(w, i);
      const ashAt = around(w, i).find((n) => n >= 0 && w.c[n] && w.c[n].id === 'ash');
      let grow = 1;
      if (ashAt !== undefined) {
        w.c[ashAt] = null;
        grow = ASH_GROWTH;
      }
      let k = top;
      for (let g = 0; g < grow; g++) {
        if (stemInto(w, k)) {
          // 伸びた茎は上の道具へ入る（売り口なら売れる）
          noteMade(w, 'stem');
          receive(w, k, { id: 'stem' }, 'down');
          continue;
        }
        if (!placeStem(w, k)) break;
        k -= w.W;
      }
    }
  }
  // 素のつる：隣の水を 8 吸って、その場で茎になる（上が詰まっていても働く）
  for (const i of reagents) {
    const c = w.c[i];
    if (!c || c.re !== 'dryad' || changed.has(i)) continue;
    if (waterAround(w, i, null) < FLUID_FULL) continue;
    takeWater(w, i);
    w.c[i] = { id: 'stem', mv: w.tick };
    noteMade(w, 'stem');
    changed.add(i);
  }

  // 4. 動かす：角笛・羽
  for (const i of machines) {
    const f = w.f[i];
    if (f.m === 'sylph') {
      const x = i % w.W;
      if (x + f.dir < 0 || x + f.dir >= w.W) continue;
      const m = i + f.dir;
      const c = w.c[m];
      if (!isSolidLike(c) || c.att === w.tick || !runeOK(f, c)) {
        f.st = 'idle';
        continue;
      }
      if (!canSlide(w, m, f.dir)) {
        f.st = 'jam'; // 押す先がふさがっている
        continue;
      }
      if (!power(w, i, f)) continue;
      launch(w, m, f.dir);
    } else if (f.m === 'pegasus') {
      const cells = featherColumn(w, i);
      const load = cells.some((k) => isSolidLike(w.c[k]) && runeOK(f, w.c[k]));
      if (!load) {
        f.st = 'idle';
        continue;
      }
      if (!canLift(w, cells, f)) {
        f.st = 'jam'; // 上がふさがっている（支えるだけ。エーテルは使わない）
        continue;
      }
      if (!power(w, i, f)) continue;
      lift(w, cells, f);
    }
  }
  for (const i of reagents) {
    const c = w.c[i];
    if (!c || changed.has(i)) continue;
    if (c.re === 'sylph') {
      const x = i % w.W;
      if (x + c.dir < 0 || x + c.dir >= w.W) continue;
      const m = i + c.dir;
      if (!isSolidLike(w.c[m]) || w.c[m].att === w.tick || !canSlide(w, m, c.dir)) continue; // 押せるまで待つ
      launch(w, m, c.dir);
      gone(i);
    } else if (c.re === 'pegasus') {
      const cells = featherColumn(w, i);
      if (!cells.some((k) => isSolidLike(w.c[k]))) continue;
      lift(w, cells);
      gone(i);
    }
  }
}

// ---- 道具が出す（拍） ----
function toolPhase(w) {
  for (let i = 0; i < w.f.length; i++) {
    const f = w.f[i];
    if (!f || f.t !== 'tool') continue;
    // 源（試し場だけ）は隣の仕掛けに力を渡すだけ（drawAether）。マスへは出さない
    if (f.k !== 'feeder' && f.k !== 'store') continue;
    const j = i + w.W;
    if (f.k === 'store' && !f.out) {
      f.st = 'idle';
      continue;
    }
    if (j >= w.c.length) {
      f.st = 'jam';
      continue;
    }
    if (w.f[j]) {
      // 真下が受け取る道具なら、倉庫は直に渡す。ほかはつかえ
      const ok = f.k === 'store' && (f.endless || (f.stock[f.out] ?? 0) > 0) && storeDirect(w, f, j);
      f.st = ok ? 'work' : 'jam';
      if (ok) f.wt = w.tick;
      continue;
    }
    if (f.k === 'feeder') {
      const price = ALCH[f.m].price;
      if (w.coins < price) {
        f.st = 'starve'; // 銀が足りない
        continue;
      }
      if ((w.c[j] && !isAiry(w.c[j])) || (w.c[j] && !pushAiry(w, j))) {
        f.st = 'jam'; // つかえ
        continue;
      }
      w.c[j] = { re: f.m, dir: f.dir, mv: w.tick };
      w.coins -= price;
      w.stats.spent += price;
      f.st = 'work';
      w.events.push({ t: 'buy', m: f.m, coins: price, i });
    } else if (f.k === 'store') {
      // endless：試し場の倉庫は何でも出せる（減らない）
      if (!f.endless && !((f.stock[f.out] ?? 0) > 0)) {
        f.st = 'idle';
        continue;
      }
      // 下が同じ液体で満ちていなければ、足す（端の量でも 8 までためられる）
      const below = w.c[j];
      if (below && below.id === f.out && below.amt !== undefined && !isAiry(below)) {
        if (below.amt >= FLUID_FULL) {
          f.st = 'jam';
          continue;
        }
        const a = f.endless ? FLUID_FULL - below.amt : Math.min(FLUID_FULL - below.amt, f.stock[f.out]);
        if (!f.endless) f.stock[f.out] -= a;
        below.amt += a;
        below.mv = w.tick;
        f.st = 'work';
        f.wt = w.tick;
        continue;
      }
      // 下の気体・エーテルは押しのける（固体も液体も同じ）。押しのけられなければつかえ
      if ((w.c[j] && !isAiry(w.c[j])) || (w.c[j] && !pushAiry(w, j))) {
        f.st = 'jam';
        continue;
      }
      w.c[j] = storeTake(f);
      w.c[j].mv = w.tick;
      f.st = 'work';
      f.wt = w.tick;
    }
  }
}

// 倉庫から1つ分を取り出す
function storeTake(f) {
  const ph = ITEMS[f.out].phase;
  if (ph === 'solid' || ph === 'powder') {
    if (!f.endless) f.stock[f.out] -= 1;
    return { id: f.out };
  }
  const a = f.endless ? (ph === 'aether' ? AETHER_MAX : FLUID_FULL) : Math.min(ph === 'aether' ? AETHER_MAX : FLUID_FULL, f.stock[f.out]);
  if (!f.endless) f.stock[f.out] -= a;
  return { id: f.out, amt: a };
}
// 倉庫の真下が受け取る道具のとき、直に渡す
function storeDirect(w, f, j) {
  const probe = { id: f.out, amt: ITEMS[f.out].phase === 'solid' || ITEMS[f.out].phase === 'powder' ? undefined : 1 };
  if (!accepts(w, j, probe)) return false;
  return receive(w, j, storeTake(f));
}

// ---- 落ちる ----
function fallPhase(w, held) {
  const { W, H } = w;
  const flip = w.tick % 2 === 1;
  for (let y = H - 2; y >= 0; y--) {
    for (let k = 0; k < W; k++) {
      const x = flip ? W - 1 - k : k;
      const i = y * W + x;
      const c = w.c[i];
      if (!isSolidLike(c) || c.mv === w.tick || c.att === w.tick || held.has(i)) continue;
      const j = i + W;
      if (enterSolid(w, i, j)) {
        c.vx = 0; // 落ちたら横へは進まない（穴の上で止まって落ちる）
        continue;
      }
      const fj = w.f[j];
      if (rcv(fj)) {
        if (receive(w, j, c)) {
          w.c[i] = null;
          continue;
        }
        if (fj.k === 'slope') {
          const sx = x + fj.dir;
          if (sx >= 0 && sx < W && enterSolid(w, i, i + fj.dir)) continue;
        }
      }
      if (phaseOf(c) === 'powder') {
        for (const dx of flip ? [1, -1] : [-1, 1]) {
          const sx = x + dx;
          if (sx < 0 || sx >= W) continue;
          const side = i + dx;
          if (w.f[side] || isSolidLike(w.c[side])) continue;
          if (enterSolid(w, i, j + dx)) break;
          // 斜め下の受け取る道具（売り口・倉庫など）にも入る
          if (rcv(w.f[j + dx]) && receive(w, j + dx, c)) {
            w.c[i] = null;
            break;
          }
        }
      }
    }
  }
}

// ---- 射出された物が横へ進む（1刻みに1マス） ----
// 支えがあるあいだ進む。前の物でふさがれば待って、空いたらまた進む（並んで運ばれる）。
// 壁などの据え付けの物に当たれば止まる。受け取る道具に入れば渡す。支えの無いマスに来たら止まり、次の刻みに落ちる
function supported(w, i, held) {
  if (held ? held.has(i) : heldBy(w, i)) return true;
  const j = i + w.W;
  if (j >= w.c.length) return true;
  return !!w.f[j] || isSolidLike(w.c[j]);
}
function slidePhase(w, held) {
  const { W, H } = w;
  for (const dir of [1, -1]) {
    for (let y = 0; y < H; y++) {
      // 進む向きの先から順に動かす（並んだ物が詰まらずに進む）
      for (let k = 0; k < W; k++) {
        const x = dir > 0 ? W - 1 - k : k;
        const i = y * W + x;
        const c = w.c[i];
        if (!isSolidLike(c) || c.vx !== dir || c.mv === w.tick) continue;
        if (c.att === w.tick || !supported(w, i, held) || x + dir < 0 || x + dir >= W) {
          c.vx = 0;
          continue;
        }
        const j = i + dir;
        if (rcv(w.f[j]) && receive(w, j, c, sideFrom(dir))) {
          w.c[i] = null;
          continue;
        }
        if (!enterSolid(w, i, j)) {
          if (w.f[j]) c.vx = 0; // 据え付けの物に当たって止まる。前の物なら待つ
          continue;
        }
        if (!supported(w, j, held)) c.vx = 0;
      }
    }
  }
}

// ---- 流れる（液体） ----
// 横のマスの下が空いていれば、液体は残り 1 でもそちらへこぼれる（ふちに 1 だけ残って止まらない）
function canDrip(w, k, c) {
  if (!isLiquid(c)) return false;
  const j = k + w.W;
  if (j >= w.c.length || !fluidOK(w, j)) return false;
  const t = w.c[j];
  return !t || isAiry(t) || (t.id === c.id && t.amt < FLUID_FULL);
}
function levelSide(w, i, c, flip) {
  const x = i % w.W;
  for (const dx of flip ? [1, -1] : [-1, 1]) {
    if (c.amt < 1) break;
    const sx = x + dx;
    if (sx < 0 || sx >= w.W) continue;
    const k = i + dx;
    if (!fluidOK(w, k)) continue;
    const drip = canDrip(w, k, c);
    if (c.amt < 2 && !drip) break;
    const t = w.c[k];
    if (!t) {
      w.c[k] = { id: c.id, amt: 1, mv: w.tick };
      c.amt -= 1;
    } else if (t.id === c.id) {
      if (c.amt - t.amt >= 2 || (drip && c.amt > t.amt)) {
        t.amt += 1;
        c.amt -= 1;
      }
    } else if ((isLiquid(c) && isAiry(t)) || (isGas(c) && isAether(t))) {
      // 液体は気体・エーテルを、気体（蒸気）はエーテルを押しのけて横へ広がる
      if (pushAiry(w, k)) {
        w.c[k] = { id: c.id, amt: 1, mv: w.tick };
        c.amt -= 1;
      }
    }
  }
}

function flowPhase(w) {
  const { W, H } = w;
  const flip = w.tick % 2 === 1;
  for (let y = H - 1; y >= 0; y--) {
    for (let k = 0; k < W; k++) {
      const x = flip ? W - 1 - k : k;
      const i = y * W + x;
      const c = w.c[i];
      if (!isLiquid(c) || c.mv === w.tick) continue;
      if (y < H - 1) {
        const j = i + W;
        if (fluidOK(w, j)) {
          const t = w.c[j];
          if (!t) {
            w.c[j] = c;
            w.c[i] = null;
            c.mv = w.tick;
            continue;
          }
          if (isAiry(t) || (isLiquid(t) && dense(t) < dense(c))) {
            w.c[j] = c;
            w.c[i] = t;
            c.mv = w.tick;
            t.mv = w.tick;
            continue;
          }
          if (t.id === c.id && t.amt < FLUID_FULL) {
            const d = Math.min(c.amt, FLUID_FULL - t.amt);
            t.amt += d;
            c.amt -= d;
            if (c.amt === 0) {
              w.c[i] = null;
              continue;
            }
          }
        } else if (rcv(w.f[j]) && receive(w, j, c)) {
          w.c[i] = null;
          continue;
        }
      }
      levelSide(w, i, c, flip);
      if (c.amt === 0) w.c[i] = null;
    }
  }
}

// ---- 水位をそろえる（つながった液体） ----
// 満杯のマスでつながった同じ液体は、上の面から、つながった所のより低い空き（同じ高さなら 2 以上少ない所）へ 1 ずつ移る。
// （例：上に 1、下に 8、その横に 7 → 8・8 になる。液体の横の差が 1 だと levelSide では動かないため）
function pressPhase(w) {
  const { W } = w;
  const n = w.c.length;
  const comp = new Int32Array(n).fill(-1);
  const spots = [];
  const okSpot = (j, id) => {
    if (!fluidOK(w, j)) return false;
    const t = w.c[j];
    return !t || (t.id === id && t.amt < FLUID_FULL) || (isAiry(t) && !!airyPlan(w, j));
  };
  for (let i = 0; i < n; i++) {
    const c = w.c[i];
    if (comp[i] >= 0 || !isLiquid(c) || c.amt < FLUID_FULL) continue;
    const id = spots.length;
    const list = [];
    const seen = new Set();
    comp[i] = id;
    const queue = [i];
    for (let q = 0; q < queue.length; q++) {
      for (const m of around(w, queue[q])) {
        if (m < 0 || comp[m] >= 0) continue;
        const t = w.c[m];
        if (t && t.id === c.id && t.amt >= FLUID_FULL && fluidOK(w, m)) {
          comp[m] = id;
          queue.push(m);
        } else if (!seen.has(m) && okSpot(m, c.id)) {
          seen.add(m);
          list.push(m);
        }
      }
    }
    // 低い（行が大きい）順
    list.sort((a, b) => Math.floor(b / W) - Math.floor(a / W) || a - b);
    spots.push(list);
  }
  if (!spots.length) return;
  for (let i = 0; i < n; i++) {
    const c = w.c[i];
    if (!isLiquid(c) || c.mv === w.tick) continue;
    const b = i + W;
    if (b >= n || comp[b] < 0 || w.c[b].id !== c.id) continue;
    const u = i - W;
    if (u >= 0 && w.c[u] && w.c[u].id === c.id) continue; // 面（上が同じ液体でない）だけ
    const row = Math.floor(i / W);
    // より低い所か、同じ高さで 2 以上少ない所（つながった両側の水面がそろう）
    const lower = (m) => {
      const r = Math.floor(m / W);
      if (r > row) return true;
      if (r < row) return false;
      const t = w.c[m];
      return (t && t.id === c.id ? t.amt : 0) <= c.amt - 2;
    };
    const j = spots[comp[b]].find((m) => m !== i && lower(m) && okSpot(m, c.id));
    if (j === undefined) continue;
    const t = w.c[j];
    if (t && isAiry(t) && !pushAiry(w, j)) continue;
    if (w.c[j] && w.c[j].id === c.id) w.c[j].amt += 1;
    else w.c[j] = { id: c.id, amt: 1, mv: w.tick };
    c.amt -= 1;
    if (c.amt === 0) w.c[i] = null;
  }
}

// ---- 広がる（気体・エーテル） ----
function gasPhase(w) {
  const { W, H } = w;
  const flip = w.tick % 2 === 1;
  for (let y = 0; y < H; y++) {
    for (let k = 0; k < W; k++) {
      const x = flip ? W - 1 - k : k;
      const i = y * W + x;
      const c = w.c[i];
      if (!isGas(c) || c.mv === w.tick) continue;
      if (y > 0) {
        const j = i - W;
        if (fluidOK(w, j)) {
          const t = w.c[j];
          if (!t) {
            w.c[j] = c;
            w.c[i] = null;
            c.mv = w.tick;
            continue;
          }
          if (isAether(t) || isLiquid(t)) {
            w.c[j] = c;
            w.c[i] = t;
            c.mv = w.tick;
            t.mv = w.tick;
            continue;
          }
          if (t.id === c.id && t.amt < FLUID_FULL) {
            const d = Math.min(c.amt, FLUID_FULL - t.amt);
            t.amt += d;
            c.amt -= d;
            if (c.amt === 0) {
              w.c[i] = null;
              continue;
            }
          }
        } else if (rcv(w.f[j]) && receive(w, j, c, 'down')) {
          w.c[i] = null;
          continue;
        }
      }
      levelSide(w, i, c, flip);
    }
  }
  // エーテル：隣どうしの差の半分を動かす（横の組 → 縦の組）。差が 1 なら動かない
  const pair = (i, j) => {
    if (!fluidOK(w, i) || !fluidOK(w, j)) return;
    const a = w.c[i];
    const b = w.c[j];
    if ((a && !isAether(a)) || (b && !isAether(b))) return;
    const va = a ? a.amt : 0;
    const vb = b ? b.amt : 0;
    const m = Math.trunc((va - vb) / 2);
    if (m > 0) {
      a.amt -= m;
      if (b) b.amt += m;
      else w.c[j] = { id: 'aether', amt: m };
    } else if (m < 0) {
      b.amt += m;
      if (a) a.amt -= m;
      else w.c[i] = { id: 'aether', amt: -m };
    }
  };
  const passes = Math.ceil(AETHER_SPREAD / w.beatLen);
  for (let pass = 0; pass < passes; pass++) {
    const fl = (pass + w.tick) % 2 === 1;
    for (let y = 0; y < H; y++) {
      for (let k = 0; k < W - 1; k++) {
        const x = fl ? W - 2 - k : k;
        pair(y * W + x, y * W + x + 1);
      }
    }
    for (let y = fl ? H - 2 : 0; fl ? y >= 0 : y < H - 1; y += fl ? -1 : 1) {
      for (let x = 0; x < W; x++) pair(y * W + x, (y + 1) * W + x);
    }
  }
}

// ---- つながった茎・羽の上昇気流 ----
function markAttached(w) {
  for (let i = 0; i < w.f.length; i++) {
    const f = w.f[i];
    if (!f || f.t !== 'alc' || f.m !== 'dryad') continue;
    let k = i - w.W;
    while (k >= 0 && !w.f[k] && w.c[k] && w.c[k].id === 'stem') {
      w.c[k].att = w.tick;
      k -= w.W;
    }
  }
}

// i が羽に支えられているか（拍の中で使う。heldCells と同じ決まり）
function heldBy(w, i) {
  for (let k = i + w.W, n = 0; k < w.c.length && n < FEATHER_RANGE; k += w.W, n++) {
    const f = w.f[k];
    if (!f) continue;
    return f.t === 'alc' && f.m === 'pegasus' && f.st !== 'starve';
  }
  return false;
}

function heldCells(w) {
  const held = new Set();
  for (let i = 0; i < w.f.length; i++) {
    const f = w.f[i];
    if (!f || f.t !== 'alc' || f.m !== 'pegasus' || f.st === 'starve') continue;
    for (const k of featherColumn(w, i)) if (runeOK(f, w.c[k] ?? { id: 'water' }) || !w.c[k]) held.add(k);
  }
  return held;
}

export function isBeat(w) {
  return w.tick % w.beatLen === 0;
}

// 1 に満たない薄いエーテルは、拍ごとに 1/8 ずつ空気に溶けて消える（漏れたエーテルが部屋に残らない）
// 1 より薄いエーテルは、広い所でだけ消える。細い通り道（向かい合う2面がふさがったマス・行き止まり）の中では残る
function narrow(w, i) {
  const [u, r, d, l] = around(w, i).map((j) => j < 0 || (w.f[j] && !(w.f[j].t === 'tool' && w.f[j].k === 'grate')) || isSolidLike(w.c[j]));
  return (u && d) || (l && r) || u + r + d + l >= 3;
}
function fadeAether(w) {
  for (let i = 0; i < w.c.length; i++) {
    const c = w.c[i];
    if (!c || c.id !== 'aether' || c.amt >= AE || narrow(w, i)) continue;
    c.amt -= 1;
    w.stats.aetherFaded = (w.stats.aetherFaded ?? 0) + 1 / AE;
    if (c.amt <= 0) w.c[i] = null;
  }
}

export function step(w) {
  w.events = [];
  markAttached(w);
  const beat = isBeat(w);
  if (beat) {
    beatPhase(w, heldCells(w));
  }
  furnacePhase(w);
  if (beat) {
    fadeAether(w);
  }
  const held = heldCells(w);
  fallPhase(w, held);
  slidePhase(w, held);
  flowPhase(w);
  pressPhase(w);
  gasPhase(w);
  if (beat) toolPhase(w);
  bpPhase(w, beat);
  if (w.ports) portPhase(w);
  w.tick += 1;
  return w.events;
}

// ---- 図面マス（docs/decisions.md 5b） ----
// 図面マスは、測った割合で入口の物を取り込み、出口へ出す。
// 入口：その向きの隣のマスにある決まった素材を取り込む（止まっている物も）。上の倉庫は直に渡せる。
// 出口：その向きの隣へ、1刻みに1つ出す（隣が受け取る道具・図面マスなら渡す）。
// 作る：拍ごとに、測った割合（M 拍で in・out・エーテル・銀）の1拍分。入口が足りない・出口がつまる・エーテル切れ・銀が足りないと止まる
const SIDE_D = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
export function sideCell(w, i, side) {
  const x = i % w.W;
  const y = (i - x) / w.W;
  const [dx, dy] = SIDE_D[side];
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= w.W || ny >= w.H) return -1;
  return ny * w.W + nx;
}
export function unitOf(id) {
  const ph = ITEMS[id].phase;
  if (ph === 'aether') return AE * FLUID_FULL;
  return ph === 'solid' || ph === 'powder' ? 1 : FLUID_FULL;
}
// 入口・出口のためておける量（液体は量、エーテルは細かい単位）
function inCap(d, port) {
  const u = unitOf(port.item);
  return Math.max(2 * Math.ceil(port.amt / d.M), u) + u;
}
function outCap(d, port) {
  const u = unitOf(port.item);
  return 2 * u + Math.ceil(port.amt / d.M);
}
// side から来た item をあといくつ受け取れるか
function bpRoom(w, f, id, side) {
  const d = w.bps?.[f.id];
  const port = d?.ports.find((q) => q.kind === 'in' && q.side === side && q.item === id);
  if (!port) return 0;
  return inCap(d, port) - (f.inb[side] ?? 0);
}
const stepOf = (tot, p, M) => Math.floor(((p + 1) * tot) / M) - Math.floor((p * tot) / M);

function bpAbsorb(w, i, f, d) {
  for (const port of d.ports) {
    if (port.kind !== 'in') continue;
    const n = sideCell(w, i, port.side);
    if (n < 0) continue;
    const nf = w.f[n];
    if (nf && !(nf.t === 'tool' && nf.k === 'grate')) continue;
    const c = w.c[n];
    if (!c || c.re || c.id !== port.item || c.att === w.tick) continue;
    const room = inCap(d, port) - (f.inb[port.side] ?? 0);
    if (room <= 0) continue;
    if (c.amt === undefined) {
      w.c[n] = null;
      f.inb[port.side] = (f.inb[port.side] ?? 0) + 1;
    } else {
      const a = Math.min(room, c.amt);
      c.amt -= a;
      f.inb[port.side] = (f.inb[port.side] ?? 0) + a;
      if (c.amt <= 0) w.c[n] = null;
    }
  }
}
// 出口から1つ出す。出せたら true
function bpEmit(w, i, f, port) {
  const have = f.outb[port.side] ?? 0;
  if (have <= 0) return true;
  const n = sideCell(w, i, port.side);
  if (n < 0) return false;
  const id = port.item;
  const ph = ITEMS[id].phase;
  const nf = w.f[n];
  if (nf && !(nf.t === 'tool' && nf.k === 'grate' && ph !== 'solid' && ph !== 'powder')) {
    // 受け取る道具・図面マスへ渡す
    const unit = Math.min(have, unitOf(id));
    const c = ph === 'solid' || ph === 'powder' ? { id } : { id, amt: ph === 'aether' ? unit : unit };
    if ((nf.t === 'tool' || nf.t === 'bp') && accepts(w, n, c, OPP[port.side]) && receive(w, n, c, OPP[port.side])) {
      f.outb[port.side] = have - (c.amt ?? 1);
      return true;
    }
    return false;
  }
  const t = w.c[n];
  if (ph === 'solid' || ph === 'powder') {
    if (t && !isAiry(t)) return false;
    if (t && !forceAiry(w, n)) return false;
    w.c[n] = { id, mv: w.tick };
    f.outb[port.side] = have - 1;
    return true;
  }
  const cap = ph === 'aether' ? AETHER_MAX : FLUID_FULL;
  if (!t) {
    const a = Math.min(have, cap);
    w.c[n] = { id, amt: a, mv: w.tick };
    f.outb[port.side] = have - a;
    return true;
  }
  if (t.id === id && t.amt < cap) {
    const a = Math.min(have, cap - t.amt);
    t.amt += a;
    f.outb[port.side] = have - a;
    return true;
  }
  if (ph === 'liquid' && isAiry(t) && pushAiry(w, n)) {
    const a = Math.min(have, cap);
    w.c[n] = { id, amt: a, mv: w.tick };
    f.outb[port.side] = have - a;
    return true;
  }
  return false;
}
function bpPhase(w, beat) {
  if (!w.bps) return;
  for (let i = 0; i < w.f.length; i++) {
    const f = w.f[i];
    if (!f || f.t !== 'bp') continue;
    const d = w.bps[f.id];
    if (!d) continue;
    bpAbsorb(w, i, f, d);
    let blocked = false;
    for (const port of d.ports) if (port.kind === 'out' && !bpEmit(w, i, f, port)) blocked = true;
    if (!beat) continue;
    const p = f.p;
    const M = d.M;
    let st = 'work';
    for (const port of d.ports) {
      const need = stepOf(port.amt, p, M);
      if (port.kind === 'in' && (f.inb[port.side] ?? 0) < need) st = 'idle';
      if (port.kind === 'out' && (f.outb[port.side] ?? 0) + need > outCap(d, port)) st = 'jam';
    }
    const coins = stepOf(d.coins, p, M);
    if (st === 'work' && coins < 0 && w.coins < -coins) st = 'nosilver';
    const a = stepOf(d.aether, p, M);
    if (st === 'work' && a > 0 && !drawAether(w, i, a)) st = 'starve';
    f.st = st === 'idle' && blocked ? 'jam' : st;
    if (st !== 'work') continue;
    for (const port of d.ports) {
      const k = stepOf(port.amt, p, M);
      if (port.kind === 'in') f.inb[port.side] -= k;
      else {
        f.outb[port.side] = (f.outb[port.side] ?? 0) + k;
        // 作った数（液体は量、エーテルは 1 単位）
        if (port.item === 'aether') w.stats.aetherMade += k / AE;
        else if (k) noteMade(w, port.item, k);
      }
    }
    if (coins) {
      w.coins += coins;
      if (coins > 0) w.stats.earned += coins;
      else w.stats.spent -= coins;
    }
    f.p = (p + 1) % M;
    f.wt = w.tick;
  }
}
// 図面を測る小さな盤の出口：内側の隣のマスにある決まった素材を取り込んで数える。
// item が無い出口は何でも受け取って、物ごとに数える（出口の素材を決める前の下調べ）
function countPort(w, side, id, n) {
  const m = (w.portOut[side] ??= {});
  m[id] = (m[id] ?? 0) + n;
}
function portPhase(w) {
  for (const { i, side, item } of w.ports) {
    const n = sideCell(w, i, OPP[side]);
    const c = w.c[n];
    if (!c || c.re || (item && c.id !== item)) continue;
    countPort(w, side, c.id, c.amt ?? 1);
    w.c[n] = null;
  }
}

export function run(w, ticks) {
  const events = [];
  for (let k = 0; k < ticks; k++) events.push(...step(w));
  return events;
}
