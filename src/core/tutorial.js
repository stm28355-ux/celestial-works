// 「今やること」と見本（③の感想：何をさせたいのか分からない）。
// 研究ごとに、ねらい（1行）と、仕掛けの決まり（2〜5行）。
// 見本はお手本のボット（guides.js）と同じ形を盤に重ねる。ボットで動くと確かめた形なので、写せば必ず動く。
// 付与のつるまで（1章と、2章の初めの2つ）は見本を最初から出す。その後は「答えの例を見る」で出す。

import { ALCH } from './data.js';
import { RUN_AETHER, guideAether, handOf, parseRows } from './bot.js';
import { GUIDES } from './guides.js';
import { cellToken, idx } from './world.js';
import { SEC_H } from './progress.js';

export const CHAPTER_AIM = {
  1: '素の錬金素材を手で落として、何が起きるかを覚える章。自動で回るのは2章から',
  2: '付与して置いた錬金素材は、エーテルで働き続ける。手を離しても回る工房を作る章',
  3: '物を横と上へ運んで、工房を広く使う章',
  4: 'ゼリーで2つの素材を1つに合わせる章。合わせる2つを、ゼリーの隣へ同時に届ける',
  5: '鉛を金に変えて、金箔で刻印を付ける章。刻印した錬金素材は、決めた属性の物にだけ働く',
  6: '星の雫・星の核・星の種と、図面マスを重ねて合わせる最後の章。星の種を天窓から空へ上げる',
};

// tut：見本を最初から出す
export const HINTS = {
  water: {
    tut: true,
    aim: '水玉を研究机に落として、水を届ける',
    how: ['水玉は止まると、はじけて水になる', '研究机は、落ちてきた物を受け取る。隣で止まっている物は入らない', '壁で縦の穴を作ると、落とした物がそれない'],
  },
  stem: {
    tut: true,
    aim: '水の中につるを落として、茎を作る',
    how: ['先に水玉を落として、穴の底に水をためる', 'つるは水に沈み、隣の水を 8 吸うと、その場で茎になる', '茎は下の研究机に入る'],
  },
  fiber: {
    tut: true,
    aim: '茎を石刃で切って、繊維にする',
    how: ['左の穴に水玉、つるの順に落として、茎を作る', '右の穴に石刃を落とす。石刃は隣の物を1回切る', '切った繊維が研究机に入る'],
  },
  ice: {
    tut: true,
    aim: '水を鱗で冷やして、氷にする',
    how: ['水玉を落として、水をためる', '鱗は隣を1段固める。満杯 8 の水は氷になる'],
  },
  ash: {
    tut: true,
    aim: '茎を火種で燃やして、灰にする',
    how: ['水玉、つるの順に落として茎を作ってから、火種を落とす', '火種は水に触れると、水と一緒に消える', '燃えると灰と紫のもやが出る。もやはエーテル。灰は粉なので、斜めに崩れる'],
  },
  furnace: {
    tut: true,
    aim: '付与した火種で、茎を燃やし続ける',
    how: ['E で「付与して置く」にして、火種を置く。付与剤を1つ使う', '付与した物は消えずに、拍ごとに働き続ける', 'つる、水玉の順に落とすと、炉の隣で茎になって燃える'],
  },
  vine: {
    tut: true,
    aim: '付与したつるで、茎を作り続ける',
    how: [
      '付与した物は、隣のエーテルを使って働く',
      'エーテルは、壁で囲った空きマスを伝って届く',
      '左の畑：茎を石刃が切り、繊維が炉に落ちて燃え、エーテルが出続ける',
      '右のつるは、真上の研究机へ茎を伸ばす',
      '最初の茎だけは手で：つる、水玉の順に落とす',
    ],
  },
  farm: { aim: '茎を切って、繊維を作り続ける', how: ['右のつるにも石刃を付けて、切った繊維を研究机へ落とす', '付与した石刃は、切った物を反対の横へはじく'] },
  agent: {
    aim: 'エーテル液を作る',
    how: ['小部屋：4方を壁や付与した物で囲った、1マスの空き', '炉の隣の小部屋にエーテルが 6 以上たまると、隣の鱗が液にする', '液は下の研究机へ落ちる。倉庫にためると付与剤になる。8 で1つ'],
  },
  loop: { aim: '繊維と氷を、両方作り続ける', how: ['水玉の口の水を、上の鱗が氷にする', '氷の所は、畑が回ってエーテルが出てから置く'] },
  sand: { aim: '星砂を落として、砂を作る', how: ['星砂は止まると、砂にばらける'] },
  glass: { aim: '砂を溶かして、ガラスにする', how: ['仕入れ口が星砂を炉の上へ落とす。砂は溶けたガラスになる', '格子は液体を通し、固体は止める', '鱗が冷やしてガラスにする'] },
  pane: { aim: 'ガラスを切って、ガラス板にする', how: ['研究机の上で鱗がガラスを固め、隣の石刃が板に切る'] },
  carry: { aim: '氷を上へ運んで、研究机に届ける', how: ['羽は、上の列の物を昇らせる', '角笛は、口の前の物を横へ射出する'] },
  works: { aim: 'ガラス板と繊維を、両方作る', how: ['2つの工房を並べる。燃料の畑も2つ'] },
  paper: {
    aim: '繊維と水を、ゼリーで紙に合わせる',
    how: [
      'ゼリーは、隣の2つが合わせ表の組になると、1つに合わせる',
      '研究机は紙しか受け取らないので、繊維は研究机の上で止まる',
      '止まった繊維の隣にゼリー、反対の隣に水をためる',
      'できた紙は繊維のいたマスに出て、研究机に落ちる',
    ],
  },
  bp: {
    aim: 'ガラス板の工房を図面にして、図面マスを3つ並べる',
    how: [
      '燃料の畑と、下のガラス板の工房の見本を組む。見本は壁で囲まれていて動かない、図面にするための形',
      '畑に素を落として動かしてから、図面の机で見本の工房を枠で囲み、下の出口をガラス板にして測る',
      '図面マスは、測った工房と同じ働きを1マスでする。置くたびに中の錬金素材と紙1つを使い、外すと戻る',
      '図面マスは隣の通り道からエーテルを取り、下の研究机へ板を出す',
    ],
  },
  cloth: {
    aim: '繊維と繊維を、ゼリーで布に合わせる',
    how: ['ゼリーの左右に、別々のつるの繊維を落とす', '2つとも固体のときは、右の物のマスに出る。右の縦穴の下に研究机'],
  },
  crystal: {
    aim: 'エーテル液を固めて、エーテル結晶にする',
    how: ['小部屋の下を倉庫にして、エーテル液をためる', '倉庫をクリックして、出す物をエーテル液にする。下の穴に 8 たまると、隣の鱗が結晶にする'],
  },
  stardust: { aim: '結晶を砕いて、星屑にする', how: ['研究机の上で止まった結晶を、付与した星砂が砕く', '星屑は粉。囲っておかないと崩れる'] },
  vial: {
    aim: 'ガラスとエーテル液を、ゼリーで星の瓶に合わせる',
    how: ['右上の仕入れ口の星砂を炉が溶かし、溶けたガラスは縦穴を落ちる', 'ガラスは研究机の上で止まる。ゼリーの反対の隣に、倉庫からエーテル液を出す'],
  },
  lens: {
    aim: 'ガラス板と星屑を、ゼリーで星のレンズに合わせる',
    how: [
      '鱗は小部屋と縦穴の両方に働く。縦穴の溶けたガラスはガラスになって落ちる',
      '研究机の上のガラスを、右の石刃が板に切る。左はゼリーなので、はじかれない',
      'エーテル液の穴は、結晶にしてから下の星砂で星屑に砕く',
    ],
  },
  works4: { aim: 'レンズと布を、両方作る', how: ['レンズの工房の右に、布の所を足す', '右の下の区画を2つ買って広げる'] },
  gold: {
    aim: '鉛を、付与した賢者の石で金に変える',
    how: [
      '仕入れ口の鉛は縦穴を落ちて、研究机の上で止まる。鉛は付与できない錬金素材',
      '隣の付与した賢者の石が、1拍に1つずつ鉛を金に変える。金は研究机に入る',
      '4章の倉庫と重ならないよう、5章の見本は左の端に置く',
    ],
  },
  gdust: { aim: '金を、星砂で金粉に砕く', how: ['金の工房の右に付与した星砂を足す', '星砂へのエーテルは、研究机の下を回して届ける'] },
  leaf: { aim: '金を、石刃で金箔に切る', how: ['金粉の工房の星砂を、石刃に替える', 'できた金箔で刻印を付けられるようになる'] },
  thread: {
    aim: '金粉と繊維を、金の刻印のゼリーで金糸に合わせる',
    how: [
      '手持ちのゼリーを選び、置き方の「刻印して置く」で金を選ぶ。付与剤1つと金箔1つを使う',
      '金の刻印のゼリーは、金の物を含む組だけ合わせる。繊維が2つ並んでも布にしない',
      '鉛は縦穴にたまって上の通り道をふさぐので、右へのエーテルは右の端の列を回す',
    ],
  },
  elixir: { aim: '水を、付与した賢者の石で命の水に変える', how: ['泉の口の水が細い穴にたまる', '隣の付与した賢者の石が、満杯の水を命の水に変える。命の水は下の研究机に入る'] },
  brocade: {
    aim: '金糸と布を、錦の図面マスで錦に合わせる',
    how: [
      '上に金糸と錦の見本の工房を組み、図面の机でそれぞれ図面にする',
      '左の2本のつるの繊維をゼリーが布に合わせる。布は錦の図面マスの上で止まる',
      '金糸の図面マスは下へ金糸を出し、坂が錦の図面マスの右へ運ぶ',
      '錦の図面マスは布と金糸だけを受け取る。繊維は受け取らないので上に残る',
    ],
  },
  works5: { aim: '錦と命の水を、両方作る', how: ['錦の工房の右に、命の水の所を足す'] },
  drop: {
    aim: '星の瓶と命の水を、雫の図面マスで星の雫に合わせる',
    how: [
      '左上は付与剤の部屋。エーテル液が下の倉庫にたまる',
      '上の見本の工房で、エーテル液から星の瓶を作り、図面の机で図面にする。図面にした後は見本を外してよい',
      '瓶の図面マスは左からエーテル液を受け取り、下へ星の瓶を出す',
      '雫の図面マスは上から星の瓶、右から命の水を受け取る。命の水の穴の上はふさぎ、エーテルを入れない',
    ],
  },
  core: {
    aim: '星の雫と星のレンズを、核の図面マスで星の核に合わせる',
    how: [
      '雫の工房は動かしたまま、右に足す',
      '星屑の図面マスがエーテル液を星屑にし、レンズの図面マスがガラス板と合わせて星のレンズにする',
      '核の図面マスは上から星の雫、左から星のレンズを受け取り、下の研究机へ星の核を出す',
    ],
  },
  seed: {
    aim: '星の核と錦を、種の図面マスで星の種に合わせる',
    how: [
      '右の区画を2つ買い、核の工房の右に錦の工房を並べる',
      '核は坂で右へ運ぶ。種の図面マスは左から星の核、上から錦を受け取る',
      '種の図面マスは下の研究机へ星の種を出す',
    ],
  },
  sky: {
    aim: '星の種を、天窓から空へ上げる',
    how: [
      '研究机は星の種を受け取らない。天窓に入った星の種を数える',
      '天窓は、いちばん上の段にだけ置ける。星のレンズ4つと金箔4つで作る',
      '上の区画は、銀と布・ガラス板・錦で買う。図面マスの出口の下に倉庫を置くと、品物だけをためられる。研究机を売り口に替えると銀にできる',
      'エーテルを刻印した羽が星の種だけを上げる。羽は8マスまで。角笛で隣の列の羽へ渡し、ジグザグに上げる',
      '種を合わせるゼリーは最後に置く。羽の列の上までエーテルが満ちる前に種が来ると、上の羽がエーテル切れで止まる',
    ],
  },
};

// 置く順：壁 → 道具 → 付与した錬金素材 → 図面マス（見本の工房を図面にしてから）
function rank(tok) {
  if (tok === '#') return 0;
  if (tok.startsWith('図')) return 3;
  if (tok.startsWith('*') || tok.startsWith('@')) return 2;
  return 1;
}

// 見本の形：{ at, cells: [{ x, y, tok }], drops: [{ x, y, m, t }], boot }。drops は落とす順
export function ghostOf(id, at) {
  const gd = GUIDES[id];
  if (!gd) return null;
  const [ax, ay] = at ?? gd.at;
  const cells = [];
  // 燃料の畑のあるお手本：最初の段（燃料の畑だけ）に無いマスは later（畑が回ってから置く）
  const st0 = gd.gen ? parseRows(gd.stages[0].layout) : null;
  // 見本の工房（図面にする枠の中）は sample（図面マスより先に置く）
  const frames = (gd.blueprints ?? []).filter((b) => b.frame).map((b) => {
    const rows = parseRows(b.layout);
    return [b.frame[0], b.frame[1], b.frame[0] + rows[0].length - 1, b.frame[1] + rows.length - 1];
  });
  parseRows(gd.layout).forEach((row, dy) =>
    row.forEach((tok, dx) => {
      const sample = frames.some(([x0, y0, x1, y1]) => dx >= x0 && dx <= x1 && dy >= y0 && dy <= y1);
      // 見本の工房も、燃料の畑が回ってから置く
      cells.push({ x: ax + dx, y: ay + dy, tok, later: !!st0 && (st0[dy]?.[dx] !== tok || (sample && tok !== '#')), sample });
    }),
  );
  // 最初に手で落とす物（段に分けたお手本は、最初の段の落とす物）
  const src = gd.stages ? gd.stages[0].drops : gd.drops;
  const drops = [];
  for (const d of src ?? []) for (const [m, t] of d.seq) drops.push({ x: ax + d.x, y: ay + d.y, m, t: t + (d.start ?? 0) });
  drops.sort((a, b) => a.t - b.t);
  // boot：最初だけ手で落とす回数（燃料の畑を動かす）。0 なら研究が済むまで落とし続ける
  const boot = gd.stages ? Math.max(...(src ?? []).map((d) => d.times)) : 0;
  return { at: [ax, ay], cells, drops, boot };
}

// 見本と今の盤を比べる。
// cells の state：ok 合っている / todo まだ置いていない / wrong 違う物がある / clear 空けるマスに物がある
// groups：置く物ごとの残り（置く順）
// opt.running：燃料の畑がもう回った（画面が覚えておく）
export function ghostCheck(g, id, opt = {}) {
  const at = guideAnchor(g, id);
  const gh = ghostOf(id, at);
  if (!gh) return null;
  const w = g.world;
  const staged = gh.cells.some((c) => c.later);
  const running = !staged || !!opt.running || guideAether(g, { ...GUIDES[id], at }) >= RUN_AETHER;
  const cells = [];
  const groups = new Map();
  const setouts = [];
  let clear = 0;
  for (const c of gh.cells) {
    if (c.x < 0 || c.y < 0 || c.x >= w.W || c.y >= w.H) continue;
    if (c.later && !running) continue; // 燃料の畑が回るまで、残りの見本は出さない
    const f = w.f[idx(w, c.x, c.y)];
    const cur = f && !f.rock ? cellToken(f, null) : null;
    if (c.tok === '.') {
      if (cur) {
        cells.push({ ...c, state: 'clear' });
        clear += 1;
      }
      continue;
    }
    // 倉庫は置いてあれば、出す物だけ後で合わせる
    const outOnly = cur && c.tok.startsWith('倉') && cur.startsWith('倉') && cur !== c.tok;
    if (outOnly) setouts.push({ x: c.x, y: c.y, out: c.tok.slice(2) });
    const st = cur === c.tok || outOnly ? 'ok' : cur ? 'wrong' : 'todo';
    cells.push({ ...c, state: st });
    const key = c.tok + (c.sample && c.tok !== '#' ? '@見本' : '');
    if (!groups.has(key)) groups.set(key, { tok: c.tok, sample: c.sample && c.tok !== '#', hand: handOf(c.tok), total: 0, left: 0 });
    const gr = groups.get(key);
    gr.total += 1;
    if (st !== 'ok') gr.left += 1;
    if (st === 'wrong') clear += 1;
  }
  // 置く順：壁 → 見本の工房 → 図面マス → ほかの物（図面マスの所に、先に動いた物が流れ込まないように）
  const step = (gr) => (gr.tok === '#' ? 0 : gr.sample ? 1 + rank(gr.tok) / 10 : gr.tok.startsWith('図') ? 2 : 3 + rank(gr.tok) / 10);
  const list = [...groups.values()].sort((a, b) => step(a) - step(b));
  const built = list.every((gr) => gr.left === 0) && clear === 0 && setouts.length === 0;
  // 図面マスより前の形（燃料の畑を落として動かしてから、図面を作って図面マスを置く）
  const base = clear === 0 && setouts.length === 0 && list.every((gr) => gr.left === 0 || gr.tok.startsWith('図'));
  // 付与して置く物の数（見本の分だけ。もう置いた物は数えない）
  const agentsNeeded = list.filter((gr) => gr.hand?.mode === 'aether').reduce((s, gr) => s + gr.left, 0);
  return { ...gh, cells, groups: list, clear, built, base, agentsNeeded, setouts, staged, running };
}

// 落とす順の名前（「水玉 → つる」）
export function dropOrder(drops) {
  const out = [];
  for (const d of drops) if (!out.length || out[out.length - 1] !== d.m) out.push(d.m);
  // 同じ並びのくり返しは1回分だけ
  for (let n = 1; n <= out.length / 2; n++) {
    if (out.length % n) continue;
    if (out.every((m, k) => m === out[k % n])) return out.slice(0, n);
  }
  return out;
}

export function reagentName(m) {
  return ALCH[m].short;
}

// ---- 見本を置く所（⑤：好きな所に置ける。前に作った工房を壊さずに済むよう、空いた所を探す） ----
// 今の見本の左上。人が決めた所（g.guideAt）が無ければ、お手本の決まった所
export function guideAnchor(g, id) {
  return g.guideAt?.[id] ?? GUIDES[id]?.at ?? null;
}
// at に見本を置いたとき：ok（盤の中で開いた区画だけ）と、ぶつかる物の数（見本と違う物）
export function fitAt(g, id, at) {
  const gd = GUIDES[id];
  const w = g.world;
  let hits = 0;
  const rows = parseRows(gd.layout);
  for (let dy = 0; dy < rows.length; dy++)
    for (let dx = 0; dx < rows[dy].length; dx++) {
      const x = at[0] + dx;
      const y = at[1] + dy;
      if (x < 0 || y < 0 || x >= w.W || y >= w.H) return { ok: false, hits };
      const f = w.f[idx(w, x, y)];
      if (f?.rock) return { ok: false, hits };
      const tok = rows[dy][dx];
      if (tok === '天' && y >= SEC_H) return { ok: false, hits }; // 天窓はいちばん上の段
      if (!f) continue;
      const cur = cellToken(f, null);
      if (cur === tok || (tok.startsWith('倉') && cur.startsWith('倉'))) continue;
      hits += 1;
    }
  return { ok: true, hits };
}
// 研究が始まったとき：決まった所に物があれば、いちばん近い空いた所へ見本をずらす
export function autoAnchor(g, id) {
  const gd = GUIDES[id];
  if (!gd || g.guideAt?.[id]) return;
  const f0 = fitAt(g, id, gd.at);
  if (f0.ok && f0.hits === 0) return;
  const w = g.world;
  const rows = parseRows(gd.layout);
  const h = rows.length;
  const wd = Math.max(...rows.map((r) => r.length));
  // ぶつかる物がいちばん少ない所（同じなら決まった所に近い方）。空いた所が無ければ、外す物が少ない所
  let best = f0.ok ? { hits: f0.hits, d: 0, at: gd.at } : null;
  for (let y = 0; y + h <= w.H; y++)
    for (let x = 0; x + wd <= w.W; x++) {
      const d = Math.abs(x - gd.at[0]) + Math.abs(y - gd.at[1]) * 2; // 床（下）に近い方を少し好む
      if (best && (best.hits === 0 && d >= best.d)) continue;
      const f = fitAt(g, id, [x, y]);
      if (f.ok && (!best || f.hits < best.hits || (f.hits === best.hits && d < best.d))) best = { hits: f.hits, d, at: [x, y] };
    }
  if (best) setGuideAt(g, id, best.at);
}
export function setGuideAt(g, id, at) {
  g.guideAt = { ...(g.guideAt ?? {}), [id]: at };
}
