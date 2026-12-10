// 試作の画面（工程3）：試し場で 1〜2章の物を置いて、仕掛けの手触りを見る。
import { AE, AETHER_COST, ALCH, ATTRS, FLUID_FULL, ITEMS, TOOLS } from '../core/data.js';
import { SAMPLES } from '../core/samples.js';
import { step } from '../core/sim.js';
import { createWorld, fromLayout, idx, makeTool } from '../core/world.js';
import { VERSION } from '../version.js';
import { drawBoard, drawMachine, drawReagent, drawTool, stateBadge, toolState } from './draw.js';
import { fmtAether, fmtAmount, fmtDelta, fmtSilver, fmtSilverRate, fmtSpeed } from './format.js';
import { ALCH_TEXT, ITEM_TEXT, PHASE_NAME, STATE_TEXT, TERMS, TOOL_TEXT } from './glossary.js';
import { PALETTE, drawIcon, drawMark } from './icons.js';
import { drawItem } from './items.js';
import { CHOICES, loadSettings, saveSettings } from './settings.js';
import { initAudio, setVolume, sfx } from './sound.js';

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

const settings = loadSettings();
setVolume(settings.volume, settings.mute);

const state = {
  world: null,
  cs: settings.cell,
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
  rate: [],
  popup: null,
  drag: null,
  pan: null,
  keys: new Set(),
};

// ---- 工房 ----
function trialWorld(sample) {
  const w = createWorld(TRIAL_W, TRIAL_H, { beatLen: settings.beatLen, coins: 500 });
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

function resize() {
  const r = stage.getBoundingClientRect();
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

// 盤の左下を画面の左下に合わせる
function fitView() {
  const { sh } = stageSize();
  const w = state.world;
  state.ox = 12;
  state.oy = Math.min(12, sh - 12 - w.H * state.cs);
  clampView();
}

function clampView() {
  const w = state.world;
  if (!w) return;
  const { sw, sh } = stageSize();
  const bw = w.W * state.cs;
  const bh = w.H * state.cs;
  const m = 60;
  // 盤が画面より小さい向きは真ん中に置く
  if (bw + 2 * m <= sw) state.ox = Math.round((sw - bw) / 2);
  else state.ox = Math.min(m, Math.max(sw - bw - m, state.ox));
  if (bh + 2 * m <= sh) state.oy = Math.round((sh - bh) / 2);
  else state.oy = Math.min(m, Math.max(sh - bh - m, state.oy));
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

function canPlace(x, y, hand = state.hand) {
  if (!hand) return false;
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
  }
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
  const f = state.world.f[idx(state.world, cell.x, cell.y)];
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
  if (state.drag && cell && (cell.x !== state.drag.last.x || cell.y !== state.drag.last.y)) {
    state.drag.moved = true;
    if (!state.drag.popup) for (const c of lineCells(state.drag.last, cell).slice(1)) applyAt(c.x, c.y, state.drag.button, false);
    state.drag.last = cell;
  }
});
canvas.addEventListener('pointerup', (e) => {
  if (state.drag?.popup && !state.drag.moved) openPopup(state.drag.popup);
  state.drag = null;
  state.pan = null;
  canvas.releasePointerCapture(e.pointerId);
});
canvas.addEventListener('pointerleave', () => {
  state.hover = null;
});
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const sizes = CHOICES.cell;
    const k = sizes.indexOf(state.cs);
    const nk = Math.max(0, Math.min(sizes.length - 1, k + (e.deltaY < 0 ? 1 : -1)));
    if (nk === k) return;
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const wx = (px - state.ox) / state.cs;
    const wy = (py - state.oy) / state.cs;
    state.cs = sizes[nk];
    settings.cell = state.cs;
    saveSettings(settings);
    state.ox = px - wx * state.cs;
    state.oy = py - wy * state.cs;
    clampView();
  },
  { passive: false },
);

window.addEventListener('keydown', (e) => {
  const k = e.key;
  if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+R などはブラウザに任せる
  if (k === 'Escape') {
    if (!$('#modal').hidden) closeModal();
    else if (state.popup) closePopup();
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
  else if (/^[1-9]$/.test(k)) {
    const id = TABS[state.tab].list[Number(k) - 1];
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
  w.beatLen = settings.beatLen;
  for (let i = 0; i < w.c.length; i++) {
    const c = w.c[i];
    if (c && solidLike(c)) c.pi = i;
  }
  const beat = w.tick % w.beatLen === 0;
  const events = step(w);
  for (const ev of events) {
    if (ev.t === 'sell') {
      sfx.sell();
      if (ev.i !== undefined) addFloat(ev.i, fmtDelta(ev.coins), '#f2cf4e');
    } else if (ev.t === 'desk') sfx.research();
  }
  if (beat && settings.beatSound && w.f.some((f) => f?.t === 'alc' && f.wt === w.tick - 1)) sfx.beat();
  if (beat) {
    state.rate.push([w.tick, w.stats.earned]);
    while (state.rate.length > 2 && state.rate[0][0] < w.tick - 30 * settings.tickRate) state.rate.shift();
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
    const interval = 1000 / (settings.tickRate * state.speed);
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
  requestAnimationFrame(frame);
}

function render(time) {
  const { sw, sh } = stageSize();
  const view = { cs: state.cs, ox: state.ox, oy: state.oy, sw, sh };
  drawBoard(ctx, state.world, view, {
    alpha: state.alpha,
    overlay: state.overlay,
    aetherLook: settings.aetherLook,
    fluidNumbers: settings.fluidNumbers,
    time,
  });
  const cs = state.cs;
  // マウスの下と、置く物の影
  if (state.hover) {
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
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 1, py + 1, cs - 2, cs - 2);
  }
  if (state.denyAt && performance.now() - state.denyAt.t < 300) {
    const { x, y } = state.denyAt;
    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = 3;
    ctx.strokeRect(state.ox + x * cs + 1, state.oy + y * cs + 1, cs - 2, cs - 2);
  }
  // 売れた銀
  const now = performance.now();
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
function drawHandArt(c, hand, x, y, s) {
  if (hand.kind === 'alch') drawMachine(c, { m: hand.id, dir: hand.dir, st: 'idle', mode: 'aether' }, x, y, s, 0);
  else if (hand.kind === 'tool') drawTool(c, hand.id === 'feeder' ? { k: 'feeder', m: state.feedM, dir: hand.dir } : { k: hand.id, dir: hand.dir }, x, y, s);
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
    if (t1 > t0) perMin = ((e1 - e0) / (t1 - t0)) * settings.tickRate * 60;
  }
  $('#rate').textContent = fmtSilverRate(perMin);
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
  $('#btn-view').textContent = `見え方：${OVERLAY_NAME[state.overlay]}`;
  $('#btn-view').classList.toggle('on', state.overlay !== 'none');
}

// ---- 手持ち ----
function selectHand(h) {
  if (h && state.hand && state.hand.kind === h.kind && state.hand.id === h.id) h = null;
  state.hand = h ? { ...h, dir: h.dir ?? 1 } : null;
  renderSlots();
  updateSide(true);
}

function slotCanvas(size, draw) {
  const c = document.createElement('canvas');
  const dpr = window.devicePixelRatio || 1;
  c.width = size * dpr;
  c.height = size * dpr;
  c.style.width = `${size}px`;
  c.style.height = `${size}px`;
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  draw(g, size);
  return c;
}

function nameOf(kind, id) {
  if (kind === 'alch') return ALCH[id].short;
  if (kind === 'tool') return TOOLS[id].name;
  return ITEMS[id].name;
}

function renderSlots() {
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === state.tab);
  const box = $('#slots');
  box.replaceChildren();
  TABS[state.tab].list.forEach((id, n) => {
    const b = document.createElement('button');
    b.className = 'slot';
    const on = state.hand && state.hand.kind === state.tab && state.hand.id === id;
    b.classList.toggle('on', !!on);
    const hand = { kind: state.tab, id, dir: on ? state.hand.dir : 1 };
    b.append(slotCanvas(44, (g, s) => drawHandArt(g, hand, 0, 0, s)));
    const label = document.createElement('span');
    label.textContent = nameOf(state.tab, id);
    b.append(label);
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
  });
  // 仕入れ口を持っているときは、落とす素を選ぶ
  const sub = $('#sub');
  sub.replaceChildren();
  sub.hidden = !(state.hand && state.hand.kind === 'tool' && state.hand.id === 'feeder');
  if (!sub.hidden) {
    const t = document.createElement('b');
    t.textContent = '落とす素';
    sub.append(t);
    for (const m of FEED_LIST) {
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
  const sig = JSON.stringify([h, c && { id: c.id, re: c.re, amt: c.amt }, f && { k: f.k, m: f.m, st: f.st, dir: f.dir, out: f.out }, near, state.hand, state.feedM]);
  if (!force && sig === sideSig) return;
  sideSig = sig;
  const box = $('#under');
  box.replaceChildren();
  if (!h) {
    box.append(p('muted', 'マウスを盤に合わせると、そのマスの中身が出る'));
  } else {
    if (f) box.append(fixtureCard(f, near));
    if (c) box.append(contentCard(c));
    if (!f && !c) box.append(p('muted', '空き'));
  }
  const hb = $('#handinfo');
  hb.replaceChildren();
  if (!state.hand) hb.append(p('muted', '下の手持ちから選ぶと、ここに説明が出る'));
  else hb.append(handCard(state.hand));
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
  if (f.t === 'wall') return card((g, s) => drawTool(g, 'wall', 0, 0, s), '壁', [TOOL_TEXT.wall]);
  if (f.t === 'alc') {
    const a = ALCH[f.m];
    const lines = [`付与：${ALCH_TEXT[f.m].on}`, needLine(f, near)];
    if (f.m === 'salamander' && f.buf) lines.push(`たまったエーテル ${fmtAether(f.buf / AE)}`);
    if (ALCH[f.m].dir || ALCH[f.m].fixDir) lines.push('手が空のとき R で向きを変える');
    return card((g, s) => drawMachine(g, f, 0, 0, s, 0), a.name, lines, [attrChip(a.attr), stateChip(f.st ?? 'idle')]);
  }
  const lines = [TOOL_TEXT[f.k]];
  if (f.k === 'feeder') lines.push(`落とす素：${ALCH[f.m].name}`, `1つ ${fmtSilver(ALCH[f.m].price)}`, 'クリックで落とす素を変える');
  if (f.k === 'store') lines.push(f.out ? `出す物：${ITEMS[f.out].name}` : '出す物：なし', 'クリックで出す物を選ぶ');
  if (f.k === 'slope') lines.push('手が空のとき R で向きを変える');
  const chips = f.st === 'starve' || f.st === 'jam' ? [stateChip(toolState(f))] : [];
  return card((g, s) => drawTool(g, f, 0, 0, s), TOOLS[f.k].name, lines, chips);
}

function contentCard(c) {
  if (c.re) {
    const a = ALCH[c.re];
    return card((g, s) => drawReagent(g, c.re, 0, 0, s, c.dir), `素の${a.short}`, [`素：${ALCH_TEXT[c.re].raw}`], [attrChip(a.attr)]);
  }
  const d = ITEMS[c.id];
  const lines = [];
  if (c.id === 'aether') lines.push(`濃さ ${fmtAether(c.amt / AE)}/8`);
  else if (c.amt !== undefined) lines.push(`量 ${fmtAmount(c.amt)}`);
  lines.push(ITEM_TEXT[c.id]);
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
  if (h.kind === 'alch') {
    title = ALCH[h.id].name;
    lines.push(`付与して置く：${ALCH_TEXT[h.id].on}`);
    lines.push(`素で落とす：${ALCH_TEXT[h.id].raw}`);
    chips.push(attrChip(ALCH[h.id].attr));
  } else if (h.kind === 'tool') {
    lines.push(TOOL_TEXT[h.id]);
    if (h.id === 'feeder') lines.push(`落とす素：${ALCH[state.feedM].name}`);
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
    title.textContent = '倉庫が下へ出す物。試し場の倉庫は減らない';
    const none = document.createElement('button');
    none.className = 'mini';
    none.textContent = 'なし';
    none.classList.toggle('on', !f.out);
    none.addEventListener('click', () => {
      f.out = null;
      closePopup();
    });
    grid.append(none);
    for (const id of Object.keys(ITEMS)) {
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
    for (const m of FEED_LIST) {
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
function openModal(title, body) {
  $('#modal-title').textContent = title;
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

function glossaryWindow() {
  const out = [];
  const sec = (name) => {
    const h = document.createElement('h3');
    h.textContent = name;
    out.push(h);
  };
  const row = (drawFn, title, text, chips = []) => {
    const d = document.createElement('div');
    d.className = 'gl';
    d.append(slotCanvas(36, drawFn));
    const t = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = title;
    t.append(b, ...chips);
    for (const x of [].concat(text)) t.append(p('', x));
    d.append(t);
    out.push(d);
  };
  sec('言葉');
  for (const tm of TERMS) {
    const ic = tm.icon;
    const drawFn = (g, s) => {
      if (!ic) return;
      if (ic.kind === 'alch') drawMachine(g, { m: ic.id, dir: 1, st: 'idle' }, 0, 0, s, 0);
      else if (ic.kind === 'reagent') drawReagent(g, ic.id, 0, 0, s);
      else if (ic.kind === 'item') drawItem(g, ic.id, 0, 0, s);
      else if (ic.kind === 'tool') drawTool(g, { k: ic.id, dir: 1 }, 0, 0, s);
      else if (ic.kind === 'attr') {
        g.fillStyle = ATTRS.water.color;
        drawMark(g, 'water', s / 2, s / 2, s * 0.36);
      } else if (ic.kind === 'state') {
        if (ic.id === 'nosilver') {
          drawTool(g, { k: 'feeder', m: 'undine', dir: 1 }, 0, 0, s);
          stateBadge(g, 'nosilver', 0, 0, s);
        } else drawMachine(g, { m: 'dryad', dir: 1, st: ic.id }, 0, 0, s, 0); // 印も描かれる
      }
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
  for (const k of TABS.tool.list) row((g, s) => drawTool(g, { k, dir: 1 }, 0, 0, s), TOOLS[k].name, [TOOL_TEXT[k]]);
  sec('素材');
  for (const id of Object.keys(ITEMS)) {
    const d = ITEMS[id];
    row((g, s) => drawItem(g, id, 0, 0, s), d.name, [ITEM_TEXT[id], d.price ? `売ると ${fmtSilver(d.price)}` : ''].filter(Boolean), [attrChip(d.attr)]);
  }
  openModal('用語集', out);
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
  const h = document.createElement('h3');
  h.textContent = '試作で選ぶ物（決めたら消す）';
  out.push(h);
  group('D1 刻みの速さ', '×1 のとき、1秒に進む刻み', 'tickRate', CHOICES.tickRate, CHOICES.tickRate.map((v) => `${v}`));
  group('D2 拍の長さ', '何刻みで1拍か', 'beatLen', CHOICES.beatLen, CHOICES.beatLen.map((v) => `${v}刻み`));
  group('D3 液体の量', '', 'fluidNumbers', [false, true], ['水面の高さだけ', '数字も']);
  group('D4 1マスの大きさ', 'ホイールでも変えられる', 'cell', CHOICES.cell, CHOICES.cell.map((v) => `${v}`));
  group('D5 エーテルの見え方', '', 'aetherLook', CHOICES.aetherLook, ['紫の濃さ', '光る点']);
  out.push(p('muted', `版 ${VERSION}`));
  openModal('設定', out);
}

function applySettings(key) {
  if (key === 'volume' || key === 'mute') setVolume(settings.volume, settings.mute);
  if (key === 'beatLen') state.world.beatLen = settings.beatLen;
  if (key === 'cell') {
    state.cs = settings.cell;
    clampView();
  }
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
  for (const b of document.querySelectorAll('#tabs button')) {
    b.addEventListener('click', () => {
      state.tab = b.dataset.tab;
      renderSlots();
    });
  }
  $('#silver-icon').replaceWith(
    Object.assign(
      slotCanvas(20, (g, s) => {
        g.fillStyle = '#e8e8f2';
        g.beginPath();
        g.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#8d8da3';
        g.lineWidth = 1.5;
        g.stroke();
        g.fillStyle = '#8d8da3';
        g.fillRect(s * 0.46, s * 0.28, s * 0.08, s * 0.44);
      }),
      { id: 'silver-icon' },
    ),
  );
}

const params = new URLSearchParams(location.search);
const firstSample = SAMPLES.find((s) => s.id === params.get('sample')) ?? SAMPLES[0];
state.world = trialWorld(firstSample);
buildTop();
window.addEventListener('resize', resize);
resize();
fitView();
renderSlots();
renderTime();
updateSide(true);
requestAnimationFrame(frame);

// テスト・確かめ用
// advance(n)：n 刻み進めて描き直す（画面が裏にあって動かないときの確かめ用）
window.__cw = {
  state,
  settings,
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
