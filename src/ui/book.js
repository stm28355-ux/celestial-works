// 本編の窓：研究帳・店・記録・研究日誌・区画を開く。中身は src/core/game.js と progress.js から読む。
import { ALCH, ITEMS, TOOLS } from '../core/data.js';
import { agentCount, buySection, invCount, matCount, priceOf, sectionState, unlockSource } from '../core/game.js';
import { CHAPTERS, LAST_CHAPTER_NOW, RESEARCH, sectionCost } from '../core/progress.js';
import { CHAPTER_AIM, HINTS } from '../core/tutorial.js';
import { el, p, slotCanvas } from './dom.js';
import { drawMachine, drawReagent, drawTool } from './draw.js';
import { star } from './icons.js';
import { fmtCount, fmtSilver, fmtSilverRate, shortOf } from './format.js';
import { ALCH_TEXT, TOOL_TEXT } from './glossary.js';
import { drawItem } from './items.js';

const TICKS_PER_SEC = 8;

// 物の小さな絵と数（研究の「届ける物」・褒美の付与剤など）
export function needChip(id, text, done = false) {
  const s = el('span', `need-chip${done ? ' done' : ''}`);
  s.append(slotCanvas(20, (g, z) => drawItem(g, id, 0, 0, z)));
  s.append(document.createTextNode(text));
  s.title = ITEMS[id].name;
  return s;
}

// 開く物の小さな絵
function unlockChips(u = {}) {
  const out = [];
  for (const m of u.alch ?? []) {
    const s = el('span', 'need-chip');
    s.append(slotCanvas(20, (g, z) => drawMachine(g, { m, dir: 1, st: 'idle' }, 0, 0, z, 0)));
    s.append(document.createTextNode(ALCH[m].short));
    out.push(s);
  }
  for (const k of u.tool ?? []) {
    const s = el('span', 'need-chip');
    s.append(slotCanvas(20, (g, z) => drawTool(g, { k, dir: 1, m: 'undine' }, 0, 0, z)));
    s.append(document.createTextNode(TOOLS[k].name));
    out.push(s);
  }
  const FLAG = { enchant: '付与', blueprint: '図面の机', rune: '刻印', upper: '上の段の区画' };
  for (const f of u.flags ?? []) if (FLAG[f]) out.push(el('span', 'need-chip', FLAG[f]));
  return out;
}

function rewardText(r) {
  const out = [];
  if (r.reward.coins) out.push(fmtSilver(r.reward.coins));
  if (r.reward.agent) out.push(`付与剤 ${r.reward.agent}`);
  for (const [id, n] of Object.entries(r.reward.mats ?? {})) out.push(`${ITEMS[id].name} ${n}`);
  return out.join('・');
}

// 窓の上のタブ。items：[{ key, label, off }]
export function tabRow(items, on, pick) {
  const row = el('div', 'win-tabs');
  for (const it of items) {
    const b = el('button', 'btn small', it.label);
    b.classList.toggle('on', it.key === on);
    if (it.off) {
      b.disabled = true;
      b.title = it.off;
    } else b.addEventListener('click', () => pick(it.key));
    row.append(b);
  }
  return row;
}

// ---- 研究帳（章ごとのタブ） ----
export function researchBook(ui, chOpt) {
  const { g } = ui;
  const ch = chOpt ?? Math.min(g.ch, LAST_CHAPTER_NOW);
  const out = [];
  const tabs = CHAPTERS.map((c) => ({ key: c.n, label: `${c.n}章 ${c.name}` }));
  if (LAST_CHAPTER_NOW < 6) tabs.push({ key: 0, label: `${LAST_CHAPTER_NOW + 1}章〜`, off: 'この版ではまだ遊べない' });
  out.push(tabRow(tabs, ch, (n) => researchBook(ui, n)));
  for (const c of CHAPTERS.filter((c) => c.n === ch)) {
    out.push(p('book-aim', CHAPTER_AIM[c.n]));
    if (c.n > g.ch) {
      const next = el('div', 'res later');
      next.append(p('muted', `${c.n}章の始めに開く物：`), ...unlockChips(c.start));
      out.push(next);
    }
    for (const r of RESEARCH.filter((r) => r.ch === c.n)) {
      const k = RESEARCH.indexOf(r);
      const state = g.done || k < g.ri ? 'done' : k === g.ri ? 'now' : 'later';
      const row = el('div', `res ${state}`);
      const mark = el('span', 'res-mark', state === 'done' ? '済' : state === 'now' ? '今' : '');
      const body = el('div', 'res-body');
      body.append(el('b', '', r.name));
      if (HINTS[r.id]) body.append(el('div', 'res-aim', HINTS[r.id].aim));
      const needs = el('div', 'res-line');
      for (const [id, n] of Object.entries(r.needs)) {
        const got = state === 'done' ? n : state === 'now' ? Math.min(n, g.world.research.got[id] ?? 0) : 0;
        needs.append(needChip(id, state === 'later' ? `${n}` : `${got}/${n}`, got >= n));
      }
      body.append(needs);
      const extra = el('div', 'res-line small');
      const chips = unlockChips(r.unlock);
      if (chips.length) extra.append(el('span', 'muted', '開く：'), ...chips);
      if (rewardText(r)) extra.append(el('span', 'muted', `褒美：${rewardText(r)}`));
      body.append(extra);
      row.append(mark, body);
      out.push(row);
    }
  }
  out.push(p('muted', '届ける物は、作って研究机に入れる。研究机は今の研究に要る物だけ受け取る'));
  ui.openModal('研究帳', out);
  // 今の研究が見える所まで送る
  out.find((e) => e.classList?.contains('now'))?.scrollIntoView({ block: 'center' });
}

// ---- 店（値段の一覧。置くときにその場で買う） ----
export function shopWindow(ui, tab = 'alch') {
  const { g } = ui;
  const out = [
    tabRow(
      [
        { key: 'alch', label: '錬金素材' },
        { key: 'tool', label: '道具' },
      ],
      tab,
      (t) => shopWindow(ui, t),
    ),
    p('muted', '手持ちが無い物は、盤に置くときにその場で買う。外すと手持ちに戻る。売ることはできない'),
  ];
  const lockText = (kind, id) => {
    const s = unlockSource(kind, id);
    if (!s) return '';
    if (s.research) return `${s.chapter}章の研究「${s.name}」で開く`;
    return `${s.chapter}章で開く`;
  };
  const row = (drawFn, title, lines, locked) => {
    const d = el('div', `gl${locked ? ' locked' : ''}`);
    d.append(slotCanvas(36, drawFn));
    const t = el('div');
    t.append(el('b', '', title));
    for (const l of lines) if (l) t.append(p('', l));
    d.append(t);
    out.push(d);
  };
  for (const m of tab === 'alch' ? Object.keys(ALCH) : []) {
    const locked = !g.unlocked.alch.includes(m);
    const src = locked ? lockText('alch', m) : '';
    if (locked && !src) continue; // この版では開かない物は出さない
    const have = invCount(g, 'alch', m);
    row(
      (c, s) => drawReagent(c, m, 0, 0, s),
      ALCH[m].name,
      [
        `素で落とす：落とすたびに 1つ ${fmtSilver(ALCH[m].price)}。${ALCH_TEXT[m].raw}`,
        ALCH[m].noAether ? '付与できない。素で落とすか、仕入れ口から入れる' : `付与して置く：${have ? `手持ち ${have}` : `1つ ${fmtSilver(ALCH[m].price)}`}＋付与剤 1。${ALCH_TEXT[m].on}`,
        locked ? src : '',
      ],
      locked,
    );
  }
  for (const k of tab === 'tool' ? Object.keys(TOOLS) : []) {
    if (k === 'source') continue;
    const locked = !g.unlocked.tool.includes(k);
    const src = locked ? lockText('tool', k) : '';
    if (locked && !src) continue;
    const have = invCount(g, 'tool', k);
    const price = priceOf('tool', k);
    row(
      (c, s) => drawTool(c, { k, dir: 1, m: 'undine' }, 0, 0, s),
      TOOLS[k].name,
      [`${have === Infinity ? 'ただで何個でも置ける' : have ? `手持ち ${have}` : price ? `1つ ${fmtSilver(price)}` : k === 'skylight' ? '星のレンズ 4つと金箔 4つで作る' : 'ただ'}。${TOOL_TEXT[k] ?? ''}`, locked ? src : ''],
      locked,
    );
  }
  out.push(p('muted', `付与剤：${agentCount(g)}。手持ち ${g.agent} と、倉庫のエーテル液 8 ごとに1つ`));
  ui.openModal('店', out);
}

// ---- 記録（増えると嬉しい数だけ） ----
function fmtTime(ticks) {
  const s = Math.floor(ticks / TICKS_PER_SEC);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}時間 ${m}分` : `${m}分 ${s % 60}秒`;
}
export function recordsWindow(ui) {
  const { g } = ui;
  const w = g.world;
  const out = [];
  const line = (name, value) => {
    const d = el('div', 'set');
    d.append(el('b', '', name), el('span', '', value));
    out.push(d);
  };
  line('遊んだ時間', fmtTime(g.rec.ticks));
  line('済んだ研究', fmtCount(g.rec.research));
  line('売った銀の合計', fmtSilver(w.stats.earned));
  line('1分の売上の最高', fmtSilverRate(g.rec.bestRate));
  if (w.stats.launched) line('空へ上げた星の種', fmtCount(w.stats.launched));
  if (g.rec.bestLaunchHour) line('1時間に上げた星の種の最高', fmtCount(g.rec.bestLaunchHour));
  if (g.rec.clearAt !== undefined) line('最後の研究が済んだ時', fmtTime(g.rec.clearAt));
  for (const c of CHAPTERS) {
    const t = g.rec.laps[c.n];
    if (t !== undefined) line(`${c.n}章に入った時`, fmtTime(t));
  }
  const made = Object.entries(w.stats.made).filter(([id, n]) => n > 0 && ITEMS[id]);
  if (made.length) {
    out.push(el('h3', '', '作った物'));
    const box = el('div', 'res-line wrap');
    for (const [id, n] of made.sort((a, b) => b[1] - a[1])) {
      const liquid = ITEMS[id].phase !== 'solid' && ITEMS[id].phase !== 'powder';
      box.append(needChip(id, fmtCount(liquid ? n / 8 : n)));
    }
    out.push(box);
  }
  ui.openModal('記録', out);
}

// ---- 研究日誌（章の始め） ----
export function journalWindow(ui, n) {
  const c = CHAPTERS.find((c) => c.n === n);
  if (!c) return;
  const out = [];
  const box = el('div', 'journal');
  for (const l of c.journal) box.append(p('', l));
  out.push(box);
  const chips = unlockChips(c.start);
  if (chips.length) {
    const d = el('div', 'res-line');
    d.append(el('span', 'muted', '開いた物：'), ...chips);
    out.push(d);
  }
  const go = el('button', 'btn', '研究帳を見る');
  go.addEventListener('click', () => researchBook(ui));
  out.push(go);
  ui.openModal(`研究日誌　${c.n}章 ${c.name}`, out);
}

// ---- 最後の場面：星の種が空へ昇り、新しい星が灯る ----
const END_TEXT = [
  '星の種が天窓を抜けて、夜空へ昇っていった。',
  'しばらくして、空に新しい星が灯った。5つの系統を合わせた、この工房の星だ。',
];
// 夜空の決まった星（毎回同じ並び）
const hash = (n) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};
const SKY_STARS = Array.from({ length: 56 }, (_, k) => [hash(k + 1), hash(k + 101) * 0.7, 0.6 + hash(k + 201)]);
function drawEnding(c, W, H, k, t) {
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#070b24');
  sky.addColorStop(0.7, '#1c1850');
  sky.addColorStop(1, '#3a2a62');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  for (const [x, y, r] of SKY_STARS) {
    c.globalAlpha = 0.45 + 0.35 * Math.sin(t * 2 + x * 40);
    c.fillStyle = '#dfe6ff';
    c.fillRect(x * W, y * H, r * 1.6, r * 1.6);
  }
  c.globalAlpha = 1;
  // 工房：岩の丘と、上に天窓のある建物
  const base = H * 0.82;
  c.fillStyle = '#120f22';
  c.beginPath();
  c.moveTo(0, H);
  c.lineTo(0, base + 10);
  c.quadraticCurveTo(W * 0.25, base - 6, W * 0.42, base);
  c.lineTo(W * 0.42, base - H * 0.2);
  c.lineTo(W * 0.5, base - H * 0.27);
  c.lineTo(W * 0.58, base - H * 0.2);
  c.lineTo(W * 0.58, base);
  c.quadraticCurveTo(W * 0.78, base - 8, W, base + 6);
  c.lineTo(W, H);
  c.closePath();
  c.fill();
  // 窓の明かり
  c.fillStyle = '#f2cf4e';
  for (const [x, y] of [[0.45, 0.1], [0.53, 0.1], [0.45, 0.04], [0.53, 0.04]]) c.fillRect(W * x, base - H * y - 6, 6, 6);
  // 天窓
  const sx = W * 0.5;
  const sy = base - H * 0.27;
  c.fillStyle = '#9b6ef0';
  c.fillRect(sx - 7, sy - 3, 14, 5);
  // 昇る星（k：0→1）と、尾
  const e = 1 - (1 - Math.min(1, k)) ** 3;
  const y = sy - e * (sy - H * 0.18);
  const tail = c.createLinearGradient(sx, sy, sx, y);
  tail.addColorStop(0, 'rgba(155,110,240,0)');
  tail.addColorStop(1, 'rgba(201,180,255,0.7)');
  c.strokeStyle = tail;
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(sx, sy);
  c.lineTo(sx, y);
  c.stroke();
  const glow = 14 + (k >= 1 ? 6 * Math.sin(t * 3) : 0) + e * 18;
  const gr = c.createRadialGradient(sx, y, 1, sx, y, glow * 2);
  gr.addColorStop(0, 'rgba(255,248,220,0.95)');
  gr.addColorStop(0.3, 'rgba(242,207,78,0.5)');
  gr.addColorStop(1, 'rgba(155,110,240,0)');
  c.fillStyle = gr;
  c.beginPath();
  c.arc(sx, y, glow * 2, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#fff6d0';
  star(c, sx, y, 6 + e * 8);
  // 図譜に貼った絵：紙の縁・インクの枠・四隅の留め紙
  c.lineWidth = 12;
  c.strokeStyle = '#ecdfc1';
  c.strokeRect(6, 6, W - 12, H - 12);
  c.lineWidth = 1.5;
  c.strokeStyle = '#4a3420';
  c.strokeRect(12.5, 12.5, W - 25, H - 25);
  c.fillStyle = '#c8b48c';
  for (const [x, y, dx, dy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]]) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + dx * 34, y);
    c.lineTo(x, y + dy * 34);
    c.closePath();
    c.fill();
  }
}
export function endingWindow(ui) {
  const { g } = ui;
  const out = [];
  const W = 560;
  const H = 260;
  const cv = document.createElement('canvas');
  const dpr = window.devicePixelRatio || 1;
  cv.width = W * dpr;
  cv.height = H * dpr;
  cv.className = 'ending-scene';
  const c = cv.getContext('2d');
  c.scale(dpr, dpr);
  const t0 = performance.now();
  const tick = (now) => {
    if (!cv.isConnected && now - t0 > 100) return;
    const t = (now - t0) / 1000;
    drawEnding(c, W, H, t / 2.4, t);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  out.push(cv);
  const box = el('div', 'journal');
  for (const l of END_TEXT) box.append(p('', l));
  out.push(box);
  const rec = el('div', 'end-recs');
  for (const [name, v] of [
    ['かかった時間', fmtTime(g.rec.clearAt ?? g.rec.ticks)],
    ['済んだ研究', `${g.rec.research}`],
    ['売った銀', fmtSilver(g.world.stats.earned)],
  ]) {
    const d = el('div', 'end-rec');
    d.append(el('span', 'muted', name), el('b', '', v));
    rec.append(d);
  }
  out.push(rec);
  out.push(p('muted', '工房はこのまま続く。星の種を上げ続けると、1時間に上げた数が記録に残る'));
  const back = el('button', 'btn', '工房に戻る');
  back.addEventListener('click', () => ui.closeModal());
  out.push(back);
  ui.openModal('新しい星', out);
}

// ---- 区画を開く ----
// 区画の品物をためるこつ（用語集の「品物をためる」と同じ）
const STORE_HINT = '倉庫は何でも受け取るので、合わせる前の材料まで入ってしまう。布・板・レンズだけをためるには、図面マスの出口の下に倉庫を置く。図面マスの出口は決めた物だけを出す';
export function sectionWindow(ui, sx, sy) {
  const { g } = ui;
  const st = sectionState(g, sx, sy);
  const cost = sectionCost(sx, sy);
  const out = [];
  out.push(p('', `16×8 マスの区画。開くと岩が無くなり、物を置けるようになる`));
  const price = el('div', 'res-line');
  price.append(el('b', '', `値段：${fmtSilver(cost.coins)}`));
  for (const [id, n] of Object.entries(cost.items)) price.append(needChip(id, `${n}`));
  out.push(price);
  if (st === 'buy') {
    const b = el('button', 'btn gold', `${fmtSilver(cost.coins)}で開く`);
    b.addEventListener('click', () => {
      if (buySection(g, sx, sy)) ui.onBuySection(sx, sy);
      ui.closeModal();
    });
    out.push(b);
  } else if (st === 'poor') {
    out.push(p('ng', `足りない：${shortOf(g, cost, true).join('・')}`));
    if (Object.entries(cost.items).some(([id, n]) => matCount(g, id) < n)) out.push(p('muted', STORE_HINT));
  } else if (st === 'later') out.push(p('muted', '上の段の区画は 4章から開ける'));
  else if (st === 'far') out.push(p('muted', '開いた区画の隣だけ開ける'));
  ui.openModal('区画を開く', out);
}
