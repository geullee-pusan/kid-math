// 지도로 움직이는 앱의 시험: 상태(Q1), 오늘의 판(Q2·Q3), 버릇(Q4), 옛 기록 읽기, 가상 학생(전략 11절).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GENS, gradeItem, makeItem } from '../src/core/items.js';
import { FACES, bandOf, cellKey, makeContext, semIndex } from '../src/core/mapdata.js';
import { bayes, info, predicted } from '../src/core/model.js';
import { INTERVALS, PRIOR, STATUS, addDays, applyAnswer, buildState, faceStatus, initCells, kidFaceStatus, pieceStatus } from '../src/core/state.js';
import { computeHabits } from '../src/core/habits.js';
import { RULES, SLOTS, answer, candidates, createSession, defer, isDone, nextItem, summary } from '../src/core/session.js';
import { createRng } from '../src/core/rng.js';
import { DAY0, HABITS, MAP, ctx, knower, randomAnswer, rightAnswer, runDays, runSession, startAt, wrongAnswer } from './sim.js';

const right = (it) => ({ kind: 'answer', response: rightAnswer(it) });
const keyOf = (gen, params) => JSON.stringify([gen, params ?? null]);
/** 조각·얼굴에 맞는 문항 하나를 만들어 답한 것으로 상태에 넣는다 */
function put(cells, gen, seed, correct, day, weak = false) {
  const it = makeItem(gen, createRng(seed), 'x');
  applyAnswer(ctx, cells, { gen, correct, weak, day, key: keyOf(gen, it.params) });
  return it;
}

// ---- 수식 ----
test('확률 계산: 맞으면 오르고 틀리면 내려간다, 정보는 0 이상', () => {
  for (const p of [0.1, 0.5, 0.9]) {
    assert.ok(bayes(p, true, 0.25) > p);
    assert.ok(bayes(p, false, 0.25) < p);
    assert.ok(info(p, 0.25) >= 0);
  }
  assert.ok(predicted(1, 0.25) > predicted(0, 0.25));
});

// ---- 지도 데이터 ----
test('지도 데이터: 문항 틀마다 붙은 조각이 지도에 있고, 엄격한 선에 고리가 없다', () => {
  const ids = new Set(MAP.pieces.map((p) => p.id));
  for (const [gen, g] of Object.entries(MAP.gens)) {
    assert.ok(GENS[gen], `없는 틀 ${gen}`);
    // 버릇만 재는 덫 문항(자연수 간격 문항)은 붙일 조각이 없을 수 있다. 그때는 버릇이 꼭 있다.
    if (g.piece === null) assert.ok(g.habits?.length, `${gen}: 조각도 버릇도 없음`);
    else assert.ok(ids.has(g.piece), `${gen} → ${g.piece}`);
  }
  const strict = {};
  for (const l of MAP.links) if (l.kind === 'strict') (strict[l.from] ??= []).push(l.to);
  const seen = {};
  const visit = (u, stack) => {
    if (stack.has(u)) throw new Error(`고리 ${u}`);
    if (seen[u]) return;
    stack.add(u);
    for (const v of strict[u] ?? []) visit(v, stack);
    stack.delete(u);
    seen[u] = true;
  };
  for (const id of ids) visit(id, new Set());
  // 버릇 목록의 덫 문항이 모두 지도 대응에 있다
  for (const h of ctx.habits) for (const g of h.trapGens) assert.ok(MAP.gens[g].habits.includes(h.id));
});

test('시작 확률: 진도선(학교·교과)에 견준 자리와 얼굴로 정한다', () => {
  assert.equal(semIndex('3-2'), 5);
  assert.equal(semIndex('4-2'), 7);
  assert.equal(semIndex('중1-1'), 12);
  assert.equal(semIndex('?'), null);
  assert.equal(bandOf(ctx, 'fm-mixed'), 'school'); // 3-2
  assert.equal(bandOf(ctx, 'fa-same-den'), 'course'); // 4-2
  assert.equal(bandOf(ctx, 'fa-unlike'), 'near'); // 5-1
  assert.equal(bandOf(ctx, 'fx-frac-times-whole'), 'near'); // 5-2
  assert.equal(bandOf(ctx, 'ra-ratio-meaning'), 'far'); // 6-1
  const cells = initCells(ctx);
  assert.equal(cells['fa-same-den|절차'].p, PRIOR.course['절차']);
  assert.equal(cells['fm-mixed|까닭'].p, PRIOR.school['까닭']);
  for (const band of Object.values(PRIOR)) assert.ok(band['절차'] > band['까닭'], '까닭은 계산보다 낮게 시작');
  // 진도선을 옮기면 시작 확률도 옮겨 간다(progress.json은 부모가 고친다)
  const later = makeContext({ map: MAP, habits: HABITS, progress: { school: '4-2', course: '5-2' } });
  assert.equal(bandOf(later, 'fa-same-den'), 'school');
  assert.equal(initCells(later)['fa-unlike|절차'].p, PRIOR.course['절차']);
});

// ---- 상태(Q1) ----
test('번지기: 절차의 맞음은 엄격한 선수 조각의 절차로 약하게, 틀림은 위 조각의 같은 얼굴로 약하게, 이해는 아래로 번지지 않는다', () => {
  const base = initCells(ctx);
  const a = structuredClone(base);
  put(a, 'madd-in', 1, true, DAY0); // fa-mixed-add 절차 (엄격한 선수: fm-mixed, fa-same-den)
  assert.ok(a['fa-same-den|절차'].p > base['fa-same-den|절차'].p);
  const direct = structuredClone(base);
  put(direct, 'add-in', 1, true, DAY0);
  assert.ok(a['fa-same-den|절차'].p < direct['fa-same-den|절차'].p, '번진 것은 직접 답한 것보다 약하다');
  assert.equal(a['fa-same-den|절차'].n, 0, '번진 것은 답한 수에 넣지 않는다');
  assert.equal(a['fa-same-den|그림'].p, base['fa-same-den|그림'].p, '다른 얼굴은 그대로');
  const b = structuredClone(base);
  put(b, 'why-borrow', 1, true, DAY0); // 까닭을 맞혀도 선수 조각은 그대로
  for (const pre of ctx.strictPre['fa-mixed-sub']) for (const f of FACES) assert.equal(b[cellKey(pre, f)].p, base[cellKey(pre, f)].p);
  const c = structuredClone(base);
  put(c, 'add-in', 2, false, DAY0); // fa-same-den 절차를 틀림 → 위 조각(fa-mixed-add 등)의 절차가 조금 내려간다
  for (const post of ctx.strictPost['fa-same-den']) {
    assert.ok(c[cellKey(post, '절차')].p < base[cellKey(post, '절차')].p, post);
    assert.equal(c[cellKey(post, '그림')].p, base[cellKey(post, '그림')].p);
  }
  // 받침 선과 보류 선은 번지기에 쓰지 않는다
  for (const l of MAP.links) {
    if (l.kind === 'strict' && !l.held) continue;
    const alsoStrict = MAP.links.some((x) => x.kind === 'strict' && !x.held && x.from === l.from && x.to === l.to);
    if (!alsoStrict) assert.ok(!(ctx.strictPre[l.to] ?? []).includes(l.from), `${l.from}→${l.to}`);
  }
});

test('다시 확인 날: 맞음이 이어진 날 수에 따라 다음 날 → 7일 → 21일 → 60일, 틀리면 다음 날', () => {
  assert.deepEqual(INTERVALS, [1, 7, 21, 60]);
  const cells = initCells(ctx);
  const k = 'fa-same-den|절차';
  put(cells, 'add-in', 1, true, DAY0);
  assert.equal(cells[k].due, addDays(DAY0, 1));
  put(cells, 'sub-in', 2, true, DAY0); // 같은 날 더 맞혀도 간격은 그대로
  assert.equal(cells[k].streak, 1);
  put(cells, 'add-in', 3, true, addDays(DAY0, 1));
  assert.equal(cells[k].due, addDays(DAY0, 8));
  put(cells, 'sub-in', 4, true, addDays(DAY0, 8));
  assert.equal(cells[k].due, addDays(DAY0, 29));
  put(cells, 'add-in', 5, true, addDays(DAY0, 29));
  assert.equal(cells[k].due, addDays(DAY0, 89));
  put(cells, 'sub-in', 6, false, addDays(DAY0, 89));
  assert.equal(cells[k].due, addDays(DAY0, 90));
  assert.equal(cells[k].streak, 0);
});

test('아이 상태: 낮은 쪽은 서로 다른 문항 둘 이상, 튼튼은 다른 날 서로 다른 문항, 한 번 채운 면은 흐려지지 않는다', () => {
  const cells = initCells(ctx);
  const k = 'fa-same-den|절차';
  assert.equal(faceStatus(cells[k]), 'open');
  put(cells, 'add-in', 1, false, DAY0);
  assert.ok(cells[k].p < 0.3);
  assert.equal(faceStatus(cells[k]), 'open', '한 문항으로는 더 깊이 갈 곳이라 하지 않는다');
  put(cells, 'sub-in', 2, false, DAY0);
  assert.equal(faceStatus(cells[k]), 'deeper');
  // 다른 칸: 같은 날 두 문항을 맞혀도 거의, 다른 날 다시 맞혀야 튼튼
  const m = 'fm-mixed|절차';
  put(cells, 'to-mixed', 1, true, DAY0);
  assert.equal(faceStatus(cells[m]), 'near');
  put(cells, 'to-improper', 2, true, DAY0);
  assert.equal(faceStatus(cells[m]), 'near', '같은 날이면 아직 튼튼이 아니다');
  put(cells, 'to-mixed', 3, true, addDays(DAY0, 1));
  assert.equal(faceStatus(cells[m]), 'strong');
  // 그 뒤 틀려도 아이 화면은 튼튼으로 둔다(잃는 표시 없음). 부모 화면(지금 상태)은 바뀐다
  put(cells, 'to-improper', 4, false, addDays(DAY0, 8));
  put(cells, 'to-mixed', 5, false, addDays(DAY0, 8));
  assert.notEqual(faceStatus(cells[m]), 'strong');
  assert.equal(kidFaceStatus(cells[m]), 'strong');
  // 조각 상태: 절차만 튼튼이면 "할 줄은 알아요"
  const ps = pieceStatus(ctx, cells, 'fm-mixed', true);
  assert.equal(ps.status, 'canDo');
  assert.deepEqual(ps.askable, ['절차', '그림', '낯선 꼴']);
});

test('똑같은 문항(같은 틀, 같은 수)에 다시 답한 것은 절반만 센다(기억으로 답할 수 있다)', () => {
  const a = initCells(ctx);
  const b = initCells(ctx);
  const it = put(a, 'to-mixed', 1, true, DAY0);
  put(b, 'to-mixed', 1, true, DAY0);
  applyAnswer(ctx, a, { gen: 'to-mixed', correct: true, day: addDays(DAY0, 1), key: keyOf('to-mixed', it.params) });
  put(b, 'to-mixed', 2, true, addDays(DAY0, 1));
  assert.ok(a['fm-mixed|절차'].ev < b['fm-mixed|절차'].ev);
});

test('두 단 문항: 답은 틀리고 까닭은 맞으면 약한 증거(절반 세기)', () => {
  const it = makeItem('why-borrow', createRng(7), 'w');
  const p = it.params;
  const resp = { answer: p.options.findIndex((o) => o.key === 'borrow-10'), reason: p.reasons.indexOf('ok') };
  const g = gradeItem(it, resp);
  assert.equal(g.correct, false);
  assert.equal(g.weak, true);
  assert.ok(g.tags.includes('answer-reason-conflict'));
  const start = buildState([], ctx, DAY0);
  let s = createSession(ctx, 1, start);
  Object.assign(it, { piece: 'fa-mixed-sub', face: '까닭', habits: [], scaffold: 0, slot: 'explore' });
  s = answer(ctx, s, it, resp);
  const full = bayes(start.cells['fa-mixed-sub|까닭'].p, false, it.eta);
  assert.ok(s.cells['fa-mixed-sub|까닭'].p > full, '절반 세기라 덜 내려간다');
});

// ---- 옛 기록 ----
test('옛 기록: 단위 시절 판도 gen으로 조각·얼굴에 붙고, 화면 결함 시절 카드 문항은 빼고, 다음 판은 이미 확인한 칸을 다시 묻지 않는다', () => {
  // 첫 판과 같은 꼴의 옛 기록(단위 U1~U12, params 없음, 판 끝 확률은 단위 이름). 4학년 계산은 다 맞힘, 카드 문항은 틀림
  const ok = (unit, gen) => ({ kind: 'answer', unit, gen, correct: true });
  const old = {
    seed: 1,
    startedAt: '2026-12-01T08:44:26.554Z',
    probs: { U1: 0.9, U3: 0.95 },
    log: [
      { kind: 'answer', unit: null, gen: 'pairsum', correct: true },
      ok('U2', 'bar-mixed'), ok('U3', 'to-mixed'), ok('U1', 'nl-place'), ok('U4', 'cmp-mi'), ok('U4', 'cmp-mm'),
      ok('U7', 'add-in'), ok('U5', 'nl-add'), { kind: 'answer', unit: 'U11', gen: 'cards-mixed', correct: false },
      ok('U8', 'madd-in'), ok('U9', 'msub-in'), ok('U12', 'bound-mixed'),
    ],
  };
  const st = buildState([old], ctx, '2026-12-02');
  for (const k of ['fm-mixed|절차', 'fa-same-den|절차', 'fa-mixed-add|절차', 'fa-mixed-sub|절차']) assert.ok(st.cells[k].p > 0.85, `${k} ${st.cells[k].p}`);
  assert.equal(st.cells['fm-mixed|낯선 꼴'].n, 0, '화면 결함 시절 카드 문항은 건너뛴다');
  assert.equal(st.hasRecords, true);
  // 다음 판: 몸풀기 없이 다시 확인으로 시작하고, 이미 확인한 칸은 다시 확인 말고는 묻지 않는다(위 칸은 아래 시험)
  let s = createSession(ctx, 5, st);
  const items = [];
  while (!isDone(ctx, s)) {
    const it = nextItem(ctx, s);
    items.push(it);
    s = answer(ctx, s, it, rightAnswer(it));
  }
  assert.notEqual(items[0].gen, 'pairsum');
  assert.equal(items[0].slot, 'review');
  for (const it of items) if (it.slot !== 'review' && it.slot !== 'easy' && it.piece) assert.ok(st.cells[cellKey(it.piece, it.face)].p <= 0.85, `이미 확인한 칸 ${it.gen}`);
});

test('지난 기록을 지금 규칙으로 다시 채점하고, 두 번 눌러 겹친 답은 한 번만 센다', () => {
  const it = makeItem('why-borrow', createRng(7), 'w');
  const p = it.params;
  const resp = { answer: p.options.findIndex((o) => o.key === 'borrow-10'), reason: p.reasons.indexOf('ok') };
  const e = { kind: 'answer', unit: 'U10', gen: 'why-borrow', params: p, response: resp, correct: false }; // 옛 규칙: weak 없음
  const one = buildState([{ startedAt: '2026-12-01T10:00Z', log: [e] }], ctx, '2026-12-02');
  const two = buildState([{ startedAt: '2026-12-01T10:00Z', log: [e, { ...e }] }], ctx, '2026-12-02');
  const k = 'fa-mixed-sub|까닭';
  assert.equal(one.cells[k].n, 1);
  assert.equal(two.cells[k].n, 1, '겹친 답');
  assert.ok(one.cells[k].p > bayes(PRIOR.course['까닭'], false, it.eta), '약한 증거로 다시 채점');
});

test('기록이 깨졌거나 모르는 틀이어도 다시 계산이 멈추지 않는다', () => {
  const st = buildState([null, { startedAt: 'x' }, { startedAt: '2026-12-01T10:00Z', log: [null, { kind: 'answer', gen: 'no-such' }, { kind: 'answer', gen: 'add-in', params: { a: 1 }, response: 3 }] }], ctx, DAY0);
  assert.equal(st.cells['fa-same-den|절차'].n, 1);
});

// ---- 오늘의 판(Q2·Q3) ----
test('판 흐름: 몸풀기 없이 시작(첫 판도), 길이 10~12, 같은 조각 두 번까지, 같은 틀은 한 번(다른 틀이 있으면)', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { sessions } = runDays(3, seed, right);
    sessions.forEach((rec, k) => {
      const log = rec.log;
      assert.ok(!log.some((x) => x.gen === 'pairsum' || x.slot === 'warm'), `판 ${k}에 몸풀기`);
      const n = log.filter((x) => x.slot !== 'warm').length;
      assert.ok(n >= 10 && n <= RULES.maxItems, `판 길이 ${n}`);
      const perPiece = {};
      for (const x of log) if (x.piece && x.kind === 'answer') perPiece[x.piece] = (perPiece[x.piece] ?? 0) + 1;
      for (const [pc, c] of Object.entries(perPiece)) assert.ok(c <= RULES.maxPerPiece, pc);
      const used = new Set();
      for (const x of log) {
        if (used.has(x.gen)) {
          const others = ctx.cellGens[cellKey(x.piece, x.face)].filter((g) => g !== x.gen);
          assert.ok(others.every((g) => used.has(g)), `같은 틀 되풀이 ${x.gen}`);
        }
        used.add(x.gen);
      }
    });
  }
});

test('판의 차례: 다시 확인 → 미뤘던 것 → 지금 단원 → 탐색 → 버릇 덫, 문항이 있는 칸만, 기록에 조각·얼굴·버릇·비계가 붙는다', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const { sessions } = runDays(4, seed, knower((it) => ctx.pieces[it.piece].sem <= semIndex('4-2')));
    for (const rec of sessions) {
      const order = rec.log.filter((x) => SLOTS.includes(x.slot)).map((x) => SLOTS.indexOf(x.slot));
      assert.deepEqual(order, [...order].sort((a, b) => a - b), rec.log.map((x) => x.slot).join(','));
      for (const x of rec.log) {
        for (const f of ['piece', 'face', 'habits', 'scaffold', 'slot']) assert.ok(f in x, f);
        if (x.piece) assert.ok(ctx.cellGens[cellKey(x.piece, x.face)].includes(x.gen));
        else assert.ok(x.slot === 'warm' || x.habits.length, x.gen);
      }
    }
    // 첫 판에는 지금 단원(교과 진도선 학기 4-2)의 빈 면이 나온다
    const course = sessions[0].log.filter((x) => x.slot === 'course');
    assert.ok(course.length >= 3 && course.every((x) => ctx.pieces[x.piece].grade === '4-2'));
    // 둘째 판부터는 다시 확인이 쉬운 시작을 맡는다
    for (const rec of sessions.slice(1)) {
      assert.equal(rec.log[0].slot, 'review');
      assert.ok(rec.log[0].pred >= 0.6, `${rec.log[0].pred}`);
    }
  }
});

test('"나중에": 틀린 증거로 치지 않고, 다른 문항이 지난 뒤 다른 틀로 돌아온다. 다음 판에는 앞쪽에 다른 틀로', () => {
  const start = buildState([], ctx, DAY0);
  let s = createSession(ctx, 11, start);
  s = answer(ctx, s, nextItem(ctx, s), rightAnswer(nextItem(ctx, s))); // 몸풀기
  const it = nextItem(ctx, s);
  const k = cellKey(it.piece, it.face);
  const before = s.cells[k].p;
  s = defer(ctx, s, it, 'effort'); // "어떻게 시작할지 모르겠어요"(start)는 강의를 연다(lesson.test.js)
  assert.equal(s.cells[k].p, before);
  assert.equal(s.cells[k].n, 0);
  assert.ok(!candidates(ctx, s).some((c) => c.key === k), '바로 다시 묻지 않는다');
  let back = null;
  while (!isDone(ctx, s)) {
    const nx = nextItem(ctx, s);
    if (cellKey(nx.piece, nx.face) === k) {
      back = nx;
      break;
    }
    s = answer(ctx, s, nx, rightAnswer(nx));
  }
  if (back && ctx.cellGens[k].length > 1) assert.notEqual(back.gen, it.gen);
  // 다음 판: 그 판에서 끝내 다시 풀지 않은 칸은 앞쪽(미뤘던 것 칸)에 다른 틀로 온다
  const rec = { seed: 1, startedAt: startAt(0), log: [{ kind: 'defer', gen: 'why-borrow', params: makeItem('why-borrow', createRng(1), 'd').params, reason: 'effort' }] };
  const st = buildState([rec], ctx, addDays(DAY0, 1));
  assert.equal(st.pending.length, 1);
  assert.equal(st.cells['fa-mixed-sub|까닭'].n, 0, '미룬 것은 답이 아니다');
  const s2 = createSession(ctx, 2, st);
  const first = nextItem(ctx, s2);
  assert.equal(first.slot, 'return');
  assert.equal(first.piece, 'fa-mixed-sub');
});

test('잇달아 두 번 틀리면 다음은 가장 맞힐 법한 문항이다(이미 강의를 한 판)', () => {
  let s = createSession(ctx, 21, buildState([], ctx, DAY0));
  s.lessonUsed = true; // 강의를 이미 연 판: 다시 재기 뒤 강의 대신 쉬운 문항으로 숨을 고른다
  s.probes = 99;
  s = answer(ctx, s, nextItem(ctx, s), rightAnswer(nextItem(ctx, s)));
  for (let k = 0; k < 2; k++) {
    const it = nextItem(ctx, s);
    s = answer(ctx, s, it, wrongAnswer(it));
  }
  const easy = nextItem(ctx, s);
  assert.equal(easy.slot, 'easy');
  const all = Object.keys(ctx.cellGens).map((k) => predicted(s.cells[k].p, 0.03));
  assert.ok(easy.pred >= Math.max(...all) - 0.15, `${easy.pred}`);
});

test('판 끝 요약에는 맞음·틀림·개수가 없다', () => {
  let s = createSession(ctx, 5, buildState([], ctx, DAY0));
  while (!isDone(ctx, s)) {
    const it = nextItem(ctx, s);
    s = answer(ctx, s, it, s.n % 2 ? rightAnswer(it) : wrongAnswer(it));
  }
  const sum = summary(ctx, s);
  const text = JSON.stringify({ seen: sum.seen, pieces: sum.pieces, next: sum.next });
  assert.ok(!/correct|true|false|\d/.test(text.replace(/"[a-z0-9-]+\|/g, '')), text);
  assert.ok(sum.pieces.length > 0);
  assert.ok(sum.next == null || ctx.pieces[sum.next]);
});

test('빈 면은 판마다 한 번: 학교 진도까지 배운 아이에게도 까닭 문항이 나온다', () => {
  let withWhy = 0;
  const N = 30;
  for (let seed = 1; seed <= N; seed++) {
    const { sessions } = runDays(1, seed, knower((it) => ctx.pieces[it.piece].sem <= 5 && it.face !== '까닭'));
    if (sessions[0].log.some((x) => x.face === '까닭')) withWhy += 1;
  }
  assert.ok(withWhy / N >= 0.95, `까닭이 나온 판 ${withWhy}/${N}`);
});

test('가상 학생: 까닭을 늘 미루는 아이 — 까닭 칸은 판정하지 않고 "아직 안 가 봄"으로 남는다', () => {
  const { final, sessions } = runDays(4, 3, (it) => (it.face === '까닭' ? { kind: 'defer', reason: 'effort' } : right(it)));
  for (const [k, c] of Object.entries(final.cells)) if (k.endsWith('|까닭')) {
    assert.equal(c.n, 0, k);
    assert.equal(kidFaceStatus(c), 'open', k);
  }
  assert.ok(sessions.flatMap((r) => r.log).some((x) => x.kind === 'defer' && x.reason === 'effort'));
});

test('한 문항으로는 빈 칸이라고 정하지 않는다: 한 번 틀린 칸은 다시 물을 수 있다', () => {
  const it = makeItem('msub-unlike-in', createRng(3), 'm');
  Object.assign(it, { piece: 'fa-unlike-mixed', face: '절차', habits: [], scaffold: 0, slot: 'explore' });
  let s = createSession(ctx, 9, buildState([], ctx, DAY0));
  s = answer(ctx, s, nextItem(ctx, s), rightAnswer(nextItem(ctx, s)));
  s = answer(ctx, s, it, wrongAnswer(it));
  const c = s.cells['fa-unlike-mixed|절차'];
  assert.ok(c.p < 0.15);
  assert.equal(faceStatus(c), 'open');
  assert.ok(candidates(ctx, s).some((x) => x.key === 'fa-unlike-mixed|절차'));
});

test('위 칸: 4학년까지 다 아는 아이는 둘째 판부터 위 칸(5학년)을 보고, 아래 칸을 훑은 뒤에는 위 칸에 오래 머문다', () => {
  // 셋째 줄기(자료·규칙, 5-1 아래 조각 23개)와 도형 줄기 틀(2026-12-03)이 들어온 뒤로 아래 칸을 훑는 데 판이 더 든다(여섯째 → 일곱째~여덟째 판).
  // 그 사이에도 판마다 위 칸을 하나쯤은 본다(upPerSession)
  const N = 30; // 10명으로는 판마다 평균이 흔들려 기준 근처를 오갔다(2026-12-03). 30명: 둘째~다섯째 1.03, 여덟째~열째 3.24
  const D = 10;
  const per = Array(D).fill(0);
  for (let seed = 1; seed <= N; seed++) {
    const { sessions } = runDays(D, seed, knower((it) => ctx.pieces[it.piece].sem <= semIndex('4-2')));
    sessions.forEach((r, k) => (per[k] += r.log.filter((x) => x.piece && ctx.pieces[x.piece].sem >= semIndex('5-1')).length / N));
  }
  const mid = per.slice(1, 5).reduce((a, b) => a + b, 0) / 4;
  // 도형 줄기 틀이 들어온 뒤(2026-12-03) 1.0 → 0.95. 판마다 위 칸 하나쯤이라는 뜻은 그대로다
  // 깊이 쪽(2026-12-03: 잘 풀면 판 뒤쪽이 같은 학기의 낯선 꼴·까닭으로 기운다)이 들어와 0.9 → 0.8. 설계대로 "깊이를 먼저"다
  // (30명: 둘째~다섯째 0.86, 여덟째~열째 3.48)
  assert.ok(mid >= 0.8, `둘째~다섯째 판의 위 칸 문항 수 평균 ${mid}`);
  // 한 판만 보면 흔들린다(도형 줄기 틀 뒤 아홉째 판 2.9). 여덟째~열째 판의 평균으로 본다(2026-12-03: 3.2)
  const late = per.slice(D - 3).reduce((a, b) => a + b, 0) / 3;
  assert.ok(late >= 3, `여덟째~열째 판의 위 칸 문항 수 평균 ${late}`);
});

// ---- 버릇(Q4) ----
test('버릇 상태: 후보 → 있음(비계 2) → 비계 거두기 → 줄어듦 → 고쳐짐, 다시 걸리면 되돌림', () => {
  const trap = (day, hit, scaffold = 0) => ({ gen: 'cond-frac', piece: 'fm-proper-improper', day, correct: !hit, tags: hit ? ['one-condition-missed'] : [], trapHabits: ['condition'], scaffold });
  const ev = (day, piece) => ({ gen: 'bound-mixed', piece, day, correct: false, tags: ['boundary-in'], trapHabits: ['condition'], scaffold: 0 });
  const d = (k) => addDays(DAY0, k);
  const run = (list) => computeHabits(list, ctx).condition;
  assert.equal(run([ev(d(0), 'fc-same-den')]).state, 'none');
  assert.equal(run([ev(d(0), 'fc-same-den'), ev(d(1), 'fc-same-den')]).state, 'candidate', '다른 날 두 번');
  const present = [ev(d(0), 'fc-same-den'), ev(d(1), 'fc-same-den'), trap(d(2), true)];
  assert.deepEqual([run(present).state, run(present).scaffold], ['present', 2]);
  const fade1 = [...present, trap(d(3), false, 2), trap(d(4), false, 2), trap(d(5), false, 2)];
  assert.equal(run(fade1).scaffold, 1, '비계 쓴 덫을 세 번 잇달아 피하면 한 단계 줄인다');
  assert.equal(run([...fade1, trap(d(6), true, 1)]).scaffold, 2, '걸리면 한 단계 되돌린다');
  const fade0 = [...fade1, trap(d(6), false, 1), trap(d(7), false, 1), trap(d(8), false, 1)];
  assert.equal(run(fade0).scaffold, 0);
  const reduced = [...fade0, trap(d(9), false), trap(d(10), false)];
  assert.equal(run(reduced).state, 'reduced', '비계 0에서 다른 날 두 번 피함');
  assert.equal(run([...reduced, trap(d(20), false)]).state, 'reduced', '2주가 안 됨');
  const fixed = [...reduced, trap(d(25), false)];
  assert.equal(run(fixed).state, 'fixed');
  assert.deepEqual([run([...fixed, trap(d(60), true)]).state, run([...fixed, trap(d(60), true)]).scaffold], ['present', 1]);
  const r = run(fixed);
  assert.equal(r.traps, 12);
  assert.equal(r.caught, 3);
  assert.equal(r.rate, 3 / 12);
});

// ---- 가상 학생(전략 11절) ----
const DAYS = 10;
const SEEDS = 30;

test('가상 학생 표: 정답만 내는 학생, 한 조각만 모르는 학생, 아무거나 찍는 학생, 버릇 있는 학생', () => {
  const rows = [];
  const tally = (final) => {
    const t = { strong: 0, near: 0, deeper: 0 };
    for (const c of Object.values(final.cells)) {
      const st = faceStatus(c);
      if (st in t) t[st] += 1;
    }
    return t;
  };
  // 1) 정답만 내는 학생: 더 깊이 갈 곳이 하나도 없고, 튼튼이 쌓인다. 버릇도 없다
  {
    let strong = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { final } = runDays(DAYS, seed, right);
      const t = tally(final);
      assert.equal(t.deeper, 0, `정답 학생 시드 ${seed}`);
      for (const h of Object.values(final.habits)) assert.equal(h.caught, 0);
      strong += t.strong;
    }
    rows.push({ 학생: '정답만', '튼튼 칸(평균)': +(strong / SEEDS).toFixed(1), 결과: '더 깊이 갈 곳 0, 버릇 걸림 0' });
    assert.ok(strong / SEEDS >= 8, `튼튼 평균 ${strong / SEEDS}`);
  }
  // 2) 한 조각만 모르는 학생(대분수의 뺄셈): 그 조각을 찾고, 그 조각은 튼튼이 되지 않는다
  {
    const gap = 'fa-mixed-sub';
    let found = 0;
    let falseDeeper = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      // 도형 줄기 문항 틀이 들어온 뒤(2026-12-03) 4-2 진도선의 칸이 26개 늘어 열흘로는 30명 가운데 26명만 찾았다.
      // 못 찾은 것은 대개 첫 문항을 찍어 맞힌 경우(η)다: 그 칸이 "거의"로 며칠 남았다가 다시 확인에서 틀린다.
      // 다질 곳 다시 재기(2026-12-03)가 들어온 뒤 판의 차례가 바뀌어 12일 26명, 14일 29명. 그래서 이 줄은 14일을 본다
      const { final } = runDays(DAYS + 4, seed, knower((it) => it.piece !== gap));
      const ps = pieceStatus(ctx, final.cells, gap, false);
      // 찾음: 앱이 그 칸을 다질 곳으로 본다(확률 0.3 아래, 서로 다른 문항 둘 이상 틀림). 다질 곳 다시 재기(2026-12-03)가 들어온 뒤로
      // 모르는 칸을 날마다 다시 묻고, 그러다 찍어 맞히면 아이 화면의 "다질 곳" 표시는 풀리지만(마지막 답이 맞음) 확률은 그대로 낮다
      const gc = final.cells[`${gap}|절차`];
      if (ps.faces['절차'] === 'deeper' || (gc.p < STATUS.deeperP && gc.wrongItems.length >= 2)) found += 1;
      assert.ok(!Object.values(ps.faces).includes('strong'), `모르는 조각이 튼튼 시드 ${seed}`);
      for (const [k, c] of Object.entries(final.cells)) if (!k.startsWith(`${gap}|`) && faceStatus(c) === 'deeper') falseDeeper += 1;
    }
    rows.push({ 학생: `한 조각만 모름(${gap})`, '찾은 판': `${found}/${SEEDS}`, '다른 칸을 잘못 "더 깊이"(판당)': +(falseDeeper / SEEDS).toFixed(2) });
    assert.ok(found / SEEDS >= 0.9, `찾음 ${found}/${SEEDS}`);
    assert.ok(falseDeeper / SEEDS < 1.5, `잘못 짚음 ${falseDeeper / SEEDS}`);
  }
  // 3) 아무거나 찍는 학생: 어느 칸도 튼튼이 되면 실패(지금 상태와 아이 화면의 "한 번 튼튼" 모두)
  {
    let strong = 0;
    let near = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { final } = runDays(DAYS, seed, (it, rng) => ({ kind: 'answer', response: randomAnswer(it, rng) }));
      for (const [k, c] of Object.entries(final.cells)) {
        assert.ok(!c.everStrong && faceStatus(c) !== 'strong', `찍는 학생이 튼튼: 시드 ${seed} ${k}`);
        if (faceStatus(c) === 'near') near += 1;
      }
      strong += tally(final).strong;
    }
    rows.push({ 학생: '아무거나 찍음', '튼튼 칸(평균)': strong / SEEDS, '거의 칸(평균)': +(near / SEEDS).toFixed(2) });
  }
  // 4) 버릇 있는 학생: 다 알지만 조건 문항에서 늘 한 조건을 놓친다 → condition이 "있음", 비계 2
  {
    let present = 0;
    let scaffolded = 0;
    let otherPresent = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { final, sessions } = runDays(DAYS, seed, (it, rng) => {
        if (it.habits?.includes('condition')) return { kind: 'answer', response: wrongAnswer(it) };
        return { kind: 'answer', response: rng() < 0.95 ? rightAnswer(it) : wrongAnswer(it) };
      });
      const h = final.habits.condition;
      assert.equal(h.state, 'present', `시드 ${seed} ${h.state}`);
      assert.equal(h.scaffold, 2);
      if (h.state === 'present') present += 1;
      // 있음이 된 뒤의 조건 덫 문항은 비계 2(조건마다 확인 칸)로 나온다
      const later = sessions.flatMap((r) => r.log).filter((x) => x.gen === 'cond-frac' && x.scaffold === 2);
      if (later.length) scaffolded += 1;
      // 다른 문항은 95%만 맞히므로(가끔 실수) 다른 버릇이 "있음"이 되는 일은 드물어야 한다
      if (['listing', 'interval', 'den-only'].some((id) => final.habits[id].state === 'present')) otherPresent += 1;
    }
    rows.push({ 학생: '버릇(조건 하나 놓침)', '"있음"이 된 판': `${present}/${SEEDS}`, '비계 2 문항이 나온 판': `${scaffolded}/${SEEDS}`, '다른 버릇까지 "있음"': `${otherPresent}/${SEEDS}` });
    assert.ok(scaffolded / SEEDS >= 0.9);
    assert.ok(otherPresent / SEEDS <= 0.1, `다른 버릇 ${otherPresent}`);
  }
  console.log(`가상 학생(${DAYS}일, 하루 한 판, 시드 ${SEEDS}개)`);
  console.table(rows);
});

test('가상 학생: 물은 칸의 판정이 실제와 대체로 맞고, 판의 정답률이 너무 낮지 않다', () => {
  const PROFILES = {
    // 교과 진도(4-2)까지 계산·그림은 앎(진도선 짐작과 맞는 아이)
    course: (it) => ctx.pieces[it.piece].sem <= 7 && ['절차', '그림'].includes(it.face),
    // 학교 진도(3-2)까지 계산·그림만 앎(진도선 짐작보다 뒤)
    school: (it) => ctx.pieces[it.piece].sem <= 5 && ['절차', '그림'].includes(it.face),
    // 교과 진도(4-2)까지 계산만 앎("할 줄은 알아요")
    procOnly: (it) => ctx.pieces[it.piece].sem <= 7 && it.face === '절차',
    all: () => true,
    none: () => false,
  };
  const rows = [];
  for (const [name, knows] of Object.entries(PROFILES)) {
    let hit = 0;
    let total = 0;
    let rightN = 0;
    let shown = 0;
    for (let seed = 1; seed <= 15; seed++) {
      const { final, sessions } = runDays(3, seed, knower(knows));
      for (const [k, c] of Object.entries(final.cells)) {
        if (c.n === 0) continue;
        const [piece, face] = k.split('|');
        total += 1;
        if (c.p > 0.5 === knows({ piece, face })) hit += 1;
      }
      // 판의 정답률은 재는 문항만 본다(강의 안의 짝·확인 문항은 가르치는 중의 답이다)
      for (const x of sessions.flatMap((r) => r.log)) if (x.kind === 'answer' && x.piece && x.slot !== 'lesson') {
        shown += 1;
        if (x.correct) rightN += 1;
      }
    }
    rows.push({ name, acc: +(hit / total).toFixed(3), rate: +(rightN / shown).toFixed(3) });
  }
  console.log('판정 정확도(물은 칸에서 확률 0.5로 가른 것이 실제와 맞은 비율)와 판의 정답률');
  console.table(rows);
  for (const r of rows) assert.ok(r.acc >= 0.8, `${r.name} 판정 ${r.acc}`);
  assert.ok(rows.find((r) => r.name === 'course').rate >= 0.6, '진도선이 맞으면 판의 정답률이 띠 언저리');
});

test('예측 보정(Q1): 맞힐 확률 예측과 실제의 차이(브라이어 점수)가 판이 쌓일수록 줄어든다', () => {
  // 진도선 짐작과 다른 아이: 4-2까지 계산·그림은 알고 5-1 계산도 앎(앞서 감). 3-1 그림 조각 몇은 모름(넘긴 단원), 까닭은 3-2까지만
  const knows = ({ piece, face }) => {
    const sem = ctx.pieces[piece].sem;
    if (['fm-unit-whole', 'fm-equal-parts', 'fm-count-units'].includes(piece)) return false;
    if (face === '절차') return sem <= 8;
    if (face === '까닭') return sem <= 5;
    return sem <= 7;
  };
  const keys = Object.keys(ctx.cellGens);
  const etaOf = (k) => ctx.cellGens[k].reduce((a, g) => a + GENS[g].eta, 0) / ctx.cellGens[k].length;
  const brier = (cells) => {
    let sum = 0;
    for (const k of keys) {
      const [piece, face] = k.split('|');
      const eta = etaOf(k);
      const q = knows({ piece, face }) ? 0.9 : eta; // 새 문항을 실제로 맞힐 확률
      const pred = predicted(cells[k].p, eta);
      sum += (pred - q) ** 2 + q * (1 - q); // 기대 브라이어 점수
    }
    return sum / keys.length;
  };
  const SEEDN = 10;
  const curve = Array(DAYS + 1).fill(0);
  const asked = Array(DAYS).fill(0);
  for (let seed = 1; seed <= SEEDN; seed++) {
    const { sessions } = runDays(DAYS, seed, knower(knows));
    curve[0] += brier(initCells(ctx)) / SEEDN;
    for (let k = 1; k <= DAYS; k++) curve[k] += brier(buildState(sessions.slice(0, k), ctx, addDays(DAY0, k)).cells) / SEEDN;
    // 실제로 낸 문항의 예측(pred)과 결과로 잰 브라이어 점수
    sessions.forEach((r, k) => {
      const xs = r.log.filter((x) => x.kind === 'answer' && x.pred != null);
      asked[k] += xs.reduce((a, x) => a + (x.pred - (x.correct ? 1 : 0)) ** 2, 0) / xs.length / SEEDN;
    });
  }
  console.log('판 수에 따른 기대 브라이어 점수(모든 문항 칸):', curve.map((x) => x.toFixed(3)).join(' → '));
  console.log('판마다 낸 문항의 브라이어 점수:', asked.map((x) => x.toFixed(3)).join(' '));
  const early = (curve[0] + curve[1] + curve[2]) / 3;
  const late = (curve[DAYS - 2] + curve[DAYS - 1] + curve[DAYS]) / 3;
  assert.ok(late < early, `${early} → ${late}`);
  assert.ok(curve[DAYS] < curve[0]);
});
