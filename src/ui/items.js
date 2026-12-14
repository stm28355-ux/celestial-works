// 普通の素材の絵（仮の絵。④で絵の方向を決めてから描き直す）。1マスの中に、色と形の2つで見分けられるように描く。
// 液体・気体・エーテルは盤では量で描く（draw.js）。ここの絵は手持ち・マウスの下の中身・用語集で使う。

import { leaf, line, poly, roundRect, sparkle, star, trapezoid } from './icons.js';

// 液体・気体・エーテルの色（盤で量を描くとき）
export const FLUID_COLOR = {
  water: { body: '#3b7be0', top: '#9cc6ff' },
  elixir: { body: '#e8b93a', top: '#fff0a8' },
  aliquid: { body: '#8a5cf0', top: '#d6c2ff' },
  mglass: { body: '#f08a2c', top: '#ffd29a' },
  mgold: { body: '#f5b81e', top: '#fff3b0' },
  steam: { body: '#e6edf5', top: '#ffffff' },
  aether: { body: '#9b6ef0', top: '#e4d6ff' },
};

export function drawItem(ctx, id, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lw = Math.max(1, s * 0.06);
  (ITEM_ART[id] ?? fallback)(ctx, s, lw);
  ctx.restore();
}

function fallback(ctx, s) {
  ctx.fillStyle = '#888';
  roundRect(ctx, s * 0.2, s * 0.2, s * 0.6, s * 0.6, s * 0.1);
  ctx.fill();
}

function drop(ctx, s, body, top) {
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(s * 0.5, s * 0.14);
  ctx.bezierCurveTo(s * 0.62, s * 0.34, s * 0.78, s * 0.48, s * 0.78, s * 0.62);
  ctx.arc(s * 0.5, s * 0.62, s * 0.28, 0, Math.PI);
  ctx.bezierCurveTo(s * 0.22, s * 0.48, s * 0.38, s * 0.34, s * 0.5, s * 0.14);
  ctx.fill();
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.ellipse(s * 0.4, s * 0.62, s * 0.06, s * 0.11, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

// 粉の山（点を三角に積む）
function heap(ctx, s, a, b, n = 3) {
  const r = s * 0.075;
  const rows = n;
  for (let row = 0; row < rows; row++) {
    const count = rows - row + 1;
    const y = s * (0.82 - row * 0.16);
    for (let k = 0; k < count; k++) {
      const x = s * 0.5 + (k - (count - 1) / 2) * r * 2.3;
      ctx.fillStyle = (k + row) % 2 ? a : b;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function block(ctx, s, fill, edge, hi) {
  ctx.fillStyle = fill;
  roundRect(ctx, s * 0.12, s * 0.12, s * 0.76, s * 0.76, s * 0.1);
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(1, s * 0.06);
  roundRect(ctx, s * 0.12, s * 0.12, s * 0.76, s * 0.76, s * 0.1);
  ctx.stroke();
  if (hi) {
    ctx.strokeStyle = hi;
    line(ctx, s * 0.24, s * 0.3, s * 0.24, s * 0.5);
    line(ctx, s * 0.24, s * 0.24, s * 0.44, s * 0.24);
  }
}

const ITEM_ART = {
  water: (ctx, s) => drop(ctx, s, '#3b7be0', '#cfe0ff'),
  elixir(ctx, s) {
    drop(ctx, s, '#e8b93a', '#fff6c8');
    ctx.fillStyle = '#fff';
    sparkle(ctx, s * 0.72, s * 0.28, s * 0.12);
  },
  aliquid: (ctx, s) => drop(ctx, s, '#8a5cf0', '#e4d6ff'),
  mglass(ctx, s) {
    drop(ctx, s, '#f08a2c', '#ffe2b8');
  },
  mgold(ctx, s) {
    drop(ctx, s, '#f5b81e', '#fff6c8');
    ctx.strokeStyle = '#c47d00';
    ctx.lineWidth = Math.max(1, s * 0.05);
    line(ctx, s * 0.5, s * 0.5, s * 0.62, s * 0.64);
  },
  steam(ctx, s) {
    ctx.fillStyle = '#e6edf5';
    for (const [x, y, r] of [
      [0.36, 0.6, 0.18],
      [0.6, 0.52, 0.2],
      [0.48, 0.34, 0.16],
    ]) {
      ctx.beginPath();
      ctx.arc(s * x, s * y, s * r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#9fb0c4';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath();
    ctx.arc(s * 0.6, s * 0.52, s * 0.2, 0.2, 1.6);
    ctx.stroke();
  },
  aether(ctx, s) {
    ctx.fillStyle = 'rgba(155,110,240,0.45)';
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, s * 0.36, 0, Math.PI * 2);
    ctx.fill();
    // 紙の上でも見えるよう、星に濃い紫の縁
    ctx.fillStyle = '#6b3fc0';
    star(ctx, s * 0.5, s * 0.5, s * 0.35);
    ctx.fillStyle = '#c9a8ff';
    star(ctx, s * 0.5, s * 0.5, s * 0.3);
    ctx.fillStyle = '#fff';
    star(ctx, s * 0.5, s * 0.5, s * 0.12);
  },
  ice(ctx, s) {
    block(ctx, s, '#bfe9f7', '#6fb6cf', '#ffffff');
    ctx.strokeStyle = '#8fd0e6';
    ctx.lineWidth = Math.max(1, s * 0.04);
    line(ctx, s * 0.5, s * 0.7, s * 0.74, s * 0.46);
  },
  stem(ctx, s) {
    ctx.fillStyle = '#4caf50';
    roundRect(ctx, s * 0.36, s * 0.02, s * 0.28, s * 0.96, s * 0.08);
    ctx.fill();
    ctx.strokeStyle = '#2b6d30';
    ctx.lineWidth = Math.max(1, s * 0.07);
    line(ctx, s * 0.36, s * 0.34, s * 0.64, s * 0.34);
    line(ctx, s * 0.36, s * 0.7, s * 0.64, s * 0.7);
    ctx.fillStyle = '#7fd36b';
    leaf(ctx, s * 0.62, s * 0.34, s * 0.24, -0.5);
  },
  fiber(ctx, s, lw) {
    ctx.strokeStyle = '#c3e59a';
    ctx.lineWidth = lw;
    for (let k = 0; k < 5; k++) {
      const x = s * (0.3 + k * 0.1);
      ctx.beginPath();
      ctx.moveTo(x, s * 0.16);
      ctx.bezierCurveTo(x - s * 0.06, s * 0.4, x + s * 0.06, s * 0.6, x, s * 0.86);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a9a4a';
    roundRect(ctx, s * 0.24, s * 0.46, s * 0.52, s * 0.12, s * 0.04);
    ctx.fill();
  },
  cloth(ctx, s) {
    // 藍で染めた布（⑤：生成りの色は羊皮紙の盤で見えにくかった）
    ctx.fillStyle = '#3a6ea5';
    poly(ctx, [
      [s * 0.14, s * 0.24],
      [s * 0.86, s * 0.18],
      [s * 0.84, s * 0.82],
      [s * 0.16, s * 0.78],
    ]);
    ctx.fill();
    ctx.strokeStyle = '#173253';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.stroke();
    ctx.strokeStyle = '#a9c8ea';
    line(ctx, s * 0.16, s * 0.5, s * 0.85, s * 0.48);
    ctx.fillStyle = '#cfe0f2';
    for (let k = 0; k < 4; k++) {
      ctx.fillRect(s * (0.26 + k * 0.16), s * 0.32, s * 0.05, s * 0.05);
      ctx.fillRect(s * (0.3 + k * 0.14), s * 0.62, s * 0.05, s * 0.05);
    }
  },
  paper(ctx, s) {
    ctx.fillStyle = '#f7f3e8';
    poly(ctx, [
      [s * 0.2, s * 0.12],
      [s * 0.66, s * 0.12],
      [s * 0.8, s * 0.26],
      [s * 0.8, s * 0.88],
      [s * 0.2, s * 0.88],
    ]);
    ctx.fill();
    ctx.fillStyle = '#d8d0bb';
    poly(ctx, [
      [s * 0.66, s * 0.12],
      [s * 0.66, s * 0.26],
      [s * 0.8, s * 0.26],
    ]);
    ctx.fill();
    ctx.strokeStyle = '#b9b09a';
    ctx.lineWidth = Math.max(1, s * 0.04);
    for (let k = 0; k < 3; k++) line(ctx, s * 0.3, s * (0.42 + k * 0.14), s * 0.7, s * (0.42 + k * 0.14));
  },
  brocade(ctx, s) {
    ctx.fillStyle = '#9e2238';
    roundRect(ctx, s * 0.12, s * 0.16, s * 0.76, s * 0.68, s * 0.06);
    ctx.fill();
    ctx.strokeStyle = '#f2cf4e';
    ctx.lineWidth = Math.max(1, s * 0.05);
    for (let k = 0; k < 3; k++) {
      const cx = s * (0.3 + k * 0.2);
      poly(ctx, [
        [cx, s * 0.32],
        [cx + s * 0.08, s * 0.5],
        [cx, s * 0.68],
        [cx - s * 0.08, s * 0.5],
      ]);
      ctx.stroke();
    }
  },
  ash: (ctx, s) => heap(ctx, s, '#a3a3a3', '#6d6d6d'),
  sand: (ctx, s) => heap(ctx, s, '#e2c27a', '#b48a3e'),
  gdust: (ctx, s) => heap(ctx, s, '#f5d35a', '#c99a1a'),
  stardust(ctx, s) {
    heap(ctx, s, '#c9b0ff', '#8a5cf0');
    ctx.fillStyle = '#fff';
    sparkle(ctx, s * 0.7, s * 0.3, s * 0.1);
  },
  crystal(ctx, s, lw) {
    const pts = [
      [0.5, 0.1],
      [0.76, 0.3],
      [0.76, 0.7],
      [0.5, 0.9],
      [0.24, 0.7],
      [0.24, 0.3],
    ];
    ctx.fillStyle = '#b18cff';
    poly(ctx, pts.map(([a, b]) => [a * s, b * s]));
    ctx.fill();
    ctx.strokeStyle = '#6a3fd0';
    ctx.lineWidth = lw;
    poly(ctx, pts.map(([a, b]) => [a * s, b * s]));
    ctx.stroke();
    ctx.strokeStyle = '#efe4ff';
    line(ctx, s * 0.5, s * 0.1, s * 0.5, s * 0.9);
    line(ctx, s * 0.24, s * 0.3, s * 0.5, s * 0.46);
    line(ctx, s * 0.76, s * 0.3, s * 0.5, s * 0.46);
  },
  glass(ctx, s) {
    ctx.fillStyle = 'rgba(169,227,214,0.75)';
    roundRect(ctx, s * 0.12, s * 0.12, s * 0.76, s * 0.76, s * 0.08);
    ctx.fill();
    ctx.strokeStyle = '#5fae9c';
    ctx.lineWidth = Math.max(1, s * 0.05);
    roundRect(ctx, s * 0.12, s * 0.12, s * 0.76, s * 0.76, s * 0.08);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    line(ctx, s * 0.26, s * 0.62, s * 0.6, s * 0.26);
    line(ctx, s * 0.42, s * 0.72, s * 0.72, s * 0.42);
  },
  pane(ctx, s) {
    ctx.fillStyle = 'rgba(190,240,228,0.8)';
    roundRect(ctx, s * 0.08, s * 0.36, s * 0.84, s * 0.3, s * 0.05);
    ctx.fill();
    ctx.strokeStyle = '#5fae9c';
    ctx.lineWidth = Math.max(1, s * 0.05);
    roundRect(ctx, s * 0.08, s * 0.36, s * 0.84, s * 0.3, s * 0.05);
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    line(ctx, s * 0.2, s * 0.58, s * 0.34, s * 0.44);
    ctx.fillStyle = 'rgba(190,240,228,0.55)';
    roundRect(ctx, s * 0.14, s * 0.7, s * 0.72, s * 0.12, s * 0.04);
    ctx.fill();
  },
  gold(ctx, s, lw) {
    ctx.fillStyle = '#e6b422';
    trapezoid(ctx, s * 0.16, s * 0.36, s * 0.84, s * 0.74, s * 0.12);
    ctx.fill();
    ctx.strokeStyle = '#a77b06';
    ctx.lineWidth = lw;
    trapezoid(ctx, s * 0.16, s * 0.36, s * 0.84, s * 0.74, s * 0.12);
    ctx.stroke();
    ctx.fillStyle = '#fff6c8';
    ctx.fillRect(s * 0.32, s * 0.42, s * 0.3, s * 0.06);
    ctx.fillStyle = '#fff';
    sparkle(ctx, s * 0.74, s * 0.24, s * 0.12);
  },
  leaf(ctx, s) {
    ctx.fillStyle = '#f2cf4e';
    ctx.beginPath();
    ctx.moveTo(s * 0.12, s * 0.42);
    ctx.quadraticCurveTo(s * 0.3, s * 0.32, s * 0.5, s * 0.42);
    ctx.quadraticCurveTo(s * 0.7, s * 0.52, s * 0.88, s * 0.42);
    ctx.lineTo(s * 0.88, s * 0.62);
    ctx.quadraticCurveTo(s * 0.7, s * 0.72, s * 0.5, s * 0.62);
    ctx.quadraticCurveTo(s * 0.3, s * 0.52, s * 0.12, s * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    sparkle(ctx, s * 0.32, s * 0.48, s * 0.07);
  },
  thread(ctx, s, lw) {
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(s * 0.24, s * 0.16, s * 0.52, s * 0.1);
    ctx.fillRect(s * 0.24, s * 0.74, s * 0.52, s * 0.1);
    ctx.fillStyle = '#e6b422';
    ctx.fillRect(s * 0.32, s * 0.26, s * 0.36, s * 0.48);
    ctx.strokeStyle = '#fff0a0';
    ctx.lineWidth = lw * 0.7;
    for (let k = 0; k < 4; k++) line(ctx, s * 0.32, s * (0.32 + k * 0.12), s * 0.68, s * (0.38 + k * 0.12));
    ctx.strokeStyle = '#e6b422';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(s * 0.68, s * 0.6);
    ctx.quadraticCurveTo(s * 0.9, s * 0.66, s * 0.84, s * 0.9);
    ctx.stroke();
  },
  vial(ctx, s, lw) {
    ctx.fillStyle = 'rgba(200,240,232,0.5)';
    ctx.strokeStyle = '#5fae9c';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(s * 0.42, s * 0.12);
    ctx.lineTo(s * 0.58, s * 0.12);
    ctx.lineTo(s * 0.58, s * 0.36);
    ctx.quadraticCurveTo(s * 0.82, s * 0.48, s * 0.8, s * 0.7);
    ctx.quadraticCurveTo(s * 0.78, s * 0.9, s * 0.5, s * 0.9);
    ctx.quadraticCurveTo(s * 0.22, s * 0.9, s * 0.2, s * 0.7);
    ctx.quadraticCurveTo(s * 0.18, s * 0.48, s * 0.42, s * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8a5cf0';
    ctx.beginPath();
    ctx.moveTo(s * 0.24, s * 0.62);
    ctx.lineTo(s * 0.76, s * 0.62);
    ctx.quadraticCurveTo(s * 0.74, s * 0.86, s * 0.5, s * 0.86);
    ctx.quadraticCurveTo(s * 0.26, s * 0.86, s * 0.24, s * 0.62);
    ctx.fill();
  },
  lens(ctx, s, lw) {
    ctx.fillStyle = 'rgba(200,240,232,0.7)';
    ctx.beginPath();
    ctx.ellipse(s * 0.5, s * 0.5, s * 0.36, s * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c9b17d';
    ctx.lineWidth = lw * 1.6;
    ctx.stroke();
    ctx.fillStyle = '#b18cff';
    star(ctx, s * 0.58, s * 0.42, s * 0.14);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, s * 0.24, 2.6, 3.6);
    ctx.stroke();
  },
  drop(ctx, s) {
    drop(ctx, s, '#a77df5', '#fff');
    ctx.fillStyle = '#f2cf4e';
    star(ctx, s * 0.56, s * 0.64, s * 0.12);
  },
  core(ctx, s, lw) {
    ctx.fillStyle = 'rgba(155,110,240,0.35)';
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, s * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b18cff';
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, s * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f2cf4e';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(s * 0.5, s * 0.5, s * 0.4, s * 0.14, -0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    sparkle(ctx, s * 0.44, s * 0.44, s * 0.08);
  },
  seed(ctx, s) {
    ctx.fillStyle = 'rgba(155,110,240,0.4)';
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, s * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2cf4e';
    star(ctx, s * 0.5, s * 0.52, s * 0.36);
    ctx.fillStyle = '#fff6c8';
    star(ctx, s * 0.5, s * 0.52, s * 0.14);
  },
};
