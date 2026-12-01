// 지도의 작은 구역(분수 줄기: 4학년 분수의 덧셈·뺄셈 언저리와 그 위 5학년 크기가 같은 분수·통분·분모가 다른 덧셈)과
// "안다" 확률 계산. 순수 함수만 둔다.
// 근거: docs/전략.md 16.4절(곱셈형 갱신, 반반 나누기), 17.2절(탐색 판).
// 숫자는 모두 임시다. 기록이 쌓이면 고친다.

/**
 * 진단 단위 하나 = 앎 조각 하나의 얼굴 하나.
 * piece: 아이 지도에서 묶어 보이는 조각, face: 절차·그림·까닭·낯선 꼴
 * prior: 첫 짐작. 앞 학년에서 배우는 분수의 뜻은 0.6, 4학년 2학기 분수 덧셈·뺄셈은 0.35~0.5, 까닭은 0.25~0.3(임시)
 * level: 높을수록 위 칸이다. 같은 값이면 높은 쪽부터 묻는다(위에서 아래로).
 * pre: 선수 단위. strict는 엄격한 선, support는 받침 선(16.3절)
 */
export const UNITS = {
  U1: { piece: 'meaning', face: '그림', std: '4수01-09', prior: 0.6, level: 1, pre: [] },
  U2: { piece: 'improper', face: '그림', std: '4수01-10', prior: 0.6, level: 2, pre: [{ u: 'U1', kind: 'strict' }] },
  U3: { piece: 'improper', face: '절차', std: '4수01-10', prior: 0.6, level: 2, pre: [{ u: 'U2', kind: 'support' }] },
  U4: { piece: 'compare', face: '절차', std: '4수01-11', prior: 0.55, level: 2, pre: [{ u: 'U3', kind: 'support' }] },
  U5: { piece: 'addsame', face: '그림', std: '4수01-15', prior: 0.45, level: 3, pre: [{ u: 'U1', kind: 'strict' }] },
  U6: { piece: 'addsame', face: '까닭', std: '4수01-15', prior: 0.3, level: 3, pre: [{ u: 'U5', kind: 'support' }] },
  U7: { piece: 'addsame', face: '절차', std: '4수01-15', prior: 0.5, level: 3, pre: [{ u: 'U1', kind: 'support' }] },
  U8: { piece: 'mixedadd', face: '절차', std: '4수01-15', prior: 0.35, level: 4, pre: [{ u: 'U7', kind: 'strict' }, { u: 'U3', kind: 'strict' }] },
  U9: { piece: 'mixedsub', face: '절차', std: '4수01-15', prior: 0.35, level: 4, pre: [{ u: 'U7', kind: 'strict' }, { u: 'U3', kind: 'strict' }] },
  U10: { piece: 'mixedsub', face: '까닭', std: '4수01-15', prior: 0.25, level: 4, pre: [{ u: 'U9', kind: 'support' }] },
  U11: { piece: 'listing', face: '낯선 꼴', std: null, prior: 0.4, level: 3, pre: [{ u: 'U3', kind: 'support' }] },
  U12: { piece: 'bound', face: '낯선 꼴', std: null, prior: 0.35, level: 4, pre: [{ u: 'U4', kind: 'strict' }, { u: 'U7', kind: 'strict' }] },
  // 위 칸(2026-12-01 더함): 5학년 크기가 같은 분수·약분·통분, 분모가 다른 분수의 크기 비교와 덧셈·뺄셈
  U13: { piece: 'equiv', face: '그림', std: '6수01-06', prior: 0.45, level: 5, pre: [{ u: 'U1', kind: 'strict' }] },
  U14: { piece: 'equiv', face: '절차', std: '6수01-06', prior: 0.45, level: 5, pre: [{ u: 'U13', kind: 'support' }] },
  U15: { piece: 'equiv', face: '까닭', std: '6수01-06', prior: 0.25, level: 5, pre: [{ u: 'U13', kind: 'support' }] },
  U16: { piece: 'cmpunlike', face: '절차', std: '6수01-07', prior: 0.35, level: 6, pre: [{ u: 'U14', kind: 'strict' }, { u: 'U4', kind: 'support' }] },
  U17: { piece: 'addunlike', face: '절차', std: '6수01-08', prior: 0.3, level: 6, pre: [{ u: 'U14', kind: 'strict' }, { u: 'U7', kind: 'strict' }] },
  U18: { piece: 'addunlike', face: '그림', std: '6수01-08', prior: 0.3, level: 6, pre: [{ u: 'U5', kind: 'strict' }, { u: 'U13', kind: 'strict' }] },
  U19: { piece: 'addunlike', face: '까닭', std: '6수01-08', prior: 0.2, level: 6, pre: [{ u: 'U18', kind: 'support' }] },
  U20: { piece: 'mixedunlike', face: '절차', std: '6수01-08', prior: 0.25, level: 7, pre: [{ u: 'U17', kind: 'strict' }, { u: 'U9', kind: 'strict' }] },
};

/** 부주의로 틀릴 확률(16.4절의 β). 임시 */
export const BETA = 0.1;
/** 한 단위의 답이 이웃 단위로 번지는 세기(증거에 곱하는 지수). 0이면 번지지 않는다. 임시 */
export const SPREAD = 0.3;

export function priors() {
  return Object.fromEntries(Object.entries(UNITS).map(([k, u]) => [k, u.prior]));
}

/** 이 문항을 맞힐 확률(예상 정답률). eta는 아는 것 없이 맞힐 확률 */
export function predicted(p, eta, beta = BETA) {
  return p * (1 - beta) + (1 - p) * eta;
}

/** 맞음·틀림 하나를 받아 "안다" 확률을 고친다(베이즈). weight<1이면 증거를 약하게 친다. */
export function bayes(p, correct, eta, beta = BETA, weight = 1) {
  const lk = correct ? 1 - beta : beta; // 알 때
  const ln = correct ? eta : 1 - eta; // 모를 때
  const a = p * lk ** weight;
  const b = (1 - p) * ln ** weight;
  return a / (a + b);
}

function h(p) {
  return p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));
}

/** 이 문항을 내면 그 단위에 대해 기대되는 정보(불확실성이 줄어드는 양) */
export function info(p, eta, beta = BETA) {
  const ps = predicted(p, eta, beta);
  return h(p) - (ps * h(bayes(p, true, eta, beta)) + (1 - ps) * h(bayes(p, false, eta, beta)));
}

/**
 * 답 하나로 확률표를 고친다. 새 표를 돌려준다(원래 표는 그대로). weight<1이면 그 단위의 증거를 약하게 친다
 * (예: 두 단 문항에서 답과 까닭이 엇갈릴 때).
 * - 그 단위는 온전히 고친다.
 * - 맞으면: 절차 단위끼리만 선수 단위로 약하게 번진다(절차의 성공은 아래로 번지고, 이해는 번지지 않는다: 원칙 4).
 * - 틀리면: 그 단위를 선수로 둔 위 단위로 약하게 번진다.
 */
export function update(probs, unit, correct, eta, beta = BETA, weight = 1) {
  const next = { ...probs };
  next[unit] = bayes(probs[unit], correct, eta, beta, weight);
  const me = UNITS[unit];
  if (correct && me.face === '절차') {
    for (const { u } of me.pre) {
      if (UNITS[u].face === '절차') next[u] = bayes(probs[u], true, eta, beta, SPREAD);
    }
  }
  if (!correct) {
    for (const [k, other] of Object.entries(UNITS)) {
      if (other.pre.some((x) => x.u === unit)) next[k] = bayes(probs[k], false, eta, beta, SPREAD);
    }
  }
  return next;
}

/** 이 단위가 정해졌는가(0.15 아래나 0.85 위). 임시 */
export function settled(p) {
  return p < 0.15 || p > 0.85;
}

/**
 * 지난 판들의 기록을 처음부터 다시 계산해 지금의 확률표를 만든다(16.4절: 기록에서 언제든 다시 계산하는 순수 함수).
 * - 지금 지도에 없는 단위의 기록은 건너뛴다(지도가 바뀌어도 옛 기록을 쓸 수 있다).
 * - skip(entry, session)이 참인 기록은 근거로 치지 않는다(화면 결함으로 생긴 답 등).
 * - weak 표시가 있는 답은 절반 세기로 친다.
 * etaOf(gen): 그 틀의 "몰라도 맞힐 확률"
 */
export function replay(sessions, etaOf, skip = () => false, regrade = null) {
  return history(sessions, etaOf, skip, regrade).probs;
}

/**
 * replay와 같되, 단위마다 몇 번 답했는지(counts)도 함께 돌려준다.
 * regrade(e)가 있으면 지금의 채점 규칙으로 다시 채점한다({correct, weak}). 채점 규칙이 고쳐져도 옛 기록을 바르게 쓴다.
 */
export function history(sessions, etaOf, skip = () => false, regrade = null) {
  let probs = priors();
  const counts = {};
  const ordered = [...sessions].sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)));
  for (const s of ordered) {
    const seen = new Set(); // 같은 판에서 같은 문항이 두 번 적힌 것(두 번 누름)은 한 번만 센다
    for (const e of s.log ?? []) {
      if (e.kind !== 'answer' || !e.unit || !UNITS[e.unit] || skip(e, s)) continue;
      const key = JSON.stringify([e.gen, e.params]);
      if (seen.has(key)) continue;
      seen.add(key);
      const eta = etaOf(e.gen);
      if (eta == null) continue;
      const g = regrade?.(e) ?? { correct: e.correct, weak: e.weak };
      probs = update(probs, e.unit, g.correct, eta, BETA, g.weak ? 0.5 : 1);
      counts[e.unit] = (counts[e.unit] ?? 0) + 1;
    }
  }
  return { probs, counts };
}

/**
 * 이 단위를 더 묻지 않아도 되는가. 높은 쪽(0.85 위)은 바로 정한다.
 * 낮은 쪽(0.15 아래)은 서로 다른 문항 두 개 이상에 답했을 때만 정한다(원칙 2: 한 문제로 칠하지 않는다).
 * 2026-12-01 기록: 문항 하나(답과 까닭이 엇갈린 것 포함)로 "비어 있음"이 정해져 다시 묻지 않게 됐다.
 */
export function settledWith(p, count = 0) {
  return p > 0.85 || (p < 0.15 && count >= 2);
}
