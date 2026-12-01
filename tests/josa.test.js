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

test('소리로 읽기', () => {
  assert.equal(spoken('[m:2|3/5]을'), '2와 5분의 3을');
  assert.equal(spoken('[m:3|1/4]'), '3과 4분의 1');
});
