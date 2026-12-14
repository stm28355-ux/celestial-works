// 図面の机の窓（C9・docs/decisions.md 5b）。盤の上で囲んだ枠の仕掛けを測って、図面にする。
// 枠のまわりのマスを押して入口・出口を決める。出口の素材は見当を付けて入れ、変えてもよい。
import { AE, ALCH, ITEMS, TOOLS } from '../core/data.js';
import { BP_MAX, SIDES, frameFromWorld, guessOut, measure, perMinute } from '../core/blueprint.js';
import { agentCount, bpNeeds, deleteBlueprint, makeBlueprint, matCount } from '../core/game.js';
import { parseCell } from '../core/world.js';
import { needChip } from './book.js';
import { el, p, slotCanvas } from './dom.js';
import { drawBlueprint, drawMachine, drawTool, paperArt } from './draw.js';
import { fmtRate, fmtSilver } from './format.js';
import { drawItem } from './items.js';

export const SIDE_NAME = { up: '上', right: '右', down: '下', left: '左' };
const WHY = {
  size: `枠は ${BP_MAX}×${BP_MAX} まで`,
  tool: '研究机・倉庫・天窓は、図面に入れられない',
  nest: '図面マスを入れた図面は、ほかの図面に入れられない',
  nobp: '知らない図面マスがある',
  ports: '出口が1つ要る。入口は3つまで、1つの面に1つまで',
  edge: '入口の内側のマスがふさがっていて、物を入れられない',
  noout: '測っても、出口から何も出なかった',
  item: '入口・出口の素材を選ぶ。出口のマスに何も届かないときは、見当が付かず空のままになる',
};

// ---- 図面の説明（右の欄と窓で同じ） ----
function silverChip(text) {
  const s = el('span', 'need-chip');
  s.append(
    slotCanvas(20, (g, z) => {
      g.fillStyle = '#e8e8f2';
      g.beginPath();
      g.arc(z / 2, z / 2, z * 0.4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#8d8da3';
      g.fillRect(z * 0.46, z * 0.3, z * 0.08, z * 0.4);
    }),
  );
  s.append(document.createTextNode(text));
  s.title = '銀';
  return s;
}
function machineChip(m, n) {
  const s = el('span', 'need-chip');
  s.append(slotCanvas(20, (g, z) => drawMachine(g, { m, dir: 1, st: 'idle', mode: 'aether' }, 0, 0, z, 0)));
  s.append(document.createTextNode(`×${n}`));
  s.title = ALCH[m].name;
  return s;
}
function toolChip(k, n) {
  const s = el('span', 'need-chip');
  s.append(slotCanvas(20, (g, z) => drawTool(g, { k, dir: 1 }, 0, 0, z)));
  s.append(document.createTextNode(`×${n}`));
  s.title = TOOLS[k].name;
  return s;
}
function bpChip(g, id, n) {
  const s = el('span', 'need-chip');
  s.append(slotCanvas(20, (c, z) => drawBlueprint(c, g.bps[id], 0, 0, z)));
  s.append(document.createTextNode(`×${n}`));
  s.title = `${g.bps[id]?.name ?? ''}の図面マス`;
  return s;
}
function row(label, chips) {
  const r = el('div', 'res-line bp-line');
  r.append(el('b', '', label));
  for (const c of chips) r.append(c);
  return r;
}
const rateText = (q) => fmtRate(perMinute(q));

// 測った働き：出る・入る・エーテル・銀
export function workLines(d) {
  const out = [];
  const outs = d.ports.filter((q) => q.kind === 'out');
  const ins = d.ports.filter((q) => q.kind === 'in');
  out.push(row('出る', outs.map((q) => needChip(q.item, `${SIDE_NAME[q.side]}へ ${rateText(q)}`))));
  if (ins.length) out.push(row('入る', ins.map((q) => needChip(q.item, `${SIDE_NAME[q.side]}から ${rateText(q)}`))));
  const extra = [];
  if (d.aether > 0) extra.push(needChip('aether', fmtRate(d.aether / (d.M / 120))));
  if (d.coins) extra.push(silverChip(`${d.coins > 0 ? '＋' : '−'}${fmtRate(Math.abs(d.coins) / (d.M / 120)).replace('/分', ' 銀/分')}`));
  if (extra.length) out.push(row('使う', extra));
  return out;
}
// 置くたびに使う物（外すと戻る）
export function costLine(g, d) {
  const chips = [];
  for (const [m, n] of Object.entries(d.cost.alch)) chips.push(machineChip(m, n));
  for (const [k, n] of Object.entries(d.cost.tool)) chips.push(toolChip(k, n));
  for (const [id, n] of Object.entries(d.cost.bp ?? {})) chips.push(bpChip(g, id, n));
  if (d.cost.agent) chips.push(needChip('aliquid', `${d.cost.agent}`));
  chips.push(needChip('paper', '1'));
  return row('中身', chips);
}

// 右の欄：手に持った図面マス
export function handLines(g, d) {
  const lines = [];
  lines.push(p('', '測った工房と同じ働きを、1マスでする。入口の隣の物を取り込み、出口の隣へ出す。エーテルは隣から使う'));
  lines.push(...workLines(d));
  lines.push(costLine(g, d));
  const nd = bpNeeds(g, d.id);
  const t = [`置くたびに中身と紙1つを使い、外すと全部戻る。紙は ${matCount(g, 'paper')}、付与剤は ${agentCount(g)}${nd.leaf ? `、金箔は ${matCount(g, 'leaf')}` : ''}`];
  if (nd.coins) t.push(`手持ちに無い中身は ${fmtSilver(nd.coins)}で買う`);
  lines.push(p('', t.join('。')));
  return lines;
}
// 右の欄：置いた図面マス（中にためている物）
export function cellLines(g, f, d) {
  const lines = [...workLines(d)];
  const held = [];
  for (const [side, n] of Object.entries(f.inb ?? {})) {
    const q = d.ports.find((e) => e.kind === 'in' && e.side === side);
    if (q && n > 0) held.push(needChip(q.item, amountText(q.item, n)));
  }
  for (const [side, n] of Object.entries(f.outb ?? {})) {
    const q = d.ports.find((e) => e.kind === 'out' && e.side === side);
    if (q && n > 0) held.push(needChip(q.item, amountText(q.item, n)));
  }
  if (held.length) lines.push(row('中に', held));
  return lines;
}
function amountText(id, n) {
  const ph = ITEMS[id].phase;
  if (ph === 'solid' || ph === 'powder') return `${n}`;
  if (ph === 'aether') return `${Math.floor((n / AE) * 10) / 10}`;
  return `${n}/8`;
}

// ---- 図面の机の窓 ----
// rect：{ x0, y0, x1, y1 }（盤のマス）。preset：入口・出口の初めの形（「今やること」から）
export function designWindow(ui, rect, preset = []) {
  const g = ui.g;
  const rows = frameFromWorld(g.world, rect.x0, rect.y0, rect.x1, rect.y1);
  const fw = rect.x1 - rect.x0 + 1;
  const fh = rect.y1 - rect.y0 + 1;
  const st = { ports: preset.map((q) => ({ ...q })), sel: null, res: null };
  const made = g.world.stats.made ?? {};
  const body = el('div', 'design');
  const left = el('div', 'design-left');
  const right = el('div', 'design-right');
  body.append(left, right);
  const cs = Math.max(24, Math.min(44, Math.floor(360 / (Math.max(fw, fh) + 2))));
  const cv = document.createElement('canvas');
  const dpr = window.devicePixelRatio || 1;
  cv.width = (fw + 2) * cs * dpr;
  cv.height = (fh + 2) * cs * dpr;
  cv.style.width = `${(fw + 2) * cs}px`;
  cv.style.height = `${(fh + 2) * cs}px`;
  cv.className = 'design-frame';
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const editor = el('div', 'design-editor');
  left.append(cv, editor);

  const ringOf = (cx, cy) => {
    if (cy === 0 && cx >= 1 && cx <= fw) return { side: 'up', at: cx - 1 };
    if (cy === fh + 1 && cx >= 1 && cx <= fw) return { side: 'down', at: cx - 1 };
    if (cx === 0 && cy >= 1 && cy <= fh) return { side: 'left', at: cy - 1 };
    if (cx === fw + 1 && cy >= 1 && cy <= fh) return { side: 'right', at: cy - 1 };
    return null;
  };
  const cellOf = (side, at) => {
    if (side === 'up') return [at + 1, 0];
    if (side === 'down') return [at + 1, fh + 1];
    if (side === 'left') return [0, at + 1];
    return [fw + 1, at + 1];
  };
  const portOn = (side) => st.ports.find((q) => q.side === side);

  function draw() {
    ctx.clearRect(0, 0, (fw + 2) * cs, (fh + 2) * cs);
    // まわりは少し濃い紙、枠の中は羊皮紙のマス（盤と同じ描き方）
    ctx.fillStyle = '#d6c49c';
    ctx.fillRect(0, 0, (fw + 2) * cs, (fh + 2) * cs);
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) paperArt(ctx, (x + 1) * cs, (y + 1) * cs, cs, x, y);
    const isW = (x, y) => rows[y]?.[x] === '#';
    rows.forEach((r, y) =>
      r.forEach((tok, x) => {
        const px = (x + 1) * cs;
        const py = (y + 1) * cs;
        if (tok === '.') return;
        if (tok.startsWith('図')) return drawBlueprint(ctx, g.bps[tok.slice(1)], px, py, cs);
        const { f } = parseCell(tok);
        if (!f) return;
        if (f.t === 'wall') drawTool(ctx, 'wall', px, py, cs, { bx: x, by: y, nb: { u: isW(x, y - 1), d: isW(x, y + 1), l: isW(x - 1, y), r: isW(x + 1, y) } });
        else if (f.t === 'alc') drawMachine(ctx, { ...f, st: 'idle' }, px, py, cs, 0);
        else drawTool(ctx, f, px, py, cs);
      }),
    );
    // まわりのマス（押せる所は点線）
    for (const side of SIDES) {
      const n = side === 'up' || side === 'down' ? fw : fh;
      for (let at = 0; at < n; at++) {
        const [cx, cy] = cellOf(side, at);
        const px = cx * cs;
        const py = cy * cs;
        ctx.strokeStyle = 'rgba(74,52,32,0.45)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(px + 2.5, py + 2.5, cs - 5, cs - 5);
        ctx.setLineDash([]);
      }
      const q = portOn(side);
      if (q) {
        const [cx, cy] = cellOf(side, q.at);
        portArt(ctx, q, cx * cs, cy * cs, cs);
      }
    }
    if (st.sel) {
      const [cx, cy] = cellOf(st.sel.side, st.sel.at);
      ctx.strokeStyle = '#7a3fd0';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(cx * cs + 1.5, cy * cs + 1.5, cs - 3, cs - 3);
    }
    // 枠
    ctx.strokeStyle = '#2f5d9a';
    ctx.lineWidth = 2;
    ctx.strokeRect(cs - 1, cs - 1, fw * cs + 2, fh * cs + 2);
  }

  cv.addEventListener('pointerdown', (e) => {
    const r = cv.getBoundingClientRect();
    const cx = Math.floor((e.clientX - r.left) / cs);
    const cy = Math.floor((e.clientY - r.top) / cs);
    const hit = ringOf(cx, cy);
    if (!hit) return;
    const q = portOn(hit.side);
    if (q && q.at !== hit.at) q.at = hit.at; // 同じ面の口は動かす
    st.sel = hit;
    ui.sfx?.place();
    changed();
  });

  function setKind(kind) {
    const { side, at } = st.sel;
    const old = portOn(side);
    st.ports = st.ports.filter((q) => q.side !== side);
    if (kind === 'none') return changed();
    if (kind === 'in' && st.ports.filter((q) => q.kind === 'in').length >= 3) {
      ui.toast('入口は3つまで', 'ng');
      if (old) st.ports.push(old);
      return changed();
    }
    let item = old && old.kind === kind ? old.item : null;
    if (kind === 'out' && !item) item = guessOut(rows, [...st.ports, { side, at, kind: 'out', item: null }], side, g.bps);
    st.ports.push({ side, at, kind, item });
    changed();
  }
  function setItem(id) {
    const q = portOn(st.sel.side);
    if (q) q.item = id;
    changed();
  }

  function renderEditor() {
    editor.replaceChildren();
    if (!st.sel) {
      editor.append(p('muted', '枠のまわりの点線のマスを押して、入口か出口にする。1つの面に1つまで、入口は3つまで'));
      return;
    }
    const q = portOn(st.sel.side);
    editor.append(el('b', '', `${SIDE_NAME[st.sel.side]}の面`));
    const kinds = el('div', 'design-kinds');
    for (const [k, label] of [
      ['none', 'なし'],
      ['in', '入口'],
      ['out', '出口'],
    ]) {
      const b = el('button', `btn small kind-${k}`, label);
      b.classList.toggle('on', (q?.kind ?? 'none') === k);
      b.prepend(slotCanvas(16, (c, z) => kindArt(c, k, z)));
      b.addEventListener('click', () => setKind(k));
      kinds.append(b);
    }
    editor.append(kinds);
    if (!q) return;
    editor.append(p('muted', q.kind === 'in' ? '入口から入れる素材' : '出口から出す素材。ほかの物は通さない'));
    const pick = el('div', 'design-items');
    const ids = Object.keys(ITEMS).filter((id) => (q.kind === 'out' || id !== 'aether') && (made[id] || id === q.item || ui.trial));
    for (const id of ids) {
      const b = el('button', 'mini');
      b.classList.toggle('on', q.item === id);
      b.title = ITEMS[id].name;
      b.append(slotCanvas(24, (c, z) => drawItem(c, id, 0, 0, z)));
      b.addEventListener('click', () => setItem(id));
      pick.append(b);
    }
    editor.append(pick);
  }

  function renderResult() {
    right.replaceChildren();
    right.append(el('h3', '', '測った1分の働き'));
    const r = st.res;
    if (!r || !r.ok) {
      right.append(p('ng', WHY[r?.why ?? 'ports'] ?? '測れない'));
    } else {
      right.append(...workLines(r));
      right.append(el('h3', '', '置くたびに使う'));
      right.append(costLine(g, r));
      right.append(p('muted', '外すと全部戻る。エーテルは図面マスの隣から使う'));
    }
    const mk = el('button', 'btn gold', '図面にする');
    mk.disabled = !r?.ok;
    mk.addEventListener('click', () => {
      const d = makeBlueprint(g, rows, st.ports, null, null);
      if (!d.ok) return;
      ui.closeModal();
      ui.onBlueprint(d.id);
    });
    right.append(mk);
  }

  function changed() {
    if (st.ports.some((q) => !q.item)) st.res = { ok: false, why: 'item' };
    else st.res = measure(rows, st.ports, g.bps);
    draw();
    renderEditor();
    renderResult();
  }

  const top = p('', `枠の中の ${fw}×${fh} マスの仕掛けを、1マスの図面マスにまとめる。測るときは、入口に素材を足し続け、足りないエーテルは外から足して数える`);
  ui.openModal('図面の机', [top, body]);
  changed();
}

// 入口・出口の絵（まわりのマス）：素材の絵と、枠へ向かう緑の三角（入口）か外へ向かう金の三角（出口）
function portArt(ctx, q, x, y, s) {
  ctx.save();
  ctx.fillStyle = q.kind === 'in' ? 'rgba(127,224,160,0.18)' : 'rgba(255,211,107,0.18)';
  ctx.fillRect(x + 2, y + 2, s - 4, s - 4);
  if (q.item) drawItem(ctx, q.item, x + s * 0.22, y + s * 0.22, s * 0.56);
  ctx.restore();
  const rot = { up: Math.PI, down: 0, left: Math.PI / 2, right: -Math.PI / 2 }[q.side]; // 枠へ向かう向き
  ctx.save();
  ctx.translate(x + s / 2, y + s / 2);
  ctx.rotate(rot + (q.kind === 'out' ? Math.PI : 0));
  // 下を指す三角を、向かう先の縁に描く
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, s * 0.26);
  ctx.lineTo(s * 0.2, s * 0.26);
  ctx.lineTo(0, s * 0.46);
  ctx.closePath();
  ctx.fillStyle = q.kind === 'in' ? '#7fe0a0' : '#ffd36b';
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}
function kindArt(ctx, k, s) {
  if (k === 'none') {
    ctx.strokeStyle = '#8d8da3';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(s * 0.2, s * 0.2, s * 0.6, s * 0.6);
    return;
  }
  ctx.beginPath();
  if (k === 'in') {
    ctx.moveTo(s * 0.15, s * 0.25);
    ctx.lineTo(s * 0.85, s * 0.25);
    ctx.lineTo(s * 0.5, s * 0.8);
  } else {
    ctx.moveTo(s * 0.15, s * 0.75);
    ctx.lineTo(s * 0.85, s * 0.75);
    ctx.lineTo(s * 0.5, s * 0.2);
  }
  ctx.closePath();
  ctx.fillStyle = k === 'in' ? '#7fe0a0' : '#ffd36b';
  ctx.fill();
}

// 図面を捨てる（置いてある・ほかの図面に入っていると捨てられない）
export function dropBlueprint(ui, id) {
  const r = deleteBlueprint(ui.g, id);
  if (!r.ok) ui.toast(r.why === 'placed' ? '盤に置いてある図面は捨てられない。先に外す' : 'ほかの図面に入っている図面は捨てられない', 'ng');
  return r.ok;
}
