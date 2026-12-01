// 시험용: 지도 데이터를 읽어 계산 맥락을 만들고, 가상 학생으로 판을 여러 날 돌린다.
import { readFileSync } from 'node:fs';
import { makeContext } from '../src/core/mapdata.js';
import { buildState } from '../src/core/state.js';
import { answer, createSession, defer, nextItem, seen } from '../src/core/session.js';
import { addDays } from '../src/core/state.js';
import { createRng } from '../src/core/rng.js';
import { randomAnswer, rightAnswer, wrongAnswer } from './helpers.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
export const MAP = read('../src/content/map.json');
export const HABITS = read('../src/content/habits.json');
export const PROGRESS = read('../src/content/progress.json');
export const ctx = makeContext({ map: MAP, habits: HABITS, progress: PROGRESS });
export const DAY0 = '2026-12-03';

/** k일째 판의 시작 시각(한국 시각 오후 4시 = UTC 07시) */
export const startAt = (k) => `${addDays(DAY0, k)}T07:00:00.000Z`;

/**
 * 한 판을 돈다. respond(item, rng) → { kind: 'answer', response } | { kind: 'defer', reason }
 * 돌려주는 것: 판 기록(앱이 저장하는 꼴)과 끝 상태
 */
export function runSession(sessions, k, seed, respond, c = ctx) {
  const today = addDays(DAY0, k);
  const start = buildState(sessions, c, today);
  let s = createSession(c, seed, start);
  const rng = createRng(seed * 31 + 7);
  let guard = 0;
  for (let it = nextItem(c, s); it && guard++ < 40; it = nextItem(c, s)) {
    // 예제 보기(보완 꾸러미 ①)는 답이 아니다: 다 본 것으로 넘긴다
    if (it.kind === 'show') {
      s = seen(c, s, it);
      continue;
    }
    const r = respond(it, rng, s);
    s = r.kind === 'defer' ? defer(c, s, it, r.reason) : answer(c, s, it, r.response);
  }
  return { record: { seed, startedAt: startAt(k), endedAt: startAt(k), probs: {}, log: s.log }, state: s, start };
}

/** days일 동안 하루 한 판. c: 계산 맥락(문제은행을 붙인 것도 된다) */
export function runDays(days, seedBase, respond, c = ctx) {
  const sessions = [];
  const states = [];
  for (let k = 0; k < days; k++) {
    const { record, state, start } = runSession(sessions, k, seedBase * 1000 + k, respond, c);
    sessions.push(record);
    states.push({ state, start });
  }
  const final = buildState(sessions, c, addDays(DAY0, days));
  return { sessions, states, final };
}

/** 칸 집합을 아는 학생: 아는 칸은 90% 맞힘, 모르는 칸은 흔한 틀린 답(몸풀기는 맞힘) */
export function knower(knows) {
  return (it, rng) => {
    if (!it.piece) return { kind: 'answer', response: rightAnswer(it) };
    const ok = knows(it) ? rng() < 0.9 : rng() < it.eta;
    return { kind: 'answer', response: ok ? rightAnswer(it) : wrongAnswer(it) };
  };
}
export const always = () => ({ kind: 'answer', response: null });
export { rightAnswer, wrongAnswer, randomAnswer };
