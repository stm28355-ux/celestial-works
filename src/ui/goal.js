// 右の欄の「今やること」と、盤に重ねる見本（③の感想：何をさせたいのか分からない）。
// 中身は src/core/tutorial.js。見本はお手本のボットと同じ形なので、写せば動く。
import { ALCH, ATTRS, ITEMS, TOOLS } from '../core/data.js';
import { agentCount, currentResearch, placeAt, placeCheck, removeAt } from '../core/game.js';
import { CHAPTERS, LAST_CHAPTER_NOW, RESEARCH } from '../core/progress.js';
import { idx } from '../core/world.js';
import { CHAPTER_AIM, HINTS, autoAnchor, dropOrder, fitAt, ghostCheck, ghostOf, guideAnchor, setGuideAt } from '../core/tutorial.js';
import { parseRows } from '../core/bot.js';
import { needChip } from './book.js';
import { el, p, slotCanvas } from './dom.js';
import { drawBlueprint, drawDesignDesk, drawMachine, drawReagent, drawTool } from './draw.js';
import { GUIDES } from '../core/guides.js';
import { parseFrame } from '../core/blueprint.js';

// api：{ g, select(hand), design(rect, ports), changed(), toast(text, kind), ending(), sfx }
const ITEM_ID = Object.fromEntries(Object.entries(ITEMS).map(([id, d]) => [d.token, id]));
let api = null;
const gs = { id: null, on: false, ptr: 0, check: null, sig: '', t: 0 };

export function initGoal(a) {
  api = a;
  document.querySelector('#goal').hidden = false;
  goalTick(0, true);
}

function sync() {
  const r = currentResearch(api.g);
  const id = r?.id ?? null;
  if (id !== gs.id) {
    gs.id = id;
    gs.on = !!HINTS[id]?.tut;
    gs.ptr = 0;
    gs.show = gs.on;
    gs.ran = false;
    gs.moving = null;
  }
  if (id && gs.on) autoAnchor(api.g, id); // 前に作った工房とぶつからない所へ
  gs.check = id && gs.on ? ghostCheck(api.g, id, { running: gs.ran }) : null;
  // 燃料の畑が一度回ったら、残りの見本を出したままにする
  if (gs.check?.staged && gs.check.running && !gs.ran) {
    gs.ran = true;
    gs.show = true;
  }
  // 見本を出したときは、見本の所が見えるように盤を動かす（もう見えていれば動かさない）
  if (gs.show && gs.check) {
    gs.show = false;
    api.show?.([...gs.check.cells, ...gs.check.drops]);
  }
}

// 毎フレーム。4回/秒だけ見本と比べ、変わったときだけ欄を描き直す
export function goalTick(now, force = false) {
  if (!api) return;
  if (!force && now - gs.t < 250) return;
  gs.t = now;
  sync();
  const g = api.g;
  const c = gs.check;
  const sig = JSON.stringify([
    gs.id,
    gs.on,
    gs.ptr,
    g.world.research.got,
    agentCount(g),
    c && c.groups.map((gr) => gr.left),
    c && c.running,
    c && c.at,
    !!gs.moving,
    c && c.clear,
    c && c.setouts.length,
    Object.keys(g.bps ?? {}),
    gs.id ? 0 : [g.world.stats.launched, g.rec.bestLaunchHour],
  ]);
  if (!force && sig === gs.sig) return;
  gs.sig = sig;
  render();
}

// 手で素を落としたとき：落とす順の次へ
export function noteDrop(m) {
  const c = gs.check;
  if (!c || !c.drops.length) return;
  const order = dropOrder(c.drops);
  if (order[gs.ptr % order.length] === m) gs.ptr = (gs.ptr + 1) % order.length;
}

// ---- 名前と絵 ----
// お手本の図面（見本の工房の枠・入口と出口）
function guideBp(id) {
  return GUIDES[gs.id]?.blueprints?.find((b) => b.id === id) ?? null;
}
function bpOf(id) {
  return api.g.bps?.[id] ?? guideBp(id);
}
function pieceName(hand) {
  if (hand.kind === 'bp') return `${bpOf(hand.id)?.name ?? ''}の図面マス`;
  if (hand.kind === 'tool') {
    if (hand.id === 'feeder' && hand.feedM) return `${ALCH[hand.feedM].short}の仕入れ口`;
    if (hand.id === 'store' && hand.out) return `${ITEMS[hand.out].name}を出す倉庫`;
    return TOOLS[hand.id].name;
  }
  const a = ALCH[hand.id];
  if (hand.mode !== 'aether' && hand.mode !== 'rune') return a.short;
  let s = hand.mode === 'rune' ? `${ATTRS[hand.rune].name}の刻印の${a.short}` : `付与した${a.short}`;
  if (a.fixDir || a.dir) s += hand.dir > 0 ? '・口は右' : '・口は左';
  return s;
}
function drawPiece(ctx, hand, x, y, s) {
  if (hand.kind === 'bp') drawBlueprint(ctx, bpOf(hand.id), x, y, s);
  else if (hand.kind === 'tool') drawTool(ctx, hand.id === 'feeder' ? { k: 'feeder', m: hand.feedM, dir: hand.dir } : { k: hand.id, dir: hand.dir }, x, y, s);
  else if (hand.mode === 'aether' || hand.mode === 'rune') drawMachine(ctx, { m: hand.id, dir: hand.dir ?? 1, st: 'idle', mode: hand.mode, rune: hand.rune }, x, y, s, 0);
  else drawReagent(ctx, hand.id, x, y, s, hand.dir ?? 1);
}

// ---- 右の欄 ----
function render() {
  const box = document.querySelector('#goal-body');
  box.replaceChildren();
  const g = api.g;
  const r = currentResearch(g);
  if (!r) {
    if (LAST_CHAPTER_NOW < 6) {
      box.append(p('muted', `この版の研究は全部済んだ。${LAST_CHAPTER_NOW + 1}章からは次の版で遊べる`));
      return;
    }
    // クリアの後：工房は続く。星の種を上げ続けて、1時間の数を記録する
    box.append(el('div', 'goal-ch', '研究は全部済んだ'));
    box.append(p('goal-chaim', '工房はこのまま続く。星の種を天窓から上げ続けると、1時間に上げた数が記録に残る'));
    const head = el('div', 'goal-head');
    head.append(needChip('seed', `空へ ${g.world.stats.launched ?? 0}`), needChip('seed', `1時間の最高 ${g.rec.bestLaunchHour ?? 0}`));
    box.append(head);
    const again = el('button', 'btn small goal-toggle', '最後の場面をもう一度見る');
    again.addEventListener('click', () => api.ending?.());
    box.append(again);
    return;
  }
  const ch = CHAPTERS.find((c) => c.n === r.ch);
  const inCh = RESEARCH.filter((x) => x.ch === r.ch);
  box.append(el('div', 'goal-ch', `${r.ch}章 ${ch.name}・研究 ${inCh.indexOf(r) + 1}/${inCh.length}`));
  box.append(p('goal-chaim', CHAPTER_AIM[r.ch]));
  const head = el('div', 'goal-head');
  head.append(el('b', '', r.name));
  const got = g.world.research.got;
  for (const [id, n] of Object.entries(r.needs)) head.append(needChip(id, `${Math.min(n, got[id] ?? 0)}/${n}`, (got[id] ?? 0) >= n));
  box.append(head);
  const h = HINTS[r.id];
  if (h) {
    box.append(p('goal-aim', h.aim));
    const ul = el('ul', 'goal-how');
    for (const t of h.how) ul.append(el('li', '', t));
    box.append(ul);
  }
  if (gs.on && gs.check) box.append(stepsBox(gs.check));
  const t = el('button', 'btn small goal-toggle', gs.on ? '見本を隠す' : h?.tut ? '見本を出す' : '答えの例を見る');
  t.title = '盤に、動く形の見本を重ねる';
  t.addEventListener('click', () => {
    gs.on = !gs.on;
    gs.show = gs.on;
    api.sfx.open();
    goalTick(performance.now(), true);
  });
  box.append(t);
  if (gs.on && gs.check) {
    const mv = el('button', 'btn small goal-toggle', gs.moving ? '置く所を盤でクリック' : '見本を動かす');
    mv.title = '見本を盤の好きな所へ動かす。クリックで置き、右クリックか Esc でやめる';
    mv.classList.toggle('on', !!gs.moving);
    mv.addEventListener('click', () => (gs.moving ? ghostMoveEnd(false) : ghostMoveStart()));
    box.append(mv);
  }
}

// ---- 見本を動かす（⑤：作った工房を壊さず、空いた所に次の見本を置く） ----
function guideSize() {
  const rows = parseRows(GUIDES[gs.id].layout);
  return { w: Math.max(...rows.map((r) => r.length)), h: rows.length };
}
export function ghostMoving() {
  return !!gs.moving;
}
function ghostMoveStart() {
  gs.moving = { at: guideAnchor(api.g, gs.id) };
  api.toast('見本を置く所を盤でクリック。右クリックか Esc でやめる');
  goalTick(performance.now(), true);
}
// マウスのマスを見本の下の真ん中にする（床を合わせやすい）
export function ghostMoveTo(cell) {
  if (!gs.moving || !cell) return;
  const { w, h } = guideSize();
  gs.moving.at = [cell.x - Math.floor(w / 2), cell.y - h + 1];
}
export function ghostMoveEnd(ok) {
  if (!gs.moving) return;
  if (ok) {
    const f = fitAt(api.g, gs.id, gs.moving.at);
    if (!f.ok) {
      api.toast('ここには置けない。開いた区画の中に収める', 'ng');
      return;
    }
    setGuideAt(api.g, gs.id, gs.moving.at);
    gs.show = false;
    api.sfx.place();
    if (f.hits) api.toast(`ぶつかる物が ${f.hits} ある。赤い × の所は外す`, 'ng');
  }
  gs.moving = null;
  api.changed?.();
  goalTick(performance.now(), true);
}

function stepRow(drawFn, text, left, onPick, extra) {
  const row = el('div', `step${left === 0 ? ' done' : ''}`);
  const b = el('button', 'step-pick');
  b.append(slotCanvas(24, drawFn));
  b.append(el('span', 'step-text', text));
  b.append(el('em', '', left === 0 ? '済' : left > 0 ? `あと ${left}` : ''));
  if (onPick) b.addEventListener('click', onPick);
  else b.disabled = true;
  row.append(b);
  if (extra) row.append(extra);
  return row;
}

function stepsBox(c) {
  const g = api.g;
  const box = el('div', 'steps');
  box.append(el('div', 'steps-title', '見本のとおりに置く'));
  if (c.clear) {
    const all = el('button', 'btn small', 'まとめて外す');
    all.addEventListener('click', clearAll);
    box.append(stepRow((ctx, s) => crossArt(ctx, 0, 0, s), '見本と違う物を外す', c.clear, null, all));
    box.append(p('step-note', '前の工房を残したいときは、区画を開いて「見本を動かす」で空いた所へ'));
  }
  const short = c.agentsNeeded - agentCount(g);
  if (short > 0) box.append(p('step-warn', `付与剤が ${short} 足りない。ほかで付与して置いた物を外すと、付与剤が戻る`));
  const first = c.staged && !c.running; // 燃料の畑だけの段
  if (first) box.append(p('step-note', 'まず燃料の畑だけ置いて、↓ の所に落とす。エーテルが回ると、残りの見本が出る'));
  // 置く順（壁 → 見本の工房 → 図面 → ほかの物）。図面マスは、見本の工房を図面にしてから
  for (const gr of c.groups) {
    if (gr.hand?.kind === 'bp') {
      const made = !!g.bps?.[gr.hand.id];
      const bp = guideBp(gr.hand.id);
      if (bp) {
        const go = el('button', 'btn small gold', '枠を選ぶ');
        go.title = '見本の工房を囲んだ図面の机を開く';
        go.disabled = made;
        go.addEventListener('click', () => {
          const [ax, ay] = guideAnchor(api.g, gs.id);
          const rows = parseFrame(bp.layout);
          const x0 = ax + bp.frame[0];
          const y0 = ay + bp.frame[1];
          api.design({ x0, y0, x1: x0 + rows[0].length - 1, y1: y0 + rows.length - 1 }, bp.ports.map((q) => ({ ...q })));
        });
        box.append(stepRow((ctx, sz) => drawDesignDesk(ctx, 0, 0, sz), `図面の机で、見本の${bp.name}の工房を図面にする`, made ? 0 : 1, null, made ? null : go));
      }
      box.append(stepRow((ctx, sz) => drawPiece(ctx, gr.hand, 0, 0, sz), `${pieceName(gr.hand)}を置く`, gr.left, made ? () => api.select(gr.hand) : null, null));
      continue;
    }
    const pick = () => api.select(gr.hand);
    let extra = null;
    if (gr.tok === '#' && gr.left) {
      extra = el('button', 'btn small', 'まとめて置く');
      extra.title = '壁はただで何個でも置ける';
      extra.addEventListener('click', placeWalls);
    }
    const name = `${gr.sample ? '見本の工房に、' : ''}${pieceName(gr.hand)}を置く`;
    box.append(stepRow((ctx, s) => drawPiece(ctx, gr.hand, 0, 0, s), name, gr.left, pick, extra));
  }
  for (const so of c.setouts) {
    const fix = el('button', 'btn small', '合わせる');
    fix.addEventListener('click', () => {
      const f = g.world.f[idx(g.world, so.x, so.y)];
      if (f?.k === 'store') f.out = ITEM_ID[so.out];
      api.sfx.place();
      api.changed();
      goalTick(performance.now(), true);
    });
    box.append(stepRow((ctx, s) => drawTool(ctx, { k: 'store', dir: 1 }, 0, 0, s), `倉庫の出す物を${ITEMS[ITEM_ID[so.out]].name}にする`, 1, null, fix));
  }
  // 落とす：燃料の畑の段では最初の分、そのあとは止まったときに1回分だけ（2回分を重ねると詰まる）
  if (c.drops.length) {
    const order = dropOrder(c.drops);
    const row = el('div', 'step drops');
    const b = el('button', 'step-pick');
    order.forEach((m, k) => {
      const cv = slotCanvas(24, (ctx, s) => drawReagent(ctx, m, 0, 0, s));
      cv.classList.toggle('next', k === gs.ptr % order.length);
      b.append(cv);
      if (k < order.length - 1) b.append(el('span', 'arrow', '→'));
    });
    let what;
    if (!c.boot) what = c.built ? '↓ の所に、この順に落とす' : '形ができたら、↓ の所に、この順に落とす';
    else if (first) what = c.built ? `↓ の所に、この順に ${c.boot} 回落とす` : `燃料の畑ができたら、↓ の所に、この順に ${c.boot} 回落とす`;
    else what = '止まったら、↓ の所に、この順に1回分だけ落とす';
    b.append(el('span', 'step-text', what));
    b.title = '押すと、次に落とす素を持つ';
    b.addEventListener('click', () => api.select({ kind: 'alch', id: order[gs.ptr % order.length], mode: 'raw', dir: 1 }));
    row.append(b);
    box.append(row);
  }
  if (c.built) {
    const msg = first
      ? '燃料の畑ができた。落として、エーテルが回るのを待つ'
      : c.boot
        ? '形ができた。あとは待つ。止まったら、↓ の順に1回分だけ落とす'
        : c.drops.length
          ? '形ができた。あとは落として、研究机に入るのを見る'
          : '形ができた。研究机に入るのを見る';
    box.append(p('step-ok', msg));
  }
  return box;
}

function placeWalls() {
  const g = api.g;
  let n = 0;
  for (const c of gs.check?.cells ?? []) {
    if (c.tok !== '#' || c.state !== 'todo') continue;
    const hand = { kind: 'tool', id: 'wall' };
    if (placeCheck(g, c.x, c.y, hand).ok && placeAt(g, c.x, c.y, hand).ok) n += 1;
  }
  if (n) api.sfx.place();
  api.toast(n ? `壁を ${n} 置いた` : '置けるマスが無い。物が乗っている', n ? '' : 'ng');
  api.changed();
  goalTick(performance.now(), true);
}
function clearAll() {
  const g = api.g;
  let n = 0;
  let stuck = 0;
  for (const c of gs.check?.cells ?? []) {
    if (c.state !== 'clear' && c.state !== 'wrong') continue;
    if (removeAt(g, c.x, c.y).ok) n += 1;
    else stuck += 1;
  }
  if (n) api.sfx.remove();
  api.toast(stuck ? `${n} 外した。中身のある倉庫は残した。右で押すと中身ごと外せる` : `${n} 外した。手持ちに戻った`, stuck ? 'ng' : '');
  api.changed();
  goalTick(performance.now(), true);
}

// ---- 盤に重ねる ----
function crossArt(ctx, x, y, s) {
  ctx.save();
  ctx.strokeStyle = '#ff6b6b';
  ctx.lineWidth = Math.max(2, s * 0.12);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + s * 0.25, y + s * 0.25);
  ctx.lineTo(x + s * 0.75, y + s * 0.75);
  ctx.moveTo(x + s * 0.75, y + s * 0.25);
  ctx.lineTo(x + s * 0.25, y + s * 0.75);
  ctx.stroke();
  ctx.restore();
}

export function drawGhost(ctx, view, time) {
  const c = gs.check;
  if (!gs.on || !c) return;
  const cs = view.cs;
  if (gs.moving) {
    const gh = ghostOf(gs.id, gs.moving.at);
    const fit = fitAt(api.g, gs.id, gs.moving.at);
    const { w, h } = guideSize();
    ctx.save();
    ctx.globalAlpha = 0.55;
    for (const cell of gh.cells) {
      if (cell.tok === '.') continue;
      const px = view.ox + cell.x * cs;
      const py = view.oy + cell.y * cs;
      if (cell.tok === '#') {
        ctx.fillStyle = 'rgba(120,80,40,0.35)';
        ctx.fillRect(px + 1, py + 1, cs - 2, cs - 2);
        continue;
      }
      const hand = c.groups.find((gr) => gr.tok === cell.tok)?.hand;
      if (hand) drawPiece(ctx, hand, px, py, cs);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = !fit.ok ? '#d0342c' : fit.hits ? '#c77d14' : '#2e8a4f';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(view.ox + gs.moving.at[0] * cs, view.oy + gs.moving.at[1] * cs, w * cs, h * cs);
    ctx.setLineDash([]);
    ctx.restore();
    return;
  }
  ctx.save();
  for (const cell of c.cells) {
    if (cell.state === 'ok') continue;
    const px = view.ox + cell.x * cs;
    const py = view.oy + cell.y * cs;
    if (cell.state === 'clear') {
      ctx.fillStyle = 'rgba(255,80,80,0.18)';
      ctx.fillRect(px, py, cs, cs);
      crossArt(ctx, px, py, cs);
      continue;
    }
    const hand = gs.check.groups.find((gr) => gr.tok === cell.tok)?.hand;
    if (cell.tok === '#') {
      ctx.fillStyle = 'rgba(120,80,40,0.22)';
      ctx.fillRect(px + 1, py + 1, cs - 2, cs - 2);
    } else if (hand) {
      ctx.globalAlpha = 0.5;
      drawPiece(ctx, hand, px, py, cs);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = cell.state === 'wrong' ? '#d0342c' : 'rgba(110,60,200,0.85)';
    ctx.lineWidth = cell.state === 'wrong' ? 2 : 1;
    ctx.setLineDash([3, 3]);
    ctx.lineDashOffset = -((time * 8) % 6);
    ctx.strokeRect(px + 1.5, py + 1.5, cs - 3, cs - 3);
    ctx.setLineDash([]);
  }
  // 落とす所：次に落とす素を濃く、矢印を上下に揺らす
  if (c.drops.length) {
    const order = dropOrder(c.drops);
    const next = order[gs.ptr % order.length];
    const spots = new Map();
    for (const d of c.drops) {
      const k = `${d.x},${d.y}`;
      if (!spots.has(k)) spots.set(k, { x: d.x, y: d.y, ms: [] });
      if (!spots.get(k).ms.includes(d.m)) spots.get(k).ms.push(d.m);
    }
    for (const sp of spots.values()) {
      const on = sp.ms.includes(next);
      const m = on ? next : sp.ms[0];
      const px = view.ox + sp.x * cs;
      const py = view.oy + sp.y * cs;
      ctx.globalAlpha = on ? 0.75 : 0.3;
      drawReagent(ctx, m, px + cs * 0.15, py + cs * 0.15, cs * 0.7);
      ctx.globalAlpha = 1;
      if (!on) continue;
      const bob = Math.sin(time * 5) * cs * 0.12;
      ctx.fillStyle = '#fff6c9';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const ax = px + cs / 2;
      const ay = py - cs * 0.15 + bob;
      ctx.moveTo(ax - cs * 0.32, ay - cs * 0.42);
      ctx.lineTo(ax + cs * 0.32, ay - cs * 0.42);
      ctx.lineTo(ax, ay);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    }
  }
  ctx.restore();
}

// マウスの下の見本の一言（無ければ null）
export function ghostHover(x, y) {
  const c = gs.check;
  if (!gs.on || !c) return null;
  const d = c.drops.find((d) => d.x === x && d.y === y);
  if (d) {
    const order = dropOrder(c.drops.filter((e) => e.x === x && e.y === y));
    return `見本：ここに ${order.map((m) => ALCH[m].short).join('、')} を落とす`;
  }
  const cell = c.cells.find((e) => e.x === x && e.y === y);
  if (!cell || cell.state === 'ok') return null;
  if (cell.state === 'clear') return '見本：ここは空ける。右クリックで外す';
  const hand = c.groups.find((gr) => gr.tok === cell.tok)?.hand;
  const name = hand ? pieceName(hand) : '';
  return cell.state === 'wrong' ? `見本と違う：${name}を置く。右クリックで外す` : `見本：ここに${name}を置く`;
}
