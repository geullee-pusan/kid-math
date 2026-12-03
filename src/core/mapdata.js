// 지도 데이터(map.json), 버릇 목록(habits.json), 진도선(progress.json)을 계산에 쓰는 꼴로 묶는다. 순수 함수.
// 근거: 학습전략_설계.md 3.1·3.3·4.1절. 데이터를 받아서 쓰고, 조각·단위를 코드에 직접 적지 않는다.
// JSON은 부르는 쪽이 넘긴다(화면은 Vite로 읽고, 시험은 파일로 읽는다).
import { GENS } from './items.js';
import { hasSteps } from './steps.js';

/** 조각의 네 얼굴(아이 화면의 이름은 explore.json의 faces) */
export const FACES = ['절차', '그림', '까닭', '낯선 꼴'];
/** 비계 단계를 화면에 그릴 수 있는 문항 꼴. 다른 꼴은 비계를 그리지 않으므로 item.scaffold를 0으로 적는다 */
export const SCAFFOLD_VIEWS = new Set(['cond', 'densteps']);

export const cellKey = (piece, face) => `${piece}|${face}`;
export const splitKey = (key) => {
  const i = key.indexOf('|');
  return { piece: key.slice(0, i), face: key.slice(i + 1) };
};

/** 학년-학기를 한 줄의 차례 수로. '1-1' → 0, '3-2' → 5, '4-2' → 7, '중1-1' → 12. 모르면 null */
export function semIndex(grade) {
  const m = /^(중)?(\d)-([12])$/.exec(String(grade ?? ''));
  if (!m) return null;
  const g = Number(m[2]) + (m[1] ? 6 : 0);
  return (g - 1) * 2 + (Number(m[3]) - 1);
}

/**
 * @param {{ map: object, habits: object, progress: { school: string, course: string }, lessons?: object }} data
 *   lessons: 강의 데이터(content/lessons.json). 없으면 강의는 그림 설명 없이 예제·짝·확인만 한다
 */
export function makeContext({ map, habits, progress, lessons = null }) {
  const pieces = {};
  for (const p of map.pieces) pieces[p.id] = { ...p, sem: semIndex(p.grade) };
  // 엄격한 선(보류 아님)만 번지기에 쓴다. 보류 선(held)은 두 판단이 엇갈린 선이다.
  const strictPre = {};
  const strictPost = {};
  // 받침 선(줄기 안·줄기 사이, 두 판단이 엇갈려 받침으로 둔 보류 선 포함)은 번지기에 쓰지 않는다.
  // 보완 뒤 아래 칸 재기(session.js의 root 칸)가 엄격한 선수 다음 차례로 쓴다. held: 보류 선
  const supportPre = {};
  for (const l of map.links) {
    if (!pieces[l.from] || !pieces[l.to]) continue;
    if (l.kind === 'support') {
      (supportPre[l.to] ??= []).push({ from: l.from, held: !!l.held });
      continue;
    }
    if (l.kind !== 'strict' || l.held) continue;
    (strictPre[l.to] ??= []).push(l.from);
    (strictPost[l.from] ??= []).push(l.to);
  }
  // 문항 틀 → 조각·얼굴·버릇. 지금 앱에 없는 틀이나 지도에 없는 조각은 건너뛴다.
  const genCell = {};
  const cellGens = {};
  for (const [gen, g] of Object.entries(map.gens ?? {})) {
    if (!GENS[gen]) continue;
    const piece = g.piece && pieces[g.piece] && FACES.includes(g.face) ? g.piece : null;
    genCell[gen] = { piece, face: piece ? g.face : null, habits: [...(g.habits ?? [])] };
    if (piece) (cellGens[cellKey(piece, g.face)] ??= []).push(gen);
  }
  const habitList = (habits?.habits ?? []).map((h) => {
    const trapGens = Object.keys(genCell).filter((gen) => genCell[gen].habits.includes(h.id));
    const levels = Object.keys(h.scaffold ?? { 0: '' }).map(Number);
    return {
      id: h.id,
      name: h.name,
      tags: [...(h.tags ?? [])],
      scaffoldNames: h.scaffold ?? {},
      maxScaffold: Math.max(0, ...levels),
      trapGens,
      // 비계를 화면에 그릴 수 있는 덫 문항이 하나도 없으면, 비계 없이 피한 것도 비계 거두기에 센다
      scaffoldable: trapGens.some((gen) => SCAFFOLD_VIEWS.has(GENS[gen].view) || hasSteps(gen)),
    };
  });
  return {
    version: map.version,
    pieces,
    pieceList: map.pieces.map((p) => p.id),
    lanes: map.lanes,
    strictPre,
    strictPost,
    supportPre,
    genCell,
    cellGens,
    habits: habitList,
    habitRules: habits?.rules ?? {},
    lessons: lessons?.lessons ?? {},
    progress: {
      school: progress.school,
      course: progress.course,
      schoolIdx: semIndex(progress.school),
      courseIdx: semIndex(progress.course),
    },
  };
}

/** 문항이 있는 얼굴들(이 조각에서 앱이 물을 수 있는 것) */
export function askableFaces(ctx, piece) {
  return FACES.filter((f) => ctx.cellGens[cellKey(piece, f)]?.length);
}

/**
 * 진도선에 견준 조각의 자리. 시작 확률을 정한다(학습전략_설계.md 3.3절).
 *   school: 학교 진도 이하, course: 교과 진도 이하, near: 그 위 두 학기, far: 더 위(또는 학기를 모름)
 */
export function bandOf(ctx, piece) {
  const s = ctx.pieces[piece]?.sem;
  const { schoolIdx, courseIdx } = ctx.progress;
  if (s == null || schoolIdx == null || courseIdx == null) return 'far';
  if (s <= schoolIdx) return 'school';
  if (s <= courseIdx) return 'course';
  if (s <= courseIdx + 2) return 'near';
  return 'far';
}
