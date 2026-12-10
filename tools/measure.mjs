// 測る道具。node tools/measure.mjs [perf]
//   perf：80×48 の盤がほぼ全部動いているときの1刻みの重さ（×4 は D1=8 で 32刻み/秒、D1=12 で 48刻み/秒）
// お手本の配置の測り（作れる量・もうけ・エーテルの出入り）は工程4 で足す。

import { AETHER_MAX } from '../src/core/data.js';
import { createWorld, idx, makeTool } from '../src/core/world.js';
import { step } from '../src/core/sim.js';

function busyWorld(W = 80, H = 48) {
  const w = createWorld(W, H, { coins: 1e9 });
  // 外周は壁。中を縦に 8 マスごとに区切り、上から物を落とし、下に水と仕掛けを並べる
  for (let x = 0; x < W; x++) {
    w.f[idx(w, x, 0)] = { t: 'wall' };
    w.f[idx(w, x, H - 1)] = { t: 'wall' };
  }
  for (let y = 0; y < H; y++) {
    w.f[idx(w, 0, y)] = { t: 'wall' };
    w.f[idx(w, W - 1, y)] = { t: 'wall' };
  }
  const feeds = ['undine', 'hermes', 'salamander', 'dryad', 'gnome', 'scale', 'sylph', 'lead'];
  for (let x = 2, k = 0; x < W - 2; x += 3, k++) {
    w.f[idx(w, x, 1)] = makeTool('feeder', { m: feeds[k % feeds.length], dir: k % 2 ? 1 : -1 });
  }
  const mats = ['sand', 'stem', 'glass', 'ice', 'gold'];
  for (let y = 4; y < H - 12; y += 2) {
    for (let x = 1 + (y % 4); x < W - 1; x += 2) {
      const id = mats[(x + y) % mats.length];
      w.c[idx(w, x, y)] = { id };
    }
  }
  for (let y = H - 10; y < H - 4; y++) {
    for (let x = 1; x < W - 1; x++) w.c[idx(w, x, y)] = { id: (x + y) % 3 ? 'water' : 'steam', amt: 8 };
  }
  const machines = ['salamander', 'scale', 'undine', 'gnome', 'hermes', 'slime', 'stone', 'sylph', 'pegasus', 'dryad'];
  for (let x = 2, k = 0; x < W - 2; x += 4, k++) {
    w.f[idx(w, x, H - 3)] = { t: 'alc', m: machines[k % machines.length], mode: 'aether', rune: null, dir: 1 };
    w.c[idx(w, x + 1, H - 3)] = { id: 'aether', amt: AETHER_MAX };
    w.c[idx(w, x - 1, H - 2)] = { id: 'aether', amt: AETHER_MAX };
  }
  return w;
}

function perf() {
  const w = busyWorld();
  const N = 2000;
  // 温める
  for (let k = 0; k < 100; k++) step(w);
  const t0 = performance.now();
  let worst = 0;
  for (let k = 0; k < N; k++) {
    const a = performance.now();
    step(w);
    worst = Math.max(worst, performance.now() - a);
  }
  const ms = (performance.now() - t0) / N;
  const filled = w.c.filter(Boolean).length;
  console.log(`80×48 1刻み 平均 ${ms.toFixed(3)} ms・最悪 ${worst.toFixed(2)} ms（中身 ${filled} マス）`);
  console.log(`×4 に使う時間：1秒あたり D1=8 で ${(ms * 32).toFixed(1)} ms・D1=12 で ${(ms * 48).toFixed(1)} ms`);
  return ms;
}

const mode = process.argv[2] ?? 'perf';
if (mode === 'perf') perf();
