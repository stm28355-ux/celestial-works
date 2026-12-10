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

// 試作の②で「拍でそろって動く感じ」を見るので、お手本の仕掛けは止まった印をほとんど出さない
// 拍の長さは ②で 4 に決めた（D2）
test('お手本の仕掛けは、200拍の後、止まった印（エーテル切れ・つかえ）が拍の1割以下', () => {
  for (const beatLen of [4]) {
    for (const s of SAMPLES) {
      const w = load(s);
      w.beatLen = beatLen;
      run(w, beatLen * 200);
      const count = new Map();
      for (let b = 0; b < 200; b++) {
        run(w, beatLen);
        w.f.forEach((f, i) => {
          if (f?.t !== 'alc') return;
          const c = count.get(i) ?? { stop: 0, work: 0, all: 0, m: f.m };
          c.all += 1;
          if (f.st === 'starve' || f.st === 'jam') c.stop += 1;
          if (f.wt !== undefined && w.tick - 1 - f.wt < beatLen) c.work += 1;
          count.set(i, c);
        });
      }
      for (const [i, c] of count) {
        const at = `${c.m}(${i % w.W},${Math.floor(i / w.W)})`;
        assert.ok(c.stop / c.all <= 0.1, `${s.name} 拍 ${beatLen}：${at} が止まったのは ${c.stop}/${c.all}`);
        assert.ok(c.work / c.all >= 0.5, `${s.name} 拍 ${beatLen}：${at} が働いたのは ${c.work}/${c.all}`);
      }
    }
  }
});
