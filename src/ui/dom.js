// 画面の小さな部品（文字の段落・絵の小さな canvas・要素）
export function p(cls, text) {
  const e = document.createElement('p');
  if (cls) e.className = cls;
  e.textContent = text;
  return e;
}

export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function slotCanvas(size, draw) {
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
