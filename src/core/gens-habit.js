// 버릇의 덫 문항 틀(2026-12-02, 설계 2.4절 Q4). 조각이 아니라 버릇을 잰다.
// 버릇과 가장 가까운 조각은 data/map/gen_mapping.json(habits)이 붙인다.
//   condition: 조건 하나 놓치기 → cond-frac (비계: 조건마다 확인 칸 → "조건이 몇 개인지" → 없음)
//   interval: 간격과 개수 거꾸로 → iv-both, iv-none, iv-loop, iv-length (자연수 문항, 조각 없음)
//   den-only: 분모만 통분 → msub-den-steps (비계: "분모 ×□, 분자 ×□" 단계 칸 → 단계 이름만 → 없음)
// 비계 단계(scaffold 0·1·2)는 화면이 받아 그리고, 아이가 비계를 썼는지는 응답에 함께 적힌다. 채점은 비계와 상관없다.
import { add, frac, mixed, sub } from './frac.js';
import { randInt } from './rng.js';
import { lcm, lowest, pickOne, readFrac, same, shuffle } from './gen-util.js';

/** 조건 하나를 분자 n, 분모 d가 만족하는가 */
function holds(c, n, d) {
  switch (c.key) {
    case 'improper':
      return n >= d; // 가분수: 분자가 분모와 같거나 큰 분수
    case 'proper':
      return n < d;
    case 'diff':
      return Math.abs(d - n) === c.g;
    case 'sum':
      return n + d === c.S;
    case 'rule':
      return n === c.k * d - c.m;
    default:
      return false;
  }
}

/** 간격 문항의 공통 채점: 맞는 답 x, 덫 답과 표시. step: 하나 어긋난 답의 차(개수는 1, 길이는 간격 g) */
function gradeCount(p, r, traps, step = 1) {
  const got = r?.x;
  const correct = got === p.x;
  const tags = [];
  if (!correct && got != null) {
    for (const [v, tag] of traps) if (got === v) tags.push(tag);
    if (Math.abs(got - p.x) === step) tags.push('interval-off-by-one');
  }
  return { correct, tags: [...new Set(tags)] };
}
/** 간격 g, 간격 수 k (길이 L = g·k) */
function gap(rng) {
  return { g: pickOne(rng, [2, 3, 4, 5, 6, 10]), k: randInt(rng, 4, 12) };
}

export const HABIT_GENS = {
  // ---- condition: 조건 둘~셋을 모두 만족하는 분수 ----
  // 꼴 A: 종류(가분수/진분수) + 차 + 합. 차와 합만 맞추면 답이 둘(진분수·가분수)이라 종류 조건이 꼭 필요하다.
  // 꼴 B: 가분수 + "분자는 분모의 k배보다 m 작다" + 합(설계 2.4절의 예).
  'cond-frac': {
    unit: null,
    view: 'cond',
    eta: 0.02,
    cards: [],
    make(rng) {
      if (rng() < 0.5) {
        const type = rng() < 0.5 ? 'improper' : 'proper';
        const g = randInt(rng, 1, 6);
        const small = randInt(rng, 2, 9);
        const big = small + g;
        const [n, d] = type === 'improper' ? [big, small] : [small, big];
        const conds = shuffle(rng, [{ key: type }, { key: 'diff', g }, { key: 'sum', S: n + d }]);
        return { form: 'improper', n, d, conds };
      }
      const d = randInt(rng, 3, 9);
      const k = randInt(rng, 2, 3);
      const m = randInt(rng, 1, d - 1);
      const n = k * d - m;
      return { form: 'improper', n, d, conds: [{ key: 'improper' }, { key: 'rule', k, m }, { key: 'sum', S: n + d }] };
    },
    grade(p, r) {
      const n = r?.n;
      const d = r?.d;
      if (!Number.isInteger(n) || !Number.isInteger(d) || d <= 0 || n <= 0 || r?.w >= 1) return { correct: false, tags: [] };
      const failed = p.conds.filter((c) => !holds(c, n, d)).map((c) => c.key);
      const tags = [];
      if (failed.length && failed.length < p.conds.length) tags.push('one-condition-missed', ...failed.map((k) => `missed-${k}`));
      return { correct: failed.length === 0, tags };
    },
  },

  // ---- interval: 간격과 개수 ----
  // 길 → 개수, 양 끝 포함
  'iv-both': {
    unit: null,
    view: 'numberin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const { g, k } = gap(rng);
      return { g, k, L: g * k, x: k + 1 };
    },
    grade(p, r) {
      return gradeCount(p, r, [[p.k, 'ends-missed']]);
    },
  },
  // 길 → 개수, 양 끝 불포함
  'iv-none': {
    unit: null,
    view: 'numberin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const { g, k } = gap(rng);
      return { g, k, L: g * k, x: k - 1 };
    },
    grade(p, r) {
      return gradeCount(p, r, [[p.k, 'ends-included'], [p.k + 1, 'ends-included']]);
    },
  },
  // 닫힌 둘레 → 개수
  'iv-loop': {
    unit: null,
    view: 'numberin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const { g, k } = gap(rng);
      return { g, k, L: g * k, x: k };
    },
    grade(p, r) {
      return gradeCount(p, r, [[p.k + 1, 'closed-loop-extra']]);
    },
  },
  // 개수 → 길이(양 끝 포함)
  'iv-length': {
    unit: null,
    view: 'numberin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const { g, k } = gap(rng);
      return { g, k, N: k + 1, x: g * k };
    },
    grade(p, r) {
      return gradeCount(p, r, [[p.g * p.N, 'count-as-gaps']], p.g);
    },
  },

  // ---- den-only: 분모가 다른 대분수 뺄셈(받아내림이 있다)의 통분 단계 ----
  'msub-den-steps': {
    unit: null,
    view: 'densteps',
    eta: 0.03,
    cards: [],
    make(rng) {
      for (;;) {
        const b = pickOne(rng, [2, 3, 4, 6]);
        const d = pickOne(rng, [3, 4, 6, 8]);
        const a = randInt(rng, 1, b - 1);
        const c = randInt(rng, 1, d - 1);
        if (!lowest(a, b) || !lowest(c, d) || b === d || lcm(b, d) > 24 || a * d >= c * b) continue;
        const D = lcm(b, d);
        if (D === b) continue; // 앞 분수의 분모도 바뀌어야 덫이 선다
        const w2 = randInt(rng, 1, 2);
        const w1 = w2 + randInt(rng, 2, 3);
        const p = { w1, a, b, w2, c, d, D, form: 'any' };
        const want = sub(mixed(w1, a, b), mixed(w2, c, d));
        if (same(denOnly(p), want)) continue;
        return p;
      }
    },
    grade(p, r) {
      const v = readFrac(r);
      const want = sub(mixed(p.w1, p.a, p.b), mixed(p.w2, p.c, p.d));
      const correct = same(v, want);
      const tags = [];
      if (!correct && same(v, denOnly(p))) tags.push('den-only');
      if (!correct && same(v, add(want, frac(1)))) tags.push('forgot-decrement');
      // 단계 칸을 채웠으면: 분모에 곱한 수와 분자에 곱한 수가 다르면 분모만 통분한 것
      const steps = Array.isArray(r?.steps) ? r.steps : [];
      if (steps.some((s) => Number.isInteger(s?.den) && s.den > 1 && Number.isInteger(s?.num) && s.num !== s.den)) tags.push('den-only-step');
      return { correct, tags };
    },
  },
};

/** 분모만 공통분모로 바꾸고 분자는 그대로 둔 뺄셈의 값 */
function denOnly(p) {
  return sub(mixed(p.w1, p.a, p.D), mixed(p.w2, p.c, p.D));
}
