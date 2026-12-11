// 「今やること」の見本（src/core/tutorial.js）：見本はお手本と同じ形で、写せば研究が済む
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agentCount, createGame, currentResearch } from '../src/core/game.js';
import { build, clearAll, runAsHuman, runResearch } from '../src/core/bot.js';
import { GUIDES } from '../src/core/guides.js';
import { RESEARCH } from '../src/core/progress.js';
import { HINTS, dropOrder, ghostCheck, ghostOf } from '../src/core/tutorial.js';

test('どの研究にも、ねらいと見本がある。付与のつるまでは見本を最初から出す', () => {
  for (const r of RESEARCH) {
    assert.ok(HINTS[r.id]?.aim, r.id);
    assert.ok(ghostOf(r.id)?.cells.length, r.id);
  }
  const tut = RESEARCH.filter((r) => HINTS[r.id].tut).map((r) => r.id);
  assert.deepEqual(tut, ['water', 'stem', 'fiber', 'ice', 'ash', 'furnace', 'vine']);
});

test('お手本どおりに置くと、見本は「形ができた」になる。違う物は外す所に出る', () => {
  const g = createGame();
  const before = ghostCheck(g, 'water');
  assert.equal(before.built, false);
  assert.deepEqual(
    before.groups.map((gr) => [gr.tok, gr.left]),
    [
      ['#', 10],
      ['机', 1],
    ],
  );
  build(g, GUIDES.water);
  const after = ghostCheck(g, 'water');
  assert.equal(after.built, true);
  assert.deepEqual(dropOrder(after.drops), ['undine']);
  // 繊維は別の所に作る。付与の火種は縦穴の壁を1つ炉に置き換える
  assert.equal(ghostCheck(g, 'fiber').clear, 0);
  assert.equal(ghostCheck(g, 'furnace').clear, 1);
});

test('付与のつる：前の炉を残したままでも付与剤が足り、形を一度に置いて2回落とせば動き出す', () => {
  const g = createGame({ testCh: 2 });
  runResearch(g, GUIDES.furnace);
  assert.equal(currentResearch(g).id, 'vine');
  const c = ghostCheck(g, 'vine');
  assert.ok(agentCount(g) >= c.agentsNeeded, `${agentCount(g)} < ${c.agentsNeeded}`);
  assert.equal(c.boot, 2);
  // 人のように：最後の形を一度に置き、最初の茎だけ手で落とす（段に分けない）
  const flat = { at: GUIDES.vine.at, layout: GUIDES.vine.layout, drops: GUIDES.vine.stages[0].drops, keep: true };
  const r = runResearch(g, flat, 8 * 180);
  assert.equal(r.done, true);
  assert.deepEqual(r.errors, []);
});

test('図面にする：人の順（畑と見本を組んで落とし、図面を作ってから図面マスを置く）で研究が済む', () => {
  const g = createGame({ testCh: 4 });
  runResearch(g, GUIDES.paper);
  assert.equal(currentResearch(g).id, 'bp');
  const gd = GUIDES.bp;
  const first = { at: gd.at, layout: gd.layout.replace(/図板/g, '.'), drops: gd.stages[0].drops, ticks: 200 };
  // 図面マスの前の形ができたら、見本は落とす所を出す
  clearAll(g);
  build(g, first);
  const c = ghostCheck(g, 'bp');
  assert.equal(c.base, true);
  assert.equal(c.built, false);
  const r = runResearch(g, { ...gd, stages: [first], keep: true }, 8 * 300);
  assert.equal(r.done, true);
  assert.deepEqual(r.errors, []);
  assert.equal(ghostCheck(g, 'bp').built, true);
});

test('人の順：段のあるお手本（2〜5章）は、形を全部置いて落とし、止まったらもう一度落とせば済む', () => {
  for (const ch of [2, 3, 4, 5]) {
    const g = createGame({ testCh: ch });
    while (currentResearch(g)?.ch === ch) {
      const id = currentResearch(g).id;
      const gd = GUIDES[id];
      for (const pre of gd.before ?? []) pre(g);
      if (gd.stages) {
        const r = runAsHuman(g, gd);
        assert.ok(r.done, `${id} が人の順で済まない`);
        assert.deepEqual(r.errors, [], id);
      } else assert.ok(runResearch(g, gd).done, id);
    }
  }
});
