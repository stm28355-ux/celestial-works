// 図面（C9・docs/decisions.md 5b）。画面なしで動く（ボット・テストも使う）。
//
// 図面は、最大 8×8 の枠の中の仕掛けを、1マスの「図面マス」にまとめた物。
//   ports：枠の面ごとに1つまでの入口・出口 [{ side: 'up'|'right'|'down'|'left', at, kind: 'in'|'out', item, amt }]
//          at は面の左（上）から何マス目か。入口は3面まで。出口は選んだ素材だけ通す
//   M：測った拍の数（120 拍＝1分）。amt は M 拍で入った量・出た量（液体は量、エーテルは細かい単位）
//   aether：M 拍で外から使ったエーテル（1 単位）。coins：M 拍の銀の出入り（仕入れ口は −、売り口は ＋）
//   cost：中の錬金素材・付与剤・道具・図面マス（置くたびにそろえる。外すと戻る）と、紙1つ
//
// 測る：枠の中の据え付けの物を写した小さな盤で、入口の内側のマスに素材を足し続け、
// 出口の外のマスで選んだ素材を受け取って数える。足りないエーテルは外から来たことにして数える。
// 暖まるまで WARM 拍動かしてから、M 拍を数える。

import { AE, FLUID_FULL, ITEMS } from './data.js';
import { cellToken, createWorld, idx, makeTool, parseCell } from './world.js';
import { step } from './sim.js';

export const BP_MAX = 8;
export const BP_M = 120; // 測る拍（1分）
const WARM = 80;
export const SIDES = ['up', 'right', 'down', 'left'];
// 図面に入れられない道具（研究机・倉庫・天窓は工房の外の物とやりとりする）
const BANNED = new Set(['desk', 'store', 'skylight', 'source']);

export function parseFrame(layout) {
  return layout
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.length)
    .map((r) => r.split(/\s+/));
}

// 面の長さ
export function sideLen(fw, fh, side) {
  return side === 'up' || side === 'down' ? fw : fh;
}

// 小さな盤の上での、面 side の at 番目の入口・出口のマス（外の輪）と内側のマス
function portCells(fw, fh, side, at) {
  const W = fw + 2;
  if (side === 'up') return { ring: idx({ W }, at + 1, 0), edge: idx({ W }, at + 1, 1) };
  if (side === 'down') return { ring: idx({ W }, at + 1, fh + 1), edge: idx({ W }, at + 1, fh) };
  if (side === 'left') return { ring: idx({ W }, 0, at + 1), edge: idx({ W }, 1, at + 1) };
  return { ring: idx({ W }, fw + 1, at + 1), edge: idx({ W }, fw, at + 1) };
}

// 中の物の数（費用）。bp は入れ子の図面マス
export function frameCost(rows) {
  const cost = { alch: {}, tool: {}, agent: 0, bp: {}, leaf: 0 };
  for (const row of rows) {
    for (const tok of row) {
      if (tok === '.' || tok === '#') continue;
      if (tok.startsWith('図')) {
        const id = tok.slice(1);
        cost.bp[id] = (cost.bp[id] ?? 0) + 1;
        continue;
      }
      const { f } = parseCell(tok);
      if (!f) continue;
      if (f.t === 'alc') {
        cost.alch[f.m] = (cost.alch[f.m] ?? 0) + 1;
        cost.agent += 1;
        if (f.mode === 'rune') cost.leaf += 1;
      } else if (f.t === 'tool') cost.tool[f.k] = (cost.tool[f.k] ?? 0) + 1;
    }
  }
  return cost;
}

// 置くときに全部でそろえる物（入れ子の図面マスの中身も足す）。paper は紙の数
export function totalCost(bps, id) {
  const d = bps[id];
  const out = { alch: {}, tool: {}, agent: 0, leaf: 0, paper: 1 };
  if (!d) return out;
  const add = (c, n = 1) => {
    for (const [k, v] of Object.entries(c.alch)) out.alch[k] = (out.alch[k] ?? 0) + v * n;
    for (const [k, v] of Object.entries(c.tool)) out.tool[k] = (out.tool[k] ?? 0) + v * n;
    out.agent += c.agent * n;
    out.leaf += (c.leaf ?? 0) * n;
  };
  add(d.cost);
  for (const [sub, n] of Object.entries(d.cost.bp)) {
    const t = totalCost(bps, sub);
    add({ alch: t.alch, tool: t.tool, agent: t.agent, leaf: t.leaf }, n);
    out.paper += t.paper * n;
  }
  return out;
}

// 枠の中を確かめる。why：'size' 大きすぎる / 'tool' 入れられない道具 / 'nest' 入れ子が深い / 'nobp' 知らない図面 /
// 'ports' 入口・出口の決まりに合わない / 'edge' 入口の内側がふさがっている
export function checkFrame(rows, ports, bps = {}) {
  const fh = rows.length;
  const fw = Math.max(0, ...rows.map((r) => r.length));
  if (!fh || !fw || fw > BP_MAX || fh > BP_MAX) return { ok: false, why: 'size' };
  for (const row of rows) {
    for (const tok of row) {
      if (tok.startsWith('図')) {
        const sub = bps[tok.slice(1)];
        if (!sub) return { ok: false, why: 'nobp' };
        if (Object.keys(sub.cost.bp).length) return { ok: false, why: 'nest' };
        continue;
      }
      const { f } = parseCell(tok);
      if (f?.t === 'tool' && BANNED.has(f.k)) return { ok: false, why: 'tool', k: f.k };
    }
  }
  const seen = new Set();
  let ins = 0;
  let outs = 0;
  for (const q of ports) {
    if (!SIDES.includes(q.side) || seen.has(q.side)) return { ok: false, why: 'ports' };
    seen.add(q.side);
    if (q.at < 0 || q.at >= sideLen(fw, fh, q.side)) return { ok: false, why: 'ports' };
    if (!ITEMS[q.item] && !(q.kind === 'out' && q.item === null)) return { ok: false, why: 'ports' };
    if (q.kind === 'in' && q.item === 'aether') return { ok: false, why: 'ports' };
    if (q.kind === 'in') ins += 1;
    else if (q.kind === 'out') outs += 1;
    else return { ok: false, why: 'ports' };
  }
  if (ins > 3 || outs < 1) return { ok: false, why: 'ports' };
  return { ok: true, fw, fh };
}

// 測る。返す物：{ ok, why, ports（amt つき）, aether, coins, M, cost, fw, fh, seen }
// seen：出口ごとに、届いた物と量（item が null の出口は何でも数える）
export function measure(layout, ports, bps = {}) {
  const rows = typeof layout === 'string' ? parseFrame(layout) : layout;
  const chk = checkFrame(rows, ports, bps);
  if (!chk.ok) return chk;
  const r = simulate(rows, ports, bps, chk);
  if (!r.ok) return r;
  if (!r.ports.some((q) => q.kind === 'out' && q.amt > 0)) return { ok: false, why: 'noout', seen: r.seen };
  return r;
}
// 出口 side の素材の見当（出口の素材を決める前の下調べ）。無ければ null。
// 何でも通す出口と、何も通さない出口で測って、届いた物と中で作られた物を候補にし、
// それぞれで測って「1分の数×値段」が一番大きい物。何でも通すと途中の物（溶けたガラスなど）が先に出てしまうので、
// 何も通さないときに中で作られる物も候補にして、候補ごとに測り直す
export function guessOut(layout, ports, side, bps = {}) {
  const rows = typeof layout === 'string' ? parseFrame(layout) : layout;
  const qs = ports.map((q) => (q.side === side ? { ...q, kind: 'out', item: null } : q));
  const chk = checkFrame(rows, qs, bps);
  if (!chk.ok) return null;
  const r = simulate(rows, qs, bps, chk);
  const shut = simulate(rows, qs.map((q) => (q.side === side ? { ...q, item: '-' } : q)), bps, chk);
  const cands = new Set([...Object.keys(r.seen?.[side] ?? {}), ...Object.keys(r.made ?? {}), ...Object.keys(shut.made ?? {})]);
  let best = null;
  let bestV = 0;
  for (const id of cands) {
    if (!ITEMS[id] || id === 'aether') continue;
    const m = simulate(rows, qs.map((q) => (q.side === side ? { ...q, item: id } : q)), bps, chk);
    const q = m.ports?.find((e) => e.side === side);
    const v = q ? (q.amt / unitSize(id)) * Math.max(1, ITEMS[id].price) : 0;
    if (v > bestV) {
      bestV = v;
      best = id;
    }
  }
  return best;
}
function simulate(rows, ports, bps, chk) {
  const { fw, fh } = chk;
  const w = createWorld(fw + 2, fh + 2, { coins: 1e9 });
  w.bps = bps;
  w.extAether = 0;
  w.portOut = {};
  w.ports = [];
  for (let y = 0; y < fh + 2; y++) {
    for (let x = 0; x < fw + 2; x++) {
      const i = idx(w, x, y);
      if (x === 0 || y === 0 || x === fw + 1 || y === fh + 1) {
        w.f[i] = { t: 'wall' };
        continue;
      }
      const tok = rows[y - 1][x - 1] ?? '.';
      if (tok.startsWith('図')) {
        w.f[i] = { t: 'bp', id: tok.slice(1), p: 0, inb: {}, outb: {}, st: 'idle' };
        continue;
      }
      const { f } = parseCell(tok);
      w.f[i] = f; // 中身（素材）は写さない
    }
  }
  const supply = [];
  for (const q of ports) {
    const { ring, edge } = portCells(fw, fh, q.side, q.at);
    if (q.kind === 'out') {
      w.f[ring] = { ...makeTool('port'), item: q.item, side: q.side };
      w.ports.push({ i: ring, side: q.side, item: q.item });
    } else {
      if (w.f[edge] && !(w.f[edge].t === 'tool' && w.f[edge].k === 'grate' && ITEMS[q.item].phase !== 'solid' && ITEMS[q.item].phase !== 'powder')) {
        return { ok: false, why: 'edge', side: q.side };
      }
      supply.push({ q, edge });
    }
  }
  const added = {};
  const feed = () => {
    for (const { q, edge } of supply) {
      const ph = ITEMS[q.item].phase;
      const c = w.c[edge];
      const airy = c && !c.re && (ITEMS[c.id].phase === 'gas' || ITEMS[c.id].phase === 'aether');
      let a = 0;
      if (ph === 'solid' || ph === 'powder') {
        if (!c || airy) {
          w.c[edge] = { id: q.item };
          a = 1;
        }
      } else if (!c || (airy && c.id !== q.item)) {
        w.c[edge] = { id: q.item, amt: FLUID_FULL };
        a = FLUID_FULL;
      } else if (c.id === q.item && c.amt < FLUID_FULL) {
        a = FLUID_FULL - c.amt;
        c.amt = FLUID_FULL;
      }
      added[q.side] = (added[q.side] ?? 0) + a;
    }
  };
  const ticks = (n) => {
    for (let k = 0; k < n * w.beatLen; k++) {
      feed();
      step(w);
    }
  };
  ticks(WARM);
  for (const k of Object.keys(added)) added[k] = 0;
  w.portOut = {};
  w.extAether = 0;
  const c0 = { earned: w.stats.earned, spent: w.stats.spent };
  ticks(BP_M);
  const out = ports.map((q) => ({ ...q, amt: q.kind === 'in' ? added[q.side] ?? 0 : w.portOut[q.side]?.[q.item] ?? 0 }));
  return {
    seen: w.portOut,
    made: w.stats.made,
    ok: true,
    fw,
    fh,
    M: BP_M,
    ports: out,
    aether: w.extAether,
    coins: w.stats.earned - c0.earned - (w.stats.spent - c0.spent),
    cost: frameCost(rows),
    layout: rows.map((r) => r.join(' ')).join('\n'),
  };
}

// 盤の範囲を、図面の枠の配置の文字列にする（据え付けの物だけ）
export function frameFromWorld(w, x0, y0, x1, y1) {
  const rows = [];
  for (let y = y0; y <= y1; y++) {
    const row = [];
    for (let x = x0; x <= x1; x++) {
      const f = w.f[idx(w, x, y)];
      if (!f) row.push('.');
      else if (f.rock) row.push('#');
      else if (f.t === 'bp') row.push('図' + f.id);
      else row.push(cellToken(f, null));
    }
    rows.push(row);
  }
  return rows;
}

// 出口の主な素材（絵と名前に使う）
export function mainOutput(d) {
  const outs = d.ports.filter((q) => q.kind === 'out').sort((a, b) => b.amt / unitSize(b.item) - a.amt / unitSize(a.item));
  return outs[0]?.item ?? null;
}
function unitSize(id) {
  const ph = ITEMS[id].phase;
  if (ph === 'aether') return AE;
  return ph === 'solid' || ph === 'powder' ? 1 : FLUID_FULL;
}
// 1分あたりの数（液体は 8 で1つ、エーテルは付与した物が使うのと同じ 1 単位）
export function perMinute(q) {
  return q.amt / unitSize(q.item);
}
