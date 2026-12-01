// 분수의 뜻 아래 칸과 5학년 1학기 통분·어림 문항 틀(2026-12-02, 설계 2.3절).
// 조각: fm-equal-parts, fm-unit-whole, fm-unit-frac, fc-unit-frac, fm-set-fraction, fm-part-to-whole, fc-cmp-sense, fc-common-den
// 그림은 꼴 데이터(fig)로만 둔다. 그리기는 src/ui/boards.js의 figure()가 한다.
//   { kind: 'grid', rows: ['0011', ...], faint }   칸마다 조각 번호. 다른 조각 사이에 굵은 선
//   { kind: 'circle', angles: [도, ...], shade }   부채꼴
//   { kind: 'bar', parts: [너비, ...], shade, hide, span }   막대. hide: 긋지 않은 금(번호 i = i번째와 i+1번째 칸 사이)
import { frac } from './frac.js';
import { randInt } from './rng.js';
import { gradeTwoTier, isPermutation, lcm, lowest, pickOne, readFrac, same, sameList, shuffle } from './gen-util.js';

// ---- 똑같이 나눈 도형(fm-equal-parts): 손으로 확인한 꼴들 ----
// same: 똑같이 나눴고 조각 모양도 같음, diff: 넓이는 같고 모양이 다름(서로 포개지지 않는 조각이 있음), unequal: 조각 수만 n
export const EQUAL_FIGS = {
  2: {
    same: [g(['0011', '0011']), g(['0000', '1111']), circ([180, 180])],
    diff: [g(['0000', '0011', '0111', '0111'])],
    unequal: [g(['0001', '0001']), g(['0011', '0111']), g(['0000', '0000', '0001', '1111']), circ([140, 220])],
  },
  3: {
    same: [g(['012', '012', '012']), g(['000', '111', '222']), circ([120, 120, 120])],
    diff: [g(['000', '112', '122']), g(['000122', '011122'])],
    unequal: [g(['001', '001', '222']), g(['011', '011', '022']), circ([90, 120, 150])],
  },
  4: {
    same: [g(['0123', '0123']), g(['0011', '0011', '2233', '2233']), g(['0000', '1111', '2222', '3333']), circ([90, 90, 90, 90])],
    diff: [g(['0111', '0221', '0223', '0333']), g(['0011', '0211', '0233', '2233'])],
    unequal: [g(['0011', '0011', '2223', '2223']), g(['0001', '0001', '2233', '2233']), circ([90, 90, 60, 120])],
  },
};
function g(rows) {
  return { kind: 'grid', rows, faint: true };
}
function circ(angles, shade = []) {
  return { kind: 'circle', angles, shade };
}
function bar(parts, shade = [], extra = {}) {
  return { kind: 'bar', parts, shade, ...extra };
}
const ones = (n) => Array(n).fill(1);

/** 모두 고르기 채점의 공통: 고른 번호 묶음 */
function pickedSet(r) {
  const p = r?.picked;
  return Array.isArray(p) ? new Set(p) : null;
}

export const MEANING_GENS = {
  // ---- fm-equal-parts 그림: 똑같이 n조각으로 나눈 도형을 모두 고르기 ----
  'equal-parts-pick': {
    unit: null,
    view: 'figpick',
    eta: 0.06,
    cards: [],
    make(rng) {
      const n = pickOne(rng, [2, 3, 4]);
      const lib = EQUAL_FIGS[n];
      const withDiff = rng() < 0.6;
      const nSame = withDiff ? randInt(rng, 1, 2) : 2;
      const nUnequal = 4 - nSame - (withDiff ? 1 : 0);
      const figs = [
        ...shuffle(rng, lib.same).slice(0, nSame).map((fig) => ({ key: 'same', fig })),
        ...(withDiff ? [{ key: 'diff', fig: pickOne(rng, lib.diff) }] : []),
        ...shuffle(rng, lib.unequal).slice(0, nUnequal).map((fig) => ({ key: 'unequal', fig })),
      ];
      return { n, multi: true, options: shuffle(rng, figs) };
    },
    grade(p, r) {
      const got = pickedSet(r);
      if (!got) return { correct: false, tags: [] };
      const tags = [];
      p.options.forEach((o, i) => {
        if (o.key === 'unequal' && got.has(i)) tags.push('unequal-parts-count');
        if (o.key === 'diff' && !got.has(i)) tags.push('same-shape-required');
        if (o.key === 'same' && !got.has(i)) tags.push('missed-equal');
      });
      const correct = got.size > 0 && p.options.every((o, i) => got.has(i) === (o.key !== 'unequal'));
      return { correct, tags: [...new Set(tags)] };
    },
  },

  // ---- fm-unit-whole 그림: 색칠한 막대가 전체의 a/b일 때 전체 막대 고르기 ----
  'whole-pick': {
    unit: null,
    view: 'barpick',
    eta: 0.25,
    cards: [],
    make(rng) {
      const [a, b] = pickOne(rng, [[2, 3], [2, 5], [3, 4], [3, 5]]);
      const span = a * b;
      const options = shuffle(rng, [
        { key: 'ok', len: b },
        { key: 'part-as-whole', len: a }, // 색칠한 막대 자체를 1로 봄
        { key: 'find-whole-from-part', len: a * b }, // 색칠한 막대를 1/b로 봄(분자를 안 봄)
        { key: 'add-num-den', len: a + b },
      ]).map((o) => ({ ...o, fig: bar(ones(o.len), [], { span }) }));
      return { a, b, part: bar(ones(a), [...Array(a).keys()], { span }), options };
    },
    grade(p, r) {
      const o = p.options[r?.choice];
      return { correct: o?.key === 'ok', tags: o && o.key !== 'ok' ? [o.key] : [] };
    },
  },

  // ---- fm-unit-frac 그림: 1/n만큼 색칠한 것 고르기 ----
  'unitfrac-pick': {
    unit: null,
    view: 'figpick',
    eta: 0.25,
    cards: [],
    make(rng) {
      const n = randInt(rng, 3, 6);
      const round = rng() < 0.5;
      const eq = (k) => (round ? circ(Array(k).fill(360 / k), [0]) : bar(ones(k), [0]));
      // 조각 수가 같지만 크기가 다른 그림: 첫 조각이 두 배(색칠한 것은 그 큰 조각)
      const uneven = round ? circ([720 / (n + 1), ...Array(n - 1).fill(360 / (n + 1))], [0]) : bar([2, ...ones(n - 1)], [0]);
      const options = shuffle(rng, [
        { key: 'ok', fig: eq(n) },
        { key: 'unit-fraction-one-piece', fig: eq(2 * n) }, // 조각 수가 바뀌어도 한 조각만 칠함
        { key: 'part-part-as-fraction', fig: eq(n + 1) }, // 색칠 1 : 안 칠함 n
        { key: 'unequal-parts-count', fig: uneven },
      ]);
      return { n, multi: false, options };
    },
    grade(p, r) {
      const o = p.options[r?.choice];
      return { correct: o?.key === 'ok', tags: o && o.key !== 'ok' ? [o.key] : [] };
    },
  },
  // 절차: n등분한 막대의 한 조각을 분수로 쓰기
  'unitfrac-name': {
    unit: null,
    view: 'picfrac',
    eta: 0.03,
    cards: [],
    make(rng) {
      const n = randInt(rng, 3, 9);
      return { n, fig: bar(ones(n), [0]), form: 'improper' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const correct = same(v, frac(1, p.n)) && !(r?.w >= 1);
      const tags = [];
      if (!correct && v) {
        if (same(v, frac(p.n, 1))) tags.push('num-den-swap');
        if (same(v, frac(1, p.n - 1))) tags.push('part-part-as-fraction');
      }
      return { correct, tags };
    },
  },
  // 그림: 금이 덜 그어진 막대에서 1/n 찾기(보이는 칸 수를 분모로 쓰면 덫)
  'unitfrac-partial': {
    unit: null,
    view: 'picfrac',
    eta: 0.03,
    cards: [],
    make(rng) {
      const n = randInt(rng, 5, 8);
      const k = randInt(rng, 1, n - 3); // 그은 금 수. 보이는 칸은 k+1(n-1과 다르다)
      const hide = [];
      for (let i = k; i < n - 1; i++) hide.push(i);
      return { n, k, fig: bar(ones(n), [0], { hide }), form: 'improper' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const correct = same(v, frac(1, p.n)) && !(r?.w >= 1);
      const tags = [];
      if (!correct && v) {
        if (same(v, frac(1, p.k + 1))) tags.push('partial-partition-miscount');
        if (same(v, frac(1, p.k))) tags.push('part-part-as-fraction');
      }
      return { correct, tags };
    },
  },

  // ---- fc-unit-frac 단위분수끼리 크기 비교 ----
  // 절차: 단위분수 넷을 작은 것부터 늘어놓기. 분모가 작은 것부터 늘어놓으면 "분모가 크면 크다"
  'unitfrac-order': {
    unit: null,
    view: 'order',
    eta: 0.05,
    cards: [],
    make(rng) {
      const ds = shuffle(rng, [2, 3, 4, 5, 6, 7, 8, 9, 10, 12]).slice(0, 4);
      return { items: ds.map((d) => ({ w: 0, n: 1, d })) };
    },
    grade(p, r) {
      const got = r?.order;
      if (!isPermutation(got, p.items.length)) return { correct: false, tags: [] };
      const idx = p.items.map((_, i) => i);
      const right = [...idx].sort((i, j) => p.items[j].d - p.items[i].d);
      const byDen = [...idx].sort((i, j) => p.items[i].d - p.items[j].d);
      const correct = sameList(got, right);
      return { correct, tags: !correct && sameList(got, byDen) ? ['larger-denominator-larger'] : [] };
    },
  },
  // 까닭: "8이 5보다 크니 1/8이 크다"는 친구(두 단 문항)
  'why-unitfrac': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const [a, b] = shuffle(rng, [2, 3, 4, 5, 6, 7, 8, 9, 10]).slice(0, 2).sort((x, y) => x - y);
      return {
        a,
        b,
        answers: shuffle(rng, ['wrong', 'right', 'unknown']),
        reasons: shuffle(rng, ['ok', 'larger-denominator-larger', 'same-numerator', 'count-pieces']),
      };
    },
    grade(p, r) {
      return gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'larger-denominator-larger' } });
    },
  },

  // ---- fm-set-fraction 여러 개의 몇 분의 몇 ----
  // 절차: 사탕 N개의 a/b는 몇 개
  'set-frac-of': {
    unit: null,
    view: 'numberin',
    eta: 0.03,
    cards: [],
    make(rng) {
      let a;
      let b;
      let k;
      do {
        b = randInt(rng, 3, 6);
        a = randInt(rng, 2, b - 1);
        k = randInt(rng, 2, 6);
      } while (!lowest(a, b) || b * k > 30);
      return { a, b, k, N: b * k, x: a * k };
    },
    grade(p, r) {
      const got = r?.x;
      const correct = got === p.x;
      const tags = [];
      if (!correct && got != null) {
        if (got === p.k || got * p.a === p.N) tags.push('fraction-of-divide-by-numerator'); // N의 1/b만, 또는 N ÷ a
        if (got === p.N - p.x) tags.push('complement');
      }
      return { correct, tags };
    },
  },
  // 절차: 사탕 N개 가운데 P개는 전체의 몇 분의 몇(크기가 같으면 어떤 분수든 받는다)
  'set-frac-name': {
    unit: null,
    view: 'fracin',
    eta: 0.03,
    cards: [],
    make(rng) {
      let a;
      let b;
      let k;
      do {
        b = randInt(rng, 3, 6);
        a = randInt(rng, 1, b - 1);
        k = randInt(rng, 2, 6);
      } while (!lowest(a, b) || b * k > 30 || k === b);
      return { a, b, k, N: b * k, P: a * k, form: 'improper' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const correct = same(v, frac(p.a, p.b)) && !(r?.w >= 1);
      const tags = [];
      if (!correct && v) {
        if (same(v, frac(p.P, p.N - p.P))) tags.push('part-part-as-fraction');
        if (same(v, frac(p.a, p.k))) tags.push('set-subset-size-as-name'); // 한 묶음의 개수(k)를 분모로
      }
      return { correct, tags };
    },
  },
  // 그림: 구슬 N개를 b묶음으로 나누어 a/b만큼 색칠
  'set-frac-dots': {
    unit: null,
    view: 'dots',
    eta: 0.02,
    cards: [],
    make(rng) {
      let a;
      let b;
      let k;
      do {
        b = randInt(rng, 2, 6);
        a = randInt(rng, 1, b - 1);
        k = randInt(rng, 2, 5);
      } while (!lowest(a, b) || b * k > 24 || (a === 1 && b === 2));
      return { a, b, k, N: b * k, c: a * k, perRow: b * k <= 12 ? b * k : Math.ceil((b * k) / 2) }; // 미리 묶어 보이지 않는다(스스로 묶기, 깊이 2)
    },
    grade(p, r) {
      const n = r?.count;
      const correct = n === p.c;
      const tags = [];
      if (!correct && n != null) {
        if (n === p.a) tags.push('numerator-as-count');
        if (n === p.k && p.a > 1) tags.push('fraction-of-divide-by-numerator');
        if (n === p.N - p.c) tags.push('complement');
      }
      return { correct, tags };
    },
  },

  // ---- fm-part-to-whole 낯선 꼴: 블록 N개가 1과 1/2일 때 2/3은 블록 몇 개 ----
  'part-whole-blocks': {
    unit: null,
    view: 'numberin',
    eta: 0.03,
    cards: [],
    make(rng) {
      for (;;) {
        const q = randInt(rng, 2, 4);
        const p = randInt(rng, q + 1, 2 * q - 1); // 1보다 크고 2보다 작은 부분
        const s = randInt(rng, 2, 4);
        const r = randInt(rng, 1, s - 1);
        if (!lowest(p, q) || !lowest(r, s)) continue;
        const W = lcm(q, s) * randInt(rng, 1, 3);
        const N = (W * p) / q;
        const x = (W * r) / s;
        if (N > 30 || x === N || x === W) continue;
        return { p, q, xw: Math.floor(p / q), xn: p % q, r, s, W, N, x };
      }
    },
    grade(p, r) {
      const got = r?.x;
      const correct = got === p.x;
      const tags = [];
      if (!correct && got != null) {
        if (got * p.s === p.N * p.r) tags.push('find-whole-from-part'); // 주어진 블록의 r/s
        if (got === p.W) tags.push('stop-at-whole');
      }
      return { correct, tags };
    },
  },

  // ---- fc-cmp-sense 어림으로 견주기 ----
  // 까닭: 6/7과 7/8. "둘 다 한 조각 모자라니 같다"와 "모자란 조각 1/8이 더 작으니 7/8이 크다"
  'why-cmp-one': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const [n, m] = shuffle(rng, [3, 4, 5, 6, 7, 8, 9, 10, 12]).slice(0, 2).sort((x, y) => x - y);
      return {
        n,
        m,
        n1: n - 1,
        m1: m - 1,
        answers: shuffle(rng, ['gap', 'eul', 'both', 'unknown']),
        reasons: shuffle(rng, ['ok', 'residual-pieces-count', 'denominator-rule-overgeneralized', 'bigger-numbers']),
      };
    },
    grade(p, r) {
      return gradeTwoTier(p, r, { right: 'eul', wrongTags: { gap: 'residual-pieces-count', both: 'residual-pieces-count' } });
    },
  },
  // 까닭: 1/2보다 작은 a/b(분자가 큼)와 1/2보다 큰 c/d
  'why-cmp-half': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      let a;
      let b;
      let c;
      let d;
      do {
        b = randInt(rng, 5, 12);
        a = randInt(rng, 2, Math.ceil(b / 2) - 1);
        d = randInt(rng, 3, b - 1);
        c = randInt(rng, Math.floor(d / 2) + 1, d - 1);
      } while (!lowest(a, b) || !lowest(c, d) || c >= a);
      return {
        a,
        b,
        c,
        d,
        answers: shuffle(rng, ['gap', 'eul', 'both', 'unknown']),
        reasons: shuffle(rng, ['ok', 'compare-numerators', 'denominator-rule-overgeneralized', 'residual-pieces-count']),
      };
    },
    grade(p, r) {
      return gradeTwoTier(p, r, { right: 'eul', wrongTags: { gap: 'compare-numerators', both: 'benchmark-weak' } });
    },
  },
  // 낯선 꼴: 1/2보다 큰 분수를 모두 고르기(1/2과 같은 것 하나를 섞는다)
  'half-sort': {
    unit: null,
    view: 'pickmany',
    eta: 0.03,
    cards: [],
    make(rng) {
      const bigSmall = shuffle(rng, [[2, 3], [3, 4], [3, 5], [4, 5], [5, 6], [4, 7]]).slice(0, 2); // 1/2보다 크고 수가 작음
      const smallBig = shuffle(rng, [[3, 7], [4, 9], [5, 11], [5, 12], [3, 8], [4, 10], [5, 13]].filter(([n, d]) => lowest(n, d))).slice(0, 2); // 1/2보다 작고 분자가 큼
      const k = randInt(rng, 2, 6);
      const half = [k, 2 * k];
      let extra;
      do {
        const d = randInt(rng, 3, 12);
        extra = [randInt(rng, 1, d - 1), d];
      } while (!lowest(...extra) || 2 * extra[0] === extra[1] || [...bigSmall, ...smallBig].some(([n, d]) => n * extra[1] === extra[0] * d));
      const items = shuffle(rng, [...bigSmall, ...smallBig, half, extra]).map(([n, d]) => ({ w: 0, n, d }));
      return { items, answer: items.map((x, i) => (2 * x.n > x.d ? i : -1)).filter((i) => i >= 0) };
    },
    grade(p, r) {
      const got = pickedSet(r);
      if (!got) return { correct: false, tags: [] };
      const tags = [];
      p.items.forEach((x, i) => {
        const big = 2 * x.n > x.d;
        if (2 * x.n === x.d) {
          if (got.has(i)) tags.push('boundary-in');
        } else if (big !== got.has(i)) tags.push('benchmark-weak');
      });
      const correct = got.size === p.answer.length && p.answer.every((i) => got.has(i));
      return { correct, tags: [...new Set(tags)] };
    },
  },

  // ---- fc-common-den 절차: 통분(공통분모는 최소공배수든 분모의 곱이든 공배수면 받는다) ----
  // "분모만 통분"(분모는 공통분모로 바꾸고 분자는 그대로 둠)을 den-only로 가른다. 버릇 den-only의 덫이기도 하다.
  'common-den-in': {
    unit: null,
    view: 'fracpair',
    eta: 0.02,
    cards: [],
    make(rng) {
      let a;
      let b;
      let c;
      let d;
      do {
        b = randInt(rng, 2, 12);
        d = randInt(rng, 2, 12);
        a = randInt(rng, 1, b - 1);
        c = randInt(rng, 1, d - 1);
      } while (b === d || !lowest(a, b) || !lowest(c, d) || lcm(b, d) > 36);
      return { a, b, c, d, L: lcm(b, d) };
    },
    grade(p, r) {
      const n1 = r?.n1;
      const d1 = r?.d1;
      const n2 = r?.n2;
      const d2 = r?.d2;
      if (![n1, d1, n2, d2].every((x) => Number.isInteger(x)) || d1 <= 0 || d2 <= 0) return { correct: false, tags: [] };
      const common = d1 === d2 && d1 % p.b === 0 && d1 % p.d === 0;
      const v1 = same(frac(n1, d1), frac(p.a, p.b));
      const v2 = same(frac(n2, d2), frac(p.c, p.d));
      const tags = [];
      if (d1 !== d2) tags.push('not-common');
      if (common && ((d1 !== p.b && n1 === p.a) || (d2 !== p.d && n2 === p.c))) tags.push('den-only');
      if (common && ((n1 === p.a + (d1 - p.b) && d1 !== p.b) || (n2 === p.c + (d2 - p.d) && d2 !== p.d))) tags.push('additive');
      return { correct: common && v1 && v2, tags };
    },
  },
};

