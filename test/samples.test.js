import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromLayout, toLayout } from '../src/core/world.js';
import { run } from '../src/core/sim.js';
import { SAMPLES } from '../src/core/samples.js';

function load(s) {
  const w = fromLayout(s.layout);
  s.setup?.(w);
  return w;
}

test('お手本はどれも売れる物を作り続ける', () => {
  for (const s of SAMPLES) {
    const w = load(s);
    const c0 = w.coins;
    run(w, 4 * 200);
    const mid = w.coins;
    assert.ok(mid > c0, `${s.name}：最初の 200拍で売れていない`);
    run(w, 4 * 200);
    assert.ok(w.coins > mid, `${s.name}：後の 200拍で止まった\n${toLayout(w)}`);
  }
});

test('お手本は2回動かしても同じ', () => {
  for (const s of SAMPLES) {
    const a = load(s);
    const b = load(s);
    run(a, 4 * 120);
    run(b, 4 * 120);
    assert.equal(toLayout(a), toLayout(b), s.name);
  }
});
