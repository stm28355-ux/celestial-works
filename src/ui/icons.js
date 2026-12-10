// 錬金素材のアイコンと属性の印。前作 Celestial Alchemy（src/ui/icons.js）の絵と色を引き継ぎ、
// 新しい2つ（ノームの石刃・ペガサスの羽）を足した。1マスの中に線と面だけで描く。

// 前作の色（fill 地・ink 線・deep 影）
export const PALETTE = {
  undine: { fill: '#2f62c8', ink: '#cfe0ff', deep: '#1d3f8a' },
  salamander: { fill: '#f0882a', ink: '#fff1d6', deep: '#c45a10' },
  scale: { fill: '#cdeefa', ink: '#ffffff', deep: '#6fb6cf' },
  dryad: { fill: '#3f9b4c', ink: '#d8f5c9', deep: '#286a33' },
  gnome: { fill: '#9c6b3f', ink: '#f6e4c6', deep: '#5e3d1e' },
  slime: { fill: '#f6a3cb', ink: '#fff0f7', deep: '#d0679b' },
  hermes: { fill: '#5d3f9a', ink: '#f3e8ff', deep: '#3d2670' },
  sylph: { fill: '#efe2c2', ink: '#8a6a35', deep: '#c9b17d' },
  pegasus: { fill: '#86c5f0', ink: '#ffffff', deep: '#3d86c0' },
  lead: { fill: '#565b69', ink: '#c9ced9', deep: '#3d414c' },
  stone: { fill: '#a5123c', ink: '#ffd6e2', deep: '#6d0624' },
};

// (x, y) はマスの左上、s は大きさ。dir が -1 なら左右を反転（角笛の口が左）
export function drawIcon(ctx, m, x, y, s, dir = 1) {
  const p = PALETTE[m];
  ctx.save();
  ctx.translate(x, y);
  if (dir < 0) {
    ctx.translate(s, 0);
    ctx.scale(-1, 1);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lw = Math.max(1.2, s * 0.06);
  ICONS[m]?.(ctx, s, p, lw);
  ctx.restore();
}

const ICONS = {
  // 重りの形の地金
  lead(ctx, s, p, lw) {
    ctx.fillStyle = p.deep;
    trapezoid(ctx, s * 0.22, s * 0.38, s * 0.78, s * 0.72, s * 0.1);
    ctx.fill();
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = lw;
    trapezoid(ctx, s * 0.22, s * 0.38, s * 0.78, s * 0.72, s * 0.1);
    ctx.stroke();
    line(ctx, s * 0.36, s * 0.48, s * 0.64, s * 0.48);
  },
  // トカゲのしっぽのように巻いた炎
  salamander(ctx, s, p) {
    ctx.fillStyle = p.ink;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.16);
    ctx.bezierCurveTo(s * 0.62, s * 0.34, s * 0.8, s * 0.44, s * 0.76, s * 0.62);
    ctx.bezierCurveTo(s * 0.72, s * 0.8, s * 0.6, s * 0.86, s * 0.5, s * 0.86);
    ctx.bezierCurveTo(s * 0.34, s * 0.86, s * 0.22, s * 0.74, s * 0.24, s * 0.58);
    ctx.bezierCurveTo(s * 0.26, s * 0.46, s * 0.36, s * 0.42, s * 0.38, s * 0.3);
    ctx.bezierCurveTo(s * 0.44, s * 0.38, s * 0.46, s * 0.44, s * 0.44, s * 0.5);
    ctx.bezierCurveTo(s * 0.5, s * 0.4, s * 0.52, s * 0.28, s * 0.5, s * 0.16);
    ctx.fill();
    ctx.fillStyle = p.deep;
    ctx.beginPath();
    ctx.ellipse(s * 0.5, s * 0.7, s * 0.1, s * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  },
  // 竜の鱗（上が丸く、下がとがった盾の形）と、まん中の筋
  scale(ctx, s, p, lw) {
    const shield = (k) => {
      ctx.beginPath();
      ctx.moveTo(s * (0.5 - 0.3 * k), s * (0.42 - 0.04 * k));
      ctx.quadraticCurveTo(s * 0.5, s * (0.42 - 0.36 * k), s * (0.5 + 0.3 * k), s * (0.42 - 0.04 * k));
      ctx.quadraticCurveTo(s * (0.5 + 0.28 * k), s * (0.42 + 0.3 * k), s * 0.5, s * (0.42 + 0.46 * k));
      ctx.quadraticCurveTo(s * (0.5 - 0.28 * k), s * (0.42 + 0.3 * k), s * (0.5 - 0.3 * k), s * (0.42 - 0.04 * k));
      ctx.closePath();
    };
    ctx.fillStyle = p.deep;
    shield(1);
    ctx.fill();
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = lw;
    shield(0.62);
    ctx.stroke();
    line(ctx, s * 0.5, s * 0.24, s * 0.5, s * 0.76);
  },
  // しずくと、光
  undine(ctx, s, p) {
    ctx.fillStyle = p.ink;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.16);
    ctx.bezierCurveTo(s * 0.6, s * 0.34, s * 0.76, s * 0.48, s * 0.76, s * 0.62);
    ctx.arc(s * 0.5, s * 0.62, s * 0.26, 0, Math.PI);
    ctx.bezierCurveTo(s * 0.24, s * 0.48, s * 0.4, s * 0.34, s * 0.5, s * 0.16);
    ctx.fill();
    ctx.fillStyle = p.fill;
    ctx.beginPath();
    ctx.ellipse(s * 0.42, s * 0.62, s * 0.06, s * 0.1, -0.4, 0, Math.PI * 2);
    ctx.fill();
  },
  // 巻きひげのある葉
  dryad(ctx, s, p, lw) {
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = lw * 1.2;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.92);
    ctx.bezierCurveTo(s * 0.46, s * 0.7, s * 0.56, s * 0.5, s * 0.5, s * 0.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s * 0.62, s * 0.26, s * 0.1, Math.PI, Math.PI * 2.6);
    ctx.stroke();
    ctx.fillStyle = p.ink;
    leaf(ctx, s * 0.5, s * 0.6, s * 0.26, -0.6);
    leaf(ctx, s * 0.5, s * 0.46, s * 0.22, Math.PI + 0.6);
  },
  // 打ち欠いた石の刃（右上が切っ先）と、木の柄
  gnome(ctx, s, p, lw) {
    ctx.fillStyle = p.deep;
    ctx.beginPath();
    ctx.moveTo(s * 0.18, s * 0.86);
    ctx.lineTo(s * 0.32, s * 0.72);
    ctx.lineTo(s * 0.4, s * 0.8);
    ctx.lineTo(s * 0.26, s * 0.94);
    ctx.closePath();
    ctx.fill();
    const blade = [
      [0.34, 0.66],
      [0.5, 0.36],
      [0.84, 0.14],
      [0.66, 0.5],
      [0.44, 0.76],
    ];
    ctx.fillStyle = p.ink;
    poly(ctx, blade.map(([a, b]) => [a * s, b * s]));
    ctx.fill();
    ctx.strokeStyle = p.deep;
    ctx.lineWidth = lw * 0.8;
    line(ctx, s * 0.42, s * 0.56, s * 0.56, s * 0.52);
    line(ctx, s * 0.52, s * 0.44, s * 0.66, s * 0.36);
    line(ctx, s * 0.5, s * 0.62, s * 0.6, s * 0.6);
  },
  // ぷるぷるのかたまり
  slime(ctx, s, p) {
    ctx.fillStyle = p.deep;
    ctx.beginPath();
    ctx.moveTo(s * 0.18, s * 0.78);
    ctx.bezierCurveTo(s * 0.16, s * 0.46, s * 0.3, s * 0.24, s * 0.5, s * 0.24);
    ctx.bezierCurveTo(s * 0.7, s * 0.24, s * 0.84, s * 0.46, s * 0.82, s * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = p.ink;
    ctx.beginPath();
    ctx.ellipse(s * 0.38, s * 0.4, s * 0.07, s * 0.04, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(s * 0.3, s * 0.52, s * 0.025, 0, Math.PI * 2);
    ctx.fill();
  },
  // 星の形の粒
  hermes(ctx, s, p) {
    ctx.fillStyle = p.ink;
    star(ctx, s * 0.34, s * 0.36, s * 0.14);
    star(ctx, s * 0.68, s * 0.5, s * 0.11);
    star(ctx, s * 0.4, s * 0.72, s * 0.09);
    star(ctx, s * 0.74, s * 0.8, s * 0.06);
  },
  // 角笛（細い先が左下、広い口が右）と、口から出る風
  sylph(ctx, s, p, lw) {
    ctx.fillStyle = p.deep;
    ctx.beginPath();
    ctx.moveTo(s * 0.12, s * 0.7);
    ctx.quadraticCurveTo(s * 0.36, s * 0.72, s * 0.62, s * 0.74);
    ctx.quadraticCurveTo(s * 0.68, s * 0.52, s * 0.62, s * 0.28);
    ctx.quadraticCurveTo(s * 0.34, s * 0.46, s * 0.12, s * 0.7);
    ctx.fill();
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(s * 0.63, s * 0.51, s * 0.06, s * 0.23, 0, 0, Math.PI * 2);
    ctx.stroke();
    line(ctx, s * 0.36, s * 0.5, s * 0.38, s * 0.72);
    line(ctx, s * 0.76, s * 0.38, s * 0.9, s * 0.34);
    line(ctx, s * 0.78, s * 0.52, s * 0.94, s * 0.52);
    line(ctx, s * 0.76, s * 0.66, s * 0.9, s * 0.7);
  },
  // 反った羽根（羽軸と、左右の羽）
  pegasus(ctx, s, p, lw) {
    ctx.fillStyle = p.ink;
    ctx.beginPath();
    ctx.moveTo(s * 0.3, s * 0.86);
    ctx.bezierCurveTo(s * 0.18, s * 0.56, s * 0.34, s * 0.24, s * 0.74, s * 0.12);
    ctx.bezierCurveTo(s * 0.8, s * 0.36, s * 0.66, s * 0.66, s * 0.36, s * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = p.deep;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(s * 0.24, s * 0.94);
    ctx.quadraticCurveTo(s * 0.38, s * 0.5, s * 0.72, s * 0.16);
    ctx.stroke();
    ctx.lineWidth = lw * 0.6;
    line(ctx, s * 0.4, s * 0.52, s * 0.3, s * 0.46);
    line(ctx, s * 0.5, s * 0.4, s * 0.42, s * 0.3);
    line(ctx, s * 0.44, s * 0.48, s * 0.58, s * 0.5);
  },
  // カットした宝石
  stone(ctx, s, p, lw) {
    const pts = [
      [0.5, 0.16],
      [0.82, 0.38],
      [0.7, 0.82],
      [0.3, 0.82],
      [0.18, 0.38],
    ];
    ctx.fillStyle = p.deep;
    poly(ctx, pts.map(([a, b]) => [a * s, b * s]));
    ctx.fill();
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = lw;
    poly(ctx, pts.map(([a, b]) => [a * s, b * s]));
    ctx.stroke();
    line(ctx, s * 0.18, s * 0.38, s * 0.82, s * 0.38);
    line(ctx, s * 0.5, s * 0.16, s * 0.38, s * 0.38);
    line(ctx, s * 0.5, s * 0.16, s * 0.62, s * 0.38);
    line(ctx, s * 0.38, s * 0.38, s * 0.5, s * 0.82);
    line(ctx, s * 0.62, s * 0.38, s * 0.5, s * 0.82);
  },
};

// 属性の印（中心 cx, cy、半径 r）。色は呼ぶ側で fillStyle / strokeStyle に入れる
export function drawMark(ctx, attr, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, r * 0.22);
  const f = MARKS[attr];
  f?.(ctx, r);
  ctx.restore();
}

const MARKS = {
  water(ctx, r) {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.bezierCurveTo(r * 0.5, -r * 0.3, r * 0.75, 0, r * 0.75, r * 0.3);
    ctx.arc(0, r * 0.3, r * 0.75, 0, Math.PI);
    ctx.bezierCurveTo(-r * 0.75, 0, -r * 0.5, -r * 0.3, 0, -r);
    ctx.fill();
  },
  fire(ctx, r) {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.bezierCurveTo(r * 0.5, -r * 0.4, r * 0.8, 0, r * 0.7, r * 0.45);
    ctx.bezierCurveTo(r * 0.6, r * 0.9, -r * 0.6, r * 0.9, -r * 0.7, r * 0.45);
    ctx.bezierCurveTo(-r * 0.8, 0, -r * 0.2, -r * 0.2, -r * 0.1, -r * 0.55);
    ctx.bezierCurveTo(r * 0.05, -r * 0.3, 0, -r * 0.7, 0, -r);
    ctx.fill();
  },
  cold(ctx, r) {
    for (let k = 0; k < 3; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 3);
      line(ctx, 0, -r, 0, r);
      line(ctx, 0, -r * 0.6, r * 0.3, -r * 0.85);
      line(ctx, 0, -r * 0.6, -r * 0.3, -r * 0.85);
      line(ctx, 0, r * 0.6, r * 0.3, r * 0.85);
      line(ctx, 0, r * 0.6, -r * 0.3, r * 0.85);
      ctx.restore();
    }
  },
  wood(ctx, r) {
    ctx.save();
    ctx.rotate(-0.7);
    ctx.beginPath();
    ctx.moveTo(0, r);
    ctx.quadraticCurveTo(r * 0.9, 0, 0, -r);
    ctx.quadraticCurveTo(-r * 0.9, 0, 0, r);
    ctx.fill();
    ctx.restore();
  },
  earth(ctx, r) {
    poly(ctx, [
      [-r * 0.9, r * 0.5],
      [-r * 0.5, -r * 0.6],
      [r * 0.4, -r * 0.8],
      [r * 0.9, r * 0.1],
      [r * 0.4, r * 0.8],
    ]);
    ctx.fill();
  },
  gold(ctx, r) {
    ctx.beginPath();
    ctx.arc(0, r * 0.2, r * 0.7, 0, Math.PI * 2);
    ctx.stroke();
    poly(ctx, [
      [0, -r],
      [r * 0.35, -r * 0.55],
      [0, -r * 0.3],
      [-r * 0.35, -r * 0.55],
    ]);
    ctx.fill();
  },
  wind(ctx, r) {
    ctx.beginPath();
    for (let k = 0; k <= 24; k++) {
      const a = (k / 24) * Math.PI * 3.2;
      const rr = (r * k) / 24;
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  },
  aether(ctx, r) {
    star(ctx, 0, 0, r);
  },
};

export function line(ctx, x0, y0, x1, y1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

export function trapezoid(ctx, x0, y0, x1, y1, inset) {
  ctx.beginPath();
  ctx.moveTo(x0 + inset, y0);
  ctx.lineTo(x1 - inset, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x0, y1);
  ctx.closePath();
}

export function poly(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

export function star(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 ? r * 0.45 : r;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

export function sparkle(ctx, cx, cy, r) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx, cy, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + r);
  ctx.quadraticCurveTo(cx, cy, cx - r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - r);
  ctx.fill();
}

export function leaf(ctx, x, y, len, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.45, len, 0);
  ctx.quadraticCurveTo(len * 0.5, len * 0.45, 0, 0);
  ctx.fill();
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
