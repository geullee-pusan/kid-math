// 점수(2026-12-03): 쌓이기만 하고, 너무 빠른 답은 반, 강의 안의 답은 반, 새로 밝힌 면에 덤
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCORE, answerPoints, fastLimit, sessionScore, totalScore } from '../src/core/score.js';
import { addDays, buildState } from '../src/core/state.js';
import { DAY0, ctx, knower, randomAnswer, runDays } from './sim.js';

test('답 하나의 점수: 면·책 깊이·틀림·강의·빠름', () => {
  assert.equal(answerPoints({ correct: true, face: '절차' }, null).pts, 2);
  assert.equal(answerPoints({ correct: true, face: '낯선 꼴' }, null).pts, 5);
  assert.equal(answerPoints({ correct: true, gen: 'bank', depth: 4 }, null).pts, SCORE.bankBase + 4 * SCORE.bankPerDepth);
  assert.equal(answerPoints({ correct: false, face: '까닭' }, null).pts, SCORE.wrong, '틀려도 1점');
  assert.equal(answerPoints({ correct: true, face: '까닭', lessonStep: 'pair' }, null).pts, 2, '강의 안은 반');
  const f = answerPoints({ correct: true, face: '그림', ms: 1000 }, 3000);
  assert.deepEqual(f, { pts: 1.5, fast: true }, '빠른 답은 반');
  assert.equal(answerPoints({ correct: true, face: '그림', ms: 5000 }, 3000).fast, false);
});

test('빠름의 기준은 그 판의 답한 시간 중앙값의 1/3, 답이 셋 미만이면 없음', () => {
  const log = [9000, 12000, 15000, 3000, 30000].map((ms) => ({ kind: 'answer', ms }));
  assert.equal(fastLimit(log), 12000 / 3);
  assert.equal(fastLimit(log.slice(0, 2)), null);
  assert.equal(fastLimit([{ kind: 'answer' }, { kind: 'answer' }, { kind: 'answer' }]), null, '시간을 모르면 없음');
});

test('판의 점수: 새로 "거의"·"튼튼"이 된 면에 덤, 이미 밝힌 면은 다시 주지 않는다', () => {
  const before = { a: { everNear: false, everStrong: false }, b: { everNear: true, everStrong: false }, c: { everNear: true, everStrong: false } };
  const after = { a: { everNear: true, everStrong: false }, b: { everNear: true, everStrong: false }, c: { everNear: true, everStrong: true } };
  const log = [{ kind: 'answer', i: 0, correct: true, face: '절차' }, { kind: 'show', i: 1 }, { kind: 'answer', i: 2, correct: false, face: '그림' }];
  const s = sessionScore(before, after, log);
  assert.equal(s.newNear, 1);
  assert.equal(s.newStrong, 1);
  assert.equal(s.mapPts, SCORE.near + SCORE.strong);
  assert.equal(s.answerPts, 3);
  assert.equal(s.points, 3 + SCORE.near + SCORE.strong);
  assert.equal(s.answers, 2);
  assert.equal(s.right, 1);
});

test('쌓인 점수는 판이 늘어도 줄지 않고, 판마다 점수는 0 이상이다', () => {
  const { sessions } = runDays(4, 3, knower((it) => it.face !== '까닭'));
  let last = -1;
  for (let k = 1; k <= sessions.length; k++) {
    const { total, per } = totalScore(sessions.slice(0, k), ctx, addDays(DAY0, 4));
    assert.ok(total >= last, `판 ${k}`);
    assert.ok(per.every((x) => x >= 0));
    last = total;
  }
  assert.ok(last > 0);
});

test('아무거나 찍는 학생보다 아는 학생이 점수가 높다(점수가 배움을 따라간다)', () => {
  const day = addDays(DAY0, 5);
  const know = totalScore(runDays(5, 8, knower(() => true)).sessions, ctx, day).total;
  const guess = totalScore(runDays(5, 8, (it, rng) => ({ kind: 'answer', response: randomAnswer(it, rng) })).sessions, ctx, day).total;
  assert.ok(know > guess * 1.5, `아는 학생 ${know}, 찍는 학생 ${guess}`);
  void buildState;
});
