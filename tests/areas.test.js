// 진도와 성취도(8개 분야 × 학기 띠) 시험. 문제은행은 가짜 책(단원 이름만)으로 만든다. 책 문항 글을 쓰지 않는다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MIN_EVIDENCE, computeAreas, laneArea, makeAreaSpec, semName } from '../src/core/areas.js';
import { makeBank, semOfText, withBank } from '../src/core/bank.js';
import { semIndex } from '../src/core/mapdata.js';
import { buildState } from '../src/core/state.js';
import { DAY0, ctx, knower, runDays } from './sim.js';

const AREAS = JSON.parse(readFileSync(new URL('../src/content/areas.json', import.meta.url), 'utf8'));
const spec = makeAreaSpec(AREAS);

/** 가짜 책 하나: 단원마다 첫 풀이 결과 목록 */
function fakeBank(title, units) {
  const items = [];
  for (const [unit, results] of Object.entries(units)) {
    results.forEach(([result, depth, date], i) => {
      items.push({ id: `t-${unit}-${i}`, unit, answerKind: 'number', answer: '1', depth, piece: null, habits: [], first: { result, date: date ?? '2026-11-01' } });
    });
  }
  return makeBank([{ book: { id: 'test', title }, items }]);
}

test('분야는 8개이고 지도 갈래는 모두 분야가 있다', () => {
  assert.equal(spec.areas.length, 8);
  for (const lane of ctx.lanes) assert.ok(laneArea(spec, lane.id), `갈래 ${lane.id}의 분야가 없다`);
  for (const u of AREAS.units) assert.ok(spec.areas.some((a) => a.id === u.area), `${u.sem} ${u.name}`);
  assert.deepEqual(spec.sems.map(semName), ['3-1', '3-2', '4-1', '4-2', '5-1', '5-2', '6-1', '6-2']);
});

test('책 이름에서 학년-학기를 읽는다', () => {
  assert.equal(semOfText('어느 책 3-2'), '3-2');
  assert.equal(semOfText('중1-1'), '중1-1');
  assert.equal(semOfText('학원 자료'), null);
  const b = fakeBank('어느 책 4-1', { '2 각도': [['맞음', 2]] });
  assert.equal(b.items[0].sem, '4-1');
});

test('기록이 없으면 띠는 비고 성취도는 안개다', () => {
  const st = buildState([], ctx, DAY0);
  const r = computeAreas(ctx, spec, st);
  for (const b of Object.values(r.bands)) {
    assert.equal(b.confirmed, 0);
    assert.equal(b.pct, null);
    assert.ok(b.total > 0);
  }
  for (const a of spec.areas) assert.equal(r.levels[a.id], null);
  // 지도 조각이 없는 단원도 띠가 된다(입체·공간 5-2 = 직육면체)
  assert.ok(r.bands[`solid|${semIndex('5-2')}`]);
  assert.ok(r.bands[`solid|${semIndex('5-2')}`].pieces.every((x) => x.kind === 'unit'));
  // 둘째 줄기(도형·측정)와 셋째 줄기(자료·규칙)는 지도 조각이 띠를 맡는다
  assert.ok(r.bands[`measure|${semIndex('3-2')}`].pieces.every((x) => x.kind === 'piece'));
  for (const s of ['3-2', '4-1', '4-2']) assert.ok(r.bands[`data|${semIndex(s)}`].pieces.every((x) => x.kind === 'piece'), `자료 ${s}`);
  assert.ok(r.bands[`relation|${semIndex('4-1')}`].pieces.every((x) => x.kind === 'piece'));
  // 단원이 없는 학기는 띠가 없다(입체·공간은 5-2부터)
  assert.equal(r.bands[`solid|${semIndex('4-2')}`], undefined);
});

test('문제집 첫 풀이로 단원 칸이 차고, 깊이는 맞힌 문항의 깊이다', () => {
  const bank = fakeBank('어느 책 5-2', { '5 직육면체': [['맞음', 3], ['맞음', 3]] });
  const b61 = fakeBank('어느 책 6-1', { '2 각기둥과 각뿔': [['틀림', 2]] });
  for (const it of b61.items) bank.items.push({ ...it, id: `x-${it.id}` });
  const c = withBank(ctx, bank);
  const r = computeAreas(c, spec, buildState([], c, DAY0));
  const m = r.bands[`solid|${semIndex('5-2')}`];
  assert.equal(m.total, 1);
  assert.equal(m.confirmed, 1);
  assert.equal(m.fill, 1);
  assert.equal(m.depth, 3);
  assert.equal(m.evidence, 2);
  assert.ok(m.pct > 60 && m.pct <= 100);
  assert.equal(m.pct, Math.round(m.pct * 10) / 10, '소수점 한 자리');
  const d = r.bands[`solid|${semIndex('6-1')}`];
  assert.equal(d.confirmed, 0);
  assert.equal(d.pct, null, `근거 ${MIN_EVIDENCE} 미만은 안개`);
});

test('아이 화면은 한 번 찬 칸이 줄지 않고, 부모 화면은 지금 값을 보인다', () => {
  const bank = fakeBank('어느 책 5-2', {
    '5 직육면체': [['맞음', 2, '2026-10-01'], ['맞음', 2, '2026-10-02'], ['틀림', 2, '2026-11-01'], ['틀림', 2, '2026-11-02'], ['틀림', 2, '2026-11-03'], ['틀림', 2, '2026-11-04'], ['틀림', 2, '2026-11-05'], ['틀림', 2, '2026-11-06']],
  });
  const c = withBank(ctx, bank);
  const st = buildState([], c, DAY0);
  const key = `solid|${semIndex('5-2')}`;
  assert.equal(computeAreas(c, spec, st, { kid: true }).bands[key].confirmed, 1);
  assert.equal(computeAreas(c, spec, st, { kid: false }).bands[key].confirmed, 0);
});

test('깊이는 확인된 조각 가운데 가장 얕은 것이다', () => {
  const bank = fakeBank('어느 책 4-1', { '1 큰 수': [['맞음', 4], ['맞음', 4]], '3 곱셈과 나눗셈': [['맞음', 2], ['맞음', 2]] });
  const c = withBank(ctx, bank);
  const r = computeAreas(c, spec, buildState([], c, DAY0));
  const w = r.bands[`whole|${semIndex('4-1')}`];
  assert.equal(w.confirmed, 2);
  assert.equal(w.depth, 2);
});

test('확인된 수준은 아래 띠가 모두 찬 가장 높은 학기다', () => {
  // 입체·공간: 5-2(직육면체) 6-1(각기둥과 각뿔)을 채우고 6-2(공간과 입체 등)는 비운다. 5-1까지는 입체 단원이 없다
  const b52 = fakeBank('어느 책 5-2', { '5 직육면체': [['맞음', 2], ['맞음', 2]] });
  const b61 = fakeBank('어느 책 6-1', { '2 각기둥과 각뿔': [['맞음', 3], ['맞음', 3]] });
  const bank = makeBank([]);
  for (const b of [b52, b61]) for (const it of b.items) bank.items.push({ ...it, id: `${it.sem}-${it.id}` });
  const c = withBank(ctx, bank);
  const r = computeAreas(c, spec, buildState([], c, DAY0));
  assert.equal(semName(r.levels.solid), '6-1');
  // 5-2를 비우면 위가 차 있어도 수준은 없다
  const c2 = withBank(ctx, { ...bank, items: bank.items.filter((x) => x.sem !== '5-2') });
  assert.equal(computeAreas(c2, spec, buildState([], c2, DAY0)).levels.solid, null);
});

test('앱에서 잘 푸는 아이는 분수 띠가 찬다', () => {
  const frac = (it) => ctx.pieces[it.piece]?.lane?.startsWith('frac');
  const { final } = runDays(6, 71, knower(frac));
  const r = computeAreas(ctx, spec, final);
  const filled = Object.values(r.bands).filter((b) => b.area === 'frac' && b.confirmed > 0);
  assert.ok(filled.length >= 1, '분수 띠가 하나도 차지 않았다');
  for (const b of filled) assert.ok(b.depth >= 1);
});

test('단원 칸은 한 문항만 맞혀서는 차지 않는다', () => {
  const bank = fakeBank('어느 책 5-2', { '5 직육면체': [['맞음', 3]] });
  const c = withBank(ctx, bank);
  const r = computeAreas(c, spec, buildState([], c, DAY0));
  assert.equal(r.bands[`solid|${semIndex('5-2')}`].confirmed, 0);
});

test('새 줄기의 갈래는 id 머리로 분야가 정해진다', async () => {
  const { laneArea } = await import('../src/core/areas.js');
  assert.equal(laneArea(spec, 'geo-circle'), 'plane');
  assert.equal(laneArea(spec, 'meas-length'), 'measure');
  assert.equal(laneArea(spec, 'data-bar'), 'data');
  assert.equal(laneArea(spec, 'pat-equal'), 'relation');
  assert.equal(laneArea(spec, 'frac-meaning'), 'frac');
  assert.equal(laneArea(spec, 'mystery'), null);
});
