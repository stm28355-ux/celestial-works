// 画面：本編（研究・店・区画・日誌）と、試し場（?trial：何でも無限に置いて仕掛けの手触りを見る）。
// ?test=ch2 などで、その章の始めから遊べる（保存は本編と別）。
import { AE, AETHER_COST, ALCH, ATTRS, FLUID_FULL, ITEMS, TOOLS } from '../core/data.js';
import {
  agentCount,
  createGame,
  currentResearch,
  gameStep,
  invCount,
  loadGame,
  matCount,
  placeAt,
  placeCheck,
  removeAt,
  saveGame,
  sectionOf,
  sectionState,
  subsidyReady,
  takeSubsidy,
  unlockedList,
} from '../core/game.js';
import { RESEARCH, SEC_COLS, SEC_H, SEC_ROWS, SEC_W, SKYLIGHT_COST, START_COINS, TOOL_PRICE, sectionCost } from '../core/progress.js';
import { SAMPLES } from '../core/samples.js';
import { step } from '../core/sim.js';
import { createWorld, fromLayout, idx, makeTool } from '../core/world.js';
import { VERSION } from '../version.js';
import { endingWindow, journalWindow, needChip, recordsWindow, researchBook, sectionWindow, shopWindow, tabRow } from './book.js';
import { el, slotCanvas } from './dom.js';
import { drawGhost, ghostHover, ghostMoveEnd, ghostMoveTo, ghostMoving, goalTick, initGoal, noteDrop } from './goal.js';
import { drawBlueprint, drawBoard, drawDesignDesk, drawMachine, drawReagent, drawTool, paperArt, rockArt as drawRock, stateBadge, toolState } from './draw.js';
import { cellLines, designWindow, dropBlueprint, handLines } from './design.js';
import { BP_MAX, perMinute } from '../core/blueprint.js';
import { fmtAether, fmtAmount, fmtDelta, fmtRate, fmtSilver, fmtSilverRate, fmtSpeed, shortOf, fmtCount } from './format.js';
import { RECIPES } from '../core/data.js';
import { ALCH_TEXT, ITEM_TEXT, PHASE_NAME, PHASE_NOTE, STATE_TEXT, TERMS, TOOL_TEXT } from './glossary.js';
import { PALETTE, drawIcon, drawMark, line, roundRect, star } from './icons.js';
import { drawItem } from './items.js';
import { loadSettings, saveSettings } from './settings.js';
import { initAudio, setVolume, sfx } from './sound.js';

// ②で決めた：刻みは 8/秒（D1）、1マス 24px で大きさは変えない（D4、ホイールは持ち替えに）
const TICK_RATE = 8;
const CELL = 36; // ⑤：見やすいよう 24 の 1.5 倍
const TRIAL_W = 40;
const TRIAL_H = 22;
const SPEEDS = [1, 2, 4];
const OVERLAYS = ['none', 'aether', 'amount', 'attr'];
const OVERLAY_NAME = { none: 'ふつう', aether: 'エーテル', amount: '量', attr: '属性' };

// 手持ちのタブ（試し場は何でも無限に置ける）
const TABS = {
  alch: { name: '錬金素材', list: ['undine', 'salamander', 'scale', 'dryad', 'gnome', 'slime', 'hermes', 'sylph', 'pegasus', 'stone'] },
  tool: { name: '道具', list: ['wall', 'feeder', 'sell', 'grate', 'store', 'slope', 'source'] }, // 研究机は本編から
  item: { name: '素材', list: Object.keys(ITEMS) },
};
const FEED_LIST = ['undine', 'salamander', 'scale', 'dryad', 'gnome', 'slime', 'hermes', 'sylph', 'pegasus', 'lead', 'stone'];

const params = new URLSearchParams(location.search);
const TRIAL = params.has('trial') || params.has('sample');
const TEST_CH = (() => {
  const m = /^(?:ch)?([1-6])$/.exec(params.get('test') ?? '');
  return m ? Number(m[1]) : 0;
})();
const SAVE_KEY = TEST_CH ? `celestial-works-test-ch${TEST_CH}` : 'celestial-works-save';
const SAVE_EVERY_MS = 10000;
// 置けない理由（本編）
const WHY = {
  rock: 'まだ開いていない区画',
  full: 'ふさがっている',
  coins: '銀が足りない',
  agent: '付与剤が無い',
  enchant: '付与は 2章から',
  locked: 'まだ開いていない',
  noAether: '付与できない。素で落とすか、仕入れ口から入れる',
  paper: '紙が足りない',
  leaf: '金箔が足りない',
  lens: '星のレンズが足りない',
  sky: '天窓は、いちばん上の段にだけ置ける',
  rune: '刻印は 5章の金箔の研究から',
};

// 手持ちの並び：試し場は何でも、本編は開いた物だけ
function tabList(tab) {
  if (TRIAL) return TABS[tab]?.list ?? [];
  if (tab === 'item') return [];
  if (tab === 'bp') return state.g.flags.blueprint ? Object.keys(state.g.bps) : [];
  return unlockedList(state.g, tab);
}
function feedList() {
  return TRIAL ? FEED_LIST : unlockedList(state.g, 'alch');
}

const settings = loadSettings();
setVolume(settings.volume, settings.mute);

const state = {
  world: null,
  cs: CELL,
  ox: 0,
  oy: 0,
  paused: false,
  speed: 1,
  acc: 0,
  alpha: 1,
  tab: 'alch',
  hand: null, // { kind, id, dir }
  feedM: 'undine',
  hover: null,
  overlay: 'none',
  floats: [],
  launches: [], // 天窓から昇る星 { x, y, t0 }
  pendingEnd: 0, // 最後の研究が済んだ時（星が昇ってから最後の場面を開く）
  rate: [],
  popup: null,
  drag: null,
  pan: null,
  keys: new Set(),
  g: null, // 本編の進み（試し場では null）
  alchMode: 'raw', // 本編で錬金素材を「素で落とす」「付与して置く」「刻印して置く」のどれか
  rune: 'gold', // 刻印の属性
  toasts: [],
  lastSave: 0,
};

// ---- 工房 ----
function trialWorld(sample) {
  const w = createWorld(TRIAL_W, TRIAL_H, { coins: 500 });
  for (let x = 0; x < w.W; x++) w.f[idx(w, x, w.H - 1)] = { t: 'wall' };
  for (let y = 0; y < w.H; y++) {
    w.f[idx(w, 0, y)] = { t: 'wall' };
    w.f[idx(w, w.W - 1, y)] = { t: 'wall' };
  }
  if (sample) {
    const s = fromLayout(sample.layout);
    sample.setup?.(s);
    const dy = w.H - s.H;
    for (let y = 0; y < s.H; y++) {
      for (let x = 0; x < s.W; x++) {
        const i = idx(w, x, y + dy);
        w.f[i] = s.f[idx(s, x, y)];
        w.c[i] = s.c[idx(s, x, y)];
      }
    }
  }
  for (const f of w.f) if (f?.k === 'store') f.endless = true;
  return w;
}

function setWorld(w) {
  state.world = w;
  state.rate = [];
  state.floats = [];
  fitView();
}

// ---- 画面の部品 ----
const $ = (s) => document.querySelector(s);
const canvas = $('#board');
const ctx = canvas.getContext('2d');
const stage = $('#stage');

let lastSh = 0;
function resize() {
  const r = stage.getBoundingClientRect();
  // 盤は床（下）が大事なので、画面の高さが変わっても下の端を同じ所に保つ
  if (lastSh && r.height !== lastSh) state.oy += r.height - lastSh;
  lastSh = r.height;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  canvas.style.width = `${r.width}px`;
  canvas.style.height = `${r.height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  clampView();
}

function stageSize() {
  const r = stage.getBoundingClientRect();
  return { sw: r.width, sh: r.height };
}

// 工房（開いた区画。試し場は盤全体）のマスの範囲
function workshopBox() {
  const w = state.world;
  if (TRIAL || !state.g) return { x0: 0, y0: 0, x1: w.W - 1, y1: w.H - 1 };
  const b = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
  for (let sy = 0; sy < SEC_ROWS; sy++)
    for (let sx = 0; sx < SEC_COLS; sx++) {
      if (sectionState(state.g, sx, sy) !== 'open') continue;
      b.x0 = Math.min(b.x0, sx * SEC_W);
      b.y0 = Math.min(b.y0, sy * SEC_H);
      b.x1 = Math.max(b.x1, (sx + 1) * SEC_W - 1);
      b.y1 = Math.max(b.y1, (sy + 1) * SEC_H - 1);
    }
  return b.x1 < 0 ? { x0: 0, y0: 0, x1: w.W - 1, y1: w.H - 1 } : b;
}

// マスの範囲を画面に入れる：入りきるなら真ん中に、入りきらないなら左下（床）を合わせる。
// onlyIfHidden のときは、もう全部見えていれば動かさない
function showBox(b, onlyIfHidden = false) {
  const { sw, sh } = stageSize();
  const cs = state.cs;
  const m = 24;
  if (onlyIfHidden) {
    const inX = state.ox + b.x0 * cs >= m && state.ox + (b.x1 + 1) * cs <= sw - m;
    const inY = state.oy + b.y0 * cs >= m && state.oy + (b.y1 + 1) * cs <= sh - m;
    if (inX && inY) return;
  }
  const bw = (b.x1 - b.x0 + 1) * cs;
  const bh = (b.y1 - b.y0 + 1) * cs;
  state.ox = bw + 2 * m <= sw ? Math.round(sw / 2 - b.x0 * cs - bw / 2) : m - b.x0 * cs;
  state.oy = bh + 2 * m <= sh ? Math.round(sh / 2 - b.y0 * cs - bh / 2) : sh - m - (b.y1 + 1) * cs;
  clampView();
}

// 工房を画面の真ん中に（始め・読み込み・H）
function fitView() {
  if (!state.world) return;
  showBox(workshopBox());
}

// 盤の端は画面の真ん中まで動かせる（端の工房も真ん中で見られる）
function clampView() {
  const w = state.world;
  if (!w) return;
  const { sw, sh } = stageSize();
  const bw = w.W * state.cs;
  const bh = w.H * state.cs;
  if (TRIAL && bw <= sw && bh <= sh) {
    state.ox = Math.round((sw - bw) / 2);
    state.oy = Math.round((sh - bh) / 2);
    return;
  }
  state.ox = Math.min(Math.round(sw / 2), Math.max(Math.round(sw / 2 - bw), state.ox));
  state.oy = Math.min(Math.round(sh / 2), Math.max(Math.round(sh / 2 - bh), state.oy));
}

function cellAt(px, py) {
  const x = Math.floor((px - state.ox) / state.cs);
  const y = Math.floor((py - state.oy) / state.cs);
  const w = state.world;
  if (x < 0 || y < 0 || x >= w.W || y >= w.H) return null;
  return { x, y };
}

// ---- 置く・外す ----
const solidLike = (c) => !!c && (!!c.re || ITEMS[c.id]?.phase === 'solid' || ITEMS[c.id]?.phase === 'powder');
const hasDir = (hand) => !!hand && ((hand.kind === 'alch' && (ALCH[hand.id].dir || ALCH[hand.id].fixDir)) || (hand.kind === 'tool' && (hand.id === 'slope' || (hand.id === 'feeder' && ALCH[state.feedM].dir))));

// 本編で game.js に渡す手の物
function gameHand(hand) {
  return { kind: hand.kind, id: hand.id, dir: hand.dir, mode: hand.kind === 'alch' ? state.alchMode : undefined, rune: state.rune, feedM: state.feedM, out: hand.out };
}

function canPlace(x, y, hand = state.hand) {
  if (!hand) return false;
  if (!TRIAL) return placeCheck(state.g, x, y, gameHand(hand)).ok;
  const w = state.world;
  const i = idx(w, x, y);
  if (hand.kind === 'item') {
    const ph = ITEMS[hand.id].phase;
    const f = w.f[i];
    if (f && !(f.t === 'tool' && f.k === 'grate' && ph !== 'solid' && ph !== 'powder')) return false;
    return !w.c[i] || (w.c[i].id === hand.id && w.c[i].amt !== undefined);
  }
  if (w.f[i]) return false;
  if (solidLike(w.c[i])) return false;
  return true;
}

function place(x, y) {
  const w = state.world;
  const i = idx(w, x, y);
  const h = state.hand;
  if (!TRIAL) {
    const r = placeAt(state.g, x, y, gameHand(h));
    if (r.ok && r.coins) addFloat(i, fmtDelta(-r.coins), '#ff9a9a'); // その場で買った
    if (r.ok && h.kind === 'alch' && state.alchMode === 'raw') noteDrop(h.id);
    if (r.ok && (h.kind === 'alch' ? state.alchMode !== 'raw' : h.kind === 'bp' || h.id !== 'wall')) state.slotsDirty = true; // 手持ちの数が変わった
    return;
  }
  if (h.kind === 'item') {
    const ph = ITEMS[h.id].phase;
    if (ph === 'solid' || ph === 'powder') w.c[i] = { id: h.id };
    else w.c[i] = { id: h.id, amt: h.id === 'aether' ? AE * FLUID_FULL : FLUID_FULL };
    return;
  }
  if (h.kind === 'alch') {
    w.f[i] = { t: 'alc', m: h.id, mode: 'aether', rune: null, dir: h.dir };
    w.c[i] = null;
    return;
  }
  const extra = h.id === 'feeder' ? { m: state.feedM, dir: h.dir } : { dir: h.dir };
  const t = makeTool(h.id, extra);
  if (h.id === 'store') t.endless = true;
  w.f[i] = t;
  if (h.id !== 'grate') w.c[i] = null;
}

function remove(x, y) {
  if (!TRIAL) {
    const r = removeAt(state.g, x, y);
    if (!r.ok && r.why === 'stock' && !state.popup) storeRemovePopup({ x, y });
    if (r.ok && r.what === 'fixture') state.slotsDirty = true;
    return r.ok;
  }
  const w = state.world;
  const i = idx(w, x, y);
  if (w.f[i]) {
    w.f[i] = null;
    return true;
  }
  if (w.c[i]) {
    w.c[i] = null;
    return true;
  }
  return false;
}

function applyAt(x, y, button, first) {
  if (button === 2) {
    if (remove(x, y)) sfx.remove();
    return;
  }
  if (!state.hand) return;
  if (canPlace(x, y)) {
    place(x, y);
    sfx.place();
  } else if (first) {
    sfx.deny();
    state.denyAt = { x, y, t: performance.now() };
    if (!TRIAL) {
      const why = placeCheck(state.g, x, y, gameHand(state.hand)).why;
      if (why && why !== 'full') toast(WHY[why], 'ng');
    }
  }
}

// ---- 図面の机：盤の上を囲む ----
function toggleFraming() {
  state.framing = state.framing ? null : { a: null, b: null };
  state.hand = null;
  if (state.framing) state.tab = 'bp';
  sfx.place();
  renderSlots();
  updateSide(true);
}
// 枠は BP_MAX×BP_MAX まで（引っぱった先を縮める）
function clampFrame(a, c) {
  const lim = (v, o) => Math.max(o - BP_MAX + 1, Math.min(o + BP_MAX - 1, v));
  return { x: lim(c.x, a.x), y: lim(c.y, a.y) };
}
function openDesign(rect, preset = []) {
  initAudio();
  sfx.open();
  designWindow(ui, rect, preset);
}
function drawFrame(time) {
  const fr = state.framing;
  const a = fr.a ?? state.hover;
  const b = fr.a ? fr.b : state.hover;
  if (!a || !b) return;
  const cs = state.cs;
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const w = Math.abs(a.x - b.x) + 1;
  const h = Math.abs(a.y - b.y) + 1;
  const px = state.ox + x0 * cs;
  const py = state.oy + y0 * cs;
  ctx.save();
  ctx.fillStyle = 'rgba(31,79,143,0.25)';
  ctx.fillRect(px, py, w * cs, h * cs);
  ctx.strokeStyle = '#1f4f8f';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.lineDashOffset = -((time * 12) % 10);
  ctx.strokeRect(px + 1, py + 1, w * cs - 2, h * cs - 2);
  ctx.setLineDash([]);
  if (fr.a) {
    ctx.font = `bold ${Math.max(12, Math.round(cs * 0.45))}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(246,238,218,0.95)';
    ctx.strokeText(`${w}×${h}`, px + 2, py - 2);
    ctx.fillStyle = '#1f4f8f';
    ctx.fillText(`${w}×${h}`, px + 2, py - 2);
  }
  ctx.restore();
}

function lineCells(a, b) {
  const out = [];
  let { x, y } = a;
  const dx = Math.abs(b.x - x);
  const dy = -Math.abs(b.y - y);
  const sx = x < b.x ? 1 : -1;
  const sy = y < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push({ x, y });
    if (x === b.x && y === b.y) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return out;
}

// ---- 入力 ----
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  closePopup();
  canvas.setPointerCapture(e.pointerId);
  const r = canvas.getBoundingClientRect();
  const px = e.clientX - r.left;
  const py = e.clientY - r.top;
  if (e.button === 1) {
    state.pan = { px, py, ox: state.ox, oy: state.oy };
    e.preventDefault();
    return;
  }
  const cell = cellAt(px, py);
  if (!cell) return;
  if (ghostMoving()) {
    ghostMoveTo(cell);
    ghostMoveEnd(e.button === 0);
    return;
  }
  if (state.framing) {
    if (e.button === 2) toggleFraming();
    else if (e.button === 0) state.framing = { a: cell, b: cell };
    return;
  }
  const f = state.world.f[idx(state.world, cell.x, cell.y)];
  // 閉じた区画をクリックすると、開く窓
  if (!TRIAL && e.button === 0 && f?.rock) {
    const [sx, sy] = sectionOf(cell.x, cell.y);
    sectionWindow(ui, sx, sy);
    return;
  }
  if (e.button === 0 && f && f.t === 'tool' && (f.k === 'store' || f.k === 'feeder')) {
    state.drag = { button: 0, last: cell, popup: cell, moved: false };
    return;
  }
  state.drag = { button: e.button, last: cell, moved: false };
  applyAt(cell.x, cell.y, e.button, true);
});
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  const px = e.clientX - r.left;
  const py = e.clientY - r.top;
  if (state.pan) {
    state.ox = state.pan.ox + (px - state.pan.px);
    state.oy = state.pan.oy + (py - state.pan.py);
    clampView();
    return;
  }
  const cell = cellAt(px, py);
  state.hover = cell;
  if (ghostMoving()) ghostMoveTo(cell);
  if (state.framing?.a && cell) state.framing.b = clampFrame(state.framing.a, cell);
  if (state.drag && cell && (cell.x !== state.drag.last.x || cell.y !== state.drag.last.y)) {
    state.drag.moved = true;
    if (!state.drag.popup) for (const c of lineCells(state.drag.last, cell).slice(1)) applyAt(c.x, c.y, state.drag.button, false);
    state.drag.last = cell;
  }
});
canvas.addEventListener('pointerup', (e) => {
  if (state.framing?.a) {
    const { a, b } = state.framing;
    state.framing = { a: null, b: null };
    openDesign({ x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) });
  }
  if (state.drag?.popup && !state.drag.moved) openPopup(state.drag.popup);
  state.drag = null;
  state.pan = null;
  canvas.releasePointerCapture(e.pointerId);
});
canvas.addEventListener('pointerleave', () => {
  state.hover = null;
});
// ホイール：今のタブの中で、手に持つ物を前後に持ち替える（1〜9 と同じ並び）
let wheelAcc = 0;
function onWheel(e) {
  e.preventDefault();
  if (!$('#modal').hidden) return;
  wheelAcc += e.deltaY;
  if (Math.abs(wheelAcc) < 40) return; // タッチパッドの細かい回しをまとめる
  const step = wheelAcc > 0 ? 1 : -1;
  wheelAcc = 0;
  cycleHand(step);
}
function cycleHand(step) {
  const list = tabList(state.tab);
  if (!list.length) return;
  const h = state.hand;
  let k = h && h.kind === state.tab ? list.indexOf(h.id) + step : step > 0 ? 0 : list.length - 1;
  k = (k + list.length) % list.length;
  selectHand({ kind: state.tab, id: list[k] });
  sfx.place();
}
canvas.addEventListener('wheel', onWheel, { passive: false });
$('#hand').addEventListener('wheel', onWheel, { passive: false });

// ---- 手持ちの窓を動かす（⑤：錬金素材と道具が盤から遠かった）。置いた所は覚えておく ----
const HAND_POS_KEY = 'celestial-works-hand-pos';
function placeHand(pos) {
  const hand = $('#hand');
  if (!pos) {
    hand.style.left = '';
    hand.style.top = '';
    hand.style.bottom = '';
  } else {
    const r = hand.getBoundingClientRect();
    const x = Math.max(0, Math.min(window.innerWidth - r.width, pos.x));
    const y = Math.max(48, Math.min(window.innerHeight - r.height, pos.y));
    hand.style.left = `${x}px`;
    hand.style.top = `${y}px`;
    hand.style.bottom = 'auto';
  }
  // 上の方に置いたら、落とす素の列は手持ちの下に出す
  hand.classList.toggle('low-room', hand.getBoundingClientRect().top < 140);
}
function savedHandPos() {
  try {
    return JSON.parse(localStorage.getItem(HAND_POS_KEY) ?? 'null');
  } catch {
    return null;
  }
}
{
  const grip = $('#hand-grip');
  let drag = null;
  grip.addEventListener('pointerdown', (e) => {
    const r = $('#hand').getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    grip.setPointerCapture(e.pointerId);
    $('#hand').classList.add('drag');
    e.preventDefault();
  });
  grip.addEventListener('pointermove', (e) => {
    if (drag) placeHand({ x: e.clientX - drag.dx, y: e.clientY - drag.dy });
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    $('#hand').classList.remove('drag');
    const r = $('#hand').getBoundingClientRect();
    localStorage.setItem(HAND_POS_KEY, JSON.stringify({ x: r.left, y: r.top }));
  };
  grip.addEventListener('pointerup', end);
  grip.addEventListener('pointercancel', end);
  grip.addEventListener('dblclick', () => {
    localStorage.removeItem(HAND_POS_KEY);
    placeHand(null);
  });
  window.addEventListener('resize', () => placeHand(savedHandPos()));
  requestAnimationFrame(() => placeHand(savedHandPos()));
}

window.addEventListener('keydown', (e) => {
  const k = e.key;
  if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+R などはブラウザに任せる
  if (k === 'Escape') {
    if (!$('#modal').hidden) closeModal();
    else if (ghostMoving()) ghostMoveEnd(false);
    else if (state.popup) closePopup();
    else if (state.framing) toggleFraming();
    else selectHand(null);
    return;
  }
  if (!$('#modal').hidden || e.target instanceof HTMLInputElement) return;
  initAudio();
  if (k === ' ') {
    e.preventDefault();
    togglePause();
  } else if (k === '.') stepOnce();
  else if (k === 'f' || k === 'F') cycleSpeed();
  else if (k === 'v' || k === 'V') cycleOverlay();
  else if (k === 'r' || k === 'R') rotate();
  else if (k === 'h' || k === 'H' || k === 'Home') fitView();
  else if ((k === 'e' || k === 'E') && !TRIAL) toggleAlchMode();
  else if (/^[1-9]$/.test(k)) {
    const id = tabList(state.tab)[Number(k) - 1];
    if (id) selectHand({ kind: state.tab, id });
  } else if (['w', 'a', 's', 'd', 'W', 'A', 'S', 'D', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) {
    state.keys.add(k.toLowerCase());
    e.preventDefault();
  }
});
window.addEventListener('keyup', (e) => state.keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => state.keys.clear());

function rotate() {
  const w = state.world;
  if (state.hover) {
    const f = w.f[idx(w, state.hover.x, state.hover.y)];
    const dirOK = f && ((f.t === 'alc' && (ALCH[f.m].dir || ALCH[f.m].fixDir)) || (f.t === 'tool' && (f.k === 'slope' || (f.k === 'feeder' && ALCH[f.m].dir))));
    if (dirOK && !(state.hand && hasDir(state.hand))) {
      f.dir = -f.dir;
      sfx.place();
      return;
    }
  }
  if (state.hand && hasDir(state.hand)) {
    state.hand.dir = -state.hand.dir;
    renderSlots();
    updateSide(true);
  }
}

// ---- 時間 ----
function togglePause() {
  state.paused = !state.paused;
  if (state.paused) {
    // 動いていた物をマスの上で止める（間に描かない）
    state.alpha = 1;
    state.acc = 0;
  }
  renderTime();
}
function stepOnce() {
  state.paused = true;
  doTick();
  state.alpha = 1;
  renderTime();
}
function cycleSpeed() {
  state.speed = SPEEDS[(SPEEDS.indexOf(state.speed) + 1) % SPEEDS.length];
  renderTime();
}
function cycleOverlay() {
  state.overlay = OVERLAYS[(OVERLAYS.indexOf(state.overlay) + 1) % OVERLAYS.length];
  renderTime();
}

function doTick() {
  const w = state.world;
  for (let i = 0; i < w.c.length; i++) {
    const c = w.c[i];
    if (c && solidLike(c)) c.pi = i;
  }
  const beat = w.tick % w.beatLen === 0;
  const events = TRIAL ? step(w) : gameStep(state.g);
  for (const ev of events) {
    if (ev.t === 'sell') {
      sfx.sell();
      if (ev.i !== undefined) addFloat(ev.i, fmtDelta(ev.coins), '#f2cf4e');
    } else if (ev.t === 'desk') {
      if (TRIAL) sfx.research();
      else {
        sfx.desk();
        if (ev.i !== undefined) addFloat(ev.i, '＋1', '#c9b4ff');
      }
    } else if (ev.t === 'research') onResearch(ev.id);
    else if (ev.t === 'chapter') state.pendingJournal = ev.n;
    else if (ev.t === 'launch') {
      sfx.launch();
      state.launches.push({ x: ev.i % w.W, y: Math.floor(ev.i / w.W), t0: performance.now() });
      if (state.launches.length > 12) state.launches.shift();
    } else if (ev.t === 'end') state.pendingEnd = performance.now();
  }
  if (beat && settings.beatSound && w.f.some((f) => f?.t === 'alc' && f.wt === w.tick - 1)) sfx.beat();
  if (beat) {
    state.rate.push([w.tick, w.stats.earned]);
    while (state.rate.length > 2 && state.rate[0][0] < w.tick - 30 * TICK_RATE) state.rate.shift();
  }
}

function addFloat(i, text, color) {
  const w = state.world;
  state.floats.push({ x: i % w.W, y: Math.floor(i / w.W), text, color, t0: performance.now() });
  if (state.floats.length > 40) state.floats.shift();
}

// ---- 毎フレーム ----
let lastT = performance.now();
function frame(t) {
  const dt = Math.min(100, t - lastT);
  lastT = t;
  // 盤を動かす（WASD）
  const pan = (state.cs * 14 * dt) / 1000;
  if (state.keys.has('a') || state.keys.has('arrowleft')) state.ox += pan;
  if (state.keys.has('d') || state.keys.has('arrowright')) state.ox -= pan;
  if (state.keys.has('w') || state.keys.has('arrowup')) state.oy += pan;
  if (state.keys.has('s') || state.keys.has('arrowdown')) state.oy -= pan;
  if (state.keys.size) clampView();

  if (!state.paused) {
    const interval = 1000 / (TICK_RATE * state.speed);
    state.acc += dt;
    let n = 0;
    while (state.acc >= interval && n < 8) {
      doTick();
      state.acc -= interval;
      n++;
    }
    if (n === 8) state.acc = 0;
    state.alpha = Math.min(1, state.acc / interval);
  }
  render(t / 1000);
  updateTop();
  updateSide(false);
  renderToasts(t);
  if (state.slotsDirty) {
    state.slotsDirty = false;
    renderSlots();
  }
  if (!TRIAL) {
    goalTick(t);
    if (t - state.lastSave > SAVE_EVERY_MS) saveNow();
    if (state.pendingEnd && $('#modal').hidden && t - state.pendingEnd > 2600) {
      state.pendingEnd = 0;
      endingWindow(ui);
    }
    if (state.pendingJournal && $('#modal').hidden && t - (state.researchAt ?? 0) > 1600) {
      const n = state.pendingJournal;
      state.pendingJournal = 0;
      state.g.journal = 0;
      journalWindow(ui, n);
    }
  }
  requestAnimationFrame(frame);
}

function render(time) {
  const { sw, sh } = stageSize();
  const view = { cs: state.cs, ox: state.ox, oy: state.oy, sw, sh };
  drawBoard(ctx, state.world, view, {
    alpha: state.alpha,
    overlay: state.overlay,
    time,
  });
  const cs = state.cs;
  if (!TRIAL) {
    drawSections(sw, sh);
    drawGhost(ctx, view, time);
  }
  if (state.framing) drawFrame(time);
  // マウスの下と、置く物の影
  if (state.hover && !state.framing) {
    const { x, y } = state.hover;
    const px = state.ox + x * cs;
    const py = state.oy + y * cs;
    if (state.hand) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      drawHandArt(ctx, state.hand, px, py, cs);
      ctx.restore();
      if (!canPlace(x, y)) {
        ctx.fillStyle = 'rgba(255,70,70,0.35)';
        ctx.fillRect(px, py, cs, cs);
      }
    }
    ctx.strokeStyle = '#3b2a1a';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 1, py + 1, cs - 2, cs - 2);
    ctx.strokeStyle = 'rgba(255,250,235,0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 2.5, py + 2.5, cs - 5, cs - 5);
  }
  if (state.denyAt && performance.now() - state.denyAt.t < 300) {
    const { x, y } = state.denyAt;
    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = 3;
    ctx.strokeRect(state.ox + x * cs + 1, state.oy + y * cs + 1, cs - 2, cs - 2);
  }
  // 天窓から昇る星：光る星が尾を引いて、盤の上の外へ昇る
  const now = performance.now();
  state.launches = state.launches.filter((s) => now - s.t0 < 2400);
  for (const s of state.launches) {
    const k = (now - s.t0) / 2400;
    const px = state.ox + (s.x + 0.5) * cs;
    const y0 = state.oy + (s.y + 0.5) * cs;
    const py = y0 - (1 - (1 - k) ** 2) * (y0 + cs * 2);
    const tail = ctx.createLinearGradient(px, y0, px, py);
    tail.addColorStop(0, 'rgba(123,79,214,0)');
    tail.addColorStop(1, `rgba(150,105,235,${0.9 * (1 - k)})`);
    ctx.strokeStyle = tail;
    ctx.lineWidth = Math.max(2, cs * 0.18);
    ctx.beginPath();
    ctx.moveTo(px, y0);
    ctx.lineTo(px, py);
    ctx.stroke();
    const r = cs * (0.45 + 0.3 * Math.sin(k * Math.PI));
    const gr = ctx.createRadialGradient(px, py, 1, px, py, r * 2.2);
    gr.addColorStop(0, 'rgba(255,248,220,0.95)');
    gr.addColorStop(0.35, 'rgba(242,207,78,0.55)');
    gr.addColorStop(1, 'rgba(155,110,240,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(px, py, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6d0';
    star(ctx, px, py, r * 0.8);
  }
  // 売れた銀
  state.floats = state.floats.filter((f) => now - f.t0 < 900);
  ctx.font = `bold ${Math.max(12, Math.round(cs * 0.55))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  for (const f of state.floats) {
    const k = (now - f.t0) / 900;
    const px = state.ox + (f.x + 0.5) * cs;
    const py = state.oy + (f.y - 0.2 - k * 0.9) * cs;
    ctx.globalAlpha = 1 - k;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.strokeText(f.text, px, py);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, px, py);
  }
  ctx.globalAlpha = 1;
}

// 手持ちの物の絵（盤の影・札・右の欄で同じ絵）
function drawHandArt(c, hand, x, y, s, mode = state.alchMode) {
  if (hand.kind === 'alch' && !TRIAL && mode === 'raw') drawReagent(c, hand.id, x, y, s, hand.dir);
  else if (hand.kind === 'alch') drawMachine(c, { m: hand.id, dir: hand.dir, st: 'idle', mode: mode === 'rune' && !TRIAL ? 'rune' : 'aether', rune: state.rune }, x, y, s, 0);
  else if (hand.kind === 'tool') drawTool(c, hand.id === 'feeder' ? { k: 'feeder', m: state.feedM, dir: hand.dir } : { k: hand.id, dir: hand.dir }, x, y, s);
  else if (hand.kind === 'bp') drawBlueprint(c, state.g?.bps[hand.id], x, y, s);
  else if (hand.kind === 'item') {
    const ph = ITEMS[hand.id].phase;
    if (ph === 'liquid' || ph === 'gas' || ph === 'aether') drawItem(c, hand.id, x, y, s);
    else drawItem(c, hand.id, x, y, s);
  }
}

// ---- 上の帯 ----
function updateTop() {
  const w = state.world;
  $('#coins').textContent = fmtSilver(w.coins);
  const r = state.rate;
  let perMin = 0;
  if (r.length >= 2) {
    const [t0, e0] = r[0];
    const [t1, e1] = r[r.length - 1];
    if (t1 > t0) perMin = ((e1 - e0) / (t1 - t0)) * TICK_RATE * 60;
  }
  $('#rate').textContent = fmtSilverRate(perMin);
  if (!TRIAL) updateGameTop();
  const pips = $('#beat').children;
  const k = w.tick % w.beatLen;
  for (let n = 0; n < pips.length; n++) {
    pips[n].hidden = n >= w.beatLen;
    pips[n].classList.toggle('on', n === (k + w.beatLen - 1) % w.beatLen);
  }
}

function renderTime() {
  $('#btn-play').classList.toggle('paused', state.paused);
  $('#btn-play').title = state.paused ? '動かす（Space）' : '止める（Space）';
  for (const b of document.querySelectorAll('[data-speed]')) b.classList.toggle('on', Number(b.dataset.speed) === state.speed);
  $('#view-name').textContent = `見え方：${OVERLAY_NAME[state.overlay]}`;
  $('#btn-view').classList.toggle('on', state.overlay !== 'none');
}

// ---- 手持ち ----
function selectHand(h) {
  if (h && state.hand && state.hand.kind === h.kind && state.hand.id === h.id) h = null;
  state.framing = null;
  state.hand = h ? { ...h, dir: h.dir ?? 1 } : null;
  renderSlots();
  updateSide(true);
}

function nameOf(kind, id) {
  if (kind === 'alch') return ALCH[id].short;
  if (kind === 'tool') return TOOLS[id].name;
  if (kind === 'bp') return state.g?.bps[id]?.name ?? '図面';
  return ITEMS[id].name;
}

function renderSlots() {
  for (const b of document.querySelectorAll('#tabs button')) {
    b.classList.toggle('on', b.dataset.tab === state.tab);
    if (b.dataset.tab === 'bp') b.hidden = TRIAL || !state.g?.flags.blueprint;
  }
  renderModes();
  const box = $('#slots');
  box.replaceChildren();
  // 図面のタブの初めは図面の机（盤の上を囲んで図面を作る）
  if (state.tab === 'bp' && !TRIAL) {
    const b = document.createElement('button');
    b.className = 'slot desk-slot';
    b.classList.toggle('on', !!state.framing);
    b.append(slotCanvas(44, (g, s) => drawDesignDesk(g, 0, 0, s)));
    b.append(el('span', '', '図面の机'));
    b.title = '盤の上をドラッグで囲んで、図面を作る';
    b.addEventListener('click', () => {
      initAudio();
      toggleFraming();
    });
    box.append(b);
  }
  tabList(state.tab).forEach((id, n) => {
    const b = document.createElement('button');
    b.className = 'slot';
    const on = state.hand && state.hand.kind === state.tab && state.hand.id === id;
    b.classList.toggle('on', !!on);
    const hand = { kind: state.tab, id, dir: on ? state.hand.dir : 1 };
    b.append(slotCanvas(44, (g, s) => drawHandArt(g, hand, 0, 0, s)));
    const label = document.createElement('span');
    label.textContent = nameOf(state.tab, id);
    b.append(label);
    b.setAttribute('aria-label', nameOf(state.tab, id));
    b.dataset.act = `hand:${state.tab}:${id}`;
    if (!TRIAL) {
      const tag = slotTag(state.tab, id);
      if (tag) b.append(el('em', tag.cls, tag.text));
    }
    if (n < 9) {
      const key = document.createElement('i');
      key.textContent = String(n + 1);
      b.append(key);
    }
    b.addEventListener('click', () => {
      initAudio();
      selectHand({ kind: state.tab, id });
    });
    box.append(b);
    if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); // ホイールで持ち替えたとき見える所へ
  });
  // 仕入れ口を持っているときは、落とす素を選ぶ
  const sub = $('#sub');
  sub.replaceChildren();
  sub.hidden = !(state.hand && state.hand.kind === 'tool' && state.hand.id === 'feeder');
  if (!sub.hidden) {
    const t = document.createElement('b');
    t.textContent = '落とす素';
    sub.append(t);
    for (const m of feedList()) {
      const b = document.createElement('button');
      b.className = 'mini';
      b.classList.toggle('on', state.feedM === m);
      b.title = ALCH[m].name;
      b.append(slotCanvas(30, (g, s) => drawReagent(g, m, 0, 0, s, state.hand.dir)));
      b.addEventListener('click', () => {
        state.feedM = m;
        renderSlots();
        updateSide(true);
      });
      sub.append(b);
    }
  }
}

// ---- 右の欄 ----
let sideSig = '';
let sideT = 0;
function updateSide(force) {
  const now = performance.now();
  if (!force && now - sideT < 120) return;
  sideT = now;
  const w = state.world;
  const h = state.hover;
  const i = h ? idx(w, h.x, h.y) : -1;
  const c = h ? w.c[i] : null;
  const f = h ? w.f[i] : null;
  const near = h ? aroundAether(i) : null;
  const sig = JSON.stringify([h, c && { id: c.id, re: c.re, amt: c.amt }, f && { k: f.k, m: f.m, st: f.st, dir: f.dir, out: f.out, id: f.id, inb: f.inb, outb: f.outb }, near, state.hand, state.feedM, !!state.framing]);
  if (!force && sig === sideSig) return;
  sideSig = sig;
  const box = $('#under');
  box.replaceChildren();
  if (!h) {
    box.append(p('muted', 'マウスを盤に合わせると、そのマスの中身が出る'));
  } else {
    const gh = TRIAL ? null : ghostHover(h.x, h.y);
    if (gh) box.append(p('ghost-note', gh));
    if (f) box.append(fixtureCard(f, near));
    if (c) box.append(contentCard(c));
    if (!f && !c) box.append(p('muted', '空き'));
  }
  const hb = $('#handinfo');
  hb.replaceChildren();
  if (state.framing) hb.append(card((g, s) => drawDesignDesk(g, 0, 0, s), '図面の机', [`盤の上をドラッグで囲む。${BP_MAX}×${BP_MAX} まで`, '囲んだ仕掛けを測って、1マスの図面マスにする', '右か Esc でやめる']));
  else if (!state.hand) hb.append(p('muted', '下の手持ちから選ぶと、ここに説明が出る'));
  else hb.append(handCard(state.hand));
}

// 隣の水の量（つるが使う。8 で茎1つ）
function waterNear(h) {
  const w = state.world;
  let n = 0;
  for (const [dx, dy] of [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ]) {
    const x = h.x + dx;
    const y = h.y + dy;
    if (x < 0 || y < 0 || x >= w.W || y >= w.H) continue;
    const c = w.c[idx(w, x, y)];
    if (c?.id === 'water') n += c.amt;
  }
  return n;
}

// 隣のエーテル（1 単位で）。源の隣なら source: true
function aroundAether(i) {
  const w = state.world;
  const x = i % w.W;
  const y = Math.floor(i / w.W);
  let s = 0;
  let source = false;
  for (const [dx, dy] of [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ]) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w.W || ny >= w.H) continue;
    const c = w.c[idx(w, nx, ny)];
    if (c?.id === 'aether') s += c.amt;
    if (w.f[idx(w, nx, ny)]?.k === 'source') source = true;
  }
  return { units: s / AE, source };
}

// 隣のエーテルと、1回に使う量の札（源の隣なら源の絵）
function needLine(f, near) {
  const cost = AETHER_COST[f.m] ?? AETHER_COST.default;
  const d = document.createElement('div');
  d.className = 'need';
  if (near.source) {
    d.append(slotCanvas(18, (g, s) => drawTool(g, { k: 'source' }, 0, 0, s)));
    d.append(document.createTextNode(`源から使う　1回に ${cost}`));
    return d;
  }
  d.append(document.createTextNode(`隣のエーテル ${fmtAether(near.units)}/${cost}`));
  const bar = document.createElement('span');
  bar.className = f.st === 'starve' ? 'bar short' : 'bar'; // 赤はエーテル切れのときだけ（拍で使った直後は減って見える）
  const fill = document.createElement('i');
  fill.style.width = `${Math.min(100, (near.units / cost) * 100)}%`;
  bar.append(fill);
  d.append(bar);
  return d;
}

function p(cls, text) {
  const e = document.createElement('p');
  if (cls) e.className = cls;
  e.textContent = text;
  return e;
}

function card(drawFn, title, lines, chips = []) {
  const d = document.createElement('div');
  d.className = 'card';
  const head = document.createElement('div');
  head.className = 'head';
  head.append(slotCanvas(48, drawFn));
  const t = document.createElement('div');
  const b = document.createElement('b');
  b.textContent = title;
  t.append(b);
  for (const ch of chips) t.append(ch);
  head.append(t);
  d.append(head);
  for (const l of lines) if (l) d.append(typeof l === 'string' ? p('', l) : l);
  return d;
}

// 合わせ表（ゼリー）：左の2つを隣に並べると、右の1つになる。液体は 8 で1つ。まだ作っていない物も出す
function recipeBox() {
  const box = el('div', 'recipes');
  box.append(el('div', 'recipes-title', '合わせ表・液体は 8 で1つ'));
  const made = state.g?.world.stats.made ?? {};
  for (const [a, b, out] of RECIPES) {
    const row = el('div', 'recipe');
    for (const [k, id] of [a, '+', b, '=', out].entries()) {
      if (id === '+' || id === '=') {
        row.append(el('span', 'op', id === '+' ? '＋' : '→'));
        continue;
      }
      const cv = slotCanvas(20, (g, sz) => drawItem(g, id, 0, 0, sz));
      cv.title = ITEMS[id].name;
      if (k === 4 && !TRIAL && !made[id]) cv.classList.add('new');
      row.append(cv);
    }
    row.title = `${ITEMS[a].name}＋${ITEMS[b].name} → ${ITEMS[out].name}`;
    box.append(row);
  }
  return box;
}

function attrChip(attr) {
  const s = document.createElement('span');
  s.className = 'chip';
  s.style.setProperty('--c', ATTRS[attr].color);
  s.append(
    slotCanvas(14, (g, sz) => {
      g.fillStyle = ATTRS[attr].color;
      g.strokeStyle = ATTRS[attr].color;
      drawMark(g, attr, sz / 2, sz / 2, sz * 0.42);
    }),
  );
  s.append(document.createTextNode(ATTRS[attr].name));
  return s;
}

// 状態の札。止まったときは盤と同じ印を添える
function stateChip(st) {
  const s = document.createElement('span');
  s.className = `chip st-${st === 'nosilver' ? 'starve' : st}`;
  if (st === 'starve' || st === 'nosilver' || st === 'jam') {
    s.append(
      slotCanvas(16, (g, sz) => {
        if (st === 'jam') stateBadge(g, 'jam', 0, 0, sz);
        else stateBadge(g, st, -sz * 0.24, -sz * 0.24, sz * 1.35);
      }),
    );
  }
  s.append(document.createTextNode(STATE_TEXT[st] ?? ''));
  return s;
}

function fixtureCard(f, near) {
  if (f.rock) return sectionCard();
  if (f.t === 'wall') return card((g, s) => drawTool(g, 'wall', 0, 0, s), '壁', [TOOL_TEXT.wall]);
  if (f.t === 'bp') {
    const d = state.world.bps?.[f.id];
    const lines = d ? cellLines(state.g, f, d) : [p('muted', '知らない図面')];
    lines.push('右で外すと、中身と紙が戻る');
    return card((g, s) => drawBlueprint(g, d, 0, 0, s), `${d?.name ?? ''}の図面マス`, lines, [stateChip(f.st ?? 'idle')]);
  }
  if (f.t === 'alc') {
    const a = ALCH[f.m];
    const lines = [`付与：${ALCH_TEXT[f.m].on}`, needLine(f, near)];
    if (f.m === 'salamander' && f.buf) lines.push(`たまったエーテル ${fmtAether(f.buf / AE)}`);
    if (f.m === 'dryad') lines.push(`隣の水 ${waterNear(state.hover)}/${FLUID_FULL}。8 あると茎が伸びる`);
    if (f.m === 'slime') lines.push(recipeBox());
    if (ALCH[f.m].dir || ALCH[f.m].fixDir) lines.push('手が空のとき R で向きを変える');
    return card((g, s) => drawMachine(g, f, 0, 0, s, 0), a.name, lines, [attrChip(a.attr), stateChip(f.st ?? 'idle')]);
  }
  const lines = [TOOL_TEXT[f.k]];
  if (f.k === 'feeder') lines.push(`落とす素：${ALCH[f.m].name}`, `1つ ${fmtSilver(ALCH[f.m].price)}`, 'クリックで落とす素を変える');
  if (f.k === 'store') {
    lines.push(f.out ? `出す物：${ITEMS[f.out].name}` : '出す物：なし', 'クリックで出す物を選ぶ');
    if (!TRIAL) lines.push(stockLine(f));
    if (!TRIAL && Object.values(f.stock).some((n) => n > 0)) lines.push('右で外すと、確かめてから中身ごと消える');
  }
  if (f.k === 'desk' && !TRIAL) lines.push(researchLine());
  if (f.k === 'slope') lines.push('手が空のとき R で向きを変える');
  const chips = f.st === 'starve' || f.st === 'jam' ? [stateChip(toolState(f))] : [];
  return card((g, s) => drawTool(g, f, 0, 0, s), TOOLS[f.k].name, lines, chips);
}

function contentCard(c) {
  if (c.re) {
    const a = ALCH[c.re];
    const lines = [`素：${ALCH_TEXT[c.re].raw}`];
    if (c.re === 'dryad') lines.push(`隣の水 ${waterNear(state.hover)}/${FLUID_FULL}`);
    if (c.re === 'slime') lines.push(recipeBox());
    return card((g, s) => drawReagent(g, c.re, 0, 0, s, c.dir), `素の${a.short}`, lines, [attrChip(a.attr)]);
  }
  const d = ITEMS[c.id];
  const lines = [];
  if (c.id === 'aether') lines.push(`濃さ ${fmtAether(c.amt / AE)}/8`);
  else if (c.amt !== undefined) lines.push(`量 ${fmtAmount(c.amt)}`);
  lines.push(ITEM_TEXT[c.id]);
  if (PHASE_NOTE[d.phase]) lines.push(`${PHASE_NAME[d.phase]}：${PHASE_NOTE[d.phase]}`);
  if (d.price) lines.push(`売ると ${fmtSilver(d.price)}`);
  const ph = document.createElement('span');
  ph.className = 'chip';
  ph.textContent = PHASE_NAME[d.phase];
  return card((g, s) => drawItem(g, c.id, 0, 0, s), d.name, lines, [attrChip(d.attr), ph]);
}

function handCard(h) {
  const lines = [];
  let title = nameOf(h.kind, h.id);
  const chips = [];
  if (h.kind === 'alch' && !TRIAL) {
    const rune = state.alchMode === 'rune';
    title = state.alchMode === 'raw' ? `素の${ALCH[h.id].short}` : rune ? `${ATTRS[state.rune].name}の刻印の${ALCH[h.id].short}` : ALCH[h.id].name;
    if (state.alchMode === 'raw') {
      lines.push(`素で落とす：${ALCH_TEXT[h.id].raw}`);
      lines.push(`落とすたびに ${fmtSilver(ALCH[h.id].price)}`);
    } else {
      if (rune) lines.push(`刻印して置く：${ATTRS[state.rune].name}の物にだけ働く`);
      if (!ALCH[h.id].noAether) lines.push(`付与して置く：${ALCH_TEXT[h.id].on}`);
    }
    if (state.alchMode !== 'raw' && ALCH[h.id].noAether) lines.push(`${ALCH[h.id].short}は付与できない。素で落とすか、仕入れ口から入れる`);
    else if (state.alchMode !== 'raw') {
      const have = invCount(state.g, 'alch', h.id);
      lines.push(have ? `手持ち ${have}` : `手持ちが無いので、置くと ${fmtSilver(ALCH[h.id].price)}で買う`);
      if (rune) lines.push(`置くと付与剤1つと金箔1つを使う。いま付与剤 ${agentCount(state.g)}・金箔 ${matCount(state.g, 'leaf')}。外すと戻る`);
      else lines.push(`置くと付与剤を1つ使う。いま ${agentCount(state.g)}。外すと戻る`);
    }
    lines.push(state.g.flags.rune ? 'E で置き方を切り替える：素で落とす・付与して置く・刻印して置く' : 'E で「素で落とす」と「付与して置く」を切り替える');
    if (rune) chips.push(attrChip(state.rune));
    if (h.id === 'slime') lines.push(recipeBox());
    chips.push(attrChip(ALCH[h.id].attr));
  } else if (h.kind === 'alch') {
    title = ALCH[h.id].name;
    lines.push(`付与して置く：${ALCH_TEXT[h.id].on}`);
    lines.push(`素で落とす：${ALCH_TEXT[h.id].raw}`);
    chips.push(attrChip(ALCH[h.id].attr));
  } else if (h.kind === 'bp') {
    const d = state.g.bps[h.id];
    if (d) {
      lines.push(...handLines(state.g, d));
      const del = el('button', 'btn small', 'この図面を捨てる');
      del.title = '盤に置いていない図面だけ捨てられる';
      del.addEventListener('click', () => {
        if (!dropBlueprint(ui, h.id)) return;
        sfx.remove();
        state.hand = null;
        renderSlots();
        updateSide(true);
      });
      lines.push(del);
    }
  } else if (h.kind === 'tool') {
    lines.push(TOOL_TEXT[h.id]);
    if (h.id === 'feeder') lines.push(`落とす素：${ALCH[state.feedM].name}`);
    if (!TRIAL && h.id !== 'wall') {
      const have = invCount(state.g, 'tool', h.id);
      const price = TOOL_PRICE_OF(h.id);
      if (h.id === 'skylight') lines.push(have ? `手持ち ${have}` : `置くと星のレンズ ${SKYLIGHT_COST.lens}つと金箔 ${SKYLIGHT_COST.leaf}つを使う。いま星のレンズ ${matCount(state.g, 'lens')}・金箔 ${matCount(state.g, 'leaf')}。外すと戻る`);
      else lines.push(have ? `手持ち ${have}` : price ? `手持ちが無いので、置くと ${fmtSilver(price)}で買う` : 'ただ');
    }
  } else {
    lines.push(ITEM_TEXT[h.id]);
    lines.push('試し場だけ：盤に直接置ける');
    chips.push(attrChip(ITEMS[h.id].attr));
  }
  if (hasDir(h)) lines.push(`R で手の物の向きを変える。今は${h.dir > 0 ? '右' : '左'}向き`);
  lines.push('左で置く・右で外す。もう一度押すと手を空ける');
  return card((g, s) => drawHandArt(g, h, 0, 0, s), title, lines, chips);
}

// ---- 道具の設定（倉庫・仕入れ口をクリック） ----
function openPopup(cell) {
  const w = state.world;
  const f = w.f[idx(w, cell.x, cell.y)];
  const box = $('#popup');
  box.replaceChildren();
  const title = document.createElement('b');
  box.append(title);
  const grid = document.createElement('div');
  grid.className = 'pick';
  if (f.k === 'store') {
    title.textContent = TRIAL ? '倉庫が下へ出す物。試し場の倉庫は減らない' : '倉庫が下へ出す物。1拍に1つ';
    const none = document.createElement('button');
    none.className = 'mini';
    none.textContent = 'なし';
    none.classList.toggle('on', !f.out);
    none.addEventListener('click', () => {
      f.out = null;
      closePopup();
    });
    grid.append(none);
    const made = Object.keys(state.g?.world.stats.made ?? {});
    for (const id of TRIAL ? Object.keys(ITEMS) : Object.keys(ITEMS).filter((k) => k !== 'aether' && (f.stock[k] > 0 || f.out === k || made.includes(k)))) {
      const b = document.createElement('button');
      b.className = 'mini';
      b.title = ITEMS[id].name;
      b.classList.toggle('on', f.out === id);
      b.append(slotCanvas(28, (g, s) => drawItem(g, id, 0, 0, s)));
      b.addEventListener('click', () => {
        f.out = id;
        closePopup();
      });
      grid.append(b);
    }
  } else {
    title.textContent = '仕入れ口が落とす素';
    for (const m of feedList()) {
      const b = document.createElement('button');
      b.className = 'mini';
      b.title = ALCH[m].name;
      b.classList.toggle('on', f.m === m);
      b.append(slotCanvas(28, (g, s) => drawReagent(g, m, 0, 0, s, f.dir)));
      b.addEventListener('click', () => {
        f.m = m;
        closePopup();
      });
      grid.append(b);
    }
  }
  box.append(grid);
  showPopupAt(box, cell);
}
// 中身のある倉庫を外す前に、倉庫の横で確かめる
function storeRemovePopup(cell) {
  const w = state.world;
  const f = w.f[idx(w, cell.x, cell.y)];
  const box = $('#popup');
  box.replaceChildren();
  const title = el('b', 'ng', '中身ごと外しますか？');
  const note = el('p', 'pop-note', `${stockLine(f)}。外すと中身は消える`);
  const row = el('div', 'pop-row');
  const yes = el('button', 'btn ng', '中身ごと外す');
  const no = el('button', 'btn', 'やめる');
  yes.addEventListener('click', () => {
    closePopup();
    const r = removeAt(state.g, cell.x, cell.y, true);
    if (r.ok) {
      state.slotsDirty = true;
      sfx.remove();
      toast('倉庫を外した。中身は消えた');
    }
  });
  no.addEventListener('click', closePopup);
  row.append(yes, no);
  box.append(title, note, row);
  showPopupAt(box, cell);
  state.drag = null;
}
function showPopupAt(box, cell) {
  box.hidden = false;
  const r = box.getBoundingClientRect();
  const { sw, sh } = stageSize();
  let x = state.ox + (cell.x + 1) * state.cs + 8;
  let y = state.oy + cell.y * state.cs;
  if (x + r.width > sw - 8) x = state.ox + cell.x * state.cs - r.width - 8;
  y = Math.max(8, Math.min(sh - r.height - 8, y));
  box.style.left = `${x}px`;
  box.style.top = `${y}px`;
  state.popup = cell;
}
function closePopup() {
  $('#popup').hidden = true;
  state.popup = null;
}

// ---- 窓（お手本・用語集・設定） ----
function openModal(title, body, opt = {}) {
  $('#modal-title').textContent = title;
  $('#modal .win').classList.toggle('wide', !!opt.wide);
  const b = $('#modal-body');
  b.replaceChildren(...body);
  if ($('#modal').hidden) state.wasPaused = state.paused;
  $('#modal').hidden = false;
  state.paused = true; // 窓を開いている間は止める
  renderTime();
}
function closeModal() {
  $('#modal').hidden = true;
  state.paused = state.wasPaused;
  renderTime();
}
$('#modal-close').addEventListener('click', closeModal);
$('#modal').addEventListener('pointerdown', (e) => {
  if (e.target === $('#modal')) closeModal();
});

function samplesWindow() {
  const list = [];
  for (const s of SAMPLES) {
    const d = document.createElement('div');
    d.className = 'row';
    const t = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = s.name;
    t.append(b, p('', s.note));
    const go = document.createElement('button');
    go.className = 'btn';
    go.textContent = '置く';
    go.addEventListener('click', () => {
      setWorld(trialWorld(s));
      closeModal();
    });
    d.append(t, go);
    list.push(d);
  }
  const d = document.createElement('div');
  d.className = 'row';
  const t = document.createElement('div');
  const b = document.createElement('b');
  b.textContent = 'まっさら';
  t.append(b, p('', '何も置いていない試し場'));
  const go = document.createElement('button');
  go.className = 'btn';
  go.textContent = '置く';
  go.addEventListener('click', () => {
    setWorld(trialWorld(null));
    closeModal();
  });
  d.append(t, go);
  list.push(d);
  list.push(p('muted', '置くと、今の試し場は消える'));
  openModal('お手本', list);
}

// 銀貨
function silverCoin(g, cx, cy, r) {
  g.fillStyle = '#e8e8f2';
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#8d8da3';
  g.lineWidth = Math.max(1.2, r * 0.18);
  g.stroke();
  g.fillStyle = '#8d8da3';
  g.fillRect(cx - r * 0.1, cy - r * 0.52, r * 0.2, r * 1.04);
}

// 用語集の言葉の絵（盤の物で描けない言葉）
function termArt(g, kind, s) {
  const c = s / 2;
  const papers = (n) => {
    const k = s / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) paperArt(g, x * k, y * k, k, x, y);
    return k;
  };
  const arrowDown = (x, y0, y1, col, w) => {
    g.strokeStyle = col;
    g.fillStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y0);
    g.lineTo(x, y1 - w * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(x - w * 2.2, y1 - w * 2.6);
    g.lineTo(x + w * 2.2, y1 - w * 2.6);
    g.lineTo(x, y1);
    g.closePath();
    g.fill();
  };
  if (kind === 'ghost') {
    // 見本：紫の点線のマスと、落とす所の ↓
    papers(2);
    g.setLineDash([s * 0.07, s * 0.05]);
    g.strokeStyle = 'rgba(110,60,200,0.85)';
    g.lineWidth = Math.max(1.5, s * 0.05);
    g.strokeRect(c * 0.12, c * 1.12, c * 0.76, c * 0.76);
    g.setLineDash([]);
    g.globalAlpha = 0.55;
    drawMachine(g, { m: 'undine', dir: 1, st: 'idle' }, c * 0.18, c * 1.18, c * 0.64, 0);
    g.globalAlpha = 1;
    arrowDown(c * 1.5, c * 0.2, c * 1.7, '#7b4fd6', Math.max(1.5, s * 0.05));
  } else if (kind === 'tick') {
    // 刻み：1刻みで1マス落ちる
    const k = s / 2;
    for (let y = 0; y < 2; y++) paperArt(g, k * 0.5, y * k, k, 0, y);
    g.globalAlpha = 0.35;
    drawReagent(g, 'undine', k * 0.5, 0, k);
    g.globalAlpha = 1;
    drawReagent(g, 'undine', k * 0.5, k, k);
    arrowDown(k * 1.75, k * 0.3, k * 1.4, '#6b5638', Math.max(1.2, s * 0.04));
  } else if (kind === 'beat') {
    // 拍：上の段と同じ点。3つ数えて4つ目で働く
    for (let k = 0; k < 4; k++) {
      const on = k === 3;
      g.fillStyle = on ? '#7b4fd6' : '#c2a97e';
      g.beginPath();
      g.arc(s * (0.14 + k * 0.24), s * 0.5, s * (on ? 0.11 : 0.075), 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'silver') {
    silverCoin(g, s * 0.4, s * 0.58, s * 0.3);
    silverCoin(g, s * 0.62, s * 0.42, s * 0.3);
  } else if (kind === 'research') {
    // 研究：研究帳（開いた本としおり）
    g.fillStyle = '#7b4fd6';
    g.fillRect(s * 0.47, s * 0.12, s * 0.06, s * 0.8);
    for (const sx of [-1, 1]) {
      g.fillStyle = '#f6eeda';
      g.strokeStyle = '#4a3420';
      g.lineWidth = Math.max(1, s * 0.03);
      g.beginPath();
      g.moveTo(s * 0.5, s * 0.26);
      g.quadraticCurveTo(s * (0.5 + sx * 0.2), s * 0.16, s * (0.5 + sx * 0.42), s * 0.22);
      g.lineTo(s * (0.5 + sx * 0.42), s * 0.8);
      g.quadraticCurveTo(s * (0.5 + sx * 0.2), s * 0.74, s * 0.5, s * 0.84);
      g.closePath();
      g.fill();
      g.stroke();
      g.strokeStyle = 'rgba(74,52,32,0.45)';
      for (let k = 0; k < 4; k++) line(g, s * (0.5 + sx * 0.1), s * (0.36 + k * 0.11), s * (0.5 + sx * 0.34), s * (0.34 + k * 0.11));
    }
    g.fillStyle = '#9b6ef0';
    star(g, s * 0.8, s * 0.16, s * 0.12);
    g.fill();
  } else if (kind === 'section') {
    // 区画：開いた所と、まだ開いていない所
    const k = s / 2;
    paperArt(g, 0, k, k, 0, 1);
    paperArt(g, k, k, k, 1, 1);
    drawRock(g, 0, 0, k, 0, 0);
    drawRock(g, k, 0, k, 1, 0);
    g.strokeStyle = 'rgba(150,60,40,0.7)';
    g.lineWidth = Math.max(1, s * 0.03);
    g.setLineDash([s * 0.08, s * 0.05]);
    line(g, k, 0, k, s);
    line(g, 0, k, s, k);
    g.setLineDash([]);
    g.fillStyle = 'rgba(246,238,218,0.95)';
    g.strokeStyle = '#8a7350';
    roundRect(g, k * 0.55, k * 0.3, k * 0.9, k * 0.4, k * 0.2);
    g.fill();
    g.stroke();
    g.fillStyle = '#6b5638';
    g.fillRect(k * 0.92, k * 0.42, k * 0.16, k * 0.16);
  } else if (kind === 'view') {
    // 見え方：目と、重ねたエーテル
    papers(2);
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(155,110,240,0.6)');
    gr.addColorStop(1, 'rgba(155,110,240,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#5b3aa8';
    g.fillStyle = '#f6eeda';
    g.lineWidth = Math.max(1.5, s * 0.05);
    g.beginPath();
    g.moveTo(s * 0.1, c);
    g.quadraticCurveTo(c, s * 0.12, s * 0.9, c);
    g.quadraticCurveTo(c, s * 0.88, s * 0.1, c);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#5b3aa8';
    g.beginPath();
    g.arc(c, c, s * 0.13, 0, Math.PI * 2);
    g.fill();
  } else if (kind === 'trial') {
    // 試し場：何でも置ける紙の盤
    const k = papers(3);
    drawReagent(g, 'salamander', 0, 0, k);
    drawItem(g, 'sand', k * 2, 0, k);
    drawMachine(g, { m: 'dryad', dir: 1, st: 'idle' }, k, k, k, 0);
    drawTool(g, { k: 'source', dir: 1 }, 0, k * 2, k);
    drawItem(g, 'water', k * 2, k * 2, k);
    g.setLineDash([s * 0.07, s * 0.05]);
    g.strokeStyle = '#7b4fd6';
    g.lineWidth = Math.max(1.2, s * 0.04);
    g.strokeRect(1, 1, s - 2, s - 2);
    g.setLineDash([]);
  }
}

// 用語集は種類ごとのタブ（長い一覧を流さない）
const GLOSSARY_TABS = ['言葉', '仕組み', '属性', '錬金素材', '道具', '素材'];
function glossaryWindow(tab = '言葉') {
  if (typeof tab !== 'string') tab = '言葉';
  const grid = el('div', 'gl-grid');
  const out = [tabRow(GLOSSARY_TABS.map((k) => ({ key: k, label: k })), tab, (k) => glossaryWindow(k)), grid];
  let skip = false;
  const sec = (name) => {
    skip = name !== tab;
  };
  const row = (drawFn, title, text, chips = []) => {
    if (skip) return;
    const d = document.createElement('div');
    d.className = 'gl';
    d.append(slotCanvas(36, drawFn));
    const t = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = title;
    t.append(b, ...chips);
    for (const x of [].concat(text)) t.append(p('', x));
    d.append(t);
    grid.append(d);
  };
  for (const tm of TERMS) {
    sec(tm.tab ?? '言葉');
    const ic = tm.icon;
    const drawFn = (g, s) => {
      if (!ic) return;
      if (ic.kind === 'alch') drawMachine(g, { m: ic.id, dir: 1, st: 'idle' }, 0, 0, s, 0);
      else if (ic.kind === 'reagent') drawReagent(g, ic.id, 0, 0, s);
      else if (ic.kind === 'item') drawItem(g, ic.id, 0, 0, s);
      else if (ic.kind === 'tool') drawTool(g, { k: ic.id, dir: 1 }, 0, 0, s);
      else if (ic.kind === 'bp') drawBlueprint(g, { ports: [{ side: 'up', kind: 'in', item: 'sand' }, { side: 'down', kind: 'out', item: 'pane', amt: 1 }] }, 0, 0, s);
      else if (ic.kind === 'rune') drawMachine(g, { m: 'slime', dir: 1, st: 'idle', mode: 'rune', rune: 'gold' }, 0, 0, s, 0);
      else if (ic.kind === 'workshop') {
        // 羊皮紙の工房：壁の床と、落ちる水玉
        const c = s / 3;
        for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) paperArt(g, x * c, y * c, c, x, y);
        for (let x = 0; x < 3; x++) {
          g.save();
          g.translate(x * c, 2 * c);
          drawTool(g, 'wall', 0, 0, c, { bx: x, by: 2, nb: { l: x > 0, r: x < 2, d: true } });
          g.restore();
        }
        drawItem(g, 'water', c, c, c);
        drawReagent(g, 'undine', c, 0, c);
      }
      else if (ic.kind === 'attr') {
        g.fillStyle = ATTRS.water.color;
        drawMark(g, 'water', s / 2, s / 2, s * 0.36);
      } else if (ic.kind === 'state') {
        if (ic.id === 'nosilver') {
          drawTool(g, { k: 'feeder', m: 'undine', dir: 1 }, 0, 0, s);
          stateBadge(g, 'nosilver', 0, 0, s);
        } else drawMachine(g, { m: 'dryad', dir: 1, st: ic.id }, 0, 0, s, 0); // 印も描かれる
      } else termArt(g, ic.kind, s);
    };
    row(drawFn, tm.term, tm.text);
  }
  sec('属性');
  for (const [id, a] of Object.entries(ATTRS)) {
    row(
      (g, s) => {
        g.fillStyle = a.color;
        g.strokeStyle = a.color;
        drawMark(g, id, s / 2, s / 2, s * 0.36);
      },
      a.name,
      [],
    );
  }
  sec('錬金素材');
  for (const m of FEED_LIST) {
    row((g, s) => drawMachine(g, { m, dir: 1, st: 'idle' }, 0, 0, s, 0), ALCH[m].name, [`素：${ALCH_TEXT[m].raw}`, `付与：${ALCH_TEXT[m].on}`], [attrChip(ALCH[m].attr)]);
  }
  sec('道具');
  for (const k of TRIAL ? TABS.tool.list : Object.keys(TOOLS).filter((k) => !TOOLS[k].trialOnly)) row((g, s) => drawTool(g, { k, dir: 1, m: 'undine' }, 0, 0, s), TOOLS[k].name, [TOOL_TEXT[k]]);
  sec('素材');
  for (const id of Object.keys(ITEMS)) {
    const d = ITEMS[id];
    row((g, s) => drawItem(g, id, 0, 0, s), d.name, [ITEM_TEXT[id], d.price ? `売ると ${fmtSilver(d.price)}` : ''].filter(Boolean), [attrChip(d.attr)]);
  }
  openModal('用語集', out, { wide: true });
}

function settingsWindow() {
  const out = [];
  const group = (title, note, key, values, labels) => {
    const d = document.createElement('div');
    d.className = 'set';
    const t = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = title;
    t.append(b);
    if (note) t.append(p('muted', note));
    const opts = document.createElement('div');
    opts.className = 'opts';
    values.forEach((v, n) => {
      const btn = document.createElement('button');
      btn.className = 'btn small';
      btn.textContent = labels[n];
      btn.classList.toggle('on', settings[key] === v);
      btn.addEventListener('click', () => {
        settings[key] = v;
        saveSettings(settings);
        applySettings(key);
        if (key === 'mute' || key === 'beatSound') {
          initAudio();
          if (key === 'beatSound' ? v : !v) (key === 'beatSound' ? sfx.beat : sfx.place)();
        }
        for (const o of opts.children) o.classList.remove('on');
        btn.classList.add('on');
      });
      opts.append(btn);
    });
    d.append(t, opts);
    out.push(d);
  };
  const vol = document.createElement('div');
  vol.className = 'set';
  const vt = document.createElement('div');
  const vb = document.createElement('b');
  vb.textContent = '音の大きさ';
  vt.append(vb);
  const range = document.createElement('input');
  range.type = 'range';
  range.min = '0';
  range.max = '1';
  range.step = '0.05';
  range.value = String(settings.volume);
  range.addEventListener('input', () => {
    settings.volume = Number(range.value);
    saveSettings(settings);
    applySettings('volume');
  });
  range.addEventListener('change', () => {
    initAudio();
    sfx.place(); // 大きさを確かめる音
  });
  vol.append(vt, range);
  out.push(vol);
  group('音', '', 'mute', [false, true], ['鳴らす', '切る']);
  group('拍の音', '仕掛けが働いた拍に小さく鳴る', 'beatSound', [true, false], ['鳴らす', '切る']);
  if (!TRIAL) {
    const d = document.createElement('div');
    d.className = 'set';
    const t = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = 'はじめから';
    t.append(b, p('muted', TEST_CH ? `テストモードを ${TEST_CH}章の始めからやり直す` : '工房を最初からやり直す。今の工房は消える'));
    const btn = document.createElement('button');
    btn.className = 'btn small';
    btn.textContent = 'やり直す';
    btn.addEventListener('click', () => {
      if (!btn.classList.contains('ng')) {
        btn.classList.add('ng');
        btn.textContent = 'もう一度押すと消える';
        return;
      }
      localStorage.removeItem(SAVE_KEY);
      state.noSave = true;
      location.reload();
    });
    d.append(t, btn);
    out.push(d);
    const tl = document.createElement('a');
    tl.href = '?trial';
    tl.target = '_blank';
    tl.textContent = '試し場を開く。何でも置ける、本編とは別の盤';
    out.push(tl);
  }
  out.push(p('muted', `版 ${VERSION}`));
  openModal('設定', out);
}

function applySettings(key) {
  if (key === 'volume' || key === 'mute') setVolume(settings.volume, settings.mute);
}

// ---- 本編 ----
// 窓に渡す物
const ui = {
  get g() {
    return state.g;
  },
  openModal: (t, b) => openModal(t, b),
  closeModal: () => closeModal(),
  toast: (t, kind) => toast(t, kind),
  sfx,
  trial: false,
  onBlueprint(id) {
    sfx.research();
    state.framing = null;
    state.tab = 'bp';
    state.hand = { kind: 'bp', id, dir: 1 };
    toast(`図面「${state.g.bps[id].name}」ができた。置くたびに紙を1つ使う`);
    renderSlots();
    updateSide(true);
    saveNow();
  },
  onBuySection(sx, sy) {
    sfx.open();
    toast(`区画を開いた　−${fmtSilver(sectionCost(sx, sy).coins)}`);
    saveNow();
  },
};

function TOOL_PRICE_OF(id) {
  return TOOL_PRICE[id] ?? 0;
}

function saveNow() {
  if (TRIAL || state.noSave) return;
  state.lastSave = performance.now();
  try {
    localStorage.setItem(SAVE_KEY, saveGame(state.g));
  } catch {
    // 保存できない（容量・プライベート）ときは黙って続ける
  }
}

// 小さな知らせ（盤の上の真ん中）。kind：'' ふつう / 'ng' だめ / 'big' 研究
function toast(text, kind = '', chips = []) {
  const box = $('#toast');
  if (kind !== 'big') for (const t of state.toasts) if (t.text === text) t.el.remove();
  state.toasts = state.toasts.filter((t) => t.el.isConnected);
  const d = el('div', `toast ${kind}`);
  d.append(el('span', '', text), ...chips);
  box.append(d);
  state.toasts.push({ el: d, text, t0: performance.now(), life: kind === 'big' ? 4200 : 1800 });
  while (state.toasts.length > 4) state.toasts.shift().el.remove();
}
function renderToasts(now) {
  for (const t of state.toasts) {
    const k = (now - t.t0) / t.life;
    if (k >= 1) t.el.remove();
    else t.el.style.opacity = String(k < 0.8 ? 1 : (1 - k) / 0.2);
  }
  state.toasts = state.toasts.filter((t) => t.el.isConnected);
}

function onResearch(id) {
  const r = RESEARCH.find((r) => r.id === id);
  sfx.done();
  state.researchAt = performance.now();
  const chips = [];
  if (r.reward.coins) chips.push(el('b', 'gold', `＋${fmtSilver(r.reward.coins)}`));
  if (r.reward.agent) chips.push(el('b', 'violet', `付与剤 ＋${r.reward.agent}`));
  for (const m of r.unlock.alch ?? []) chips.push(el('b', '', `開いた：${ALCH[m].short}`));
  for (const k of r.unlock.tool ?? []) chips.push(el('b', '', `開いた：${TOOLS[k].name}`));
  if ((r.unlock.flags ?? []).includes('blueprint')) chips.push(el('b', '', '開いた：図面の机'));
  if ((r.unlock.flags ?? []).includes('rune')) chips.push(el('b', '', '開いた：刻印して置く'));
  for (const [id, n] of Object.entries(r.reward.mats ?? {})) chips.push(el('b', '', `${ITEMS[id].name} ＋${n}`));
  toast(`研究「${r.name}」済`, 'big', chips);
  renderSlots();
  saveNow();
}

// 上の帯：章・今の研究・付与剤・置くのに使う物・補助
// 置くのに使う物：紙（図面・4章）・金箔（刻印と天窓・5章）・星のレンズ（天窓・6章）
const TOP_MATS = [
  ['paper', (g) => g.flags.blueprint],
  ['leaf', (g) => g.flags.rune],
  ['lens', (g) => g.unlocked.tool.includes('skylight')],
];
let topSig = '';
function updateGameTop() {
  const g = state.g;
  const r = currentResearch(g);
  const got = g.world.research.got;
  const sig = JSON.stringify([g.ch, r?.id, got, agentCount(g), TOP_MATS.map(([id, on]) => [matCount(g, id), on(g)]), subsidyReady(g), r ? 0 : g.world.stats.launched]);
  if (sig === topSig) return;
  topSig = sig;
  $('#agent-n').textContent = fmtCount(agentCount(g));
  $('#agent').hidden = TRIAL || !g.flags.enchant; // 付与は 2章から
  for (const [id, on] of TOP_MATS) {
    const n = matCount(g, id);
    const box = $(`#mat-${id}`);
    box.querySelector('b').textContent = fmtCount(n);
    box.hidden = TRIAL || !(on(g) || n > 0);
  }
  const box = $('#research');
  box.replaceChildren();
  if (!r) box.append(el('span', 'muted', '研究は全部済んだ'), needChip('seed', `空へ ${g.world.stats.launched ?? 0}`));
  else {
    box.append(el('b', 'r-ch', `${r.ch}章`), el('span', 'r-name', r.name));
    for (const [id, n] of Object.entries(r.needs)) box.append(needChip(id, `${Math.min(n, got[id] ?? 0)}/${n}`, (got[id] ?? 0) >= n));
  }
  $('#btn-subsidy').hidden = !subsidyReady(g);
}

// 閉じた区画の値段の札（盤の上に描く）
function drawSections(sw, sh) {
  const g = state.g;
  const cs = state.cs;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let sy = 0; sy < SEC_ROWS; sy++) {
    for (let sx = 0; sx < SEC_COLS; sx++) {
      const st = sectionState(g, sx, sy);
      if (st === 'open' || st === 'far') continue;
      const cx = state.ox + (sx + 0.5) * SEC_W * cs;
      const cy = state.oy + (sy + 0.5) * SEC_H * cs;
      if (cx < -100 || cy < -60 || cx > sw + 100 || cy > sh + 60) continue;
      const cost = sectionCost(sx, sy);
      const text = st === 'later' ? '4章から' : `＋ ${fmtSilver(cost.coins)}`;
      ctx.font = 'bold 15px system-ui, sans-serif';
      const tw = ctx.measureText(text).width + 28;
      ctx.fillStyle = st === 'buy' ? 'rgba(60,46,20,0.94)' : 'rgba(246,238,218,0.94)';
      ctx.strokeStyle = st === 'buy' ? '#f2cf4e' : '#8a7350';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, cy - 16, tw, 32, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = st === 'buy' ? '#f2cf4e' : '#6b5638';
      ctx.fillText(text, cx, cy + 1);
      if (st === 'later') {
        // 錠前
        ctx.strokeStyle = '#6b5638';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy - 30, 6, Math.PI, 0);
        ctx.stroke();
        ctx.fillStyle = '#6b5638';
        ctx.fillRect(cx - 8, cy - 30, 16, 12);
      }
    }
  }
  ctx.restore();
}

function sectionCard() {
  const h = state.hover;
  const [sx, sy] = sectionOf(h.x, h.y);
  const st = sectionState(state.g, sx, sy);
  const cost = sectionCost(sx, sy);
  const lines = ['まだ開いていない区画。16×8 マス'];
  const items = Object.entries(cost.items).map(([id, n]) => `${ITEMS[id].name} ${n}`).join('・');
  if (st === 'buy') lines.push(`${fmtSilver(cost.coins)}${items ? `と${items}` : ''}で開ける。クリックで開く窓`);
  else if (st === 'poor') lines.push(`${fmtSilver(cost.coins)}${items ? `と${items}` : ''}で開ける。足りない：${shortOf(state.g, cost).join('・')}`);
  else if (st === 'later') lines.push('上の段は 4章から開ける');
  else lines.push('開いた区画の隣だけ開ける');
  return card((g, s) => {
    g.save();
    g.scale(s / 24, s / 24);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) drawRock(g, x * 12, y * 12, 12, sx * 2 + x, sy * 2 + y);
    g.restore();
  }, '岩', lines);
}

function stockLine(f) {
  const list = Object.entries(f.stock).filter(([, n]) => n > 0);
  if (!list.length) return '中身：なし';
  return `中身：${list
    .map(([id, n]) => {
      const fluid = ITEMS[id].phase !== 'solid' && ITEMS[id].phase !== 'powder';
      return `${ITEMS[id].name} ${fluid ? Math.floor(n / FLUID_FULL) : n}`;
    })
    .join('・')}`;
}

function researchLine() {
  const g = state.g;
  const r = currentResearch(g);
  if (!r) return '研究は全部済んだ';
  const need = Object.entries(r.needs)
    .map(([id, n]) => `${ITEMS[id].name} ${Math.min(n, g.world.research.got[id] ?? 0)}/${n}`)
    .join('・');
  return `今の研究「${r.name}」：${need}`;
}

// 手持ちの札の右下：本編の数と値段
function slotTag(kind, id) {
  const g = state.g;
  if (kind === 'bp') {
    const d = g.bps[id];
    const q = d?.ports.filter((e) => e.kind === 'out').sort((a, b) => perMinute(b) - perMinute(a))[0];
    return q ? { cls: 'have', text: fmtRate(perMinute(q)) } : null;
  }
  if (kind === 'alch') {
    if (state.alchMode === 'raw') return { cls: 'price', text: fmtSilver(ALCH[id].price) };
    if (!g.flags.enchant) return { cls: 'lock', text: '2章' };
    if (state.alchMode === 'rune' && !g.flags.rune) return { cls: 'lock', text: '5章' };
    const have = invCount(g, 'alch', id);
    return have ? { cls: 'have', text: `×${have}` } : { cls: 'price', text: fmtSilver(ALCH[id].price) };
  }
  if (id === 'wall') return { cls: 'have', text: 'ただ' };
  const have = invCount(g, 'tool', id);
  if (have) return { cls: 'have', text: `×${have}` };
  if (id === 'skylight') return { cls: 'price', text: `レ${SKYLIGHT_COST.lens}箔${SKYLIGHT_COST.leaf}` };
  const price = TOOL_PRICE[id] ?? 0;
  if (id === 'skylight') return { cls: 'price', text: 'レンズ4・金箔4' };
  return { cls: 'price', text: price ? fmtSilver(price) : 'ただ' };
}

// 錬金素材のタブ：「素で落とす」「付与して置く」
function renderModes() {
  const box = $('#modes');
  if (!box) return;
  box.hidden = TRIAL || state.tab !== 'alch';
  for (const b of box.querySelectorAll('button')) {
    b.classList.toggle('on', b.dataset.mode === state.alchMode);
    if (b.dataset.mode === 'aether') b.classList.toggle('locked', !state.g?.flags.enchant);
    if (b.dataset.mode === 'rune') {
      b.classList.toggle('locked', !state.g?.flags.rune);
      b.hidden = !state.g?.flags.rune; // 開くまでは出さない（ボタンが多すぎない）
    }
  }
  // 刻印の属性：色と印の札
  const runes = $('#runes');
  runes.hidden = box.hidden || state.alchMode !== 'rune';
  if (!runes.hidden && runes.childElementCount !== Object.keys(ATTRS).length) {
    for (const a of Object.keys(ATTRS)) {
      const b = document.createElement('button');
      b.dataset.rune = a;
      b.style.setProperty('--c', ATTRS[a].color);
      b.title = `${ATTRS[a].name}の物にだけ働く`;
      b.append(
        slotCanvas(16, (g, sz) => {
          g.fillStyle = ATTRS[a].color;
          g.strokeStyle = ATTRS[a].color;
          drawMark(g, a, sz / 2, sz / 2, sz * 0.42);
        }),
      );
      b.append(document.createTextNode(ATTRS[a].name));
      b.addEventListener('click', () => {
        state.rune = a;
        sfx.place();
        renderSlots();
        updateSide(true);
      });
      runes.append(b);
    }
  }
  for (const b of runes.querySelectorAll('button')) b.classList.toggle('on', b.dataset.rune === state.rune);
}
// 「今やること」の行から、手に持つ（付与か素かも合わせる）
function selectFromGoal(hand) {
  initAudio();
  if (hand.kind === 'alch') {
    const mode = hand.mode === 'aether' || hand.mode === 'rune' ? hand.mode : 'raw';
    if (mode !== 'raw' && !state.g.flags.enchant) {
      sfx.deny();
      toast('付与は 2章から', 'ng');
      return;
    }
    if (mode === 'rune' && !state.g.flags.rune) {
      sfx.deny();
      toast(WHY.rune, 'ng');
      return;
    }
    state.alchMode = mode;
    if (mode === 'rune' && hand.rune) state.rune = hand.rune;
  }
  if (hand.feedM) state.feedM = hand.feedM;
  state.tab = hand.kind;
  state.hand = { kind: hand.kind, id: hand.id, dir: hand.dir ?? 1, out: hand.out ?? undefined };
  sfx.place();
  renderSlots();
  updateSide(true);
}

function toggleAlchMode(mode) {
  const order = state.g.flags.rune ? ['raw', 'aether', 'rune'] : ['raw', 'aether'];
  const next = mode ?? order[(order.indexOf(state.alchMode) + 1) % order.length];
  if (next !== 'raw' && !state.g.flags.enchant) {
    sfx.deny();
    toast('付与は 2章から', 'ng');
    return;
  }
  if (next === 'rune' && !state.g.flags.rune) {
    sfx.deny();
    toast(WHY.rune, 'ng');
    return;
  }
  state.alchMode = next;
  if (state.tab !== 'alch') state.tab = 'alch';
  sfx.place();
  renderSlots();
  updateSide(true);
}

function setupMode() {
  document.body.classList.toggle('trial', TRIAL);
  $('#mode-label').textContent = TRIAL ? '試し場' : TEST_CH ? `テストモード ${TEST_CH}章` : '';
  for (const id of ['#btn-book', '#btn-shop', '#btn-records', '#research', '#agent', '#mat-paper', '#mat-leaf', '#mat-lens']) $(id).hidden = TRIAL;
  $('#btn-samples').hidden = !TRIAL;
  for (const b of document.querySelectorAll('#tabs button')) if (b.dataset.tab === 'item') b.hidden = !TRIAL;
  if (TRIAL) return;
  $('#btn-book').addEventListener('click', () => researchBook(ui));
  $('#research').addEventListener('click', () => researchBook(ui));
  $('#btn-shop').addEventListener('click', () => shopWindow(ui));
  $('#btn-records').addEventListener('click', () => recordsWindow(ui));
  $('#btn-subsidy').addEventListener('click', () => {
    if (takeSubsidy(state.g)) {
      sfx.sell();
      toast(`ギルドの補助で ${fmtSilver(START_COINS)}になった`);
      saveNow();
    }
  });
  for (const b of document.querySelectorAll('#modes button')) b.addEventListener('click', () => toggleAlchMode(b.dataset.mode));
  initGoal({
    get g() {
      return state.g;
    },
    select: selectFromGoal,
    design: (rect, ports) => openDesign(rect, ports),
    changed() {
      state.slotsDirty = true;
      updateSide(true);
    },
    toast: (t, kind) => toast(t, kind),
    ending: () => endingWindow(ui),
    // 見本のマスが画面の外なら、見えるように盤を動かす
    show(cells) {
      if (!cells.length) return;
      const b = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
      for (const c of cells) {
        b.x0 = Math.min(b.x0, c.x);
        b.y0 = Math.min(b.y0, c.y - 1);
        b.x1 = Math.max(b.x1, c.x);
        b.y1 = Math.max(b.y1, c.y);
      }
      showBox(b, true);
    },
    sfx,
  });
  $('#agent-icon').replaceWith(Object.assign(slotCanvas(20, (g, s) => drawItem(g, 'aliquid', 0, 0, s)), { id: 'agent-icon' }));
  for (const [id] of TOP_MATS) $(`#mat-${id} .mat-icon`).replaceChildren(slotCanvas(20, (g, s) => drawItem(g, id, 0, 0, s)));
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', () => document.hidden && saveNow());
}

// ---- つなぐ ----
function buildTop() {
  $('#btn-play').addEventListener('click', () => {
    initAudio();
    togglePause();
  });
  $('#btn-step').addEventListener('click', () => {
    initAudio();
    stepOnce();
  });
  for (const b of document.querySelectorAll('[data-speed]')) {
    b.textContent = fmtSpeed(Number(b.dataset.speed));
    b.addEventListener('click', () => {
      state.speed = Number(b.dataset.speed);
      renderTime();
    });
  }
  $('#btn-view').addEventListener('click', cycleOverlay);
  $('#btn-samples').addEventListener('click', samplesWindow);
  $('#btn-glossary').addEventListener('click', glossaryWindow);
  $('#btn-settings').addEventListener('click', settingsWindow);
  // タブの印：錬金素材は水玉、道具は壁、素材は水（文字を読まなくても分かる）
  const tabArt = {
    alch: (g, s) => drawReagent(g, 'undine', 0, 0, s),
    tool: (g, s) => drawTool(g, 'wall', 0, 0, s),
    item: (g, s) => drawItem(g, 'water', 0, 0, s),
    bp: (g, s) => drawBlueprint(g, null, 0, 0, s),
  };
  for (const b of document.querySelectorAll('#tabs button[data-tab]')) {
    b.prepend(slotCanvas(18, tabArt[b.dataset.tab]));
    b.addEventListener('click', () => {
      state.tab = b.dataset.tab;
      renderSlots();
    });
  }
  // 「素で落とす」は丸い素、「付与して置く」は紫に光る札
  const modeArt = {
    // 小さな丸い素と、落ちる向きの矢印
    raw: (g, s) => {
      drawReagent(g, 'undine', s * 0.18, 0, s * 0.64);
      g.fillStyle = '#6b4fb0';
      g.beginPath();
      g.moveTo(s * 0.28, s * 0.68);
      g.lineTo(s * 0.72, s * 0.68);
      g.lineTo(s * 0.5, s * 0.98);
      g.closePath();
      g.fill();
    },
    // 紫に光る札（据え付け）
    aether: (g, s) => drawMachine(g, { m: 'undine', dir: 1, st: 'work', mode: 'aether' }, 0, 0, s, 1),
    // 金の刻印の札
    rune: (g, s) => drawMachine(g, { m: 'slime', dir: 1, st: 'work', mode: 'rune', rune: 'gold' }, 0, 0, s, 1),
  };
  for (const b of document.querySelectorAll('#modes button')) b.prepend(slotCanvas(24, modeArt[b.dataset.mode]));
  $('#silver-icon').replaceWith(Object.assign(slotCanvas(20, (g, s) => silverCoin(g, s / 2, s / 2, s * 0.42)), { id: 'silver-icon' }));
}

if (TRIAL) {
  const firstSample = SAMPLES.find((s) => s.id === params.get('sample')) ?? SAMPLES[0];
  state.world = trialWorld(firstSample);
} else {
  const text = localStorage.getItem(SAVE_KEY);
  state.g = (text && loadGame(text)) || createGame(TEST_CH ? { testCh: TEST_CH } : {});
  state.world = state.g.world;
  state.pendingJournal = state.g.journal;
}
buildTop();
setupMode();
renderSlots();
renderTime();
updateSide(true);
resize();
fitView();
// 手持ちの段の高さが変わる（仕入れ口の素の列など）と盤の見える所も変わるので、大きさを見張る
new ResizeObserver(() => resize()).observe(stage);
requestAnimationFrame(frame);

// テスト・確かめ用
// advance(n)：n 刻み進めて描き直す（画面が裏にあって動かないときの確かめ用）
// 今の画面を文字で返す（確かめ・下請けの試し遊び用）
window.describeUI = () => {
  const g = state.g;
  const w = state.world;
  const r = !TRIAL && g ? currentResearch(g) : null;
  return {
    mode: TRIAL ? 'trial' : 'game',
    chapter: g?.ch ?? null,
    research: r ? { id: r.id, name: r.name, needs: w.research.needs, got: w.research.got } : null,
    coins: w.coins,
    agents: !TRIAL && g ? agentCount(g) : null,
    paused: state.paused,
    speed: state.speed,
    overlay: state.overlay,
    tab: state.tab,
    alchMode: state.alchMode,
    hand: state.hand,
    hover: state.hover,
    framing: !!state.framing,
    window: $('#modal').hidden ? null : $('#modal-title').textContent,
    openSections: !TRIAL && g ? g.open.map((o, i) => (o ? [i % SEC_COLS, Math.floor(i / SEC_COLS)] : null)).filter(Boolean) : null,
    view: { ox: state.ox, oy: state.oy, cs: state.cs },
  };
};

window.__cw = {
  state,
  settings,
  select(kind, id) {
    state.tab = kind;
    selectHand({ kind, id });
  },
  mode(m) {
    toggleAlchMode(m);
  },
  click(x, y, button = 0) {
    applyAt(x, y, button, true);
  },
  PALETTE,
  drawIcon,
  advance(n = 1) {
    for (let k = 0; k < n; k++) doTick();
    state.alpha = 1;
    render(performance.now() / 1000);
    updateTop();
    updateSide(true);
    return { tick: state.world.tick, coins: state.world.coins, earned: state.world.stats.earned };
  },
};
