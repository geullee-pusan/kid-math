// 둘째 틀(2026-12-03): 강의 안의 "다른 꼴 확인"(docs/학습하기_공부하기_설계.md 2.1절 5단계)이 비던 13칸에
// 같은 면의 다른 꼴을 하나씩 더한다. 강의의 짝 문항과 같은 틀로 다시 재면 "따라 하기"만 확인하므로, 꼴을 바꿔 잰다.
// 화면 글은 src/content/explore.json. 조각·얼굴은 data/map/gen_mapping.json이 붙인다. 화면 꼴은 있는 것을 다시 쓴다
// (choice3, twotier, decin, numberin, grid100). 새 꼴은 picdec(그림 + 소수 칸)과 pairpick(분수 쌍 고르기) 둘이다.
import { frac, mixed, sub } from './frac.js';
import { randInt } from './rng.js';
import { gradeTwoTier, lcm, lowest, pickOne, same, shuffle } from './gen-util.js';
import { decText, readDec } from './gens-decimal.js';
import { EQUAL_FIGS } from './gens-meaning.js';

const ones = (n) => Array(n).fill(1);
const bar = (parts, shade = []) => ({ kind: 'bar', parts, shade });
const ANS3 = (rng) => shuffle(rng, ['wrong', 'right', 'unknown']);

/** 도형 그림(EQUAL_FIGS)에서 조각 i가 전체의 얼마인가 */
export function areaOf(fig, i) {
  if (fig.kind === 'circle') return frac(fig.angles[i], 360);
  const cells = fig.rows.join('');
  return frac([...cells].filter((c) => Number(c) === i).length, cells.length);
}

export const CHECK_GENS = {
  // ---- dm-compare 절차: 두 소수 견주기(늘어놓기와 다른 꼴). 끝에 0이 붙은 같은 수도 낸다 ----
  'dec-cmp': {
    unit: null,
    view: 'choice3',
    eta: 0.33,
    cards: [],
    make(rng) {
      const trap = pickOne(rng, ['longer', 'shorter', 'zero']);
      const w = rng() < 0.6 ? 0 : randInt(rng, 1, 5);
      let s;
      let l;
      if (trap === 'zero') {
        s = w * 1000 + randInt(rng, 1, 9) * 100;
        l = s; // 0.6과 0.60
      } else {
        let a;
        let b;
        let c;
        do {
          a = randInt(rng, 1, 9);
          b = randInt(rng, 1, 9);
          c = randInt(rng, 1, 9);
        } while (trap === 'longer' ? b >= a : b < a); // longer: 긴 수가 작다(0.7 > 0.25). shorter: 긴 수가 크다(0.3 < 0.45)
        s = w * 1000 + a * 100;
        l = w * 1000 + b * 100 + c * 10;
      }
      const sText = decText(s);
      const lText = trap === 'zero' ? `${sText}0` : decText(l);
      const longLeft = rng() < 0.5;
      return longLeft ? { trap, L: lText, R: sText, lm: l, rm: s, longSide: 'left' } : { trap, L: sText, R: lText, lm: s, rm: l, longSide: 'right' };
    },
    grade(p, r) {
      const want = p.lm > p.rm ? 'left' : p.lm < p.rm ? 'right' : 'same';
      const got = r?.choice;
      const tags = [];
      if (got != null && got !== want && got !== 'same') tags.push(got === p.longSide ? 'longer-is-larger' : 'shorter-is-larger');
      return { correct: got === want, tags };
    },
  },

  // ---- dm-tenths 그림: 10칸 막대를 보고 소수로(수직선에 놓기와 다른 꼴). 1보다 크면 막대 둘 ----
  'dec-bar-read': {
    unit: null,
    view: 'picdec',
    eta: 0.03,
    cards: [],
    make(rng) {
      let k;
      do k = rng() < 0.5 ? randInt(rng, 1, 9) : randInt(rng, 11, 19);
      while (k === 10);
      const figs = k > 10 ? [bar(ones(10), [...Array(10).keys()]), bar(ones(10), [...Array(k - 10).keys()])] : [bar(ones(10), [...Array(k).keys()])];
      return { k, figs };
    },
    grade(p, r) {
      const got = readDec(r?.text);
      const correct = got === p.k * 100;
      const tags = [];
      if (!correct && got != null) {
        if (got === p.k * 1000) tags.push('drop-denominator'); // 칸 수 4를 그대로
        if (p.k > 10 && got === (p.k - 10) * 100) tags.push('ignore-whole');
        if (got === p.k * 10) tags.push('fraction-to-decimal-zero-count'); // 0.04
        if (Math.abs(got - p.k * 100) === 100) tags.push('count-cells');
      }
      return { correct, tags };
    },
  },

  // ---- dm-tenths 까닭: 1.3을 1/3이라 한 친구(0.4 → 1/4와 다른 꼴) ----
  'why-tenths-mixed': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const w = randInt(rng, 1, 3);
      const t = randInt(rng, w + 1, 9);
      return {
        w,
        t,
        k: 10 * w + t,
        x: decText(w * 1000 + t * 100),
        answers: ANS3(rng),
        reasons: shuffle(rng, ['ok', 'decimal-digits-to-fraction', 'reciprocal-decimal', 'vague']),
      };
    },
    grade(p, r) {
      return gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'decimal-digits-to-fraction' } });
    },
  },

  // ---- dm-tenfold 까닭: 4.2의 1/10을 4.02라 한 친구(끝에 0 붙이기와 다른 꼴) ----
  'why-tenth-part': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const w = randInt(rng, 1, 9);
      const t = randInt(rng, 1, 9);
      const s = w * 1000 + t * 100;
      return {
        x: decText(s),
        claim: decText(w * 1000 + t * 10),
        ans: decText(s / 10),
        answers: ANS3(rng),
        reasons: shuffle(rng, ['ok', 'separate-whole-and-decimal-parts', 'wrong-direction', 'pseudo']),
      };
    },
    grade(p, r) {
      return gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'separate-whole-and-decimal-parts' } });
    },
  },

  // ---- dm-compare 까닭: 0.60 > 0.6이라 한 친구(끝의 0) ----
  'why-dec-zero': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const w = rng() < 0.6 ? 0 : randInt(rng, 1, 3);
      const m = w * 1000 + randInt(rng, 1, 9) * 100;
      const short = decText(m);
      return {
        short,
        long: `${short}0`,
        n: m / 10, // 0.01의 개수
        answers: ANS3(rng),
        reasons: shuffle(rng, ['ok', 'longer-is-larger', 'need-same-length', 'times-ten-append-zero']),
      };
    },
    grade(p, r) {
      return gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'longer-is-larger' } });
    },
  },

  // ---- da-addsub 절차: □ + 0.4 = 0.75(빈칸, 덧셈 식에서 뺄셈) ----
  'dec-missing-in': {
    unit: null,
    view: 'decin',
    eta: 0.03,
    cards: [],
    make(rng) {
      for (;;) {
        const y = randInt(rng, 0, 3) * 1000 + randInt(rng, 1, 9) * 100; // 소수 한 자리
        let bc;
        do bc = randInt(rng, 11, 99);
        while (bc % 10 === 0);
        const z = randInt(rng, 0, 4) * 1000 + bc * 10; // 소수 두 자리
        const m = z - y;
        if (m <= 0) continue;
        // 끝자리 맞추기: 두 수의 숫자를 자연수처럼 놓고 빼고, 두 자리로 소수점을 찍는다
        const trap = (z / 10 - y / 100) * 10;
        if (trap <= 0 || trap === m) continue;
        return { y: decText(y), z: decText(z), ym: y, zm: z, m, trap };
      }
    },
    grade(p, r) {
      const got = readDec(r?.text);
      const correct = got === p.m;
      const tags = [];
      if (!correct && got === p.trap) tags.push('add-right-aligned');
      if (!correct && got === p.zm + p.ym) tags.push('add-instead');
      return { correct, tags };
    },
  },

  // ---- da-addsub 그림: 격자에 0.65 − 0.3만큼 칠하기(덧셈과 다른 꼴) ----
  'dec-grid-sub': {
    unit: null,
    view: 'grid100',
    eta: 0.02,
    cards: [],
    make(rng) {
      let a;
      let bc;
      do {
        bc = randInt(rng, 21, 99);
        a = randInt(rng, 1, 8);
      } while (bc % 10 === 0 || 10 * a >= bc || bc - a === bc - 10 * a);
      return { a, bc, x: decText(bc * 10), y: decText(a * 100), c: bc - 10 * a, trap: bc - a };
    },
    grade(p, r) {
      const k = r?.count;
      const correct = k === p.c;
      const tags = [];
      if (!correct && k === p.trap) tags.push('add-right-aligned');
      if (!correct && k === p.bc) tags.push('one-addend');
      return { correct, tags };
    },
  },

  // ---- fc-common-den 절차: 통분한 것 고르기(직접 쓰기와 다른 꼴). 보기마다 틀린 생각 하나 ----
  'common-den-pick': {
    unit: null,
    view: 'pairpick',
    eta: 0.25,
    cards: [],
    make(rng) {
      for (;;) {
        const b = randInt(rng, 2, 9);
        const d = randInt(rng, 2, 9);
        const a = randInt(rng, 1, b - 1);
        const c = randInt(rng, 1, d - 1);
        if (b === d || !lowest(a, b) || !lowest(c, d)) continue;
        const L = lcm(b, d);
        // 분모가 L이 되면 "분모가 다른" 보기(2배씩)가 맞는 보기와 한쪽이 겹친다
        if (L > 24 || L === b || L === d || 2 * b === L || 2 * d === L) continue;
        const options = [
          { key: 'ok', n1: (a * L) / b, d1: L, n2: (c * L) / d, d2: L },
          { key: 'den-only', n1: a, d1: L, n2: c, d2: L },
          { key: 'additive', n1: a + L - b, d1: L, n2: c + L - d, d2: L },
          { key: 'not-common', n1: 2 * a, d1: 2 * b, n2: 2 * c, d2: 2 * d },
        ];
        const keys = new Set(options.map((o) => `${o.n1}/${o.d1},${o.n2}/${o.d2}`));
        if (keys.size < 4 || options.some((o) => o.n1 >= o.d1 || o.n2 >= o.d2)) continue;
        return { a, b, c, d, L, options: shuffle(rng, options) };
      }
    },
    grade(p, r) {
      const o = p.options[r?.choice];
      return { correct: o?.key === 'ok', tags: o && o.key !== 'ok' ? [o.key] : [] };
    },
  },

  // ---- fa-mixed-sub 까닭: 분수끼리 거꾸로 뺀 친구의 답(어떻게 바꿀지 고르기와 다른 꼴) ----
  'why-borrow-friend': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const d = pickOne(rng, [5, 6, 7, 8]);
      const a = randInt(rng, 1, d - 3);
      const b = randInt(rng, a + 1, d - 1);
      const w1 = randInt(rng, 4, 6);
      const w2 = randInt(rng, 1, w1 - 2);
      const ans = sub(mixed(w1, a, d), mixed(w2, b, d));
      return {
        w1,
        a,
        w2,
        b,
        d,
        fw: w1 - w2,
        fn: b - a,
        aw: Math.floor(ans.n / ans.d),
        an: (ans.n % ans.d) * (d / ans.d),
        answers: ANS3(rng),
        reasons: shuffle(rng, ['ok', 'swap-sub', 'borrow-10', 'pseudo']),
      };
    },
    grade(p, r) {
      return gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'swap-sub' } });
    },
  },

  // ---- fa-unlike 까닭: 분자끼리·분모끼리 뺀 친구(덧셈과 다른 꼴) ----
  'why-unlike-sub': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      for (;;) {
        const b = randInt(rng, 4, 8);
        const d = randInt(rng, 2, b - 2);
        const a = randInt(rng, 2, b - 1);
        const c = randInt(rng, 1, Math.min(a - 1, d - 1));
        if (!lowest(a, b) || !lowest(c, d) || a * d <= c * b || lcm(b, d) > 12) continue;
        const L = lcm(b, d);
        const S = (a * L) / b - (c * L) / d;
        if (same(frac(a - c, b - d), frac(S, L))) continue; // 친구의 답이 우연히 맞으면 안 된다
        return { a, b, c, d, L, S, s1: a - c, d1: b - d, answers: ANS3(rng), reasons: shuffle(rng, ['ok', 'add-denoms', 'pseudo', 'vague']) };
      }
    },
    grade(p, r) {
      return gradeTwoTier(p, r, { right: 'wrong', wrongTags: { right: 'add-denoms' } });
    },
  },

  // ---- fm-equal-parts 그림: 친구의 "1/n이에요"가 맞는지(모두 고르기와 다른 꼴). 크기가 다른 조각이면 틀리고, 모양만 다르면 맞다 ----
  'equal-parts-friend': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const n = pickOne(rng, [2, 3, 4]);
      const kind = rng() < 0.5 ? 'unequal' : 'diff';
      const base = pickOne(rng, EQUAL_FIGS[n][kind]);
      // 크기가 다른 조각 그림이라도 칠한 조각이 마침 1/n이면 친구 말이 맞아 버린다. 넓이가 1/n이 아닌 조각을 칠한다
      const shadeAt = kind === 'unequal' ? pickOne(rng, [...Array(n).keys()].filter((i) => !same(areaOf(base, i), frac(1, n)))) : 0;
      const fig = { ...base, shade: [shadeAt] };
      return {
        n,
        kind,
        fig,
        answers: ANS3(rng),
        reasons: shuffle(rng, ['size-differs', 'size-same', 'unequal-parts-count', 'same-shape-required']),
      };
    },
    grade(p, r) {
      const good = p.kind === 'unequal' ? 'size-differs' : 'size-same';
      const g = p.kind === 'unequal'
        ? gradeTwoTier(p, r, { right: 'wrong', good: [good], wrongTags: { right: 'unequal-parts-count' } })
        : gradeTwoTier(p, r, { right: 'right', good: [good], wrongTags: { wrong: 'same-shape-required' } });
      // 맞는 까닭 둘은 상황에 따라 하나만 맞다. 다른 하나를 고른 것은 틀린 생각 이름이 아니므로 표시에서 뺀다
      return { ...g, tags: g.tags.filter((t) => t !== 'size-differs' && t !== 'size-same') };
    },
  },

  // ---- fm-part-to-whole 낯선 꼴: 블록 N개가 전체의 a/b일 때 전체(1과 몇 분의 몇과 다른 꼴) ----
  'part-whole-find': {
    unit: null,
    view: 'numberin',
    eta: 0.03,
    cards: [],
    make(rng) {
      let a;
      let b;
      let u;
      do {
        b = randInt(rng, 3, 6);
        a = randInt(rng, 2, b - 1);
        u = randInt(rng, 2, 5);
      } while (!lowest(a, b) || a === u);
      return { a, b, u, N: a * u, x: b * u };
    },
    grade(p, r) {
      const got = r?.x;
      const correct = got === p.x;
      const tags = [];
      if (!correct && got != null) {
        if (got === p.N) tags.push('part-as-whole');
        if (got === p.u) tags.push('stop-at-unit');
        if (got * p.b === p.N * p.a) tags.push('find-whole-from-part'); // 주어진 블록의 a/b
      }
      return { correct, tags };
    },
  },

  // ---- fc-unit-frac 까닭: "항상·가끔·절대"(두 수 견주기와 다른 꼴) ----
  'why-unitfrac-always': {
    unit: null,
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      return {
        variant: rng() < 0.5 ? 'smaller' : 'larger',
        answers: shuffle(rng, ['always', 'sometimes', 'never']),
        reasons: shuffle(rng, ['ok', 'count-pieces', 'same-numerator', 'one-example']),
      };
    },
    grade(p, r) {
      return p.variant === 'smaller'
        ? gradeTwoTier(p, r, { right: 'always', wrongTags: { never: 'larger-denominator-larger', sometimes: 'one-example' } })
        : gradeTwoTier(p, r, { right: 'never', wrongTags: { always: 'larger-denominator-larger', sometimes: 'one-example' } });
    },
  },
};
