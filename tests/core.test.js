import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GENS, gradeItem, makeItem, allMixed } from '../src/core/items.js';
import { UNITS, bayes, info, predicted, priors, update } from '../src/core/model.js';
import { RULES, answer, candidates, createSession, defer, isDone, nextItem, startProbs, summary } from '../src/core/session.js';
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

test('확률 계산: 맞으면 오르고 틀리면 내려간다, 정보는 0 이상', () => {
  for (const p of [0.1, 0.5, 0.9]) {
    assert.ok(bayes(p, true, 0.25) > p);
    assert.ok(bayes(p, false, 0.25) < p);
    assert.ok(info(p, 0.25) >= 0);
  }
  assert.ok(predicted(1, 0.25) > predicted(0, 0.25));
});

test('이해는 아래로 번지지 않는다: 까닭을 맞혀도 선수 단위는 그대로', () => {
  const p = priors();
  const q = update(p, 'U6', true, 0.08);
  assert.equal(q.U5, p.U5);
  const r = update(p, 'U8', true, 0.03); // 절차 → 절차는 약하게 번진다
  assert.ok(r.U7 > p.U7 && r.U7 < update(p, 'U7', true, 0.03).U7);
});

test('판 흐름: 처음은 쉬운 시작, 길이 제한, 같은 판에서 같은 단위는 두 번까지', () => {
  for (let seed = 1; seed <= 50; seed++) {
    let s = createSession(seed);
    let first = true;
    let guard = 0;
    while (!isDone(s) && guard++ < 40) {
      const it = nextItem(s);
      if (!it) break;
      if (first) assert.equal(it.gen, 'pairsum');
      first = false;
      s = answer(s, it, rightAnswer(it));
    }
    assert.ok(s.n <= RULES.maxItems + 1);
    for (const [u, k] of Object.entries(s.asked)) assert.ok(k <= RULES.maxPerUnit, u);
  }
});

test('"나중에": 틀린 증거로 치지 않고, 다른 문항이 지난 뒤 다른 틀로 돌아온다', () => {
  let s = createSession(11);
  s = answer(s, nextItem(s), rightAnswer(nextItem(s)));
  const it = nextItem(s);
  const before = s.probs[it.unit];
  s = defer(s, it, 'start');
  assert.equal(s.probs[it.unit], before);
  assert.ok(!candidates(s).some((c) => c.unit === it.unit), '바로 다시 묻지 않는다');
  let back = null;
  for (let k = 0; k < 8 && !isDone(s); k++) {
    const nx = nextItem(s);
    if (nx.unit === it.unit) {
      back = nx;
      break;
    }
    s = answer(s, nx, rightAnswer(nx));
  }
  if (back && (GENS[it.gen] && Object.values(GENS).filter((g) => g.unit === it.unit).length > 1)) assert.notEqual(back.gen, it.gen);
});

test('잇달아 두 번 틀리면 다음은 쉬운 문항이다', () => {
  let s = createSession(21);
  s = answer(s, nextItem(s), rightAnswer(nextItem(s)));
  for (let k = 0; k < 2; k++) {
    const it = nextItem(s);
    s = answer(s, it, wrongAnswer(it));
  }
  const easy = nextItem(s);
  const c = candidates(s).find((x) => x.gen === easy.gen);
  assert.ok(easy.gen === 'pairsum' || (c && c.ps >= RULES.easyFloor));
});

test('판 끝 요약에는 맞음·틀림이 없다', () => {
  let s = createSession(5);
  while (!isDone(s)) {
    const it = nextItem(s);
    if (!it) break;
    s = answer(s, it, s.n % 2 ? rightAnswer(it) : wrongAnswer(it));
  }
  const sum = summary(s);
  const text = JSON.stringify({ seen: sum.seen, next: sum.next });
  assert.ok(!/correct|true|false/.test(text));
});

// 가상 학생(전략 17.5절 3번). 아는 단위는 90% 맞히고, 모르는 단위는 몰라도 맞힐 확률(eta)만큼 맞힌다.
function simulate(known, seed, avoid = []) {
  const rng = createRng(seed * 31 + 7);
  let s = createSession(seed);
  let shown = 0;
  let right = 0;
  while (!isDone(s)) {
    const it = nextItem(s);
    if (!it) break;
    if (it.unit && avoid.includes(UNITS[it.unit].face)) {
      s = defer(s, it, 'effort');
      continue;
    }
    const knows = !it.unit || known.has(it.unit);
    const ok = knows ? rng() < 0.9 : rng() < it.eta;
    shown += 1;
    if (ok) right += 1;
    s = answer(s, it, ok ? rightAnswer(it) : wrongAnswer(it));
  }
  return { s, rate: right / Math.max(1, shown) };
}

const PROFILES = {
  // 3학년 분수를 배웠고 4학년 2학기 분수 덧셈·뺄셈 절차는 아직, 까닭은 비어 있음
  school: new Set(['U1', 'U2', 'U3', 'U4', 'U7', 'U11']),
  // 절차는 다 되는데 그림·까닭이 비어 있음("할 줄은 알아요")
  procOnly: new Set(['U3', 'U4', 'U7', 'U8', 'U9', 'U11', 'U12']),
  // 다 앎
  all: new Set(Object.keys(UNITS)),
  // 거의 모름
  none: new Set(['U1']),
};

test('가상 학생: 물은 단위의 판정이 실제와 대체로 맞고, 판의 정답률이 너무 낮지 않다', () => {
  const rows = [];
  for (const [name, known] of Object.entries(PROFILES)) {
    let hit = 0;
    let total = 0;
    let rates = 0;
    const N = 60;
    for (let seed = 1; seed <= N; seed++) {
      const { s, rate } = simulate(known, seed);
      rates += rate;
      for (const u of Object.keys(s.asked)) {
        total += 1;
        if (s.probs[u] > 0.5 === known.has(u)) hit += 1;
      }
    }
    rows.push({ name, acc: +(hit / total).toFixed(3), rate: +(rates / N).toFixed(3), askedPerRun: +(total / N).toFixed(1) });
  }
  console.log('가상 학생 결과', rows);
  for (const r of rows) assert.ok(r.acc >= 0.8, `${r.name} 판정 ${r.acc}`);
  assert.ok(rows.find((r) => r.name === 'school').rate >= 0.5);
});

test('가상 학생: 까닭을 늘 미루는 아이 — 까닭 단위는 판정하지 않고 남는다', () => {
  const { s } = simulate(PROFILES.all, 3, ['까닭']);
  for (const u of ['U6', 'U10']) {
    assert.ok(!s.asked[u], `${u}는 답한 적이 없다`);
    assert.ok(s.probs[u] > 0.15 && s.probs[u] < 0.85, `${u}는 아직 모름으로 남는다`);
  }
  assert.ok(s.log.some((x) => x.kind === 'defer' && x.reason === 'effort'));
});

test('경계 문항: 오른쪽 대분수의 분자는 0이 아니다', () => {
  for (let s = 0; s < SEEDS; s++) {
    const it = makeItem('bound-mixed', createRng(s), 'b');
    assert.ok(it.params.c > 0 && it.params.c < it.params.d);
  }
});

test('빈 면은 판마다 한 번은 묻는다: 학교에서 배운 아이에게도 까닭 문항이 나온다', () => {
  let withWhy = 0;
  const N = 60;
  for (let seed = 1; seed <= N; seed++) {
    const { s } = simulate(PROFILES.school, seed);
    if (s.log.some((x) => x.unit && UNITS[x.unit].face === '까닭')) withWhy += 1;
  }
  assert.ok(withWhy / N >= 0.95, `까닭이 나온 판 ${withWhy}/${N}`);
});

test('두 단 문항: 답은 틀리고 까닭은 맞으면 약한 증거(절반 세기)', () => {
  const it = makeItem('why-borrow', createRng(7), 'w');
  const p = it.params;
  const g = gradeItem(it, { answer: p.options.findIndex((o) => o.key === 'borrow-10'), reason: p.reasons.indexOf('ok') });
  assert.equal(g.correct, false);
  assert.equal(g.weak, true);
  assert.ok(g.tags.includes('answer-reason-conflict'));
  let s = createSession(1);
  s = answer(s, it, { answer: p.options.findIndex((o) => o.key === 'borrow-10'), reason: p.reasons.indexOf('ok') });
  const full = update(priors(), 'U10', false, it.eta).U10;
  assert.ok(s.probs.U10 > full, '절반 세기라 덜 내려간다');
});

test('지난 판에서 시작: 맞힌 칸은 정해지고, 화면 결함 시절의 카드 문항은 근거로 치지 않는다', () => {
  // 첫 판과 같은 꼴의 가짜 기록(4학년 계산은 다 맞힘, 카드 문항은 분자·분모를 바꿔 넣음)
  const ok = (unit, gen) => ({ kind: 'answer', unit, gen, correct: true });
  const old = {
    startedAt: '2026-12-01T08:44:26.554Z',
    log: [
      ok('U2', 'bar-mixed'), ok('U3', 'to-mixed'), ok('U1', 'nl-place'), ok('U4', 'cmp-mi'), ok('U4', 'cmp-mm'),
      ok('U7', 'add-in'), ok('U5', 'nl-add'), { kind: 'answer', unit: 'U11', gen: 'cards-mixed', correct: false },
      ok('U8', 'madd-in'), ok('U9', 'msub-in'), ok('U12', 'bound-mixed'),
    ],
  };
  const start = startProbs([old]);
  const p = start.probs;
  for (const u of ['U3', 'U7', 'U8', 'U9']) assert.ok(p[u] > 0.85, `${u} ${p[u]}`);
  assert.equal(p.U11, priors().U11, '카드 문항은 건너뛴다');
  // 다음 판은 위 칸(5학년)부터 묻는다: 쉬운 시작 뒤 첫 몇 문항에 위 칸이 나온다
  let s = createSession(5, start);
  const units = [];
  for (let k = 0; k < 6 && !isDone(s); k++) {
    const it = nextItem(s);
    units.push(it.unit);
    s = answer(s, it, rightAnswer(it));
  }
  assert.ok(units.filter((u) => u && UNITS[u].level >= 5).length >= 3, units.join(','));
});

test('위 칸 앞서 가는 아이: 4학년 칸을 다 아는 가상 학생은 판이 위 칸에서 오래 머문다', () => {
  const known = new Set(['U1', 'U2', 'U3', 'U4', 'U5', 'U7', 'U8', 'U9', 'U11', 'U12', 'U13', 'U14']);
  let upper = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const { s } = simulate(known, seed);
    upper += s.log.filter((x) => x.unit && UNITS[x.unit].level >= 5).length;
  }
  assert.ok(upper / 30 >= 3, `위 칸 문항 수 평균 ${upper / 30}`);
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

test('한 문항으로는 빈 칸이라고 정하지 않는다: 두 번 답해야 낮은 쪽으로 정해진다', () => {
  const it = makeItem('msub-unlike-in', createRng(3), 'm');
  let s = createSession(9);
  s = answer(s, nextItem(s), rightAnswer(nextItem(s)));
  s = answer(s, it, wrongAnswer(it));
  assert.ok(s.probs.U20 < 0.15);
  assert.ok(candidates(s).some((c) => c.unit === 'U20'), '한 번 틀린 칸은 다시 물을 수 있다');
});

test('지난 기록을 지금 규칙으로 다시 채점하고, 두 번 눌러 겹친 답은 한 번만 센다', () => {
  const it = makeItem('why-borrow', createRng(7), 'w');
  const p = it.params;
  const resp = { answer: p.options.findIndex((o) => o.key === 'borrow-10'), reason: p.reasons.indexOf('ok') };
  const e = { kind: 'answer', unit: 'U10', gen: 'why-borrow', params: p, response: resp, correct: false }; // 옛 규칙: weak 없음
  const one = startProbs([{ startedAt: '2026-12-01T10:00Z', log: [e] }]);
  const two = startProbs([{ startedAt: '2026-12-01T10:00Z', log: [e, { ...e }] }]);
  assert.equal(one.counts.U10, 1);
  assert.equal(two.counts.U10, 1, '겹친 답');
  assert.ok(one.probs.U10 > update(priors(), 'U10', false, it.eta).U10, '약한 증거로 다시 채점');
});

test('까닭 고르기에는 맞는 까닭이 하나만 있다', () => {
  for (let k = 0; k < SEEDS; k++) {
    const p = makeItem('why-unlike', createRng(k), 'u').params;
    assert.equal(p.reasons.filter((x) => x === 'ok' || x === 'estimate').length, 1);
    assert.equal(new Set(p.reasons).size, 4);
  }
});

test('지도 데이터: 문항 틀마다 붙은 조각이 지도에 있고, 엄격한 선에 고리가 없다', async () => {
  const { readFileSync } = await import('node:fs');
  const map = JSON.parse(readFileSync(new URL('../src/content/map.json', import.meta.url), 'utf8'));
  const ids = new Set(map.pieces.map((p) => p.id));
  for (const [gen, g] of Object.entries(map.gens)) {
    assert.ok(GENS[gen], `없는 틀 ${gen}`);
    // 버릇만 재는 덫 문항(자연수 간격 문항)은 붙일 조각이 없을 수 있다. 그때는 버릇이 꼭 있다.
    if (g.piece === null) assert.ok(g.habits?.length, `${gen}: 조각도 버릇도 없음`);
    else assert.ok(ids.has(g.piece), `${gen} → ${g.piece}`);
  }
  const strict = {};
  for (const l of map.links) if (l.kind === 'strict') (strict[l.from] ??= []).push(l.to);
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
});

test('분모가 다른 덧셈의 수직선: 답이 늘 공통분모 눈금 안에 있다', () => {
  for (let k = 0; k < SEEDS; k++) {
    const p = makeItem('nl-add-unlike', createRng(k), 'n').params;
    const t = (p.a * p.L) / p.b + (p.c * p.L) / p.d;
    assert.ok(Number.isInteger(t) && t > 0 && t <= p.max * p.L, JSON.stringify(p));
  }
});
