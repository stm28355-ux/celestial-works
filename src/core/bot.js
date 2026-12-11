// お手本のボット：研究ごとのお手本（src/core/guides.js）を、本編と同じ決まり（値段・付与剤・開いた物）で置いて動かす。
// テスト（test/campaign.test.js）と測る道具（tools/campaign.mjs）が使う。

import { createGame, currentResearch, gameStep, makeBlueprint, placeAt, placeCheck, removeAt, isOpen } from './game.js';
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

// お手本を置く。置けなかったマスを返す。同じ物がもうあればそのまま、違う据え付けの物があれば外して置き直す
export function build(g, guide, layout = guide.layout) {
  const [ox, oy] = guide.at;
  const w = g.world;
  const errors = [];
  parseRows(layout).forEach((row, dy) =>
    row.forEach((tok, dx) => {
      if (tok === '.') return;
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
function runTicks(g, at, plan, maxTicks, r0) {
  const [ox, oy] = at;
  let t = 0;
  let k = 0;
  let dropped = 0;
  const pending = [];
  while (t < maxTicks && (r0 === null || currentResearch(g) === r0)) {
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

// 1つの研究をお手本で進める。返す物：{ ticks, done, coins0, coins1, errors, dropped }
export function runResearch(g, guide, maxTicks = 8 * 60 * 30) {
  const r0 = currentResearch(g);
  const coins0 = g.world.coins;
  if (!guide.keep) clearAll(g);
  // お手本の図面を作る（同じ名前の図面が無ければ）
  for (const b of guide.blueprints ?? []) if (!g.bps[b.id]) makeBlueprint(g, b.layout, b.ports, b.name, b.id);
  const t0 = g.rec.ticks;
  const errors = runStages(g, guide);
  errors.push(...build(g, guide));
  const { dropped } = runTicks(g, guide.at, schedule(guide), maxTicks, r0);
  return { ticks: g.rec.ticks - t0, done: currentResearch(g) !== r0, coins0, coins1: g.world.coins, errors, dropped };
}

// 人の順で1つの研究を進める：見本の形を全部置いてから、落とす所に最初の素を落とし、
// 研究机に何も入らないまま 40 秒たったら（止まったら）もう一度落とす。図面は形を置く前に作る。
// 返す物：{ ticks, done, errors, drops }
export function runAsHuman(g, guide, maxTicks = 8 * 600) {
  const r0 = currentResearch(g);
  if (!guide.keep) clearAll(g);
  for (const b of guide.blueprints ?? []) if (!g.bps[b.id]) makeBlueprint(g, b.layout, b.ports, b.name, b.id);
  const errors = build(g, guide);
  const first = guide.stages ? guide.stages[0] : guide;
  const once = (first.drops ?? []).map((d) => ({ ...d, times: d.times, every: d.every }));
  const t0 = g.rec.ticks;
  let drops = 0;
  const sum = () => Object.values(g.world.research.got).reduce((a, b) => a + b, 0);
  const dropAll = (times) => {
    const plan = schedule({ drops: once.map((d) => ({ ...d, times })) });
    drops += runTicks(g, guide.at, plan, Math.max(1, ...plan.map((e) => e.t + 1)) + 8, r0).dropped;
  };
  dropAll(Math.max(1, ...once.map((d) => d.times)));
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
