// 탐색 판의 문항 틀(생성기). 같은 목적의 새 문항을 수를 바꿔 끝없이 만든다.
// 근거: 4학년 2학기 분수 단원의 목표 카드(사다리 계단과 도달 확인, 카드 번호 T42-1-…), 설계 문서 17.2·17.3절.
// 화면 글은 src/content/explore.json에 있다. 여기에는 수와 정답, 채점, 틀린 생각 표시만 둔다.
// 채점 결과(correct, tags)는 기록에만 쓰고 아이에게 보이지 않는다(17.2절: 탐색 판은 채점하지 않는다).
import { add, cmp, eq, frac, gcd, mixed, sub, valueOf } from './frac.js';
import { randInt } from './rng.js';

const pickOne = (rng, list) => list[Math.floor(rng() * list.length)];
function shuffle(rng, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const same = (v, w) => !!(v && w && eq(v, w));

/**
 * 두 단 문항에서 답은 틀리고 까닭은 맞으면(잘못 누름이나 보기를 잘못 읽었을 수 있다) 약한 증거로 표시한다.
 * 2026-12-01 첫 기록에서 받아내림의 까닭은 맞게 고르고 답은 엉뚱한 보기를 고른 일이 있었다.
 */
function conflict(result, answerWrong, reasonRight) {
  if (answerWrong && reasonRight) return { ...result, tags: [...result.tags, 'answer-reason-conflict'], weak: true };
  return result;
}
const lcm = (a, b) => (a * b) / gcd(a, b);
/** 기약분수인가(분모가 다른 분수 문항에는 2/4 같은 분수를 내지 않는다) */
const lowest = (a, b) => gcd(a, b) === 1;
/** 분모 b와 서로소인 분자 하나 */
function coprime(rng, b) {
  let a;
  do a = randInt(rng, 1, b - 1);
  while (!lowest(a, b));
  return a;
}

/** 아이가 적은 분수 칸들. 한 칸이라도 비면 null */
function readFrac(r) {
  if (!r) return null;
  return valueOf({ w: r.w ?? 0, n: r.n, d: r.d });
}

/** 대분수 꼴인가(자연수 부분 1 이상, 분자가 분모보다 작음) */
const isMixedForm = (r) => r && r.w >= 1 && r.n >= 1 && r.n < r.d;

/**
 * 틀마다:
 *   unit: 재는 단위(model.js), view: 화면 꼴, eta: 몰라도 맞힐 확률, cards: 근거 목표 카드
 *   make(rng) → params, grade(params, response) → { correct, tags }
 *   why(params) → "왜 그런지 볼래요?"의 그림 설명 { count, d } (조각 그림)
 */
export const GENS = {
  // 쉬운 시작과 쉬어 가기. 지도에 칠하지 않는다. (목표 카드 T42-1-L03 사다리 1)
  pairsum: {
    unit: null,
    view: 'pairsum',
    eta: 0,
    cards: ['T42-1-L03'],
    make(rng) {
      const [a, b, c] = shuffle(rng, [2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 3);
      return { a, b, c, ab: a + b, bc: b + c, ac: a + c };
    },
    grade(p, r) {
      const ok = r && r.a === p.a && r.b === p.b && r.c === p.c;
      const tags = [];
      if (!ok && r && r.a + r.b === p.ab && r.b + r.c === p.bc) tags.push('one-condition-missed');
      return { correct: !!ok, tags };
    },
  },

  // U1 분수만큼(4수01-09) 그림: 수직선에 a/d 놓기 (T42-1-C1 사다리)
  'nl-place': {
    unit: 'U1',
    view: 'numberline',
    eta: 0.04,
    cards: ['T42-1-C1'],
    make(rng) {
      const d = pickOne(rng, [3, 4, 5, 6]);
      let a = randInt(rng, 2, 2 * d - 1);
      if (a === d) a += 1;
      return { a, d, max: 2 };
    },
    grade(p, r) {
      const t = r?.tick;
      const correct = t === p.a;
      const tags = [];
      if (!correct && t != null && Math.abs(t - p.a) === 1) tags.push('count-ticks');
      if (!correct && t != null && t === p.d) tags.push('stop-at-one');
      return { correct, tags };
    },
    why: (p) => ({ count: p.a, d: p.d }),
  },
  // U1: 막대에 a/d 만큼 색칠하기(1보다 큰 분수)
  'bar-shade': {
    unit: 'U1',
    view: 'bars',
    eta: 0.03,
    cards: ['T42-1-C1'],
    make(rng) {
      const d = pickOne(rng, [3, 4, 5, 6]);
      const a = randInt(rng, d + 1, 2 * d - 1);
      return { a, d, bars: 2 };
    },
    grade(p, r) {
      const k = r?.count;
      const correct = k === p.a;
      const tags = [];
      if (!correct && k === p.a - p.d) tags.push('ignore-whole');
      if (!correct && k === p.d) tags.push('stop-at-one');
      return { correct, tags };
    },
    why: (p) => ({ count: p.a, d: p.d }),
  },

  // U2 가분수와 대분수(4수01-10) 그림: w와 r/d 만큼 색칠
  'bar-mixed': {
    unit: 'U2',
    view: 'bars',
    eta: 0.03,
    cards: ['T42-1-C2'],
    make(rng) {
      const d = pickOne(rng, [3, 4, 5, 6]);
      return { w: randInt(rng, 1, 2), r: randInt(rng, 1, d - 1), d, bars: 3 };
    },
    grade(p, r) {
      const k = r?.count;
      const correct = k === p.w * p.d + p.r;
      const tags = [];
      if (!correct && k === p.w + p.r) tags.push('whole-as-piece');
      if (!correct && k === p.r) tags.push('ignore-whole');
      return { correct, tags };
    },
    why: (p) => ({ count: p.w * p.d + p.r, d: p.d }),
  },
  // U2: 색칠한 그림을 보고 대분수 고르기
  'bar-read': {
    unit: 'U2',
    view: 'choice',
    eta: 0.25,
    cards: ['T42-1-C2'],
    make(rng) {
      const d = pickOne(rng, [4, 5, 6]);
      const w = randInt(rng, 1, 2);
      let r;
      do r = randInt(rng, 1, d - 1);
      while (r * 2 === d || r === w); // 보기끼리 겹치지 않게(색칠한 칸과 안 한 칸이 같거나, 자리를 바꿔도 같으면 겹친다)
      const bars = w + 1;
      const options = shuffle(rng, [
        { key: 'ok', w, n: r, d },
        { key: 'den-all-pieces', w, n: r, d: bars * d },
        { key: 'count-unshaded', w, n: d - r, d },
        { key: 'swap', w: r, n: w, d },
      ]);
      return { w, r, d, bars, shaded: w * d + r, options };
    },
    grade(p, r) {
      const o = p.options[r?.choice];
      return { correct: o?.key === 'ok', tags: o && o.key !== 'ok' ? [o.key] : [] };
    },
    why: (p) => ({ count: p.shaded, d: p.d }),
  },

  // U3 가분수와 대분수 절차: 가분수 → 대분수
  'to-mixed': {
    unit: 'U3',
    view: 'fracin',
    eta: 0.03,
    cards: ['T42-1-C2'],
    make(rng) {
      const d = pickOne(rng, [3, 4, 5, 6, 7, 8]);
      let n = randInt(rng, d + 1, 3 * d - 1);
      if (n % d === 0) n += 1;
      return { n, d, form: 'mixed' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const want = frac(p.n, p.d);
      const tags = [];
      if (same(v, want) && !isMixedForm(r)) tags.push('not-mixed');
      const correct = same(v, want) && isMixedForm(r);
      if (!correct && r && r.w === Math.floor(p.n / p.d) && r.n !== p.n % p.d) tags.push('remainder');
      return { correct, tags };
    },
    why: (p) => ({ count: p.n, d: p.d }),
  },
  // U3: 대분수 → 가분수
  'to-improper': {
    unit: 'U3',
    view: 'fracin',
    eta: 0.03,
    cards: ['T42-1-C2'],
    make(rng) {
      const d = pickOne(rng, [3, 4, 5, 6, 7, 8]);
      return { w: randInt(rng, 1, 3), r: randInt(rng, 1, d - 1), d, form: 'improper' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const correct = same(v, mixed(p.w, p.r, p.d)) && !(r?.w >= 1);
      const tags = [];
      if (!correct && r?.n === p.w + p.r) tags.push('add-whole');
      if (!correct && r?.n === p.w * p.d) tags.push('forgot-part');
      return { correct, tags };
    },
    why: (p) => ({ count: p.w * p.d + p.r, d: p.d }),
  },

  // U4 크기 비교(4수01-11): 대분수와 가분수. 분자만 견주면 늘 가분수가 커 보이게 만든다.
  'cmp-mi': {
    unit: 'U4',
    view: 'choice3',
    eta: 0.33,
    cards: ['T42-1-S1'],
    make(rng) {
      const d = pickOne(rng, [5, 6, 7, 8, 9]);
      const w = randInt(rng, 1, 3);
      const r = randInt(rng, 1, d - 2);
      const total = w * d + r;
      const n = total + pickOne(rng, [-2, -1, 1, 2]);
      return { w, r, d, n, side: rng() < 0.5 ? 'mixed-left' : 'mixed-right' };
    },
    grade(p, r) {
      const c = cmp(mixed(p.w, p.r, p.d), frac(p.n, p.d)); // 대분수 쪽이 크면 1
      const leftIsMixed = p.side === 'mixed-left';
      const want = c === 0 ? 'same' : (c > 0) === leftIsMixed ? 'left' : 'right';
      const got = r?.choice;
      const tags = [];
      const improperSide = leftIsMixed ? 'right' : 'left';
      if (got !== want && got === improperSide) tags.push('compare-numerators');
      return { correct: got === want, tags };
    },
    why: (p) => ({ count: p.w * p.d + p.r, d: p.d }),
  },
  // U4: 두 대분수. 자연수 부분은 크고 분자는 작은 쪽이 더 크다.
  'cmp-mm': {
    unit: 'U4',
    view: 'choice3',
    eta: 0.33,
    cards: ['T42-1-S1'],
    make(rng) {
      const d = pickOne(rng, [6, 7, 8, 9]);
      const w1 = randInt(rng, 2, 4);
      const r1 = randInt(rng, 1, d - 3);
      const r2 = randInt(rng, r1 + 2, d - 1);
      return { w1, r1, w2: w1 - 1, r2, d, bigLeft: rng() < 0.5 };
    },
    grade(p, r) {
      const want = p.bigLeft ? 'left' : 'right';
      const got = r?.choice;
      const tags = got && got !== want && got !== 'same' ? ['fraction-part-first'] : [];
      return { correct: got === want, tags };
    },
  },

  // U5 같은 분모 덧셈의 그림: 수직선에 합 놓기. 분모끼리 더한 답도 수직선 위 칸에 오게 a+b를 짝수로 한다.
  'nl-add': {
    unit: 'U5',
    view: 'numberline',
    eta: 0.04,
    cards: ['T42-1-C1'],
    make(rng) {
      const d = pickOne(rng, [5, 6, 8]);
      let a;
      let b;
      do {
        a = randInt(rng, 1, d - 1);
        b = randInt(rng, 1, d - 1);
      } while ((a + b) % 2 !== 0 || a === b || a + b === d); // 분모끼리 더한 답도 칸에 오게, 답이 자연수가 되지 않게
      return { a, b, d, max: 2, op: '+' };
    },
    grade(p, r) {
      const t = r?.tick;
      const correct = t === p.a + p.b;
      const tags = [];
      if (!correct && t === (p.a + p.b) / 2) tags.push('add-denoms');
      if (!correct && (t === p.a || t === p.b)) tags.push('one-addend');
      if (!correct && t != null && Math.abs(t - (p.a + p.b)) === 1) tags.push('count-ticks');
      return { correct, tags };
    },
    why: (p) => ({ count: p.a + p.b, d: p.d }),
  },
  'nl-sub': {
    unit: 'U5',
    view: 'numberline',
    eta: 0.04,
    cards: ['T42-1-C1'],
    make(rng) {
      const d = pickOne(rng, [4, 5, 6, 8]);
      const a = randInt(rng, d + 1, 2 * d - 1);
      let b;
      do b = randInt(rng, 2, d - 1);
      while ((a - b) % d === 0); // 답이 자연수가 되지 않게
      return { a, b, d, max: 2, op: '-' };
    },
    grade(p, r) {
      const t = r?.tick;
      const correct = t === p.a - p.b;
      const tags = [];
      if (!correct && t != null && Math.abs(t - (p.a - p.b)) === 1) tags.push('count-ticks');
      if (!correct && t === p.a + p.b) tags.push('wrong-direction');
      return { correct, tags };
    },
    why: (p) => ({ count: p.a - p.b, d: p.d }),
  },

  // U6 같은 분모 덧셈의 까닭: 두 단 문항(답 + 까닭). "맞는 답, 틀린 까닭"을 따로 적는다(16.8절).
  'why-denoms': {
    unit: 'U6',
    view: 'twotier',
    eta: 0.08,
    cards: ['T42-1-C1'],
    make(rng) {
      const d = pickOne(rng, [5, 7, 8, 9]);
      const a = randInt(rng, 1, d - 3);
      const b = randInt(rng, 1, d - 1 - a);
      return {
        a,
        b,
        d,
        s: a + b,
        dd: 2 * d,
        answers: shuffle(rng, ['gap', 'eul', 'both', 'unknown']),
        reasons: shuffle(rng, ['ok', 'add-denoms', 'bigger-den', 'pseudo']),
      };
    },
    grade(p, r) {
      const ans = p.answers[r?.answer];
      const why = p.reasons[r?.reason];
      const tags = [];
      if (ans === 'gap' || ans === 'both') tags.push('add-denoms');
      if (ans === 'eul' && why !== 'ok') tags.push('right-answer-wrong-reason');
      if (why && why !== 'ok') tags.push(why);
      return conflict({ correct: ans === 'eul' && why === 'ok', tags: [...new Set(tags)] }, ans !== 'eul', why === 'ok');
    },
    why: (p) => ({ count: p.a + p.b, d: p.d }),
  },
  // U6: 같은 수를 두 번 더했는데 그대로라는 답
  'why-same': {
    unit: 'U6',
    view: 'twotier',
    eta: 0.08,
    cards: ['T42-1-C1'],
    make(rng) {
      const d = pickOne(rng, [5, 7, 9]);
      const a = randInt(rng, 1, Math.floor((d - 1) / 2));
      return {
        a,
        d,
        a2: 2 * a,
        dd: 2 * d,
        answers: shuffle(rng, ['wrong', 'right', 'unknown']),
        reasons: shuffle(rng, ['ok', 'add-denoms', 'reduce-justifies', 'bigger-den']),
      };
    },
    grade(p, r) {
      const ans = p.answers[r?.answer];
      const why = p.reasons[r?.reason];
      const tags = [];
      if (ans === 'right') tags.push('add-denoms');
      if (ans === 'wrong' && why !== 'ok') tags.push('right-answer-wrong-reason');
      if (why && why !== 'ok') tags.push(why);
      return conflict({ correct: ans === 'wrong' && why === 'ok', tags: [...new Set(tags)] }, ans !== 'wrong', why === 'ok');
    },
    why: (p) => ({ count: 2 * p.a, d: p.d }),
  },

  // U7 같은 분모 덧셈·뺄셈 절차
  'add-in': {
    unit: 'U7',
    view: 'fracin',
    eta: 0.03,
    cards: ['T42-1-C1'],
    make(rng) {
      const d = pickOne(rng, [5, 6, 7, 8, 9]);
      const a = randInt(rng, 1, d - 1);
      const b = randInt(rng, 1, d - 1);
      return { a, b, d, form: 'any', op: '+' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const correct = same(v, frac(p.a + p.b, p.d));
      const tags = [];
      if (!correct && same(v, frac(p.a + p.b, 2 * p.d))) tags.push('add-denoms');
      return { correct, tags };
    },
    why: (p) => ({ count: p.a + p.b, d: p.d }),
  },
  'sub-in': {
    unit: 'U7',
    view: 'fracin',
    eta: 0.03,
    cards: ['T42-1-C1'],
    make(rng) {
      const d = pickOne(rng, [5, 6, 7, 8, 9]);
      const a = randInt(rng, 3, d - 1);
      const b = randInt(rng, 1, a - 1);
      return { a, b, d, form: 'any', op: '-' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const correct = same(v, frac(p.a - p.b, p.d));
      const tags = [];
      if (!correct && r && r.d === 0) tags.push('sub-denoms');
      return { correct, tags };
    },
    why: (p) => ({ count: p.a - p.b, d: p.d }),
  },

  // U8 대분수 덧셈: 분수끼리 더하면 1이 넘는다(1을 묶기, 열쇠 생각 K02)
  'madd-in': {
    unit: 'U8',
    view: 'fracin',
    eta: 0.03,
    cards: ['T42-1-C3', 'T42-1-S1'],
    make(rng) {
      const d = pickOne(rng, [5, 6, 7, 8, 9]);
      const a = randInt(rng, 2, d - 1);
      const b = randInt(rng, d - a + 1, d - 1);
      return { w1: randInt(rng, 1, 4), a, w2: randInt(rng, 1, 3), b, d, form: 'any', op: '+' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const want = add(mixed(p.w1, p.a, p.d), mixed(p.w2, p.b, p.d));
      const correct = same(v, want);
      const tags = [];
      if (correct && r && r.n >= r.d) tags.push('not-normalized');
      if (!correct && same(v, sub(want, frac(1)))) tags.push('lost-carry');
      return { correct, tags };
    },
    why: (p) => ({ count: p.a + p.b, d: p.d }),
  },
  // U9 대분수 뺄셈: 분수끼리 뺄 수 없어 1을 쪼갠다
  'msub-in': {
    unit: 'U9',
    view: 'fracin',
    eta: 0.03,
    cards: ['T42-1-C3', 'T42-1-L01'],
    make(rng) {
      const d = pickOne(rng, [5, 6, 7, 8, 9]);
      const a = randInt(rng, 1, d - 2);
      const b = randInt(rng, a + 1, d - 1);
      const w2 = randInt(rng, 1, 3);
      return { w1: w2 + randInt(rng, 2, 3), a, w2, b, d, form: 'any', op: '-' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const want = sub(mixed(p.w1, p.a, p.d), mixed(p.w2, p.b, p.d));
      const correct = same(v, want);
      const tags = [];
      if (!correct && same(v, mixed(p.w1 - p.w2, p.b - p.a, p.d))) tags.push('swap-sub');
      if (!correct && same(v, add(want, frac(1)))) tags.push('forgot-decrement');
      if (!correct && p.a + 10 - p.b < p.d && same(v, mixed(p.w1 - 1 - p.w2, p.a + 10 - p.b, p.d))) tags.push('borrow-10');
      return { correct, tags };
    },
    why: (p) => ({ count: p.a + p.d, d: p.d }),
  },
  // U9: 자연수에서 대분수 빼기
  'nsub-in': {
    unit: 'U9',
    view: 'fracin',
    eta: 0.03,
    cards: ['T42-1-C3'],
    make(rng) {
      const d = pickOne(rng, [4, 5, 6, 7, 8]);
      const w = randInt(rng, 1, 3);
      return { W: w + randInt(rng, 1, 3), w, b: randInt(rng, 1, d - 1), d, form: 'any', op: '-' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const want = sub(frac(p.W), mixed(p.w, p.b, p.d));
      const correct = same(v, want);
      const tags = [];
      if (!correct && same(v, mixed(p.W - p.w, p.b, p.d))) tags.push('append-fraction');
      if (!correct && same(v, add(want, frac(1)))) tags.push('forgot-decrement');
      return { correct, tags };
    },
    why: (p) => ({ count: p.d, d: p.d }),
  },

  // U10 대분수 뺄셈의 까닭: 어떻게 바꾸는지 + 왜
  'why-borrow': {
    unit: 'U10',
    view: 'twotier',
    eta: 0.08,
    cards: ['T42-1-C3', 'T42-1-L01'],
    make(rng) {
      const d = pickOne(rng, [5, 6, 7, 8]);
      const a = randInt(rng, 1, d - 3);
      const b = randInt(rng, a + 1, d - 1);
      const w1 = randInt(rng, 3, 5);
      const w2 = randInt(rng, 1, w1 - 2);
      const options = [
        { key: 'ok', w: w1 - 1, n: a + d, d },
        { key: 'borrow-10', w: w1 - 1, n: a + 10, d },
        { key: 'forgot-decrement', w: w1, n: a + d, d },
        { key: 'swap-sub', w: w1 - w2, n: b - a, d },
      ];
      return { w1, a, w2, b, d, options: shuffle(rng, options), reasons: shuffle(rng, ['ok', 'borrow-10', 'vague', 'pseudo']) };
    },
    grade(p, r) {
      const o = p.options[r?.answer];
      const why = p.reasons[r?.reason];
      const tags = [];
      if (o && o.key !== 'ok') tags.push(o.key);
      if (o?.key === 'ok' && why !== 'ok') tags.push('right-answer-wrong-reason');
      if (why && why !== 'ok') tags.push(why);
      return conflict({ correct: o?.key === 'ok' && why === 'ok', tags: [...new Set(tags)] }, !!o && o.key !== 'ok', why === 'ok');
    },
    why: (p) => ({ count: p.a + p.d, d: p.d }),
  },

  // U11 경우를 목록으로(열쇠 생각 K15): 카드 세 장으로 만들 수 있는 대분수 모두
  'cards-mixed': {
    unit: 'U11',
    view: 'cards',
    eta: 0.02,
    cards: ['T42-1-S4'],
    make(rng) {
      let digits;
      let ans;
      do {
        digits = shuffle(rng, [2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 3);
        ans = allMixed(digits);
      } while (ans.length < 2);
      return { digits, slots: 3, answer: ans };
    },
    grade(p, r) {
      return gradeList(p.answer, r?.list ?? [], (x) => x[1] < x[2]);
    },
  },
  // U11: 카드 넷 가운데 두 장으로 만들 수 있는 진분수 모두
  'cards-proper': {
    unit: 'U11',
    view: 'cards',
    eta: 0.02,
    cards: ['T42-1-S4'],
    make(rng) {
      const digits = shuffle(rng, [2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4);
      const answer = [];
      for (const n of digits) for (const d of digits) if (n < d) answer.push([0, n, d]);
      return { digits, slots: 2, answer: sortTriples(answer) };
    },
    grade(p, r) {
      return gradeList(p.answer, r?.list ?? [], (x) => x[1] < x[2]);
    },
  },

  // U12 경계와 숨은 조건(열쇠 생각 K20): □에 들어갈 수 있는 수 모두 (T42-1-S1 사다리)
  'bound-mixed': {
    unit: 'U12',
    view: 'chips',
    eta: 0.03,
    cards: ['T42-1-S1'],
    make(rng) {
      const d = pickOne(rng, [7, 8, 9, 10]);
      const w = randInt(rng, 1, 3);
      const w2 = randInt(rng, 1, 3);
      const b = randInt(rng, 2, d - 2);
      let k;
      do k = randInt(rng, 2, d - 3); // 같아지는 경계
      while ((k + b) % d === 0); // 오른쪽 대분수의 분자가 0이 되지 않게
      const total = w * d + k + w2 * d + b;
      const W = Math.floor(total / d);
      const c = total % d;
      const answer = [];
      for (let x = k + 1; x < d; x++) answer.push(x);
      return { w, d, w2, b, W, c, k, upto: d + 1, answer, hidden: true };
    },
    grade(p, r) {
      return gradeChips(p, r?.picked ?? []);
    },
  },
  // U12: 가분수의 분자인 □(숨은 조건이 없다)
  'bound-improper': {
    unit: 'U12',
    view: 'chips',
    eta: 0.03,
    cards: ['T42-1-S1'],
    make(rng) {
      const d = pickOne(rng, [5, 6, 7, 8]);
      const b = randInt(rng, 2, 5);
      const c = b + randInt(rng, 4, 7); // □/d + b/d < c/d
      const answer = [];
      for (let x = 1; x < c - b; x++) answer.push(x);
      return { d, b, c, k: c - b, upto: c - b + 2, answer };
    },
    grade(p, r) {
      return gradeChips(p, r?.picked ?? []);
    },
  },
};

// ---- 위 칸(2026-12-01 더함): 5학년 크기가 같은 분수·약분·통분, 분모가 다른 분수 ----
Object.assign(GENS, {
  // U13 크기가 같은 분수의 그림: 위 막대(색칠됨)와 같은 양을 더 잘게 나눈 아래 막대에 색칠
  'equiv-shade': {
    unit: 'U13',
    view: 'equivbars',
    eta: 0.03,
    cards: [],
    make(rng) {
      const b = pickOne(rng, [2, 3, 4]);
      const k = pickOne(rng, b === 4 ? [2, 3] : [2, 3, 4]);
      return { a: randInt(rng, 1, b - 1), b, k, D: k * b };
    },
    grade(p, r) {
      const n = r?.count;
      const correct = n === p.k * p.a;
      const tags = [];
      if (!correct && n === p.a) tags.push('same-count');
      if (!correct && n === p.a + (p.D - p.b)) tags.push('additive');
      return { correct, tags };
    },
    why: (p) => ({ count: p.k * p.a, d: p.D }),
  },
  // U13: 더 잘게 나눈 수직선에서 같은 자리 찾기
  'equiv-nl': {
    unit: 'U13',
    view: 'numberline',
    eta: 0.04,
    cards: [],
    make(rng) {
      const b = pickOne(rng, [2, 3, 4, 5]);
      const k = pickOne(rng, b >= 4 ? [2, 3] : [2, 3, 4]);
      return { a: randInt(rng, 1, b - 1), b, k, d: k * b, max: 1 };
    },
    grade(p, r) {
      const t = r?.tick;
      const correct = t === p.k * p.a;
      const tags = [];
      if (!correct && t === p.a) tags.push('same-count');
      return { correct, tags };
    },
    why: (p) => ({ count: p.k * p.a, d: p.d }),
  },
  // U14 크기가 같은 분수 만들기와 약분(절차)
  'equiv-missing': {
    unit: 'U14',
    view: 'numin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const b = pickOne(rng, [3, 4, 5, 6, 7]);
      let a = randInt(rng, 1, b - 1);
      while (gcd(a, b) !== 1) a = randInt(rng, 1, b - 1);
      const k = randInt(rng, 2, 4);
      return { a, b, k, ask: rng() < 0.5 ? 'num' : 'den', N: k * a, D: k * b };
    },
    grade(p, r) {
      const x = r?.x;
      const want = p.ask === 'num' ? p.N : p.D;
      const tags = [];
      if (x !== want && p.ask === 'num' && x === p.a + (p.D - p.b)) tags.push('additive');
      if (x !== want && p.ask === 'den' && x === p.b + (p.N - p.a)) tags.push('additive');
      return { correct: x === want, tags };
    },
    why: (p) => ({ count: p.N, d: p.D }),
  },
  reduce: {
    unit: 'U14',
    view: 'fracin',
    eta: 0.03,
    cards: [],
    make(rng) {
      const b = pickOne(rng, [3, 4, 5, 7]);
      let a = randInt(rng, 1, b - 1);
      while (gcd(a, b) !== 1) a = randInt(rng, 1, b - 1);
      const g = pickOne(rng, [2, 3, 4, 6]);
      return { n: a * g, d: b * g, a, b, form: 'improper' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const equal = same(v, frac(p.a, p.b));
      const lowest = equal && r && gcd(r.n, r.d) === 1;
      const tags = [];
      if (equal && !lowest) tags.push('not-lowest');
      return { correct: !!lowest && !(r?.w >= 1), tags };
    },
    why: (p) => ({ count: p.a, d: p.b }),
  },
  // U15 크기가 같은 분수의 까닭: 분자·분모에 같은 수를 곱하기와 더하기
  'why-equiv': {
    unit: 'U15',
    view: 'twotier',
    eta: 0.08,
    cards: [],
    make(rng) {
      const b = pickOne(rng, [3, 4, 5]);
      const a = randInt(rng, 1, b - 1);
      const k = randInt(rng, 2, 3);
      return {
        a,
        b,
        k,
        a1: a + 1,
        b1: b + 1,
        N: k * a,
        D: k * b,
        answers: shuffle(rng, ['gap', 'eul', 'both', 'unknown']),
        reasons: shuffle(rng, ['ok', 'add-same', 'bigger-den', 'pseudo']),
      };
    },
    grade(p, r) {
      const ans = p.answers[r?.answer];
      const why = p.reasons[r?.reason];
      const tags = [];
      if (ans === 'gap' || ans === 'both') tags.push('add-same');
      if (ans === 'eul' && why !== 'ok') tags.push('right-answer-wrong-reason');
      if (why && why !== 'ok') tags.push(why);
      return conflict({ correct: ans === 'eul' && why === 'ok', tags: [...new Set(tags)] }, ans !== 'eul', why === 'ok');
    },
    why: (p) => ({ count: p.N, d: p.D }),
  },
  // U16 분모가 다른 분수의 크기 비교. 분자만 견주거나 "1까지 남은 조각 수"만 견주면 틀리게 만든다.
  'cmp-unlike': {
    unit: 'U16',
    view: 'choice3',
    eta: 0.33,
    cards: [],
    make(rng) {
      let a;
      let b;
      let c;
      let d;
      const trap = rng() < 0.5 ? 'gap' : 'numerator';
      do {
        b = randInt(rng, 3, 9);
        d = randInt(rng, 3, 9);
        a = randInt(rng, 1, b - 1);
        c = randInt(rng, 1, d - 1);
      } while (!lowest(a, b) || !lowest(c, d) || b === d || a * d === c * b || (trap === 'gap' && b - a !== d - c) || (trap === 'numerator' && !(a > c && a * d < c * b)));
      return { a, b, c, d, trap };
    },
    grade(p, r) {
      const want = p.a * p.d > p.c * p.b ? 'left' : 'right';
      const got = r?.choice;
      const tags = [];
      if (got !== want && got === 'same' && p.trap === 'gap') tags.push('gap-thinking');
      if (got !== want && got === 'left' && p.trap === 'numerator') tags.push('compare-numerators');
      if (got !== want && got !== 'same' && got != null && (got === 'left' ? p.b > p.d : p.d > p.b)) tags.push('bigger-den');
      return { correct: got === want, tags };
    },
  },
  // U17 분모가 다른 분수의 덧셈·뺄셈(절차)
  'add-unlike-in': {
    unit: 'U17',
    view: 'fracin',
    eta: 0.03,
    cards: [],
    make(rng) {
      let b;
      let d;
      do {
        b = pickOne(rng, [2, 3, 4, 5, 6, 8]);
        d = pickOne(rng, [2, 3, 4, 5, 6, 8]);
      } while (b === d || lcm(b, d) > 24);
      return { a: coprime(rng, b), b, c: coprime(rng, d), d, form: 'any', op: '+' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const correct = same(v, add(frac(p.a, p.b), frac(p.c, p.d)));
      const tags = [];
      if (!correct && same(v, frac(p.a + p.c, p.b + p.d))) tags.push('add-denoms');
      return { correct, tags };
    },
    why: (p) => ({ count: (p.a * lcm(p.b, p.d)) / p.b + (p.c * lcm(p.b, p.d)) / p.d, d: lcm(p.b, p.d) }),
  },
  'sub-unlike-in': {
    unit: 'U17',
    view: 'fracin',
    eta: 0.03,
    cards: [],
    make(rng) {
      let a;
      let b;
      let c;
      let d;
      do {
        b = pickOne(rng, [2, 3, 4, 5, 6, 8]);
        d = pickOne(rng, [2, 3, 4, 5, 6, 8]);
        a = randInt(rng, 1, b - 1);
        c = randInt(rng, 1, d - 1);
      } while (!lowest(a, b) || !lowest(c, d) || b === d || lcm(b, d) > 24 || a * d <= c * b);
      return { a, b, c, d, form: 'any', op: '-' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const correct = same(v, sub(frac(p.a, p.b), frac(p.c, p.d)));
      const tags = [];
      if (!correct && r && p.a - p.c > 0 && same(v, frac(p.a - p.c, Math.abs(p.b - p.d) || 1))) tags.push('sub-denoms');
      return { correct, tags };
    },
    why: (p) => ({ count: (p.a * lcm(p.b, p.d)) / p.b - (p.c * lcm(p.b, p.d)) / p.d, d: lcm(p.b, p.d) }),
  },
  // U18 분모가 다른 덧셈의 그림: 공통분모로 나눈 수직선에 합 놓기
  'nl-add-unlike': {
    unit: 'U18',
    view: 'numberline',
    eta: 0.04,
    cards: [],
    make(rng) {
      const [b, d] = pickOne(rng, [[2, 3], [2, 5], [3, 6], [2, 6], [4, 8], [2, 4], [3, 4]]);
      const L = lcm(b, d);
      let a;
      let c;
      do {
        a = randInt(rng, 1, b - 1);
        c = randInt(rng, 1, d - 1);
      } while (!lowest(a, b) || !lowest(c, d) || ((a * L) / b + (c * L) / d) % L === 0);
      return { a, b, c, d, L, max: 2, op: '+' };
    },
    grade(p, r) {
      const t = r?.tick;
      const want = (p.a * p.L) / p.b + (p.c * p.L) / p.d;
      const tags = [];
      const naive = ((p.a + p.c) * p.L) / (p.b + p.d);
      if (t !== want && Number.isInteger(naive) && t === naive) tags.push('add-denoms');
      return { correct: t === want, tags };
    },
    why: (p) => ({ count: (p.a * p.L) / p.b + (p.c * p.L) / p.d, d: p.L }),
  },
  // U19 분모가 다른 덧셈의 까닭. 어림으로 따지는 까닭도 맞는 까닭으로 친다.
  'why-unlike': {
    unit: 'U19',
    view: 'twotier',
    eta: 0.12,
    cards: [],
    make(rng) {
      let a;
      let b;
      let c;
      let d;
      do {
        b = pickOne(rng, [2, 3, 4]);
        d = pickOne(rng, [3, 4, 5, 6]);
        a = randInt(rng, 1, b - 1);
        c = randInt(rng, 1, d - 1);
      } while (!lowest(a, b) || !lowest(c, d) || b === d || a * d <= c * b || lcm(b, d) > 12);
      const L = lcm(b, d);
      const S = (a * L) / b + (c * L) / d;
      return {
        a,
        b,
        c,
        d,
        L,
        S,
        s1: a + c,
        d1: b + d,
        answers: shuffle(rng, ['gap', 'eul', 'both', 'unknown']),
        // 맞는 까닭은 하나만 보인다(조각으로 세기 또는 어림). 둘 다 보이면 아이가 "둘 다 맞는데 뭘 고르지?"가 된다(2026-12-01).
        reasons: shuffle(rng, [rng() < 0.5 ? 'ok' : 'estimate', 'add-denoms', 'pseudo', 'bigger-den']),
      };
    },
    grade(p, r) {
      const ans = p.answers[r?.answer];
      const why = p.reasons[r?.reason];
      const good = why === 'ok' || why === 'estimate';
      const tags = [];
      if (ans === 'gap' || ans === 'both') tags.push('add-denoms');
      if (ans === 'eul' && !good) tags.push('right-answer-wrong-reason');
      if (why && !good) tags.push(why);
      return conflict({ correct: ans === 'eul' && good, tags: [...new Set(tags)] }, ans !== 'eul', good);
    },
    why: (p) => ({ count: p.S, d: p.L }),
  },
  // U20 분모가 다른 대분수의 뺄셈(받아내림이 있다)
  'msub-unlike-in': {
    unit: 'U20',
    view: 'fracin',
    eta: 0.03,
    cards: [],
    make(rng) {
      let a;
      let b;
      let c;
      let d;
      do {
        b = pickOne(rng, [2, 3, 4, 6]);
        d = pickOne(rng, [3, 4, 6, 8]);
        a = randInt(rng, 1, b - 1);
        c = randInt(rng, 1, d - 1);
      } while (!lowest(a, b) || !lowest(c, d) || b === d || lcm(b, d) > 24 || a * d >= c * b);
      const w2 = randInt(rng, 1, 2);
      return { w1: w2 + randInt(rng, 2, 3), a, b, w2, c, d, form: 'any', op: '-' };
    },
    grade(p, r) {
      const v = readFrac(r);
      const want = sub(mixed(p.w1, p.a, p.b), mixed(p.w2, p.c, p.d));
      const correct = same(v, want);
      const tags = [];
      if (!correct && same(v, add(want, frac(1)))) tags.push('forgot-decrement');
      return { correct, tags };
    },
  },
});

/** 세 장을 한 번씩 모두 써서 만들 수 있는 대분수 [자연수, 분자, 분모] */
export function allMixed(digits) {
  const out = [];
  const [x, y, z] = digits;
  for (const [w, n, d] of [[x, y, z], [x, z, y], [y, x, z], [y, z, x], [z, x, y], [z, y, x]]) if (n < d) out.push([w, n, d]);
  return sortTriples(out);
}

function sortTriples(list) {
  return [...list].sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
}

function gradeList(answer, got, valid) {
  const key = (x) => x.join(',');
  const want = new Set(answer.map(key));
  const have = new Set(got.map(key));
  const tags = [];
  if ([...want].some((k) => !have.has(k))) tags.push('missed-cases');
  if (got.some((x) => !valid(x))) tags.push('improper-as-mixed');
  if (got.some((x) => valid(x) && !want.has(key(x)))) tags.push('extra');
  const correct = want.size === have.size && [...want].every((k) => have.has(k));
  return { correct, tags };
}

function gradeChips(p, picked) {
  const want = new Set(p.answer);
  const got = new Set(picked);
  const tags = [];
  if (got.has(p.k)) tags.push('boundary-in');
  if (p.hidden && [...got].some((x) => x >= p.d)) tags.push('hidden-condition');
  if (p.answer.some((x) => !got.has(x))) tags.push('missed-cases');
  const correct = got.size === want.size && [...want].every((x) => got.has(x));
  return { correct, tags };
}

/** 틀 이름과 난수로 문항 하나를 만든다 */
export function makeItem(gen, rng, id) {
  const g = GENS[gen];
  if (!g) throw new Error(`없는 틀: ${gen}`);
  return { id, gen, unit: g.unit, view: g.view, eta: g.eta, cards: g.cards, params: g.make(rng) };
}

export function gradeItem(item, response) {
  return GENS[item.gen].grade(item.params, response);
}

/** "왜 그런지 볼래요?"에서 보일 조각 그림. 없으면 null */
export function whyPicture(item) {
  return GENS[item.gen].why?.(item.params) ?? null;
}

/** 이 단위를 재는 틀들 */
export function gensFor(unit) {
  return Object.entries(GENS)
    .filter(([, g]) => g.unit === unit)
    .map(([k]) => k);
}
