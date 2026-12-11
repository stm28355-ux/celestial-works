// 工房の盤と状態。配置の文字列（書き出し・貼り付け・テストのお手本）もここ。
//
// 盤は横 W・縦 H のマス。y は上から下へ増える（下が床）。1マスには
//   f[i]：据え付けの物（壁・道具・手で置いた錬金素材）か null
//   c[i]：流れる物（普通の素材・流す素の錬金素材・液体・気体・エーテル）か null
// を持つ。格子のマスだけは、据え付けと流れる物（液体・気体・エーテル）が同じマスに入れる。
//
// c[i] の形
//   固体・粉   { id }            例 { id: 'stem' }
//   液体・気体 { id, amt }       amt は 1〜8
//   素の錬金素材 { re, dir }      仕入れ口から落ちてきた物（1回働いて消える）
// f[i] の形
//   壁         { t: 'wall' }
//   錬金素材   { t: 'alc', m, mode: 'aether'|'rune', rune, dir }
//   道具       { t: 'tool', k, dir, ... }

import { AE, ALCH, ATTRS, FLUID_FULL, ITEMS, TOOLS } from './data.js';

export const DEFAULTS = { beatLen: 4, coins: 200 };

export function createWorld(W, H, opts = {}) {
  return {
    W,
    H,
    c: new Array(W * H).fill(null),
    f: new Array(W * H).fill(null),
    tick: 0,
    beatLen: opts.beatLen ?? DEFAULTS.beatLen,
    coins: opts.coins ?? DEFAULTS.coins,
    research: opts.research ?? { needs: {}, got: {} },
    stats: { made: {}, sold: {}, earned: 0, spent: 0, aetherMade: 0, aetherUsed: 0, delivered: {} },
    events: [],
  };
}

export const idx = (w, x, y) => y * w.W + x;
export const inside = (w, x, y) => x >= 0 && y >= 0 && x < w.W && y < w.H;

// ---- 配置の文字列 ----
// 行は上から。マスは空白で区切る。
//   .   空き          #   壁
//   茎  普通の素材（固体・粉）      水8  液体・気体・エーテルと量（量を省くと 8）
//   !玉 素の錬金素材（流れる）      !笛> 向きつき
//   *火 付与した錬金素材            @水鱗 刻印（属性＋錬金素材）
//   売 机 格 倉 天   道具           坂> 坂<   仕:玉  仕:笛<（仕入れ口と落とす物）
//   格水8 のように、格子のマスに液体を入れてもよい
//   図1 図面マス（図面の名前）

const ITEM_BY_TOKEN = new Map(Object.entries(ITEMS).map(([id, d]) => [d.token, id]));
const ITEM_TOKENS = [...ITEM_BY_TOKEN.keys()].sort((a, b) => b.length - a.length);
const ALCH_BY_TOKEN = new Map(Object.entries(ALCH).map(([id, d]) => [d.token, id]));
const ATTR_BY_CHAR = new Map(Object.entries(ATTRS).map(([id, d]) => [d.name[0], id]));
const TOOL_BY_TOKEN = new Map(Object.entries(TOOLS).map(([id, d]) => [d.token, id]));

function parseDir(s) {
  if (s === '<') return -1;
  return 1;
}

function parseAlchToken(s) {
  // 例 '火' / '笛>' / '笛<'
  let dir = 1;
  let body = s;
  if (body.endsWith('>') || body.endsWith('<')) {
    dir = parseDir(body.at(-1));
    body = body.slice(0, -1);
  }
  const m = ALCH_BY_TOKEN.get(body);
  if (!m) throw new Error(`知らない錬金素材です：${s}`);
  return { m, dir };
}

function parseContent(s) {
  if (s.startsWith('!')) {
    const { m, dir } = parseAlchToken(s.slice(1));
    return { re: m, dir };
  }
  for (const tok of ITEM_TOKENS) {
    if (!s.startsWith(tok)) continue;
    const rest = s.slice(tok.length);
    const id = ITEM_BY_TOKEN.get(tok);
    if (id === 'aether') {
      // エーテルは 1 単位で書く（細かい分は小数。例 エ2.5）
      if (rest !== '' && !/^\d+(\.\d+)?$/.test(rest)) continue;
      const amt = Math.round((rest === '' ? FLUID_FULL : Number(rest)) * AE);
      if (amt < 1 || amt > FLUID_FULL * AE) throw new Error(`エーテルの量は 8 まで：${s}`);
      return { id, amt };
    }
    if (rest !== '' && !/^\d+$/.test(rest)) continue;
    const ph = ITEMS[id].phase;
    if (ph === 'solid' || ph === 'powder') {
      if (rest !== '') throw new Error(`固体・粉に量は付けません：${s}`);
      return { id };
    }
    const amt = rest === '' ? FLUID_FULL : Number(rest);
    if (amt < 1 || amt > FLUID_FULL) throw new Error(`量は 1〜8：${s}`);
    return { id, amt };
  }
  throw new Error(`知らないマスです：${s}`);
}

export function parseCell(tok) {
  if (tok === '.') return { f: null, c: null };
  if (tok === '#') return { f: { t: 'wall' }, c: null };
  if (tok.startsWith('*')) {
    const { m, dir } = parseAlchToken(tok.slice(1));
    return { f: { t: 'alc', m, mode: 'aether', rune: null, dir }, c: null };
  }
  if (tok.startsWith('@')) {
    const rune = ATTR_BY_CHAR.get(tok[1]);
    if (!rune) throw new Error(`知らない属性です：${tok}`);
    const { m, dir } = parseAlchToken(tok.slice(2));
    return { f: { t: 'alc', m, mode: 'rune', rune, dir }, c: null };
  }
  if (tok.startsWith('仕')) {
    const [, rest = '玉'] = tok.split(':');
    const { m, dir } = parseAlchToken(rest);
    return { f: makeTool('feeder', { m, dir }), c: null };
  }
  // 図面マス：'図' ＋ 図面の名前（id）
  if (tok.startsWith('図') && tok.length > 1) {
    return { f: { t: 'bp', id: tok.slice(1), p: 0, inb: {}, outb: {}, st: 'idle' }, c: null };
  }
  // 倉庫：'倉' か '倉:液'（出す物）
  if (tok.startsWith('倉:')) {
    const out = ITEM_BY_TOKEN.get(tok.slice(2));
    if (!out) throw new Error(`知らない素材です：${tok}`);
    return { f: makeTool('store', { out }), c: null };
  }
  if (tok.startsWith('坂')) {
    return { f: makeTool('slope', { dir: parseDir(tok[1] ?? '>') }), c: null };
  }
  if (tok.startsWith('格')) {
    const rest = tok.slice(1);
    return { f: makeTool('grate'), c: rest ? parseContent(rest) : null };
  }
  const tool = TOOL_BY_TOKEN.get(tok);
  if (tool) return { f: makeTool(tool), c: null };
  return { f: null, c: parseContent(tok) };
}

export function makeTool(k, extra = {}) {
  const t = { t: 'tool', k, dir: 1, ...extra };
  if (k === 'store') {
    t.stock = {};
    t.out = extra.out ?? null;
  }
  if (k === 'sell' || k === 'desk' || k === 'store') t.fl = {}; // 液体・気体の端数
  return t;
}

export function fromLayout(text, opts = {}) {
  const rows = text
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.length > 0)
    .map((r) => r.split(/\s+/));
  const H = rows.length;
  const W = Math.max(...rows.map((r) => r.length));
  const w = createWorld(W, H, opts);
  rows.forEach((r, y) => {
    r.forEach((tok, x) => {
      const { f, c } = parseCell(tok);
      w.f[idx(w, x, y)] = f;
      w.c[idx(w, x, y)] = c;
    });
  });
  return w;
}

const DIR_CHAR = (d) => (d < 0 ? '<' : '>');

function alchToken(m, dir, fixed = false) {
  return ALCH[m].token + (ALCH[m].dir || (fixed && ALCH[m].fixDir) ? DIR_CHAR(dir) : '');
}

export function contentToken(c) {
  if (!c) return '';
  if (c.re) return '!' + alchToken(c.re, c.dir);
  const d = ITEMS[c.id];
  if (d.phase === 'solid' || d.phase === 'powder') return d.token;
  if (c.id === 'aether') return d.token + (c.amt === FLUID_FULL * AE ? '' : String(c.amt / AE));
  return d.token + (c.amt === FLUID_FULL ? '' : String(c.amt));
}

export function cellToken(f, c) {
  if (!f) return c ? contentToken(c) : '.';
  if (f.t === 'wall') return '#';
  if (f.t === 'bp') return '図' + f.id;
  if (f.t === 'alc') {
    if (f.mode === 'rune') return '@' + ATTRS[f.rune].name[0] + alchToken(f.m, f.dir, true);
    return '*' + alchToken(f.m, f.dir, true);
  }
  if (f.k === 'feeder') return '仕:' + alchToken(f.m, f.dir);
  if (f.k === 'slope') return '坂' + DIR_CHAR(f.dir);
  if (f.k === 'grate') return '格' + contentToken(c);
  if (f.k === 'store' && f.out) return '倉:' + ITEMS[f.out].token;
  return TOOLS[f.k].token;
}

export function toLayout(w, x0 = 0, y0 = 0, x1 = w.W - 1, y1 = w.H - 1) {
  const lines = [];
  for (let y = y0; y <= y1; y++) {
    const row = [];
    for (let x = x0; x <= x1; x++) row.push(cellToken(w.f[idx(w, x, y)], w.c[idx(w, x, y)]));
    lines.push(row.join(' '));
  }
  return lines.join('\n');
}

// 流れる物の合計（液体・気体は量、固体・粉・素は1つ）。量が勝手に増減しないことのテスト用。
export function totals(w) {
  const t = {};
  for (const c of w.c) {
    if (!c) continue;
    const k = c.re ? '!' + c.re : c.id;
    t[k] = (t[k] ?? 0) + (c.id === 'aether' ? c.amt / AE : (c.amt ?? 1));
  }
  return t;
}
