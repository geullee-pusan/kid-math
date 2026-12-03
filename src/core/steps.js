// 단계 풀이(2026-12-03 부모 결정): 틀린 꼴에만 붙고, 맞히면 걷어 낸다.
// 빨리 푸는 아이가 멈춰야 할 곳(두 절차가 겹치는 계산, 세는 데서 하나 어긋남, 암산 실수)에서만 멈추게 한다.
// 전체를 느리게 하지 않는다: 이미 아는 꼴에 단계를 걸면 오히려 방해가 된다(전문성 역전 효과).
//   수준 0: 단계 없음 / 1: 열쇠 단계만 / 2: 모든 단계
//   그 꼴(가족)의 문항을 틀리면 한 수준 올린다(많아야 2). 단계를 받고 잇달아 STEP.fadeAfter번 맞히면 한 수준 내린다.
//   버릇 덫(간격과 개수)은 버릇의 비계 단계와 이 수준 가운데 큰 것을 쓴다.
// 단계: { id, kind: 'num' | 'nums' | 'pick', key(열쇠 단계), vars(글 채우기), answer(숫자 | [숫자...] | 보기 키), options? }
// 단계의 맞음·틀림은 판 중간에 한 번 "다시 볼까요?"로만 알린다(스스로 고치게). 채점은 마지막 답으로만 한다.
import { lcm } from './gen-util.js';

export const STEP = { max: 2, fadeAfter: 2 };

/** 틀 → 단계 가족(같은 가족의 틀은 수준을 함께 쓴다) */
export const STEP_FAMILY = {
  'msub-unlike-in': 'mixsub-unlike',
  'iso-angle': 'iso-angle',
  'iso-angle-text': 'iso-angle',
  'tri-third': 'tri-sum',
  'tri-third-text': 'tri-sum',
  'iv-both': 'interval',
  'iv-none': 'interval',
  'iv-loop': 'interval',
  'iv-length': 'interval',
};

/** 이 틀에 단계를 붙일 수 있는가 */
export const hasSteps = (gen) => !!STEP_FAMILY[gen];

/** 수준에 맞는 단계들(수준 0이면 빈 목록) */
export function stepsFor(gen, p, level) {
  if (!level || !hasSteps(gen)) return [];
  const all = allSteps(gen, p);
  return level >= 2 ? all : all.filter((s) => s.key);
}

function allSteps(gen, p) {
  switch (STEP_FAMILY[gen]) {
    case 'mixsub-unlike': {
      const L = lcm(p.b, p.d);
      const A = (p.a * L) / p.b;
      const C = (p.c * L) / p.d;
      const borrow = A < C;
      const out = [
        { id: 'common', kind: 'nums', key: true, vars: { a: p.a, b: p.b, c: p.c, d: p.d, L }, answer: [A, C] },
        { id: 'canSub', kind: 'pick', options: ['yes', 'no'], vars: { A, C, L }, answer: borrow ? 'no' : 'yes' },
      ];
      if (borrow) out.push({ id: 'borrow', kind: 'nums', vars: { w1: p.w1, A, L }, answer: [p.w1 - 1, A + L] });
      return out;
    }
    case 'iso-angle':
      return p.variant === 'apex'
        ? [
            { id: 'isoSame', kind: 'pick', options: ['same', 'diff'], answer: 'same' },
            { id: 'isoRest', kind: 'num', key: true, vars: { apex: p.apex }, answer: 180 - p.apex },
          ]
        : [
            { id: 'isoSame', kind: 'pick', options: ['same', 'diff'], answer: 'same' },
            { id: 'isoSum', kind: 'num', key: true, vars: { base: p.base }, answer: 2 * p.base },
          ];
    case 'tri-sum': {
      const known = p.known ?? [p.a, p.b];
      return [
        { id: 'triTotal', kind: 'pick', options: ['180', '360'], answer: '180' },
        { id: 'triKnown', kind: 'num', key: true, vars: { a: known[0], b: known[1] }, answer: known[0] + known[1] },
      ];
    }
    case 'interval': {
      const more = { 'iv-both': 'more', 'iv-none': 'less', 'iv-loop': 'same', 'iv-length': 'more' }[gen];
      const gaps = gen === 'iv-length' ? p.N - 1 : p.L / p.g;
      return [
        { id: gen === 'iv-length' ? 'gapsFlags' : 'gaps', kind: 'num', key: true, vars: { L: p.L, g: p.g, N: p.N }, answer: gaps },
        { id: gen === 'iv-length' ? 'flagsVsGaps' : 'itemsVsGaps', kind: 'pick', options: ['more', 'same', 'less'], answer: more },
      ];
    }
    default:
      return [];
  }
}

/** 단계 응답 하나가 맞는가 */
export function stepRight(step, value) {
  if (step.kind === 'pick') return value === step.answer;
  if (step.kind === 'num') return Number(value) === step.answer;
  return Array.isArray(value) && value.length === step.answer.length && step.answer.every((x, i) => Number(value[i]) === x);
}

/**
 * 답 하나로 단계 수준을 고친다(제자리). levels: { 가족: { level, streak } }
 * e: { gen, correct, scaffold(그 문항에 붙었던 단계 수준), lesson(강의 안의 답) }
 */
export function updateStepLevel(levels, e) {
  const fam = STEP_FAMILY[e.gen];
  if (!fam || e.lesson) return;
  const s = (levels[fam] ??= { level: 0, streak: 0 });
  if (!e.correct) {
    s.level = Math.min(STEP.max, s.level + 1);
    s.streak = 0;
  } else if ((e.scaffold ?? 0) > 0) {
    s.streak += 1;
    if (s.streak >= STEP.fadeAfter) {
      s.level = Math.max(0, s.level - 1);
      s.streak = 0;
    }
  }
}
