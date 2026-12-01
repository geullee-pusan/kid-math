// 탐색 판 한 번의 흐름. 순수 함수만 둔다(같은 시드와 같은 답이면 늘 같은 판).
// 근거: docs/전략.md 17.2절(탐색 판), 17.6절 장치 4("나중에"), 16.4절(반반 나누기).
import { GENS, gensFor, gradeItem, makeItem } from './items.js';
import { BETA, UNITS, history, info, predicted, priors, settledWith, update } from './model.js';
import { createRng, seedFrom } from './rng.js';

/** 판의 규칙. 모두 임시 */
export const RULES = {
  maxItems: 12, // 쉬운 시작을 빼고 한 판에 내는 문항 수(17.2절: 8~12개)
  band: [0.6, 0.85], // 예상 정답률 띠(17.2절 흥미 규칙)
  maxPerUnit: 2, // 한 판에서 같은 단위를 묻는 최대 횟수(미룬 것은 세지 않는다)
  easyAfterWrong: 2, // 잇달아 이만큼 틀리면 다음은 거의 확실히 맞을 문항
  easyFloor: 0.85, // 쉬운 문항이 이 값보다 낮으면 쉬어 가기(지도 밖 퍼즐)를 낸다
  returnGap: 2, // 미룬 문항은 다른 문항이 이만큼 지난 뒤에 돌아온다
};

/** start: 시작 확률표, 또는 startProbs()가 준 { probs, counts } */
export function createSession(seed, start = priors()) {
  const probs = start.probs ?? start;
  const counts = start.counts ?? {};
  return { seed, n: 0, probs: { ...probs }, counts: { ...counts }, asked: {}, used: {}, deferred: [], wrongStreak: 0, log: [] };
}

function bandWeight(ps) {
  const [lo, hi] = RULES.band;
  if (ps >= lo && ps <= hi) return 1;
  const dist = ps < lo ? lo - ps : ps - hi;
  return Math.exp(-12 * dist);
}

/** 단위에 쓸 틀 하나: 이 판에서 아직 안 쓴 틀을 먼저, 미룬 적이 있으면 그때와 다른 틀을 */
function genFor(state, unit) {
  const all = gensFor(unit);
  const used = state.used[unit] ?? [];
  const fresh = all.filter((g) => !used.includes(g));
  return (fresh.length ? fresh : all)[0];
}

/** 지금 물을 수 있는 단위들과 그 틀, 예상 정답률, 점수 */
export function candidates(state) {
  const out = [];
  for (const unit of Object.keys(UNITS)) {
    const p = state.probs[unit];
    if (settledWith(p, state.counts?.[unit] ?? 0)) continue;
    if ((state.asked[unit] ?? 0) >= RULES.maxPerUnit) continue;
    const d = state.deferred.find((x) => x.unit === unit);
    if (d && state.n - d.at <= RULES.returnGap) continue;
    const gen = genFor(state, unit);
    const eta = GENS[gen].eta;
    const ps = predicted(p, eta);
    const score = info(p, eta) * bandWeight(ps) + UNITS[unit].level * 0.01 + (d ? 0.05 : 0);
    out.push({ unit, gen, ps, score });
  }
  return out;
}

export function isDone(state) {
  return state.n > RULES.maxItems || (state.n > 0 && candidates(state).length === 0);
}

/** 다음 문항. 처음과 잇단 틀림 뒤에는 쉬운 것 */
export function nextItem(state) {
  const rng = createRng(seedFrom(state.seed, state.n));
  const id = `${state.seed}-${state.n}`;
  if (state.n === 0) return makeItem('pairsum', rng, id);
  const list = candidates(state);
  if (state.wrongStreak >= RULES.easyAfterWrong) {
    const best = [...list].sort((a, b) => b.ps - a.ps)[0];
    if (!best || best.ps < RULES.easyFloor) return makeItem('pairsum', rng, id);
    return makeItem(best.gen, rng, id);
  }
  // 빈 면은 판마다 한 번은 묻는다(17.6절: 빈 면 문항은 어느 꾸러미에나). 남은 자리가 빈 면 수만큼이 되면 그 면에서만 고른다.
  const missing = missingFaces(state, list);
  const remaining = RULES.maxItems + 1 - state.n;
  const pool = missing.length && remaining <= missing.length + 1 ? list.filter((c) => missing.includes(UNITS[c.unit].face)) : list;
  const best = [...pool].sort((a, b) => b.score - a.score)[0];
  if (!best) return null;
  return makeItem(best.gen, rng, id);
}

/** 아직 이 판에서 한 번도 내지 않은 얼굴(물을 수 있는 단위가 남은 것만) */
export function missingFaces(state, list = candidates(state)) {
  const done = new Set(state.log.filter((x) => x.unit).map((x) => UNITS[x.unit].face));
  return [...new Set(list.map((c) => UNITS[c.unit].face))].filter((f) => !done.has(f));
}

/** 답을 받는다. 새 상태를 돌려준다. meta: { ms, edits } */
export function answer(state, item, response, meta = {}) {
  const { correct, tags, weak } = gradeItem(item, response);
  const s = structuredClone(state);
  s.log.push({ kind: 'answer', i: state.n, id: item.id, unit: item.unit, gen: item.gen, params: item.params, response, correct, tags, ...(weak ? { weak } : {}), ...meta });
  s.n += 1;
  if (item.unit) {
    s.probs = update(state.probs, item.unit, correct, item.eta, BETA, weak ? 0.5 : 1); // 답과 까닭이 엇갈리면 절반 세기
    s.asked[item.unit] = (s.asked[item.unit] ?? 0) + 1;
    s.counts = { ...(s.counts ?? {}), [item.unit]: (s.counts?.[item.unit] ?? 0) + 1 };
    s.used[item.unit] = [...(s.used[item.unit] ?? []), item.gen];
    s.deferred = s.deferred.filter((x) => x.unit !== item.unit);
  }
  s.wrongStreak = correct ? 0 : s.wrongStreak + 1;
  if (!item.unit) s.wrongStreak = 0; // 쉬어 가기 뒤에는 새로 센다
  return s;
}

/** "나중에". 틀린 증거로 치지 않는다(17.6절 적용 표). reason: meaning | start | effort | later | null */
export function defer(state, item, reason = null, meta = {}) {
  const s = structuredClone(state);
  s.log.push({ kind: 'defer', i: state.n, id: item.id, unit: item.unit, gen: item.gen, params: item.params, reason, ...meta });
  s.n += 1;
  if (item.unit) {
    s.used[item.unit] = [...(s.used[item.unit] ?? []), item.gen];
    s.deferred = [...s.deferred.filter((x) => x.unit !== item.unit), { unit: item.unit, at: state.n, reason }];
  }
  return s;
}

/**
 * 판이 끝난 뒤 아이에게 보일 것. 맞음·틀림은 넣지 않는다.
 * seen: 오늘 근거가 생긴 조각과 얼굴, next: 다음에 갈 곳 하나, whys: "왜 그런지 볼래요?" 문항(많아야 둘)
 */
export function summary(state) {
  const answers = state.log.filter((x) => x.kind === 'answer' && x.unit);
  const seen = {};
  for (const a of answers) {
    const u = UNITS[a.unit];
    (seen[u.piece] ??= new Set()).add(u.face);
  }
  // 다음에 갈 곳: 엄격한 선의 선수 단위가 모두 0.6 넘는 단위 가운데 가장 낮은 것
  let next = null;
  for (const [k, u] of Object.entries(UNITS)) {
    const ready = u.pre.filter((x) => x.kind === 'strict').every((x) => state.probs[x.u] > 0.6);
    if (!ready || state.probs[k] > 0.85) continue;
    if (!next || state.probs[k] < state.probs[next] || (state.probs[k] === state.probs[next] && u.level < UNITS[next].level)) next = k;
  }
  // 왜 그런지: 틀린 것 하나와 맞은 것 하나를 섞어 고른다(고른 것만 보고 틀렸다고 느끼지 않게)
  const withPic = answers.filter((a) => GENS[a.gen].why);
  const wrong = withPic.find((a) => !a.correct);
  const right = withPic.find((a) => a.correct && a !== wrong);
  const whys = [wrong, right].filter(Boolean).slice(0, 2);
  return {
    seen: Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, [...v]])),
    next: next ? UNITS[next].piece : null,
    nextUnit: next,
    whys,
  };
}

/**
 * 지난 판들에서 시작 확률을 만든다(여러 판에 걸친 지도). 이미 확인한 칸은 다시 묻지 않고 위 칸으로 간다.
 * 화면 결함으로 생긴 답은 근거로 치지 않는다: 카드 칸이 가로로 늘어서 있던 판(2026-12-01 09:30 UTC 전)의 카드 문항.
 */
export function startProbs(sessions) {
  const etaOf = (gen) => GENS[gen]?.eta ?? null;
  const skip = (e, s) => e.gen.startsWith('cards-') && String(s.startedAt) < '2026-12-01T09:30';
  // 지금의 채점 규칙으로 다시 채점한다(예: 두 단 문항의 "답과 까닭이 엇갈림"은 나중에 생긴 규칙이다)
  const regrade = (e) => (GENS[e.gen] && e.params && 'response' in e ? GENS[e.gen].grade(e.params, e.response) : null);
  return history(sessions, etaOf, skip, regrade);
}
