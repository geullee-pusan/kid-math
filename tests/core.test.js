// 문항 틀 시험: 맞는 답·틀린 답·틀린 생각 표시·보기. (상태·판 짜기·가상 학생은 tests/map-app.test.js)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GENS, gradeItem, makeItem, allMixed } from '../src/core/items.js';
import { createRng } from '../src/core/rng.js';
import { rightAnswer, wrongAnswer } from './helpers.js';

const SEEDS = 300;

test('모든 틀: 맞는 답은 맞고, 틀린 답은 틀린다(시드 300개)', () => {
  for (const gen of Object.keys(GENS)) {
    for (let s = 0; s < SEEDS; s++) {
      const item = makeItem(gen, createRng(s * 7919 + gen.length), `t${s}`);
      assert.equal(gradeItem(item, rightAnswer(item)).correct, true, `${gen} 맞는 답 ${JSON.stringify(item.params)}`);
      assert.equal(gradeItem(item, wrongAnswer(item)).correct, false, `${gen} 틀린 답 ${JSON.stringify(item.params)}`);
    }
  }
});

test('빈 답이나 엉뚱한 답에도 채점이 멈추지 않는다', () => {
  for (const gen of Object.keys(GENS)) {
    const item = makeItem(gen, createRng(1), 'x');
    for (const r of [undefined, null, {}, { w: 1 }, { n: 1, d: 0 }, { list: [] }, { picked: [] }]) {
      const g = gradeItem(item, r);
      assert.equal(g.correct, false, `${gen} ${JSON.stringify(r)}`);
    }
  }
});

test('틀린 생각 표시: 분모끼리 더한 답, 받아내림에서 10을 빌린 답, 경계값', () => {
  const add = makeItem('nl-add', createRng(3), 'a');
  assert.ok(gradeItem(add, { tick: (add.params.a + add.params.b) / 2 }).tags.includes('add-denoms'));
  const why = makeItem('why-denoms', createRng(4), 'b');
  const g = gradeItem(why, { answer: why.params.answers.indexOf('eul'), reason: why.params.reasons.indexOf('pseudo') });
  assert.ok(g.tags.includes('right-answer-wrong-reason'));
  const b = makeItem('bound-mixed', createRng(5), 'c');
  const gb = gradeItem(b, { picked: [...b.params.answer, b.params.d] });
  assert.ok(gb.tags.includes('hidden-condition'));
  assert.ok(gradeItem(b, { picked: [b.params.k, ...b.params.answer] }).tags.includes('boundary-in'));
});

test('대분수 목록: 세 장을 모두 한 번씩', () => {
  assert.deepEqual(allMixed([2, 3, 5]), [[2, 3, 5], [3, 2, 5], [5, 2, 3]]);
});

test('대분수 꼴 문항: 수직선 위의 답이 늘 수직선 안에 있다', () => {
  for (let s = 0; s < SEEDS; s++) {
    for (const gen of ['nl-place', 'nl-add', 'nl-sub']) {
      const it = makeItem(gen, createRng(s), 'n');
      const t = rightAnswer(it).tick;
      assert.ok(t > 0 && t <= it.params.max * it.params.d && t % it.params.d !== 0, `${gen} ${JSON.stringify(it.params)}`);
    }
  }
});

test('보기 문항: 보기끼리 겹치지 않는다', () => {
  for (let s = 0; s < SEEDS; s++) {
    for (const gen of ['bar-read', 'why-borrow']) {
      const it = makeItem(gen, createRng(s), 'o');
      const keys = it.params.options.map((o) => `${o.w}|${o.n}/${o.d}`);
      assert.equal(new Set(keys).size, keys.length, `${gen} ${keys}`);
    }
  }
});

test('경계 문항: 오른쪽 대분수의 분자는 0이 아니다', () => {
  for (let s = 0; s < SEEDS; s++) {
    const it = makeItem('bound-mixed', createRng(s), 'b');
    assert.ok(it.params.c > 0 && it.params.c < it.params.d);
  }
});

test('분모가 다른 분수 문항에는 기약분수만 나온다', () => {
  const g = (a, b) => (b ? g(b, a % b) : a);
  for (const gen of ['cmp-unlike', 'add-unlike-in', 'sub-unlike-in', 'nl-add-unlike', 'why-unlike', 'msub-unlike-in']) {
    for (let s = 0; s < SEEDS; s++) {
      const p = makeItem(gen, createRng(s), 'x').params;
      assert.equal(g(p.a, p.b), 1, `${gen} ${p.a}/${p.b}`);
      assert.equal(g(p.c, p.d), 1, `${gen} ${p.c}/${p.d}`);
    }
  }
});

test('까닭 고르기에는 맞는 까닭이 하나만 있다', () => {
  for (let k = 0; k < SEEDS; k++) {
    const p = makeItem('why-unlike', createRng(k), 'u').params;
    assert.equal(p.reasons.filter((x) => x === 'ok' || x === 'estimate').length, 1);
    assert.equal(new Set(p.reasons).size, 4);
  }
});

test('분모가 다른 덧셈의 수직선: 답이 늘 공통분모 눈금 안에 있다', () => {
  for (let k = 0; k < SEEDS; k++) {
    const p = makeItem('nl-add-unlike', createRng(k), 'n').params;
    const t = (p.a * p.L) / p.b + (p.c * p.L) / p.d;
    assert.ok(Number.isInteger(t) && t > 0 && t <= p.max * p.L, JSON.stringify(p));
  }
});
