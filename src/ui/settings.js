// 設定。試作で人が触って決める物（D1〜D5）もここ。決めた後は設定から消す。
const KEY = 'celestial-works.settings';

export const DEFAULTS = {
  volume: 0.6,
  mute: false,
  beatSound: true,
  tickRate: 8, // D1 刻み/秒（1倍）：6・8・12
  beatLen: 4, // D2 拍の長さ：2・4・6
  fluidNumbers: false, // D3 液体の量：水面だけ（false）／数字も（true）
  cell: 24, // D4 1マスの大きさ：16・24・32
  aetherLook: 'tint', // D5 エーテルの見え方：'tint' 紫の濃さ／'dots' 光る点
};

export const CHOICES = {
  tickRate: [6, 8, 12],
  beatLen: [2, 4, 6],
  cell: [16, 24, 32],
  aetherLook: ['tint', 'dots'],
};

export function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...DEFAULTS, ...raw };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 保存できなくても遊べる
  }
}
