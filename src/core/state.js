// 상태(Q1): 조각 × 얼굴마다 "안다" 확률과 근거. 기록 전체에서 늘 처음부터 다시 계산하는 순수 함수.
// 근거: 학습전략_설계.md 0절 Q1, 4.2절(상태), 3.3절(진도선), 전략.md 16.4절(진단 계산), 17.6절(네 면, 잃는 표시 없음).
// 판 기록의 꼴은 바꾸지 않는다. 옛 기록(단위 U1~U20 시절)도 gen이 있으므로 gen → 조각·얼굴(map.gens)로 붙여 쓴다.
import { GENS } from './items.js';
import { FACES, bandOf, cellKey } from './mapdata.js';
import { FACE_BETA, SPREAD, bayes, evidence } from './model.js';
import { computeHabits } from './habits.js';

/**
 * 시작 확률(prior). 진도선에 견준 자리 × 얼굴. 모두 임시 값이다.
 * - school(학교 진도 이하): 배웠을 것이다. 다만 넘긴 단원이 있고(설계 1.1절), 그림·까닭은 근거가 적다.
 * - course(교과 진도 이하, 학교보다 위): 학원·문제집에서 하는 중. 계산은 반반보다 조금 위.
 * - near(교과 진도 위 두 학기): 앞서 가는 아이라 조금은 안다고 둔다.
 * - far(더 위): 거의 모른다고 둔다. 그래도 0에 붙이지 않아 맞히면 금방 오른다.
 * 까닭·낯선 꼴은 늘 계산보다 낮게 둔다(설계 1.2절: 할 줄은 알아도 까닭·그림 근거가 없다).
 */
export const PRIOR = {
  school: { 절차: 0.75, 그림: 0.6, 까닭: 0.4, '낯선 꼴': 0.45 },
  course: { 절차: 0.55, 그림: 0.45, 까닭: 0.3, '낯선 꼴': 0.35 },
  near: { 절차: 0.35, 그림: 0.3, 까닭: 0.2, '낯선 꼴': 0.2 },
  far: { 절차: 0.12, 그림: 0.1, 까닭: 0.08, '낯선 꼴': 0.08 },
};

/** 다시 확인 간격(날). 맞음이 이어진 날 수에 따라 다음 날 → 1주 → 3주 → 2달. 틀리면 다음 날(16.4절). */
export const INTERVALS = [1, 7, 21, 60];

/** 아이에게 보이는 상태의 문턱. 임시 */
export const STATUS = {
  strongP: 0.85, // 튼튼: 이 확률 위
  strongEvidence: Math.log(600), // 튼튼: 그 칸에 직접 답한 근거(가능도비)가 이만큼은 쌓여야. 적기 문항(η 0.02~0.03)은 맞음 둘,
  //   수직선 놓기(η 0.04)·두 단 고르기(η 0.08)는 셋, 찍어서 맞히기 쉬운 고르기(η 0.25~0.33)는 대여섯 번.
  //   아무거나 찍는 학생이 "튼튼"이 되지 않게 한다(전략 11절). 수직선은 아무 눈금이나 눌러도 η보다 자주 맞기 때문에 셋이다.
  strongRatio: 0.75, // 튼튼: 그 칸에 답한 것 가운데 맞은 비율
  nearP: 0.6, // 거의: 이 확률 위이고 맞힌 문항이 하나 이상
  deeperP: 0.3, // 다질 곳(아이 화면 말. 설계의 "더 깊이 갈 곳"=깊이 3~4와 다르다): 이 확률 아래이고 서로 다른 문항 둘 이상을 틀렸고 마지막 답도 틀림(낮은 쪽은 한 문항으로 정하지 않는다)
};

/** 카드 칸이 가로로 늘어서 있던 화면 결함 시절(2026-12-01 09:30 UTC 전)의 카드 문항은 근거로 치지 않는다 */
export const CARD_FIX_AT = '2026-12-01T09:30';

/** 날짜(한국 시각 기준 YYYY-MM-DD). offsetMin: UTC와의 차(분) */
export function dayOf(iso, offsetMin = 540) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '1970-01-01';
  return new Date(t + offsetMin * 60000).toISOString().slice(0, 10);
}
export function addDays(day, k) {
  const t = Date.parse(`${day}T00:00:00Z`) + k * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}
export function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

export function priorFor(ctx, piece, face) {
  return PRIOR[bandOf(ctx, piece)][face];
}

function newCell(p) {
  return {
    p, // "안다" 확률
    n: 0, // 직접 답한 수(번지기는 세지 않는다)
    last: null, // 마지막으로 답한 날
    due: null, // 다시 확인 날
    streak: 0, // 맞음이 이어진 날 수
    streakDay: null,
    ev: 0, // 직접 답한 근거의 세기(가능도비의 로그 합)
    items: [], // 답한 서로 다른 문항(틀 + 수)
    rightItems: [], // 맞힌 서로 다른 문항
    wrongItems: [], // 틀린 서로 다른 문항
    right: 0, // 맞은 수
    rightDays: [], // 맞힌 날들
    lastRight: null,
    gens: [], // 근거가 된 틀
    everNear: false, // 한 번이라도 "거의"였는가(아이 화면은 잃는 표시를 하지 않는다: 17.6절)
    everStrong: false,
  };
}

/** 모든 조각 × 얼굴의 빈 상태(시작 확률만) */
export function initCells(ctx) {
  const cells = {};
  for (const id of ctx.pieceList) for (const f of FACES) cells[cellKey(id, f)] = newCell(priorFor(ctx, id, f));
  return cells;
}

const uniqPush = (arr, x) => (arr.includes(x) ? arr : [...arr, x]);

/**
 * 답 하나로 칸들을 고친다(제자리에서 바꾼다. 부르는 쪽이 복사본을 넘긴다).
 * e: { gen, correct, weak, day, key } — key는 같은 문항을 가르는 글자(틀 + 수)
 * 번지기(16.4절, 원칙 4):
 *   - 절차 얼굴을 맞히면 엄격한 선(보류 아님)의 선수 조각의 절차 얼굴로 약하게 번진다.
 *   - 틀리면 이 조각을 엄격한 선수로 둔 위 조각의 같은 얼굴로 약하게 번진다.
 *   - 이해(그림·까닭)의 맞음은 아래로 번지지 않는다.
 */
export function applyAnswer(ctx, cells, e) {
  const where = ctx.genCell[e.gen];
  const g = GENS[e.gen];
  if (!where?.piece || !g) return;
  const { piece, face } = where;
  const key = cellKey(piece, face);
  const beta = FACE_BETA[face];
  const c = cells[key];
  // 절반 세기: 두 단 문항에서 답과 까닭이 엇갈린 답(weak), 그리고 전에 답한 것과 똑같은 문항(같은 틀, 같은 수)에 다시 답한 것.
  // 똑같은 문항은 기억으로 답할 수 있어 새 증거가 아니다(16.4절: 다시 확인은 같은 구조의 다른 문항으로, 1.3절 6번 버릇).
  const w = (e.weak ? 0.5 : 1) * (c.items.includes(e.key) ? 0.5 : 1);
  c.p = bayes(c.p, e.correct, g.eta, beta, w);
  c.n += 1;
  c.ev += evidence(e.correct, g.eta, beta, w);
  c.items = uniqPush(c.items, e.key);
  c.gens = uniqPush(c.gens, e.gen);
  c.last = e.day;
  c.lastRight = !!e.correct;
  if (e.correct) {
    c.rightItems = uniqPush(c.rightItems, e.key);
    c.right += 1;
    c.rightDays = uniqPush(c.rightDays, e.day);
    if (c.streakDay !== e.day) {
      c.streak += 1;
      c.streakDay = e.day;
    }
    c.due = addDays(e.day, INTERVALS[Math.min(c.streak, INTERVALS.length) - 1]);
  } else {
    c.wrongItems = uniqPush(c.wrongItems, e.key);
    c.streak = 0;
    c.streakDay = null;
    c.due = addDays(e.day, 1);
  }
  if (e.correct && face === '절차') {
    for (const pre of ctx.strictPre[piece] ?? []) {
      const k = cellKey(pre, '절차');
      cells[k].p = bayes(cells[k].p, true, g.eta, FACE_BETA['절차'], SPREAD * w);
    }
  }
  if (!e.correct) {
    for (const post of ctx.strictPost[piece] ?? []) {
      const k = cellKey(post, face);
      cells[k].p = bayes(cells[k].p, false, g.eta, beta, SPREAD * w);
    }
  }
  const st = faceStatus(c);
  if (st === 'near' || st === 'strong') c.everNear = true;
  if (st === 'strong') c.everStrong = true;
}

/**
 * 한 얼굴의 지금 상태(부모 화면과 판 짜기가 쓴다).
 *   strong 튼튼: 확률 0.85 위, 서로 다른 문항 둘 이상을 맞힘, 맞힌 날이 둘 이상(다른 날 다시 확인), 근거가 충분,
 *                마지막 답이 맞음, 답한 것의 3/4 이상이 맞음
 *   near 거의: 확률 0.6 위이고 맞힌 문항이 있음
 *   deeper 다질 곳: 확률 0.3 아래, 서로 다른 문항 둘 이상을 틀림, 마지막 답이 틀림
 *   open 아직 안 가 봄: 그 밖(답이 없거나 아직 가를 수 없음)
 */
export function faceStatus(c) {
  if (!c || c.n === 0) return 'open';
  if (c.p >= STATUS.strongP && c.rightItems.length >= 2 && c.rightDays.length >= 2 && c.ev >= STATUS.strongEvidence && c.lastRight && c.right >= STATUS.strongRatio * c.n) return 'strong';
  if (c.p >= STATUS.nearP && c.rightItems.length >= 1) return 'near';
  if (c.p < STATUS.deeperP && c.wrongItems.length >= 2 && !c.lastRight) return 'deeper';
  return 'open';
}

/** 아이 화면의 얼굴 상태. 한 번 채운 면은 다시 흐려지지 않는다(17.6절 장치 1: 잃는 표시 없음) */
export function kidFaceStatus(c) {
  if (!c) return 'open';
  if (c.everStrong) return 'strong';
  if (c.everNear) return 'near';
  return faceStatus(c) === 'deeper' ? 'deeper' : 'open';
}

/**
 * 조각 하나의 상태. faces: 얼굴마다 상태. 앱에 문항이 있는 얼굴만으로 판정한다.
 *   strong 튼튼(물을 수 있는 면이 모두 튼튼), canDo 할 줄은 알아요(절차만 튼튼), near 거의, deeper 다질 곳, open 아직 안 가 봄
 */
export function pieceStatus(ctx, cells, piece, kid = true) {
  const of = kid ? kidFaceStatus : faceStatus;
  const faces = Object.fromEntries(FACES.map((f) => [f, of(cells[cellKey(piece, f)])]));
  const askable = FACES.filter((f) => ctx.cellGens[cellKey(piece, f)]?.length);
  let status = 'open';
  if (askable.length && askable.every((f) => faces[f] === 'strong')) status = 'strong';
  else if (faces['절차'] === 'strong') status = 'canDo';
  else if (FACES.some((f) => faces[f] === 'near' || faces[f] === 'strong')) status = 'near';
  else if (FACES.some((f) => faces[f] === 'deeper')) status = 'deeper';
  return { status, faces, askable };
}

/**
 * 판 기록들에서 답을 시간 순서로 꺼낸다.
 * - 지금 채점 규칙으로 다시 채점한다(예: 두 단 문항의 "답과 까닭이 엇갈림"은 나중에 생긴 규칙이다).
 * - 같은 판에서 같은 문항이 두 번 적힌 것(두 번 누름)은 한 번만 센다.
 * - 화면 결함 시절의 카드 문항은 뺀다(session.js의 옛 startProbs 규칙을 그대로 옮겼다).
 * - 지도에 붙지 않은 틀(몸풀기 pairsum 등)은 뺀다.
 * 돌려주는 것: answers(답), defers(나중에)
 */
export function collectEntries(sessions, ctx) {
  const answers = [];
  const defers = [];
  const ordered = [...(sessions ?? [])].filter((s) => s && Array.isArray(s.log)).sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)));
  for (const s of ordered) {
    const day = dayOf(s.startedAt);
    const seen = new Set();
    for (const e of s.log) {
      if (!e || typeof e.gen !== 'string' || !ctx.genCell[e.gen] || !GENS[e.gen]) continue;
      if (e.gen.startsWith('cards-') && String(s.startedAt) < CARD_FIX_AT) continue;
      const key = JSON.stringify([e.gen, e.params ?? null]);
      const where = ctx.genCell[e.gen];
      const base = { gen: e.gen, piece: where.piece, face: where.face, trapHabits: where.habits, day, key, seed: s.seed, scaffold: Number(e.scaffold) || 0 };
      if (e.kind === 'defer') {
        defers.push({ ...base, reason: e.reason ?? null, at: answers.length });
        continue;
      }
      if (e.kind !== 'answer') continue;
      if (seen.has(key)) continue;
      seen.add(key);
      let g = null;
      if (e.params && 'response' in e) {
        try {
          g = GENS[e.gen].grade(e.params, e.response);
        } catch {
          g = null;
        }
      }
      const correct = g ? !!g.correct : !!e.correct;
      const weak = g ? !!g.weak : !!e.weak;
      const tags = g ? g.tags ?? [] : e.tags ?? [];
      answers.push({ ...base, correct, weak, tags, pred: e.pred ?? null });
    }
  }
  return { answers, defers };
}

/**
 * 지금 상태 전체. 판을 짤 때와 화면이 쓴다.
 * today: 'YYYY-MM-DD'(한국 날짜). 다시 확인 날이 지났는지 볼 때 쓴다.
 * 돌려주는 것:
 *   cells: 조각|얼굴 → 상태, habits: 버릇 상태(Q4), pending: 미뤘다가 아직 다시 풀지 않은 칸(다음 판에 다른 꼴로),
 *   genLast: 틀마다 마지막으로 낸 날, hasRecords: 판 기록이 하나라도 있는가
 */
export function buildState(sessions, ctx, today) {
  const { answers, defers } = collectEntries(sessions, ctx);
  const cells = initCells(ctx);
  const genLast = {};
  for (const e of answers) {
    applyAnswer(ctx, cells, e);
    genLast[e.gen] = e.day;
  }
  for (const d of defers) if (!genLast[d.gen] || genLast[d.gen] < d.day) genLast[d.gen] = d.day;
  // 미룬 것 가운데 그 뒤로 같은 칸에 답한 적이 없는 것(마지막 것만)
  const pending = {};
  for (const d of defers) {
    if (!d.piece) continue;
    const k = cellKey(d.piece, d.face);
    const later = answers.slice(d.at).some((a) => a.piece === d.piece && a.face === d.face);
    if (!later) pending[k] = { key: k, gen: d.gen, day: d.day, reason: d.reason };
  }
  const hasRecords = (sessions ?? []).some((s) => (s?.log?.length ?? 0) > 0);
  return { today, cells, habits: computeHabits(answers, ctx), pending: Object.values(pending), genLast, hasRecords, answers: answers.length };
}

/** 근거가 생긴 칸의 확률만 모은다(판 기록의 probs 칸에 적는다) */
export function touchedProbs(cells) {
  const out = {};
  for (const [k, c] of Object.entries(cells)) if (c.n > 0) out[k] = Math.round(c.p * 1000) / 1000;
  return out;
}
