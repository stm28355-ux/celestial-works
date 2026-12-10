// 設定。試作で人が触って決める物（D1〜D5）もここ。決めた後は設定から消す。
const KEY = 'celestial-works.settings';

// 試作で選んだ D1〜D5 は ②で決めて、設定から消した（docs/decisions.md）
export const DEFAULTS = {
  volume: 0.6,
  mute: false,
  beatSound: true,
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
