// 盤を描く。物は前の刻みの位置から今の位置へなめらかに動かす（固体・粉・素だけ）。
import { AE, ALCH, ATTRS, FLUID_FULL, ITEMS } from '../core/data.js';
import { PALETTE, drawIcon, drawMark, line, roundRect, star, trapezoid } from './icons.js';
import { FLUID_COLOR, drawItem } from './items.js';

const phaseOf = (c) => (c && !c.re ? ITEMS[c.id].phase : null);
const solidLike = (c) => !!c && (!!c.re || phaseOf(c) === 'solid' || phaseOf(c) === 'powder');

// ---- 道具の絵 ----
// 受け取る道具の入口の印：上の真ん中に小さな下向きの三角（上から入ってきた物を受け取る）
function entryMark(ctx, s) {
  ctx.fillStyle = '#ffe08a';
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.beginPath();
  ctx.moveTo(s * 0.36, s * 0.0);
  ctx.lineTo(s * 0.64, s * 0.0);
  ctx.lineTo(s * 0.5, s * 0.15);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
}

export function drawTool(ctx, f, x, y, s, opt = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lw = Math.max(1, s * 0.06);
  const k = f.k ?? f;
  if (k === 'wall') wallArt(ctx, s, opt.bx ?? 0, opt.by ?? 0, opt.nb);
  else if (k === 'sell') {
    ctx.fillStyle = '#8a5a2b';
    roundRect(ctx, s * 0.06, s * 0.18, s * 0.88, s * 0.76, s * 0.06);
    ctx.fill();
    ctx.fillStyle = '#5e3a16';
    ctx.fillRect(s * 0.06, s * 0.18, s * 0.88, s * 0.14);
    ctx.strokeStyle = '#b07a42';
    ctx.lineWidth = lw;
    line(ctx, s * 0.1, s * 0.62, s * 0.9, s * 0.62);
    ctx.fillStyle = '#e8e8f2';
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.62, s * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8d8da3';
    ctx.stroke();
    ctx.fillStyle = '#8d8da3';
    ctx.fillRect(s * 0.47, s * 0.52, s * 0.06, s * 0.2);
  } else if (k === 'desk') {
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(s * 0.06, s * 0.5, s * 0.88, s * 0.14);
    ctx.fillRect(s * 0.12, s * 0.64, s * 0.1, s * 0.32);
    ctx.fillRect(s * 0.78, s * 0.64, s * 0.1, s * 0.32);
    ctx.fillStyle = '#f7f3e8';
    ctx.beginPath();
    ctx.moveTo(s * 0.2, s * 0.48);
    ctx.lineTo(s * 0.5, s * 0.4);
    ctx.lineTo(s * 0.8, s * 0.48);
    ctx.lineTo(s * 0.8, s * 0.3);
    ctx.lineTo(s * 0.5, s * 0.22);
    ctx.lineTo(s * 0.2, s * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#b9b09a';
    ctx.lineWidth = lw * 0.8;
    line(ctx, s * 0.5, s * 0.24, s * 0.5, s * 0.42);
  } else if (k === 'feeder') {
    ctx.fillStyle = '#59607a';
    trapezoid(ctx, s * 0.04, s * 0.04, s * 0.96, s * 0.42, -s * 0.0);
    ctx.beginPath();
    ctx.moveTo(s * 0.04, s * 0.04);
    ctx.lineTo(s * 0.96, s * 0.04);
    ctx.lineTo(s * 0.68, s * 0.44);
    ctx.lineTo(s * 0.32, s * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3b4054';
    ctx.fillRect(s * 0.32, s * 0.44, s * 0.36, s * 0.12);
    if (f.m) {
      const p = PALETTE[f.m];
      ctx.fillStyle = p.fill;
      ctx.beginPath();
      ctx.arc(s * 0.5, s * 0.76, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
      drawIcon(ctx, f.m, s * 0.28, s * 0.54, s * 0.44, f.dir);
    }
  } else if (k === 'grate') {
    ctx.strokeStyle = '#7d8296';
    ctx.lineWidth = Math.max(1, s * 0.08);
    for (const t of [0.2, 0.5, 0.8]) line(ctx, s * t, s * 0.04, s * t, s * 0.96);
    ctx.lineWidth = Math.max(1, s * 0.06);
    line(ctx, s * 0.04, s * 0.06, s * 0.96, s * 0.06);
    line(ctx, s * 0.04, s * 0.94, s * 0.96, s * 0.94);
  } else if (k === 'store') {
    ctx.fillStyle = '#7a5a3a';
    roundRect(ctx, s * 0.08, s * 0.06, s * 0.84, s * 0.88, s * 0.18);
    ctx.fill();
    ctx.strokeStyle = '#3b3f4e';
    ctx.lineWidth = lw * 1.4;
    line(ctx, s * 0.08, s * 0.28, s * 0.92, s * 0.28);
    line(ctx, s * 0.08, s * 0.72, s * 0.92, s * 0.72);
    if (f.out) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(s * 0.5, s * 0.5, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
      drawItem(ctx, f.out, s * 0.27, s * 0.27, s * 0.46);
    }
  } else if (k === 'slope') {
    ctx.fillStyle = '#8a7a66';
    ctx.beginPath();
    if (f.dir < 0) {
      ctx.moveTo(s, s * 0.1);
      ctx.lineTo(s, s);
      ctx.lineTo(0, s);
    } else {
      ctx.moveTo(0, s * 0.1);
      ctx.lineTo(s, s);
      ctx.lineTo(0, s);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c9b99f';
    ctx.lineWidth = lw;
    if (f.dir < 0) line(ctx, s, s * 0.1, 0, s);
    else line(ctx, 0, s * 0.1, s, s);
  } else if (k === 'skylight') {
    ctx.fillStyle = '#1d2a4a';
    ctx.fillRect(s * 0.08, s * 0.08, s * 0.84, s * 0.84);
    ctx.strokeStyle = '#c9b17d';
    ctx.lineWidth = lw * 1.4;
    ctx.strokeRect(s * 0.08, s * 0.08, s * 0.84, s * 0.84);
    line(ctx, s * 0.5, s * 0.08, s * 0.5, s * 0.92);
    ctx.fillStyle = '#f2cf4e';
    star(ctx, s * 0.3, s * 0.3, s * 0.1);
  } else if (k === 'source') {
    const g = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.05, s * 0.5, s * 0.5, s * 0.48);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, '#c9a8ff');
    g.addColorStop(1, 'rgba(155,110,240,0.15)');
    ctx.fillStyle = '#2a2140';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, s * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    star(ctx, s * 0.5, s * 0.5, s * 0.16);
  }
  if (k === 'desk' || k === 'sell' || k === 'store') entryMark(ctx, s);
  ctx.restore();
}

// 絵の方向（④ 12/12）：盤は B「錬金術師の図譜」（羊皮紙・方眼・斜線の壁）、部品は A「星灯りの工房」（光る札・濃淡の液体・星の粒のエーテル）
const INK = '#4a3420';
export const PAPER = '#ecdfc1';
// マスごとに決まった乱数（0〜1）
export function hash(x, y, k = 0) {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// まだ開いていない区画の岩：交差する淡い斜線（まだ描かれていない所）。線は盤全体でつながる
export function rockArt(ctx, x, y, s, bx, by) {
  ctx.fillStyle = '#ccb68c';
  ctx.fillRect(x, y, s, s);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, s, s);
  ctx.clip();
  ctx.lineWidth = 1;
  const step = s / 2;
  ctx.strokeStyle = 'rgba(74,52,32,0.2)';
  const k0 = Math.floor((bx + by) * 2) - 1;
  for (let k = k0; k <= k0 + 5; k++) {
    const c = k * step - (bx + by) * s; // 線：X + Y = c
    line(ctx, x + c, y, x + c - s, y + s);
  }
  ctx.strokeStyle = 'rgba(74,52,32,0.12)';
  const m0 = Math.floor((bx - by) * 2) - 3;
  for (let k = m0; k <= m0 + 5; k++) {
    const c = k * step - (bx - by) * s; // 線：X − Y = c
    line(ctx, x + c, y, x + c + s, y + s);
  }
  ctx.restore();
}

// 積んだ壁：塊を斜線で埋め、外側の縁だけインクの線（nb：上下左右の隣も壁か）。斜線は盤全体でつながる
function wallArt(ctx, s, bx, by, nb = {}) {
  ctx.fillStyle = '#d2bd94';
  ctx.fillRect(0, 0, s, s);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, s, s);
  ctx.clip();
  ctx.strokeStyle = 'rgba(74,52,32,0.38)';
  ctx.lineWidth = 1;
  const step = s / 3;
  const k0 = Math.floor((bx * s + by * s) / step) - 1;
  for (let k = k0; k <= k0 + 7; k++) {
    const c = k * step - bx * s - by * s;
    line(ctx, c, 0, c - s, s);
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, s * 0.07);
  // 縁はまっすぐな線（⑤：揺らすとガタガタに見える）
  if (!nb.u) line(ctx, 0, 0, s, 0);
  if (!nb.d) line(ctx, 0, s, s, s);
  if (!nb.l) line(ctx, 0, 0, 0, s);
  if (!nb.r) line(ctx, s, 0, s, s);
}

// 羊皮紙の地（粒・方眼）。1マスずつ。しみは盤ごとに後から重ねる
export function paperArt(ctx, px, py, s, x, y) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(px, py, s, s);
  ctx.fillStyle = 'rgba(110,80,40,0.18)';
  for (let k = 0; k < 2; k++) ctx.fillRect(px + s * hash(x, y, 110 + k), py + s * hash(x, y, 120 + k), 1, 1);
  ctx.fillStyle = 'rgba(120,90,50,0.12)';
  ctx.fillRect(px, py, s, 1);
  ctx.fillRect(px, py, 1, s);
}
// 古い紙のしみ：区画ごとに淡い丸いにじみを2つ
function stainArt(g, w, cs) {
  for (let sy = 0; sy < w.H / 8; sy++)
    for (let sx = 0; sx < w.W / 16; sx++)
      for (let k = 0; k < 2; k++) {
        const cx = (sx * 16 + 16 * hash(sx, sy, 200 + k)) * cs;
        const cy = (sy * 8 + 8 * hash(sx, sy, 210 + k)) * cs;
        const r = cs * (3 + 5 * hash(sx, sy, 220 + k));
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        gr.addColorStop(0, 'rgba(170,125,60,0.1)');
        gr.addColorStop(0.7, 'rgba(170,125,60,0.05)');
        gr.addColorStop(1, 'rgba(170,125,60,0)');
        g.fillStyle = gr;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
}

// 置いた錬金素材（付与）。地の色の札に絵、紫の光の縁。止まると光が消える
export function drawMachine(ctx, f, x, y, s, glow = 0) {
  const p = PALETTE[f.m];
  ctx.save();
  if (f.st === 'starve') ctx.globalAlpha = 0.6;
  // 紫の光（働いた拍は強く）。止まると消える
  if (f.st !== 'starve') {
    ctx.shadowColor = `rgba(180,140,255,${0.6 + glow * 0.4})`;
    ctx.shadowBlur = s * (0.3 + glow * 0.35);
  }
  const grad = ctx.createLinearGradient(x, y, x, y + s);
  grad.addColorStop(0, p.fill);
  grad.addColorStop(1, p.deep);
  ctx.fillStyle = grad;
  roundRect(ctx, x + s * 0.04, y + s * 0.04, s * 0.92, s * 0.92, s * 0.18);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x + s * 0.14, y + s * 0.11, s * 0.72, s * 0.15, s * 0.07);
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, s * 0.08);
  const rune = f.mode === 'rune' && f.rune ? ATTRS[f.rune] : null;
  ctx.strokeStyle = f.st === 'starve' ? '#5b5866' : rune ? rune.color : `rgba(205,175,255,${0.85 + glow * 0.15})`;
  roundRect(ctx, x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88, s * 0.16);
  ctx.stroke();
  if (rune && f.st !== 'starve') {
    // 刻印は二重の枠（属性の色）
    ctx.lineWidth = Math.max(1, s * 0.04);
    roundRect(ctx, x + s * 0.13, y + s * 0.13, s * 0.74, s * 0.74, s * 0.12);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  if (f.st === 'starve') ctx.globalAlpha = 0.5;
  drawIcon(ctx, f.m, x + s * 0.1, y + s * 0.1, s * 0.8, f.dir);
  ctx.restore();
  // 刻印の印
  if (f.mode === 'rune' && f.rune) {
    ctx.fillStyle = 'rgba(20,14,30,0.85)';
    ctx.beginPath();
    ctx.arc(x + s * 0.78, y + s * 0.22, s * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ATTRS[f.rune].color;
    ctx.strokeStyle = ATTRS[f.rune].color;
    drawMark(ctx, f.rune, x + s * 0.78, y + s * 0.22, s * 0.15);
  }
  // 泉の口：水を出す側に、濃い縁の青い矢印と水の粒（⑤：向きが分かりにくかった）
  if (f.m === 'undine') {
    const d = f.dir > 0 ? 1 : -1;
    const bx = d > 0 ? x + s * 0.7 : x + s * 0.3;
    ctx.save();
    ctx.fillStyle = '#2f86e0';
    ctx.strokeStyle = '#13294a';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath();
    ctx.moveTo(bx, y + s * 0.3);
    ctx.lineTo(bx + d * s * 0.3, y + s * 0.5);
    ctx.lineTo(bx, y + s * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  stateBadge(ctx, f.st, x, y, s);
}

// 止まった理由の印。文字を読まなくても分かるように、形と色を変える
//   エーテル切れ＝線を引いた星（紫）、銀が足りない＝線を引いた銀貨、つかえ＝橙の点線の枠と帯
export function stateBadge(ctx, st, x, y, s) {
  const cx = x + s * 0.74;
  const cy = y + s * 0.74;
  const r = s * 0.26;
  const slash = () => {
    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = Math.max(1.5, s * 0.07);
    line(ctx, cx - r * 0.7, cy + r * 0.7, cx + r * 0.7, cy - r * 0.7);
  };
  if (st === 'starve' || st === 'nosilver') {
    ctx.save();
    ctx.fillStyle = 'rgba(20,16,30,0.9)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1, s * 0.05);
    if (st === 'starve') {
      ctx.strokeStyle = '#c9a8ff';
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = (k % 2 ? 0.45 : 1) * r * 0.72;
        const px = cx + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr;
        k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#e8e8f2';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8d8da3';
      ctx.fillRect(cx - r * 0.08, cy - r * 0.36, r * 0.16, r * 0.72);
    }
    slash();
    ctx.restore();
  } else if (st === 'jam') {
    ctx.save();
    ctx.strokeStyle = '#ff9f3a';
    ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.setLineDash([Math.max(2, s * 0.14), Math.max(2, s * 0.1)]);
    ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, s - ctx.lineWidth, s - ctx.lineWidth);
    ctx.setLineDash([]);
    ctx.fillStyle = '#ff9f3a';
    roundRect(ctx, x + s * 0.18, y + s * 0.78, s * 0.64, s * 0.14, s * 0.05);
    ctx.fill();
    ctx.restore();
  }
}

// 仕入れ口から流れてきた素の錬金素材（丸い札、光の縁なし）
export function drawReagent(ctx, m, x, y, s, dir = 1) {
  const p = PALETTE[m];
  ctx.save();
  ctx.fillStyle = p.fill;
  ctx.beginPath();
  ctx.arc(x + s * 0.5, y + s * 0.5, s * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.stroke();
  ctx.restore();
  drawIcon(ctx, m, x + s * 0.16, y + s * 0.16, s * 0.68, dir);
}

// ---- 図面マス ----
// 青い図面の紙に、主に出す物の絵。面の三角：入口は緑で内向き、出口は金で外向き
const SIDE_ROT = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };
function portMark(ctx, side, kind, x, y, s) {
  ctx.save();
  ctx.translate(x + s / 2, y + s / 2);
  ctx.rotate(SIDE_ROT[side]);
  // 上の面に描いてから回す。内向き＝下を指す、外向き＝上を指す
  const w = s * 0.17;
  const top = -s * 0.5;
  const h = s * 0.15;
  ctx.beginPath();
  if (kind === 'in') {
    ctx.moveTo(-w, top + s * 0.02);
    ctx.lineTo(w, top + s * 0.02);
    ctx.lineTo(0, top + s * 0.02 + h);
  } else {
    ctx.moveTo(-w, top + s * 0.02 + h);
    ctx.lineTo(w, top + s * 0.02 + h);
    ctx.lineTo(0, top + s * 0.02);
  }
  ctx.closePath();
  ctx.fillStyle = kind === 'in' ? '#7fe0a0' : '#ffd36b';
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}
function paper(ctx, x, y, s, glow, dim) {
  ctx.save();
  if (dim) ctx.globalAlpha = 0.6;
  if (glow > 0) {
    ctx.shadowColor = `rgba(140,200,255,${0.5 + glow * 0.5})`;
    ctx.shadowBlur = s * (0.2 + glow * 0.4);
  }
  ctx.fillStyle = '#1f4f8f';
  roundRect(ctx, x + s * 0.05, y + s * 0.05, s * 0.9, s * 0.9, s * 0.08);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(150,200,255,0.35)';
  ctx.lineWidth = Math.max(1, s * 0.025);
  for (let k = 1; k < 4; k++) {
    line(ctx, x + s * (0.05 + 0.225 * k), y + s * 0.1, x + s * (0.05 + 0.225 * k), y + s * 0.9);
    line(ctx, x + s * 0.1, y + s * (0.05 + 0.225 * k), x + s * 0.9, y + s * (0.05 + 0.225 * k));
  }
  ctx.strokeStyle = '#d8e9ff';
  ctx.lineWidth = Math.max(1.2, s * 0.05);
  roundRect(ctx, x + s * 0.09, y + s * 0.09, s * 0.82, s * 0.82, s * 0.06);
  ctx.stroke();
  ctx.restore();
}
// d：図面（無ければ白紙の図面）。st：図面マスの様子
export function drawBlueprint(ctx, d, x, y, s, st = 'idle', glow = 0) {
  paper(ctx, x, y, s, glow, st === 'starve');
  const out = d?.ports?.filter((q) => q.kind === 'out').sort((a, b) => b.amt - a.amt)[0]?.item;
  ctx.save();
  if (st === 'starve') ctx.globalAlpha = 0.5;
  if (out) drawItem(ctx, out, x + s * 0.22, y + s * 0.22, s * 0.56);
  else {
    ctx.strokeStyle = '#d8e9ff';
    ctx.lineWidth = Math.max(1, s * 0.05);
    roundRect(ctx, x + s * 0.32, y + s * 0.32, s * 0.36, s * 0.36, s * 0.04);
    ctx.stroke();
  }
  ctx.restore();
  for (const q of d?.ports ?? []) portMark(ctx, q.side, q.kind, x, y, s);
  stateBadge(ctx, st, x, y, s);
}
// 図面の机：机の上の青い図面と鉛筆
export function drawDesignDesk(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(s * 0.06, s * 0.58, s * 0.88, s * 0.12);
  ctx.fillRect(s * 0.14, s * 0.7, s * 0.09, s * 0.26);
  ctx.fillRect(s * 0.77, s * 0.7, s * 0.09, s * 0.26);
  ctx.fillStyle = '#1f4f8f';
  ctx.beginPath();
  ctx.moveTo(s * 0.12, s * 0.56);
  ctx.lineTo(s * 0.3, s * 0.12);
  ctx.lineTo(s * 0.88, s * 0.12);
  ctx.lineTo(s * 0.86, s * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d8e9ff';
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,200,255,0.6)';
  line(ctx, s * 0.36, s * 0.24, s * 0.78, s * 0.24);
  line(ctx, s * 0.32, s * 0.34, s * 0.76, s * 0.34);
  line(ctx, s * 0.27, s * 0.44, s * 0.62, s * 0.44);
  ctx.strokeStyle = '#ffd36b';
  ctx.lineWidth = Math.max(1.5, s * 0.07);
  line(ctx, s * 0.6, s * 0.52, s * 0.86, s * 0.28);
  ctx.fillStyle = '#3a2a1a';
  ctx.beginPath();
  ctx.arc(s * 0.59, s * 0.53, s * 0.03, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 道具の止まった印の種類（仕入れ口の「starve」は銀が足りない）
export function toolState(f) {
  return f.k === 'feeder' && f.st === 'starve' ? 'nosilver' : f.st;
}

// ---- 盤 ----
// view：{ cs, ox, oy, sw, sh }（ox, oy は盤の左上の画面の位置、sw, sh は画面の大きさ）
// 動かない地：羊皮紙・方眼・区画の点線・壁・岩。壁と岩の並びが変わったときだけ描き直す（盤ごと・大きさごと）
const groundCache = new WeakMap();
function groundKey(w) {
  let h = 0;
  for (let i = 0; i < w.f.length; i++) {
    const f = w.f[i];
    const v = f && f.t === 'wall' ? (f.rock ? 2 : 1) : 0;
    h = (Math.imul(h, 31) + v + i * (v ? 7 : 0)) | 0;
  }
  return h;
}
function ground(ctx, w, cs) {
  const dpr = Math.min(2, Math.max(1, ctx.getTransform().a));
  const key = `${groundKey(w)}:${cs}:${dpr}`;
  const old = groundCache.get(w);
  if (old && old.key === key) return old.cv;
  const cv = old?.cv ?? document.createElement('canvas');
  cv.width = Math.round(w.W * cs * dpr);
  cv.height = Math.round(w.H * cs * dpr);
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.lineCap = 'round';
  const isW = (x, y) => x < 0 || y < 0 || x >= w.W || y >= w.H || w.f[y * w.W + x]?.t === 'wall';
  for (let y = 0; y < w.H; y++)
    for (let x = 0; x < w.W; x++) {
      const f = w.f[y * w.W + x];
      const px = x * cs;
      const py = y * cs;
      if (f && f.t === 'wall' && f.rock) rockArt(g, px, py, cs, x, y);
      else if (f && f.t === 'wall') {
        g.save();
        g.translate(px, py);
        wallArt(g, cs, x, y, { u: isW(x, y - 1), d: isW(x, y + 1), l: isW(x - 1, y), r: isW(x + 1, y) });
        g.restore();
      } else paperArt(g, px, py, cs, x, y);
    }
  stainArt(g, w, cs);
  // 区画の境は赤茶の点線（図版の枠）
  g.strokeStyle = 'rgba(150,60,40,0.45)';
  g.lineWidth = 1;
  g.setLineDash([6, 4]);
  for (let y = 8; y < w.H; y += 8) line(g, 0, y * cs, w.W * cs, y * cs);
  for (let x = 16; x < w.W; x += 16) line(g, x * cs, 0, x * cs, w.H * cs);
  g.setLineDash([]);
  // 盤の縁
  g.strokeStyle = INK;
  g.lineWidth = 2;
  g.strokeRect(1, 1, w.W * cs - 2, w.H * cs - 2);
  groundCache.set(w, { key, cv });
  return cv;
}

// 盤を置いた机：木目（横に流れる筋と節）を1枚描いて敷き詰める
let deskPat = null;
function deskPattern(ctx) {
  if (deskPat) return deskPat;
  const W = 1200;
  const H = 480;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#a88d63';
  g.fillRect(0, 0, W, H);
  // 板の継ぎ目（板の幅 60）
  for (let y = 0; y < H; y += 60) {
    g.fillStyle = 'rgba(70,48,24,0.35)';
    g.fillRect(0, y, W, 1);
    g.fillStyle = 'rgba(255,240,210,0.12)';
    g.fillRect(0, y + 1, W, 1);
  }
  // 木目：板ごとにゆるく波打つ筋
  g.lineWidth = 1;
  for (let k = 0; k < 90; k++) {
    const y0 = hash(k, 1, 300) * H;
    const amp = 2 + hash(k, 2, 300) * 5;
    const ph = hash(k, 3, 300) * 6.28;
    g.strokeStyle = `rgba(90,62,32,${0.08 + hash(k, 4, 300) * 0.12})`;
    g.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const y = y0 + Math.sin((x / W) * 6.28 * 3 + ph) * amp + Math.sin((x / W) * 6.28 * 7 + ph * 2) * amp * 0.3;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  // 節
  for (let k = 0; k < 2; k++) {
    const x = hash(k, 5, 300) * W;
    const y = hash(k, 6, 300) * H;
    g.strokeStyle = 'rgba(80,54,28,0.25)';
    for (let r = 3; r <= 9; r += 3) {
      g.beginPath();
      g.ellipse(x, y, r * 2.2, r * 0.8, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  deskPat = ctx.createPattern(cv, 'repeat');
  return deskPat;
}

export function drawBoard(ctx, w, view, o) {
  const { cs, ox, oy, sw, sh } = view;
  ctx.fillStyle = deskPattern(ctx);
  ctx.fillRect(0, 0, sw, sh);
  const x0 = Math.max(0, Math.floor(-ox / cs));
  const y0 = Math.max(0, Math.floor(-oy / cs));
  const x1 = Math.min(w.W - 1, Math.floor((sw - ox) / cs));
  const y1 = Math.min(w.H - 1, Math.floor((sh - oy) / cs));
  // 羊皮紙の盤（盤のまわりに薄い影）
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = PAPER;
  ctx.fillRect(ox, oy, w.W * cs, w.H * cs);
  ctx.restore();
  ctx.drawImage(ground(ctx, w, cs), ox, oy, w.W * cs, w.H * cs);

  const beatLen = w.beatLen;
  const sinceBeat = (w.tick - 1 + beatLen) % beatLen; // 直前の刻みが拍の何番目か
  const solids = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * w.W + x;
      const px = ox + x * cs;
      const py = oy + y * cs;
      const c = w.c[i];
      const f = w.f[i];
      if (f && f.t === 'wall') continue; // 地に描いてある
      if (c && !solidLike(c)) drawFluid(ctx, c, px, py, cs, o, w, i);
      if (c && solidLike(c)) solids.push([c, i]);
    }
  }
  // 固体・粉・素（前の位置からなめらかに）
  for (const [c, i] of solids) {
    let x = i % w.W;
    let y = Math.floor(i / w.W);
    if (c.pi !== undefined && c.pi !== i && o.alpha < 1) {
      const px = c.pi % w.W;
      const py = Math.floor(c.pi / w.W);
      if (Math.abs(px - x) + Math.abs(py - y) <= w.W) {
        x = px + (x - px) * o.alpha;
        y = py + (y - py) * o.alpha;
      }
    }
    const sx = ox + x * cs;
    const sy = oy + y * cs;
    ctx.fillStyle = 'rgba(74,52,32,0.22)';
    ctx.beginPath();
    ctx.ellipse(sx + cs / 2, sy + cs * 0.9, cs * 0.34, cs * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    if (c.re) drawReagent(ctx, c.re, sx, sy, cs, c.dir);
    else drawItem(ctx, c.id, sx, sy, cs);
  }
  // 据え付けの物
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * w.W + x;
      const f = w.f[i];
      if (!f || f.t === 'wall') continue;
      const px = ox + x * cs;
      const py = oy + y * cs;
      if (f.t === 'alc' || f.t === 'bp') {
        const worked = f.wt !== undefined && w.tick - 1 - f.wt < beatLen && f.st === 'work';
        const glow = worked ? 1 - (w.tick - 1 - f.wt + o.alpha) / beatLen : 0;
        if (f.t === 'bp') drawBlueprint(ctx, w.bps?.[f.id], px, py, cs, f.st, Math.max(0, glow));
        else drawMachine(ctx, f, px, py, cs, Math.max(0, glow));
      } else {
        drawTool(ctx, f, px, py, cs);
        if (f.st === 'starve' || f.st === 'jam') stateBadge(ctx, toolState(f), px, py, cs);
      }
    }
  }
  // 重ね表示
  if (o.overlay !== 'none') drawOverlay(ctx, w, view, o.overlay, x0, y0, x1, y1);
  void sinceBeat;
}

function drawFluid(ctx, c, px, py, cs, o, w, i) {
  const col = FLUID_COLOR[c.id];
  const x = i % w.W;
  const y = Math.floor(i / w.W);
  if (c.id === 'aether') {
    // 1 より薄い（仕掛けが使えず、消えていく）マスは、塗らずに斜線だけ
    const u = c.amt / AE;
    if (u < 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, cs, cs);
      ctx.clip();
      // 隣のマスとつながる斜線（1マスに1本）。薄いほど淡く
      ctx.strokeStyle = `rgba(120,70,210,${0.2 + u * 0.35})`;
      ctx.lineWidth = Math.max(1, cs * 0.06);
      for (const t of [-0.5, 0.5]) line(ctx, px + t * cs, py + cs, px + (t + 1) * cs, py);
      ctx.restore();
      return;
    }
    // 紫の濃さ（D5）。3段：1、2〜4、5〜8。真ん中が明るい光と、瞬く星の粒（濃いほど多い）
    const level = u < 2 ? 0.26 : u < 5 ? 0.46 : 0.66;
    const g = ctx.createRadialGradient(px + cs / 2, py + cs / 2, cs * 0.05, px + cs / 2, py + cs / 2, cs * 0.75);
    g.addColorStop(0, `rgba(196,160,255,${level + 0.12})`);
    g.addColorStop(1, `rgba(140,96,230,${level})`);
    ctx.fillStyle = g;
    ctx.fillRect(px, py, cs, cs);
    const n = u < 2 ? 0 : u < 5 ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const tw = 0.5 + 0.5 * Math.sin(o.time * 3 + hash(x, y, 80 + k) * 6.28);
      ctx.fillStyle = `rgba(255,248,255,${0.35 + tw * 0.55})`;
      const sx = px + cs * (0.2 + 0.6 * hash(x, y, 90 + k));
      const sy = py + cs * (0.2 + 0.6 * hash(x, y, 100 + k));
      const r = cs * 0.06 * (0.6 + tw * 0.6);
      ctx.beginPath();
      ctx.moveTo(sx, sy - r * 2);
      ctx.lineTo(sx + r * 0.5, sy);
      ctx.lineTo(sx, sy + r * 2);
      ctx.lineTo(sx - r * 0.5, sy);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(sx - r * 1.6, sy - 0.5, r * 3.2, 1);
    }
    return;
  }
  if (ITEMS[c.id].phase === 'gas') {
    // 気体：白い湯気の玉（羊皮紙の上でも見えるよう、薄い青灰の縁）
    const a = c.amt / FLUID_FULL;
    const t = o.time * 1.5 + i;
    ctx.fillStyle = `rgba(255,255,255,${0.35 + a * 0.5})`;
    ctx.strokeStyle = `rgba(90,110,140,${0.2 + a * 0.35})`;
    ctx.lineWidth = 1;
    for (const [dx, dy, r] of [
      [0.32, 0.6, 0.26],
      [0.66, 0.5, 0.28],
      [0.48, 0.3, 0.22],
    ]) {
      ctx.beginPath();
      ctx.arc(px + cs * (dx + 0.03 * Math.sin(t)), py + cs * dy, cs * r * (0.6 + a * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    return;
  }
  // 液体：上も同じ液体なら満たして描く（つながって見える）。下ほど濃い色と、光の筋・揺れる水面
  const above = i - w.W >= 0 ? w.c[i - w.W] : null;
  const full = above && above.id === c.id;
  const h = full ? cs : Math.max(2, (c.amt / FLUID_FULL) * cs);
  const top = py + cs - h;
  const g = ctx.createLinearGradient(0, top, 0, py + cs);
  g.addColorStop(0, col.body);
  g.addColorStop(1, shade(col.body, 0.8));
  ctx.fillStyle = g;
  ctx.fillRect(px, top, cs, h);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(px + cs * (0.15 + 0.5 * hash(x, y, 70)), top + h * 0.3, cs * 0.12, h * 0.5);
  if (!full) {
    ctx.fillStyle = col.top;
    const wv = Math.sin(o.time * 2 + x * 0.9) * cs * 0.03;
    ctx.fillRect(px, top + wv, cs, Math.max(1.5, cs * 0.09));
  }
  // 量の数字は出さない（D3：水面の高さだけ。量は「見え方：量」で見る）
}
// 色を暗くする（k：0〜1）
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(v * k);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function amountText(ctx, n, px, py, cs) {
  if (cs < 20) return;
  ctx.font = `bold ${Math.round(cs * 0.42)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.strokeText(String(n), px + cs / 2, py + cs / 2);
  ctx.fillStyle = '#fff';
  ctx.fillText(String(n), px + cs / 2, py + cs / 2);
}

function drawOverlay(ctx, w, view, mode, x0, y0, x1, y1) {
  const { cs, ox, oy } = view;
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,16,0.45)';
  ctx.fillRect(ox + x0 * cs, oy + y0 * cs, (x1 - x0 + 1) * cs, (y1 - y0 + 1) * cs);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * w.W + x;
      const c = w.c[i];
      if (!c) continue;
      const px = ox + x * cs;
      const py = oy + y * cs;
      if (mode === 'aether' && c.id === 'aether') {
        const u = c.amt / AE;
        ctx.fillStyle = `rgba(155,110,240,${0.25 + (u / 8) * 0.6})`;
        ctx.fillRect(px, py, cs, cs);
        if (cs >= 20) {
          ctx.font = `bold ${Math.round(cs * 0.38)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fff';
          ctx.fillText(u >= 1 ? String(Math.floor(u)) : '·', px + cs / 2, py + cs / 2);
        }
      } else if (mode === 'amount' && c.amt !== undefined && c.id !== 'aether') {
        ctx.fillStyle = 'rgba(80,140,230,0.35)';
        ctx.fillRect(px, py, cs, cs);
        amountText(ctx, c.amt, px, py, cs);
      } else if (mode === 'attr' && c.id !== 'aether') {
        const attr = c.re ? ALCH[c.re].attr : ITEMS[c.id].attr;
        ctx.fillStyle = ATTRS[attr].color + '88';
        ctx.fillRect(px, py, cs, cs);
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#fff';
        drawMark(ctx, attr, px + cs / 2, py + cs / 2, cs * 0.28);
      }
    }
  }
  ctx.restore();
}
