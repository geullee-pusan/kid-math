// 점수(2026-12-03 부모 결정: 판 중간에는 맞음·틀림을 보이지 않고, 판이 끝나면 돌아보기와 쌓이는 점수를 보인다).
// 점수는 쌓이기만 하고 줄지 않는다. 정답률이 아니라 한 만큼과 지도에서 밝힌 만큼으로 매긴다
// (판이 잘하면 더 어려운 칸을 내므로 정답률은 늘 80% 안팎이다. 정답률을 점수로 보이면 실력이 늘어도 점수가 그대로다).
//   - 답 하나: 맞으면 면에 따라(절차 2, 그림 3, 까닭 4, 낯선 꼴 5, 책 문제는 2 + 깊이 × 2), 틀려도 1(틀린 답도 지도에 길을 그린다)
//   - 강의 안의 답은 반(도움을 받은 답)
//   - 너무 빨리 고른 답은 반: 그 판의 답한 시간 중앙값의 1/3보다 빠른 답(답이 셋 이상일 때). 아이에게 이 규칙을 알린다
//   - 지도: 이 판에서 처음 "거의"가 된 면 +10, 처음 "튼튼"이 된 면 +20(아이 화면 기준, 잃는 표시 없음)
// 순수 함수. 상태는 state.js buildState로 다시 계산한다.
import { buildState } from './state.js';

export const SCORE = {
  face: { 절차: 2, 그림: 3, 까닭: 4, '낯선 꼴': 5 },
  bankBase: 2,
  bankPerDepth: 2,
  wrong: 1,
  lessonFactor: 0.5,
  fastFactor: 0.5,
  fastRatio: 1 / 3, // lesson.js의 "찍기처럼 빠른 오답"과 같은 기준
  fastMinAnswers: 3,
  near: 10,
  strong: 20,
};

/** 이 판에서 너무 빨리 고른 답인지 가르는 시간(ms). 답이 모자라거나 시간을 모르면 null */
export function fastLimit(log) {
  const times = log.filter((x) => x.kind === 'answer' && Number.isFinite(x.ms)).map((x) => x.ms).sort((a, b) => a - b);
  if (times.length < SCORE.fastMinAnswers) return null;
  return times[Math.floor(times.length / 2)] * SCORE.fastRatio;
}

/** 답 하나의 점수(반올림 전) */
export function answerPoints(e, limit) {
  let pts;
  if (!e.correct) pts = SCORE.wrong;
  else if (e.gen === 'bank') pts = SCORE.bankBase + SCORE.bankPerDepth * (Number(e.depth) || 1);
  else pts = SCORE.face[e.face] ?? SCORE.face.절차;
  const fast = limit != null && Number.isFinite(e.ms) && e.ms < limit;
  if (fast) pts *= SCORE.fastFactor;
  if (e.lessonStep) pts *= SCORE.lessonFactor;
  return { pts, fast };
}

/**
 * 판 하나의 점수. before·after: 그 판 앞뒤의 칸 상태(cells). log: 그 판의 기록
 * 돌려주는 것: { points, answerPts, mapPts, answers, right, fast, newNear, newStrong, items: [{ i, pts, fast }] }
 */
export function sessionScore(beforeCells, afterCells, log) {
  const limit = fastLimit(log);
  const items = [];
  let answerPts = 0;
  let right = 0;
  let fast = 0;
  for (const e of log) {
    if (e.kind !== 'answer') continue;
    const a = answerPoints(e, limit);
    answerPts += a.pts;
    if (e.correct) right += 1;
    if (a.fast) fast += 1;
    items.push({ i: e.i, pts: a.pts, fast: a.fast });
  }
  let newNear = 0;
  let newStrong = 0;
  for (const [k, c] of Object.entries(afterCells ?? {})) {
    const b = beforeCells?.[k];
    if (c.everStrong && !b?.everStrong) newStrong += 1;
    else if (c.everNear && !b?.everNear) newNear += 1;
  }
  const mapPts = newNear * SCORE.near + newStrong * SCORE.strong;
  return { points: Math.round(answerPts + mapPts), answerPts: Math.round(answerPts), mapPts, answers: items.length, right, fast, newNear, newStrong, items };
}

/** 지금까지의 판 기록 전체로 쌓인 점수. 판마다 앞뒤 상태를 다시 계산한다. 돌려주는 것: { total, per: [판마다 점수] } */
export function totalScore(sessions, ctx, today) {
  const ordered = [...(sessions ?? [])].filter((s) => s && Array.isArray(s.log)).sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)));
  let prev = buildState([], ctx, today).cells;
  let total = 0;
  const per = [];
  for (let k = 0; k < ordered.length; k++) {
    const cells = buildState(ordered.slice(0, k + 1), ctx, today).cells;
    const sc = sessionScore(prev, cells, ordered[k].log);
    total += sc.points;
    per.push(sc.points);
    prev = cells;
  }
  return { total, per };
}
