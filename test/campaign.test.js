// お手本のボットが、今ある章（1〜3章）の研究を全部、本編と同じ決まりで済ませられる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playCampaign } from '../src/core/bot.js';
import { RESEARCH, LAST_CHAPTER_NOW } from '../src/core/progress.js';
import { TICK_RATE } from '../src/core/game.js';

test('お手本で 1〜3章の研究が全部済み、どの研究も作る時間が 4 分以内', () => {
  const { rows, g } = playCampaign({ maxTicks: TICK_RATE * 60 * 6 });
  const want = RESEARCH.filter((r) => r.ch <= LAST_CHAPTER_NOW).map((r) => r.id);
  assert.deepEqual(
    rows.map((r) => r.id),
    want,
  );
  for (const r of rows) {
    assert.ok(r.done, `${r.id} が済まない`);
    assert.deepEqual(r.errors, [], `${r.id} の置けなかった所`);
    assert.ok(r.ticks <= TICK_RATE * 240, `${r.id} が ${r.ticks / TICK_RATE} 秒`);
  }
  assert.ok(g.world.coins > 0);
});
