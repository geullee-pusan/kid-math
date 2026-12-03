// 오늘의 판(Q2·Q3). 지도 상태에서 한 판의 문항을 하나씩 고른다. 순수 함수만 둔다(같은 시드·같은 기록·같은 답이면 늘 같은 판).
// 근거: 학습전략_설계.md 2.5절·4.3절(판의 차례), 전략.md 17.2절(탐색: 정보 × 예상 정답률 띠), 17.6절(나중에, 빈 면, 잃는 표시 없음).
//
// 판의 차례(칸): 다시 확인 → 미뤘던 것(다른 꼴로) → 보완 꾸러미(4.5절) → 지금 단원(교과 진도선 학기)의 빈 면
//   → 심화 사다리(문제은행, 깊이 2 → 3 → 4) → 탐색 → 버릇 덫
//   칸마다 후보가 없으면 다음 칸으로 넘긴다. 보완 꾸러미 다음의 "아래 칸"(root)은 강의를 접었거나 보완이 필요한 칸의
//   선수 조각을 잰다: 엄격한 선수 → 확정된 받침 선 → 보류된 받침 선(줄기 사이 선 포함) 차례(설계 학습하기 1.2절 T → 아래 칸).
//   그 앞의 "다시 재기"(redo)는 오늘 아직 답하지 않은 다질 곳을 판마다 하나 다시 묻는다(틀린 꼴이면 단계 풀이가 붙는다). 버릇 덫 칸은 자리를 늘 하나 잡아 둔다(판 길이에 밀려 빠지지 않게).
// 보완 꾸러미(설계 4.5절, 전략 16.6절): ① 예제 보기(그 틀의 "왜 그런지"를 한 줄씩, 문항 없이) → ② 같은 틀의 짝 문항
//   → ③ 같은 조각·얼굴의 다른 틀 문항(없으면 같은 조각·얼굴의 문제은행 문항). 답은 수업 직후라 약하게 센다.
// 심화 사다리: 교과 진도선과 그 아래 학기의 조각 가운데 "거의" 이상인 조각에 문제은행 문항을, 아이가 맞힌 깊이의 다음으로.
//   첫 풀이가 있거나 앱에서 낸 문항은 28일 뒤에만 다시 낸다. 지금 푸는 책(book.current)과 조각 없는 문항은 내지 않는다.
// 강의(src/core/lesson.js, 설계 docs/학습하기_공부하기_설계.md 1절): 재기에서 한 번 틀리면 다른 꼴로 한 번 더 재고(probe),
//   또 틀리거나 "어떻게 시작할지 모르겠어요"를 고르면 그 자리에서 강의 한 편을 연다. 한 판에 강의는 하나(보완 꾸러미도 하나로 친다).
//   찍기처럼 빠른 오답, 버릇 덫에서만 틀린 것은 가르치지 않는다. 강의 단계는 판 길이에 더해진다(판이 강의 때문에 잘리지 않게).
//   아이가 진도와 성취도에서 고른 강의(공부하기)는 그 강의만 하는 짧은 판이다.
// 늘 지키는 것:
//   - 몸풀기(pairsum)는 내지 않는다(2026-12-02 부모 결정). 쉬운 시작은 다시 확인 문항이 맡는다. 첫 판은 교과 진도 칸부터.
//   - 잇달아 두 번 틀리면 다음은 가장 맞힐 법한 문항.
//   - "나중에"는 틀린 증거가 아니다. 미룬 칸은 다른 문항이 지난 뒤 다른 틀로 돌아온다(다음 판이면 앞쪽에).
//   - 같은 조각은 한 판에 두 번까지(미룬 것은 세지 않는다). 같은 틀은 한 판에 한 번(그 칸에 다른 틀이 있으면).
//   - 얼굴마다 판에 한 번은 나온다(빈 면은 판마다 한 번).
//   - 문항이 있는 칸(map.gens에 틀이 있는 조각·얼굴)만 후보다.
import { GENS, gradeItem, makeItem } from './items.js';
import { FACES, SCAFFOLD_VIEWS, askableFaces, bandOf, cellKey, splitKey } from './mapdata.js';
import { FACE_BETA, info, predicted, settledWith } from './model.js';
import { EASY_WEIGHT, STATUS, applyAnswer, faceStatus, initCells, kidFaceStatus, pieceStatus } from './state.js';
import { BANK, bankItem, canServe, gradeBank, onMap } from './bank.js';
import { pickTrapHabit } from './habits.js';
import { LESSON, LESSON_SLOT, WEAK_STEPS, afterLessonAnswer, applyChoice, canTeach, isFastWrong, lessonStep, planLesson } from './lesson.js';
import { createRng, seedFrom } from './rng.js';
import { STEP_FAMILY, hasSteps, updateStepLevel } from './steps.js';

/** 판의 규칙. 모두 임시 */
export const RULES = {
  maxItems: 11, // (옛 기준) 문항 수로 끝내던 때의 한 판. 지금은 시간으로 끝낸다(아래 targetMs). 공부하기 판과 시험의 기준으로 남긴다
  minItems: 10, // 정규 문항은 적어도 이만큼(빨리 끝나도). 같은 틀을 되풀이할 칸밖에 없으면 이 뒤에 판을 끝낸다
  // 판 길이는 시간으로 정한다(2026-12-03 부모 승인: 설계는 한 번 10~15분이다. 빨리 푸는 아이에게 11문항은 몇 분이면 끝난다)
  targetMs: 12 * 60 * 1000, // 한 판의 목표 시간
  capItems: 30, // 아주 빨리 풀어도 정규 문항은 이만큼까지
  assumeMs: 66000, // 걸린 시간을 모를 때(옛 기록, 가상 학생) 한 문항에 드는 시간으로 본다. 12분 ÷ 66초 ≈ 11문항(옛 판 길이와 같다)
  clampMs: [2000, 180000], // 한 문항의 시간은 이 안으로 자른다(자리를 비운 시간을 판 길이에 넣지 않는다)
  // 깊이 쪽(2026-12-03): 이 판에서 맞힌 비율이 높으면 판의 뒤쪽을 심화 사다리(문제은행 깊이 3~4)와 낯선 꼴로 채운다
  deepAfter: 6, // 이만큼 답한 뒤부터 본다
  deepRate: 0.8, // 이 판에서 맞힌 비율이 이만큼 이상이면 깊이 쪽
  deepLadder: 8, // 깊이 쪽일 때 심화 사다리 문항은 판에 이만큼까지(평소 칸의 몫 3을 넘어)
  deepFaceBonus: 0.3, // 깊이 쪽일 때 탐색 칸에서 낯선 꼴·까닭 면에 더하는 점수
  quota: { review: 2, return: 2, fix: 3, redo: 1, root: 2, course: 4, ladder: 3, trap: 1 }, // 칸마다 많아야 이만큼. 탐색은 남은 자리를 채운다
  band: [0.6, 0.85], // 예상 정답률 띠(17.2절 흥미 규칙)
  maxPerPiece: 2, // 한 판에서 같은 조각을 묻는 최대 횟수(미룬 것은 세지 않는다)
  easyAfterWrong: 2, // 잇달아 이만큼 틀리면 다음은 가장 맞힐 법한 문항
  returnGap: 2, // 미룬 문항은 다른 문항이 이만큼 지난 뒤에 돌아온다
  reviewMinP: 0.6, // 다시 확인은 안다고 본 칸만(쉽게 시작). 낮은 칸은 지금 단원·탐색이 맡는다
  lineBonus: 0.03, // 학교 진도선과 교과 진도선 사이(그 위 두 학기까지)의 근거 없는 칸을 먼저(설계 3.3절)
  upPerSession: 1, // 위쪽도 본다(16.4절): 탐색의 첫 문항은 선수 조각을 이미 보인 위 칸(교과 진도선 위)의 근거 없는 얼굴
};
export const SLOTS = ['review', 'return', 'fix', 'redo', 'root', 'course', 'ladder', 'explore', 'trap'];

/**
 * start: state.js buildState()의 결과. ctx: mapdata.js makeContext()의 결과.
 * 판의 상태는 데이터만 담는다(structuredClone으로 복사한다).
 */
export function createSession(ctx, seed, start, opts = {}) {
  const today = start?.today ?? '1970-01-01';
  const habits = start?.habits ?? {};
  const study = opts.study ? planLesson(ctx, { ...(start ?? {}), today }, opts.study, 'kid') : null;
  return {
    seed,
    today,
    n: 0,
    cells: structuredClone(start?.cells ?? initCells(ctx)),
    warm: false, // 몸풀기는 2026-12-02 부모 결정으로 뺐다. 첫 판도 지금 상태에 맞는 문항으로 시작한다(학습하기)
    pending: structuredClone(start?.pending ?? []),
    genLast: { ...(start?.genLast ?? {}) },
    habits: structuredClone(habits),
    trap: start ? pickTrapHabit(habits, ctx, today) : null,
    fix: study ? null : planFix(ctx, start),
    rootNeeds: study ? [] : structuredClone(start?.rootNeeds ?? []), // 아래 칸을 잴 칸(state.js rootNeedsOf)
    study: !!study, // 공부하기(아이가 고른 강의만 하는 판)
    lesson: study, // 지금 하는 강의(없으면 null)
    lessonUsed: !!study, // 이 판에서 강의를 이미 열었는가(한 판에 하나)
    probe: null, // 다른 꼴로 한 번 더 잴 칸 { key, gen }
    probes: 0,
    extra: 0, // 강의 단계 수(판 길이에 더한다)
    elapsed: 0, // 이 판에서 쓴 시간(ms, 문항마다 잘라 더함). 판 길이를 정한다
    stepLevels: structuredClone(start?.stepLevels ?? {}), // 단계 풀이 수준(판 안에서도 바로 고친다)
    bankSeen: { ...(start?.bankSeen ?? {}) },
    ladder: { ...(start?.ladder ?? {}) },
    ladderStop: {},
    usedBank: [],
    stage: 0,
    served: {},
    askedPiece: {},
    usedGens: [],
    deferred: [],
    wrongStreak: 0,
    log: [],
  };
}

/**
 * 이 판의 예상 문항 수(정규 + 강의 단계). 시간으로 끝낸다: 지금까지 쓴 시간과 이 판의 한 문항 평균 시간으로
 * 목표 시간(targetMs)까지 남은 문항 수를 어림한다. 정규 문항은 minItems ~ capItems.
 * 공부하기 판은 강의만 하므로 쓰지 않는다. 걸린 시간을 모르면 assumeMs로 본다(가상 학생은 옛 판 길이 11과 같다).
 */
function total(state) {
  const extra = (state.warm ? 1 : 0) + (state.extra ?? 0);
  const elapsed = state.elapsed ?? 0;
  const avg = state.n > 0 ? Math.max(RULES.clampMs[0], elapsed / state.n) : RULES.assumeMs;
  const more = Math.ceil(Math.max(0, RULES.targetMs - elapsed) / avg);
  const base = Math.max(RULES.minItems + extra, Math.min(RULES.capItems + extra, state.n + more));
  // 시간이 다 돼도 아직 나오지 않은 버릇 덫 자리는 남긴다(덫 칸은 판마다 하나)
  return Math.max(base, state.n + trapReserve(state));
}
/** 한 문항에 쓴 시간(잘라서). 모르면 assumeMs */
function spent(ms) {
  return Number.isFinite(ms) ? Math.min(RULES.clampMs[1], Math.max(RULES.clampMs[0], ms)) : RULES.assumeMs;
}
/** 깊이 쪽인가: 이 판의 정규 답(강의 안의 답은 빼고)이 deepAfter개 이상이고 맞힌 비율이 deepRate 이상 */
export function deepMode(state) {
  const own = state.log.filter((x) => x.kind === 'answer' && !x.lessonStep && x.slot !== 'easy');
  return own.length >= RULES.deepAfter && own.filter((x) => x.correct).length / own.length >= RULES.deepRate;
}
/** 보완 꾸러미도 강의 하나로 친다 */
const lessonBlocked = (state) => state.lessonUsed || !!state.fix;

/**
 * 이 판의 보완 꾸러미(없으면 null). start.fixNeeds(state.js)의 첫 칸으로 짠다.
 * 틀: 틀렸던 틀에 "왜 그런지"가 있으면 그 틀, 없으면 그 칸에서 "왜 그런지"가 있는 틀. 다른 틀: 틀렸던 틀이 남으면 그것.
 */
function planFix(ctx, start) {
  for (const need of start?.fixNeeds ?? []) {
    const gens = ctx.cellGens[need.key] ?? [];
    if (!gens.length) continue;
    const { piece, face } = splitKey(need.key);
    const withWhy = gens.filter((g) => GENS[g].why);
    const wrong = need.gen && gens.includes(need.gen) ? need.gen : null;
    const gen = wrong && GENS[wrong].why ? wrong : withWhy[0] ?? wrong ?? gens[0];
    const others = gens.filter((g) => g !== gen);
    const other = wrong && others.includes(wrong) ? wrong : others[0] ?? null;
    let otherBank = null;
    if (!other && ctx.bank) {
      const it = (ctx.bank.byPiece[piece] ?? [])
        .filter((x) => x.face === face && onMap(ctx, x) && canServe(x, start.today, start.bankSeen?.[x.id]))
        .sort((a, b) => a.depth - b.depth || a.id.localeCompare(b.id))[0];
      otherBank = it?.id ?? null;
    }
    const steps = [GENS[gen].why ? 'show' : null, 'pair', other || otherBank ? 'other' : null].filter(Boolean);
    return { key: need.key, piece, face, gen, other, otherBank, reason: need.reason, steps, i: 0 };
  }
  return null;
}

function bandWeight(ps) {
  const [lo, hi] = RULES.band;
  if (ps >= lo && ps <= hi) return 1;
  const dist = ps < lo ? lo - ps : ps - hi;
  return Math.exp(-12 * dist);
}

/** 이 칸에 쓸 틀: 이 판에서 아직 안 쓴 틀, 미룬 틀은 피하고, 그 가운데 가장 오래전에 낸 것 */
function genFor(ctx, state, key) {
  const all = ctx.cellGens[key] ?? [];
  if (!all.length) return null;
  const avoid = state.deferred.find((x) => x.key === key)?.gen ?? state.pending.find((x) => x.key === key)?.gen;
  let pool = all.filter((g) => g !== avoid);
  if (!pool.length) pool = all;
  const fresh = pool.filter((g) => !state.usedGens.includes(g));
  const repeat = fresh.length === 0;
  if (!repeat) pool = fresh;
  const last = (g) => state.genLast[g] ?? '';
  const gen = [...pool].sort((a, b) => last(a).localeCompare(last(b)))[0];
  return { gen, repeat };
}

function pieceFree(state, piece) {
  return !piece || (state.askedPiece[piece] ?? 0) < RULES.maxPerPiece;
}

function waiting(state, key) {
  const d = state.deferred.find((x) => x.key === key);
  return d && state.n - d.at <= RULES.returnGap;
}

/** 한 칸의 후보(틀, 예상 정답률, 정보). 물을 수 없으면 null */
function cand(ctx, state, key) {
  const { piece, face } = splitKey(key);
  if (!pieceFree(state, piece) || waiting(state, key)) return null;
  const g = genFor(ctx, state, key);
  if (!g) return null;
  const c = state.cells[key];
  const eta = GENS[g.gen].eta;
  const ps = predicted(c.p, eta, FACE_BETA[face]);
  return { key, piece, face, gen: g.gen, repeat: g.repeat, p: c.p, ps, info: info(c.p, eta, FACE_BETA[face]) };
}

/** 이 후보가 같은 틀 되풀이인데, 판이 이미 충분히 길면 내지 않는다 */
function tooMuchRepeat(state, x) {
  return x.repeat && state.n - (state.warm ? 1 : 0) >= RULES.minItems;
}

function askableKeys(ctx) {
  return Object.keys(ctx.cellGens);
}

/** 탐색 칸의 후보와 점수(정보 × 예상 정답률 띠, 17.2절). 정해진 칸은 빼고 */
export function candidates(ctx, state) {
  const out = [];
  for (const key of askableKeys(ctx)) {
    const c = state.cells[key];
    if (settledWith(c.p, c.items.length)) continue;
    const x = cand(ctx, state, key);
    if (!x || tooMuchRepeat(state, x)) continue;
    const band = bandOf(ctx, x.piece);
    const between = c.n === 0 && band !== 'far' ? RULES.lineBonus : 0;
    const back = state.deferred.some((d) => d.key === key) ? 0.05 : 0;
    const sem = ctx.pieces[x.piece].sem ?? 0;
    x.score = x.info * bandWeight(x.ps) + between + back + sem * 0.001 - (x.repeat ? 0.5 : 0);
    out.push(x);
  }
  return out;
}

/** 아직 이 판에 한 번도 나오지 않은 얼굴(물을 수 있는 칸이 남은 것만) */
export function missingFaces(state, list) {
  const done = new Set(state.log.filter((x) => x.face).map((x) => x.face));
  return [...new Set(list.map((c) => c.face))].filter((f) => !done.has(f));
}

function trapCovered(state) {
  if (!state.trap) return true;
  // 그 버릇을 가진 문항이 이미 나왔어도, 버릇에 필요한 비계 없이 나왔으면 덫 칸은 따로 낸다
  // (2026-12-03: 다질 곳 다시 재기·보완 꾸러미가 비계를 그릴 수 없는 조건 문항을 내면서 비계 2 덫이 나오지 않던 것을 고침)
  return state.log.some((x) => (x.habits ?? []).includes(state.trap.habit) && (x.scaffold ?? 0) >= (state.trap.scaffold ?? 0));
}
function trapReserve(state) {
  return state.trap && !(state.served.trap > 0) && !trapCovered(state) ? 1 : 0;
}

const byScore = (a, b) => b.score - a.score || a.key.localeCompare(b.key);

function pick(ctx, state, slot) {
  const course = ctx.progress.course;
  switch (slot) {
    case 'review': {
      // 다시 확인 날이 지난 칸 가운데 가장 오래된 것. 같으면 맞힐 법한 것부터(쉽게 시작)
      const list = [];
      for (const key of askableKeys(ctx)) {
        const c = state.cells[key];
        if (c.n === 0 || !c.due || c.due > state.today || c.p < RULES.reviewMinP) continue;
        const x = cand(ctx, state, key);
        if (x) list.push({ ...x, due: c.due });
      }
      list.sort((a, b) => a.due.localeCompare(b.due) || b.ps - a.ps || a.key.localeCompare(b.key));
      return list[0] ?? null;
    }
    case 'return': {
      // 지난 판에서 "나중에"를 누른 칸. 다른 틀로 앞쪽에 돌아온다(17.6절 장치 4)
      const list = [];
      for (const d of state.pending) {
        if (!ctx.cellGens[d.key]) continue;
        const x = cand(ctx, state, d.key);
        if (x) list.push({ ...x, day: d.day });
      }
      list.sort((a, b) => a.day.localeCompare(b.day) || a.key.localeCompare(b.key));
      return list[0] ?? null;
    }
    case 'course': {
      // 교과 진도선 학기의 빈 면: 아직 0.85를 넘지 않은 칸. 근거가 하나도 없는 면을 먼저
      const list = [];
      for (const key of askableKeys(ctx)) {
        const { piece } = splitKey(key);
        if (ctx.pieces[piece].grade !== course) continue;
        const c = state.cells[key];
        if (c.p > 0.85 || settledWith(c.p, c.items.length)) continue;
        const x = cand(ctx, state, key);
        if (!x || tooMuchRepeat(state, x)) continue;
        x.score = (c.n === 0 ? 1 : 0) + x.info * bandWeight(x.ps) - (x.repeat ? 0.5 : 0);
        list.push(x);
      }
      // 빈 면은 판마다 한 번: 자리가 모자라면 아직 안 나온 얼굴부터(탐색 칸과 같은 규칙). 지금 단원에 그 얼굴이 없으면 그대로
      const narrowed = restrictMissing(state, candidates(ctx, state));
      if (narrowed.length && missingFaces(state, narrowed).length) {
        const faces = new Set(narrowed.map((y) => y.face));
        const only = list.filter((y) => faces.has(y.face));
        if (only.length < list.length) return only.sort(byScore)[0] ?? null;
      }
      return list.sort(byScore)[0] ?? null;
    }
    case 'redo': {
      // 다질 곳 다시 재기(2026-12-03): "다질 곳"이 된 칸은 확률이 낮아 탐색·지금 단원이 "정해진 칸"으로 보고 다시 묻지 않는다.
      // 보완 꾸러미도 새로 틀려야 열린다. 그래서 오늘 아직 답하지 않은 다질 곳을 판마다 하나 다시 묻는다(단계 풀이가 있으면 붙는다).
      // 맞히면 확률이 올라 다질 곳에서 벗어나고 보통 칸처럼 돌아온다. 틀리면 다음 날 다시 묻는다.
      const list = [];
      for (const key of askableKeys(ctx)) {
        const c = state.cells[key];
        // 다질 곳의 근거(확률 0.3 아래, 서로 다른 문항 둘 이상을 틀림). 마지막 답이 맞았어도(찍어 맞힘일 수 있다) 확률이 낮으면 다시 묻는다
        const weak = c.p < STATUS.deeperP && c.wrongItems.length >= 2;
        if (!weak || (c.last && c.last >= state.today) || state.fix?.key === key) continue;
        const x = cand(ctx, state, key);
        if (x) list.push({ ...x, last: c.last ?? '' });
      }
      const ci = ctx.progress.courseIdx ?? 0;
      const dist = (x) => Math.abs((ctx.pieces[x.piece].sem ?? 99) - ci);
      list.sort((a, b) => a.last.localeCompare(b.last) || dist(a) - dist(b) || a.key.localeCompare(b.key));
      return list[0] ?? null;
    }
    case 'root': {
      for (const need of state.rootNeeds ?? []) {
        const x = rootPick(ctx, state, need);
        if (x) return x;
      }
      return null;
    }
    case 'fix': {
      const f = state.fix;
      if (!f || f.i >= f.steps.length) return null;
      const step = f.steps[f.i];
      const c = state.cells[f.key];
      const base = { key: f.key, piece: f.piece, face: f.face, step };
      if (step === 'show') return { ...base, gen: f.gen, show: true, ps: null };
      const gen = step === 'pair' ? f.gen : f.other;
      if (gen) return { ...base, gen, ps: predicted(c.p, GENS[gen].eta, FACE_BETA[f.face]) };
      const it = ctx.bank?.byId?.[f.otherBank];
      return it ? { ...base, gen: 'bank', bank: it, ps: predicted(c.p, it.eta, FACE_BETA[f.face]) } : null;
    }
    case 'ladder': {
      // 심화 사다리: 교과 진도선 학기에 가까운 조각부터, 맞힌 깊이의 다음 계단(2 → 3 → 4)
      const bank = ctx.bank;
      const ci = ctx.progress.courseIdx;
      if (!bank || ci == null) return null;
      const list = [];
      for (const piece of Object.keys(bank.byPiece)) {
        const pc = ctx.pieces[piece];
        if (!pc || pc.sem == null || pc.sem > ci || state.ladderStop[piece] || !pieceFree(state, piece)) continue;
        if (!['near', 'canDo', 'strong'].includes(pieceStatus(ctx, state.cells, piece, false).status)) continue;
        const next = Math.max(BANK.ladderFrom, (state.ladder[piece] ?? 0) + 1);
        if (next > BANK.ladderTo) continue;
        const items = bank.byPiece[piece]
          .filter((it) => onMap(ctx, it) && it.depth >= next && it.depth <= BANK.ladderTo && !state.usedBank.includes(it.id) && canServe(it, state.today, state.bankSeen[it.id]))
          .sort((a, b) => a.depth - b.depth || (a.first ? 1 : 0) - (b.first ? 1 : 0) || a.id.localeCompare(b.id));
        const it = items[0];
        if (!it) continue;
        const c = state.cells[cellKey(piece, it.face)];
        list.push({ key: cellKey(piece, it.face), piece, face: it.face, gen: 'bank', bank: it, ps: predicted(c.p, it.eta, FACE_BETA[it.face]), sem: pc.sem, depth: it.depth });
      }
      list.sort((a, b) => b.sem - a.sem || a.depth - b.depth || ctx.pieceList.indexOf(a.piece) - ctx.pieceList.indexOf(b.piece));
      return list[0] ?? null;
    }
    case 'explore': {
      const list = restrictMissing(state, candidates(ctx, state));
      // 위쪽도 본다: 앞서 가는 아이에게 같은 꼴을 더 주지 않게, 판마다 한 번은 위 칸의 냄새를 맡게 한다(17.2절)
      if ((state.served.up ?? 0) < RULES.upPerSession) {
        const up = list.filter((x) => isUpFrontier(ctx, state, x));
        if (up.length) return { ...up.sort((a, b) => b.info - a.info || a.key.localeCompare(b.key))[0], up: true };
      }
      if (deepMode(state)) for (const x of list) if (x.face === '낯선 꼴' || x.face === '까닭') x.score += RULES.deepFaceBonus;
      return list.sort(byScore)[0] ?? null;
    }
    case 'trap': {
      if (!state.trap || trapCovered(state)) return null;
      const h = ctx.habits.find((x) => x.id === state.trap.habit);
      if (!h) return null;
      const last = (g) => state.genLast[g] ?? '';
      let gens = h.trapGens.filter((g) => pieceFree(state, ctx.genCell[g].piece));
      if (state.trap.scaffold > 0 && gens.some(canScaffold)) gens = gens.filter(canScaffold);
      const fresh = gens.filter((g) => !state.usedGens.includes(g));
      const gen = [...(fresh.length ? fresh : gens)].sort((a, b) => last(a).localeCompare(last(b)) || a.localeCompare(b))[0];
      if (!gen) return null;
      const { piece, face } = ctx.genCell[gen];
      const key = piece ? cellKey(piece, face) : null;
      const c = key ? state.cells[key] : null;
      const ps = c ? predicted(c.p, GENS[gen].eta, FACE_BETA[face]) : null;
      return { key, piece, face, gen, ps, scaffold: state.trap.scaffold };
    }
    default:
      return null;
  }
}

/** 교과 진도선 위의 근거 없는 칸인데, 엄격한 선수 조각마다 어느 면이든 "거의" 이상을 보였다(선수가 없으면 아니다) */
/**
 * 아래 칸 하나(없으면 null). need의 선수 조각 가운데 아직 "거의"가 아니고, need.since 뒤로 답한 적이 없는 칸.
 * 차례: 이 판에서 아직 안 잰 조각 → 엄격한 선수(0) → 확정된 받침 선(1) → 보류된 받침 선(2). 같으면 need와 같은 얼굴, 근거 없는 칸, 확률이 낮은 칸 먼저.
 * 앱 틀이 없는 조각(도형·측정 등)은 문제은행 문항으로 잰다(낼 수 있을 때만).
 */
function rootPick(ctx, state, need) {
  const { piece, face } = splitKey(need.key);
  const tierOf = {};
  for (const id of ctx.strictPre[piece] ?? []) tierOf[id] = 0;
  for (const l of ctx.supportPre[piece] ?? []) tierOf[l.from] = Math.min(tierOf[l.from] ?? 9, l.held ? 2 : 1);
  const open = (key) => {
    const c = state.cells[key];
    return !['near', 'strong'].includes(faceStatus(c)) && (c.n === 0 || !c.last || c.last < need.since || !need.since);
  };
  const list = [];
  for (const [id, tier] of Object.entries(tierOf)) {
    // 이 판에서 이미 잰 조각은 뒤로: 아래 칸 두 자리를 서로 다른 선수 조각에 쓴다
    const rank = (k, f) => ({ asked: (state.askedPiece[id] ?? 0) > 0 ? 1 : 0, tier, same: f === face ? 0 : 1, fresh: state.cells[k].n === 0 ? 0 : 1 });
    let found = false;
    for (const f of FACES) {
      const k = cellKey(id, f);
      if (!ctx.cellGens[k] || !open(k)) continue;
      const x = cand(ctx, state, k);
      if (!x) continue;
      list.push({ ...x, ...rank(k, f), rootOf: need.key });
      found = true;
    }
    if (found || !ctx.bank || !pieceFree(state, id)) continue;
    const it = (ctx.bank.byPiece[id] ?? [])
      .filter((b) => onMap(ctx, b) && !state.usedBank.includes(b.id) && canServe(b, state.today, state.bankSeen[b.id]) && open(cellKey(id, b.face)))
      .sort((a, b) => (a.face === face ? 0 : 1) - (b.face === face ? 0 : 1) || a.depth - b.depth || a.id.localeCompare(b.id))[0];
    if (!it) continue;
    const k = cellKey(id, it.face);
    const c = state.cells[k];
    list.push({ key: k, piece: id, face: it.face, gen: 'bank', bank: it, p: c.p, ps: predicted(c.p, it.eta, FACE_BETA[it.face]), ...rank(k, it.face), rootOf: need.key });
  }
  list.sort((a, b) => a.asked - b.asked || a.tier - b.tier || a.same - b.same || a.fresh - b.fresh || a.p - b.p || a.key.localeCompare(b.key));
  return list[0] ?? null;
}

function isUpFrontier(ctx, state, x) {
  const sem = ctx.pieces[x.piece].sem;
  if (sem == null || sem <= ctx.progress.courseIdx || state.cells[x.key].n > 0) return false;
  const pre = ctx.strictPre[x.piece] ?? [];
  return pre.length > 0 && pre.every((id) => FACES.some((f) => ['near', 'strong'].includes(faceStatus(state.cells[cellKey(id, f)]))));
}

/** 빈 면은 판마다 한 번: 남은 자리가 빠진 얼굴 수만큼이 되면 그 얼굴에서만 고른다 */
function restrictMissing(state, list) {
  const missing = missingFaces(state, list);
  if (!missing.length) return list;
  const remaining = total(state) - state.n - trapReserve(state);
  if (remaining > missing.length) return list;
  return list.filter((c) => missing.includes(c.face));
}

function easyPick(ctx, state) {
  const list = [];
  for (const key of askableKeys(ctx)) {
    const x = cand(ctx, state, key);
    if (x) list.push(x);
  }
  // 쉬운 문항도 빈 면 규칙을 지킨다(자리가 모자랄 때 아직 안 나온 얼굴부터)
  const pool = restrictMissing(state, list);
  pool.sort((a, b) => (a.repeat - b.repeat) || b.ps - a.ps || a.key.localeCompare(b.key));
  return pool[0] ?? null;
}

/** 이 틀이 지금 "있음"인 버릇의 덫이면 그 비계 단계(그 꼴이 비계를 그릴 수 있을 때만) */
function scaffoldFor(ctx, state, gen) {
  if (!canScaffold(gen)) return 0;
  let s = 0;
  for (const h of ctx.genCell[gen]?.habits ?? []) if (state.habits[h]?.state === 'present') s = Math.max(s, state.habits[h].scaffold);
  // 단계 풀이(steps.js): 이 꼴을 틀린 적이 있으면 단계를 붙인다
  if (hasSteps(gen)) s = Math.max(s, state.stepLevels?.[STEP_FAMILY[gen]]?.level ?? 0);
  return s;
}
/** 시험용: 이 상태에서 이 틀에 붙을 비계(단계) 수준 */
export const scaffoldOf = (ctx, state, gen) => scaffoldFor(ctx, state, gen);
/** 비계(단계)를 그릴 수 있는 틀인가: 비계 꼴 화면이거나 단계 풀이가 있는 틀 */
const canScaffold = (gen) => SCAFFOLD_VIEWS.has(GENS[gen].view) || hasSteps(gen);

function build(ctx, state, c, slot, rng, id) {
  const pred = c.ps == null ? null : Math.round(c.ps * 1000) / 1000;
  if (c.bank) {
    // 문제은행 문항: 기록에는 id만 남긴다(문항 글은 비공개 저장소에만 있다)
    const it = c.bank;
    const placed = onMap(ctx, it);
    return Object.assign(bankItem(it, id), { piece: placed ? it.piece : null, face: placed ? it.face : null, habits: [...it.habits], scaffold: 0, slot, pred, ...(c.step ? { step: c.step } : {}), ...(c.rootOf ? { rootOf: c.rootOf } : {}) });
  }
  const item = makeItem(c.gen, rng, id);
  const where = ctx.genCell[c.gen] ?? { piece: null, face: null, habits: [] };
  item.piece = where.piece;
  item.face = where.face;
  item.habits = [...where.habits];
  item.scaffold = slot === 'trap' && canScaffold(c.gen) ? Math.max(c.scaffold ?? 0, scaffoldFor(ctx, state, c.gen)) : scaffoldFor(ctx, state, c.gen);
  item.slot = slot;
  if (c.up) item.up = true;
  if (c.rootOf) item.rootOf = c.rootOf;
  if (c.step) item.step = c.step;
  if (c.show) {
    // 예제 보기: 답하지 않는 화면. 그 틀의 "왜 그런지"를 한 줄씩 보인다
    Object.assign(item, { view: 'example', kind: 'show', habits: [], scaffold: 0 });
  }
  item.pred = pred;
  return item;
}

/**
 * 강의의 지금 단계 문항(강의가 없거나 끝났으면 null). 낼 수 없는 단계는 건너뛴다.
 * 문항에는 lessonStep(단계 이름)과 lessonOrigin을 붙인다. 화면이 그리는 꼴: lesson-explain, lesson-choose, lesson-wrap, example.
 * 건너뛰기는 state.lesson.i를 바로 고친다: nextItem을 부르는 쪽(화면, 시험)이 들고 있는 판 상태는 answer·defer가 만든 복사본이고,
 * 건너뛴 단계는 다시 낼 일이 없어 같은 판 상태로 다시 불러도 결과가 같다.
 */
function lessonItem(ctx, state, rng, id) {
  const L = state.lesson;
  while (L && lessonStep(L)) {
    const step = lessonStep(L);
    const tag = { lessonStep: step, lessonOrigin: L.origin, lessonKey: L.key };
    const showOf = (gen, view, more = {}) => {
      const item = makeItem(gen, rng, id);
      return Object.assign(item, { piece: L.piece, face: L.face, habits: [], scaffold: 0, pred: null, kind: 'show', view, slot: LESSON_SLOT, step, ...tag, ...more });
    };
    if (step === 'explain') return showOf(L.gen, 'lesson-explain', { lessonTags: [...L.tags] });
    if (step === 'choose') return showOf(L.gen, 'lesson-choose');
    if (step === 'wrap') return showOf(L.gen, 'lesson-wrap', { lessonDown: L.down });
    if (step === 'show') return showOf(L.gen, 'example');
    let x = null;
    if (step === 'open') {
      const g = genFor(ctx, state, L.key);
      if (g) x = { key: L.key, piece: L.piece, face: L.face, gen: g.gen };
    } else if (step === 'pair' || step === 'pair2') {
      x = { key: L.key, piece: L.piece, face: L.face, gen: L.gen };
    } else if (step === 'check') {
      if (L.other) x = { key: L.key, piece: L.piece, face: L.face, gen: L.other };
      else if (L.otherBank && ctx.bank?.byId?.[L.otherBank]) x = { key: L.key, piece: L.piece, face: L.face, gen: 'bank', bank: ctx.bank.byId[L.otherBank] };
    } else if (step === 'break') {
      // 숨 고르기: 다른 조각의 가장 맞힐 법한 문항(온 세기). 강의한 면을 바로 다시 묻지 않게 사이를 둔다
      const list = [];
      for (const key of askableKeys(ctx)) {
        if (splitKey(key).piece === L.piece) continue;
        const y = cand(ctx, state, key);
        if (y) list.push(y);
      }
      list.sort((a, b) => a.repeat - b.repeat || b.ps - a.ps || a.key.localeCompare(b.key));
      x = list[0] ?? null;
    }
    if (x) {
      if (x.ps == null) {
        const eta = x.gen === 'bank' ? x.bank.eta : GENS[x.gen].eta;
        x.ps = predicted(state.cells[x.key].p, eta, FACE_BETA[x.face]);
      }
      const item = build(ctx, state, x, step === 'break' ? 'break' : LESSON_SLOT, rng, id);
      return Object.assign(item, tag, step === 'break' ? {} : { step });
    }
    L.i += 1;
  }
  return null;
}

/** 다음 문항. 없으면 null(판이 끝남) */
export function nextItem(ctx, state) {
  const rng = createRng(seedFrom(state.seed, state.n));
  const id = `${state.seed}-${state.n}`;
  // 강의 중이면 강의의 다음 단계(판 길이에 밀리지 않는다)
  const li = lessonItem(ctx, state, rng, id);
  if (li) return li;
  if (state.study) return null; // 공부하기 판은 강의가 끝나면 끝
  if (state.n >= total(state)) return null;
  // 한 번 틀린 칸은 다른 꼴로 한 번 더 잰다(설계 1.2절 M2·M3)
  if (state.probe) {
    const x = cand(ctx, state, state.probe.key);
    if (x) return Object.assign(build(ctx, state, x, 'probe', rng, id), { probe: true });
  }
  if (state.n === 0 && state.warm) {
    const item = makeItem('pairsum', rng, id);
    return Object.assign(item, { piece: null, face: null, habits: [], scaffold: 0, slot: 'warm', pred: null });
  }
  // 버릇 덫 칸의 자리: 덫이 아직 나오지 않았으면 마지막 자리는 덫 칸만 쓴다
  const seats = total(state) - trapReserve(state);
  if (state.wrongStreak >= RULES.easyAfterWrong && state.n < seats) {
    const c = easyPick(ctx, state);
    if (c) return build(ctx, state, c, 'easy', rng, id);
  }
  // 깊이 쪽: 이 판을 잘 풀고 있으면 심화 사다리를 다시 연다(평소 칸 차례에서는 사다리 몫 3을 쓰면 지나간다)
  if (deepMode(state) && state.n < seats && (state.served.ladder ?? 0) < RULES.deepLadder && state.stage >= SLOTS.indexOf('ladder')) {
    const c = pick(ctx, state, 'ladder');
    if (c) return Object.assign(build(ctx, state, c, 'ladder', rng, id), { deep: true });
  }
  for (let i = state.stage; i < SLOTS.length; i++) {
    const slot = SLOTS[i];
    if (slot !== 'trap' && state.n >= seats) continue;
    if (slot !== 'explore' && (state.served[slot] ?? 0) >= RULES.quota[slot]) continue;
    const c = pick(ctx, state, slot);
    if (c) return build(ctx, state, c, slot, rng, id);
  }
  return null;
}

export function isDone(ctx, state) {
  return nextItem(ctx, state) === null;
}

function after(state, item) {
  state.n += 1;
  if (item.gen === 'bank') {
    if (!state.usedBank.includes(item.bank)) state.usedBank.push(item.bank);
    state.bankSeen[item.bank] = state.today;
  } else {
    if (!state.usedGens.includes(item.gen)) state.usedGens.push(item.gen);
    state.genLast[item.gen] = state.today;
  }
  if (item.slot) state.served[item.slot] = (state.served[item.slot] ?? 0) + 1;
  if (item.slot === 'fix' && state.fix) state.fix.i += 1;
  if (item.lessonStep && state.lesson) {
    state.lesson.i += 1;
    state.extra = (state.extra ?? 0) + 1;
  }
  if (item.probe) state.extra = (state.extra ?? 0) + 1; // 다시 재기는 정규 자리를 차지하지 않는다
  if (item.up) state.served.up = (state.served.up ?? 0) + 1;
  const k = SLOTS.indexOf(item.slot);
  if (k > state.stage) state.stage = k;
}

/** 기록 한 줄에 함께 적는 것: 문제은행 문항은 id·깊이·η(문항 글은 적지 않는다), 보완 꾸러미는 단계 */
function extra(item) {
  return {
    ...(item.gen === 'bank' ? { bank: item.bank, depth: item.depth, eta: item.eta } : {}),
    ...(item.step ? { step: item.step } : {}),
    ...(item.rootOf ? { rootOf: item.rootOf } : {}),
    ...(item.deep ? { deep: true } : {}),
    ...(item.lessonStep ? { lessonStep: item.lessonStep, lessonOrigin: item.lessonOrigin, lessonKey: item.lessonKey ?? null } : {}),
  };
}

/** 답을 받는다. 새 상태를 돌려준다. meta: { ms, edits } */
export function answer(ctx, state, item, response, meta = {}) {
  const bankIt = item.gen === 'bank' ? ctx.bank?.byId?.[item.bank] : null;
  const { correct, tags, weak } = item.gen === 'bank' ? (bankIt ? gradeBank(bankIt, response) : { correct: false, tags: [] }) : gradeItem(item, response);
  const s = structuredClone(state);
  s.log.push({
    kind: 'answer', i: state.n, id: item.id, unit: item.unit ?? null, gen: item.gen, params: item.params, response, correct, tags,
    ...(weak ? { weak } : {}),
    piece: item.piece ?? null, face: item.face ?? null, habits: item.habits ?? [], scaffold: item.scaffold ?? 0, slot: item.slot ?? null,
    ...(item.pred != null ? { pred: item.pred } : {}),
    ...extra(item),
    ...meta,
  });
  s.elapsed = (s.elapsed ?? 0) + spent(meta.ms);
  after(s, item);
  updateStepLevel((s.stepLevels ??= {}), { gen: item.gen, correct, scaffold: item.scaffold ?? 0, lesson: item.slot === 'fix' || (item.slot === LESSON_SLOT && WEAK_STEPS.has(item.lessonStep)) });
  if (item.piece) {
    const key = cellKey(item.piece, item.face);
    const lesson = item.slot === 'fix' || (item.slot === LESSON_SLOT && WEAK_STEPS.has(item.lessonStep));
    const ekey = item.gen === 'bank' ? `bank:${item.bank}` : JSON.stringify([item.gen, item.params ?? null]);
    applyAnswer(ctx, s.cells, {
      gen: item.gen, correct, weak, day: s.today, key: ekey, piece: item.piece, face: item.face, eta: item.eta, bank: item.bank, slot: item.slot,
      ...(lesson ? { lesson: true, w: BANK.lessonWeight } : item.slot === 'easy' ? { w: EASY_WEIGHT } : {}),
    });
    s.askedPiece[item.piece] = (s.askedPiece[item.piece] ?? 0) + 1;
    s.deferred = s.deferred.filter((x) => x.key !== key);
    s.pending = s.pending.filter((x) => x.key !== key);
    if (item.gen === 'bank' && item.slot === 'ladder') {
      // 맞히면 다음 계단, 틀리면 이 판에서는 그 조각의 사다리를 멈춘다
      if (correct) s.ladder[item.piece] = Math.max(s.ladder[item.piece] ?? 0, item.depth ?? 0);
      else s.ladderStop[item.piece] = true;
    }
  }
  s.wrongStreak = item.slot === 'warm' ? 0 : correct ? 0 : s.wrongStreak + 1;
  if (item.lessonStep && item.slot === LESSON_SLOT) afterLessonAnswer(s.lesson, item.lessonStep, correct, tags);
  teachOrProbe(ctx, s, item, correct, tags, meta, item.piece ? state.cells[cellKey(item.piece, item.face)]?.p : null);
  return s;
}

/**
 * 재기 → 가르치기(설계 1.2절). 강의 밖의 오답만 본다. 버릇 덫, 찍기처럼 빠른 오답은 가르치지 않는다.
 * - 처음 틀린 칸: 다른 꼴로 한 번 더 잰다(probe, 한 판에 LESSON.maxProbes번까지)
 * - 다시 잰 칸도 틀림: 그 자리에서 강의를 연다(한 판에 하나)
 */
function teachOrProbe(ctx, s, item, correct, tags, meta, prevP) {
  const wasProbe = item.slot === 'probe';
  if (wasProbe) s.probe = null;
  if (correct || !item.piece || ['lesson', 'fix', 'trap', 'break', 'warm'].includes(item.slot)) return;
  if (isFastWrong(s.log.slice(0, -1), meta.ms)) return;
  const key = cellKey(item.piece, item.face);
  if (!canTeach(ctx, key) || s.lesson) return;
  if (wasProbe) {
    if (!lessonBlocked(s)) openLesson(ctx, s, key, 'auto', { gen: item.gen, tags });
    return;
  }
  if (!s.probe && s.probes < LESSON.maxProbes && (prevP ?? 0) >= LESSON.probeMinP) {
    s.probe = { key, gen: item.gen };
    s.probes += 1;
  }
}

function openLesson(ctx, s, key, origin, mistake) {
  const L = planLesson(ctx, { today: s.today, bankSeen: s.bankSeen }, key, origin, mistake);
  if (!L) return;
  s.lesson = L;
  s.lessonUsed = true;
  s.probe = null;
  if (!s.study) {
    // 강의가 정규 자리 몇 개를 대신한다. 남은 자리 안에서만 빼고, 덫 칸과 강의 뒤 한 자리는 남긴다
    const room = total(s) - s.n - trapReserve(s) - 1;
    s.extra = (s.extra ?? 0) - Math.max(0, Math.min(LESSON.seats, room));
  }
}

/** 공부하기에서 여는 확인을 맞힌 뒤 아이가 골랐다: 설명도 들을지(true) 바로 짝 문제로 갈지(false) */
export function lessonChoose(ctx, state, item, wantExplain, meta = {}) {
  const s = structuredClone(state);
  s.log.push({ kind: 'choice', i: state.n, id: item.id, gen: item.gen, params: item.params, piece: item.piece ?? null, face: item.face ?? null, slot: item.slot ?? null, choice: wantExplain ? 'explain' : 'skip', ...extra(item), ...meta });
  s.elapsed = (s.elapsed ?? 0) + spent(meta.ms);
  after(s, item);
  if (s.lesson) applyChoice(s.lesson, wantExplain);
  return s;
}

/** 예제 보기(보완 꾸러미 ①)를 다 봤다. 답이 아니므로 상태는 그대로이고 기록에만 남긴다 */
export function seen(ctx, state, item, meta = {}) {
  const s = structuredClone(state);
  s.log.push({
    kind: 'show', i: state.n, id: item.id, unit: null, gen: item.gen, params: item.params,
    piece: item.piece ?? null, face: item.face ?? null, habits: [], scaffold: 0, slot: item.slot ?? null,
    ...extra(item),
    ...meta,
  });
  s.elapsed = (s.elapsed ?? 0) + spent(meta.ms);
  after(s, item);
  return s;
}

/** "나중에". 틀린 증거로 치지 않는다(17.6절 적용 표). reason: meaning | start | effort | later | null */
export function defer(ctx, state, item, reason = null, meta = {}) {
  const s = structuredClone(state);
  s.log.push({
    kind: 'defer', i: state.n, id: item.id, unit: item.unit ?? null, gen: item.gen, params: item.params, reason,
    piece: item.piece ?? null, face: item.face ?? null, habits: item.habits ?? [], scaffold: item.scaffold ?? 0, slot: item.slot ?? null,
    ...extra(item),
    ...meta,
  });
  s.elapsed = (s.elapsed ?? 0) + spent(meta.ms);
  after(s, item);
  if (item.piece) {
    const key = cellKey(item.piece, item.face);
    s.deferred = [...s.deferred.filter((x) => x.key !== key), { key, at: state.n, gen: item.gen, reason }];
    if (item.slot === 'probe') s.probe = null;
    // "어떻게 시작할지 모르겠어요"는 가르쳐 달라는 말로 듣는다(설계 1.2절 M→T (나)). 강의 안의 미루기는 강의를 이어 간다
    if (reason === 'start' && !item.lessonStep && !['trap', 'fix'].includes(item.slot) && canTeach(ctx, key) && !s.lesson && !lessonBlocked(s)) openLesson(ctx, s, key, 'stuck', { gen: item.gen, tags: [] });
  }
  return s;
}

/**
 * 다음에 갈 곳(Q2) 하나: 엄격한 선수 조각이 모두 어느 면이든 0.6을 넘는 조각 가운데, 아직 튼튼이 아닌 것.
 * 교과 진도선 학기에 가까운 것부터, 같으면 확률이 낮은(갈 곳이 많은) 것부터.
 */
export function nextPlace(ctx, cells) {
  const ci = ctx.progress.courseIdx ?? 0;
  let best = null;
  for (const id of ctx.pieceList) {
    const faces = askableFaces(ctx, id);
    if (!faces.length) continue;
    if (pieceStatus(ctx, cells, id, true).status === 'strong') continue;
    const ready = (ctx.strictPre[id] ?? []).every((pre) => FACES.some((f) => cells[cellKey(pre, f)].p > 0.6));
    if (!ready) continue;
    const sem = ctx.pieces[id].sem ?? 99;
    const dist = sem >= ci ? sem - ci : ci - sem + 0.5;
    const mean = faces.reduce((a, f) => a + cells[cellKey(id, f)].p, 0) / faces.length;
    const rank = [dist, mean, id];
    if (!best || rank[0] < best[0] || (rank[0] === best[0] && (rank[1] < best[1] || (rank[1] === best[1] && rank[2] < best[2])))) best = rank;
  }
  return best ? best[2] : null;
}

/**
 * 판이 끝난 뒤 아이에게 보일 것. 맞음·틀림·개수는 넣지 않는다.
 * seen: 오늘 근거가 생긴 조각 → 오늘 본 얼굴들, pieces: 그 조각들의 네 면 상태(아이 화면용, 잃는 표시 없음),
 * next: 다음에 갈 조각 하나, whys: "왜 그런지 볼래요?" 문항(많아야 둘)
 */
export function summary(ctx, state) {
  const answers = state.log.filter((x) => x.kind === 'answer' && x.piece);
  const seen = {};
  for (const a of answers) (seen[a.piece] ??= new Set()).add(a.face);
  const pieces = Object.keys(seen).map((id) => {
    const faces = Object.fromEntries(FACES.map((f) => [f, kidFaceStatus(state.cells[cellKey(id, f)])]));
    return { piece: id, faces };
  });
  // 왜 그런지: 틀린 것 하나와 맞은 것 하나를 섞어 고른다(고른 것만 보고 틀렸다고 느끼지 않게)
  const withPic = answers.filter((a) => GENS[a.gen]?.why);
  const wrong = withPic.find((a) => !a.correct);
  const right = withPic.find((a) => a.correct && a !== wrong);
  const whys = [wrong, right].filter(Boolean).slice(0, 2);
  return {
    seen: Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, [...v]])),
    pieces,
    next: nextPlace(ctx, state.cells),
    whys,
  };
}
