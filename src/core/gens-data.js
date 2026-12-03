// 셋째 줄기(4학년까지의 자료와 규칙) 문항 틀(2026-12-02). 조각·얼굴은 data/map/gen_mapping.json이 붙인다.
// 화면 글은 src/content/explore.json. 그림은 꼴 데이터로만 두고 그리기는 src/ui/charts.js가 한다.
//   { kind: 'bargraph', cats, vals, base?, max, step, labelEvery, unit, title?, torn? }   막대그래프(torn: 찢어져 안 보이는 막대)
//   { kind: 'linegraph', xs, vals(null = 점 없음), base?, max, step, labelEvery, unit, title? } 꺾은선그래프(base > 0이면 물결선)
//   { kind: 'picto', cats, vals, big, small, unit, title? }                               그림그래프(큰 그림 big, 작은 그림 small)
//   { kind: 'table', head?, rows, rowHead? }                                              표('?' 칸은 물음표 칸)
//   { kind: 'stages', stages: [['101', ...], ...], names }                                자라는 점 배열
//   { kind: 'calc', lines }                                                               계산식 배열
//   { kind: 'shapes', seq, more }                                                         반복되는 모양
// 틀마다 right(p)(맞는 응답)와 wrongs(p)([{ r, tags }]: 틀린 생각이 낳는 응답과 붙어야 할 표시)를 둔다. 시험이 이것으로 채점을 확인한다.
import { randInt } from './rng.js';
import { gradeTwoTier, pickOne, shuffle } from './gen-util.js';

const ORD = ['첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째', '일곱째', '여덟째', '아홉째', '열째'];

// 자료의 꼴: 제목, 항목 이름, 단위. 값의 크기는 step이 정한다
const DATA_SETS = [
  { title: '좋아하는 과일별 학생 수', head: '과일', row: '학생 수', cats: ['사과', '배', '포도', '귤', '딸기'], unit: '명' },
  { title: '반별 안경을 쓴 학생 수', head: '반', row: '학생 수', cats: ['1반', '2반', '3반', '4반', '5반'], unit: '명' },
  { title: '좋아하는 운동별 학생 수', head: '운동', row: '학생 수', cats: ['축구', '야구', '농구', '수영', '줄넘기'], unit: '명' },
  { title: '마을별 기르는 닭의 수', head: '마을', row: '닭의 수', cats: ['가 마을', '나 마을', '다 마을', '라 마을'], unit: '마리' },
];
// 그림그래프에서 큰 그림이 100일 때의 자료(학생 수로는 너무 크다)
const BIG_SET = { title: '마을별 사과 생산량', head: '마을', row: '생산량', cats: ['가 마을', '나 마을', '다 마을', '라 마을'], unit: '상자' };
// 눈금 한 칸의 크기와 이름을 적는 간격: 2명씩(이름은 10마다), 5명씩(10마다), 10명씩(50마다)
const SCALES = [
  { step: 2, labelEvery: 5 },
  { step: 5, labelEvery: 2 },
  { step: 10, labelEvery: 5 },
];

/** 서로 다른 값 n개(step의 배수, lo칸~hi칸) */
function distinctVals(rng, n, step, lo, hi) {
  const out = new Set();
  while (out.size < n) out.add(randInt(rng, lo, hi) * step);
  return [...out];
}
const topOf = (vals, step, labelEvery) => Math.ceil((Math.max(...vals) + step) / (step * labelEvery)) * step * labelEvery;

/** 막대그래프 하나: 항목 n개, 값은 이름 없는 눈금 위에 오는 것이 하나 이상 */
function makeBarData(rng, n = 4) {
  const ds = pickOne(rng, DATA_SETS);
  const sc = pickOne(rng, SCALES);
  const cats = shuffle(rng, ds.cats).slice(0, n);
  const vals = distinctVals(rng, n, sc.step, 2, sc.labelEvery * 3);
  return { ds, sc, cats, vals };
}
const barFig = ({ ds, sc, cats, vals }, extra = {}) => ({ kind: 'bargraph', cats, vals, max: topOf(vals, sc.step, sc.labelEvery), step: sc.step, labelEvery: sc.labelEvery, unit: ds.unit, title: ds.title, ...extra });

const numGrade = (want, traps) => (p, r) => {
  const got = r?.x;
  const correct = got === want(p);
  const tags = [];
  if (!correct && got != null) for (const [val, tag] of traps(p)) if (got === val && !tags.includes(tag)) tags.push(tag);
  return { correct, tags };
};

/** 자료 표 하나(항목 이름 줄과 값 줄, 합계 없음) */
const tableOf = (ds, cats, vals) => ({ kind: 'table', head: [ds.head, ...cats], rows: [[`${ds.row}(${ds.unit})`, ...vals]], rowHead: true });

/** 그린 막대·점의 채점: 모두 맞아야 맞음. 한 칸을 1로 센 모양, 항목이 뒤바뀐 모양이면 표시 */
function gradeDrawn(p, got) {
  if (!Array.isArray(got) || got.length !== p.vals.length || got.some((v) => v == null)) return { correct: false, tags: [] };
  const correct = got.every((v, i) => v === p.vals[i]);
  const tags = [];
  if (!correct) {
    if (got.every((v, i) => v === Math.min(p.max, p.vals[i] * p.step))) tags.push('unit-scale-prototype');
    else if ([...got].sort((a, b) => a - b).join() === [...p.vals].sort((a, b) => a - b).join()) tags.push('category-mismatch');
  }
  return { correct, tags };
}

const SHAPE_KEYS = ['circle', 'tri', 'square', 'diamond'];
const ANS3 = (rng) => shuffle(rng, ['wrong', 'right', 'unknown']);

/** 자라는 배열의 꼴: n째 모양의 점 줄들과 개수 */
const GROW = {
  // ㄱ자: 세로 n, 가로 n(모서리 하나 겹침) → 2n − 1
  ell: { rows: (n) => Array.from({ length: n }, (_, i) => (i === n - 1 ? '1'.repeat(n) : '1')), count: (n) => 2 * n - 1 },
  // 두 줄: 2 × (n + 1) → 2n + 2
  two: { rows: (n) => ['1'.repeat(n + 1), '1'.repeat(n + 1)], count: (n) => 2 * n + 2 },
  // 십자: 가운데 하나와 네 팔 n − 1 → 4n − 3
  plus: {
    rows: (n) => {
      const k = 2 * n - 1;
      return Array.from({ length: k }, (_, i) => (i === n - 1 ? '1'.repeat(k) : `${'0'.repeat(n - 1)}1${'0'.repeat(n - 1)}`));
    },
    count: (n) => 4 * n - 3,
  },
  // 계단(삼각수): 1, 3, 6, 10 → n(n + 1)/2. 늘어나는 수가 하나씩 커진다
  stair: { rows: (n) => Array.from({ length: n }, (_, i) => '1'.repeat(i + 1)), count: (n) => (n * (n + 1)) / 2 },
  // 정사각형: n × n
  square: { rows: (n) => Array.from({ length: n }, () => '1'.repeat(n)), count: (n) => n * n },
};

/** 계산식 배열의 꼴: i째 줄(1부터)의 식과 결과 */
const CALC = {
  eleven: { line: (i, s) => `${s + i} × 11`, value: (i, s) => (s + i) * 11, seed: (rng) => randInt(rng, 11, 14) },
  nines: { line: (i) => `${'123456789'.slice(0, i)} × 9 + ${i + 1}`, value: (i) => Number('1'.repeat(i + 1)), seed: () => 0 },
  rep: { line: (i) => `101 × ${11 * i}`, value: (i) => 1111 * i, seed: () => 0 },
  addup: { line: (i, s) => `${s + 10 * i} + ${s + 100 + 10 * i}`, value: (i, s) => 2 * s + 100 + 20 * i, seed: (rng) => randInt(rng, 11, 39) * 10 },
};

export const DATA_GENS = {
  // ---- 그림그래프 읽기: 큰 그림과 작은 그림이 나타내는 수 ----
  'picto-read': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const [big, small] = rng() < 0.7 ? [10, 1] : [100, 10];
      const ds = big === 100 ? BIG_SET : pickOne(rng, DATA_SETS);
      const cats = shuffle(rng, ds.cats).slice(0, 4);
      const tens = [];
      const ones = [];
      for (let i = 0; i < 4; i++) {
        const t = randInt(rng, 1, 4);
        let o;
        do o = randInt(rng, 1, 6);
        while (o === t);
        tens.push(t);
        ones.push(o);
      }
      const vals = tens.map((t, i) => t * big + ones[i] * small);
      const at = randInt(rng, 0, 3);
      return { name: cats[at], t: tens[at], o: ones[at], big, small, v: vals[at], unitName: ds.unit, figs: [{ kind: 'picto', cats, vals, big, small, unit: ds.unit, title: ds.title }] };
    },
    right: (p) => ({ x: p.v }),
    wrongs: (p) => [
      { r: { x: p.t + p.o }, tags: ['pictogram-key-ignored'] },
      { r: { x: p.o * p.big + p.t * p.small }, tags: ['picto-big-small-swap'] },
    ],
    grade: numGrade((p) => p.v, (p) => [[p.t + p.o, 'pictogram-key-ignored'], [p.o * p.big + p.t * p.small, 'picto-big-small-swap']]),
  },

  // ---- 막대그래프 읽기: 이름 없는 눈금 위의 막대(눈금 한 칸의 크기) ----
  'bar-read-scale': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      let d;
      let at;
      do {
        d = makeBarData(rng, 4);
        at = d.vals.findIndex((v) => (v / d.sc.step) % d.sc.labelEvery !== 0);
      } while (at < 0);
      return { name: d.cats[at], v: d.vals[at], step: d.sc.step, unitName: d.ds.unit, figs: [barFig(d)] };
    },
    right: (p) => ({ x: p.v }),
    wrongs: (p) => [{ r: { x: p.v / p.step }, tags: ['unit-scale-prototype'] }],
    grade: numGrade((p) => p.v, (p) => [[p.v / p.step, 'unit-scale-prototype']]),
  },

  // ---- 막대그래프에서 두 항목의 차 ----
  'bar-diff': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const d = makeBarData(rng, 4);
      const order = d.vals.map((v, i) => i).sort((a, b) => d.vals[b] - d.vals[a]);
      const a = order[0];
      const b = order[randInt(rng, 2, 3)];
      return { nameA: d.cats[a], nameB: d.cats[b], A: d.vals[a], B: d.vals[b], step: d.sc.step, unitName: d.ds.unit, figs: [barFig(d)] };
    },
    right: (p) => ({ x: p.A - p.B }),
    wrongs: (p) => [
      { r: { x: (p.A - p.B) / p.step }, tags: ['unit-scale-prototype'] },
      { r: { x: p.A + p.B }, tags: ['add-instead'] },
      { r: { x: p.A }, tags: ['how-many-more-as-how-many'] },
    ],
    grade: numGrade((p) => p.A - p.B, (p) => [[(p.A - p.B) / p.step, 'unit-scale-prototype'], [p.A + p.B, 'add-instead'], [p.A, 'how-many-more-as-how-many']]),
  },

  // ---- 찢어진 막대그래프: 합계로 보이지 않는 막대 구하기 ----
  'bar-torn': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const d = makeBarData(rng, 4);
      const torn = randInt(rng, 0, 3);
      const total = d.vals.reduce((a, b) => a + b, 0);
      const othersCells = d.vals.reduce((a, v, i) => (i === torn ? a : a + v / d.sc.step), 0);
      return { name: d.cats[torn], v: d.vals[torn], total, step: d.sc.step, othersCells, unitName: d.ds.unit, figs: [barFig(d, { torn })] };
    },
    right: (p) => ({ x: p.v }),
    wrongs: (p) => [{ r: { x: p.total - p.othersCells }, tags: ['unit-scale-prototype'] }],
    grade: numGrade((p) => p.v, (p) => [[p.total - p.othersCells, 'unit-scale-prototype']]),
  },

  // ---- 표를 보고 맞는 막대그래프 고르기(그리기 대신 고르기) ----
  'bar-from-table': {
    unit: null,
    view: 'figpick',
    eta: 0.33,
    cards: [],
    make(rng) {
      const ds = pickOne(rng, DATA_SETS);
      const step = 2;
      const cats = shuffle(rng, ds.cats).slice(0, 3);
      const vals = distinctVals(rng, 3, step, 2, 7);
      const fig = (vs, st, extra = {}) => ({ kind: 'bargraph', cats, vals: vs, max: topOf(vs, st, 5), step: st, labelEvery: 5, unit: ds.unit, ...extra });
      const [i, j] = shuffle(rng, [0, 1, 2]);
      const swapped = [...vals];
      [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
      const options = shuffle(rng, [
        { key: 'ok', fig: fig(vals, step) },
        { key: 'unit-scale-prototype', fig: fig(vals.map((v) => v * step), step) }, // 값만큼 칸을 셌다(한 칸을 1로)
        { key: 'category-mismatch', fig: fig(swapped, step) },
      ]);
      return { title: ds.title, unitName: ds.unit, given: [{ kind: 'table', head: [ds.head, ...cats, '합계'], rows: [[`${ds.row}(${ds.unit})`, ...vals, vals.reduce((a, b) => a + b, 0)]], rowHead: true }], options, step };
    },
    right: (p) => ({ choice: p.options.findIndex((o) => o.key === 'ok') }),
    wrongs: (p) => p.options.map((o, i) => ({ o, i })).filter(({ o }) => o.key !== 'ok').map(({ o, i }) => ({ r: { choice: i }, tags: [o.key] })),
    grade(p, r) {
      const o = p.options[r?.choice];
      return { correct: o?.key === 'ok', tags: o && o.key !== 'ok' ? [o.key] : [] };
    },
  },

  // ---- 꺾은선그래프: 재지 않은 때의 값 어림(두 점 사이) ----
  'line-read-mid': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const start = randInt(rng, 8, 10);
      const xs = Array.from({ length: 5 }, (_, i) => `${((start + i - 1) % 12) + 1}시`);
      const step = 2;
      const v1 = randInt(rng, 5, 9) * step;
      const v3 = v1 + pickOne(rng, [2, -2]) * step; // 두 칸 차이: 가운데 값이 눈금 위에 온다
      const v0 = v1 + pickOne(rng, [-2, -1, 1]) * step;
      const v4 = v3 + pickOne(rng, [-1, 1, 2]) * step;
      const vals = [v0, v1, null, v3, v4];
      const mid = (v1 + v3) / 2;
      const max = Math.ceil((Math.max(v0, v1, v3, v4) + step) / 10) * 10;
      return { when: xs[2], mid, before: v1, after: v3, figs: [{ kind: 'linegraph', xs, vals, max, step, labelEvery: 5, unit: '도', title: '운동장의 기온' }] };
    },
    right: (p) => ({ x: p.mid }),
    wrongs: (p) => [
      { r: { x: p.before }, tags: ['between-as-endpoint'] },
      { r: { x: p.after }, tags: ['between-as-endpoint'] },
    ],
    grade: numGrade((p) => p.mid, (p) => [[p.before, 'between-as-endpoint'], [p.after, 'between-as-endpoint']]),
  },

  // ---- 꺾은선그래프: 가장 많이 변한 때(값이 가장 큰 때와 다르게) ----
  'line-max-change': {
    unit: null,
    view: 'figtext',
    eta: 0.25,
    cards: [],
    make(rng) {
      const step = 1;
      let diffs;
      do diffs = [randInt(rng, 1, 6), randInt(rng, 1, 6), randInt(rng, 1, 6), randInt(rng, 1, 3)];
      while (new Set(diffs).size < 4 || Math.max(...diffs) === diffs[3]);
      const big = diffs.indexOf(Math.max(...diffs));
      const months = ['3월', '4월', '5월', '6월', '7월'];
      const days = randInt(rng, 0, 1) ? months : ['1주', '2주', '3주', '4주', '5주'];
      const vals = [randInt(rng, 3, 8)];
      for (const d of diffs) vals.push(vals.at(-1) + d);
      const max = Math.ceil((vals[4] + 1) / 5) * 5;
      const options = diffs.map((_, i) => ({ key: 'span', a: days[i], b: days[i + 1], ok: i === big, tag: i === 3 ? 'slope-height-confusion' : 'change-misread' }));
      return { figs: [{ kind: 'linegraph', xs: days, vals, max, step, labelEvery: 5, unit: 'cm', title: '강낭콩 줄기의 키' }], options, big };
    },
    right: (p) => ({ choice: p.big }),
    wrongs: (p) => [{ r: { choice: 3 }, tags: ['slope-height-confusion'] }],
    grade(p, r) {
      const o = p.options[r?.choice];
      return { correct: !!o?.ok, tags: o && !o.ok ? [o.tag] : [] };
    },
  },

  // ---- 까닭: 물결선을 쓰는 까닭(두 그래프 견주기) ----
  'why-wave': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const base = randInt(rng, 3, 4) * 10;
      const vals = [];
      let v = base + randInt(rng, 1, 3);
      for (let i = 0; i < 5; i++) {
        vals.push(v);
        v = Math.min(base + 9, Math.max(base + 1, v + pickOne(rng, [-2, -1, 1, 2, 3])));
      }
      const xs = ['월', '화', '수', '목', '금'];
      const waveFirst = rng() < 0.5;
      const wave = { kind: 'linegraph', xs, vals, base, max: base + 10, step: 1, labelEvery: 5, unit: '명' };
      const plain = { kind: 'linegraph', xs, vals, max: base + 10, step: 5, labelEvery: 2, unit: '명' };
      const figs = waveFirst ? [{ ...wave, title: '가' }, { ...plain, title: '나' }] : [{ ...plain, title: '가' }, { ...wave, title: '나' }];
      return { figs, waveName: waveFirst ? '가' : '나', plainName: waveFirst ? '나' : '가', answers: shuffle(rng, ['wave', 'plain', 'same']), reasons: shuffle(rng, ['ok', 'values-change', 'zero-needed', 'looks']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('wave'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [
      { r: { answer: p.answers.indexOf('plain'), reason: p.reasons.indexOf('zero-needed') }, tags: ['wave-misread', 'zero-needed'] },
      { r: { answer: p.answers.indexOf('wave'), reason: p.reasons.indexOf('values-change') }, tags: ['right-answer-wrong-reason', 'values-change'] },
    ],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'wave', wrongTags: { plain: 'wave-misread', same: 'wave-misread' } }),
  },

  // ---- 까닭: 자료에 맞는 그래프(시간에 따른 변화 → 꺾은선, 항목끼리 견주기 → 막대) ----
  'why-graph-choice': {
    unit: null,
    view: 'twotier',
    eta: 0.12,
    cards: [],
    make(rng) {
      const kind = rng() < 0.5 ? 'time' : 'cats';
      const variant = kind === 'time' ? pickOne(rng, ['plant', 'temp', 'weight']) : pickOne(rng, ['fruit', 'sport', 'town']); // 화면 글은 variants
      return { kind, variant, answers: shuffle(rng, ['bar', 'line']), reasons: shuffle(rng, ['ok-time', 'ok-cats', 'bigger', 'looks']) };
    },
    right: (p) => ({ answer: p.answers.indexOf(p.kind === 'time' ? 'line' : 'bar'), reason: p.reasons.indexOf(p.kind === 'time' ? 'ok-time' : 'ok-cats') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf(p.kind === 'time' ? 'bar' : 'line'), reason: p.reasons.indexOf('looks') }, tags: ['graph-type-mismatch', 'looks'] }],
    grade: (p, r) =>
      gradeTwoTier(p, r, {
        right: p.kind === 'time' ? 'line' : 'bar',
        good: [p.kind === 'time' ? 'ok-time' : 'ok-cats'],
        wrongTags: { bar: 'graph-type-mismatch', line: 'graph-type-mismatch' },
      }),
  },

  // ---- 까닭: 눈금이 다른 두 막대그래프를 막대 길이로 견준 친구 ----
  'why-scale-compare': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const cats = ['축구', '야구', '농구'];
      let a;
      let b;
      do {
        a = [randInt(rng, 6, 9), randInt(rng, 2, 8), randInt(rng, 2, 8)]; // 가 반: 한 칸 1명
        b = [randInt(rng, 3, 5) * 5, randInt(rng, 1, 5) * 5, randInt(rng, 1, 5) * 5]; // 나 반: 한 칸 5명
      } while (!(b[0] > a[0] && b[0] / 5 < a[0]) || new Set(a).size < 3 || new Set(b).size < 3);
      const fa = { kind: 'bargraph', cats, vals: a, max: 10, step: 1, labelEvery: 5, unit: '명', title: '가 반' };
      const fb = { kind: 'bargraph', cats, vals: b, max: 30, step: 5, labelEvery: 2, unit: '명', title: '나 반' };
      return { figs: [fa, fb], sport: cats[0], A: a[0], B: b[0], answers: shuffle(rng, ['wrong', 'right', 'unknown']), reasons: shuffle(rng, ['ok', 'longer-more', 'unit-scale-prototype', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('longer-more') }, tags: ['scale-appearance-compare', 'longer-more'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'scale-appearance-compare', unknown: 'scale-appearance-compare' } }),
  },

  // ---- 수 배열표: 가로·세로 규칙을 함께 써서 먼 칸 구하기 ----
  'numtable-hole': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const steps = shuffle(rng, [1, 10, 100, 1000]).slice(0, 2);
      const [a, b] = steps; // a: 오른쪽으로, b: 아래로
      const start = randInt(rng, 1, 5) * 1000 + randInt(rng, 0, 9) * 100 + randInt(rng, 0, 9) * 10 + randInt(rng, 0, 9);
      const R = 4;
      const C = 5;
      const hi = randInt(rng, 2, R - 1);
      const hj = randInt(rng, 2, C - 1);
      const rows = Array.from({ length: R }, (_, i) => Array.from({ length: C }, (_, j) => (i === hi && j === hj ? '?' : i === 0 || j === 0 ? start + j * a + i * b : null)));
      return { a, b, start, hi, hj, x: start + hj * a + hi * b, figs: [{ kind: 'table', rows }] };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [
      { r: { x: p.start + p.hj * p.a }, tags: ['one-direction'] },
      { r: { x: p.start + p.hi * p.b }, tags: ['one-direction'] },
    ],
    grade: numGrade((p) => p.x, (p) => [[p.start + p.hj * p.a, 'one-direction'], [p.start + p.hi * p.b, 'one-direction'], [p.start + (p.hi + p.hj) * p.a, 'one-direction'], [p.start + (p.hi + p.hj) * p.b, 'one-direction']]),
  },

  // ---- 자라는 배열: 멀리 있는 째의 개수 ----
  'grow-count': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const shape = pickOne(rng, ['ell', 'two', 'plus', 'stair', 'square']);
      const G = GROW[shape];
      const k = randInt(rng, 6, 8);
      const stages = [1, 2, 3, 4].map((n) => G.rows(n));
      return { shape, k, ord: ORD[k - 1], x: G.count(k), next: G.count(5), figs: [{ kind: 'stages', stages, names: ORD.slice(0, 4) }] };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [{ r: { x: p.next }, tags: ['next-term-not-requested'] }],
    grade: numGrade((p) => p.x, (p) => [[p.next, 'next-term-not-requested']]),
  },

  // ---- 계산식 배열: 규칙으로 여섯째·일곱째 줄의 결과 ----
  'calc-rows-next': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const fam = pickOne(rng, Object.keys(CALC));
      const F = CALC[fam];
      const s = F.seed(rng);
      const k = fam === 'nines' ? randInt(rng, 6, 7) : randInt(rng, 6, 8);
      const lines = [1, 2, 3, 4].map((i) => `${F.line(i, s)} = ${F.value(i, s)}`);
      return { fam, s, k, ord: ORD[k - 1], x: F.value(k, s), next: F.value(5, s), figs: [{ kind: 'calc', lines: [...lines, '⋮'] }] };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [{ r: { x: p.next }, tags: ['next-term-not-requested'] }],
    grade: numGrade((p) => p.x, (p) => [[p.next, 'next-term-not-requested']]),
  },

  // ---- 까닭: 계산식 배열에서 합이 바뀌는(바뀌지 않는) 까닭 ----
  'why-calc-rows': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const variant = rng() < 0.5 ? 'both' : 'cancel';
      const a = randInt(rng, 11, 39) * 10 + randInt(rng, 1, 9);
      const b = randInt(rng, 41, 69) * 10 + randInt(rng, 1, 9);
      const lines = [0, 1, 2].map((i) => {
        const x = a + 10 * i;
        const y = variant === 'both' ? b + 10 * i : b - 10 * i;
        return `${x} + ${y} = ${x + y}`;
      });
      return { variant, figs: [{ kind: 'calc', lines }], answers: shuffle(rng, ['up20', 'up10', 'same']), reasons: shuffle(rng, ['ok-both', 'ok-cancel', 'one-addend', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf(p.variant === 'both' ? 'up20' : 'same'), reason: p.reasons.indexOf(p.variant === 'both' ? 'ok-both' : 'ok-cancel') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('up10'), reason: p.reasons.indexOf('one-addend') }, tags: ['one-addend'] }],
    grade: (p, r) =>
      gradeTwoTier(p, r, {
        right: p.variant === 'both' ? 'up20' : 'same',
        good: [p.variant === 'both' ? 'ok-both' : 'ok-cancel'],
        wrongTags: { up10: 'one-addend', up20: 'calc-pattern-guess', same: 'calc-pattern-guess' },
      }),
  },

  // ---- 등호: 양쪽이 같아지는 수(□ 뒤에 수가 더 있다) ----
  'equal-missing': {
    unit: null,
    view: 'numberin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const variant = pickOne(rng, ['add-left', 'add-right', 'sub']);
      const form = variant;
      let a;
      let b;
      let c;
      let x;
      do {
        a = randInt(rng, 6, 49);
        b = randInt(rng, 3, 29);
        c = randInt(rng, 2, 19);
        x = form === 'sub' ? a - b + c : a + b - c;
      } while (x <= 0 || x === c || (form === 'sub' && a <= b) || x === a + b || x === a + b + c);
      return { variant, form, a, b, c, x, lhs: form === 'sub' ? a - b : a + b };
    },
    right: (p) => ({ x: p.x }),
    wrongs: (p) => [
      { r: { x: p.lhs }, tags: ['equals-as-do-something'] },
      { r: { x: p.form === 'sub' ? p.lhs - p.c : p.lhs + p.c }, tags: ['visible-numbers-operation'] },
    ],
    grade: numGrade((p) => p.x, (p) => [[p.lhs, 'equals-as-do-something'], [p.form === 'sub' ? p.lhs - p.c : p.lhs + p.c, 'visible-numbers-operation']]),
  },

  // ---- 까닭: 이 식은 맞는 식인가(=를 "같다"로 읽는가) ----
  'why-equal-sign': {
    unit: null,
    view: 'twotier',
    eta: 0.12,
    cards: [],
    make(rng) {
      const variant = pickOne(rng, ['balanced', 'reversed', 'running']);
      const a = randInt(rng, 4, 9);
      const b = randInt(rng, 3, 9);
      let c;
      do c = randInt(rng, 2, a + b - 2);
      while (c === a || c === b);
      const sum = a + b;
      const text = variant === 'balanced' ? `${a} + ${b} = ${c} + ${sum - c}` : variant === 'reversed' ? `${sum} = ${a} + ${b}` : `${a} + ${b} = ${sum} + ${c}`;
      return { variant, eq: text, answers: shuffle(rng, ['yes', 'no']), reasons: shuffle(rng, ['ok-same', 'ok-diff', 'answer-right', 'running']) };
    },
    right: (p) => ({ answer: p.answers.indexOf(p.variant === 'running' ? 'no' : 'yes'), reason: p.reasons.indexOf(p.variant === 'running' ? 'ok-diff' : 'ok-same') }),
    wrongs: (p) =>
      p.variant === 'running'
        ? [{ r: { answer: p.answers.indexOf('yes'), reason: p.reasons.indexOf('running') }, tags: ['equals-running-chain', 'running'] }]
        : [{ r: { answer: p.answers.indexOf('no'), reason: p.reasons.indexOf('answer-right') }, tags: ['equals-as-do-something', 'answer-right'] }],
    grade: (p, r) =>
      gradeTwoTier(p, r, {
        right: p.variant === 'running' ? 'no' : 'yes',
        good: [p.variant === 'running' ? 'ok-diff' : 'ok-same'],
        wrongTags: p.variant === 'running' ? { yes: 'equals-running-chain' } : { no: 'equals-as-do-something' },
      }),
  },

  // ---- 반복 규칙: 멀리 있는 자리의 모양(다리 칸) ----
  'repeat-pos': {
    unit: null,
    view: 'figtext',
    eta: 0.25,
    cards: [],
    make(rng) {
      const kinds = shuffle(rng, SHAPE_KEYS);
      const unit = pickOne(rng, [
        [kinds[0], kinds[1], kinds[1]],
        [kinds[0], kinds[1], kinds[2]],
        [kinds[0], kinds[0], kinds[1], kinds[2]],
        [kinds[0], kinds[1], kinds[2], kinds[1]],
      ]);
      const L = unit.length;
      const n = randInt(rng, 17, 34);
      const seq = Array.from({ length: 2 * L + 1 }, (_, i) => unit[i % L]);
      const at = (k) => unit[(k - 1) % L];
      const answer = at(n);
      const used = [...new Set(unit)];
      const opts = shuffle(rng, used.length >= 3 ? used : [...used, kinds.find((k) => !used.includes(k))]);
      const options = opts.map((k) => ({ key: k, fig: { kind: 'shapes', seq: [k] }, ok: k === answer, tag: k === at(n - 1) || k === at(n + 1) ? 'off-by-one' : 'repeat-unit-misread' }));
      return { n, unitLen: L, figs: [{ kind: 'shapes', seq, more: true }], options };
    },
    right: (p) => ({ choice: p.options.findIndex((o) => o.ok) }),
    wrongs: (p) => p.options.map((o, i) => ({ o, i })).filter(({ o }) => !o.ok).map(({ o, i }) => ({ r: { choice: i }, tags: [o.tag] })),
    grade(p, r) {
      const o = p.options[r?.choice];
      return { correct: !!o?.ok, tags: o && !o.ok ? [o.tag] : [] };
    },
  },

  // ---- 그리기(2026-12-02): 표를 보고 아이가 막대를 끌어 올리고, 점을 찍고, 그림을 놓는다(src/ui/chart-boards.js) ----
  // 막대그래프 그리기: 눈금 한 칸이 2나 5. 값만큼 칸을 세어 올리면(한 칸을 1로) 그 표시가 붙는다
  'bar-draw': {
    unit: null,
    view: 'bardraw',
    eta: 0.01,
    cards: [],
    make(rng) {
      const ds = pickOne(rng, DATA_SETS);
      const sc = pickOne(rng, SCALES.slice(0, 2)); // 2명씩, 5명씩
      const cats = shuffle(rng, ds.cats).slice(0, 4);
      const vals = distinctVals(rng, 4, sc.step, 2, sc.labelEvery * 2 + 2);
      const max = topOf(vals, sc.step, sc.labelEvery);
      return { cats, vals, max, step: sc.step, labelEvery: sc.labelEvery, unitName: ds.unit, title: ds.title, given: [tableOf(ds, cats, vals)] };
    },
    right: (p) => ({ vals: [...p.vals] }),
    wrongs: (p) => [
      { r: { vals: p.vals.map((v) => Math.min(p.max, v * p.step)) }, tags: ['unit-scale-prototype'] },
      { r: { vals: [p.vals[1], p.vals[0], ...p.vals.slice(2)] }, tags: ['category-mismatch'] },
    ],
    grade: (p, r) => gradeDrawn(p, r?.vals),
  },

  // 꺾은선그래프 그리기: 시각별 기온을 점으로 찍고 잇는다
  'line-plot': {
    unit: null,
    view: 'lineplot',
    eta: 0.01,
    cards: [],
    make(rng) {
      const step = 2;
      const start = randInt(rng, 9, 11);
      const xs = Array.from({ length: 5 }, (_, i) => `${((start + i - 1) % 12) + 1}시`);
      const vals = [randInt(rng, 3, 8) * step];
      for (let i = 1; i < 5; i++) {
        let v;
        do v = vals[i - 1] + pickOne(rng, [-2, -1, 1, 2, 3]) * step;
        while (v <= 0 || v > 30);
        vals.push(v);
      }
      if (new Set(vals).size < 3) vals[2] = vals[1] + step * (vals[1] + step <= 30 ? 1 : -1);
      const max = Math.ceil((Math.max(...vals) + step) / 10) * 10;
      return { xs, vals, max, step, labelEvery: 5, unitName: '도', title: '운동장의 기온', given: [{ kind: 'table', head: ['시각', ...xs], rows: [['기온(도)', ...vals]], rowHead: true }] };
    },
    right: (p) => ({ vals: [...p.vals] }),
    wrongs: (p) => [{ r: { vals: p.vals.map((v) => Math.min(p.max, v * p.step)) }, tags: ['unit-scale-prototype'] }],
    grade: (p, r) => gradeDrawn(p, r?.vals),
  },

  // 그림그래프 만들기: 큰 그림(10, 100)과 작은 그림(1, 10)을 가장 적게 놓기
  'picto-make': {
    unit: null,
    view: 'pictomake',
    eta: 0.01,
    cards: [],
    make(rng) {
      const [big, small] = rng() < 0.7 ? [10, 1] : [100, 10];
      const ds = big === 100 ? BIG_SET : pickOne(rng, DATA_SETS);
      const cats = shuffle(rng, ds.cats).slice(0, 3);
      const counts = cats.map(() => {
        const t = randInt(rng, 1, 4);
        let o;
        do o = randInt(rng, 1, 6);
        while (o === t);
        return [t, o];
      });
      const vals = counts.map(([t, o]) => t * big + o * small);
      return { cats, vals, counts, big, small, unitName: ds.unit, title: ds.title, given: [tableOf(ds, cats, vals)] };
    },
    right: (p) => ({ counts: p.counts.map((x) => [...x]) }),
    wrongs: (p) => [
      { r: { counts: p.counts.map(([t, o]) => [o, t]) }, tags: ['picto-big-small-swap'] },
      { r: { counts: p.counts.map(([t, o]) => [t - 1, o + p.big / p.small]) }, tags: ['picto-not-fewest'] },
    ],
    grade(p, r) {
      const got = r?.counts;
      if (!Array.isArray(got) || got.length !== p.counts.length) return { correct: false, tags: [] };
      const valOf = ([b, s]) => b * p.big + s * p.small;
      const correct = got.every((x, i) => x[0] === p.counts[i][0] && x[1] === p.counts[i][1]);
      const tags = [];
      if (!correct) {
        if (got.some((x, i) => x[0] === p.counts[i][1] && x[1] === p.counts[i][0] && x[0] !== x[1])) tags.push('picto-big-small-swap');
        if (got.some((x, i) => valOf(x) === p.vals[i] && x[0] < p.counts[i][0])) tags.push('picto-not-fewest'); // 값은 맞지만 큰 그림을 덜 썼다
      }
      return { correct, tags };
    },
  },

  // ---- 둘째 틀(2026-12-03): 자료·규칙 강의의 "다른 꼴 확인" ----
  // 막대그래프 읽기: 눈금 이름이 0과 맨 위에만 있다. 한 칸의 크기를 먼저 구해야 한다
  'bar-read-ends': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const d = makeBarData(rng, 4);
      const max = topOf(d.vals, d.sc.step, d.sc.labelEvery);
      const lines = max / d.sc.step;
      const at = d.vals.findIndex((v) => v / d.sc.step > 1);
      return { name: d.cats[at], v: d.vals[at], step: d.sc.step, unitName: d.ds.unit, figs: [{ ...barFig(d), max, labelEvery: lines }] };
    },
    right: (p) => ({ x: p.v }),
    wrongs: (p) => [{ r: { x: p.v / p.step }, tags: ['unit-scale-prototype'] }],
    grade: numGrade((p) => p.v, (p) => [[p.v / p.step, 'unit-scale-prototype']]),
  },

  // 그림그래프: 두 곳의 차
  'picto-diff': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      for (;;) {
        const [big, small] = rng() < 0.7 ? [10, 1] : [100, 10];
        const ds = big === 100 ? BIG_SET : pickOne(rng, DATA_SETS);
        const cats = shuffle(rng, ds.cats).slice(0, 4);
        const counts = cats.map(() => [randInt(rng, 1, 5), randInt(rng, 0, 7)]);
        const vals = counts.map(([t, o]) => t * big + o * small);
        const order = vals.map((v, i) => i).sort((a, b) => vals[b] - vals[a]);
        const [i, j] = [order[0], order[3]];
        const iconDiff = counts[i][0] + counts[i][1] - (counts[j][0] + counts[j][1]);
        if (new Set(vals).size < 4 || iconDiff === vals[i] - vals[j] || iconDiff <= 0) continue;
        return { nameA: cats[i], nameB: cats[j], A: vals[i], B: vals[j], iconDiff, unitName: ds.unit, figs: [{ kind: 'picto', cats, vals, big, small, unit: ds.unit, title: ds.title }] };
      }
    },
    right: (p) => ({ x: p.A - p.B }),
    wrongs: (p) => [{ r: { x: p.iconDiff }, tags: ['pictogram-key-ignored'] }],
    grade: numGrade((p) => p.A - p.B, (p) => [[p.iconDiff, 'pictogram-key-ignored'], [p.A, 'how-many-more-as-how-many']]),
  },

  // 꺾은선그래프: 두 때 사이에 늘어난 양(높이가 아니라 변화)
  'line-change-amount': {
    unit: null,
    view: 'fignum',
    eta: 0.03,
    cards: [],
    make(rng) {
      const step = 2;
      const xs = ['1주', '2주', '3주', '4주', '5주'];
      const vals = [randInt(rng, 2, 5) * step];
      for (let i = 1; i < 5; i++) vals.push(vals[i - 1] + randInt(rng, 1, 4) * step);
      const k = randInt(rng, 1, 4);
      const max = Math.ceil((vals[4] + step) / 10) * 10;
      return { from: xs[k - 1], to: xs[k], v1: vals[k - 1], v2: vals[k], step, unitName: 'cm', figs: [{ kind: 'linegraph', xs, vals, max, step, labelEvery: 5, unit: 'cm', title: '강낭콩 줄기의 키' }] };
    },
    right: (p) => ({ x: p.v2 - p.v1 }),
    wrongs: (p) => [{ r: { x: p.v2 }, tags: ['slope-height-confusion'] }, { r: { x: (p.v2 - p.v1) / p.step }, tags: ['unit-scale-prototype'] }],
    grade: numGrade((p) => p.v2 - p.v1, (p) => [[p.v2, 'slope-height-confusion'], [(p.v2 - p.v1) / p.step, 'unit-scale-prototype']]),
  },

  // 까닭: 8 + 4 = □ + 5에 12를 쓴 친구
  'why-equal-balance': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      let a;
      let b;
      let c;
      do {
        a = randInt(rng, 5, 19);
        b = randInt(rng, 3, 9);
        c = randInt(rng, 2, 9);
      } while (a + b - c <= 0 || c === b);
      return { a, b, c, lhs: a + b, x: a + b - c, answers: ANS3(rng), reasons: shuffle(rng, ['ok', 'equals-as-do-something', 'visible-numbers-operation', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('equals-as-do-something') }, tags: ['equals-as-do-something'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'equals-as-do-something' } }),
  },

  // 까닭: 곱하는 수가 2배가 되면 곱은?
  'why-calc-mult': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const a = randInt(rng, 11, 25);
      const m = randInt(rng, 2, 4);
      const lines = [m, 2 * m, 4 * m].map((k) => `${a} × ${k} = ${a * k}`);
      return { a, m, figs: [{ kind: 'calc', lines }], answers: shuffle(rng, ['double', 'plus', 'same']), reasons: shuffle(rng, ['ok', 'add-same', 'one-addend', 'vague']) };
    },
    right: (p) => ({ answer: p.answers.indexOf('double'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('plus'), reason: p.reasons.indexOf('add-same') }, tags: ['add-for-multiply'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'double', wrongTags: { plus: 'add-for-multiply', same: 'calc-pattern-guess' } }),
  },

  // 까닭: 반별 학생 수를 꺾은선으로 잇고 "두 반 사이의 값"을 말한 친구
  'why-line-between': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const cats = ['1반', '2반', '3반', '4반'];
      const vals = distinctVals(rng, 4, 2, 9, 14);
      const k = randInt(rng, 0, 2);
      return {
        a: cats[k],
        b: cats[k + 1],
        mid: (vals[k] + vals[k + 1]) / 2,
        figs: [{ kind: 'linegraph', xs: cats, vals, max: 30, step: 2, labelEvery: 5, unit: '명', title: '반별 안경을 쓴 학생 수' }],
        answers: ANS3(rng),
        reasons: shuffle(rng, ['ok', 'graph-as-picture', 'look', 'vague']),
      };
    },
    right: (p) => ({ answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') }),
    wrongs: (p) => [{ r: { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('graph-as-picture') }, tags: ['graph-type-mismatch'] }],
    grade: (p, r) => gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'graph-type-mismatch' } }),
  },
};

export { GROW, CALC };
