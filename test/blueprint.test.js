// 図面（C9）：測る・図面マスを置く・外すと戻る・入れ子は1回まで
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measure, totalCost } from '../src/core/blueprint.js';
import { createGame, makeBlueprint, placeAt, placeCheck, removeAt, invCount, agentCount, gameStep } from '../src/core/game.js';
import { BP_PANE } from '../src/core/guides.js';
import { fromLayout, idx } from '../src/core/world.js';
import { run } from '../src/core/sim.js';

test('ガラス板の図面を測ると、板が出て、エーテルと銀を使う', () => {
  const r = measure(BP_PANE.layout, BP_PANE.ports);
  assert.ok(r.ok, r.why);
  const out = r.ports.find((q) => q.kind === 'out');
  assert.ok(out.amt >= 12, `板 ${out.amt}/分`);
  assert.ok(r.aether > 0);
  assert.ok(r.coins < 0, '仕入れ口の星砂の分だけ銀が減る');
  assert.deepEqual(r.cost.alch, { salamander: 1, gnome: 1, scale: 1 });
  assert.equal(r.cost.agent, 3);
});

test('枠の決まり：大きすぎる・研究机・出口なし・入口4つはだめ', () => {
  const big = Array.from({ length: 9 }, () => '. . .').join('\n');
  assert.equal(measure(big, [{ side: 'down', at: 0, kind: 'out', item: 'pane' }]).why, 'size');
  assert.equal(measure('机 .', [{ side: 'down', at: 0, kind: 'out', item: 'pane' }]).why, 'tool');
  assert.equal(measure('. .', [{ side: 'up', at: 0, kind: 'in', item: 'water' }]).why, 'ports');
  assert.equal(measure('. .', [{ side: 'down', at: 0, kind: 'out', item: 'pane' }]).why, 'noout');
});

test('図面マスは入口の水を取り込み、測った割合で出口へ出す（同じ配置は同じ結果）', () => {
  // 水を氷にする図面：上から水、下へ氷
  const bps = {};
  const d = measure('. \n*鱗 .', [
    { side: 'up', at: 1, kind: 'in', item: 'water' },
    { side: 'down', at: 1, kind: 'out', item: 'ice' },
  ]);
  assert.ok(d.ok, d.why);
  bps.ice = { ...d, id: 'ice' };
  const w = fromLayout(`
    # *玉> . #
    # # 図ice #
    # # . #
    # # 売 #
    # *火 . #
  `);
  w.bps = bps;
  // 泉のエーテルは源から
  w.f[idx(w, 0, 0)] = { t: 'tool', k: 'source', dir: 1 };
  w.f[idx(w, 0, 1)] = { t: 'tool', k: 'source', dir: 1 };
  w.f[idx(w, 3, 1)] = { t: 'tool', k: 'source', dir: 1 };
  run(w, 400);
  const iceOut = d.ports.find((q) => q.kind === 'out').amt;
  assert.ok(iceOut > 0);
  assert.ok((w.stats.sold.ice ?? 0) > 0, '氷が売れた');
});

test('図面マスを置くと中身と紙を使い、外すと全部戻る。入れ子は1回まで', () => {
  const g = createGame({ testCh: 4 });
  g.flags.blueprint = true;
  g.mats.paper = 2;
  const d = makeBlueprint(g, BP_PANE.layout, BP_PANE.ports, 'ガラス板', '板');
  assert.ok(d.ok);
  const x = 4;
  const y = 40;
  const a0 = agentCount(g);
  const coins0 = g.world.coins;
  const r = placeAt(g, x, y, { kind: 'bp', id: '板' });
  assert.ok(r.ok, r.why);
  assert.equal(agentCount(g), a0 - 3);
  assert.equal(g.mats.paper, 1);
  assert.ok(g.world.coins < coins0, '持っていない錬金素材と仕入れ口を買った');
  assert.ok(removeAt(g, x, y).ok);
  assert.equal(agentCount(g), a0);
  assert.equal(g.mats.paper, 2);
  assert.equal(invCount(g, 'alch', 'gnome') >= 1, true);
  // 入れ子：板の図面マスを2つ入れた図面は作れる。それを入れた図面は作れない
  const two = makeBlueprint(g, '図板 図板', [{ side: 'down', at: 0, kind: 'out', item: 'pane' }], null, '板2');
  assert.ok(two.ok, two.why);
  assert.equal(totalCost(g.bps, '板2').agent, 6);
  assert.equal(totalCost(g.bps, '板2').paper, 3);
  const deep = makeBlueprint(g, '図板2', [{ side: 'down', at: 0, kind: 'out', item: 'pane' }]);
  assert.equal(deep.why, 'nest');
  // 紙が足りないと置けない
  g.mats.paper = 0;
  assert.equal(placeCheck(g, x, y, { kind: 'bp', id: '板' }).why, 'paper');
  gameStep(g);
});
