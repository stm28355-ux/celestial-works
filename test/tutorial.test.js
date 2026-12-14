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
  // 燃料の畑だけの段：残りの見本は、畑が回るまで出さない
  clearAll(g);
  build(g, gd, gd.stages[0].layout);
  const c0 = ghostCheck(g, 'bp');
  assert.equal(c0.staged, true);
  assert.equal(c0.running, false);
  assert.equal(c0.built, true);
  assert.ok(c0.cells.every((x) => !x.later));
  // 回ったら全部の見本が出て、見本の工房 → 図面マス → ほかの物の順に並ぶ
  const c1 = ghostCheck(g, 'bp', { running: true });
  assert.equal(c1.built, false);
  const kinds = c1.groups.map((gr) => (gr.tok === '#' ? 0 : gr.sample ? 1 : gr.tok.startsWith('図') ? 2 : 3));
  assert.deepEqual(kinds, [...kinds].sort((x, y) => x - y));
  clearAll(g);
  build(g, first);
  const r = runResearch(g, { ...gd, stages: [first], keep: true }, 8 * 300);
  assert.equal(r.done, true);
  assert.deepEqual(r.errors, []);
  assert.equal(ghostCheck(g, 'bp').built, true);
});

test('人の順：段のあるお手本（2〜6章）は、形を全部置いて落とし、止まったらもう一度落とせば済む', () => {
  for (const ch of [2, 3, 4, 5, 6]) {
    const g = createGame({ testCh: ch });
    // 空へは品物と銀をためてから区画を買うので、通しのテストで見る
    while (currentResearch(g)?.ch === ch && currentResearch(g).id !== 'sky') {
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

test('見本を置く所：前の工房とぶつかるときは、空いた所へずらし、ずらした所で済む', async () => {
  const { autoAnchor, fitAt, guideAnchor } = await import('../src/core/tutorial.js');
  const g = createGame({ testCh: 4 });
  runResearch(g, GUIDES.paper); // 紙の工房を残したまま、次の研究へ
  assert.equal(currentResearch(g).id, 'bp');
  const before = fitAt(g, 'bp', GUIDES.bp.at);
  autoAnchor(g, 'bp');
  const at = guideAnchor(g, 'bp');
  const f = fitAt(g, 'bp', at);
  assert.equal(f.ok, true);
  assert.equal(f.hits, 0);
  if (before.hits) assert.notDeepEqual(at, GUIDES.bp.at);
  // ずらした所でも、人の順で済む
  const r = runAsHuman(g, { ...GUIDES.bp, at, keep: true }, 8 * 600);
  assert.equal(r.done, true);
});
