// お手本のボットで 1章から通しで遊び、研究ごとの時間・銀・付与剤を表にする。
// 使い方：npm run campaign（研究ごとの上限は 6 分。MAX=刻み で変えられる）
import { playCampaign } from '../src/core/bot.js';
import { TICK_RATE } from '../src/core/game.js';
import { CHAPTERS, RESEARCH } from '../src/core/progress.js';

const maxTicks = Number(process.env.MAX ?? TICK_RATE * 60 * 6);
const { rows, g } = playCampaign({ maxTicks });
const sec = (t) => (t / TICK_RATE).toFixed(0).padStart(4);
const name = (id) => RESEARCH.find((r) => r.id === id)?.name ?? id;
let ch = 0;
let sum = 0;
let prep = 0;
const total = {};
console.log('章  研究                     作る時間(秒)  銀          付与剤');
for (const r of rows) {
  if (r.ch !== ch) {
    if (ch) console.log(`    ${CHAPTERS[ch - 1].name} 計 ${sec(sum)} 秒`);
    ch = r.ch;
    sum = 0;
  }
  if (r.missing) {
    console.log(`${r.ch}   ${name(r.id)}：お手本が無い`);
    break;
  }
  sum += r.ticks;
  prep += r.prep ?? 0;
  total[r.ch] = (total[r.ch] ?? 0) + r.ticks;
  const mark = (r.done ? '' : ' ← 済まない') + (r.prep ? `（この前に、品物と銀をためる段 ${sec(r.prep).trim()} 秒）` : '');
  console.log(`${r.ch}   ${name(r.id).padEnd(12, '　')} ${sec(r.ticks)}        ${String(r.coins0).padStart(4)} → ${String(r.coins1).padStart(4)}   ${r.agent}${mark}${r.errors.length ? ' 置けない：' + r.errors.join(' ') : ''}`);
}
if (ch) console.log(`    ${CHAPTERS[ch - 1].name} 計 ${sec(sum)} 秒`);
console.log(`通し ${sec(Object.values(total).reduce((a, b) => a + b, 0))} 秒＋ためる段 ${sec(prep).trim()} 秒（ボットの作る時間だけ。人は組む時間が足される）・最後の銀 ${g.world.coins}`);
