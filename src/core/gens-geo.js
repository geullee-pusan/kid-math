// 둘째 줄기(4학년까지의 도형·측정) 문항 틀(2026-12-03). 4-2 삼각형·사각형·다각형과 4-1 각도의 열쇠 조각부터.
// 조각·얼굴은 data/map/gen_mapping.json이 붙인다. 화면 글은 src/content/explore.json. 그리기는 src/ui/geo-figs.js.
//   { kind: 'shape', pts: [[x, y], ...], closed?, names?, angles?: [{ at | v, from?, to?, text?, right? }],
//     ticks?: [[i, j, 개수]], par?: [[i, j, 개수]], sides?: [{ i, j, text }], segs?: [{ a, b, dash?, text?, name? }] }
//   { kind: 'protractor', angle, left }   각도기 위의 각(바깥 눈금은 왼쪽이 0°, 안쪽 눈금은 오른쪽이 0°)
// 그림은 실제 각도·길이대로 그린다. 놓인 방향은 돌려서 낸다(밑변이 아래에 있는 모양만 알아보는 버릇을 막는다: shape-orientation-prototype).
// 틀마다 right(p)와 wrongs(p)를 둔다(시험이 채점을 확인한다).
import { randInt } from './rng.js';
import { gradeTwoTier, pickOne, shuffle } from './gen-util.js';

const KN = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ'];
const rad = (d) => (d * Math.PI) / 180;
const e = (deg) => [Math.cos(rad(deg)), Math.sin(rad(deg))];
const r2 = (v) => Math.round(v * 1000) / 1000;

/** 무게중심을 축으로 deg만큼 돌린다 */
function rotate(pts, deg) {
  const n = pts.length;
  const c = pts.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
  const [co, si] = e(deg);
  return pts.map(([x, y]) => [r2(c[0] + (x - c[0]) * co - (y - c[1]) * si), r2(c[1] + (x - c[0]) * si + (y - c[1]) * co)]);
}

/** 두 밑각으로 삼각형: A(0,0), B(L,0), C. 반시계 차례 */
function triangle(a, b, L = 6) {
  const ac = (L * Math.sin(rad(b))) / Math.sin(rad(a + b));
  return [[0, 0], [L, 0], [r2(ac * Math.cos(rad(a))), r2(ac * Math.sin(rad(a)))]];
}

/** 내각이 alphas(반시계 차례, 합 360)인 사각형. 첫 변 길이 w. 길이가 모두 양수가 되는 l2를 찾는다(없으면 null) */
function quadFromAngles(al, w = 6) {
  const th1 = 180 - al[1];
  const th2 = th1 + 180 - al[2];
  const th3 = th2 + 180 - al[3];
  for (const l2 of [4, 5, 3, 6, 2.5, 7]) {
    // w e0 + l1 e1 + l2 e2 + l3 e3 = 0 을 l1, l3로 푼다
    const [a1, b1] = e(th1);
    const [a3, b3] = e(th3);
    const [c2, d2] = e(th2);
    const rx = -(w + l2 * c2);
    const ry = -(l2 * d2);
    const det = a1 * b3 - a3 * b1;
    if (Math.abs(det) < 1e-6) continue;
    const l1 = (rx * b3 - a3 * ry) / det;
    const l3 = (a1 * ry - rx * b1) / det;
    if (l1 > 2 && l3 > 2 && l1 < 7.5 && l3 < 7.5) { // 너무 길쭉하면 그림이 줄어 각도 글씨가 작아진다
      const v1 = [w, 0];
      const v2 = [w + l1 * a1, l1 * b1];
      const v3 = [v2[0] + l2 * c2, v2[1] + l2 * d2];
      return [[0, 0], v1, v2, v3].map(([x, y]) => [r2(x), r2(y)]);
    }
  }
  return null;
}

/** 정n각형(반지름 R) */
function regular(n, R = 3.2, start = 90) {
  return Array.from({ length: n }, (_, i) => [r2(R * Math.cos(rad(start + (360 * i) / n))), r2(R * Math.sin(rad(start + (360 * i) / n)))]);
}

/** 사각형 종류별 그림(표시 포함): square, rect, rhombus, pgram, trapezoid */
function quadFig(rng, kind) {
  let pts;
  const marks = {};
  if (kind === 'square') pts = [[0, 0], [4, 0], [4, 4], [0, 4]];
  else if (kind === 'rect') pts = [[0, 0], [6, 0], [6, 3.6], [0, 3.6]];
  else if (kind === 'rhombus') {
    const a = pickOne(rng, [55, 60, 65, 70]);
    const [c, s] = e(a);
    pts = [[0, 0], [4.5, 0], [4.5 + 4.5 * c, 4.5 * s], [4.5 * c, 4.5 * s]];
  } else if (kind === 'pgram') {
    const a = pickOne(rng, [55, 60, 65, 70]);
    const [c, s] = e(a);
    pts = [[0, 0], [6, 0], [6 + 3.6 * c, 3.6 * s], [3.6 * c, 3.6 * s]];
  } else {
    // 사다리꼴: 위아래만 평행(옆변은 기울기가 다르다)
    pts = [[0, 0], [7, 0], [5.2, 3.4], [1.4, 3.4]];
  }
  pts = pts.map(([x, y]) => [r2(x), r2(y)]);
  if (kind === 'square' || kind === 'rect') marks.angles = [0, 1, 2, 3].map((at) => ({ at, right: true }));
  if (kind === 'square' || kind === 'rhombus') marks.ticks = [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 0, 1]];
  if (kind === 'rect' || kind === 'pgram') marks.ticks = [[0, 1, 1], [2, 3, 1], [1, 2, 2], [3, 0, 2]];
  if (kind === 'trapezoid') marks.par = [[0, 1, 1], [3, 2, 1]];
  else marks.par = [[0, 1, 1], [3, 2, 1], [1, 2, 2], [0, 3, 2]];
  return { kind: 'shape', pts: rotate(pts, pickOne(rng, [0, 15, 30, -20, 160, 200])), ...marks };
}
// 2022 교과서 정의: 사다리꼴은 평행한 변이 한 쌍이라도 있는 사각형(평행사변형도 사다리꼴이다)
const QUAD_NAMES = { square: ['trapezoid', 'pgram', 'rhombus', 'rect', 'square'], rect: ['trapezoid', 'pgram', 'rect'], rhombus: ['trapezoid', 'pgram', 'rhombus'], pgram: ['trapezoid', 'pgram'], trapezoid: ['trapezoid'] };

/** 각도기를 맞췄다고 보는 한계(판이 12px·3° 안에서 붙여 주므로 그보다 넉넉히) */
export const PROT_ALIGN = { px: 15, deg: 5 };

const numGrade = (want, traps) => (p, r) => {
  const got = r?.x;
  const correct = got === want(p);
  const tags = [];
  if (!correct && got != null) for (const [val, tag] of traps(p)) if (got === val && val !== want(p) && !tags.includes(tag)) tags.push(tag);
  return { correct, tags };
};
const pickGrade = (p, r) => {
  const o = p.options[r?.choice];
  return { correct: !!o?.ok, tags: o && !o.ok && o.tag ? [o.tag] : [] };
};
const ANS3 = (rng) => shuffle(rng, ['wrong', 'right', 'unknown']);
/** 5의 배수 각 셋(합 180): kind acute | right | obtuse */
function triAngles(rng, kind) {
  for (;;) {
    let a;
    let b;
    if (kind === 'right') {
      a = 90;
      b = randInt(rng, 5, 13) * 5;
    } else if (kind === 'obtuse') {
      a = randInt(rng, 19, 28) * 5;
      b = randInt(rng, 4, Math.floor((175 - a) / 5)) * 5;
    } else {
      a = randInt(rng, 10, 17) * 5;
      b = randInt(rng, 10, 17) * 5;
    }
    const c = 180 - a - b;
    if (c < 20) continue;
    if (kind === 'acute' && (c >= 90 || c < 35)) continue;
    return shuffle(rng, [a, b, c]);
  }
}
/** 세 각(차례대로 꼭짓점 0, 1, 2)인 삼각형 그림 점 */
const triPts = (ang, rot) => rotate(triangle(ang[0], ang[1]), rot);
const kindOf = (ang) => (ang.includes(90) ? 'right' : ang.some((x) => x > 90) ? 'obtuse' : 'acute');

/**
 * 두 각을 한 그림에(같은 비율로) 나란히. 각마다 { deg, L, name, turn } — 변의 길이를 견주는 문항이라 그림마다 따로 줄이면 안 된다
 * 이름은 꼭짓점 아래에 둔다
 */
function twoAngles(list) {
  const segs = [];
  const angles = [];
  const pts = [];
  const labels = [];
  let x0 = 0;
  for (const { deg, L, name, turn = 0 } of list) {
    const [c, s] = e(turn);
    const tr = ([x, y]) => [r2(x0 + x * c - y * s), r2(x * s + y * c)];
    const V = tr([0, 0]);
    const A = tr([L, 0]);
    const B = tr([L * Math.cos(rad(deg)), L * Math.sin(rad(deg))]);
    segs.push({ a: V, b: A }, { a: V, b: B });
    angles.push({ v: V, from: A, to: B, r: 0.6 });
    labels.push({ at: [V[0], r2(V[1] - 0.75)], text: name });
    pts.push(V);
    x0 += Math.max(L, L * Math.cos(rad(deg))) + 2;
  }
  return { kind: 'shape', pts, path: false, segs, angles, labels };
}

export const GEO_GENS = {
  // ---- 삼각형: 세 각을 보고 예각·직각·둔각삼각형 ----
  'tri-kind-angles': {
    unit: null,
    view: 'figtext',
    eta: 0.33,
    cards: [],
    make(rng) {
      const kind = pickOne(rng, ['acute', 'right', 'obtuse', 'obtuse']);
      const ang = triAngles(rng, kind);
      const pts = triPts(ang, pickOne(rng, [0, 25, 70, 150, 210, 300]));
      const angles = ang.map((v, at) => ({ at, text: `${v}°`, right: v === 90 }));
      const options = shuffle(rng, ['acute', 'right', 'obtuse']).map((k) => ({ key: k, ok: k === kind, tag: k === 'acute' ? 'two-condition-one-met' : 'angle-type-misread' }));
      return { kind, ang, figs: [{ kind: 'shape', pts, angles }], options };
    },
    right: (p) => ({ choice: p.options.findIndex((o) => o.ok) }),
    wrongs: (p) => (p.kind === 'acute' ? [] : [{ r: { choice: p.options.findIndex((o) => o.key === 'acute') }, tags: ['two-condition-one-met'] }]),
    grade: pickGrade,
  },

  // ---- 삼각형: 두 각만 알 때 어떤 삼각형인가(나머지 각을 구해야 한다) ----
  'tri-kind-two': {
    unit: null,
    view: 'figtext',
    eta: 0.33,
    cards: [],
    make(rng) {
      const kind = pickOne(rng, ['obtuse', 'obtuse', 'right', 'acute']);
      let a;
      let b;
      do {
        a = randInt(rng, 4, 17) * 5;
        b = randInt(rng, 4, 17) * 5;
      } while (kind === 'obtuse' ? a + b >= 90 || a + b < 40 : kind === 'right' ? a + b !== 90 : a + b <= 90 || a + b > 150);
      const options = shuffle(rng, ['acute', 'right', 'obtuse']).map((k) => ({ key: k, ok: k === kind, tag: k === 'acute' ? 'two-condition-one-met' : 'angle-type-misread' }));
      return { kind, a, b, c: 180 - a - b, figs: [], options };
    },
    right: (p) => ({ choice: p.options.findIndex((o) => o.ok) }),
    wrongs: (p) => (p.kind === 'acute' ? [] : [{ r: { choice: p.options.findIndex((o) => o.key === 'acute') }, tags: ['two-condition-one-met'] }]),
    grade: pickGrade,
  },

  // ---- 까닭: "예각이 두 개 있으니 예각삼각형" ----
  'why-acute-two': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const ang = triAngles(rng, 'obtuse');
      const pts = triPts(ang, pickOne(rng, [0, 40, 160, 230]));
      return { ang, fig: { kind: 'shape', pts, angles: ang.map((v, at) => ({ at, text: `${v}°` })) }, answers: ANS3(rng), reasons: shuffle(rng, ['ok', 'two-condition-one-met', 'looks-pointy', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('two-condition-one-met') }, tags: ['two-condition-one-met'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'two-condition-one-met' } }),
  },

  // ---- 이등변삼각형의 각: 꼭지각을 알면 밑각, 밑각을 알면 꼭지각 ----
  'iso-angle': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const variant = rng() < 0.5 ? 'apex' : 'base';
      const apex = randInt(rng, 10, 32) * 4 + (rng() < 0.5 ? 0 : 2); // 짝수: 밑각이 자연수
      const base = (180 - apex) / 2;
      // 밑변 0-1, 꼭짓점 2. 같은 두 변 0-2, 1-2에 같은 표시
      const pts = rotate(triangle(base, base), pickOne(rng, [0, 30, 90, 180, 250, 320]));
      const angles = variant === 'apex' ? [{ at: 2, text: `${apex}°` }, { at: 0, text: '?' }] : [{ at: 0, text: `${base}°` }, { at: 2, text: '?' }];
      return { variant, apex, base, x: variant === 'apex' ? base : apex, given: variant === 'apex' ? apex : base, unitName: '°', figs: [{ kind: 'shape', pts, angles, ticks: [[0, 2, 1], [1, 2, 1]] }] };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => (p.variant === 'apex' ? [{ r: { x: 180 - p.apex }, tags: ['iso-halve-missed'] }] : [{ r: { x: 180 - p.base }, tags: ['iso-one-base'] }]),
    grade: numGrade((p) => p.x, (p) => (p.variant === 'apex' ? [[180 - p.apex, 'iso-halve-missed'], [p.apex, 'iso-same-angle-misplaced']] : [[180 - p.base, 'iso-one-base'], [p.base, 'iso-same-angle-misplaced']])),
  },

  // ---- 까닭: 정삼각형의 한 각이 60°인 까닭 ----
  'why-equi-60': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      return { fig: { kind: 'shape', pts: rotate(regular(3), pickOne(rng, [0, 20, 60, 180])), ticks: [[0, 1, 1], [1, 2, 1], [2, 0, 1]] }, answers: shuffle(rng, ['60', '90', '180']), reasons: shuffle(rng, ['ok', 'turn-360', 'side-length', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('60'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('180'), reason: p.reasons.indexOf('vague') }, tags: ['angle-sum-rule-misapplied'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: '60', wrongTags: { 90: 'angle-sum-rule-misapplied', 180: 'angle-sum-rule-misapplied' } }),
  },

  // ---- 이등변삼각형의 둘레(같은 두 변 가운데 하나를 알 때 나머지 변) ----
  'iso-perimeter': {
    unit: null,
    view: 'numberin',
    eta: 0.03,
    cards: [],
    make(rng) {
      let a;
      let x;
      do {
        a = randInt(rng, 5, 15);
        x = randInt(rng, 3, 2 * a - 1);
      } while (x === a || (a + x) % 2 === 0 || x === (a + x) / 2);
      return { a, x, P: 2 * a + x, unitName: 'cm' };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [{ r: { x: p.P - p.a }, tags: ['iso-one-side-subtracted'] }],
    grade: numGrade((p) => p.x, (p) => [[p.P - p.a, 'iso-one-side-subtracted'], [(p.P - p.a) / 2, 'iso-equal-side-misread']]),
  },

  // ---- 까닭: 정삼각형은 이등변삼각형인가 ----
  'why-equi-iso': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      return { fig: { kind: 'shape', pts: rotate(regular(3), pickOne(rng, [0, 25, 180])), ticks: [[0, 1, 1], [1, 2, 1], [2, 0, 1]] }, answers: ANS3(rng), reasons: shuffle(rng, ['ok', 'class-inclusion-rejected', 'look', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('class-inclusion-rejected') }, tags: ['class-inclusion-rejected'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'class-inclusion-rejected' } }),
  },

  // ---- 까닭: 두 기준을 함께 만족하는 삼각형이 있을까 ----
  'why-two-criteria': {
    unit: null,
    view: 'twotier',
    eta: 0.12,
    cards: [],
    make(rng) {
      const variant = pickOne(rng, ['equi-obtuse', 'equi-right', 'iso-right', 'iso-obtuse']);
      return { variant, answers: shuffle(rng, ['yes', 'no']), reasons: shuffle(rng, ['ok-equi', 'ok-iso', 'one-name', 'vague']) };
    },
    right: (p) => (p.variant.startsWith('equi') ? { answer: p.answers.indexOf('no'), reason: p.reasons.indexOf('ok-equi') } : { answer: p.answers.indexOf('yes'), reason: p.reasons.indexOf('ok-iso') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf(p.variant.startsWith('equi') ? 'yes' : 'no'), reason: p.reasons.indexOf('one-name') }, tags: ['two-criteria-confused'] }],
    grade: (p, r) =>
      gradeTwoTier(p, r, {
        right: p.variant.startsWith('equi') ? 'no' : 'yes',
        good: [p.variant.startsWith('equi') ? 'ok-equi' : 'ok-iso'],
        wrongTags: { yes: 'two-criteria-confused', no: 'two-criteria-confused' },
      }),
  },

  // ---- 수직: 수직인 두 직선과 한 직선이 만든 각 ----
  'perp-angle': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const a = randInt(rng, 4, 13) * 5; // 20°~65°: ?(90° − a)도 눈으로 보일 만큼 크게
      const O = [0, 0];
      const rot = pickOne(rng, [0, 20, -25]);
      // 가로 직선, 세로 직선(수직), 가로에서 a°만큼 벌어진 직선. ?는 그 직선과 세로 직선 사이
      const H1 = [4, 0];
      const H2 = [-4, 0];
      const V1 = [0, 3.6];
      const V2 = [0, -3.6];
      const L1 = [3.8 * Math.cos(rad(a)), 3.8 * Math.sin(rad(a))];
      const pts = [O];
      const rp = (p) => {
        const [c, s] = e(rot);
        return [r2(p[0] * c - p[1] * s), r2(p[0] * s + p[1] * c)];
      };
      const segs = [{ a: rp(H2), b: rp(H1) }, { a: rp(V2), b: rp(V1) }, { a: rp(O), b: rp(L1) }];
      const angles = [
        { v: rp(O), from: rp(H1), to: rp(L1), text: `${a}°` },
        { v: rp(O), from: rp(L1), to: rp(V1), text: '?', r: 1.2 },
        { v: rp(O), from: rp(H2), to: rp(V2), right: true },
      ];
      return { a, x: 90 - a, unitName: '°', figs: [{ kind: 'shape', pts, path: false, segs, angles }] };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [{ r: { x: 180 - p.a }, tags: ['perp-as-straight'] }],
    grade: numGrade((p) => p.x, (p) => [[180 - p.a, 'perp-as-straight'], [p.a, 'angle-copied']]),
  },

  // ---- 평행선 사이의 거리를 나타내는 선분 ----
  'parallel-distance': {
    unit: null,
    view: 'figtext',
    eta: 0.33,
    cards: [],
    make(rng) {
      const h = pickOne(rng, [2.6, 3, 3.4]);
      const xs = shuffle(rng, [1.2, 4, 6.8]);
      const tilt = [pickOne(rng, [-1.6, 1.8]), 0, pickOne(rng, [1.4, -2])];
      const marks = ['①', '②', '③'];
      const segs = [{ a: [-0.5, 0], b: [9, 0] }, { a: [-0.5, h], b: [9, h] }];
      const order = shuffle(rng, [0, 1, 2]); // 몇째 선분이 수선인가
      const options = [];
      order.forEach((t, i) => {
        const x = xs[i];
        segs.push({ a: [x, 0], b: [r2(x + tilt[t]), h], dash: true, name: marks[i], off: 0.55 });
        options.push({ key: 'mark', mk: marks[i], ok: tilt[t] === 0, tag: 'parallel-distance-slant' });
      });
      return { figs: [{ kind: 'shape', pts: [[0, 0]], path: false, segs }], options };
    },
    right: (p) => ({ choice: p.options.findIndex((o) => o.ok) }),
    wrongs: (p) => [{ r: { choice: p.options.findIndex((o) => !o.ok) }, tags: ['parallel-distance-slant'] }],
    grade: pickGrade,
  },

  // ---- 까닭: 길이가 다른 두 선분은 평행할 수 없다? ----
  'why-parallel-length': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const l1 = pickOne(rng, [6, 7]);
      const l2 = pickOne(rng, [3, 3.5]);
      const rot = pickOne(rng, [0, 25, -30]);
      const [c, s] = e(rot);
      const rp = ([x, y]) => [r2(x * c - y * s), r2(x * s + y * c)];
      const A = rp([0, 0]);
      const B = rp([l1, 0]);
      const C = rp([1.5, 2.6]);
      const D = rp([1.5 + l2, 2.6]);
      return { fig: { kind: 'shape', pts: [A, B, C, D], path: false, segs: [{ a: A, b: B }, { a: C, b: D }], par: [[0, 1, 1], [2, 3, 1]] }, answers: ANS3(rng), reasons: shuffle(rng, ['ok', 'parallel-same-length', 'look', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('parallel-same-length') }, tags: ['parallel-same-length'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'parallel-same-length' } }),
  },

  // ---- 사각형 사이의 관계: 붙일 수 있는 이름을 모두 고르기 ----
  'quad-names': {
    unit: null,
    view: 'figmulti',
    eta: 0.06,
    cards: [],
    make(rng) {
      const kind = pickOne(rng, ['square', 'rect', 'rhombus', 'pgram', 'square']);
      const options = shuffle(rng, ['trapezoid', 'pgram', 'rhombus', 'rect', 'square']).map((k) => ({ key: k, ok: QUAD_NAMES[kind].includes(k) }));
      return { kind, figs: [quadFig(rng, kind)], options };
    },
    right: (p) => ({ picked: p.options.map((o, i) => (o.ok ? i : -1)).filter((i) => i >= 0) }),
    wrongs: (p) => [{ r: { picked: [p.options.findIndex((o) => o.key === p.kind)] }, tags: ['class-inclusion-rejected'] }],
    grade(p, r) {
      const picked = new Set(Array.isArray(r?.picked) ? r.picked : []);
      const want = new Set(p.options.map((o, i) => (o.ok ? i : -1)).filter((i) => i >= 0));
      const correct = picked.size === want.size && [...want].every((i) => picked.has(i));
      const tags = [];
      if (!correct && picked.size) {
        if ([...want].some((i) => !picked.has(i))) tags.push('class-inclusion-rejected');
        if ([...picked].some((i) => !want.has(i))) tags.push('name-overreach');
      }
      return { correct, tags };
    },
  },

  // ---- 까닭: "정사각형은 마름모다", "마름모는 정사각형이다" ----
  'why-quad-relation': {
    unit: null,
    view: 'twotier',
    eta: 0.12,
    cards: [],
    make(rng) {
      const variant = pickOne(rng, ['sq-rh', 'rh-sq', 'rect-pg', 'pg-rect']);
      return { variant, answers: shuffle(rng, ['always', 'not-always']), reasons: shuffle(rng, ['ok-has', 'ok-missing', 'class-inclusion-rejected', 'shape-orientation-prototype']) };
    },
    right: (p) => (['sq-rh', 'rect-pg'].includes(p.variant) ? { answer: p.answers.indexOf('always'), reason: p.reasons.indexOf('ok-has') } : { answer: p.answers.indexOf('not-always'), reason: p.reasons.indexOf('ok-missing') }),
    wrongs: (p) =>
      ['sq-rh', 'rect-pg'].includes(p.variant)
        ? [{ r: { answer: p.answers.indexOf('not-always'), reason: p.reasons.indexOf('class-inclusion-rejected') }, tags: ['class-inclusion-rejected'] }]
        : [{ r: { answer: p.answers.indexOf('always'), reason: p.reasons.indexOf('ok-has') }, tags: ['class-inclusion-reversed'] }],
    grade: (p, r) => {
      const up = ['sq-rh', 'rect-pg'].includes(p.variant);
      return gradeTwoTier(p, r, { right: up ? 'always' : 'not-always', good: [up ? 'ok-has' : 'ok-missing'], wrongTags: up ? { 'not-always': 'class-inclusion-rejected' } : { always: 'class-inclusion-reversed' } });
    },
  },

  // ---- 평행사변형의 각: 이웃한 각(180° − a) 또는 마주 보는 각(a) ----
  'pgram-angle': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const variant = rng() < 0.65 ? 'adjacent' : 'opposite';
      const a = randInt(rng, 10, 16) * 5;
      const [c, s] = e(a);
      const pts = rotate([[0, 0], [6, 0], [6 + 3.6 * c, 3.6 * s], [3.6 * c, 3.6 * s]].map(([x, y]) => [r2(x), r2(y)]), pickOne(rng, [0, 15, 180, -20]));
      const angles = [{ at: 0, text: `${a}°` }, { at: variant === 'adjacent' ? 1 : 2, text: '?' }];
      return { variant, a, x: variant === 'adjacent' ? 180 - a : a, unitName: '°', figs: [{ kind: 'shape', pts, angles, par: [[0, 1, 1], [3, 2, 1], [1, 2, 2], [0, 3, 2]] }] };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [{ r: { x: p.variant === 'adjacent' ? p.a : 180 - p.a }, tags: ['pgram-opposite-adjacent'] }],
    grade: numGrade((p) => p.x, (p) => [[p.variant === 'adjacent' ? p.a : 180 - p.a, 'pgram-opposite-adjacent'], [360 - p.a, 'angle-sum-rule-misapplied']]),
  },

  // ---- 마름모와 대각선: 마름모 안 이등변삼각형의 밑각 ----
  'rhombus-tri': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const b = randInt(rng, 25, 70) * 2; // 꼭짓점 ㄴ의 각(짝수)
      // ㄱ(0) ㄴ(1) ㄷ(2) ㄹ(3). 각 ㄴ = b. ㄱㄴ = ㄴㄷ = 4
      const B = [0, 0];
      const A = [4 * Math.cos(rad(90 + b / 2)), 4 * Math.sin(rad(90 + b / 2))];
      const C = [4 * Math.cos(rad(90 - b / 2)), 4 * Math.sin(rad(90 - b / 2))];
      const D = [A[0] + C[0], A[1] + C[1]];
      const raw = [A, B, C, D].map(([x, y]) => [r2(x), r2(y)]);
      const pts = rotate(raw, pickOne(rng, [0, 30, 90, -40]));
      return {
        b,
        x: (180 - b) / 2,
        unitName: '°',
        figs: [{ kind: 'shape', pts, names: KN.slice(0, 4), ticks: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 0, 1]], segs: [{ a: pts[0], b: pts[2], dash: true }], angles: [{ at: 1, text: `${b}°` }, { at: 0, from: pts[1], to: pts[2], text: '?' }] }],
      };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [{ r: { x: 180 - p.b }, tags: ['iso-halve-missed'] }],
    grade: numGrade((p) => p.x, (p) => [[180 - p.b, 'iso-halve-missed'], [p.b / 2, 'rhombus-diagonal-bisect']]),
  },

  // ---- 대각선의 수: 그린 다각형(사각형~육각형) ----
  'diag-count': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const n = randInt(rng, 4, 6);
      return { n, x: (n * (n - 3)) / 2, unitName: '개', figs: [{ kind: 'shape', pts: rotate(regular(n), pickOne(rng, [0, 10, 20])) }] };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [{ r: { x: p.n * (p.n - 3) }, tags: ['diagonal-double-count'] }],
    grade: numGrade((p) => p.x, (p) => [[p.n * (p.n - 3), 'diagonal-double-count'], [p.n - 3, 'diagonal-one-vertex'], [p.n, 'diagonal-as-side']]),
  },

  // ---- 대각선의 수: 그리기 어려운 다각형(칠각형~십각형). 규칙으로 ----
  'diag-count-rule': {
    unit: null,
    view: 'numberin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const n = randInt(rng, 7, 10);
      return { n, name: ['칠각형', '팔각형', '구각형', '십각형'][n - 7], x: (n * (n - 3)) / 2, unitName: '개' };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [{ r: { x: p.n * (p.n - 3) }, tags: ['diagonal-double-count'] }, { r: { x: p.n - 3 }, tags: ['diagonal-one-vertex'] }],
    grade: numGrade((p) => p.x, (p) => [[p.n * (p.n - 3), 'diagonal-double-count'], [p.n - 3, 'diagonal-one-vertex']]),
  },

  // ---- 까닭: 삼각형에는 대각선이 없다 ----
  'why-tri-no-diag': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      return { answers: shuffle(rng, ['0', '3', '1']), reasons: shuffle(rng, ['ok', 'side-as-diagonal', 'too-small', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('0'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('3'), reason: p.reasons.indexOf('side-as-diagonal') }, tags: ['diagonal-as-side'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: '0', wrongTags: { 3: 'diagonal-as-side', 1: 'diagonal-as-side' } }),
  },

  // ---- 정다각형의 한 각 ----
  'regular-angle': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const n = pickOne(rng, [5, 6, 8, 9, 10]);
      const fig = n <= 8 ? [{ kind: 'shape', pts: regular(n), angles: [{ at: 0, text: '?' }], ticks: regular(n).map((_, i) => [i, (i + 1) % n, 1]) }] : [];
      return { n, name: { 5: '정오각형', 6: '정육각형', 8: '정팔각형', 9: '정구각형', 10: '정십각형' }[n], x: ((n - 2) * 180) / n, unitName: '°', figs: fig };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [{ r: { x: 360 / p.n }, tags: ['regular-angle-exterior'] }, { r: { x: (p.n - 2) * 180 }, tags: ['regular-angle-sum'] }],
    grade: numGrade((p) => p.x, (p) => [[360 / p.n, 'regular-angle-exterior'], [(p.n - 2) * 180, 'regular-angle-sum']]),
  },

  // ---- 까닭: 네 변이 같은 마름모는 정다각형인가 ----
  'why-rhombus-regular': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      return { fig: quadFig(rng, 'rhombus'), answers: ANS3(rng), reasons: shuffle(rng, ['ok', 'sides-only', 'look', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('sides-only') }, tags: ['regular-sides-only'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'regular-sides-only' } }),
  },

  // ---- 각도기 읽기: 0°에서 시작한 눈금으로 ----
  'protractor-read': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      let a;
      do a = randInt(rng, 3, 33) * 5;
      while (a === 90 || Math.abs(a - 90) < 15);
      const left = rng() < 0.5;
      return { a, left, x: a, unitName: '°', figs: [{ kind: 'protractor', angle: a, left }] };
    },
    right: (p) => ({ x: p.a }),
    wrongs: (p) => [{ r: { x: 180 - p.a }, tags: ['protractor-wrong-scale'] }],
    grade: numGrade((p) => p.a, (p) => [[180 - p.a, 'protractor-wrong-scale']]),
  },

  // ---- 삼각형 세 각의 합: 나머지 한 각 ----
  'tri-third': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const ang = triAngles(rng, pickOne(rng, ['acute', 'obtuse']));
      const ask = randInt(rng, 0, 2);
      const pts = triPts(ang, pickOne(rng, [0, 35, 120, 200, 290]));
      const angles = ang.map((v, at) => ({ at, text: at === ask ? '?' : `${v}°` }));
      const known = ang.filter((_, i) => i !== ask);
      return { ang, ask, known, x: ang[ask], unitName: '°', figs: [{ kind: 'shape', pts, angles }] };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [{ r: { x: 360 - p.known[0] - p.known[1] }, tags: ['angle-sum-rule-misapplied'] }],
    grade: numGrade((p) => p.x, (p) => [[360 - p.known[0] - p.known[1], 'angle-sum-rule-misapplied'], [180 - p.known[0], 'subtract-one-only'], [180 - p.known[1], 'subtract-one-only']]),
  },

  // ---- 삼각형 밖의 각(한 변을 늘인 각) ----
  'tri-exterior': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      let a;
      let b;
      do {
        a = randInt(rng, 7, 17) * 5;
        b = randInt(rng, 7, 17) * 5;
      } while (a + b >= 160 || a === b);
      // ㄱ(0,0) ㄴ(6,0) ㄷ: 밑각 a, b. 변 ㄱㄴ을 ㄴ 너머로 늘인다. ㄴ의 바깥 각 = 180 − b = a + c
      // 주어진 것: 각 ㄱ(a)과 각 ㄷ(c), 묻는 것: 바깥 각
      const c = 180 - a - b;
      const raw = triangle(a, b);
      const ext = [9, 0];
      return {
        a,
        c,
        x: a + c,
        unitName: '°',
        figs: [{ kind: 'shape', pts: raw, names: KN.slice(0, 3), segs: [{ a: raw[1], b: ext }], angles: [{ at: 0, text: `${a}°` }, { at: 2, text: `${c}°` }, { v: raw[1], from: ext, to: raw[2], text: '?', r: 0.9 }] }],
      };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [{ r: { x: 180 - p.a - p.c }, tags: ['exterior-as-interior'] }],
    grade: numGrade((p) => p.x, (p) => [[180 - p.a - p.c, 'exterior-as-interior']]),
  },

  // ---- 사각형 네 각의 합: 나머지 한 각(하나는 직각 표시만) ----
  'quad-fourth': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      for (;;) {
        const withRight = rng() < 0.5;
        const a0 = randInt(rng, 13, 24) * 5;
        const a1 = withRight ? 90 : randInt(rng, 14, 24) * 5;
        const a2 = randInt(rng, 13, 24) * 5;
        const a3 = 360 - a0 - a1 - a2;
        if (a3 < 55 || a3 > 150) continue;
        const pts = quadFromAngles([a0, a1, a2, a3]);
        if (!pts) continue;
        const angles = [{ at: 0, text: `${a0}°` }, withRight ? { at: 1, right: true } : { at: 1, text: `${a1}°` }, { at: 2, text: `${a2}°` }, { at: 3, text: '?' }];
        return { withRight, a: [a0, a1, a2], x: a3, unitName: '°', figs: [{ kind: 'shape', pts: rotate(pts, pickOne(rng, [0, 20, 180, -15])), angles }] };
      }
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => (p.withRight ? [{ r: { x: 360 - p.a[0] - p.a[2] }, tags: ['right-mark-ignored'] }] : []),
    grade: numGrade((p) => p.x, (p) => [[360 - p.a[0] - p.a[2], 'right-mark-ignored'], [540 - p.a[0] - p.a[1] - p.a[2], 'angle-sum-rule-misapplied']]),
  },

  // ---- 까닭: 대각선 두 개로 나눠 180° × 4 = 720°라고 한 친구 ----
  'why-quad-720': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const pts = quadFromAngles([80, 105, 75, 100]) ?? [[0, 0], [6, 0], [6, 4], [0, 4]];
      return { fig: { kind: 'shape', pts, segs: [{ a: pts[0], b: pts[2], dash: true }, { a: pts[1], b: pts[3], dash: true }] }, answers: ANS3(rng), reasons: shuffle(rng, ['ok', 'four-triangles', 'size', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('four-triangles') }, tags: ['angle-sum-rule-misapplied'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'angle-sum-rule-misapplied' } }),
  },

  // ---- 까닭: 변이 길면 큰 각? ----
  'why-angle-arm': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const small = randInt(rng, 6, 9) * 5;
      const big = small + randInt(rng, 3, 6) * 5;
      const longFirst = rng() < 0.5;
      const ga = { deg: small, L: 6, name: '가' };
      const gb = { deg: big, L: 2.6, name: '나' };
      return { small, big, figs: [twoAngles(longFirst ? [ga, gb] : [gb, ga])], answers: ANS3(rng), reasons: shuffle(rng, ['ok', 'angle-size-by-arm-length', 'area', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('angle-size-by-arm-length') }, tags: ['angle-size-by-arm-length'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'angle-size-by-arm-length' } }),
  },

  // ---- 끌어 대는 각도기로 재기(src/ui/protractor-board.js): 중심을 꼭짓점에, 0° 선을 한 변에 맞추고 읽는다 ----
  // 응답 { x(읽은 수), center(중심과 꼭짓점 사이 px), rotErr(0° 선과 변 사이 °) }. 맞추지 않고 읽어 틀리면 ruler-zero-point
  'protractor-measure': {
    unit: null,
    view: 'protmeasure',
    eta: 0.03,
    cards: [],
    make(rng) {
      let a;
      do a = randInt(rng, 4, 32) * 5;
      while (Math.abs(a - 90) < 10);
      for (;;) {
        const r0 = randInt(rng, 0, 71) * 5;
        const vx = randInt(rng, 200, 400);
        const vy = randInt(rng, 170, 300);
        const ok = [r0, r0 + a].every((d) => {
          const x = vx + 175 * Math.cos(rad(d));
          const y = vy - 175 * Math.sin(rad(d));
          return x > 20 && x < 580 && y > 20 && y < 420;
        });
        if (ok) return { a, r0, vx, vy, x: a, unitName: '°' };
      }
    },
    right: (p) => ({ x: p.a, center: 0, rotErr: 0 }),
    wrongs: (p) => [
      { r: { x: 180 - p.a, center: 0, rotErr: 0 }, tags: ['protractor-wrong-scale'] },
      { r: { x: p.a + 10, center: 40, rotErr: 20 }, tags: ['ruler-zero-point'] },
    ],
    grade(p, r) {
      const got = r?.x;
      const correct = got === p.a;
      const tags = [];
      if (!correct && got != null) {
        if (got === 180 - p.a) tags.push('protractor-wrong-scale');
        if ((r.center ?? 0) > PROT_ALIGN.px || (r.rotErr ?? 0) > PROT_ALIGN.deg) tags.push('ruler-zero-point');
      }
      return { correct, tags };
    },
  },

  // ---- 둘째 틀(2026-12-03): 도형 강의의 "다른 꼴 확인"(docs/학습하기_공부하기_설계.md 2.1절)이 비던 칸 ----
  // 각으로 분류: 수가 적히지 않은 삼각형 넷에서 둔각(예각)삼각형을 모두 고르기. 직각은 직각 표시로만
  'tri-kind-pick': {
    unit: null,
    view: 'figpick',
    eta: 0.06,
    cards: [],
    make(rng) {
      const variant = rng() < 0.6 ? 'obtuse' : 'acute';
      for (;;) {
        const kinds = [0, 1, 2, 3].map(() => pickOne(rng, ['acute', 'right', 'obtuse']));
        const n = kinds.filter((k) => k === variant).length;
        if (n < 1 || n > 2 || !kinds.includes('right')) continue;
        const options = kinds.map((k) => {
          let ang;
          do ang = triAngles(rng, k);
          while ((k === 'obtuse' && Math.max(...ang) < 110) || (k === 'acute' && Math.max(...ang) > 75));
          const pts = triPts(ang, pickOne(rng, [0, 40, 100, 160, 220, 290]));
          return { key: k, ok: k === variant, fig: { kind: 'shape', pts, angles: ang.map((v, at) => (v === 90 ? { at, right: true } : null)).filter(Boolean) } };
        });
        return { variant, multi: true, options };
      }
    },
    right: (p) => ({ picked: p.options.map((o, i) => (o.ok ? i : -1)).filter((i) => i >= 0) }),
    wrongs: (p) => [{ r: { picked: [...p.options.map((o, i) => (o.ok ? i : -1)).filter((i) => i >= 0), p.options.findIndex((o) => o.key === 'right')] }, tags: ['angle-type-misread'] }],
    grade(p, r) {
      const picked = new Set(Array.isArray(r?.picked) ? r.picked : []);
      const want = p.options.map((o, i) => (o.ok ? i : -1)).filter((i) => i >= 0);
      const correct = picked.size === want.length && want.every((i) => picked.has(i));
      const tags = [];
      if (!correct && picked.size) {
        for (const i of picked) {
          const k = p.options[i]?.key;
          if (k && k !== p.variant) tags.push(k === 'right' ? 'angle-type-misread' : 'two-condition-one-met');
        }
        if (want.some((i) => !picked.has(i))) tags.push('shape-orientation-prototype'); // 돌려 놓인 것을 놓침
      }
      return { correct, tags: [...new Set(tags)] };
    },
  },

  // 이등변삼각형의 각: 그림 없이 글로
  'iso-angle-text': {
    unit: null,
    view: 'numberin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const variant = rng() < 0.5 ? 'apex' : 'base';
      const apex = randInt(rng, 10, 32) * 4 + (rng() < 0.5 ? 0 : 2);
      const base = (180 - apex) / 2;
      return { variant, apex, base, x: variant === 'apex' ? base : apex, unitName: '°' };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => (p.variant === 'apex' ? [{ r: { x: 180 - p.apex }, tags: ['iso-halve-missed'] }] : [{ r: { x: 180 - p.base }, tags: ['iso-one-base'] }]),
    grade: numGrade((p) => p.x, (p) => (p.variant === 'apex' ? [[180 - p.apex, 'iso-halve-missed'], [p.apex, 'iso-same-angle-misplaced']] : [[180 - p.base, 'iso-one-base'], [p.base, 'iso-same-angle-misplaced']])),
  },

  // 사각형의 뜻: 성질을 보고 그 뜻에 맞는 이름(뜻을 말하는 이름) 고르기
  'quad-name-props': {
    unit: null,
    view: 'figtext',
    eta: 0.25,
    cards: [],
    make(rng) {
      const variant = pickOne(rng, ['trapezoid', 'pgram', 'rhombus', 'rect', 'square']);
      const pool = ['trapezoid', 'pgram', 'rhombus', 'rect', 'square'].filter((k) => k !== variant);
      const opts = shuffle(rng, [variant, ...shuffle(rng, pool).slice(0, 3)]);
      // 고른 이름이 더 좁은 이름(그 성질을 가진 것 가운데 하나)이면 name-overreach, 더 넓은 이름이면 class-inclusion-rejected
      const narrower = (k) => QUAD_NAMES[k].includes(variant) && k !== variant;
      const options = opts.map((k) => ({ key: k, ok: k === variant, tag: narrower(k) ? 'name-overreach' : 'class-inclusion-rejected' }));
      return { variant, figs: [], options };
    },
    right: (p) => ({ choice: p.options.findIndex((o) => o.ok) }),
    wrongs: (p) => p.options.map((o, i) => ({ o, i })).filter(({ o }) => !o.ok).map(({ o, i }) => ({ r: { choice: i }, tags: [o.tag] })),
    grade: pickGrade,
  },

  // 평행선 사이의 거리: 길이가 적힌 선분 셋 가운데 수선의 길이
  'parallel-dist-value': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const d = randInt(rng, 3, 7);
      const h = 2.8;
      const xs = shuffle(rng, [1.2, 4.2, 7.2]);
      const tilts = shuffle(rng, [0, 1.6, -1.9]);
      const segs = [{ a: [-0.5, 0], b: [9.5, 0] }, { a: [-0.5, h], b: [9.5, h] }];
      const lens = [];
      tilts.forEach((tl, i) => {
        const L = tl === 0 ? d : d + (Math.abs(tl) > 1.7 ? 2 : 1);
        lens.push(L);
        segs.push({ a: [xs[i], 0], b: [r2(xs[i] + tl), h], dash: true, text: `${L} cm`, off: 0.6 });
      });
      const perp = segs.findIndex((s, i) => i >= 2 && s.a[0] === s.b[0]);
      const angles = [{ v: segs[perp].a, from: [segs[perp].a[0] + 1, 0], to: segs[perp].b, right: true }];
      return { d, slants: lens.filter((l) => l !== d), x: d, unitName: 'cm', figs: [{ kind: 'shape', pts: [[0, 0]], path: false, segs, angles }] };
    },
    right: (p) => ({ x: p.d }),
    wrongs: (p) => [{ r: { x: p.slants[0] }, tags: ['parallel-distance-slant'] }],
    grade: numGrade((p) => p.d, (p) => p.slants.map((l) => [l, 'parallel-distance-slant'])),
  },

  // 평행사변형의 변: 둘레와 한 변으로 이웃한 변
  'pgram-side': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const a = randInt(rng, 5, 14);
      let b;
      do b = randInt(rng, 3, 12);
      while (b === a);
      const P = 2 * (a + b);
      const ang = randInt(rng, 11, 15) * 5;
      const [c, s] = e(ang);
      const k = 6 / Math.max(a, b);
      const pts = [[0, 0], [a * k, 0], [a * k + b * k * c, b * k * s], [b * k * c, b * k * s]].map(([x, y]) => [r2(x), r2(y)]);
      return { a, b, P, x: b, unitName: 'cm', figs: [{ kind: 'shape', pts, sides: [{ i: 0, j: 1, text: `${a} cm` }, { i: 1, j: 2, text: '?' }], par: [[0, 1, 1], [3, 2, 1], [1, 2, 2], [0, 3, 2]] }] };
    },
    right: (p) => ({ x: p.b }),
    wrongs: (p) => [{ r: { x: p.P - 2 * p.a }, tags: ['perimeter-half-missed'] }],
    grade: numGrade((p) => p.b, (p) => [[p.P - 2 * p.a, 'perimeter-half-missed'], [p.P - p.a, 'pgram-opposite-side-ignored']]),
  },

  // 삼각형 세 각의 합: 그림 없이 글로
  'tri-third-text': {
    unit: null,
    view: 'numberin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const ang = triAngles(rng, pickOne(rng, ['acute', 'obtuse', 'right']));
      return { a: ang[0], b: ang[1], x: ang[2], unitName: '°' };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [{ r: { x: 360 - p.a - p.b }, tags: ['angle-sum-rule-misapplied'] }],
    grade: numGrade((p) => p.x, (p) => [[360 - p.a - p.b, 'angle-sum-rule-misapplied'], [180 - p.a, 'subtract-one-only'], [180 - p.b, 'subtract-one-only']]),
  },

  // ---- 까닭 칸의 둘째 틀(2026-12-03): 도형 까닭 강의의 "다른 꼴 확인" ----
  // 정삼각형·이등변삼각형: "항상·가끔·절대"
  'why-iso-equi-always': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const variant = rng() < 0.5 ? 'equi-is-iso' : 'iso-is-equi';
      return { variant, answers: shuffle(rng, ['always', 'sometimes', 'never']), reasons: shuffle(rng, ['ok-all', 'ok-some', 'class-inclusion-rejected', 'look']) };
    },
    right: (p) => (p.variant === 'equi-is-iso' ? { answer: p.answers.indexOf('always'), reason: p.reasons.indexOf('ok-all') } : { answer: p.answers.indexOf('sometimes'), reason: p.reasons.indexOf('ok-some') }),
    wrongs: (p) => (p.variant === 'equi-is-iso' ? [{ r: { answer: p.answers.indexOf('never'), reason: p.reasons.indexOf('class-inclusion-rejected') }, tags: ['class-inclusion-rejected'] }] : [{ r: { answer: p.answers.indexOf('always'), reason: p.reasons.indexOf('ok-all') }, tags: ['class-inclusion-reversed'] }]),
    grade: (p, r) =>
      p.variant === 'equi-is-iso'
        ? gradeTwoTier(p, r, { right: 'always', good: ['ok-all'], wrongTags: { never: 'class-inclusion-rejected', sometimes: 'class-inclusion-rejected' } })
        : gradeTwoTier(p, r, { right: 'sometimes', good: ['ok-some'], wrongTags: { always: 'class-inclusion-reversed', never: 'class-inclusion-rejected' } }),
  },

  // 사각형의 관계: 45° 돌려 놓은 정사각형을 "마름모지 정사각형이 아니다"라고 한 친구
  'why-tilted-square': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const pts = rotate([[0, 0], [4, 0], [4, 4], [0, 4]], 45 + pickOne(rng, [0, 0, 5, -5]));
      return {
        fig: { kind: 'shape', pts, angles: [0, 1, 2, 3].map((at) => ({ at, right: true })), ticks: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 0, 1]] },
        answers: ANS3(rng),
        reasons: shuffle(rng, ['ok', 'shape-orientation-prototype', 'class-inclusion-rejected', 'vague']),
      };
    },
    right: (p) => ({ answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('shape-orientation-prototype') }, tags: ['shape-orientation-prototype'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'shape-orientation-prototype' } }),
  },

  // 사각형 네 각의 합: 대각선 하나로 나누기
  'why-quad-split': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const al = pickOne(rng, [[80, 105, 75, 100], [95, 70, 110, 85], [70, 120, 80, 90]]);
      const pts = quadFromAngles(al) ?? [[0, 0], [6, 0], [6, 4], [0, 4]];
      const q = rotate(pts, pickOne(rng, [0, 15, -20]));
      return { fig: { kind: 'shape', pts: q, segs: [{ a: q[0], b: q[2], dash: true }] }, answers: shuffle(rng, ['360', '720', '180']), reasons: shuffle(rng, ['ok', 'four-triangles', 'size', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('360'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('720'), reason: p.reasons.indexOf('four-triangles') }, tags: ['angle-sum-rule-misapplied'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: '360', wrongTags: { 720: 'angle-sum-rule-misapplied', 180: 'angle-sum-rule-misapplied' } }),
  },

  // 각의 크기: 크기는 같고 변의 길이만 다른 두 각
  'why-angle-same': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const deg = randInt(rng, 7, 24) * 5;
      const longFirst = rng() < 0.5;
      const ga = { deg, L: 6, name: '가' };
      const gb = { deg, L: 2.6, name: '나', turn: pickOne(rng, [20, 40, -15]) };
      return { deg, figs: [twoAngles(longFirst ? [ga, gb] : [gb, ga])], answers: shuffle(rng, ['same', 'a-big', 'b-big']), reasons: shuffle(rng, ['ok', 'angle-size-by-arm-length', 'area', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('same'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('a-big'), reason: p.reasons.indexOf('angle-size-by-arm-length') }, tags: ['angle-size-by-arm-length'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'same', wrongTags: { 'a-big': 'angle-size-by-arm-length', 'b-big': 'angle-size-by-arm-length' } }),
  },

  // 각으로 분류: 둔각이 두 개인 삼각형이 있을까
  'why-two-obtuse': {
    unit: null,
    view: 'twotier',
    eta: 0.12,
    cards: [],
    make(rng) {
      const variant = rng() < 0.5 ? 'obtuse' : 'right';
      return { variant, answers: shuffle(rng, ['yes', 'no']), reasons: shuffle(rng, ['ok', 'size', 'look', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('no'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('yes'), reason: p.reasons.indexOf('size') }, tags: ['angle-sum-rule-misapplied'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'no', wrongTags: { yes: 'angle-sum-rule-misapplied' } }),
  },

  // 정다각형: 네 각이 모두 같은 직사각형은 정다각형인가
  'why-rect-regular': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const pts = rotate([[0, 0], [6, 0], [6, 3.4], [0, 3.4]], pickOne(rng, [0, 20, -15]));
      return { fig: { kind: 'shape', pts, angles: [0, 1, 2, 3].map((at) => ({ at, right: true })), ticks: [[0, 1, 1], [2, 3, 1], [1, 2, 2], [3, 0, 2]] }, answers: ANS3(rng), reasons: shuffle(rng, ['ok', 'angles-only', 'look', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('angles-only') }, tags: ['regular-sides-only'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'regular-sides-only' } }),
  },
};

export { triangle, quadFromAngles, regular, twoAngles, QUAD_NAMES };
