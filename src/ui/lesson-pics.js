// 강의 장면의 그림(설계 docs/학습하기_공부하기_설계.md 2.1절 "그림 설명"). 강의 데이터(content/lessons.json)의 pic을 그린다.
// 꼴:
//   { kind: 'decgrid', value: '0.25', label? }      100칸 모눈(1 = 100칸, 한 줄 = 0.1, 한 칸 = 0.01)에 value만큼 칠한다
//   { kind: 'numline', from, to, ticks, marks: [{ v, label }] }   수직선(큰 눈금 ticks칸)에 점을 찍는다
//   { kind: 'fracbars', w, n, d, cut? }           자연수 w만큼 꽉 찬 막대 + n/d만큼(n이 d보다 크면 막대 여러 개) 칠한 막대. cut: 쪼갠 막대를 강조
//   { kind: 'row', items: [pic, pic] }            그림 여럿을 옆에 놓는다
//   { kind: 'bar', parts: 10 | [2,1,1], on: 3 | [0,2], unit?, width?, label? }   조각 크기를 정할 수 있는 막대(크기가 다른 조각 보이기)
//   { kind: 'pie', parts: 5 | [2,1,1], on: [0], label? }                           원을 조각으로 나눈 그림
//   { kind: 'square', split: 'cols'|'rows'|'grid'|'diag'|'x', n?, on: [0], label? }  정사각형을 같은 크기·다른 모양으로 나눈 그림
//   { kind: 'dots', n, groups?, on, label? }        구슬 n개(groups묶음으로 나눔). 앞에서부터 on개를 칠한다
//   { kind: 'placetab', rows: ['0.35', '3.5'], from: 0, to: -2, hot?, label? }  자릿값 판(from·to: 10의 지수). hot: 강조할 자리
//   { kind: 'column', lines: ['0.4', '+ 0.35'], result?, align: 'point'|'right', bad?, label? }  세로셈(소수점 맞추기 / 끝자리 맞추기)
//   { kind: 'chart', fig: { kind: 'bargraph' | 'linegraph' | 'picto' | 'table' | 'calc' | ... }, label? }   그래프·표·배열(src/ui/charts.js와 같은 꼴)
//   { kind: 'geo', fig: { kind: 'shape' | 'protractor', ... }, label? }   도형·각도기(src/ui/geo-figs.js와 같은 꼴)
//   decgrid에 add: '0.25'를 주면 value 뒤에 add만큼 다른 색으로 이어 칠한다. numline에 labels: [1]을 주면 그 눈금에 수를 적는다.
// 그림은 정보만 담고 장식은 넣지 않는다(검토 2.1절 인지 부하). 글은 그림 옆에 짧게.
import { GEO_KINDS } from './geo-figs.js';
import { CHART_KINDS } from './charts.js';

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

const FILL2 = '#F0B35A';

function decgrid({ value, add, label }) {
  const cells = Math.round(Number(value) * 100);
  const more = add ? Math.round(Number(add) * 100) : 0;
  const size = 150;
  const c = size / 10;
  const svg = el('svg', { viewBox: `0 0 ${size + 2} ${size + 2}`, class: 'lp-grid', role: 'img', 'aria-label': `100칸 가운데 ${cells + more}칸` });
  for (let k = 0; k < 100; k++) {
    const col = Math.floor(k / 10);
    const row = k % 10;
    const fill = k < cells ? FILL : k < cells + more ? FILL2 : '#fff';
    el('rect', { x: 1 + col * c, y: 1 + row * c, width: c, height: c, fill, stroke: SOFT, 'stroke-width': 0.6 }, svg);
  }
  for (let col = 0; col <= 10; col++) el('line', { x1: 1 + col * c, y1: 1, x2: 1 + col * c, y2: size + 1, stroke: LINE, 'stroke-width': col % 10 === 0 ? 1.6 : 1 }, svg);
  el('line', { x1: 1, y1: 1, x2: size + 1, y2: 1, stroke: LINE, 'stroke-width': 1.6 }, svg);
  el('line', { x1: 1, y1: size + 1, x2: size + 1, y2: size + 1, stroke: LINE, 'stroke-width': 1.6 }, svg);
  return withLabel(svg, label ?? String(value));
}

function numline({ from = 0, to = 1, ticks = 10, minor = 0, marks = [], labels = [] }) {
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
  for (const v of [from, to, ...labels]) {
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

const weightsOf = (parts) => (Array.isArray(parts) ? parts.map(Number) : Array(Math.max(1, Number(parts) || 1)).fill(1));
const onSet = (on, count) => new Set(Array.isArray(on) ? on : [...Array(Math.min(count, Number(on) || 0)).keys()]);

function bar({ parts = 1, on = [], unit = null, width = 240, label }) {
  const ws = weightsOf(parts);
  const sum = ws.reduce((a, b) => a + b, 0);
  const W = unit ? sum * unit : width;
  const H = 30;
  const svg = el('svg', { viewBox: `0 0 ${W + 4} ${H + 4}`, class: 'lp-svgbar', style: `width:${W + 4}px`, role: 'img', 'aria-label': `${ws.length}조각 막대` });
  const lit = onSet(on, ws.length);
  let x = 2;
  ws.forEach((w, i) => {
    const dx = (w / sum) * W;
    el('rect', { x, y: 2, width: dx, height: H, fill: lit.has(i) ? FILL : '#fff', stroke: LINE, 'stroke-width': 1.4 }, svg);
    x += dx;
  });
  return label ? withLabel(svg, label) : svg;
}

function pie({ parts = 4, on = [], label }) {
  const ws = weightsOf(parts);
  const sum = ws.reduce((a, b) => a + b, 0);
  const R = 50;
  const svg = el('svg', { viewBox: '0 0 110 110', class: 'lp-pie', role: 'img', 'aria-label': `${ws.length}조각 원` });
  const lit = onSet(on, ws.length);
  let a0 = -Math.PI / 2;
  ws.forEach((w, i) => {
    const a1 = a0 + (w / sum) * 2 * Math.PI;
    const p = (a) => `${55 + R * Math.cos(a)} ${55 + R * Math.sin(a)}`;
    const big = a1 - a0 > Math.PI ? 1 : 0;
    const d = ws.length === 1 ? null : `M55 55 L${p(a0)} A${R} ${R} 0 ${big} 1 ${p(a1)} Z`;
    if (d) el('path', { d, fill: lit.has(i) ? FILL : '#fff', stroke: LINE, 'stroke-width': 1.4 }, svg);
    else el('circle', { cx: 55, cy: 55, r: R, fill: lit.has(i) ? FILL : '#fff', stroke: LINE, 'stroke-width': 1.4 }, svg);
    a0 = a1;
  });
  return label ? withLabel(svg, label) : svg;
}

function square({ split = 'cols', n = 4, on = [], label }) {
  const S = 100;
  const svg = el('svg', { viewBox: `0 0 ${S + 4} ${S + 4}`, class: 'lp-square', role: 'img', 'aria-label': '나눈 정사각형' });
  const lit = new Set(on);
  const pts = (list) => list.map(([x, y]) => `${2 + x * S} ${2 + y * S}`).join(' ');
  let polys;
  if (split === 'cols') polys = [...Array(n).keys()].map((i) => [[i / n, 0], [(i + 1) / n, 0], [(i + 1) / n, 1], [i / n, 1]]);
  else if (split === 'rows') polys = [...Array(n).keys()].map((i) => [[0, i / n], [1, i / n], [1, (i + 1) / n], [0, (i + 1) / n]]);
  else if (split === 'grid') polys = [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]].map(([x, y]) => [[x, y], [x + 0.5, y], [x + 0.5, y + 0.5], [x, y + 0.5]]);
  else if (split === 'diag') polys = [[[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 1], [0, 1]]];
  else polys = [[[0, 0], [1, 0], [0.5, 0.5]], [[1, 0], [1, 1], [0.5, 0.5]], [[1, 1], [0, 1], [0.5, 0.5]], [[0, 1], [0, 0], [0.5, 0.5]]];
  polys.forEach((poly, i) => el('polygon', { points: pts(poly), fill: lit.has(i) ? FILL : '#fff', stroke: LINE, 'stroke-width': 1.4 }, svg));
  return label ? withLabel(svg, label) : svg;
}

function dots({ n = 6, groups = 0, on = 0, label }) {
  const box = div('lp-dots');
  const g = groups > 0 ? groups : 1;
  const per = Math.ceil(n / g);
  let k = 0;
  for (let i = 0; i < g; i++) {
    const grp = div(groups > 0 ? 'lp-group' : 'lp-group plain');
    for (let j = 0; j < per && k < n; j++, k++) grp.append(div(`lp-dot${k < on ? ' on' : ''}`));
    box.append(grp);
  }
  return label ? withLabel(box, label) : box;
}

const PLACE_NAME = { 3: '천', 2: '백', 1: '십', 0: '일', '-1': '0.1', '-2': '0.01', '-3': '0.001' };

/** '2.074' → 지수별 숫자 { 0: '2', -1: '0', -2: '7', -3: '4' } */
function digitsByPlace(text) {
  const [i, f = ''] = String(text).split('.');
  const out = {};
  [...i].reverse().forEach((ch, e) => (out[e] = ch));
  [...f].forEach((ch, k) => (out[-(k + 1)] = ch));
  return out;
}

function placetab({ rows = [], from = 0, to = -2, hot = null, label }) {
  const t = document.createElement('table');
  t.className = 'lp-place';
  const exps = [];
  for (let e = from; e >= to; e--) exps.push(e);
  const head = t.insertRow();
  for (const e of exps) {
    const th = document.createElement('th');
    th.textContent = PLACE_NAME[e] ?? '';
    if (e === hot) th.className = 'hot';
    head.append(th);
    if (e === 0 && to < 0) head.append(Object.assign(document.createElement('th'), { className: 'pt' }));
  }
  for (const r of rows) {
    const d = digitsByPlace(r);
    const tr = t.insertRow();
    for (const e of exps) {
      const td = tr.insertCell();
      td.textContent = d[e] ?? '';
      if (e === hot) td.className = 'hot';
      if (e === 0 && to < 0) {
        const pt = tr.insertCell();
        pt.className = 'pt';
        pt.textContent = String(r).includes('.') ? '.' : '';
      }
    }
  }
  return label ? withLabel(t, label) : t;
}

function column({ lines = [], result = null, align = 'point', bad = false, label }) {
  const all = [...lines, ...(result != null ? [result] : [])];
  // 줄마다 [부호, 수]. 소수점 맞추기면 소수 부분 길이를 맞추려 오른쪽을 빈칸으로 채운다
  const split = all.map((s) => {
    const m = String(s).match(/^([+−-])?\s*(.*)$/);
    return [m[1] ?? '', m[2]];
  });
  const fl = (x) => (x.includes('.') ? x.split('.')[1].length : -1);
  const maxF = Math.max(...split.map(([, x]) => fl(x)));
  const body = split.map(([sgn, x]) => {
    let s = x;
    if (align === 'point' && maxF >= 0) s = x + ' '.repeat(fl(x) < 0 ? maxF + 1 : maxF - fl(x));
    return [sgn, s];
  });
  const width = Math.max(...body.map(([, s]) => s.length));
  const box = div(`lp-column${bad ? ' bad' : ''}`);
  body.forEach(([sgn, s], i) => {
    const line = div(i === lines.length ? 'lp-cline sum' : 'lp-cline', `${sgn || ' '} ${s.padStart(width, ' ')}`);
    box.append(line);
  });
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
    case 'bar':
      return bar(pic);
    case 'pie':
      return pie(pic);
    case 'square':
      return square(pic);
    case 'dots':
      return dots(pic);
    case 'placetab':
      return placetab(pic);
    case 'column':
      return column(pic);
    case 'geo':
    case 'chart': {
      // 도형·측정 줄기의 그림(geo-figs.js)과 자료·규칙 줄기의 그래프·표·배열(charts.js)을 문항과 같은 꼴로 그린다
      const box = div(pic.kind === 'geo' ? 'lp-geo' : 'lp-chart');
      box.append((pic.kind === 'geo' ? GEO_KINDS : CHART_KINDS)[pic.fig.kind](pic.fig));
      if (pic.label) box.append(div('lp-label', pic.label));
      return box;
    }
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
export const PIC_KINDS = ['decgrid', 'numline', 'fracbars', 'bar', 'pie', 'square', 'dots', 'placetab', 'column', 'row', 'geo', 'chart'];
