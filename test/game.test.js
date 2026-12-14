// 本編の決まり：区画・手持ちと値段・付与剤・研究・補助・保存
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  agentCount,
  buySection,
  createGame,
  currentResearch,
  gameStep,
  invCount,
  isOpen,
  loadGame,
  placeAt,
  placeCheck,
  removeAt,
  saveGame,
  sectionState,
  subsidyReady,
  takeSubsidy,
  SUBSIDY_WAIT,
} from '../src/core/game.js';
import { START_COINS, sectionCost } from '../src/core/progress.js';
import { ALCH } from '../src/core/data.js';

test('始めは下の左の 32×16 だけ開いていて、隣の下の段の区画は銀で買える', () => {
  const g = createGame();
  assert.equal(g.world.coins, START_COINS);
  assert.ok(isOpen(g, 0, 47) && isOpen(g, 31, 32));
  assert.ok(!isOpen(g, 32, 47) && !isOpen(g, 0, 31));
  assert.equal(placeCheck(g, 32, 40, { kind: 'tool', id: 'wall' }).why, 'rock');
  // 上の段（4章から）・離れた区画は買えない
  assert.equal(sectionState(g, 0, 3), 'later');
  assert.equal(sectionState(g, 3, 5), 'far');
  const cost = sectionCost(2, 5).coins;
  assert.equal(sectionState(g, 2, 5), cost <= START_COINS ? 'buy' : 'poor');
  g.world.coins = cost;
  assert.ok(buySection(g, 2, 5));
  assert.equal(g.world.coins, 0);
  assert.ok(isOpen(g, 32, 47) && isOpen(g, 47, 40));
  assert.equal(sectionState(g, 3, 5), 'poor');
});

test('素の錬金素材は落とすたびに銀を払う。壁は只。手持ちが無い道具は置くときに買う', () => {
  const g = createGame();
  const c0 = g.world.coins;
  assert.ok(placeAt(g, 3, 40, { kind: 'alch', id: 'undine', mode: 'raw' }).ok);
  assert.equal(g.world.coins, c0 - ALCH.undine.price);
  assert.equal(placeCheck(g, 3, 40, { kind: 'alch', id: 'undine', mode: 'raw' }).why, 'full');
  assert.ok(placeAt(g, 5, 40, { kind: 'tool', id: 'wall' }).ok);
  assert.equal(g.world.coins, c0 - ALCH.undine.price);
  // 研究机は1つ持っている。2つ目からは買う
  assert.equal(invCount(g, 'tool', 'desk'), 1);
  assert.equal(placeAt(g, 6, 47, { kind: 'tool', id: 'desk' }).coins, 0);
  assert.equal(placeAt(g, 7, 47, { kind: 'tool', id: 'desk' }).coins, 20);
  // 外すと手持ちに戻り、次はただで置ける
  removeAt(g, 7, 47);
  assert.equal(invCount(g, 'tool', 'desk'), 1);
  assert.equal(placeAt(g, 8, 47, { kind: 'tool', id: 'desk' }).coins, 0);
  // まだ開いていない物は置けない
  assert.equal(placeCheck(g, 9, 47, { kind: 'alch', id: 'dryad', mode: 'raw' }).why, 'locked');
});

test('付与して置くには付与剤が1つ要り、外すと戻る。付与剤が無ければ倉庫のエーテル液（8 で1つ）を使う', () => {
  const g = createGame({ testCh: 2 });
  const hand = { kind: 'alch', id: 'undine', mode: 'aether', dir: 1 };
  g.agent = 1;
  assert.ok(placeAt(g, 3, 40, hand).ok);
  assert.equal(g.agent, 0);
  assert.equal(placeCheck(g, 4, 40, hand).why, 'agent');
  removeAt(g, 3, 40);
  assert.equal(g.agent, 1);
  assert.equal(invCount(g, 'alch', 'undine'), 1);
  g.agent = 0;
  assert.ok(placeAt(g, 6, 47, { kind: 'tool', id: 'store' }).ok);
  g.world.f[47 * g.world.W + 6].stock.aliquid = 12;
  assert.equal(agentCount(g), 1);
  assert.ok(placeAt(g, 3, 40, hand).ok);
  assert.equal(g.world.f[47 * g.world.W + 6].stock.aliquid, 4);
  // 中身のある倉庫はそのままでは外せない。確かめたら（force）中身ごと外れ、倉庫は手持ちに戻る
  assert.equal(removeAt(g, 6, 47).why, 'stock');
  const before = invCount(g, 'tool', 'store');
  assert.ok(removeAt(g, 6, 47, true).ok);
  assert.equal(g.world.f[47 * g.world.W + 6], null);
  assert.equal(invCount(g, 'tool', 'store'), before + 1);
  assert.equal(agentCount(g), 0);
  // 1章では付与できない
  assert.equal(placeCheck(createGame(), 3, 40, hand).why, 'enchant');
});

test('刻印して置くには金箔の研究が済んでいて、付与剤1つと金箔1つが要る。外すと両方戻る', () => {
  const g = createGame({ testCh: 5 });
  const hand = { kind: 'alch', id: 'slime', mode: 'rune', rune: 'gold', dir: 1 };
  assert.equal(placeCheck(g, 3, 40, hand).why, 'rune');
  g.flags.rune = true;
  g.mats.leaf = 1;
  const agent = g.agent;
  assert.ok(placeAt(g, 3, 40, hand).ok);
  const f = g.world.f[40 * g.world.W + 3];
  assert.equal(f.mode, 'rune');
  assert.equal(f.rune, 'gold');
  assert.equal(g.mats.leaf, 0);
  assert.equal(g.agent, agent - 1);
  assert.equal(placeCheck(g, 4, 40, hand).why, 'leaf');
  removeAt(g, 3, 40);
  assert.equal(g.mats.leaf, 1);
  assert.equal(g.agent, agent);
});

test('天窓はいちばん上の段にだけ置け、星のレンズ4つと金箔4つを使う。外すと戻る。上の区画は手元と倉庫の品物で買う', () => {
  const g = createGame({ testCh: 6 });
  const hand = { kind: 'tool', id: 'skylight', dir: 1 };
  assert.equal(placeCheck(g, 3, 40, hand).why, 'sky');
  g.world.coins = 99999;
  g.mats = { cloth: 12, pane: 16, brocade: 4 };
  for (const sy of [3, 2, 1, 0]) assert.ok(buySection(g, 0, sy), `区画 0,${sy}`);
  assert.deepEqual(g.mats, { cloth: 0, pane: 0, brocade: 0 });
  assert.equal(placeCheck(g, 3, 2, hand).why, 'lens');
  g.mats.lens = 4;
  assert.equal(placeCheck(g, 3, 2, hand).why, 'leaf');
  g.mats.leaf = 4;
  assert.ok(placeAt(g, 3, 2, hand).ok);
  assert.equal(g.mats.lens + g.mats.leaf, 0);
  assert.ok(removeAt(g, 3, 2).ok);
  assert.equal(g.mats.lens, 4);
  assert.equal(g.mats.leaf, 4);
  assert.equal(invCount(g, 'tool', 'skylight'), 0);
});

test('研究机に届けると研究が進み、褒美の銀と次の研究が来る', () => {
  const g = createGame();
  assert.equal(currentResearch(g).id, 'water');
  // 1マス幅の縦穴の下に研究机（壁が無いと水は横へ広がる）
  placeAt(g, 3, 47, { kind: 'tool', id: 'desk' });
  for (let y = 40; y <= 47; y++) for (const x of [2, 4]) placeAt(g, x, y, { kind: 'tool', id: 'wall' });
  const c0 = g.world.coins;
  for (const y of [44, 40]) placeAt(g, 3, y, { kind: 'alch', id: 'undine', mode: 'raw' });
  for (let t = 0; t < 80 && currentResearch(g).id === 'water'; t++) gameStep(g);
  assert.equal(currentResearch(g).id, 'stem');
  assert.equal(g.world.coins, c0 - 2 * ALCH.undine.price + 30);
  assert.ok(placeCheck(g, 5, 40, { kind: 'alch', id: 'dryad', mode: 'raw' }).ok);
});

test('銀が 20 より少ないとギルドの補助で 200 に戻る。次は3分後', () => {
  const g = createGame();
  g.world.coins = 5;
  assert.ok(subsidyReady(g));
  assert.ok(takeSubsidy(g));
  assert.equal(g.world.coins, START_COINS);
  g.world.coins = 5;
  assert.ok(!subsidyReady(g));
  for (let t = 0; t < SUBSIDY_WAIT; t++) gameStep(g);
  assert.ok(subsidyReady(g));
});

test('保存して読み直すと同じ盤と進み具合になる', () => {
  const g = createGame({ testCh: 3 });
  placeAt(g, 3, 40, { kind: 'alch', id: 'undine', mode: 'raw' });
  for (let t = 0; t < 30; t++) gameStep(g);
  const h = loadGame(saveGame(g));
  assert.equal(saveGame(h), saveGame(g));
  for (let t = 0; t < 30; t++) {
    gameStep(g);
    gameStep(h);
  }
  assert.equal(saveGame(h), saveGame(g));
  assert.equal(loadGame('{"v":0}'), null);
});
