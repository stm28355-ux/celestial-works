import { matCount } from '../core/game.js';
import { ITEMS } from '../core/data.js';
// 数字の書き方は、ここの関数でそろえる（手順48）。
// 銀「120 銀」、速さ「12/分」、増える物「＋8」・払う物「−1」、量「6/8」、倍率「×2」

// 数「1,234」
export function fmtCount(n) {
  return Math.floor(n).toLocaleString('ja-JP');
}

export function fmtSilver(n) {
  return `${Math.floor(n).toLocaleString('ja-JP')} 銀`;
}

export function fmtRate(perMin) {
  const v = perMin >= 10 ? Math.round(perMin) : Math.round(perMin * 10) / 10;
  return `${v.toLocaleString('ja-JP')}/分`;
}

export function fmtDelta(n) {
  const v = Math.round(n * 10) / 10;
  if (v > 0) return `＋${v}`;
  if (v < 0) return `−${-v}`;
  return '±0';
}

// 銀の売上の速さ「196 銀/分」
export function fmtSilverRate(perMin) {
  return `${Math.round(perMin).toLocaleString('ja-JP')} 銀/分`;
}

export function fmtAmount(a, full = 8) {
  return `${a}/${full}`;
}

// エーテルは 1 単位で、細かい分は小数1けた
export function fmtAether(units) {
  const v = Math.floor(units * 10) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

export function fmtSpeed(k) {
  return `×${k}`;
}

// 区画の値段のうち足りない物（「銀 あと 120」など）。more：あといくつかも出す
export function shortOf(g, cost, more = true) {
  const out = [];
  const lack = cost.coins - g.world.coins;
  if (lack > 0) out.push(more ? `銀 あと ${fmtSilver(lack)}` : '銀');
  for (const [id, n] of Object.entries(cost.items)) {
    const have = matCount(g, id);
    if (have < n) out.push(more ? `${ITEMS[id].name} あと ${n - have}` : ITEMS[id].name);
  }
  return out;
}
