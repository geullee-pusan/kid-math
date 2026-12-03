// 단계 풀이(2026-12-03): 틀린 꼴에만 붙고(수준 1 → 2), 단계를 받고 잇달아 맞히면 걷힌다(2 → 1 → 0)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP, STEP_FAMILY, stepRight, stepsFor, updateStepLevel } from '../src/core/steps.js';
import { GENS, gradeItem, makeItem } from '../src/core/items.js';
import { createRng } from '../src/core/rng.js';
import { buildState } from '../src/core/state.js';
import { createSession, scaffoldOf } from '../src/core/session.js';
import { frac, mixed, sub } from '../src/core/frac.js';
import { DAY0, ctx, rightAnswer } from './sim.js';

const each = (gen, f) => {
  for (let s = 0; s < 200; s++) f(makeItem(gen, createRng(s * 37 + 1), `s${s}`).params);
};

test('수준 0은 단계 없음, 1은 열쇠 단계만, 2는 모두', () => {
  for (const gen of Object.keys(STEP_FAMILY)) {
    assert.ok(GENS[gen], gen);
    each(gen, (p) => {
      assert.deepEqual(stepsFor(gen, p, 0), []);
      const one = stepsFor(gen, p, 1);
      const two = stepsFor(gen, p, 2);
      assert.ok(one.length >= 1 && one.every((s) => s.key), gen);
      assert.ok(two.length > one.length, gen);
    });
  }
});

test('단계의 정답은 문항의 바른 풀이와 맞물린다', () => {
  each('msub-unlike-in', (p) => {
    const [common, canSub, borrow] = stepsFor('msub-unlike-in', p, 2);
    const [A, C] = common.answer;
    const L = common.vars.L;
    assert.equal(A * p.b, p.a * L);
    assert.equal(C * p.d, p.c * L);
    assert.equal(canSub.answer, A < C ? 'no' : 'yes');
    if (A < C) {
      const [w, n] = borrow.answer;
      // 받아내린 앞의 수는 원래 수와 같고, 거기서 빼면 바른 답이다
      assert.ok(sub(mixed(w, n, L), mixed(p.w1, A, L)).n === 0);
      const ans = sub(mixed(w, n, L), mixed(p.w2, C, L));
      assert.equal(gradeItem({ gen: 'msub-unlike-in', params: p }, { w: 0, n: ans.n, d: ans.d }).correct, true);
    }
  });
  each('iso-angle', (p) => {
    const st = stepsFor('iso-angle', p, 1)[0];
    if (p.variant === 'apex') assert.equal(st.answer / 2, p.base);
    else assert.equal(180 - st.answer, p.apex);
  });
  each('tri-third', (p) => assert.equal(180 - stepsFor('tri-third', p, 1)[0].answer, p.x));
  each('iv-both', (p) => assert.equal(stepsFor('iv-both', p, 1)[0].answer + 1, p.x));
  each('iv-none', (p) => assert.equal(stepsFor('iv-none', p, 1)[0].answer - 1, p.x));
  each('iv-loop', (p) => assert.equal(stepsFor('iv-loop', p, 1)[0].answer, p.x));
  each('iv-length', (p) => assert.equal(stepsFor('iv-length', p, 1)[0].answer * p.g, p.x));
});

test('단계 응답 채점: 숫자, 숫자 여럿, 고르기', () => {
  assert.equal(stepRight({ kind: 'num', answer: 64 }, 64), true);
  assert.equal(stepRight({ kind: 'num', answer: 64 }, 68), false);
  assert.equal(stepRight({ kind: 'nums', answer: [3, 8] }, [3, 8]), true);
  assert.equal(stepRight({ kind: 'nums', answer: [3, 8] }, [3, null]), false);
  assert.equal(stepRight({ kind: 'pick', answer: 'no' }, 'no'), true);
});

test('수준: 틀리면 오르고(많아야 2), 단계를 받고 잇달아 맞히면 내리고, 단계 없이 맞힌 것과 강의 안의 답은 세지 않는다', () => {
  const L = {};
  const g = 'msub-unlike-in';
  updateStepLevel(L, { gen: g, correct: false, scaffold: 0 });
  assert.equal(L['mixsub-unlike'].level, 1, '처음 틀리면 열쇠 단계');
  updateStepLevel(L, { gen: g, correct: false, scaffold: 1 });
  assert.equal(L['mixsub-unlike'].level, 2, '또 틀리면 모든 단계');
  updateStepLevel(L, { gen: g, correct: false, scaffold: 2 });
  assert.equal(L['mixsub-unlike'].level, STEP.max);
  for (let k = 0; k < STEP.fadeAfter; k++) updateStepLevel(L, { gen: g, correct: true, scaffold: 2 });
  assert.equal(L['mixsub-unlike'].level, 1);
  updateStepLevel(L, { gen: g, correct: true, scaffold: 0 });
  assert.equal(L['mixsub-unlike'].level, 1, '단계 없이 맞힌 것은 걷는 데 세지 않는다');
  updateStepLevel(L, { gen: g, correct: false, scaffold: 1, lesson: true });
  assert.equal(L['mixsub-unlike'].level, 1, '강의 안의 답은 세지 않는다');
  for (let k = 0; k < STEP.fadeAfter; k++) updateStepLevel(L, { gen: g, correct: true, scaffold: 1 });
  assert.equal(L['mixsub-unlike'].level, 0, '다 걷힘');
  updateStepLevel(L, { gen: 'reduce', correct: false });
  assert.equal(L.reduce, undefined, '단계가 없는 틀은 건드리지 않는다');
});

test('기록에서 수준을 다시 계산하고, 판이 그 수준으로 단계를 붙인다(틀린 꼴에만)', () => {
  const gen = 'msub-unlike-in';
  const p = makeItem(gen, createRng(3), 'x').params;
  const log = [{ kind: 'answer', gen, params: p, response: { w: 9, n: 1, d: 2 }, slot: 'explore', scaffold: 0 }];
  const st = buildState([{ seed: 1, startedAt: `${DAY0}T01:00:00Z`, log }], ctx, DAY0);
  assert.equal(st.stepLevels['mixsub-unlike'].level, 1);
  const s = createSession(ctx, 1, st);
  assert.equal(scaffoldOf(ctx, s, gen), 1, '틀린 꼴에는 단계');
  assert.equal(scaffoldOf(ctx, s, 'iso-angle'), 0, '틀리지 않은 꼴에는 없다');
  // 맞힌 기록뿐이면 단계가 없다
  const ok = buildState([{ seed: 1, startedAt: `${DAY0}T01:00:00Z`, log: [{ ...log[0], response: rightAnswer({ gen, params: p }) }] }], ctx, DAY0);
  assert.equal(ok.stepLevels['mixsub-unlike']?.level ?? 0, 0);
  void frac;
});

test('간격과 개수 버릇의 덫 문항도 이제 비계를 그릴 수 있다', () => {
  const h = ctx.habits.find((x) => x.id === 'interval');
  assert.ok(h.scaffoldable);
});

test('다질 곳은 다음 날 판에 다시 나오고(단계가 붙어), 같은 날에는 다시 묻지 않는다', async () => {
  const { addDays } = await import('../src/core/state.js');
  const { nextItem, answer: answerItem } = await import('../src/core/session.js');
  const gen = 'msub-unlike-in';
  const wrong = (k) => {
    const p = makeItem(gen, createRng(100 + k), `w${k}`).params;
    return { kind: 'answer', gen, params: p, response: { w: 0, n: 1, d: 2 }, slot: 'explore', scaffold: 0 };
  };
  // 세 번 틀리고, 그 판에서 보완 꾸러미도 이미 했다(그래서 보완 꾸러미는 다시 열리지 않는다)
  const sessions = [{ seed: 1, startedAt: `${DAY0}T01:00:00Z`, log: [wrong(1), wrong(2), wrong(3), { ...wrong(4), slot: 'fix' }] }];
  const key = 'fa-unlike-mixed|절차';
  // 다음 날: 판의 앞쪽에 다시 나온다
  const next = buildState(sessions, ctx, addDays(DAY0, 1));
  let s = createSession(ctx, 4, next);
  const seen = [];
  for (let k = 0; k < 8; k++) {
    const it = nextItem(ctx, s);
    if (!it) break;
    seen.push(it);
    s = answerItem(ctx, s, it, rightAnswer(it), { ms: 20000 });
  }
  const redo = seen.find((it) => it.slot === 'redo');
  assert.ok(redo, `다시 재기가 없다: ${seen.map((x) => x.slot).join(',')}`);
  assert.equal(`${redo.piece}|${redo.face}`, key);
  if (redo.gen === gen) assert.ok(redo.scaffold > 0, '틀린 꼴이라 단계가 붙는다');
  // 같은 날: 다시 묻지 않는다
  const same = buildState(sessions, ctx, DAY0);
  let t = createSession(ctx, 4, same);
  for (let k = 0; k < 8; k++) {
    const it = nextItem(ctx, t);
    if (!it) break;
    assert.notEqual(it.slot, 'redo');
    t = answerItem(ctx, t, it, rightAnswer(it), { ms: 20000 });
  }
});
