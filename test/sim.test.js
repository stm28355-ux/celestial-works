import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromLayout, toLayout, totals, idx } from '../src/core/world.js';
import { step, run } from '../src/core/sim.js';

const lay = (s) =>
  s
    .split('\n')
    .map((r) => r.trim().split(/\s+/).join(' '))
    .filter((r) => r.length > 0)
    .join('\n');
const at = (w, x, y) => w.c[idx(w, x, y)];
const fx = (w, x, y) => w.f[idx(w, x, y)];

test('配置の文字列は行き来しても同じ', () => {
  const s = lay(`
    # 仕:笛< 仕:玉 . 坂> #
    # *火 @金笛> 格エ3 水5 #
    # 茎 !鱗 溶金 売 机
  `);
  assert.equal(toLayout(fromLayout(s)), s);
});

test('固体は落ちて積もり、水の中へは沈む', () => {
  const w = fromLayout(`
    . 茎 .
    . 板 .
    . . .
    # 水 #
    # # #
  `);
  run(w, 6);
  assert.equal(at(w, 1, 3).id, 'pane');
  assert.equal(at(w, 1, 2).id, 'stem');
  assert.equal(totals(w).water, 8);
});

test('粉は下がふさがると斜めにくずれる', () => {
  const w = fromLayout(`
    . 砂 .
    . 茎 .
    # # #
  `);
  run(w, 3);
  assert.equal(at(w, 1, 1).id, 'stem');
  assert.ok(at(w, 0, 1)?.id === 'sand' || at(w, 2, 1)?.id === 'sand');
});

test('液体はならして量が変わらない。重い液体は下へ', () => {
  const w = fromLayout(`
    # . . . . #
    # 溶金 . . . #
    # 水 水 . . #
    # # # # # #
  `);
  run(w, 80);
  const t = totals(w);
  assert.equal(t.water, 16);
  assert.equal(t.mgold, 8);
  // 溶けた金は床に沈む
  for (let x = 1; x <= 4; x++) assert.notEqual(at(w, x, 1)?.id, 'mgold');
  assert.ok([1, 2, 3, 4].some((x) => at(w, x, 2)?.id === 'mgold'));
});

test('蒸気は昇る。エーテルは壁で囲めば減らず、格子は通る。薄いエーテルは消えていく', () => {
  const g = fromLayout(`
    # . . #
    # . . #
    # 蒸 . #
    # # # #
  `);
  run(g, 20);
  assert.equal(totals(g).steam, 8);
  assert.ok([1, 2].some((x) => at(g, x, 0)?.id === 'steam'));

  const room = `
    # エ エ # . . . #
    # エ エ X . . . #
    # エ エ # . . . #
    # エ エ # . . . #
    # # # # # # # #
  `;
  const sealed = fromLayout(room.replace('X', '#'));
  run(sealed, 80);
  assert.equal(totals(sealed).aether, 64);
  assert.ok([4, 5, 6].every((x) => [0, 1, 2, 3].every((y) => at(sealed, x, y) === null)));

  const open = fromLayout(room.replace('X', '格'));
  run(open, 80);
  assert.ok([4, 5, 6].some((x) => [0, 1, 2, 3].some((y) => at(open, x, y)?.id === 'aether')));
  assert.ok(totals(open).aether <= 64);

  // 広い部屋の薄いエーテルは消える。細い通り道（両側がふさがったマス）の中では残る
  const thin = fromLayout(`
    # . . . . . . #
    # . . . . . . #
    # . . エ . . . #
    # # # # # # # #
  `);
  run(thin, 400);
  assert.equal(totals(thin).aether, undefined);
  const pipe = fromLayout(`
    # # # # # # # #
    # エ0.5 . . . . . #
    # # # # # # # #
  `);
  run(pipe, 400);
  assert.equal(totals(pipe).aether, 0.5);
});

test('炉はエーテルが無いと止まり、あると氷をゆるめる', () => {
  const off = fromLayout(`
    # . *火 氷 #
    # # # # #
  `);
  step(off);
  assert.equal(at(off, 3, 0).id, 'ice');
  assert.equal(fx(off, 2, 0).st, 'starve');

  const on = fromLayout(`
    # エ *火 氷 #
    # # # # #
  `);
  step(on);
  assert.equal(at(on, 3, 0).id, 'water');
  assert.equal(at(on, 3, 0).amt, 8);
  assert.equal(fx(on, 2, 0).st, 'work');
  assert.equal(on.stats.aetherUsed, 1);
});

test('炉は木の物を燃やしてエーテルと灰にする（茎 6・繊維 8）。燃やすだけならエーテルを使わない', () => {
  const w = fromLayout(`
    # . *火 茎 #
    # # # # #
  `);
  step(w);
  assert.equal(at(w, 3, 0).id, 'ash');
  assert.equal(totals(w).aether, 6);
  assert.equal(w.stats.aetherUsed, 0);
  assert.equal(w.stats.aetherMade, 6);
  const w2 = fromLayout(`
    # エ2 *火 繊 #
    # # # # #
  `);
  step(w2);
  assert.equal(w2.stats.aetherMade, 8);
});

test('石刃は切った物を向こう側へはじく', () => {
  const w = fromLayout(`
    # エ *刃 茎 . #
    # # # # # #
  `);
  step(w);
  assert.equal(at(w, 3, 0), null);
  assert.equal(at(w, 4, 0).id, 'fiber');
});

test('鱗は満ちた水だけ氷にし、小部屋（4方が据え付けの物）の濃いエーテル（6 以上）だけ液にする。動力はほかのエーテルから先に取る', () => {
  const w = fromLayout(`
    # # エ4 # #
    # 水 *鱗 水5 #
    # # # # #
  `);
  run(w, 1);
  assert.equal(at(w, 1, 1).id, 'ice');
  assert.equal(at(w, 3, 1).id, 'water');

  // 閉じた小部屋の濃いエーテルを液にし、動力は鱗の横の通り道から取る
  const a = fromLayout(`
    # # # # #
    # エ6 *鱗 エ3 #
    # # # # #
  `);
  step(a);
  assert.equal(totals(a).aliquid, 6);
  assert.equal(totals(a).aether, 2);
  // 通り道の中の濃いエーテルは液にならない（動力に使うだけ）。隣に物が詰まっていても、据え付けの物でなければ小部屋ではない
  const open = fromLayout(`
    # # # # #
    # エ7 *鱗 # #
    # エ7 # # #
  `);
  step(open);
  assert.equal(totals(open).aliquid, undefined);
  const plugged = fromLayout(`
    # # # # #
    # エ7 *鱗 # #
    # 砂 # # #
    # # # # #
  `);
  step(plugged);
  assert.equal(totals(plugged).aliquid, undefined);
  // 薄いエーテルは液にならない
  const thin = fromLayout(`
    # # # # #
    # エ5 *鱗 エ3 #
    # # # # #
  `);
  step(thin);
  assert.equal(fx(thin, 2, 1).st, 'idle');
  // ほかに動力が無ければ、液にするマスから取り、残りを液にする（6 と少しの部屋でも液になる）
  const b = fromLayout(`
    # # # #
    # エ *鱗 #
    # # # #
  `);
  step(b);
  assert.equal(totals(b).aliquid, 7);
  const c = fromLayout(`
    # # # #
    # エ6.5 *鱗 #
    # # # #
  `);
  step(c);
  assert.equal(fx(c, 2, 1).st, 'work');
  assert.equal(totals(c).aliquid, 5);
});

test('星砂はガラスを砂に砕く', () => {
  const w = fromLayout(`
    # エ *星 ガ #
    # # # # #
  `);
  step(w);
  assert.equal(at(w, 3, 0).id, 'sand');
});

test('ゼリーは合わせ表の2つを合わせる（液体は満杯を1つ）', () => {
  const w = fromLayout(`
    # # エ # #
    # 繊 *ゼ 繊 #
    # # # # #
  `);
  step(w);
  assert.deepEqual(totals(w).cloth, 1);
  assert.equal(totals(w).fiber, undefined);

  const p = fromLayout(`
    # # エ # #
    # 繊 *ゼ 水 #
    # # # # #
  `);
  step(p);
  assert.equal(totals(p).paper, 1);
  assert.equal(totals(p).water, undefined);
});

test('刻印したゼリーは、その属性の物を含む組だけ合わせる（金の刻印は繊維2つを布にせず、金粉と繊維を金糸にする）', () => {
  const w = fromLayout(`
    # # エ # #
    # 繊 @金ゼ 繊 #
    # # # # #
  `);
  step(w);
  assert.equal(totals(w).cloth, undefined);
  assert.equal(totals(w).fiber, 2);

  const t = fromLayout(`
    # # エ # #
    # 粉 @金ゼ 繊 #
    # # # # #
  `);
  step(t);
  assert.equal(totals(t).thread, 1);
  // 金糸は右（繊維のいたマス）に出る
  assert.equal(at(t, 3, 1).id, 'thread');
});

test('賢者の石の変成：満ちた水を命の水に。素の石はつながった鉛を一気に金に', () => {
  const w = fromLayout(`
    # エ *賢 水 #
    # # # # #
  `);
  step(w);
  assert.equal(at(w, 3, 0).id, 'elixir');

  const r = fromLayout(`
    . !賢 . .
    !鉛 !鉛 !鉛 !鉛
    # # # #
  `);
  step(r);
  assert.equal(totals(r).gold, 4);
  assert.equal(totals(r)['!stone'], undefined);
});

test('泉は口の向きへ水を出し、つるは水を吸って茎を伸ばす。つながった茎は落ちない', () => {
  const w = fromLayout(`
    # . . . . #
    # . . . . #
    # # . # # #
    # エ *つ 水 *玉< #
    # # # # エ #
    # # # # # #
  `);
  run(w, 4 * 3);
  assert.equal(at(w, 2, 2)?.id, 'stem', toLayout(w));
  assert.equal(at(w, 2, 1)?.id, 'stem');
  assert.equal(at(w, 2, 0)?.id, 'stem');
  assert.equal(totals(w).water, 8); // つるが使った分を泉が足す
  assert.equal(w.stats.made.stem, 3);
});

test('茎は上の液体を押し上げて伸びる', () => {
  const w = fromLayout(`
    # . #
    # 溶ガ4 #
    エ *つ 水
    # # #
  `);
  step(w);
  assert.equal(at(w, 1, 1).id, 'stem');
  assert.equal(at(w, 1, 0).id, 'mglass');
});

test('角笛は口の前を射出し、1刻みに1マス進む。売り口に入れば売れる。穴の上で止まって落ちる', () => {
  const w = fromLayout(`
    # エ . . . . #
    # *笛> 茎 . . 売 #
    # # # # # # #
  `);
  const c0 = w.coins;
  step(w); // 射出ですぐ1マス
  assert.equal(at(w, 3, 1)?.id, 'stem');
  step(w); // 次の刻みにもう1マス
  assert.equal(at(w, 4, 1)?.id, 'stem');
  step(w); // 売り口へ
  assert.equal(w.coins, c0 + 2);
  assert.equal(totals(w).stem, undefined);

  // 前の物でふさがれば待ち、空いたらまた進む
  const q = fromLayout(`
    # エ . . . . #
    # *笛> 茎 . 茎 . #
    # # # # # # #
  `);
  step(q);
  step(q);
  assert.equal(at(q, 3, 1)?.id, 'stem'); // (4,1)の茎に当たって待つ
  q.c[idx(q, 4, 1)] = null;
  step(q);
  assert.equal(at(q, 4, 1)?.id, 'stem');

  const h = fromLayout(`
    # エ . . . . #
    # *笛> 茎 . . . #
    # # # . # # #
  `);
  step(h);
  // 穴の上で止まって落ちる
  run(h, 3);
  assert.equal(at(h, 3, 2)?.id, 'stem');
});

test('羽は上の列の物を1拍に1マスずつ昇らせ、落とさない', () => {
  const w = fromLayout(`
    # . # #
    # . # #
    # . # #
    # 茎 # #
    # *羽 エ #
    # # # #
  `);
  run(w, 4 * 3);
  assert.equal(at(w, 1, 0)?.id, 'stem');
  assert.equal(w.stats.aetherUsed, 6);
});

test('素の水玉ははじけて水に、星砂は砂に。素の火種は水と一緒に消える', () => {
  const w = fromLayout(`
    . . .
    !玉 . !星
    # # #
  `);
  step(w);
  assert.equal(totals(w).water, 8);
  assert.equal(totals(w).sand, 1);
  const v = fromLayout(`
    !火 水
    # #
  `);
  step(v);
  assert.deepEqual(totals(v), {});
});

test('素の火種は茎を燃やしてエーテルになる（最初のエーテルは手で作れる）', () => {
  const w = fromLayout(`
    # . . #
    # !火 茎 #
    # # # #
  `);
  step(w);
  assert.equal(totals(w).aether, 6);
  assert.equal(totals(w).ash, 1);
});

test('素のつるは隣の水を 8 吸って、その場で茎になる（上の水も使える。上が詰まっていても働く）', () => {
  const w = fromLayout(`
    # 水 #
    # !つ #
    # # #
  `);
  step(w);
  assert.equal(at(w, 1, 1).id, 'stem');
  assert.equal(totals(w).water, undefined);
  const v = fromLayout(`
    # 仕:つ #
    水 !つ #
    # # #
  `);
  step(v);
  assert.equal(at(v, 1, 1).id, 'stem');
});

test('つながった水は水位がそろう（上に 1・下に 8・横に 7 → 8・8）', () => {
  const w = fromLayout(`
    # 水1 # #
    # 水 水7 #
    # # # #
  `);
  run(w, 4);
  assert.equal(at(w, 1, 0), null);
  assert.equal(at(w, 1, 1).amt, 8);
  assert.equal(at(w, 2, 1).amt, 8);
  // U字の管：左の高い水が、下を通って右へ上がる
  const u = fromLayout(`
    # 水 # . #
    # 水 # . #
    # 水 # . #
    # 水 水 水 #
    # # # # #
  `);
  run(u, 40);
  const t = totals(u);
  assert.equal(t.water, 48);
  assert.equal(at(u, 1, 2).amt, 8);
  assert.equal(at(u, 3, 2).amt, 8);
  assert.equal(at(u, 1, 1).amt, 4);
  assert.equal(at(u, 3, 1).amt, 4);
  assert.equal(at(u, 1, 0), null);
});

test('仕入れ口は1拍に1つ落として銀貨を払う。足りないと止まる', () => {
  const w = fromLayout(`
    仕:玉 .
    . .
    . .
    # #
  `);
  w.coins = 5;
  run(w, 4 * 4);
  assert.equal(w.coins, 1);
  assert.equal(fx(w, 0, 0).st, 'starve');
  assert.equal(totals(w).water >= 8, true);
});

test('売り口は液体を 8 で1つ分として売る。研究机は要る物だけ受け取る', () => {
  const w = fromLayout(`
    水4 水4
    売 売
  `);
  const c0 = w.coins;
  run(w, 2);
  assert.equal(w.coins, c0); // 4 と 4 は別の売り口なので、まだ1つ分にならない

  const d = fromLayout(`
    茎 繊
    机 机
  `);
  d.research.needs = { fiber: 1 };
  run(d, 2);
  assert.equal(d.research.got.fiber, 1);
  assert.equal(at(d, 0, 0).id, 'stem');
});

test('同じ配置は必ず同じ結果になる', () => {
  const s = `
    # . . . . . . . . #
    # 仕:玉 . . 仕:星 . . 仕:火 . #
    # . . . . . . . . #
    # . 茎 . . . 繊 . . #
    # *火 . . エ . . *鱗 . #
    # . 水 . . . 溶金 . . #
    # # # # # # # # # #
  `;
  const a = fromLayout(s);
  const b = fromLayout(s);
  run(a, 400);
  run(b, 400);
  assert.equal(toLayout(a), toLayout(b));
  assert.deepEqual(a.stats, b.stats);
});

test('動かせない角笛・上げられない羽・口のふさがった泉は、エーテルを使わず「つかえ」', () => {
  const horn = fromLayout(`
    # エ . #
    # *笛> 茎 #
    # # # #
  `);
  run(horn, 4 * 3);
  assert.equal(horn.stats.aetherUsed, 0);
  assert.equal(fx(horn, 1, 1).st, 'jam');
  assert.equal(at(horn, 2, 1)?.id, 'stem');

  const feather = fromLayout(`
    # . # #
    # . # #
    # . # #
    # 茎 # #
    # *羽 エ #
    # # # #
  `);
  run(feather, 4 * 6);
  assert.equal(at(feather, 1, 0)?.id, 'stem'); // 上で支えたまま
  assert.equal(feather.stats.aetherUsed, 6); // 3回上げた分だけ
  assert.equal(fx(feather, 1, 4).st, 'jam');

  const spring = fromLayout(`
    # エ # #
    # *玉> # #
    # # # #
  `);
  run(spring, 4 * 3);
  assert.equal(spring.stats.aetherUsed, 0);
  assert.equal(fx(spring, 1, 1).st, 'jam');
});

test('源は隣の仕掛けに力を渡すだけで、マスにエーテルを出さない', () => {
  const w = fromLayout(`
    # . . . #
    # 源 *火 氷 #
    # # # # #
  `);
  run(w, 4);
  assert.equal(totals(w).aether, undefined);
  assert.equal(at(w, 3, 1)?.id, 'water'); // 1拍目で氷が水に
  assert.equal(fx(w, 2, 1).st, 'work');
});

test('倉庫は真下の売り口へ直に渡す。真下が壁ならつかえ。出す物が無ければ待つ', () => {
  const w = fromLayout(`
    倉 倉 倉
    売 # .
    # # #
  `);
  fx(w, 0, 0).out = 'stem';
  fx(w, 0, 0).endless = true;
  fx(w, 1, 0).out = 'stem';
  fx(w, 1, 0).endless = true;
  const c0 = w.coins;
  run(w, 4 * 3);
  assert.equal(w.coins, c0 + 6);
  assert.equal(fx(w, 1, 0).st, 'jam');
  assert.equal(fx(w, 2, 0).st, 'idle');
});

test('炉は、たまったエーテルの出口が無いと「つかえ」', () => {
  const w = fromLayout(`
    # 繊 #
    源 *火 #
    # # #
  `);
  run(w, 4 * 3);
  assert.equal(at(w, 1, 0)?.id, 'ash');
  assert.equal(fx(w, 1, 1).st, 'jam');
  assert.ok(fx(w, 1, 1).buf > 0);
});

test('つるの伸びる先が受け取る道具なら、茎はそこへ入る（売り口なら売れる）', () => {
  const w = fromLayout(`
    # # 売 # #
    # 源 *つ 水 #
    # # # # #
  `);
  const c0 = w.coins;
  step(w);
  assert.equal(w.coins, c0 + 2);
  assert.equal(w.stats.made.stem, 1);
});

test('羽は列のいちばん上の物を、真上の受け取る道具へ押し上げる。天窓は星の種だけを空へ上げる', () => {
  const lay2 = (item) => `
    # 天 # #
    # . # #
    # ${item} # #
    # *羽 エ #
    # # # #
  `;
  const w = fromLayout(lay2('種'));
  run(w, 4 * 3);
  assert.equal(w.stats.launched, 1);
  assert.equal(at(w, 1, 1), null);
  const w2 = fromLayout(lay2('茎'));
  run(w2, 4 * 3);
  assert.equal(w2.stats.launched ?? 0, 0);
  assert.equal(at(w2, 1, 1)?.id, 'stem');
});

test('「空へ」の研究のあいだ、研究机は星の種を受け取らず、天窓に入った種を数える', () => {
  const w = fromLayout(`
    # 天 # 種 #
    # . # . #
    # 種 # 机 #
    # *羽 エ # #
    # # # # #
  `);
  w.research = { needs: { seed: 1 }, got: {}, via: 'sky' };
  run(w, 4 * 3);
  assert.equal(w.research.got.seed, 1);
  assert.equal(at(w, 3, 1)?.id, 'seed'); // 研究机の上で止まる
});

test('刻印の羽は、その属性の物だけを昇らせる', () => {
  const lay2 = (item) => `
    # . # #
    # . # #
    # ${item} # #
    # @エ羽 エ #
    # # # #
  `;
  const w = fromLayout(lay2('種'));
  run(w, 4 * 3);
  assert.equal(at(w, 1, 0)?.id, 'seed');
  const w2 = fromLayout(lay2('茎'));
  run(w2, 4 * 3);
  assert.equal(at(w2, 1, 2)?.id, 'stem');
});

test('角笛は、口の前の物の向こうのエーテルも使える', () => {
  const w = fromLayout(`
    # # # # # #
    # *笛> 茎 . エ #
    # # # # # #
  `);
  run(w, 4);
  assert.notEqual(at(w, 2, 1)?.id, 'stem');
  assert.notEqual(fx(w, 1, 1).st, 'starve');
});
