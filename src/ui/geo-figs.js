// 도형·측정 줄기의 그림(2026-12-03). boards.js의 figure()가 kind로 이리 넘긴다. 꼴은 src/core/gens-geo.js 머리말.
// 좌표는 수학 좌표(y가 위로)로 받고 여기서 뒤집는다. 그림은 각도와 길이가 실제와 맞게 그린다(눈으로 재도 어긋나지 않게).

const SVG = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, text) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}

const U = 28; // 좌표 1이 몇 px
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (v) => Math.hypot(v[0], v[1]);
const unit = (v) => {
  const l = len(v) || 1;
  return [v[0] / l, v[1] / l];
};

/** 수학 좌표 → 화면 좌표 함수와 viewBox */
function frame(points, pad = 1.4) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs) - pad;
  const x1 = Math.max(...xs) + pad;
  const y0 = Math.min(...ys) - pad;
  const y1 = Math.max(...ys) + pad;
  const P = (p) => [(p[0] - x0) * U, (y1 - p[1]) * U];
  return { P, w: (x1 - x0) * U, h: (y1 - y0) * U };
}

/** 꼭짓점 V에서 두 이웃 A, B 사이의 각 표시(작은 쪽 각). text가 있으면 이등분선 쪽에 쓴다 */
function angleMark(g, P, V, A, B, { text = null, right = false, r = 0.75 } = {}) {
  const a1 = Math.atan2(A[1] - V[1], A[0] - V[0]);
  const a2 = Math.atan2(B[1] - V[1], B[0] - V[0]);
  let d = a2 - a1;
  while (d <= -Math.PI) d += 2 * Math.PI;
  while (d > Math.PI) d -= 2 * Math.PI;
  const at = (ang, rr) => P([V[0] + rr * Math.cos(ang), V[1] + rr * Math.sin(ang)]);
  if (right) {
    const q = 0.45;
    const u1 = unit(sub(A, V));
    const u2 = unit(sub(B, V));
    const p1 = P([V[0] + u1[0] * q, V[1] + u1[1] * q]);
    const p2 = P([V[0] + (u1[0] + u2[0]) * q, V[1] + (u1[1] + u2[1]) * q]);
    const p3 = P([V[0] + u2[0] * q, V[1] + u2[1] * q]);
    g.append(s('path', { d: `M ${p1} L ${p2} L ${p3}`, class: 'gf-mark' }));
  } else {
    const [sx, sy] = at(a1, r);
    const [ex, ey] = at(a1 + d, r);
    // 화면은 y가 뒤집혀 있으므로 수학의 반시계(d > 0)가 화면의 시계 반대 방향(sweep 0)이다
    g.append(s('path', { d: `M ${sx} ${sy} A ${r * U} ${r * U} 0 0 ${d > 0 ? 0 : 1} ${ex} ${ey}`, class: 'gf-arc' }));
  }
  if (text) {
    const mid = a1 + d / 2;
    const rr = r + (Math.abs(d) < 0.7 ? 0.95 : 0.6);
    const [tx, ty] = at(mid, rr);
    g.append(s('text', { x: tx, y: ty + 5, class: 'gf-angle', 'text-anchor': 'middle' }, text));
  }
}

/** 선분 가운데의 같은 길이 표시(짧은 금 n개) */
function ticks(g, P, A, B, n) {
  const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  const u = unit(sub(B, A));
  const nrm = [-u[1], u[0]];
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * 0.16;
    const c = [m[0] + u[0] * o, m[1] + u[1] * o];
    const p1 = P([c[0] + nrm[0] * 0.2, c[1] + nrm[1] * 0.2]);
    const p2 = P([c[0] - nrm[0] * 0.2, c[1] - nrm[1] * 0.2]);
    g.append(s('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], class: 'gf-mark' }));
  }
}

/** 평행 표시(화살촉 n개). 같은 길이 표시(가운데)와 겹치지 않게 변의 2/3쯤에 둔다 */
function arrows(g, P, A, B, n) {
  const m = [A[0] + (B[0] - A[0]) * 0.7, A[1] + (B[1] - A[1]) * 0.7];
  const u = unit(sub(B, A));
  const nrm = [-u[1], u[0]];
  for (let i = 0; i < n; i++) {
    const c = [m[0] + u[0] * (i * 0.22), m[1] + u[1] * (i * 0.22)];
    const tip = P([c[0] + u[0] * 0.15, c[1] + u[1] * 0.15]);
    const l = P([c[0] - u[0] * 0.12 + nrm[0] * 0.18, c[1] - u[1] * 0.12 + nrm[1] * 0.18]);
    const r = P([c[0] - u[0] * 0.12 - nrm[0] * 0.18, c[1] - u[1] * 0.12 - nrm[1] * 0.18]);
    g.append(s('path', { d: `M ${l} L ${tip} L ${r}`, class: 'gf-mark' }));
  }
}

/**
 * 도형. { pts, closed=true, path?(false면 pts를 잇지 않음), names?, labels?: [{ at, text }](자리에 글자), angles?: [{ at, text?, right? }], ticks?: [[i, j, n]], par?: [[i, j, n]],
 *   sides?: [{ i, j, text }], segs?: [{ a, b, dash?, text?, name? }], ext?: [{ at, toward }] (변 늘이기), fill? }
 * 점 번호 i는 pts의 차례. segs의 a, b는 좌표.
 */
export function shape(sp) {
  const extra = [...(sp.segs ?? []).flatMap((x) => [x.a, x.b]), ...(sp.labels ?? []).map((l) => l.at)];
  const f = frame([...sp.pts, ...extra]);
  const svg = s('svg', { viewBox: `0 0 ${f.w} ${f.h}`, class: 'fig fig-geo', role: 'img' });
  const g = s('g');
  const pts = sp.pts;
  const n = pts.length;
  const P = f.P;
  if (n > 1 && sp.path !== false) {
    const d = pts.map((p, i) => `${i ? 'L' : 'M'} ${P(p)}`).join(' ') + (sp.closed === false ? '' : ' Z');
    g.append(s('path', { d, class: sp.fill === false ? 'gf-line' : 'gf-shape' }));
  }
  for (const x of sp.segs ?? []) {
    const [ax, ay] = P(x.a);
    const [bx, by] = P(x.b);
    g.append(s('line', { x1: ax, y1: ay, x2: bx, y2: by, class: x.dash ? 'gf-dash' : 'gf-line' }));
    if (x.text || x.name) {
      const m = [(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2];
      const u = unit(sub(x.b, x.a));
      const off = x.off ?? 0.45;
      const [tx, ty] = P([m[0] - u[1] * off, m[1] + u[0] * off]);
      g.append(s('text', { x: tx, y: ty + 5, class: x.name ? 'gf-name' : 'gf-side', 'text-anchor': 'middle' }, x.text ?? x.name));
    }
  }
  for (const [i, j, k] of sp.ticks ?? []) ticks(g, P, pts[i], pts[j], k);
  for (const [i, j, k] of sp.par ?? []) arrows(g, P, pts[i], pts[j], k);
  for (const a of sp.angles ?? []) {
    const V = a.v ?? pts[a.at];
    const A = a.from ?? pts[(a.at - 1 + n) % n];
    const B = a.to ?? pts[(a.at + 1) % n];
    angleMark(g, P, V, A, B, a);
  }
  for (const x of sp.sides ?? []) {
    const A = pts[x.i];
    const B = pts[x.j];
    const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    // 도형 밖으로: 무게중심에서 멀어지는 쪽
    const c = pts.reduce((acc, p) => [acc[0] + p[0] / n, acc[1] + p[1] / n], [0, 0]);
    const u = unit(sub(B, A));
    let nrm = [-u[1], u[0]];
    if ((m[0] - c[0]) * nrm[0] + (m[1] - c[1]) * nrm[1] < 0) nrm = [-nrm[0], -nrm[1]];
    const [tx, ty] = P([m[0] + nrm[0] * 0.5, m[1] + nrm[1] * 0.5]);
    g.append(s('text', { x: tx, y: ty + 5, class: 'gf-side', 'text-anchor': 'middle' }, x.text));
  }
  for (const l of sp.labels ?? []) {
    const [tx, ty] = P(l.at);
    g.append(s('text', { x: tx, y: ty + 6, class: 'gf-name', 'text-anchor': 'middle' }, l.text));
  }
  (sp.names ?? []).forEach((nm, i) => {
    if (!nm) return;
    const c = pts.reduce((acc, p) => [acc[0] + p[0] / n, acc[1] + p[1] / n], [0, 0]);
    const u = unit(sub(pts[i], c));
    const [tx, ty] = P([pts[i][0] + u[0] * 0.5, pts[i][1] + u[1] * 0.5]);
    g.append(s('text', { x: tx, y: ty + 6, class: 'gf-name', 'text-anchor': 'middle' }, nm));
  });
  svg.append(g);
  return svg;
}

/**
 * 각도기 몸(중심이 (0,0), 0° 선이 x축, 위쪽 반원). 화면 좌표(y가 아래)로 그린다. 판(protractor-board.js)도 쓴다.
 * 바깥 눈금은 왼쪽이 0°, 안쪽 눈금은 오른쪽이 0°다(흔한 각도기 꼴). 눈금은 5°마다, 이름은 10°마다
 */
export function protractorBody(R = 150) {
  const g = s('g', { class: 'pr' });
  g.append(s('path', { d: `M ${-R} 0 A ${R} ${R} 0 0 1 ${R} 0 Z`, class: 'pr-body' }));
  const pt = (deg, r) => [r * Math.cos((deg * Math.PI) / 180), -r * Math.sin((deg * Math.PI) / 180)];
  for (let d = 0; d <= 180; d += 5) {
    const big = d % 10 === 0;
    const [x1, y1] = pt(d, R);
    const [x2, y2] = pt(d, R - (big ? 14 : 8));
    g.append(s('line', { x1, y1, x2, y2, class: 'pr-tick' }));
    if (big) {
      const [ox, oy] = pt(d, R - 26);
      g.append(s('text', { x: ox, y: oy + 4, class: 'pr-outer', 'text-anchor': 'middle' }, String(180 - d)));
      const [ix, iy] = pt(d, R - 46);
      g.append(s('text', { x: ix, y: iy + 4, class: 'pr-inner', 'text-anchor': 'middle' }, String(d)));
    }
  }
  g.append(s('line', { x1: -R, y1: 0, x2: R, y2: 0, class: 'pr-base' }));
  g.append(s('circle', { cx: 0, cy: 0, r: 3, class: 'pr-center' }));
  return g;
}

/** 각도기 위에 놓인 각. { angle, left } 꼭짓점이 각도기 중심, 한 변이 0° 선 위(left면 왼쪽) */
export function protractor(sp) {
  const R = 150;
  const cx = R + 24;
  const cy = R + 24;
  const svg = s('svg', { viewBox: `0 0 ${2 * R + 48} ${R + 56}`, class: 'fig fig-protractor', role: 'img' });
  const body = protractorBody(R);
  body.setAttribute('transform', `translate(${cx} ${cy})`);
  svg.append(body);
  const pt = (deg, r) => [cx + r * Math.cos((deg * Math.PI) / 180), cy - r * Math.sin((deg * Math.PI) / 180)];
  const base = sp.left ? 180 : 0;
  const other = sp.left ? 180 - sp.angle : sp.angle;
  const [bx, by] = pt(base, R + 18);
  const [ox2, oy2] = pt(other, R + 18);
  svg.append(s('line', { x1: cx, y1: cy, x2: bx, y2: by, class: 'pr-arm' }));
  svg.append(s('line', { x1: cx, y1: cy, x2: ox2, y2: oy2, class: 'pr-arm' }));
  return svg;
}

export const GEO_KINDS = { shape, protractor };
