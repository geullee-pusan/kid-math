// 소수 줄기 문항 틀(2026-12-02, 설계 2.3절 1순위: 소수는 근거가 전혀 없다).
// 조각: dm-tenths, dm-place, dm-tenfold, dm-compare, da-addsub (data/map/fraction_strand.json의 faces·depth·misconceptions)
// 소수는 늘 "천분의 몇" 정수로 계산한다(0.375 → 375). 0.1 + 0.2 같은 부동소수 어긋남을 막는다.
// 화면 글은 src/content/explore.json. 여기에는 수와 정답, 채점, 틀린 생각 표시만 둔다.
import { frac, mixed } from './frac.js';
import { randInt } from './rng.js';
import { gradeTwoTier, isPermutation, pickOne, readFrac, same, sameList, shuffle } from './gen-util.js';

/** 천분의 몇 → 가장 짧은 소수 글자. 375 → "0.375", 4000 → "4", 70 → "0.07" */
export function decText(m) {
  const s = String(m).padStart(4, '0');
  return `${s.slice(0, -3)}.${s.slice(-3)}`.replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * 아이가 적은 소수 글자 → 천분의 몇. 꼴이 아니면 null, 0.001보다 잘게 적었으면 NaN(어떤 답과도 같지 않다).
 * "0.350"처럼 끝에 0을 붙여도 값으로 읽는다(채점은 값으로 한다. 0을 붙였는지는 글자로 따로 본다).
 */
export function readDec(text) {
  const t = String(text ?? '').trim();
  if (!/^(\d+(\.\d+)?|\.\d+)$/.test(t)) return null;
  const [i, f = ''] = t.split('.');
  if (f.length > 3 && /[^0]/.test(f.slice(3))) return NaN;
  return Number(i || '0') * 1000 + Number(f.slice(0, 3).padEnd(3, '0'));
}

/** 소수점 바로 뒤의 0을 지운 수(0.07 → 0.7, 2.074 → 2.74). 지울 0이 없으면 null */
function dropInnerZero(m) {
  const s = decText(m);
  const t = s.replace(/\.0+(?=\d)/, '.');
  return t === s ? null : readDec(t);
}

/** 소수점 아래 자릿수 */
const placesOf = (m) => (decText(m).split('.')[1] ?? '').length;

/** 소수점 아래 끝자리가 0이 아닌 수 하나: 자릿수 p(1~3), 자연수 부분 w */
function decWith(rng, w, p) {
  const unit = 10 ** (3 - p);
  let f;
  do f = randInt(rng, 1, 10 ** p - 1);
  while (f % 10 === 0);
  return w * 1000 + f * unit;
}

export const DECIMAL_GENS = {
  // ---- dm-tenths 0.1과 소수 한 자리 ----
  // 그림: 0~2 수직선(0.1 눈금)에 소수 한 자리 놓기. 1보다 큰 소수도 놓는다.
  'dec-nl-tenths': {
    unit: null,
    view: 'numberline',
    eta: 0.04,
    cards: [],
    make(rng) {
      let k;
      do k = randInt(rng, 1, 19);
      while (k === 10);
      return { k, x: decText(k * 100), d: 10, max: 2, places: 1 };
    },
    grade(p, r) {
      const t = r?.tick;
      const correct = t === p.k;
      const tags = [];
      if (!correct && t != null && Math.abs(t - p.k) === 1) tags.push('count-ticks');
      if (!correct && p.k > 10 && t === p.k - 10) tags.push('ignore-whole');
      return { correct, tags };
    },
  },
  // 절차: 소수 → 분수(0.4 → 4/10, 1.3 → 13/10). 크기가 같으면 어떤 꼴이든 받는다.
  'dec-tenths-frac': {
    unit: null,
    view: 'fracin',
    eta: 0.03,
    cards: [],
    make(rng) {
      let k;
      do k = rng() < 0.5 ? randInt(rng, 2, 9) : randInt(rng, 11, 29);
      while (k % 10 === 0);
      return { k, x: decText(k * 100), form: 'any' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const correct = same(v, frac(p.k, 10));
      const tags = [];
      if (!correct && v) {
        const w = Math.floor(p.k / 10);
        const t = p.k % 10;
        if (w === 0 && same(v, frac(1, t))) tags.push('reciprocal-decimal'); // 0.4 → 1/4
        if (w > 0 && same(v, mixed(w, 1, t))) tags.push('reciprocal-decimal'); // 1.3 → 1과 1/3
        if (w > 0 && same(v, frac(w, t))) tags.push('decimal-digits-to-fraction'); // 1.3 → 1/3
        if (w > 0 && same(v, frac(t, 10))) tags.push('ignore-whole');
      }
      return { correct, tags };
    },
  },
  // 절차: 분수 → 소수(7/10 → 0.7, 13/10 → 1.3)
  'dec-frac-tenths': {
    unit: null,
    view: 'decin',
    eta: 0.03,
    cards: [],
    make(rng) {
      let k;
      do k = rng() < 0.5 ? randInt(rng, 1, 9) : randInt(rng, 11, 29);
      while (k % 10 === 0);
      return { k };
    },
    grade(p, r) {
      const got = readDec(r?.text);
      const correct = got === p.k * 100;
      const tags = [];
      if (!correct && got === p.k * 10) tags.push(p.k < 10 ? 'fraction-to-decimal-zero-count' : 'digits-after-point'); // 7/10 → 0.07, 13/10 → 0.13
      if (!correct && got === p.k * 1000) tags.push('drop-denominator'); // 7/10 → 7
      return { correct, tags };
    },
  },
  // 까닭: 0.4를 1/4로 읽은 친구(두 단 문항)
  'why-tenths': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const a = randInt(rng, 2, 9);
      return {
        a,
        x: decText(a * 100),
        answers: shuffle(rng, ['wrong', 'right', 'unknown']),
        reasons: shuffle(rng, ['ok', 'reciprocal-decimal', 'pseudo', 'vague']),
      };
    },
    grade(p, r) {
      return gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'reciprocal-decimal' } });
    },
  },

  // ---- dm-place 소수 둘째·셋째 자리 ----
  // 절차: 분모가 100, 1000인 분수를 소수로(중간에 0이 있는 수를 자주 낸다)
  'dec-place-in': {
    unit: null,
    view: 'decin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const den = rng() < 0.5 ? 100 : 1000;
      let n;
      do {
        const r = rng();
        if (den === 100) n = r < 0.4 ? randInt(rng, 1, 9) : randInt(rng, 11, 399);
        else n = r < 0.3 ? randInt(rng, 1, 9) : r < 0.65 ? randInt(rng, 11, 99) : randInt(rng, 101, 999);
      } while (n % 10 === 0);
      return { n, den, m: n * (1000 / den) };
    },
    grade(p, r) {
      const got = readDec(r?.text);
      const correct = got === p.m;
      const tags = [];
      if (!correct && got != null) {
        if (got === p.m * 10 || (p.m % 10 === 0 && got === p.m / 10)) tags.push('fraction-to-decimal-zero-count');
        if (got === dropInnerZero(p.m)) tags.push('internal-zero-ignored');
      }
      return { correct, tags };
    },
  },
  // 절차: 2.074에서 숫자 7이 나타내는 값
  'dec-digit-value': {
    unit: null,
    view: 'decin',
    eta: 0.03,
    cards: [],
    make(rng) {
      // 자연수 부분과 소수 세 자리. 숫자가 겹치지 않게(어느 자리의 숫자인지 하나로 정해진다), 0은 소수 자리에 하나까지
      let digits;
      let q;
      do {
        digits = [randInt(rng, 1, 9), randInt(rng, 0, 9), randInt(rng, 0, 9), randInt(rng, 1, 9)];
        q = randInt(rng, 1, 3);
      } while (new Set(digits).size < 4 || digits[q] === 0);
      const m = digits[0] * 1000 + digits[1] * 100 + digits[2] * 10 + digits[3];
      const g = digits[q];
      return { x: decText(m), g, q, m: g * 10 ** (3 - q) };
    },
    grade(p, r) {
      const got = readDec(r?.text);
      const correct = got === p.m;
      const tags = [];
      if (!correct && got != null) {
        if (got === p.g * 1000) tags.push('digit-not-value');
        if (got === p.m * 10 || got === p.m / 10) tags.push('decimal-place-names-mirror');
      }
      return { correct, tags };
    },
  },
  // 그림: 100칸 격자에 색칠하기(0.37, 0.07, 0.4)
  'dec-grid-shade': {
    unit: null,
    view: 'grid100',
    eta: 0.02,
    cards: [],
    make(rng) {
      const kind = pickOne(rng, ['inner', 'tenths', 'two']);
      let c;
      if (kind === 'inner') c = randInt(rng, 1, 9);
      else if (kind === 'tenths') c = 10 * randInt(rng, 1, 9);
      else do c = randInt(rng, 11, 99);
      while (c % 10 === 0);
      return { c, kind, x: decText(c * 10) };
    },
    grade(p, r) {
      const k = r?.count;
      const correct = k === p.c;
      const tags = [];
      if (!correct && k != null) {
        if (p.kind === 'inner' && k === p.c * 10) tags.push('internal-zero-ignored'); // 0.07 → 70칸
        if (p.kind === 'tenths' && k === p.c / 10) tags.push('tenths-as-hundredths'); // 0.4 → 4칸
        if (Math.abs(k - p.c) === 1) tags.push('count-cells');
      }
      return { correct, tags };
    },
  },
  // 그림: 0.01 눈금 수직선(0.3~0.4처럼 0.1 한 칸을 크게 본 것)에 소수 두 자리 놓기
  'dec-nl-hundredths': {
    unit: null,
    view: 'numberline',
    eta: 0.04,
    cards: [],
    make(rng) {
      const a = randInt(rng, 0, 9);
      const b = randInt(rng, 1, 9);
      return { a, b, x: decText((10 * a + b) * 10), lo: decText(a * 100), hi: decText((a + 1) * 100), d: 100, from: 10 * a, to: 10 * a + 10, every: 10, places: 2 };
    },
    grade(p, r) {
      const t = r?.tick;
      const want = 10 * p.a + p.b;
      const tags = [];
      if (t !== want && t != null && Math.abs(t - want) === 1) tags.push('count-ticks');
      return { correct: t === want, tags };
    },
  },

  // ---- dm-tenfold 10배와 1/10 ----
  // 절차: 소수의 10배·100배
  'dec-times-in': {
    unit: null,
    view: 'decin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const k = rng() < 0.6 ? 10 : 100;
      const w = rng() < 0.4 ? 0 : randInt(rng, 1, 9);
      const s = decWith(rng, w, randInt(rng, 2, 3));
      return { k, s, x: decText(s), m: s * k };
    },
    grade(p, r) {
      const got = readDec(r?.text);
      const correct = got === p.m;
      const tags = [];
      if (!correct && got != null) {
        if (got === p.s) tags.push('times-ten-append-zero'); // 0.35의 10배 → 0.350
        if (got === p.s * (p.k === 10 ? 100 : 10)) tags.push('shift-count');
        if (got * p.k === p.s || got * p.k * p.k === p.s) tags.push('wrong-direction');
        const w = Math.floor(p.s / 1000);
        if (w > 0 && got === w * p.k * 1000 + (p.s % 1000)) tags.push('separate-whole-and-decimal-parts'); // 2.35의 10배 → 20.35
      }
      return { correct, tags };
    },
  },
  // 절차: 소수의 1/10·1/100
  'dec-part-in': {
    unit: null,
    view: 'decin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const k = rng() < 0.6 ? 10 : 100;
      let t;
      do t = randInt(rng, 11, 999);
      while (t % 10 === 0);
      const s = t * 100; // 소수 한 자리까지의 수(1.1 ~ 99.9)
      return { k, s, x: decText(s), m: s / k };
    },
    grade(p, r) {
      const got = readDec(r?.text);
      const correct = got === p.m;
      const tags = [];
      if (!correct && got != null) {
        if (got === p.s) tags.push('unchanged');
        if (got === p.s / (p.k === 10 ? 100 : 10)) tags.push('shift-count');
        if (got === p.s * 10 || got === p.s * 100) tags.push('wrong-direction');
        const w = Math.floor(p.s / 1000);
        if (w > 0 && got === w * 1000 + (p.s % 1000) / p.k) tags.push('separate-whole-and-decimal-parts'); // 4.2의 1/10 → 4.02
      }
      return { correct, tags };
    },
  },
  // 까닭: "10배는 끝에 0을 붙인다"로 0.35 → 0.350이라 한 풀이(두 단 문항)
  'why-tenfold': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const s = decWith(rng, randInt(rng, 0, 3), 2);
      return {
        s,
        x: decText(s),
        claim: `${decText(s)}0`,
        ans: decText(s * 10),
        answers: shuffle(rng, ['wrong', 'right', 'unknown']),
        reasons: shuffle(rng, ['ok', 'times-ten-append-zero', 'longer-is-larger', 'erase-point']),
      };
    },
    grade(p, r) {
      return gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'times-ten-append-zero' } });
    },
  },

  // ---- dm-compare 소수의 크기 비교 ----
  // 절차: 네 소수를 작은 것부터 늘어놓기. 답의 순서 모양으로 틀린 생각의 갈래를 가른다:
  //   "자릿수가 많으면 크다"(longer-is-larger: 소수점 아래를 자연수처럼 견줌)와
  //   "짧으면 크다"(shorter-is-larger: 십분의 몇은 무엇이든 백분의 몇보다 큼)가 서로 다른 순서를 낸다.
  'dec-order': {
    unit: null,
    view: 'order',
    eta: 0.05,
    cards: [],
    make(rng) {
      let items;
      for (;;) {
        const a = randInt(rng, 1, 9); // 0.a
        const bc = randInt(rng, 11, 99); // 0.bc
        const c = randInt(rng, 1, 9); // 0.0c
        const def = randInt(rng, 101, 999); // 0.def
        if (bc % 10 === 0 || def % 10 === 0) continue;
        items = [
          { m: a * 100, len: 1, key: a },
          { m: bc * 10, len: 2, key: bc },
          { m: c * 10, len: 2, key: c },
          { m: def, len: 3, key: def },
        ];
        if (new Set(items.map((x) => x.m)).size < 4 || new Set(items.map((x) => x.key)).size < 4) continue;
        const o = orders(items);
        if (sameList(o.right, o.longer) || sameList(o.right, o.shorter) || sameList(o.longer, o.shorter)) continue;
        break;
      }
      const shown = shuffle(rng, items).map((x) => ({ ...x, text: decText(x.m) }));
      return { items: shown };
    },
    grade(p, r) {
      const got = r?.order;
      if (!isPermutation(got, p.items.length)) return { correct: false, tags: [] };
      const o = orders(p.items);
      const correct = sameList(got, o.right);
      const tags = [];
      if (!correct && sameList(got, o.longer)) tags.push('longer-is-larger');
      if (!correct && sameList(got, o.shorter)) tags.push('shorter-is-larger');
      return { correct, tags };
    },
  },
  // 까닭: "0.25 > 0.7"(자릿수가 많으면 크다) 또는 "0.3 > 0.45"(짧으면 크다)라 한 친구(두 단 문항)
  'why-dec-compare': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const trap = rng() < 0.5 ? 'longer-is-larger' : 'shorter-is-larger';
      let a;
      let b;
      let c;
      do {
        a = randInt(rng, 1, 9); // 짧은 수 0.a
        b = randInt(rng, 1, 9); // 긴 수 0.bc
        c = randInt(rng, 1, 9);
      } while (trap === 'longer-is-larger' ? b >= a : a >= b);
      const short = decText(a * 100);
      const long = decText(b * 100 + c * 10);
      // 친구는 늘 틀린 쪽을 크다고 한다. longer: 긴 수가 크다고, shorter: 짧은 수가 크다고
      const [P, Q, tp, tq] = trap === 'longer-is-larger' ? [long, short, b, a] : [short, long, a, b];
      return {
        trap,
        P,
        Q,
        tp,
        tq,
        big: Q,
        answers: shuffle(rng, ['wrong', 'right', 'unknown']),
        reasons: shuffle(rng, ['ok', 'longer-is-larger', 'shorter-is-larger', 'need-same-length']),
      };
    },
    grade(p, r) {
      return gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: p.trap } });
    },
  },

  // ---- da-addsub 소수의 덧셈·뺄셈 ----
  // 절차: 자릿수가 다른 두 소수(또는 자연수와 소수). 오른쪽 끝을 맞춘 답(0.4 + 0.35 → 0.39)을 덫으로 둔다.
  'dec-addsub-in': {
    unit: null,
    view: 'decin',
    eta: 0.03,
    cards: [],
    make(rng) {
      for (;;) {
        const op = rng() < 0.5 ? '+' : '−';
        const pa = op === '−' && rng() < 0.4 ? 0 : 1; // 1 − 0.25 같은 자연수 빼기 소수
        const A = pa === 0 ? randInt(rng, 1, 5) * 1000 : decWith(rng, randInt(rng, 0, 5), 1);
        const B = decWith(rng, randInt(rng, 0, 3), 2);
        let [x, y] = op === '+' && rng() < 0.5 ? [B, A] : [A, B];
        if (op === '−' && x <= y) continue;
        const ans = op === '+' ? x + y : x - y;
        // 오른쪽 끝 맞추기: 두 수의 숫자를 자연수처럼 놓고 더하거나 뺀 뒤 긴 쪽의 자릿수로 소수점을 찍는다
        const digits = (m) => m / 10 ** (3 - placesOf(m));
        const P = Math.max(placesOf(x), placesOf(y));
        const trap = (op === '+' ? digits(x) + digits(y) : Math.abs(digits(x) - digits(y))) * 10 ** (3 - P);
        if (trap === ans || trap <= 0) continue;
        return { a: x, b: y, x: decText(x), y: decText(y), op, m: ans, trap };
      }
    },
    grade(p, r) {
      const got = readDec(r?.text);
      const correct = got === p.m;
      const tags = [];
      if (!correct && got === p.trap) tags.push('add-right-aligned');
      return { correct, tags };
    },
  },
  // 그림: 100칸 격자 한 장에 두 소수의 합만큼 색칠(합은 1보다 작다)
  'dec-grid-add': {
    unit: null,
    view: 'grid100',
    eta: 0.02,
    cards: [],
    make(rng) {
      let a;
      let b;
      do {
        a = randInt(rng, 1, 7); // 0.a
        b = randInt(rng, 11, 89); // 0.bc
      } while (b % 10 === 0 || 10 * a + b >= 100);
      const first = rng() < 0.5;
      return { a, b, x: decText(first ? a * 100 : b * 10), y: decText(first ? b * 10 : a * 100), c: 10 * a + b, trap: a + b };
    },
    grade(p, r) {
      const k = r?.count;
      const correct = k === p.c;
      const tags = [];
      if (!correct && k === p.trap) tags.push('add-right-aligned');
      if (!correct && (k === 10 * p.a || k === p.b)) tags.push('one-addend');
      return { correct, tags };
    },
  },
};

/** 늘어놓기의 세 순서(작은 것부터, 보기 번호로): 맞는 순서, 자릿수가 많으면 크다, 짧으면 크다 */
function orders(items) {
  const idx = items.map((_, i) => i);
  const by = (f) => [...idx].sort((i, j) => f(items[i], items[j]));
  return {
    right: by((u, v) => u.m - v.m),
    longer: by((u, v) => u.key - v.key),
    shorter: by((u, v) => v.len - u.len || u.m - v.m),
  };
}
