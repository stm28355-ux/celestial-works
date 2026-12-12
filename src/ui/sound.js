// 音（WebAudio で作る。音の素材は使わない）。置く・外す・売る・研究・拍のはたらき。曲は入れない。

let ctx = null;
let master = null;
let vol = 0.6;
let muted = false;
const last = {};

export function initAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    applyVolume();
  }
  if (ctx.state === 'suspended') ctx.resume();
}

export function setVolume(v, mute) {
  vol = v;
  muted = mute;
  applyVolume();
}
function applyVolume() {
  if (master) master.gain.value = muted ? 0 : vol * 0.7;
}

// 同じ音が続けて鳴りすぎないように、間を空ける
function gate(name, gapMs) {
  const now = performance.now();
  if (last[name] && now - last[name] < gapMs) return false;
  last[name] = now;
  return true;
}

function tone({ f = 440, f2 = null, type = 'sine', dur = 0.12, v = 0.3, delay = 0 }) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  place() {
    if (!gate('place', 45)) return;
    tone({ f: 520, f2: 640, type: 'triangle', dur: 0.07, v: 0.22 });
  },
  remove() {
    if (!gate('remove', 45)) return;
    tone({ f: 420, f2: 280, type: 'triangle', dur: 0.08, v: 0.2 });
  },
  sell() {
    if (!gate('sell', 110)) return;
    tone({ f: 1320, type: 'sine', dur: 0.12, v: 0.12 });
    tone({ f: 1760, type: 'sine', dur: 0.16, v: 0.1, delay: 0.05 });
  },
  research() {
    if (!gate('research', 200)) return;
    [660, 880, 1100].forEach((f, k) => tone({ f, type: 'sine', dur: 0.22, v: 0.14, delay: k * 0.07 }));
  },
  // 研究机に1つ届いた（小さく）
  desk() {
    if (!gate('desk', 160)) return;
    tone({ f: 880, f2: 990, type: 'triangle', dur: 0.06, v: 0.07 });
  },
  // 研究が済んだ（大きめ）
  done() {
    if (!gate('done', 400)) return;
    [523, 659, 784, 1047].forEach((f, k) => tone({ f, type: 'triangle', dur: 0.3, v: 0.16, delay: k * 0.09 }));
  },
  // 区画を開いた
  open() {
    if (!gate('open', 300)) return;
    tone({ f: 330, f2: 660, type: 'sawtooth', dur: 0.25, v: 0.06 });
    tone({ f: 990, type: 'sine', dur: 0.3, v: 0.1, delay: 0.12 });
  },
  beat() {
    if (!gate('beat', 90)) return;
    tone({ f: 980, f2: 900, type: 'sine', dur: 0.04, v: 0.05 });
  },
  // 星の種が天窓から空へ
  launch() {
    if (!gate('launch', 600)) return;
    tone({ f: 392, f2: 1568, type: 'sine', dur: 0.9, v: 0.12 });
    [1568, 2093, 2637].forEach((f, k) => tone({ f, type: 'triangle', dur: 0.35, v: 0.08, delay: 0.7 + k * 0.12 }));
  },
  deny() {
    if (!gate('deny', 120)) return;
    tone({ f: 200, f2: 160, type: 'square', dur: 0.08, v: 0.06 });
  },
};
