// 끌어 대는 각도기(2026-12-03). 아이가 각도기를 끌어 중심을 꼭짓점에 놓고, 돌려서 0° 선을 한 변에 맞춘 뒤 읽는다.
// 앱은 각을 재 주지 않는다(설계: 흥미_동기_검토 6번 고침 (3)). 손가락이 크므로 아주 가까이 가면 붙여 준다(중심 12px, 방향 3°).
// 응답: { center: 각도기 중심과 꼭짓점 사이(px), rotErr: 0° 선과 가까운 변 사이의 각(°) } — 읽은 수(x)는 화면이 따로 붙인다.
import { protractorBody } from './geo-figs.js';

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

export const BOARD = { W: 600, H: 440, R: 150, arm: 175, snapPx: 12, snapDeg: 3 };
const norm = (d) => ((d % 360) + 360) % 360;
/** 두 방향 사이의 작은 각(0~180) */
const diff = (a, b) => {
  const d = Math.abs(norm(a) - norm(b));
  return d > 180 ? 360 - d : d;
};
/** 각도기의 0° 선(양쪽 끝 방향 rot, rot+180)과 두 변(dirs) 사이의 가장 작은 각 */
export function rotError(rot, dirs) {
  return Math.min(...dirs.flatMap((d) => [diff(rot, d), diff(rot + 180, d)]));
}

/**
 * sp: { vx, vy, r0, a } 꼭짓점(화면 좌표), 한 변의 방향 r0(수학 방향, 반시계), 각 a. 다른 변은 r0 + a
 * labels: { rotL, rotR, fine, hint }
 */
export function protractorBoard(sp, labels, onChange) {
  const { W, H, R, arm } = BOARD;
  const out = { el: h('div', 'board prot-board'), edits: 0 };
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'prot-svg', role: 'application', 'aria-label': labels.hint });
  const dirs = [sp.r0, sp.r0 + sp.a];
  const end = (d) => [sp.vx + arm * Math.cos((d * Math.PI) / 180), sp.vy - arm * Math.sin((d * Math.PI) / 180)];
  // 각도기. 처음에는 왼쪽 아래 구석, 0° 선이 가로(꼭짓점에도 변에도 맞지 않은 자리)
  const st = { x: R + 14, y: H - 24, rot: 0 };
  const g = s('g', { class: 'prot-tool' });
  const body = protractorBody(R);
  body.classList.add('prot-body');
  const handle = s('g', { class: 'prot-handle' });
  handle.append(s('line', { x1: 0, y1: -R, x2: 0, y2: -R - 26, class: 'prot-handle-stem' }));
  handle.append(s('circle', { cx: 0, cy: -R - 34, r: 14, class: 'prot-handle-knob' }));
  handle.append(s('text', { x: 0, y: -R - 29, class: 'prot-handle-icon', 'text-anchor': 'middle' }, '↻'));
  g.append(body, handle);
  svg.append(g);
  // 각은 각도기 위에 그린다(실제 각도기는 투명해서 변이 비쳐 보인다). 누르기는 각도기로 간다
  for (const d of dirs) {
    const [x, y] = end(d);
    svg.append(s('line', { x1: sp.vx, y1: sp.vy, x2: x, y2: y, class: 'pr-arm prot-arm' }));
  }
  svg.append(s('circle', { cx: sp.vx, cy: sp.vy, r: 4, class: 'prot-vertex' }));
  const draw = () => g.setAttribute('transform', `translate(${st.x} ${st.y}) rotate(${-st.rot})`);
  draw();

  const snap = () => {
    if (Math.hypot(st.x - sp.vx, st.y - sp.vy) < BOARD.snapPx) {
      st.x = sp.vx;
      st.y = sp.vy;
    }
    for (const d of dirs) for (const k of [d, d + 180]) if (diff(st.rot, k) < BOARD.snapDeg) st.rot = norm(k);
  };
  const changed = () => {
    snap();
    draw();
    out.edits += 1;
    onChange();
  };
  const toSvg = (e) => {
    const m = svg.getScreenCTM();
    return m ? new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()) : null;
  };
  let mode = null;
  let grab = null;
  svg.addEventListener('pointerdown', (e) => {
    const p = toSvg(e);
    if (!p) return;
    const onHandle = e.target.closest?.('.prot-handle');
    const onBody = e.target.closest?.('.prot-body');
    if (!onHandle && !onBody) return;
    e.preventDefault();
    svg.setPointerCapture?.(e.pointerId);
    mode = onHandle ? 'turn' : 'move';
    grab = { dx: p.x - st.x, dy: p.y - st.y };
  });
  svg.addEventListener('pointermove', (e) => {
    if (!mode) return;
    const p = toSvg(e);
    if (!p) return;
    if (mode === 'move') {
      st.x = Math.max(0, Math.min(W, p.x - grab.dx));
      st.y = Math.max(0, Math.min(H, p.y - grab.dy));
    } else {
      // 손잡이는 90° 쪽에 있다: 손가락 방향 − 90° = 0° 선의 방향
      st.rot = norm((Math.atan2(st.y - p.y, p.x - st.x) * 180) / Math.PI - 90);
    }
    snap();
    draw();
  });
  const stop = () => {
    if (!mode) return;
    mode = null;
    out.edits += 1;
    onChange();
  };
  svg.addEventListener('pointerup', stop);
  svg.addEventListener('pointercancel', stop);

  // 돌리기 단추(손잡이를 쓰기 어려울 때). 5°와 1°
  const row = h('div', 'prot-tools');
  for (const [text, d] of [[`${labels.rotL} 5°`, 5], [`${labels.rotL} 1°`, 1], [`${labels.rotR} 1°`, -1], [`${labels.rotR} 5°`, -5]]) {
    const b = h('button', 'btn prot-btn', text);
    b.type = 'button';
    b.addEventListener('click', () => {
      st.rot = norm(st.rot + d);
      changed();
    });
    row.append(b);
  }
  out.el.append(svg, row, h('p', 'hint', labels.hint));
  out.response = () => ({ center: Math.round(Math.hypot(st.x - sp.vx, st.y - sp.vy)), rotErr: Math.round(rotError(st.rot, dirs)) });
  out.ready = () => true;
  out.state = st; // 시험·점검용
  return out;
}
