// 진도와 성취도 화면: 팔각형(8개 분야 × 학기 띠)과 학기 × 분야 성취도 표. 아이 화면과 부모 화면이 함께 쓴다.
// 계산은 src/core/areas.js. 여기는 그리기만 한다.
// 팔각형: 분야마다 조각 하나, 안쪽부터 학기 띠(초3-1 → 초6-2). 띠는 확인된 조각만큼 바깥으로 차고, 깊이만큼 진하다.
//   빗금 = 아직 확인 안 된 곳, 빈 칸 = 그 학기에 그 분야 단원이 없음. 진도선은 긋지 않는다(2026-12-02 부모 결정).
import { semName } from '../core/areas.js';

const NS = 'http://www.w3.org/2000/svg';
/** 깊이 1~4: 기본 · 응용 · 심화 · 최상위 끝 */
export const DEPTH_COLORS = ['#9FE1CB', '#5DCAA5', '#0F6E56', '#085041'];
export const DEPTH_NAMES = ['기본', '응용', '심화', '최상위 끝'];
const FOG = '#B4B2A9';

const el = (tag, attrs = {}, parent = null) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (parent) parent.append(e);
  return e;
};
const h = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
export const semLabel = (idx) => `초${semName(idx)}`;

/**
 * 팔각형을 그린다.
 * @param box 넣을 곳
 * @param res computeAreas 결과
 * @param _progress 쓰지 않는다(진도선을 긋지 않기로 함). 부르는 쪽 꼴을 지키려고 둔다
 * @param {{onPick?: (area, sem) => void}} opt 띠를 누르면
 */
export function drawOctagon(box, res, _progress, { onPick } = {}) {
  const n = res.areas.length;
  const nb = res.sems.length;
  const size = 360;
  const cx = size / 2;
  const cy = size / 2;
  const r0 = 24;
  const w = (size / 2 - r0 - 46) / nb;
  // 왼쪽·오른쪽 분야 이름이 잘리지 않게 옆으로 넓힌다
  const svg = el('svg', { viewBox: `-56 0 ${size + 112} ${size}`, class: 'octagon', role: 'img', 'aria-label': '분야별 진도와 성취도 팔각형' });
  const defs = el('defs', {}, svg);
  const pat = el('pattern', { id: 'oct-fog', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
  el('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: FOG, 'stroke-width': 2.4 }, pat);

  const ang = (i, s) => ((-90 + (i + s - 0.5) * (360 / n)) * Math.PI) / 180;
  const P = (r, a) => `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  const quad = (i, ra, rb) => {
    const a0 = ang(i, 0);
    const a1 = ang(i, 1);
    return `${P(ra, a0)} ${P(ra, a1)} ${P(rb, a1)} ${P(rb, a0)}`;
  };

  res.areas.forEach((area, i) => {
    const g = el('g', { class: 'oct-area' }, svg);
    res.sems.forEach((sem, k) => {
      const b = res.bands[`${area.id}|${sem}`];
      const ra = r0 + k * w;
      if (!b) return;
      const t = el('g', { class: 'oct-band' }, g);
      const fill = b.fill;
      if (fill < 1) el('polygon', { points: quad(i, ra + w * fill, ra + w), fill: 'url(#oct-fog)', opacity: 0.45 }, t);
      if (fill > 0) el('polygon', { points: quad(i, ra, ra + w * fill), fill: DEPTH_COLORS[Math.max(0, b.depth - 1)] }, t);
      const title = el('title', {}, t);
      title.textContent = `${area.name} ${semLabel(sem)}`;
      if (onPick) {
        t.style.cursor = 'pointer';
        t.addEventListener('click', () => onPick(area.id, sem));
      }
    });
  });
  // 학기 경계(학년 경계는 굵게), 분야 경계
  for (let k = 0; k <= nb; k++) {
    const r = r0 + k * w;
    const pts = res.areas.map((_, i) => P(r, ang(i, 0))).join(' ');
    el('polygon', { points: pts, fill: 'none', class: k % 2 === 0 ? 'oct-ring grade' : 'oct-ring' }, svg);
  }
  res.areas.forEach((_, i) => {
    const a = ang(i, 0);
    el('line', { x1: cx + r0 * Math.cos(a), y1: cy + r0 * Math.sin(a), x2: cx + (r0 + nb * w) * Math.cos(a), y2: cy + (r0 + nb * w) * Math.sin(a), class: 'oct-spoke' }, svg);
  });
  el('circle', { cx, cy, r: r0 - 3, class: 'oct-hub' }, svg);
  const hub = el('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', class: 'oct-hub-text' }, svg);
  hub.textContent = '초1~2';
  res.areas.forEach((area, i) => {
    const a = ang(i, 0.5);
    const rr = r0 + nb * w + 24;
    const t = el('text', { x: cx + rr * Math.cos(a), y: cy + rr * Math.sin(a) + 5, 'text-anchor': 'middle', class: 'oct-label' }, svg);
    t.textContent = area.short ?? area.name;
  });
  // 학년 이름(첫 분야 경계선을 따라)
  for (let gi = 0; gi < nb / 2; gi++) {
    const a = ang(0, 0);
    const rr = r0 + (gi * 2 + 1) * w;
    const t = el('text', { x: cx + rr * Math.cos(a) - 5, y: cy + rr * Math.sin(a) + 4, 'text-anchor': 'end', class: 'oct-grade' }, svg);
    t.textContent = `초${Math.floor(res.sems[gi * 2] / 2) + 1}`;
  }
  box.replaceChildren(svg);
}

/** 팔각형 범례 */
export function octagonLegend(T) {
  const box = h('div', 'oct-legend');
  DEPTH_NAMES.forEach((name, i) => {
    const s = h('span', 'oct-key');
    const sw = h('span', 'oct-sw');
    sw.style.background = DEPTH_COLORS[i];
    s.append(sw, name);
    box.append(s);
  });
  const fog = h('span', 'oct-key');
  fog.append(h('span', 'oct-sw fog'), T.fog);
  box.append(fog);
  return box;
}

/**
 * 학기 × 분야 성취도 표. 칸: 소수점 한 자리 백분율, 근거가 모자라면 안개, 단원이 없으면 빈칸.
 * @param {{onPick?: (area, sem) => void, detail?: boolean}} opt detail: 부모 화면(확인된 조각 수·근거 수도 적는다)
 */
export function drawAreaTable(box, res, T, { onPick, detail = false } = {}) {
  const wrap = h('div', 'area-table-wrap');
  const table = h('table', 'area-table');
  const thead = h('thead');
  const hr = h('tr');
  hr.append(h('th', 'corner'));
  for (const a of res.areas) hr.append(h('th', null, a.short ?? a.name));
  thead.append(hr);
  const tbody = h('tbody');
  for (const sem of res.sems) {
    const tr = h('tr');
    tr.append(h('th', 'sem', semLabel(sem)));
    for (const a of res.areas) {
      const b = res.bands[`${a.id}|${sem}`];
      const td = h('td');
      if (!b) {
        td.className = 'none';
        td.textContent = '';
      } else {
        td.className = b.pct == null ? 'fog' : 'val';
        const v = h('span', 'pct', b.pct == null ? T.fogShort : `${b.pct.toFixed(1)}%`);
        td.append(v);
        if (b.confirmed > 0) {
          td.style.boxShadow = `inset 0 -5px 0 ${DEPTH_COLORS[Math.max(0, b.depth - 1)]}`;
        }
        if (detail) td.append(h('span', 'sub', `${b.confirmed}/${b.total} · ${T.evidence} ${b.evidence}`));
        td.title = `${a.name} ${semLabel(sem)}: ${b.pieces.map((x) => x.name).join(', ')}`;
        if (onPick) {
          td.classList.add('pick');
          td.addEventListener('click', () => onPick(a.id, sem));
        }
      }
      tr.append(td);
    }
    tbody.append(tr);
  }
  const fr = h('tr', 'level-row');
  fr.append(h('th', 'sem', T.level));
  for (const a of res.areas) fr.append(h('td', null, res.levels[a.id] == null ? T.levelNone : semLabel(res.levels[a.id])));
  tbody.append(fr);
  table.append(thead, tbody);
  wrap.append(table);
  box.replaceChildren(wrap);
}
