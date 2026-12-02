// 진도와 성취도(8개 분야 × 학기 띠). 상태(state.js)와 문제은행 첫 풀이에서 다시 계산하는 순수 함수.
// 칸(띠) 하나 = 한 분야의 한 학기. 띠 안의 "조각"은 두 가지다.
//   - 지도 조각(map.json): 갈래 → 분야(areas.json lanes), 학년-학기로 띠를 찾는다. 상태는 state.js의 칸(조각 × 네 면)을 쓴다.
//   - 단원 칸: 지도 조각이 아직 없는 단원(areas.json units 가운데 map이 아닌 것). 문제집 첫 풀이(조각이 붙지 않은 문항)로만 채운다.
// 보이는 것(전략 17.6절, 2026-12-02 부모 결정):
//   - 띠가 찬 정도: 기본으로 확인된 조각 / 띠의 조각. 아이 화면은 한 번 찬 것이 줄지 않는다(everNear).
//   - 띠의 깊이: 확인된 조각들 가운데 가장 얕은 깊이(한 단원만 깊이 파서 띠가 진해지지 않게).
//   - 성취도(%): 띠 안 조각들의 "안다" 확률 평균. 직접 근거가 둘 미만이면 숫자 대신 안개.
//   - 확인된 수준: 그 분야에서 아래 띠가 모두 찬 가장 높은 학기.
import { FACES, cellKey, semIndex } from './mapdata.js';
import { STATUS, kidFaceStatus, faceStatus, priorFor } from './state.js';
import { bayes } from './model.js';
import { BANK } from './bank.js';

/** 성취도를 숫자로 보이는 데 필요한 직접 근거 수(답한 수) */
export const MIN_EVIDENCE = 2;
/** 단원 칸이 "찼다"가 되려면 맞힌 서로 다른 문항 수. 단원은 지도 조각보다 넓어 한 문항으로 정하지 않는다 */
export const UNIT_RIGHT = 2;

const unitName = (u) => String(u ?? '').replace(/^\s*\d+\s*/, '').trim();

/** areas.json → 계산에 쓰는 꼴 */
export function makeAreaSpec(data) {
  const from = semIndex(data.range?.from ?? '3-1');
  const to = semIndex(data.range?.to ?? '6-2');
  const sems = [];
  for (let s = from; s <= to; s++) sems.push(s);
  return {
    areas: data.areas,
    lanes: data.lanes ?? {},
    units: (data.units ?? []).map((u) => ({ ...u, semIdx: semIndex(u.sem) })),
    sems,
  };
}

const semName = (idx) => `${Math.floor(idx / 2) + 1}-${(idx % 2) + 1}`;

/**
 * 지도 갈래 → 분야. areas.json의 lanes에 적힌 것이 먼저이고, 없으면 갈래 id의 머리로 가른다
 * (둘째 줄기부터 갈래 id를 geo-(평면도형), solid-(입체·공간), meas-(측정), data-(자료와 가능성), pat-(규칙과 관계), nat-(자연수 계산)으로 시작한다)
 */
export const LANE_PREFIX = { geo: 'plane', solid: 'solid', meas: 'measure', data: 'data', pat: 'relation', nat: 'whole' };
export function laneArea(spec, lane) {
  if (spec.lanes[lane]) return spec.lanes[lane];
  const head = String(lane ?? '').split('-')[0];
  return LANE_PREFIX[head] ?? null;
}

/** 단원 칸의 시작 확률: 진도선에 견준 자리(지도 조각과 같은 표의 절차 얼굴) */
function unitPrior(ctx, semIdx) {
  const fake = { pieces: { u: { sem: semIdx } }, progress: ctx.progress };
  return priorFor(fake, 'u', '절차');
}

/**
 * @param ctx 계산 맥락(withBank로 문제은행이 붙어 있으면 단원 칸도 채운다)
 * @param spec makeAreaSpec 결과
 * @param state buildState 결과(cells, ladder)
 * @param {{kid?: boolean}} opt kid: 아이 화면(한 번 찬 것은 줄지 않는다)
 * 돌려주는 것: { bands: { 'area|sem': 띠 }, levels: { area: sem 차례 수 | null }, sems, areas }
 *   띠: { area, sem, semName, pieces: [{ id, name, kind, confirmed, depth, p, n }], total, confirmed, fill, depth, pct, evidence }
 */
export function computeAreas(ctx, spec, state, { kid = true } = {}) {
  const bands = {};
  const band = (area, sem) => (bands[`${area}|${sem}`] ??= { area, sem, semName: semName(sem), pieces: [] });
  const inRange = (s) => s != null && s >= spec.sems[0] && s <= spec.sems[spec.sems.length - 1];
  const faceOf = kid ? kidFaceStatus : faceStatus;

  // 지도 조각
  for (const id of ctx.pieceList) {
    const p = ctx.pieces[id];
    const area = laneArea(spec, p.lane);
    if (!area || !inRange(p.sem)) continue;
    const cs = FACES.map((f) => state.cells[cellKey(id, f)]).filter(Boolean);
    const confirmed = cs.some((c) => ['near', 'strong'].includes(faceOf(c)));
    const n = cs.reduce((a, c) => a + c.n, 0);
    const pMean = cs.reduce((a, c) => a + c.p, 0) / (cs.length || 1);
    band(area, p.sem).pieces.push({ id, name: p.name, kind: 'piece', confirmed, depth: confirmed ? Math.max(1, state.ladder?.[id] ?? 1) : 0, p: pMean, n });
  }

  // 단원 칸(지도 조각이 맡지 않는 단원)
  const unitCells = {};
  for (const u of spec.units) {
    if (u.map || !inRange(u.semIdx)) continue;
    const key = `${u.semIdx}|${unitName(u.name)}`;
    unitCells[key] = { id: `unit:${u.sem}:${u.name}`, name: u.name, kind: 'unit', area: u.area, sem: u.semIdx, p: unitPrior(ctx, u.semIdx), n: 0, right: 0, everNear: false, deep: 0 };
  }
  const firsts = (ctx.bank?.items ?? [])
    .filter((it) => (it.first?.result === '맞음' || it.first?.result === '틀림') && !(it.piece && ctx.pieces[it.piece]))
    .sort((a, b) => String(a.first.day).localeCompare(String(b.first.day)) || a.id.localeCompare(b.id));
  for (const it of firsts) {
    const s = semIndex(it.sem);
    const c = unitCells[`${s}|${unitName(it.unit)}`];
    if (!c) continue;
    const correct = it.first.result === '맞음';
    c.p = bayes(c.p, correct, it.eta ?? 0.05, 0.1, BANK.bookWeight);
    c.n += 1;
    if (correct) {
      c.right += 1;
      c.deep = Math.max(c.deep, Number(it.depth) || 1);
    }
    if (c.p >= STATUS.nearP && c.right >= UNIT_RIGHT) c.everNear = true;
  }
  for (const c of Object.values(unitCells)) {
    const now = c.p >= STATUS.nearP && c.right >= UNIT_RIGHT;
    const confirmed = kid ? c.everNear : now;
    band(c.area, c.sem).pieces.push({ id: c.id, name: c.name, kind: 'unit', confirmed, depth: confirmed ? Math.max(1, c.deep) : 0, p: c.p, n: c.n });
  }

  for (const b of Object.values(bands)) {
    b.total = b.pieces.length;
    b.confirmed = b.pieces.filter((x) => x.confirmed).length;
    b.fill = b.total ? b.confirmed / b.total : 0;
    const depths = b.pieces.filter((x) => x.confirmed).map((x) => x.depth);
    b.depth = depths.length ? Math.min(...depths) : 0;
    b.evidence = b.pieces.reduce((a, x) => a + x.n, 0);
    b.pct = b.evidence >= MIN_EVIDENCE ? Math.round((b.pieces.reduce((a, x) => a + x.p, 0) / b.total) * 1000) / 10 : null;
  }

  const levels = {};
  for (const a of spec.areas) {
    let lv = null;
    for (const s of spec.sems) {
      const b = bands[`${a.id}|${s}`];
      if (!b || !b.total) continue;
      if (b.confirmed < b.total) break;
      lv = s;
    }
    levels[a.id] = lv;
  }
  return { bands, levels, sems: spec.sems, areas: spec.areas };
}

export { semName };
