// 5단계 시험: 문제은행(채점, 28일 규칙, 지금 푸는 책·조각 없는 문항 빼기), 첫 풀이를 근거로, 보완 꾸러미, 덫 칸.
// 문제은행은 비공개다. 이 시험은 C:\Math\data\bank(이 저장소 밖)를 실행 중에 읽기만 하고, 문항 글을 이 파일에 적지 않는다.
// 그 폴더가 없으면(공개 저장소의 CI 등) 문제은행 시험은 건너뛴다.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { BANK, answerSpec, bookEvidence, canServe, firstDay, gradeBank, makeBank, serveDay, withBank } from '../src/core/bank.js';
import { makeItem } from '../src/core/items.js';
import { cellKey } from '../src/core/mapdata.js';
import { bayes } from '../src/core/model.js';
import { addDays, applyAnswer, buildState, faceStatus, initCells, pieceStatus } from '../src/core/state.js';
import { RULES, SLOTS, answer, createSession, nextItem, seen } from '../src/core/session.js';
import { createRng } from '../src/core/rng.js';
import { DAY0, ctx, knower, rightAnswer, runDays, startAt, wrongAnswer } from './sim.js';

const BANK_DIR = new URL('../../data/bank/', import.meta.url);
// 로컬 data/bank의 책들(없으면 시험을 건너뛴다). 책 이름은 공개 저장소에 적지 않는다
const existsBooks = () => {
  try {
    return readdirSync(BANK_DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  } catch {
    return [];
  }
};
const BOOKS = existsBooks();
const have = BOOKS.length > 0;
const skip = have ? false : '로컬 문제은행(data/bank)이 없어 건너뜀';
const rawFiles = () => BOOKS.map((b) => JSON.parse(readFileSync(new URL(`${b}.json`, BANK_DIR), 'utf8')));
const CURRENT = new Set(have ? rawFiles().filter((f) => f.book.current === true).map((f) => f.book.id) : []);
const loadBank = (edit) => {
  const files = rawFiles();
  if (edit) for (const f of files) for (const it of f.items) edit(it, f.book.id);
  return makeBank(files);
};

// ---- 정답으로 응답 만들기(문항 글은 쓰지 않는다. 정답 값에서 만든다) ----
const fmt = (v) => {
  if (v.d === 1n) return v.n.toString();
  const s = v.d.toString();
  if (/^10+$/.test(s)) {
    const k = s.length - 1;
    const t = v.n.toString().padStart(k + 1, '0');
    return `${t.slice(0, -k)}.${t.slice(-k)}`;
  }
  return null;
};
const fracResp = (v) => ({ w: 0, n: Number(v.n), d: Number(v.d) });
function slotRight(a) {
  if (a.t === 'sym') return a.s;
  if (a.t === 'frac') return fracResp(a.v);
  return fmt(a.v);
}
export function bankRight(it) {
  const s = it.spec;
  switch (s.kind) {
    case 'number':
      return { x: fmt(s.atoms[0].v) };
    case 'fraction':
      return fracResp(s.atoms[0].v);
    case 'choice':
      return { picked: s.atoms.map((a) => a.s) };
    default:
      return { list: s.atoms.map(slotRight) };
  }
}
function bankWrong(it) {
  const s = it.spec;
  const r = bankRight(it);
  switch (s.kind) {
    case 'number':
      return { x: (s.atoms[0].v.n / s.atoms[0].v.d + 1n).toString() };
    case 'fraction':
      return { ...r, n: r.n + 1 };
    case 'choice':
      return { picked: [s.options.find((o) => !r.picked.includes(o))] };
    case 'set':
      return { list: r.list.slice(1) };
    default: {
      const list = [...r.list];
      const a = s.atoms[0];
      list[0] = a.t === 'sym' ? s.slots[0].options.find((o) => o !== a.s) : a.t === 'frac' ? { ...list[0], n: list[0].n + 1 } : (a.v.n / a.v.d + 7n).toString();
      return { list };
    }
  }
}

// ---- (a) 채점 ----
test('문제은행 (a): 앱에서 낼 수 있는 문항은 모두 정답이면 맞음, 틀린 답이면 틀림. 분수는 같은 값이면 맞음', { skip }, () => {
  const bank = loadBank();
  const can = bank.items.filter((x) => x.spec);
  assert.ok(can.length > 500, `낼 수 있는 꼴 ${can.length}`);
  const kinds = new Set();
  for (const it of can) {
    kinds.add(it.spec.kind);
    assert.ok(BANK.kinds.includes(it.answerKind), it.id);
    const r = bankRight(it);
    assert.equal(gradeBank(it, r).correct, true, `맞는 답: ${it.id}`);
    assert.equal(gradeBank(it, bankWrong(it)).correct, false, `틀린 답: ${it.id}`);
    assert.equal(gradeBank(it, null).correct, false);
    if (it.spec.kind === 'fraction') {
      // 값이 같은 다른 꼴(약분 전, 대분수)
      assert.equal(gradeBank(it, { w: 0, n: r.n * 3, d: r.d * 3 }).correct, true, `약분 전: ${it.id}`);
      if (r.n > r.d) assert.equal(gradeBank(it, { w: Math.floor(r.n / r.d), n: r.n % r.d, d: r.d }).correct, true, `대분수: ${it.id}`);
    }
    if (it.spec.kind === 'set') {
      const g = gradeBank(it, bankWrong(it));
      assert.ok(g.tags.includes('missed-cases'), `빠뜨림 표시: ${it.id}`);
      const more = gradeBank(it, { list: [...r.list, ...r.list.slice(0, 1)] });
      assert.equal(more.correct, false);
      assert.ok(more.tags.includes('extra'));
      if (it.habits.includes('condition')) assert.ok(more.tags.includes('one-condition-missed'));
    }
    if (it.spec.kind === 'number' && !it.spec.kor) {
      // 단위 글자·쉼표를 붙여 적어도 같은 값이면 맞음
      assert.equal(gradeBank(it, { x: `${r.x}${it.spec.unit}` }).correct, true, `단위: ${it.id}`);
    }
  }
  for (const k of BANK.kinds) assert.ok(kinds.has(k), `꼴 ${k}`);
  // text 꼴은 앱에서 내지 않는다
  assert.ok(bank.items.filter((x) => x.answerKind === 'text').every((x) => !x.spec && !x.servable));
});

test('문제은행 (a): 답 꼴 읽기 — 분수 표시, 대분수 꼴, 만·억 꼴, 단위, 기호', () => {
  const spec = (answerKind, answer, text = '') => answerSpec({ answerKind, answer, text });
  assert.equal(gradeBank({ spec: spec('fraction', '[m:2|3/5]') }, { w: 0, n: 13, d: 5 }).correct, true);
  assert.equal(gradeBank({ spec: spec('fraction', '3 11/12') }, { w: 3, n: 11, d: 12 }).correct, true);
  assert.equal(gradeBank({ spec: spec('fraction', '1/2') }, { w: 0, n: 2, d: 4 }).correct, true);
  assert.equal(gradeBank({ spec: spec('fraction', '1/2') }, { w: 0, n: 2, d: 5 }).correct, false);
  assert.equal(gradeBank({ spec: spec('number', '1,325,260원') }, { x: '1325260' }).correct, true);
  assert.equal(gradeBank({ spec: spec('number', '120°') }, { x: '120' }).correct, true);
  assert.equal(gradeBank({ spec: spec('number', '1.6') }, { x: '1.60' }).correct, true);
  assert.equal(gradeBank({ spec: spec('number', '12345678987654321') }, { x: '12345678987654322' }).correct, false, '큰 수도 정확히');
  const m = spec('multi', ['6208만', '620억 8000만']);
  assert.equal(gradeBank({ spec: m }, { list: ['62080000', '620억 8000만'] }).correct, true);
  const c = spec('choice', '④');
  assert.deepEqual(c.options, ['①', '②', '③', '④', '⑤']);
  assert.equal(gradeBank({ spec: c }, { picked: ['④'] }).correct, true);
  assert.deepEqual(spec('choice', '>').options, ['>', '=', '<']);
  // 같은 값의 분수를 모두 적는 문항은 꼴까지 견준다
  const eq = spec('set', ['[f:2/3]', '[f:4/6]']);
  assert.equal(gradeBank({ spec: eq }, { list: [{ w: 0, n: 4, d: 6 }, { w: 0, n: 2, d: 3 }] }).correct, true);
  assert.equal(gradeBank({ spec: eq }, { list: [{ w: 0, n: 2, d: 3 }, { w: 0, n: 2, d: 3 }] }).correct, false);
  // 앱에서 채점할 수 없는 꼴
  assert.equal(spec('text', '…'), null);
  assert.equal(spec('number', '확인 못 함'), null);
  assert.equal(spec('multi', ['21 kg 400 g', '65 kg']), null);
});

// ---- (b) 28일 규칙, 지금 푸는 책·조각 없는 문항 빼기 ----
test('문제은행 (b): 첫 풀이 날짜 — 날까지 적힌 것만 그대로, 없거나 흐리면 2026-12-01', () => {
  assert.equal(firstDay({ date: '2026-12-02' }), '2026-12-02');
  assert.equal(firstDay({ date: '2026-09' }), BANK.defaultDay);
  assert.equal(firstDay({ date: '2026-09 이전(추정)' }), BANK.defaultDay);
  assert.equal(firstDay({ date: null }), BANK.defaultDay);
  assert.equal(firstDay({}), '2026-12-01');
});

test('문제은행 (b): 다시 낼 날은 달까지만 적힌 첫 풀이를 그 달 마지막 날로 센다', () => {
  assert.equal(serveDay({ date: '2026-12-02' }), '2026-12-02');
  assert.equal(serveDay({ date: '2026-10' }), '2026-10-31');
  assert.equal(serveDay({ date: '2026-09 이전(추정)' }), '2026-09-30');
  assert.equal(serveDay({ date: '2026-02' }), '2026-02-28');
  assert.equal(serveDay({ date: '2026-12' }), BANK.defaultDay, '아직 끝나지 않은 달은 기본 날을 넘지 않음');
  assert.equal(serveDay({ date: null }), BANK.defaultDay);
  const [it] = makeBank([{ book: { id: 'x' }, items: [{ id: 'x-1', answerKind: 'number', answer: '3', first: { date: '2026-10', result: '맞음' } }] }]).items;
  assert.equal(it.first.day, BANK.defaultDay, '근거 날짜는 그대로');
  assert.equal(canServe(it, '2026-11-27'), false);
  assert.equal(canServe(it, '2026-11-28'), true);
});

test('문제은행 (b): 첫 풀이가 있거나 앱에서 낸 문항은 28일 뒤에만, 지금 푸는 책(book.current)은 내지 않는다', { skip }, () => {
  const bank = loadBank();
  const it = bank.items.find((x) => x.servable && x.piece && !x.first);
  assert.ok(it);
  assert.equal(canServe(it, DAY0), true);
  assert.equal(canServe(it, DAY0, addDays(DAY0, -27)), false, '앱에서 낸 지 27일');
  assert.equal(canServe(it, DAY0, addDays(DAY0, -28)), true);
  const withFirst = { ...it, first: { result: '맞음', day: '2026-12-10' } };
  assert.equal(canServe(withFirst, addDays('2026-12-10', 27)), false);
  assert.equal(canServe(withFirst, addDays('2026-12-10', 28)), true);
  assert.ok(bank.items.filter((x) => CURRENT.has(x.book)).every((x) => !x.servable), '지금 푸는 책은 낼 수 없음');
  assert.ok(bank.items.some((x) => CURRENT.has(x.book) && x.spec), '꼴은 되지만 빼는 것');
});

/** 문제은행 문항엔 정답, 앱 문항엔 knower */
const withBankAnswers = (bank, knows) => {
  const k = knower(knows);
  return (it, rng) => (it.gen === 'bank' ? { kind: 'answer', response: bankRight(bank.byId[it.bank]) } : k(it, rng));
};

test('문제은행 (b): 심화 사다리 — "거의" 이상 조각에 깊이 2 → 3 → 4, 조각 없는 문항·지금 푸는 책·text는 내지 않고 28일 안에 되풀이하지 않는다', { skip }, () => {
  const bank = loadBank();
  const c = withBank(ctx, bank);
  let ladderN = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const { sessions, states } = runDays(8, seed, withBankAnswers(bank, (it) => ctx.pieces[it.piece].sem <= 7), c);
    const servedOn = {};
    sessions.forEach((rec, k) => {
      const { start } = states[k];
      const day = addDays(DAY0, k);
      const top = { ...start.ladder };
      for (const x of rec.log) {
        if (x.gen !== 'bank') continue;
        const it = bank.byId[x.bank];
        assert.ok(it.servable && it.piece && ctx.pieces[it.piece], x.bank);
        assert.ok(!CURRENT.has(it.book));
        assert.notEqual(it.answerKind, 'text');
        assert.ok(canServe(it, day, servedOn[x.bank] ?? null), `28일 규칙 ${x.bank}`);
        servedOn[x.bank] = day;
        if (x.slot !== 'ladder') continue;
        ladderN += 1;
        assert.ok(ctx.pieces[it.piece].sem <= ctx.progress.courseIdx, '교과 진도선과 그 아래');
        assert.ok(it.depth >= Math.max(2, (top[it.piece] ?? 0) + 1) && it.depth <= 4, `깊이 ${it.depth}, 맞힌 깊이 ${top[it.piece]}`);
        if (x.correct) top[it.piece] = Math.max(top[it.piece] ?? 0, it.depth);
      }
      assert.ok(rec.log.filter((x) => x.slot === 'ladder').length <= RULES.quota.ladder);
    });
  }
  assert.ok(ladderN >= 8, `사다리 문항 ${ladderN}`);
});

test('문제은행 (b): 사다리 문항이 모두 첫 풀이 27일 전이면 내지 않고, 28일이 지나면 낸다', { skip }, () => {
  const at = (days) => {
    // 깊이 1 문항은 첫 풀이에서 맞힘(조각이 "거의"가 되게), 깊이 2 이상은 첫 풀이에서 안 풂(근거는 아니지만 첫 풀이가 있는 문항)
    const bank = loadBank((it) => {
      it.first = { result: it.depth <= 1 ? '맞음' : '안 풂', date: addDays(DAY0, -days) };
    });
    const c = withBank(ctx, bank);
    const st = buildState([], c, DAY0);
    // 첫 풀이로 "거의"가 된 조각이 있어야 사다리가 열린다
    const near = Object.keys(bank.byPiece).filter((p) => ctx.pieces[p] && ctx.pieces[p].sem <= 7 && pieceStatus(c, st.cells, p, false).status !== 'open');
    assert.ok(near.length > 0);
    let s = createSession(c, 3, st);
    const out = [];
    for (let it = nextItem(c, s); it; it = nextItem(c, s)) {
      out.push(it);
      s = it.kind === 'show' ? seen(c, s, it) : answer(c, s, it, it.gen === 'bank' ? bankRight(bank.byId[it.bank]) : rightAnswer(it));
    }
    return out.filter((x) => x.gen === 'bank');
  };
  assert.equal(at(27).length, 0, '27일');
  assert.ok(at(28).length > 0, '28일');
});

// ---- (c) 첫 풀이를 근거로 ----
test('첫 풀이 (c): 조각이 붙은 첫 풀이는 그 조각·얼굴의 근거(세기 0.6, 출처 문제집), 날짜는 첫 풀이 날', { skip }, () => {
  const bank = loadBank();
  const c = withBank(ctx, bank);
  const ev = bookEvidence(c, bank);
  const placed = ev.filter((e) => e.piece);
  assert.ok(placed.length > 0);
  assert.ok(ev.every((e) => e.w === BANK.bookWeight && e.src === 'book'));
  assert.ok(ev.every((e) => e.day === firstDay({ date: rawFiles().flatMap((f) => f.items).find((x) => x.id === e.bank).first.date })));
  const st = buildState([], c, DAY0);
  const without = buildState([], ctx, DAY0);
  for (const e of placed) {
    const k = cellKey(e.piece, e.face);
    assert.ok(st.cells[k].src.book >= 1, k);
    assert.ok(st.cells[k].books.includes(e.bank));
    assert.ok(st.cells[k].n >= 1);
  }
  assert.equal(st.book, ev.length);
  assert.ok(Object.values(without.cells).every((x) => x.n === 0), '문제은행이 없으면 근거 없음');
  // 세기: 같은 답이라도 앱 문항 하나보다 약하다
  const e0 = placed.find((e) => e.correct);
  const a = initCells(ctx);
  const b = initCells(ctx);
  applyAnswer(ctx, a, e0);
  applyAnswer(ctx, b, { ...e0, src: undefined, w: 1, gen: 'bank' });
  const k = cellKey(e0.piece, e0.face);
  assert.ok(a[k].p > initCells(ctx)[k].p && a[k].p < b[k].p);
  assert.ok(Math.abs(a[k].p - bayes(initCells(ctx)[k].p, true, e0.eta, 0.1, BANK.bookWeight)) < 1e-12);
  // 맞음·틀림만 근거로 쓴다(덜 됨·안 풂·판단 보류는 아니다)
  const ids = new Set(ev.map((e) => e.bank));
  for (const it of bank.items) if (it.first && !['맞음', '틀림'].includes(it.first.result)) assert.ok(!ids.has(it.id), it.id);
});

test('첫 풀이 (c): 버릇 덫이 붙은 문항을 첫 풀이에서 틀린 것이 여럿이면 그 버릇이 후보 이상(조건 놓치기)', { skip }, () => {
  const bank = loadBank();
  const c = withBank(ctx, bank);
  const wrongCond = bank.items.filter((x) => x.first?.result === '틀림' && x.habits.includes('condition'));
  assert.ok(wrongCond.length >= 2, `조건 덫 문항의 첫 풀이 틀림 ${wrongCond.length}`);
  const st = buildState([], c, DAY0);
  assert.ok(['candidate', 'present', 'reduced', 'fixed'].includes(st.habits.condition.state), st.habits.condition.state);
  assert.equal(st.habits.condition.bookHits, wrongCond.length);
  // 문제집 근거만으로는 "있음"이 되지 않는다(덫으로 재기는 앱이 한다), 덫 칸 기록(traps)도 늘지 않는다
  for (const h of Object.values(st.habits)) {
    assert.notEqual(h.state, 'present');
    assert.equal(h.traps, 0);
  }
  // 후보가 된 버릇이 오늘의 판의 덫 칸으로 온다
  const s = createSession(c, 1, st);
  assert.ok(['candidate'].includes(st.habits[s.trap.habit].state), s.trap.habit);
});

// ---- (d) 보완 꾸러미 ----
const wrongRec = (k, gens) => ({
  seed: 100 + k,
  startedAt: startAt(k),
  log: gens.map(([gen, seed], i) => {
    const it = makeItem(gen, createRng(seed), `w${i}`);
    return { kind: 'answer', i, gen, params: it.params, response: wrongAnswer(it), correct: false, slot: 'course' };
  }),
});

function playAll(c, st, respond) {
  let s = createSession(c, 7, st);
  for (let it = nextItem(c, s); it; it = nextItem(c, s)) s = it.kind === 'show' ? seen(c, s, it) : answer(c, s, it, respond(it));
  return s;
}

test('보완 꾸러미 (d): 같은 면을 두 판 잇달아 틀리면 다음 판의 교과 진도 칸 앞에 ① 예제 보기 → ② 같은 틀 짝 문항 → ③ 같은 칸 다른 틀', () => {
  // 같은 문항을 두 판에서 틀림: 서로 다른 문항 둘이 아니라 "다질 곳"은 아니지만, 같은 면을 두 판 잇달아 틀렸다
  const sessions = [wrongRec(0, [['msub-in', 1]]), wrongRec(1, [['msub-in', 1]])];
  const st = buildState(sessions, ctx, addDays(DAY0, 2));
  const key = 'fa-mixed-sub|절차';
  assert.notEqual(faceStatus(st.cells[key]), 'deeper');
  assert.ok(st.fixNeeds.some((x) => x.key === key && x.reason === 'twice'), JSON.stringify(st.fixNeeds));
  const s = playAll(ctx, st, rightAnswer);
  const fix = s.log.filter((x) => x.slot === 'fix');
  assert.deepEqual(fix.map((x) => x.step), ['show', 'pair', 'other']);
  assert.deepEqual(fix.map((x) => x.kind), ['show', 'answer', 'answer']);
  assert.equal(fix[0].gen, 'msub-in', '틀렸던 틀의 "왜 그런지"');
  assert.equal(fix[1].gen, fix[0].gen, '같은 틀의 짝 문항');
  assert.notEqual(fix[2].gen, fix[1].gen);
  assert.ok(ctx.cellGens[key].includes(fix[2].gen), '같은 조각·얼굴의 다른 틀');
  for (const x of fix) assert.equal(cellKey(x.piece, x.face), key);
  // 차례: 다시 확인·미뤘던 것 뒤, 교과 진도 칸 앞
  const order = s.log.map((x) => SLOTS.indexOf(x.slot)).filter((k) => k >= 0);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  const firstCourse = s.log.findIndex((x) => x.slot === 'course');
  assert.ok(firstCourse < 0 || s.log.findIndex((x) => x.slot === 'fix') < firstCourse);
  // 예제 보기는 답이 아니다: 상태를 바꾸지 않는다
  // 보완 판의 답은 약하게(수업 직후): 같은 맞음이라도 보통 답보다 덜 오른다
  const pair = fix[1];
  const a = structuredClone(st.cells);
  const b = structuredClone(st.cells);
  applyAnswer(ctx, a, { gen: pair.gen, correct: true, day: addDays(DAY0, 2), key: 'x', lesson: true, w: BANK.lessonWeight });
  applyAnswer(ctx, b, { gen: pair.gen, correct: true, day: addDays(DAY0, 2), key: 'x' });
  assert.ok(a[key].p < b[key].p);
  assert.equal(a[key].n, st.cells[key].n, '보완 판의 맞음은 답한 수·튼튼의 근거로 세지 않는다');
  assert.equal(a[key].rightDays.length, st.cells[key].rightDays.length);
  // 다음 판: 꾸러미를 했으면(그 뒤 새로 틀리지 않으면) 다시 내지 않는다
  const rec = { seed: 7, startedAt: startAt(2), log: s.log };
  const st2 = buildState([...sessions, rec], ctx, addDays(DAY0, 3));
  assert.ok(!st2.fixNeeds.some((x) => x.key === key));
});

test('보완 꾸러미 (d): 지금 "다질 곳"(서로 다른 문항 둘을 틀림)이 되면 다음 판에 생기고, 마지막 답이 맞았으면 생기지 않는다', () => {
  const key = 'fa-same-den|절차';
  const st = buildState([wrongRec(0, [['add-in', 1], ['sub-in', 2]])], ctx, addDays(DAY0, 1));
  assert.equal(faceStatus(st.cells[key]), 'deeper');
  assert.equal(st.fixNeeds[0].key, key);
  assert.equal(st.fixNeeds[0].reason, 'deeper');
  const s = playAll(ctx, st, wrongAnswer);
  const fix = s.log.filter((x) => x.slot === 'fix');
  assert.deepEqual(fix.map((x) => x.step), ['show', 'pair', 'other']);
  assert.ok(fix.every((x) => cellKey(x.piece, x.face) === key));
  // 한 번 틀리고 다음 판에 맞힘 → 두 판 잇달아 틀린 것이 아니다
  const okLater = { seed: 9, startedAt: startAt(1), log: [{ kind: 'answer', i: 0, gen: 'msub-in', params: makeItem('msub-in', createRng(5), 'r').params, response: rightAnswer(makeItem('msub-in', createRng(5), 'r')), slot: 'course' }] };
  const st3 = buildState([wrongRec(0, [['msub-in', 1]]), okLater], ctx, addDays(DAY0, 2));
  assert.ok(!st3.fixNeeds.some((x) => x.key === 'fa-mixed-sub|절차'));
});

test('보완 꾸러미 (d): 그 칸에 다른 틀이 없으면 ③은 같은 조각·얼굴의 문제은행 문항(있을 때)', { skip }, () => {
  const bank = loadBank();
  const c = withBank(ctx, bank);
  // 문제은행 문항이 있고 앱 틀이 하나뿐인 칸
  const key = Object.keys(ctx.cellGens).find((k) => ctx.cellGens[k].length === 1 && (bank.byPiece[k.split('|')[0]] ?? []).some((x) => x.servable && x.face === k.split('|')[1]));
  assert.ok(key, '그런 칸');
  const gen = ctx.cellGens[key][0];
  const st = buildState([wrongRec(0, [[gen, 1]]), wrongRec(1, [[gen, 2]])], c, addDays(DAY0, 2));
  assert.ok(st.fixNeeds.some((x) => x.key === key), JSON.stringify(st.fixNeeds.slice(0, 2)));
  const s = createSession(c, 5, { ...st, fixNeeds: st.fixNeeds.filter((x) => x.key === key) });
  assert.equal(s.fix.key, key);
  assert.ok(s.fix.otherBank);
  assert.equal(s.fix.steps.at(-1), 'other');
});

// ---- (e) 덫 칸 ----
test('덫 칸 (e): 판마다 버릇 덫 문항이 늘 하나 있다(판 길이에 밀려 빠지지 않는다)', () => {
  const profiles = [
    (it, rng) => ({ kind: 'answer', response: rng() < 0.5 ? rightAnswer(it) : wrongAnswer(it) }),
    knower((it) => ctx.pieces[it.piece].sem <= 7),
    (it) => ({ kind: 'answer', response: rightAnswer(it) }),
  ];
  let n = 0;
  profiles.forEach((respond, pi) => {
    for (let seed = 1; seed <= 6; seed++) {
      const { sessions, states } = runDays(5, seed + pi * 50, respond);
      sessions.forEach((rec, k) => {
        const trap = states[k].state.trap;
        assert.ok(trap, `덫 버릇이 정해짐 ${pi}/${seed}/${k}`);
        assert.ok(rec.log.some((x) => (x.habits ?? []).includes(trap.habit)), `덫 문항 ${pi}/${seed}/${k} ${trap.habit}`);
        n += 1;
      });
    }
  });
  assert.ok(n >= 90);
});

test('덫 칸 (e): 문제은행이 붙어 사다리·보완 꾸러미가 자리를 차지해도 덫 문항이 빠지지 않는다', { skip }, () => {
  const bank = loadBank();
  const c = withBank(ctx, bank);
  for (let seed = 1; seed <= 4; seed++) {
    const { sessions, states } = runDays(6, seed, withBankAnswers(bank, (it) => ctx.pieces[it.piece].sem <= 6 && it.face !== '까닭'), c);
    sessions.forEach((rec, k) => {
      const trap = states[k].state.trap;
      assert.ok(trap);
      assert.ok(rec.log.some((x) => (x.habits ?? []).includes(trap.habit)), `${seed}/${k}`);
      // 정규 자리만 센다(다시 재기·강의 단계는 판 길이에 더해진다)
      assert.ok(rec.log.filter((x) => x.slot !== 'warm' && !x.lessonStep && x.slot !== 'probe').length <= RULES.maxItems);
    });
  }
});

test('아이 화면에 가는 것(판 끝 요약)에는 출처·점수가 없다', { skip }, async () => {
  const { summary } = await import('../src/core/session.js');
  const bank = loadBank();
  const c = withBank(ctx, bank);
  const { states } = runDays(2, 3, withBankAnswers(bank, () => true), c);
  const sum = summary(c, states[1].state);
  const text = JSON.stringify({ seen: sum.seen, pieces: sum.pieces, next: sum.next });
  assert.ok(!/book|bank|문제집|correct|\d/.test(text.replace(/"[a-z0-9-]+\|/g, '')), text);
});
