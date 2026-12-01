import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fill, spoken } from '../src/ui/frac-html.js';

test('숫자 뒤 조사', () => {
  assert.equal(fill('[f:{a}/{d}]을 보세요', { a: 5, d: 6 }), '[f:5/6]를 보세요');
  assert.equal(fill('[f:{a}/{d}]을 보세요', { a: 7, d: 6 }), '[f:7/6]을 보세요');
  assert.equal(fill('답은 [f:2/5]예요'), '답은 [f:2/5]예요');
  assert.equal(fill('답은 [f:3/5]예요'), '답은 [f:3/5]이에요');
  assert.equal(fill('이으면 {x}예요.', { x: 7 }), '이으면 7이에요.');
  assert.equal(fill('이으면 {x}예요.', { x: 12 }), '이으면 12예요.');
  assert.equal(fill('막대 하나가 1이에요.'), '막대 하나가 1이에요.');
  assert.equal(fill('[m:2|□/7]은'), '[m:2|□/7]는');
});

// 소수는 숫자를 하나씩 읽으므로(0.4 → 영 점 사) 끝 숫자의 소리로 조사를 고른다. 자연수와 같은 규칙이 그대로 맞다(2026-12-02 확인).
test('소수 뒤 조사', () => {
  const t = (s, x) => fill(s, { x });
  assert.equal(t('{x}를 분수로', '0.4'), '0.4를 분수로'); // 사
  assert.equal(t('{x}를 분수로', '1.3'), '1.3을 분수로'); // 삼
  assert.equal(t('{x}는 어디', '0.07'), '0.07은 어디'); // 칠
  assert.equal(t('{x}는 어디', '0.10'), '0.10은 어디'); // 영
  assert.equal(t('{x}예요.', '2.071'), '2.071이에요.'); // 일
  assert.equal(t('{x}예요.', '3.5'), '3.5예요.'); // 오
  assert.equal(t('{x}과 비교', '0.25'), '0.25와 비교');
  assert.equal(t('{x}라고 했어요', '0.350'), '0.350이라고 했어요');
  assert.equal(t('{x}가 더 커요', '0.8'), '0.8이 더 커요'); // 팔
  assert.equal(t('{x}가 더 커요', '0.62'), '0.62가 더 커요'); // 이
  assert.equal(t('{x}로', '0.6'), '0.6으로'); // 육
  assert.equal(t('{x}로', '0.7'), '0.7로'); // 칠(ㄹ 받침)
  // 친구 말: 0.1이 0.67보다
  assert.equal(fill('{P}가 {Q}보다 크다고', { P: '0.1', Q: '0.67' }), '0.1이 0.67보다 크다고');
});

test('소리로 읽기', () => {
  assert.equal(spoken('[m:2|3/5]을'), '2와 5분의 3을');
  assert.equal(spoken('[m:3|1/4]'), '3과 4분의 1');
});
