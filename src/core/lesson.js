// 강의(가르치기)의 계획. 판(session.js) 안에서 "재기 → 가르치기 → 다시 재기"를 오간다. 순수 함수.
// 근거: docs/학습하기_공부하기_설계.md 1절(오가는 규칙), 2절(강의 한 편), 5절(부모 결정), 참고자료/노트/강의_교수법_검토.md.
// 강의 한 편(칸 = 조각 × 얼굴 하나):
//   [여는 확인(아이가 고른 강의만)] → [아이가 고름: 바로 짝 문제 / 설명도] → [그림 설명(강의 데이터가 있으면)]
//   → [완성 예제("왜 그런지"가 있는 틀이면)] → 짝 문항 → (짝을 틀리면 예제 한 번 더 → 둘째 짝) → 숨 고르기(다른 칸 쉬운 문항)
//   → 다른 꼴 확인 → 한 줄 정리
// 강의 안의 답은 약하게(BANK.lessonWeight) 센다. 여는 확인과 숨 고르기는 온 세기다. 지도를 칠하는 것은 다른 날 다시 확인뿐이다.
import { GENS } from './items.js';
import { FACES, cellKey, splitKey } from './mapdata.js';
import { canServe, onMap } from './bank.js';
import { faceStatus } from './state.js';

/** 모두 임시값(설계 1.2절) */
export const LESSON = {
  maxProbes: 2, // 한 판에서 "다른 꼴로 한 번 더 재기"를 하는 최대 횟수
  fastRatio: 1 / 3, // 아이 자신의 응답 시간 중앙값의 이만큼보다 빠른 오답은 찍기로 보고 가르치지 않는다
  fastMinAnswers: 3, // 중앙값을 낼 만큼 답이 쌓인 뒤에만 빠르기를 본다
  probeMinP: 0.35, // 답하기 전 "안다" 확률이 이보다 낮던 칸은 틀려도 새 정보가 없어 다시 재지 않는다(설계 1.2절 M2: 0.35~0.65는 불확실, 그 위는 실수일 수 있음)
  seats: 1, // 강의 한 편이 대신하는 정규 자리 수(판이 너무 길어지지 않게). 남은 자리 안에서만, 덫 칸 자리는 남긴다
};

/** 강의가 붙는 판의 칸 이름 */
export const LESSON_SLOT = 'lesson';
/** 강의 안의 단계 가운데 약하게 세는 것(여는 확인·숨 고르기는 온 세기) */
export const WEAK_STEPS = new Set(['pair', 'pair2', 'check']);

/** 이 칸을 가르칠 수 있는가: 짝 문항을 낼 문항 틀이 있어야 한다 */
export function canTeach(ctx, key) {
  return (ctx.cellGens[key] ?? []).length > 0;
}

/** 강의 데이터(content/lessons.json). 없으면 null: 그림 설명 없이 예제·짝·확인만 한다 */
export function lessonData(ctx, key) {
  return ctx.lessons?.[key] ?? null;
}

/**
 * 강의 한 편을 짠다. origin: 'auto'(두 번 잇달아 틀림) | 'stuck'(어떻게 시작할지 모르겠어요) | 'kid'(아이가 진도와 성취도에서 고름)
 * mistake: { gen, tags } 틀린 답(있으면 그 틀과 틀린 생각에서 설명을 시작한다)
 */
export function planLesson(ctx, start, key, origin, mistake = null) {
  const gens = ctx.cellGens[key] ?? [];
  if (!gens.length) return null;
  const { piece, face } = splitKey(key);
  const withWhy = gens.filter((g) => GENS[g].why);
  const wrongGen = mistake?.gen && gens.includes(mistake.gen) ? mistake.gen : null;
  const gen = wrongGen && GENS[wrongGen].why ? wrongGen : withWhy[0] ?? wrongGen ?? gens[0];
  const others = gens.filter((g) => g !== gen);
  const other = others[0] ?? null;
  let otherBank = null;
  if (!other && ctx.bank) {
    const it = (ctx.bank.byPiece[piece] ?? [])
      .filter((x) => x.face === face && onMap(ctx, x) && canServe(x, start?.today ?? '1970-01-01', start?.bankSeen?.[x.id]))
      .sort((a, b) => a.depth - b.depth || a.id.localeCompare(b.id))[0];
    otherBank = it?.id ?? null;
  }
  const data = lessonData(ctx, key);
  const steps = [];
  if (origin === 'kid') steps.push('open');
  if (data?.explain?.length) steps.push('explain');
  if (GENS[gen].why) steps.push('show');
  steps.push('pair', 'break');
  if (other || otherBank) steps.push('check');
  steps.push('wrap');
  return { key, piece, face, origin, gen, other, otherBank, steps, i: 0, tags: [...(mistake?.tags ?? [])], down: false, choice: null };
}

/** 지금 단계(없으면 null) */
export const lessonStep = (lesson) => (lesson && lesson.i < lesson.steps.length ? lesson.steps[lesson.i] : null);

/**
 * 답 하나를 받은 뒤 강의를 고친다(제자리에서 바꾼다. lesson.i는 이미 다음 단계를 가리킨다).
 * - 여는 확인을 맞힘: 아이가 고른 강의면 "바로 짝 문제 / 설명도"를 묻는다(설계 5절 1번).
 * - 여는 확인을 틀림: 틀린 생각을 적어 둔다(설명이 거기서 시작한다).
 * - 짝 문항을 틀림: 예제를 한 번 더 보이고 둘째 짝 문항을 낸다. 둘째 짝도 틀리면 강의를 접는다(아래 칸으로).
 */
export function afterLessonAnswer(lesson, step, correct, tags = []) {
  if (!lesson) return;
  const rest = lesson.steps.slice(lesson.i);
  const head = lesson.steps.slice(0, lesson.i);
  if (step === 'open') {
    if (correct && lesson.origin === 'kid') lesson.steps = [...head, 'choose', ...rest];
    if (!correct) lesson.tags = [...new Set([...lesson.tags, ...tags])];
  } else if (step === 'pair' && !correct) {
    lesson.tags = [...new Set([...lesson.tags, ...tags])];
    const again = GENS[lesson.gen].why ? ['show', 'pair2'] : ['pair2'];
    lesson.steps = [...head, ...again, ...rest];
  } else if (step === 'pair2' && !correct) {
    // 접는다: 같은 판에서 더 몰아붙이지 않는다. 한 줄 정리만 남기고, 선수 조각을 다음 판에 먼저 잰다(설계 1.2절 T → 아래 칸)
    lesson.down = true;
    lesson.steps = [...head, 'wrap'];
  }
}

/** 아이가 "바로 짝 문제 / 설명도"를 골랐다(설명을 안 들으면 설명·예제 단계를 뺀다) */
export function applyChoice(lesson, wantExplain) {
  lesson.choice = wantExplain ? 'explain' : 'skip';
  if (!wantExplain) lesson.steps = [...lesson.steps.slice(0, lesson.i), ...lesson.steps.slice(lesson.i).filter((s) => s !== 'explain' && s !== 'show')];
}

/** 이 오답이 찍기처럼 빠른가(아이 자신의 응답 시간 중앙값의 1/3보다 빠름) */
export function isFastWrong(log, ms) {
  const times = log.filter((x) => x.kind === 'answer' && Number.isFinite(x.ms)).map((x) => x.ms).sort((a, b) => a - b);
  if (times.length < LESSON.fastMinAnswers || !Number.isFinite(ms)) return false;
  const mid = times[Math.floor(times.length / 2)];
  return ms < mid * LESSON.fastRatio;
}

/**
 * 진도와 성취도의 칸(분야 × 학기)에서 아이가 고를 강의 목록. 약한 곳을 먼저 권한다(막지는 않는다).
 * band: computeAreas의 띠(pieces에 지도 조각 id). state: buildState 결과.
 * 차례: 보완이 필요한 칸(fixNeeds) → 다질 곳 → 아직 안 가 본 면 → 확률이 낮은 면. 튼튼한 면은 뒤로.
 */
export function studyOptions(ctx, state, band) {
  const need = new Set((state.fixNeeds ?? []).map((x) => x.key));
  const out = [];
  for (const x of band?.pieces ?? []) {
    if (x.kind !== 'piece') continue;
    for (const face of FACES) {
      const key = cellKey(x.id, face);
      if (!canTeach(ctx, key)) continue;
      const c = state.cells[key];
      const st = faceStatus(c);
      const rank = need.has(key) ? 0 : st === 'deeper' ? 1 : st === 'open' ? 2 : st === 'near' ? 3 : 4;
      out.push({ key, piece: x.id, face, name: ctx.pieces[x.id].name, status: st, rank, p: c?.p ?? 0, hasLesson: !!lessonData(ctx, key), recommended: rank <= 1 });
    }
  }
  return out.sort((a, b) => a.rank - b.rank || a.p - b.p || a.key.localeCompare(b.key));
}
