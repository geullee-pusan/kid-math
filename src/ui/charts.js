// 자료·규칙 줄기의 그림(2026-12-02). boards.js의 figure()가 kind로 이리 넘긴다. 꼴은 src/core/gens-data.js 머리말.
// 그래프는 아이가 직접 읽어야 하므로 막대 끝에 값을 적지 않는다. 눈금 이름은 labelEvery 칸마다만 적는다.

const SVG = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, text) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}
function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/** 세로 눈금 칸 높이: 칸이 많으면 줄인다 */
const rowH = (lines) => Math.max(12, Math.min(26, 300 / lines));

/** y축(눈금선, 이름, 물결선)을 그리고 값 → y 함수를 돌려준다 */
export function yAxis(svg, { base = 0, max, step, labelEvery = 1, unit = '', left, width, top, H: fixedH = null }) {
  const lines = Math.round((max - base) / step);
  const H = fixedH ?? rowH(lines); // 그리기 판은 손가락으로 누르기 좋게 칸을 크게 잡는다(chart-boards.js)
  const wave = base > 0 ? 18 : 0; // 물결선 자리
  const bottom = top + lines * H;
  const y = (v) => bottom - ((v - base) / step) * H;
  for (let i = 0; i <= lines; i++) {
    const yy = bottom - i * H;
    svg.append(s('line', { x1: left, y1: yy, x2: left + width, y2: yy, class: i === 0 && !wave ? 'ch-axis' : 'ch-grid' }));
    if (i % labelEvery === 0) svg.append(s('text', { x: left - 8, y: yy + 5, class: 'ch-label', 'text-anchor': 'end' }, String(base + i * step)));
  }
  if (wave) {
    const yb = bottom + wave;
    svg.append(s('line', { x1: left, y1: yb, x2: left + width, y2: yb, class: 'ch-axis' }));
    svg.append(s('text', { x: left - 8, y: yb + 5, class: 'ch-label', 'text-anchor': 'end' }, '0'));
    // 세로축의 물결선
    const xm = left;
    const y0 = bottom + 3;
    const y1 = yb - 3;
    svg.append(s('path', { d: `M ${xm} ${bottom} L ${xm} ${y0} q 7 ${(y1 - y0) / 4} 0 ${(y1 - y0) / 2} q -7 ${(y1 - y0) / 4} 0 ${(y1 - y0) / 2} L ${xm} ${yb}`, class: 'ch-wave' }));
    svg.append(s('line', { x1: left, y1: top, x2: left, y2: bottom, class: 'ch-axis' }));
  } else {
    svg.append(s('line', { x1: left, y1: top, x2: left, y2: bottom, class: 'ch-axis' }));
  }
  if (unit) svg.append(s('text', { x: left - 8, y: top - 12, class: 'ch-unit', 'text-anchor': 'end' }, `(${unit})`));
  return { y, line: bottom, bottom: bottom + wave, H };
}

/**
 * 막대그래프. { cats, vals, base?, max, step, labelEvery, unit, title?, torn? }
 * torn: 찢어진(보이지 않는) 막대 번호
 */
export function barGraph(sp) {
  const n = sp.cats.length;
  const left = 56;
  const colW = n > 5 ? 62 : 78;
  const width = n * colW;
  const top = sp.title ? 46 : 28;
  const lines = Math.round((sp.max - (sp.base ?? 0)) / sp.step);
  const total = top + lines * rowH(lines) + (sp.base ? 18 : 0) + 34;
  const svg = s('svg', { viewBox: `0 0 ${left + width + 12} ${total}`, class: 'fig fig-chart', role: 'img' });
  if (sp.title) svg.append(s('text', { x: left + width / 2, y: 18, class: 'ch-title', 'text-anchor': 'middle' }, sp.title));
  const ax = yAxis(svg, { ...sp, left, width, top });
  sp.cats.forEach((c, i) => {
    const cx = left + colW * i + colW / 2;
    svg.append(s('text', { x: cx, y: ax.bottom + 22, class: 'ch-label', 'text-anchor': 'middle' }, c));
    if (sp.torn === i) return;
    const yv = ax.y(sp.vals[i]);
    svg.append(s('rect', { x: cx - colW * 0.28, y: yv, width: colW * 0.56, height: Math.max(0, ax.line - yv), class: 'ch-bar' }));
  });
  if (sp.torn != null) {
    // 찢어진 자리: 그 칸을 흐린 종이로 덮는다
    const x0 = left + colW * sp.torn + 4;
    svg.append(s('rect', { x: x0, y: top - 6, width: colW - 8, height: ax.bottom - top - 2, class: 'ch-torn' }));
    svg.append(s('text', { x: x0 + (colW - 8) / 2, y: (top + ax.bottom) / 2, class: 'ch-hole', 'text-anchor': 'middle' }, '?'));
  }
  return svg;
}

/**
 * 꺾은선그래프. { xs, vals(null이면 점 없음), base?, max, step, labelEvery, unit, xUnit?, title? }
 * 점 사이 선은 값이 있는 점끼리 잇는다(가운데 비운 때도 이어진다: 사이 값을 어림하는 문항)
 */
export function lineGraph(sp) {
  const n = sp.xs.length;
  const left = 56;
  const colW = n > 6 ? 56 : 72;
  const width = n * colW;
  const top = sp.title ? 46 : 28;
  const lines = Math.round((sp.max - (sp.base ?? 0)) / sp.step);
  const total = top + lines * rowH(lines) + (sp.base ? 18 : 0) + 34;
  const svg = s('svg', { viewBox: `0 0 ${left + width + 12} ${total}`, class: 'fig fig-chart', role: 'img' });
  if (sp.title) svg.append(s('text', { x: left + width / 2, y: 18, class: 'ch-title', 'text-anchor': 'middle' }, sp.title));
  const ax = yAxis(svg, { ...sp, left, width, top });
  const pts = [];
  sp.xs.forEach((c, i) => {
    const cx = left + colW * i + colW / 2;
    svg.append(s('line', { x1: cx, y1: top, x2: cx, y2: ax.line, class: 'ch-grid ch-vgrid' }));
    svg.append(s('text', { x: cx, y: ax.bottom + 22, class: 'ch-label', 'text-anchor': 'middle' }, c));
    if (sp.vals[i] != null) pts.push([cx, ax.y(sp.vals[i])]);
  });
  if (pts.length > 1) svg.append(s('polyline', { points: pts.map((p) => p.join(',')).join(' '), class: 'ch-line' }));
  for (const [x, y] of pts) svg.append(s('circle', { cx: x, cy: y, r: 5, class: 'ch-dot' }));
  if (sp.xUnit) svg.append(s('text', { x: left + width + 6, y: ax.bottom + 22, class: 'ch-unit', 'text-anchor': 'end' }, `(${sp.xUnit})`));
  return svg;
}

/** 그림그래프. { cats, vals, big, small, mid?, unit, title? }  큰 그림 = big, (가운데 = mid), 작은 그림 = small */
export function pictoGraph(sp) {
  const wrap = h('div', 'fig fig-picto');
  if (sp.title) wrap.append(h('div', 'pc-title', sp.title));
  const table = h('table', 'pc-table');
  const icon = (size) => {
    const span = h('span', `pc-icon pc-${size}`);
    span.setAttribute('aria-hidden', 'true');
    return span;
  };
  sp.cats.forEach((c, i) => {
    const tr = h('tr');
    tr.append(h('th', null, c));
    const td = h('td');
    let v = sp.vals[i];
    const parts = [['big', sp.big], ['mid', sp.mid], ['small', sp.small]].filter(([, val]) => val);
    for (const [size, val] of parts) {
      const k = Math.floor(v / val);
      v -= k * val;
      for (let j = 0; j < k; j++) td.append(icon(size));
    }
    tr.append(td);
    table.append(tr);
  });
  wrap.append(table);
  const legend = h('div', 'pc-legend');
  for (const [size, val] of [['big', sp.big], ['mid', sp.mid], ['small', sp.small]]) {
    if (!val) continue;
    const item = h('span', 'pc-key');
    item.append(icon(size), document.createTextNode(` ${val}${sp.unit ?? ''}`));
    legend.append(item);
  }
  wrap.append(legend);
  return wrap;
}

/** 표. { head?: [..], rows: [[..]], rowHead?: true } 값이 '?'인 칸은 물음표 칸 */
export function table(sp) {
  const t = h('table', 'fig fig-table');
  if (sp.head) {
    const tr = h('tr');
    for (const x of sp.head) tr.append(h('th', null, String(x)));
    t.append(tr);
  }
  for (const row of sp.rows) {
    const tr = h('tr');
    row.forEach((x, j) => {
      const cell = h(sp.rowHead && j === 0 ? 'th' : 'td', x === '?' ? 'hot' : null, x == null ? '' : String(x));
      tr.append(cell);
    });
    t.append(tr);
  }
  return t;
}

/** 자라는 배열. { stages: [['101', '111'], ...], names: ['첫째', ...] } 1이 점 */
export function dotStages(sp) {
  const wrap = h('div', 'fig fig-stages');
  const C = 20;
  sp.stages.forEach((rows, i) => {
    const box = h('div', 'st-box');
    const K = Math.max(...rows.map((r) => r.length));
    const svg = s('svg', { viewBox: `0 0 ${K * C} ${rows.length * C}`, class: 'st-svg', role: 'img', width: K * C * 1.4, height: rows.length * C * 1.4 });
    rows.forEach((r, y) => [...r].forEach((c, x) => {
      if (c === '1') svg.append(s('circle', { cx: x * C + C / 2, cy: y * C + C / 2, r: C * 0.38, class: 'st-dot' }));
    }));
    box.append(svg, h('div', 'st-name', sp.names?.[i] ?? ''));
    wrap.append(box);
  });
  return wrap;
}

/** 계산식 배열. { lines: ['11 × 11 = 121', ...] } '?'는 물음표 칸 */
export function calcRows(sp) {
  const wrap = h('div', 'fig fig-calc');
  for (const line of sp.lines) {
    const row = h('div', 'calc-line');
    line.split(/(\?)/).forEach((part) => row.append(part === '?' ? h('span', 'hot', '?') : document.createTextNode(part)));
    wrap.append(row);
  }
  return wrap;
}

/** 늘어선 모양(반복 규칙). { seq: ['circle','tri',...], more: true } */
export function shapeRow(sp) {
  const C = 34;
  const n = sp.seq.length;
  const svg = s('svg', { viewBox: `0 0 ${n * C + (sp.more ? 40 : 0)} ${C}`, class: 'fig fig-shapes', role: 'img' });
  sp.seq.forEach((k, i) => svg.append(shapeAt(k, i * C + C / 2, C / 2, C * 0.36)));
  if (sp.more) svg.append(s('text', { x: n * C + 6, y: C / 2 + 6, class: 'ch-label' }, '…'));
  return svg;
}
export function shapeAt(k, x, y, r) {
  if (k === 'circle') return s('circle', { cx: x, cy: y, r, class: 'sh-a' });
  if (k === 'tri') return s('path', { d: `M ${x} ${y - r} L ${x + r} ${y + r * 0.8} L ${x - r} ${y + r * 0.8} Z`, class: 'sh-b' });
  if (k === 'square') return s('rect', { x: x - r * 0.85, y: y - r * 0.85, width: r * 1.7, height: r * 1.7, class: 'sh-c' });
  return s('path', { d: `M ${x} ${y - r} L ${x + r} ${y} L ${x} ${y + r} L ${x - r} ${y} Z`, class: 'sh-d' }); // diamond
}

export const CHART_KINDS = { bargraph: barGraph, linegraph: lineGraph, picto: pictoGraph, table, stages: dotStages, calc: calcRows, shapes: shapeRow };
