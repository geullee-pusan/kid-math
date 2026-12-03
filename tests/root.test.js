// 보완 뒤 아래 칸 재기(session.js의 root 칸, 2026-12-02): 강의를 접었거나 보완이 필요한 칸의 선수 조각을
// 엄격한 선 → 확정된 받침 선 → 보류된 받침 선(줄기 사이 선 포함) 차례로 잰다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FACES, cellKey, splitKey } from '../src/core/mapdata.js';
import { ROOT_DAYS, addDays, buildState } from '../src/core/state.js';
import { SLOTS, answer, createSession, nextItem, seen } from '../src/core/session.js';
import { makeBank, withBank } from '../src/core/bank.js';
import { DAY0, ctx, rightAnswer } from './sim.js';

/** 한 판을 돌려 아래 칸 문항들을 모은다(다른 문항은 맞게 답한다) */
function rootItems(c, start, seed = 5) {
  let s = createSession(c, seed, start);
  const out = [];
  for (let it = nextItem(c, s), guard = 0; it && guard < 40; it = nextItem(c, s), guard++) {
    if (it.kind === 'show') {
      s = seen(c, s, it);
      continue;
    }
    if (it.slot === 'root') out.push(it);
    s = answer(c, s, it, it.gen === 'bank' ? {} : rightAnswer(it));
  }
  return { items: out, log: s.log };
}
const withNeed = (c, key, since = '') => ({ ...buildState([], c, DAY0), rootNeeds: [{ key, since, reason: 'down' }] });

test('아래 칸은 보완 꾸러미 다음, 지금 단원 앞이다', () => {
  assert.ok(SLOTS.indexOf('root') > SLOTS.indexOf('fix'), '보완 꾸러미 뒤(그 사이에 다질 곳 다시 재기)');
  assert.ok(SLOTS.indexOf('redo') === SLOTS.indexOf('fix') + 1);
  assert.ok(SLOTS.indexOf('root') < SLOTS.indexOf('course'));
});

test('받침 선은 번지기에 쓰지 않고 supportPre에만 들어간다(줄기 사이 선 포함)', () => {
  for (const [to, list] of Object.entries(ctx.supportPre)) {
    for (const l of list) assert.ok(!(ctx.strictPre[to] ?? []).includes(l.from), `${l.from} → ${to}`);
  }
  // 줄기 사이 확정 받침 선: 등호의 뜻 → 크기가 같은 분수
  assert.ok(ctx.supportPre['fc-equiv-meaning'].some((l) => l.from === 'pe-equal-meaning' && !l.held));
  // 줄기 사이 확정 엄격 선: 곱셈의 뜻 → 수의 배열(덧셈·곱셈 규칙)
  assert.ok(ctx.strictPre['pa-number-sequence'].includes('wm-groups'));
});

test('엄격한 선수를 먼저, 그다음 확정된 받침 선의 조각(다른 줄기)을 잰다', () => {
  const key = cellKey('fc-equiv-meaning', '까닭');
  const { items, log } = rootItems(ctx, withNeed(ctx, key));
  assert.equal(items.length, 2, '아래 칸은 판마다 두 자리');
  assert.equal(items[0].piece, 'fm-part-to-whole', '엄격한 선수');
  assert.equal(items[1].piece, 'pe-equal-meaning', '확정된 받침 선(자료·규칙 줄기의 등호)');
  for (const it of items) assert.equal(it.rootOf, key);
  assert.ok(log.filter((x) => x.slot === 'root').every((x) => x.rootOf === key), '기록에 어느 칸 때문에 쟀는지 남는다');
});

test('그 칸을 틀린 뒤로 이미 답한 아래 칸, 이미 "거의"인 아래 칸은 다시 재지 않는다', () => {
  const key = cellKey('fc-equiv-meaning', '까닭');
  const start = withNeed(ctx, key, '2026-12-01');
  for (const f of FACES) {
    const c = start.cells[cellKey('fm-part-to-whole', f)];
    Object.assign(c, { n: 1, last: '2026-12-02' }); // 틀린 날 뒤에 답했다
    const d = start.cells[cellKey('pe-equal-meaning', f)];
    Object.assign(d, { n: 2, p: 0.9, rightItems: ['a'], last: '2026-11-01' }); // 거의
  }
  const { items } = rootItems(ctx, start);
  assert.ok(items.length > 0);
  for (const it of items) assert.ok(!['fm-part-to-whole', 'pe-equal-meaning'].includes(it.piece), it.piece);
  // 남은 것은 보류된 받침 선의 조각
  const held = ctx.supportPre['fc-equiv-meaning'].filter((l) => l.held).map((l) => l.from);
  for (const it of items) assert.ok(held.includes(it.piece), it.piece);
});

test('앱 틀이 없는 다른 줄기 조각(도형·측정)은 문제은행 문항으로 잰다', () => {
  // 막대그래프 읽기의 확정 받침 선: 1g과 1kg으로 재고 어림하기(둘째 줄기, 앱 틀 없음)
  assert.ok(ctx.supportPre['db-bar-read'].some((l) => l.from === 'mw-measure' && !l.held));
  const bank = makeBank([{ book: { id: 'test', title: '어느 책 3-2' }, items: [{ id: 'mw-1', unit: '들이와 무게', answerKind: 'number', answer: '3', depth: 2, piece: 'mw-measure', pieceFace: '절차', habits: [] }] }]);
  const c = withBank(ctx, bank);
  const { items } = rootItems(c, withNeed(c, cellKey('db-bar-read', '그림')));
  const b = items.find((x) => x.gen === 'bank');
  assert.ok(b, `문제은행 아래 칸이 없다: ${items.map((x) => x.piece).join(',')}`);
  assert.equal(b.bank, 'mw-1');
  assert.equal(b.piece, 'mw-measure');
});

test('강의를 접은 칸(둘째 짝 문항 틀림)이 아래 칸 재기를 부르고, 21일이 지나거나 "거의"가 되면 그친다', () => {
  const gen = FACES.map((f) => ctx.cellGens[cellKey('fc-equiv-meaning', f)]).find(Boolean)[0];
  const { piece, face } = ctx.genCell[gen];
  const key = cellKey(piece, face);
  const log = [{ kind: 'answer', gen, slot: 'lesson', lessonStep: 'pair2', correct: false, lessonKey: key }];
  const sessions = [{ seed: 1, startedAt: `${DAY0}T01:00:00Z`, log }];
  const st = buildState(sessions, ctx, addDays(DAY0, 1));
  assert.deepEqual(st.rootNeeds.map((x) => [x.key, x.reason, x.since]), [[key, 'down', DAY0]]);
  assert.equal(buildState(sessions, ctx, addDays(DAY0, ROOT_DAYS + 1)).rootNeeds.length, 0, '오래되면 그친다');
  // 같은 칸을 그 뒤로 맞혀 "거의"가 되면 그친다
  const later = [...sessions, { seed: 2, startedAt: `${addDays(DAY0, 1)}T01:00:00Z`, log: [1, 2, 3].map((i) => ({ kind: 'answer', gen, params: { i }, slot: 'explore', correct: true })) }];
  assert.equal(buildState(later, ctx, addDays(DAY0, 2)).rootNeeds.length, 0);
  // 강의 밖의 짝 문항 틀림은 부르지 않는다
  const plain = [{ seed: 1, startedAt: `${DAY0}T01:00:00Z`, log: [{ ...log[0], slot: 'explore', lessonStep: null }] }];
  assert.ok(!buildState(plain, ctx, addDays(DAY0, 1)).rootNeeds.some((x) => x.reason === 'down'));
});

test('공부하기 판(아이가 고른 강의)에는 아래 칸이 없다', () => {
  const key = cellKey('fa-mixed-sub', '까닭'); // 강의가 있는 칸
  const s = createSession(ctx, 1, withNeed(ctx, key), { study: key });
  assert.ok(s.study, '공부하기 판');
  assert.deepEqual(s.rootNeeds, []);
  assert.ok(splitKey(key).piece);
});
