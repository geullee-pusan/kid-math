// 강의 장면의 그림(설계 docs/학습하기_공부하기_설계.md 2.1절 "그림 설명"). 강의 데이터(content/lessons.json)의 pic을 그린다.
// 꼴:
//   { kind: 'decgrid', value: '0.25', label? }      100칸 모눈(1 = 100칸, 한 줄 = 0.1, 한 칸 = 0.01)에 value만큼 칠한다
//   { kind: 'numline', from, to, ticks, marks: [{ v, label }] }   수직선(큰 눈금 ticks칸)에 점을 찍는다
//   { kind: 'fracbars', w, n, d, cut? }           자연수 w만큼 꽉 찬 막대 + n/d만큼(n이 d보다 크면 막대 여러 개) 칠한 막대. cut: 쪼갠 막대를 강조
//   { kind: 'row', items: [pic, pic] }            그림 여럿을 옆에 놓는다
// 그림은 정보만 담고 장식은 넣지 않는다(검토 2.1절 인지 부하). 글은 그림 옆에 짧게.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent = null) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (parent) parent.append(e);
  return e;
};
const div = (cls, text) => {
  const e = document.createElement('div');
  e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

const FILL = '#5DCAA5';
const LINE = '#495057';
const SOFT = '#ced4da';

function decgrid({ value, label }) {
  const cells = Math.round(Number(value) * 100);
  const size = 150;
  const c = size / 10;
  const svg = el('svg', { viewBox: `0 0 ${size + 2} ${size + 2}`, class: 'lp-grid', role: 'img', 'aria-label': `100칸 가운데 ${cells}칸` });
  for (let k = 0; k < 100; k++) {
    const col = Math.floor(k / 10);
    const row = k % 10;
    el('rect', { x: 1 + col * c, y: 1 + row * c, width: c, height: c, fill: k < cells ? FILL : '#fff', stroke: SOFT, 'stroke-width': 0.6 }, svg);
  }
  for (let col = 0; col <= 10; col++) el('line', { x1: 1 + col * c, y1: 1, x2: 1 + col * c, y2: size + 1, stroke: LINE, 'stroke-width': col % 10 === 0 ? 1.6 : 1 }, svg);
  el('line', { x1: 1, y1: 1, x2: size + 1, y2: 1, stroke: LINE, 'stroke-width': 1.6 }, svg);
  el('line', { x1: 1, y1: size + 1, x2: size + 1, y2: size + 1, stroke: LINE, 'stroke-width': 1.6 }, svg);
  return withLabel(svg, label ?? String(value));
}

function numline({ from = 0, to = 1, ticks = 10, minor = 0, marks = [] }) {
  const W = 320;
  const pad = 16;
  const y = 30;
  const svg = el('svg', { viewBox: `0 0 ${W} 64`, class: 'lp-line', role: 'img', 'aria-label': '수직선' });
  const x = (v) => pad + ((v - from) / (to - from)) * (W - 2 * pad);
  el('line', { x1: pad, y1: y, x2: W - pad, y2: y, stroke: LINE, 'stroke-width': 1.6 }, svg);
  if (minor) for (let k = 0; k <= ticks * minor; k++) el('line', { x1: x(from + ((to - from) * k) / (ticks * minor)), y1: y - 3, x2: x(from + ((to - from) * k) / (ticks * minor)), y2: y + 3, stroke: SOFT }, svg);
  for (let k = 0; k <= ticks; k++) {
    const v = from + ((to - from) * k) / ticks;
    el('line', { x1: x(v), y1: y - 7, x2: x(v), y2: y + 7, stroke: LINE, 'stroke-width': k === 0 || k === ticks ? 1.6 : 1 }, svg);
  }
  for (const v of [from, to]) {
    const t = el('text', { x: x(v), y: y + 24, 'text-anchor': 'middle', class: 'lp-num' }, svg);
    t.textContent = String(v);
  }
  for (const m of marks) {
    el('circle', { cx: x(m.v), cy: y, r: 5, fill: FILL, stroke: LINE }, svg);
    const t = el('text', { x: x(m.v), y: y - 12, 'text-anchor': 'middle', class: 'lp-num' }, svg);
    t.textContent = m.label ?? String(m.v);
  }
  return svg;
}

function fracbars({ w = 0, n = 0, d = 1, cut = false, label }) {
  const box = div('lp-bars');
  const bar = (parts, shaded, hot) => {
    const b = div(`lp-bar${hot ? ' hot' : ''}`);
    for (let k = 0; k < parts; k++) b.append(div(`lp-part${k < shaded ? ' on' : ''}`));
    return b;
  };
  for (let k = 0; k < w; k++) box.append(bar(1, 1, false));
  let left = n;
  const extra = Math.max(1, Math.ceil(n / d));
  for (let k = 0; k < extra && (n > 0 || k === 0); k++) {
    const take = Math.min(d, left);
    box.append(bar(d, take, cut && k === 0));
    left -= take;
    if (n === 0) break;
  }
  if (n === 0 && w > 0) box.lastChild.remove();
  return label ? withLabel(box, label) : box;
}

function withLabel(node, label) {
  const wrap = div('lp-item');
  wrap.append(node, div('lp-label', label));
  return wrap;
}

/** 강의 그림 하나. 모르는 꼴이면 null(장면은 글만) */
export function lessonPic(pic) {
  if (!pic) return null;
  switch (pic.kind) {
    case 'decgrid':
      return decgrid(pic);
    case 'numline':
      return numline(pic);
    case 'fracbars':
      return fracbars(pic);
    case 'row': {
      const row = div('lp-row');
      for (const p of pic.items ?? []) {
        const x = lessonPic(p);
        if (x) row.append(x);
      }
      return row;
    }
    default:
      return null;
  }
}

/** 점검(시험)이 쓰는 그림 꼴 목록 */
export const PIC_KINDS = ['decgrid', 'numline', 'fracbars', 'row'];
