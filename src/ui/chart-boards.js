// 그래프 그리기 판(2026-12-02). 아이가 손가락으로 막대를 끌어 올리고, 점을 찍고, 그림을 놓는다.
// 앱이 높이를 맞춰 주지 않는다(값을 적어 주지 않고, 눈금선에만 붙인다). 꼴마다 { el, response(), ready(), edits }를 돌려준다.
//   barDraw({ cats, max, step, labelEvery, unit })   → { vals: [값 | null] }   막대: 칸을 누르거나 끌면 가장 가까운 눈금선까지
//   linePlot({ xs, max, step, labelEvery, unit })    → { vals: [값 | null] }   점: 세로줄을 누르거나 끌면 가장 가까운 눈금선에 점
//   pictoMake({ cats, big, small, unit })            → { counts: [[큰 그림 수, 작은 그림 수], ...] }
import { yAxis } from './charts.js';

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

/** 손가락으로 누르기 좋은 눈금 칸 높이 */
const touchH = (lines) => Math.max(20, Math.min(30, 380 / lines));

/**
 * 눈금 판 하나(막대·꺾은선 그리기가 함께 쓴다). 열 n개, 열을 누르거나 끌면 onSet(열, 값)
 * 값은 가장 가까운 눈금선(0 ~ max). 누른 열은 끌기가 끝날 때까지 그 열에 머문다.
 */
function drawGrid(sp, n, labels, onSet) {
  const left = 56;
  const colW = n > 5 ? 64 : 80;
  const width = n * colW;
  const top = 28;
  const lines = Math.round(sp.max / sp.step);
  const H = touchH(lines);
  const svg = s('svg', { viewBox: `0 0 ${left + width + 12} ${top + lines * H + 34}`, class: 'fig fig-chart chart-draw', role: 'application' });
  const ax = yAxis(svg, { ...sp, base: 0, left, width, top, H });
  labels.forEach((c, i) => svg.append(s('text', { x: left + colW * i + colW / 2, y: ax.bottom + 22, class: 'ch-label', 'text-anchor': 'middle' }, c)));
  const layer = s('g');
  svg.append(layer);
  const toVal = (yy) => Math.max(0, Math.min(lines, Math.round((ax.line - yy) / H))) * sp.step;
  const point = (e) => {
    const m = svg.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return p;
  };
  let col = null;
  const set = (e) => {
    const p = point(e);
    if (!p) return;
    if (col == null) {
      const c = Math.floor((p.x - left) / colW);
      if (c < 0 || c >= n) return;
      col = c;
    }
    onSet(col, toVal(p.y));
  };
  svg.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    svg.setPointerCapture?.(e.pointerId);
    col = null;
    set(e);
  });
  svg.addEventListener('pointermove', (e) => {
    if (col != null) set(e);
  });
  const end = () => {
    col = null;
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  return { svg, layer, ax, left, colW };
}

/** 열마다 한 칸씩 올리고 내리는 단추(손가락이 크거나 키보드로 할 때) */
function nudgeRow(n, labels, step, max, get, onSet, g) {
  const row = h('div', 'nudge-row');
  // 단추 줄을 그래프의 열에 맞춘다(그림과 단추 줄이 같은 너비로 늘고 준다)
  const W = g.left + g.colW * n + 12;
  row.style.paddingLeft = `${(g.left / W) * 100}%`;
  row.style.paddingRight = `${(12 / W) * 100}%`;
  row.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
  for (let i = 0; i < n; i++) {
    const box = h('div', 'nudge');
    const up = h('button', 'btn nudge-btn', '▲');
    const down = h('button', 'btn nudge-btn', '▼');
    up.type = 'button';
    down.type = 'button';
    up.setAttribute('aria-label', `${labels[i]} 한 칸 올리기`);
    down.setAttribute('aria-label', `${labels[i]} 한 칸 내리기`);
    up.addEventListener('click', () => onSet(i, Math.min(max, (get(i) ?? 0) + step)));
    down.addEventListener('click', () => onSet(i, Math.max(0, (get(i) ?? 0) - step)));
    box.append(up, down);
    row.append(box);
  }
  return row;
}

/** 막대그래프 그리기 */
export function barDraw(sp, onChange) {
  const n = sp.cats.length;
  const vals = Array(n).fill(null);
  const out = { el: h('div', 'board chart-board'), edits: 0 };
  let g;
  const draw = () => {
    g.layer.replaceChildren();
    vals.forEach((v, i) => {
      const cx = g.left + g.colW * i + g.colW / 2;
      if (!v) return;
      const yv = g.ax.y(v);
      g.layer.append(s('rect', { x: cx - g.colW * 0.28, y: yv, width: g.colW * 0.56, height: g.ax.line - yv, class: 'ch-bar' }));
    });
  };
  const setVal = (i, v) => {
    if (vals[i] === v) return;
    vals[i] = v;
    out.edits += 1;
    draw();
    onChange();
  };
  g = drawGrid(sp, n, sp.cats, setVal);
  out.el.append(g.svg, nudgeRow(n, sp.cats, sp.step, sp.max, (i) => vals[i], setVal, g));
  out.response = () => ({ vals: [...vals] });
  out.ready = () => vals.every((v) => v > 0);
  return out;
}

/** 꺾은선그래프 그리기: 점을 찍으면 차례로 잇는다 */
export function linePlot(sp, onChange) {
  const n = sp.xs.length;
  const vals = Array(n).fill(null);
  const out = { el: h('div', 'board chart-board'), edits: 0 };
  let g;
  const draw = () => {
    g.layer.replaceChildren();
    const pts = vals.map((v, i) => (v == null ? null : [g.left + g.colW * i + g.colW / 2, g.ax.y(v)]));
    for (let i = 0; i < n; i++) g.layer.append(s('line', { x1: g.left + g.colW * i + g.colW / 2, y1: g.ax.y(sp.max), x2: g.left + g.colW * i + g.colW / 2, y2: g.ax.line, class: 'ch-grid ch-vgrid' }));
    // 이웃한 두 점이 모두 있을 때만 잇는다(아이가 찍은 차례대로가 아니라 가로축 차례로)
    for (let i = 0; i + 1 < n; i++) if (pts[i] && pts[i + 1]) g.layer.append(s('line', { x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1], class: 'ch-line' }));
    for (const p of pts) if (p) g.layer.append(s('circle', { cx: p[0], cy: p[1], r: 6, class: 'ch-dot' }));
  };
  const setVal = (i, v) => {
    if (vals[i] === v) return;
    vals[i] = v;
    out.edits += 1;
    draw();
    onChange();
  };
  g = drawGrid(sp, n, sp.xs, setVal);
  draw();
  out.el.append(g.svg, nudgeRow(n, sp.xs, sp.step, sp.max, (i) => vals[i], setVal, g));
  out.response = () => ({ vals: [...vals] });
  out.ready = () => vals.every((v) => v != null);
  return out;
}

/** 그림그래프 만들기: 줄마다 큰 그림·작은 그림을 더하고, 놓은 그림을 누르면 빠진다 */
export function pictoMake(sp, labels, onChange) {
  const n = sp.cats.length;
  const counts = sp.cats.map(() => [0, 0]);
  const out = { el: h('div', 'board picto-board'), edits: 0 };
  const table = h('div', 'pc-make');
  const rows = sp.cats.map((c, i) => {
    const tr = h('div', 'pc-row');
    const icons = h('div', 'pc-icons');
    const tools = h('div', 'pc-tools');
    const add = (k, text) => {
      const b = h('button', `btn pc-add pc-add-${k ? 'small' : 'big'}`);
      b.type = 'button';
      const ic = h('span', `pc-icon pc-${k ? 'small' : 'big'}`);
      b.append(ic, document.createTextNode(` ${text}`));
      b.setAttribute('aria-label', `${c}에 ${text}`);
      b.addEventListener('click', () => {
        if (counts[i][0] + counts[i][1] >= 40) return;
        counts[i][k] += 1;
        changed(i);
      });
      return b;
    };
    tools.append(add(0, labels.addBig), add(1, labels.addSmall));
    tr.append(h('div', 'pc-name', c), icons, tools);
    table.append(tr);
    return icons;
  });
  const drawRow = (i) => {
    const box = rows[i];
    box.replaceChildren();
    [0, 1].forEach((k) => {
      for (let j = 0; j < counts[i][k]; j++) {
        const b = h('button', `pc-icon pc-${k ? 'small' : 'big'} pc-placed`);
        b.type = 'button';
        b.setAttribute('aria-label', labels.remove);
        b.addEventListener('click', () => {
          counts[i][k] -= 1;
          changed(i);
        });
        box.append(b);
      }
    });
  };
  const changed = (i) => {
    out.edits += 1;
    drawRow(i);
    onChange();
  };
  const legend = h('div', 'pc-legend');
  for (const [k, val] of [['big', sp.big], ['small', sp.small]]) {
    const item = h('span', 'pc-key');
    const ic = h('span', `pc-icon pc-${k}`);
    item.append(ic, document.createTextNode(` ${val}${sp.unit ?? ''}`));
    legend.append(item);
  }
  out.el.append(table, legend, h('p', 'hint', labels.hint));
  out.response = () => ({ counts: counts.map((x) => [...x]) });
  out.ready = () => counts.every(([b, sm]) => b + sm > 0);
  for (let i = 0; i < n; i++) drawRow(i);
  return out;
}
