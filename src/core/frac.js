// 분수 계산. 분자와 분모를 정수로 두고 늘 기약분수로 맞춘다. 화면과 상관없는 순수 함수만 둔다.

export function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
}

/** n/d. 분모는 늘 양수, 값은 기약분수로 맞춘다. */
export function frac(n, d = 1) {
  if (!Number.isInteger(n) || !Number.isInteger(d) || d === 0) throw new Error(`분수가 아니다: ${n}/${d}`);
  if (d < 0) [n, d] = [-n, -d];
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

/** 대분수 w와 n/d */
export function mixed(w, n, d) {
  return frac(w * d + n, d);
}

export const add = (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a, b) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
export const cmp = (a, b) => Math.sign(a.n * b.d - b.n * a.d);
export const eq = (a, b) => cmp(a, b) === 0;

/** 같은 분모 d로 나타낸 분자(나누어떨어지지 않으면 null) */
export function numOver(a, d) {
  const n = (a.n * d) / a.d;
  return Number.isInteger(n) ? n : null;
}

/** 아이가 적은 {w, n, d}를 값으로. 칸이 비었거나 분모가 0이면 null */
export function valueOf({ w = 0, n = 0, d } = {}) {
  if (!Number.isInteger(d) || d <= 0 || !Number.isInteger(n) || !Number.isInteger(w)) return null;
  return frac(w * d + n, d);
}
