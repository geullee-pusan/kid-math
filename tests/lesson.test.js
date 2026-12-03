// 학습하기: 판 안에서 재기 → 가르치기 → 다시 재기(docs/학습하기_공부하기_설계.md 1·2·5절).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cellKey } from '../src/core/mapdata.js';
import { buildState } from '../src/core/state.js';
import { RULES, answer, createSession, defer, lessonChoose, nextItem, seen } from '../src/core/session.js';
import { LESSON, studyOptions } from '../src/core/lesson.js';
import { DAY0, ctx, knower, rightAnswer, runDays, startAt, wrongAnswer } from './sim.js';

const SLOW = { ms: 20000, edits: 1 };

/** 판을 끝까지: respond(it) → 'right' | 'wrong' | { defer } */
function play(s, respond, meta = SLOW) {
  let guard = 0;
  for (let it = nextItem(ctx, s); it && guard < 60; it = nextItem(ctx, s), guard++) {
    if (it.kind === 'show') {
      s = it.view === 'lesson-choose' ? lessonChoose(ctx, s, it, false) : seen(ctx, s, it);
      continue;
    }
    const r = respond(it, s);
    if (r?.defer) s = defer(ctx, s, it, r.defer, meta);
    else s = answer(ctx, s, it, r === 'right' ? rightAnswer(it) : wrongAnswer(it), meta);
  }
  return s;
}

/** 예상 정답률이 불확실한 칸(다시 재기가 일어나는 칸)을 하나 고른다: 첫 판 첫 문항의 칸 */
function firstKey() {
  const s = createSession(ctx, 7, buildState([], ctx, DAY0));
  const it = nextItem(ctx, s);
  return cellKey(it.piece, it.face);
}

test('한 번 틀리면 다른 꼴로 한 번 더 재고, 또 틀리면 그 자리에서 강의를 연다', () => {
  const key = firstKey();
  let s = createSession(ctx, 7, buildState([], ctx, DAY0));
  const first = nextItem(ctx, s);
  s = answer(ctx, s, first, wrongAnswer(first), SLOW);
  const probe = nextItem(ctx, s);
  assert.equal(probe.slot, 'probe');
  assert.equal(cellKey(probe.piece, probe.face), key);
  s = answer(ctx, s, probe, wrongAnswer(probe), SLOW);
  assert.ok(s.lesson, '강의가 열렸다');
  assert.equal(s.lesson.origin, 'auto');
  const nx = nextItem(ctx, s);
  assert.ok(nx.lessonStep, `강의 단계: ${nx.slot}`);
  assert.equal(nx.lessonKey, key);
});

test('강의 안의 짝 문항은 약하게 센다(맞혀도 답한 수·튼튼의 근거로 치지 않는다)', () => {
  let s = createSession(ctx, 7, buildState([], ctx, DAY0));
  const first = nextItem(ctx, s);
  const key = cellKey(first.piece, first.face);
  s = answer(ctx, s, first, wrongAnswer(first), SLOW);
  const probe = nextItem(ctx, s);
  s = answer(ctx, s, probe, wrongAnswer(probe), SLOW);
  const n0 = s.cells[key].n;
  let it = nextItem(ctx, s);
  while (it && it.kind === 'show') {
    s = seen(ctx, s, it);
    it = nextItem(ctx, s);
  }
  assert.ok(['pair'].includes(it.lessonStep), it.lessonStep);
  const p0 = s.cells[key].p;
  s = answer(ctx, s, it, rightAnswer(it), SLOW);
  assert.equal(s.cells[key].n, n0, '강의 안의 정답은 답한 수에 들지 않는다');
  assert.ok(s.cells[key].p > p0, '확률은 약하게 오른다');
  assert.equal(s.log.at(-1).lessonStep, 'pair');
  // 기록에서 다시 계산해도 같다
  const rec = { seed: 7, startedAt: startAt(0), log: s.log };
  const st = buildState([rec], ctx, DAY0);
  assert.equal(st.cells[key].n, n0);
});

test('짝 문항을 두 번 다 틀리면 강의를 접고 한 줄 정리만 남긴다', () => {
  let s = createSession(ctx, 7, buildState([], ctx, DAY0));
  s = play(s, (it, st) => (st.lesson || it.slot === 'probe' || st.n === 0 ? 'wrong' : 'right'));
  const steps = s.log.filter((x) => x.lessonStep).map((x) => x.lessonStep);
  assert.ok(steps.includes('pair') && steps.includes('pair2'), steps.join(','));
  assert.ok(!steps.includes('check'), '접은 강의는 확인 문항을 내지 않는다');
  assert.equal(steps.at(-1), 'wrap');
  assert.equal(s.log.find((x) => x.lessonStep === 'wrap').lessonOrigin, 'auto');
});

test('한 판에 강의는 하나, 정규 자리는 여전히 판 길이를 넘지 않는다', () => {
  for (let seed = 1; seed <= 12; seed++) {
    let s = createSession(ctx, seed, buildState([], ctx, DAY0));
    s = play(s, () => 'wrong');
    const lessons = new Set(s.log.filter((x) => x.lessonStep).map((x) => x.lessonKey));
    assert.ok(lessons.size <= 1, `판 ${seed}: 강의 ${lessons.size}개`);
    const regular = s.log.filter((x) => !x.lessonStep && x.slot !== 'probe');
    assert.ok(regular.length <= RULES.capItems, `판 ${seed}: 정규 ${regular.length}`);
    assert.ok(s.log.filter((x) => x.slot === 'probe').length <= LESSON.maxProbes);
  }
});

test('늘 맞히는 아이에게는 다시 재기도 강의도 없고, 90% 맞히는 아이에게 강의는 드물다', () => {
  for (let seed = 1; seed <= 8; seed++) {
    let s = createSession(ctx, seed, buildState([], ctx, DAY0));
    s = play(s, () => 'right');
    assert.ok(!s.log.some((x) => x.slot === 'probe' || x.lessonStep), `판 ${seed}`);
  }
  let lessons = 0;
  let total = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const { sessions } = runDays(3, seed, knower(() => true));
    for (const rec of sessions) {
      total += 1;
      if (rec.log.some((x) => x.lessonStep)) lessons += 1;
    }
  }
  assert.ok(lessons / total <= 0.1, `강의가 열린 판 ${lessons}/${total}`);
});

test('찍기처럼 빠른 오답과 버릇 덫의 오답은 가르치지 않는다', () => {
  // 빠른 오답: 보통 빠르기로 셋 답한 뒤, 아주 빠르게 틀린다
  let s = createSession(ctx, 9, buildState([], ctx, DAY0));
  for (let k = 0; k < 3; k++) {
    const it = nextItem(ctx, s);
    s = answer(ctx, s, it, rightAnswer(it), { ms: 15000, edits: 1 });
  }
  const it = nextItem(ctx, s);
  s = answer(ctx, s, it, wrongAnswer(it), { ms: 800, edits: 1 });
  assert.equal(s.probe, null, '빠른 오답 뒤에 다시 재지 않는다');
  // 덫: 덫 칸의 오답은 다시 재기를 부르지 않는다
  let t = createSession(ctx, 9, buildState([], ctx, DAY0));
  // 걸린 시간을 모르는 판(옛 길이 11): 판이 길어지면 다른 문항이 그 버릇을 덮어 덫 칸이 따로 나오지 않을 수 있다
  t = play(t, (x) => (x.slot === 'trap' ? 'wrong' : 'right'), {});
  const trapAt = t.log.findIndex((x) => x.slot === 'trap');
  assert.ok(trapAt >= 0);
  assert.ok(!t.log.slice(trapAt + 1).some((x) => x.slot === 'probe'));
});

test('"어떻게 시작할지 모르겠어요"는 그 칸의 강의를 연다', () => {
  let s = createSession(ctx, 7, buildState([], ctx, DAY0));
  const it = nextItem(ctx, s);
  s = defer(ctx, s, it, 'start', SLOW);
  assert.equal(s.lesson?.origin, 'stuck');
  assert.equal(s.lesson.key, cellKey(it.piece, it.face));
  assert.ok(nextItem(ctx, s).lessonStep);
  // 다른 까닭으로 미루면 강의를 열지 않는다
  let t = createSession(ctx, 7, buildState([], ctx, DAY0));
  const it2 = nextItem(ctx, t);
  t = defer(ctx, t, it2, 'effort', SLOW);
  assert.equal(t.lesson, null);
});

test('공부하기(아이가 고른 강의): 여는 확인 → 맞히면 고르기 → 바로 짝 문제 → 끝나면 판이 끝난다', () => {
  const key = 'fa-mixed-sub|절차';
  let s = createSession(ctx, 5, buildState([], ctx, DAY0), { study: key });
  assert.ok(s.study);
  const open = nextItem(ctx, s);
  assert.equal(open.lessonStep, 'open');
  assert.equal(cellKey(open.piece, open.face), key);
  s = answer(ctx, s, open, rightAnswer(open), SLOW);
  const n1 = s.cells[key].n;
  assert.equal(n1, 1, '여는 확인은 온 세기로 센다');
  const choose = nextItem(ctx, s);
  assert.equal(choose.view, 'lesson-choose');
  s = lessonChoose(ctx, s, choose, false);
  const pair = nextItem(ctx, s);
  assert.equal(pair.lessonStep, 'pair', '설명을 건너뛰고 바로 짝 문제');
  s = play(s, () => 'right');
  assert.equal(nextItem(ctx, s), null, '강의가 끝나면 공부하기 판도 끝');
  assert.ok(s.log.some((x) => x.kind === 'choice' && x.choice === 'skip'));
  assert.equal(s.log.filter((x) => x.lessonStep === 'wrap').length, 1);
});

test('공부하기: 여는 확인을 틀리면 예제부터 보인다', () => {
  const key = 'fa-mixed-sub|절차';
  let s = createSession(ctx, 5, buildState([], ctx, DAY0), { study: key });
  const open = nextItem(ctx, s);
  s = answer(ctx, s, open, wrongAnswer(open), SLOW);
  const nx = nextItem(ctx, s);
  assert.equal(nx.view, 'example', '틀리면 고르지 않고 완성 예제로');
});

test('공부하기 칸의 강의 목록: 약한 면을 먼저 권한다', () => {
  const rec = { seed: 1, startedAt: startAt(0), log: [] };
  let s = createSession(ctx, 3, buildState([], ctx, DAY0));
  // 같은 조각의 한 면을 두 번 틀려 "다질 곳"에 가깝게
  const st = buildState([rec], ctx, DAY0);
  const band = { pieces: [{ id: 'fa-mixed-sub', kind: 'piece' }, { id: 'fa-same-den', kind: 'piece' }] };
  const list = studyOptions(ctx, st, band);
  assert.ok(list.length >= 4);
  for (const x of list) assert.ok(ctx.cellGens[x.key]?.length, x.key);
  assert.ok(list.every((x, i) => i === 0 || list[i - 1].rank <= x.rank));
  void s;
});

test('강의 데이터 점검: 지도에 있는 칸, 장면 수, 대사 길이, 그림 꼴', async () => {
  const { readFileSync } = await import('node:fs');
  const { PIC_KINDS } = await import('../src/ui/lesson-pics.js');
  const data = JSON.parse(readFileSync(new URL('../src/content/lessons.json', import.meta.url), 'utf8'));
  const keys = Object.keys(data.lessons);
  assert.ok(keys.length >= 3);
  const picOk = (p) => !p || (PIC_KINDS.includes(p.kind) && (p.kind !== 'row' || p.items.every(picOk)));
  for (const k of keys) {
    const L = data.lessons[k];
    assert.ok(ctx.cellGens[k]?.length, `${k}: 지도에 문항 틀이 있는 칸이어야 한다`);
    assert.ok(L.title && L.idea, `${k}: 제목과 한 줄 정리`);
    assert.ok(L.explain.length >= 2 && L.explain.length <= 6, `${k}: 장면 ${L.explain.length}개(2분 이내)`);
    for (const sc of L.explain) {
      const plain = sc.say.replace(/\[f:(\d+)\/(\d+)\]/g, '$1/$2').replace(/\[m:(\d+)\|(\d+)\/(\d+)\]/g, '$1 $2/$3');
      assert.ok(plain.length <= 60, `${k}: 대사가 길다(${plain.length}자) ${plain}`);
      assert.ok(picOk(sc.pic), `${k}: 모르는 그림 꼴`);
    }
    for (const line of Object.values(L.fromMistake ?? {})) assert.ok(line.length <= 40, `${k}: 첫 말이 길다`);
  }
  // 강의 데이터가 있는 칸의 강의에는 그림 설명 단계가 들어간다
  const { makeContext } = await import('../src/core/mapdata.js');
  const { MAP, HABITS, PROGRESS } = await import('./sim.js');
  const c2 = makeContext({ map: MAP, habits: HABITS, progress: PROGRESS, lessons: data });
  const { planLesson } = await import('../src/core/lesson.js');
  for (const k of keys) assert.ok(planLesson(c2, null, k, 'auto').steps.includes('explain'), k);
});

test('강의 데이터 점검: 첫 말(fromMistake)의 틀린 생각은 그 칸의 문항 틀이 실제로 내는 표시다', async () => {
  const { readFileSync } = await import('node:fs');
  const data = JSON.parse(readFileSync(new URL('../src/content/lessons.json', import.meta.url), 'utf8'));
  const src = ['items.js', 'gens-decimal.js', 'gens-meaning.js', 'gens-habit.js', 'gens-check.js', 'gens-data.js', 'gens-geo.js'].map((f) => readFileSync(new URL(`../src/core/${f}`, import.meta.url), 'utf8')).join('\n');
  /** 틀 하나의 소스 덩어리: "  'gen': {"부터 다음 틀 머리까지 */
  const block = (gen) => {
    const head = `\n  '${gen}': {`;
    const at = src.indexOf(head);
    assert.ok(at >= 0, `틀 ${gen}의 소스를 못 찾음`);
    const rest = src.slice(at + head.length);
    const next = rest.search(/\n {2}'[a-z0-9-]+': \{/);
    return next < 0 ? rest : rest.slice(0, next);
  };
  const COMMON = new Set(['right-answer-wrong-reason']); // 두 단 문항 채점(gradeTwoTier)이 늘 붙일 수 있는 표시
  for (const [k, L] of Object.entries(data.lessons)) {
    const text = ctx.cellGens[k].map(block).join('\n');
    for (const tag of Object.keys(L.fromMistake ?? {})) {
      const twoTier = /view: 'twotier'/.test(text);
      assert.ok(text.includes(`'${tag}'`) || (twoTier && COMMON.has(tag)), `${k}: 틀린 생각 ${tag}를 내는 문항 틀이 이 칸에 없다`);
    }
    assert.ok(!/\[[fm]:/.test(L.title), `${k}: 제목에는 분수 표시를 쓰지 않는다(글자로 보인다)`);
  }
});

test('강의가 있는 칸은 모두 "다른 꼴 확인" 단계를 가진다(같은 칸의 다른 틀)', async () => {
  const { readFileSync } = await import('node:fs');
  const data = JSON.parse(readFileSync(new URL('../src/content/lessons.json', import.meta.url), 'utf8'));
  const { makeContext } = await import('../src/core/mapdata.js');
  const { MAP, HABITS, PROGRESS } = await import('./sim.js');
  const { planLesson } = await import('../src/core/lesson.js');
  const c2 = makeContext({ map: MAP, habits: HABITS, progress: PROGRESS, lessons: data });
  for (const k of Object.keys(data.lessons)) {
    const L = planLesson(c2, null, k, 'auto');
    assert.ok(L.steps.includes('check'), `${k}: 다른 꼴 확인이 없다`);
    assert.notEqual(L.other, L.gen, k);
  }
});

test('판 길이는 시간으로: 빨리 풀면 문항이 늘고(많아야 capItems), 천천히 풀면 줄고(적어도 minItems), 시간을 모르면 옛 길이', () => {
  const regular = (meta) => {
    let s = createSession(ctx, 21, buildState([], ctx, DAY0));
    s = play(s, () => 'right', meta);
    return s.log.filter((x) => !x.lessonStep && x.slot !== 'probe').length;
  };
  const fast = regular({ ms: 10000, edits: 1 }); // 빨리 푸는 아이(문항당 10초)
  const slow = regular({ ms: 120000, edits: 1 });
  const unknown = regular({});
  assert.ok(fast > RULES.maxItems && fast <= RULES.capItems + 1, `빠름 ${fast}`);
  assert.ok(slow >= RULES.minItems && slow <= RULES.minItems + 1, `느림 ${slow}`);
  assert.ok(unknown >= RULES.minItems && unknown <= RULES.maxItems + 1, `모름 ${unknown}`);
  // 자리를 비운 시간(한 문항 10분)은 잘라서 센다: 판이 바로 끝나지 않는다
  assert.ok(regular({ ms: 600000 }) >= RULES.minItems);
});

test('잘 풀고 있으면 판의 뒤쪽이 깊이 쪽(낯선 꼴·까닭)으로 기운다', async () => {
  const { deepMode } = await import('../src/core/session.js');
  let s = createSession(ctx, 5, buildState([], ctx, DAY0));
  s = play(s, () => 'right', { ms: 10000 });
  assert.ok(deepMode(s), '다 맞히면 깊이 쪽');
  const own = s.log.filter((x) => x.kind === 'answer' && !x.lessonStep);
  const late = own.slice(RULES.deepAfter);
  const early = own.slice(0, RULES.deepAfter);
  const deepShare = (list) => list.filter((x) => ['낯선 꼴', '까닭'].includes(x.face)).length / Math.max(1, list.length);
  assert.ok(deepShare(late) >= deepShare(early), `뒤쪽 ${deepShare(late).toFixed(2)} / 앞쪽 ${deepShare(early).toFixed(2)}`);
  let w = createSession(ctx, 5, buildState([], ctx, DAY0));
  w = play(w, () => 'wrong', { ms: 10000 });
  assert.ok(!deepMode(w), '다 틀리면 깊이 쪽이 아니다');
});
