// 数字の書き方は、ここの関数でそろえる（手順48）。
// 銀「120 銀」、速さ「12/分」、増える物「＋8」・払う物「−1」、量「6/8」、倍率「×2」

export function fmtSilver(n) {
  return `${Math.floor(n).toLocaleString('ja-JP')} 銀`;
}

export function fmtRate(perMin) {
  const v = perMin >= 10 ? Math.round(perMin) : Math.round(perMin * 10) / 10;
  return `${v}/分`;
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
