// "안다" 확률 계산의 수식만 둔다(순수 함수). 어느 조각·얼굴에 쓰는지는 지도 데이터가 정한다(src/core/state.js).
// 근거: docs/전략.md 16.4절(곱셈형 갱신, 반반 나누기), 17.2절(탐색 판), 학습전략_설계.md 4.2절.
// 2026-12-02: 손으로 적은 단위 20개(UNITS)는 지웠다. 앱 코드에 조각·단위를 직접 적지 않는다(설계 4.1절).
// 숫자는 모두 임시다. 기록이 쌓이면 고친다.

/** 부주의로 틀릴 확률(16.4절의 β). 얼굴마다 따로 둘 수 있게 표로 둔다. 지금은 모두 같다(임시) */
export const BETA = 0.1;
export const FACE_BETA = { 절차: 0.1, 그림: 0.1, 까닭: 0.1, '낯선 꼴': 0.1 };
/** 한 칸의 답이 이웃 칸으로 번지는 세기(증거에 곱하는 지수). 0이면 번지지 않는다. 임시 */
export const SPREAD = 0.3;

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

/** 답 하나가 "안다" 쪽으로 미는 세기(가능도비의 로그). 맞으면 +, 틀리면 −. 찍어서 맞히기 쉬운 문항(η가 큰 것)은 작다 */
export function evidence(correct, eta, beta = BETA, weight = 1) {
  const lk = correct ? 1 - beta : beta;
  const ln = correct ? eta : 1 - eta;
  return weight * Math.log(lk / ln);
}

function h(p) {
  return p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));
}

/** 이 문항을 내면 그 칸에 대해 기대되는 정보(불확실성이 줄어드는 양) */
export function info(p, eta, beta = BETA) {
  const ps = predicted(p, eta, beta);
  return h(p) - (ps * h(bayes(p, true, eta, beta)) + (1 - ps) * h(bayes(p, false, eta, beta)));
}

/** 이 칸이 정해졌는가(0.15 아래나 0.85 위). 임시 */
export function settled(p) {
  return p < 0.15 || p > 0.85;
}

/**
 * 이 칸을 더 묻지 않아도 되는가. 높은 쪽(0.85 위)은 바로 정한다.
 * 낮은 쪽(0.15 아래)은 서로 다른 문항 두 개 이상에 답했을 때만 정한다(원칙 2: 한 문제로 칠하지 않는다).
 * 문항 하나(답과 까닭이 엇갈린 것 포함)로 "비어 있음"을 정하면 다시 묻지 않게 되어 지도가 틀린다.
 */
export function settledWith(p, count = 0) {
  return p > 0.85 || (p < 0.15 && count >= 2);
}
