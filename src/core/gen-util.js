// 문항 틀들이 함께 쓰는 작은 도구. 순수 함수만 둔다.
import { eq, gcd, valueOf } from './frac.js';
import { randInt } from './rng.js';

export const pickOne = (rng, list) => list[Math.floor(rng() * list.length)];
export function shuffle(rng, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const same = (v, w) => !!(v && w && eq(v, w));

/**
 * 두 단 문항에서 답은 틀리고 까닭은 맞으면(잘못 누름이나 보기를 잘못 읽었을 수 있다) 약한 증거로 표시한다.
 * 2026-12-01 첫 기록에서 받아내림의 까닭은 맞게 고르고 답은 엉뚱한 보기를 고른 일이 있었다.
 */
export function conflict(result, answerWrong, reasonRight) {
  if (answerWrong && reasonRight) return { ...result, tags: [...result.tags, 'answer-reason-conflict'], weak: true };
  return result;
}
export const lcm = (a, b) => (a * b) / gcd(a, b);
/** 기약분수인가(분모가 다른 분수 문항에는 2/4 같은 분수를 내지 않는다) */
export const lowest = (a, b) => gcd(a, b) === 1;
/** 분모 b와 서로소인 분자 하나 */
export function coprime(rng, b) {
  let a;
  do a = randInt(rng, 1, b - 1);
  while (!lowest(a, b));
  return a;
}

/** 아이가 적은 분수 칸들. 한 칸이라도 비면 null */
export function readFrac(r) {
  if (!r) return null;
  return valueOf({ w: r.w ?? 0, n: r.n, d: r.d });
}

/** 대분수 꼴인가(자연수 부분 1 이상, 분자가 분모보다 작음) */
export const isMixedForm = (r) => r && r.w >= 1 && r.n >= 1 && r.n < r.d;

/** 두 단 문항의 흔한 채점: 맞는 답 키와 맞는 까닭 키(여럿일 수 있음), 답이 틀렸을 때 붙일 표시 */
export function gradeTwoTier(p, r, { right, good = ['ok'], wrongTags = {} }) {
  const ans = p.answers[r?.answer];
  const why = p.reasons[r?.reason];
  const ok = good.includes(why);
  const tags = [];
  if (ans && ans !== right && wrongTags[ans]) tags.push(wrongTags[ans]);
  if (ans === right && !ok) tags.push('right-answer-wrong-reason');
  if (why && !ok) tags.push(why);
  return conflict({ correct: ans === right && ok, tags: [...new Set(tags)] }, !!ans && ans !== right, ok);
}

/** 보기 고르기 순서(order) 채점용: 응답이 0..n-1의 순열인가 */
export function isPermutation(list, n) {
  return Array.isArray(list) && list.length === n && new Set(list).size === n && list.every((i) => Number.isInteger(i) && i >= 0 && i < n);
}
export const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
