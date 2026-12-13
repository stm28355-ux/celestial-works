// お手本のボット：研究ごとのお手本（src/core/guides.js）を、本編と同じ決まり（値段・付与剤・開いた物）で置いて動かす。
// テスト（test/campaign.test.js）と測る道具（tools/campaign.mjs）が使う。

import { buySection, createGame, currentResearch, gameStep, makeBlueprint, matCount, placeAt, placeCheck, removeAt, isOpen } from './game.js';
import { ITEMS, FLUID_FULL, AE } from './data.js';
import { cellToken, parseCell } from './world.js';
import { GUIDES } from './guides.js';

// 配置の文字列の1マスを、手に持つ物に直す
export function handOf(tok) {
  const { f, c } = parseCell(tok);
  if (f?.t === 'wall') return { kind: 'tool', id: 'wall' };
  if (f?.t === 'bp') return { kind: 'bp', id: f.id };
  if (f?.t === 'tool') return { kind: 'tool', id: f.k, dir: f.dir, feedM: f.m, out: f.out };
  if (f?.t === 'alc') return f.mode === 'rune' ? { kind: 'alch', id: f.m, dir: f.dir, mode: 'rune', rune: f.rune } : { kind: 'alch', id: f.m, dir: f.dir, mode: 'aether' };
  if (c?.re) return { kind: 'alch', id: c.re, dir: c.dir, mode: 'raw' };
  if (c) throw new Error(`お手本に素材は置けない：${tok}`);
  return null;
}

export function parseRows(text) {
  return text
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.length > 0)
    .map((r) => r.split(/\s+/));
}

// 開いた区画の物を全部外す（手持ちに戻る）。中身のある倉庫は残す
export function clearAll(g) {
  const w = g.world;
  for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) if (isOpen(g, x, y)) removeAt(g, x, y), removeAt(g, x, y);
}

// 見本の工房のマス（図面の frame の中）。ボットは図面を直に作るので、見本の壁のほかは置かない。
// 人も、図面にした後は見本を外してよい（付与剤が戻る）
export function sampleCells(guide) {
  const out = new Set();
  for (const b of guide.blueprints ?? []) {
    if (!b.frame) continue;
    parseRows(b.layout).forEach((row, y) => row.forEach((_, x) => out.add(`${b.frame[0] + x},${b.frame[1] + y}`)));
  }
  return out;
}
// お手本を置く。置けなかったマスを返す。同じ物がもうあればそのまま、違う据え付けの物があれば外して置き直す
export function build(g, guide, layout = guide.layout) {
  const [ox, oy] = guide.at;
  const w = g.world;
  const errors = [];
  const samples = sampleCells(guide);
  parseRows(layout).forEach((row, dy) =>
    row.forEach((tok, dx) => {
      // 前の研究の工房に手を入れる（keep）ときは、'.' のマスの物を外す（見本の所はそのまま）
      if (tok === '.' && guide.keep && !samples.has(`${dx},${dy}`)) {
        const f = w.f[(oy + dy) * w.W + ox + dx];
        if (f && !f.rock) removeAt(g, ox + dx, oy + dy);
        return;
      }
      if (tok === '.') return;
      if (tok !== '#' && samples.has(`${dx},${dy}`)) return;
      const hand = handOf(tok);
      if (!hand) return;
      const x = ox + dx;
      const y = oy + dy;
      const i = y * w.W + x;
      if (w.f[i] && !w.f[i].rock) {
        if (cellToken(w.f[i], null) === tok) return;
        removeAt(g, x, y);
      }
      const r = placeAt(g, x, y, hand);
      if (!r.ok) errors.push(`${tok}@${dx},${dy}:${r.why}`);
    }),
  );
  return errors;
}

// 先に置いて動かしておく段（燃料の畑だけ先に回すなど）。stages：[{ layout, drops, ticks }]
function runStages(g, guide) {
  const errors = [];
  for (const st of guide.stages ?? []) {
    errors.push(...build(g, guide, st.layout));
    const plan = schedule(st);
    runTicks(g, guide.at, plan, st.ticks, null);
  }
  return errors;
}
function runTicks(g, at, plan, maxTicks, r0, stop = null) {
  const [ox, oy] = at;
  let t = 0;
  let k = 0;
  let dropped = 0;
  const pending = [];
  while (t < maxTicks && (r0 === null || currentResearch(g) === r0) && !(stop && t % 8 === 0 && stop())) {
    while (k < plan.length && plan[k].t <= t) pending.push(plan[k++]);
    // 落とせない（ふさがっている・銀が無い）ときは次の刻みにもう一度
    for (let n = 0; n < pending.length; n++) {
      const d = pending[n];
      const hand = { kind: 'alch', id: d.m, mode: 'raw', dir: 1 };
      if (placeCheck(g, ox + d.x, oy + d.y, hand).ok) {
        placeAt(g, ox + d.x, oy + d.y, hand);
        dropped += 1;
        pending.splice(n--, 1);
        break; // 1刻みに1つ（人の手の速さ）
      }
    }
    gameStep(g);
    t += 1;
  }
  return { t, dropped };
}

// 手で落とす予定：[{ t, x, y, m }]（x, y はお手本の左上から）
export function schedule(guide) {
  const out = [];
  for (const d of guide.drops ?? []) {
    for (let n = 0; n < d.times; n++) {
      for (const [m, off] of d.seq) out.push({ t: (d.start ?? 0) + n * d.every + off, x: d.x, y: d.y, m });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

// sell：研究机を売り口に替えて、作った物を売って銀を稼ぐ（人も同じことができる）
const toSell = (gd) => {
  const sw = (l) => l.replace(/机/g, '売');
  return { ...gd, layout: sw(gd.layout), stages: gd.stages?.map((st) => ({ ...st, layout: sw(st.layout) })) };
};
// 区画の品物をためる段。prep：[{ use: 研究の id, until: { 物: 数, coins: 銀 }, sell }]。前の章のお手本を動かし、研究机が「ためる物」を受け取る。
// 届いた数は手元へ移す（人なら倉庫にためて区画を買う。ボットは研究机のまま数え、次のお手本と重ならないようにする）。
// 倉庫にたまったエーテル液は付与剤として手元へ。全部たまったら buy の区画を下から買う
export function stash(g) {
  g.world.f.forEach((f) => {
    if (f?.t !== 'tool' || f.k !== 'store') return;
    for (const [id, n] of Object.entries(f.stock)) {
      const fluid = ITEMS[id].phase !== 'solid' && ITEMS[id].phase !== 'powder';
      const units = fluid ? Math.floor(n / FLUID_FULL) : n;
      if (id === 'aliquid') g.agent += units;
      else g.mats[id] = (g.mats[id] ?? 0) + units;
    }
    f.stock = {};
  });
}
export function runPrep(g, guide) {
  const errors = [];
  const w = g.world;
  for (const p of guide.prep ?? []) {
    const gd = p.sell ? toSell(GUIDES[p.use]) : GUIDES[p.use];
    const keep = w.research;
    const { coins = 0, ...items } = p.until;
    w.research = { needs: items, got: {} };
    clearAll(g);
    for (const b of gd.blueprints ?? []) if (!g.bps[b.id]) makeBlueprint(g, b.layout, b.ports, b.name, b.id);
    errors.push(...runStages(g, gd));
    errors.push(...build(g, gd));
    const enough = () => w.coins >= coins && Object.entries(items).every(([id, n]) => (w.research.got[id] ?? 0) >= n);
    runTicks(g, gd.at, schedule(gd), 8 * 60 * 20, null, enough);
    for (const [id, n] of Object.entries(w.research.got)) {
      if (id === 'aliquid') g.agent += n;
      else g.mats[id] = (g.mats[id] ?? 0) + n;
    }
    w.research = keep;
    stash(g);
    clearAll(g);
  }
  for (const [sx, sy] of guide.buy ?? []) if (!buySection(g, sx, sy)) errors.push(`区画${sx},${sy}`);
  return errors;
}

// 1つの研究をお手本で進める。返す物：{ ticks, done, coins0, coins1, errors, dropped }
export function runResearch(g, guide, maxTicks = 8 * 60 * 30) {
  const r0 = currentResearch(g);
  const coins0 = g.world.coins;
  if (!guide.keep) clearAll(g);
  // お手本の図面を作る（同じ名前の図面が無ければ）
  for (const b of guide.blueprints ?? []) if (!g.bps[b.id]) makeBlueprint(g, b.layout, b.ports, b.name, b.id);
  const tp = g.rec.ticks;
  const errors = runPrep(g, guide);
  if (guide.prep) clearAll(g);
  const prep = g.rec.ticks - tp;
  const t0 = g.rec.ticks;
  errors.push(...runStages(g, guide));
  errors.push(...build(g, guide));
  const { dropped } = runTicks(g, guide.at, schedule(guide), maxTicks, r0);
  return { ticks: g.rec.ticks - t0, prep, done: currentResearch(g) !== r0, coins0, coins1: g.world.coins, errors, dropped };
}

// 燃料の畑が回った：見本の所のエーテルが合わせて 100 を超えた（燃料の畑だけで 15〜25 秒）
export const RUN_AETHER = 100;
export function guideAether(g, guide) {
  const w = g.world;
  const [ox, oy] = guide.at;
  let s = 0;
  parseRows(guide.layout).forEach((row, dy) =>
    row.forEach((t, dx) => {
      const c = w.c[(oy + dy) * w.W + ox + dx];
      if (c && c.id === 'aether') s += c.amt / AE;
    }),
  );
  return s;
}

// 人の順で1つの研究を進める（見本の「今やること」の順）：燃料の畑のあるお手本は、まず燃料の畑だけ置いて落とし、
// エーテルが回ったら（RUN_AETHER）残りを全部置く。研究机に何も入らないまま 40 秒たったら（止まったら）1回分だけ落とす。
// 返す物：{ ticks, done, errors, drops }
export function runAsHuman(g, guide, maxTicks = 8 * 600) {
  const r0 = currentResearch(g);
  if (!guide.keep) clearAll(g);
  for (const b of guide.blueprints ?? []) if (!g.bps[b.id]) makeBlueprint(g, b.layout, b.ports, b.name, b.id);
  const first = guide.stages ? guide.stages[0] : guide;
  const errors = build(g, guide, guide.gen ? first.layout : undefined);
  const once = (first.drops ?? []).map((d) => ({ ...d, times: d.times, every: d.every }));
  const t0 = g.rec.ticks;
  let drops = 0;
  const sum = () => Object.values(g.world.research.got).reduce((a, b) => a + b, 0);
  const dropAll = (times) => {
    const plan = schedule({ drops: once.map((d) => ({ ...d, times })) });
    drops += runTicks(g, guide.at, plan, Math.max(1, ...plan.map((e) => e.t + 1)) + 8, r0).dropped;
  };
  dropAll(Math.max(1, ...once.map((d) => d.times)));
  if (guide.gen) {
    // 回るまで待つ（1分たっても回らなければ、もう1回分落とす）
    for (let k = 0; k < 4 && guideAether(g, guide) < RUN_AETHER; k++) {
      runTicks(g, guide.at, [], 8 * 60, r0, () => guideAether(g, guide) >= RUN_AETHER);
      if (guideAether(g, guide) < RUN_AETHER) dropAll(1);
    }
    errors.push(...build(g, guide));
  }
  // 段のあるお手本の、形ができてから落とす物（feed）
  const feed = guide.stages ? schedule(guide) : [];
  if (feed.length) runTicks(g, guide.at, feed, Math.max(...feed.map((e) => e.t)) + 8, r0);
  let last = sum();
  let quiet = 0;
  while (g.rec.ticks - t0 < maxTicks && currentResearch(g) === r0) {
    runTicks(g, guide.at, [], 80, r0);
    const now = sum();
    quiet = now === last ? quiet + 80 : 0;
    last = now;
    if (quiet >= 320 && once.length) {
      dropAll(1);
      quiet = 0;
    }
  }
  return { ticks: g.rec.ticks - t0, done: currentResearch(g) !== r0, errors, drops };
}

// 章の順に全部のお手本を置いていく（通し）
export function playCampaign(opts = {}) {
  const g = createGame();
  const rows = [];
  while (currentResearch(g)) {
    const r = currentResearch(g);
    const guide = GUIDES[r.id];
    if (!guide) {
      rows.push({ id: r.id, ch: r.ch, missing: true });
      break;
    }
    for (const pre of guide.before ?? []) pre(g);
    const res = runResearch(g, guide, opts.maxTicks);
    rows.push({ id: r.id, ch: r.ch, ...res, agent: g.agent });
    if (!res.done) break;
  }
  return { g, rows };
}
