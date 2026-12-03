// 수학 지도. 처음 화면 → 오늘의 판(문항 10~12개) → 오늘 새로 보인 곳, 그리고 아이 지도.
// 판과 지도는 지도 데이터(content/map.json·habits.json·progress.json)로 움직인다. 계산은 src/core(순수 함수)에 있고
// 여기는 화면만 맡는다. 상태는 저장하지 않고 판 기록 전체에서 늘 다시 계산한다(설계 4.2절).
// 지키는 것(전략 17.2·17.6절, 8절): 맞음·틀림을 보이지 않는다. 점수·개수·시간을 보이지 않는다. 잃는 표시를 하지 않는다.
//   "나중에"는 언제든 누를 수 있고, 미룬 문항은 다른 모습으로 다시 온다. 판 끝에는 정보만 보인다.
// 화면 글은 src/content/explore.json에 있다.
import './app.css';
import T from './content/explore.json';
import look from './content/teacher-look.json';
import teacherData from './content/teacher.json';
import mapData from './content/map.json';
import habitsData from './content/habits.json';
import progressData from './content/progress.json';
import { GENS, makeItem, whyPicture } from './core/items.js';
import { rightAnswer } from './core/answers.js';
import { stepRight, stepsFor } from './core/steps.js';
import { withBank } from './core/bank.js';
import { createRng } from './core/rng.js';
import { makeContext } from './core/mapdata.js';
import { buildState, dayOf, touchedProbs } from './core/state.js';
import { RULES, answer, createSession, defer, lessonChoose, nextItem, seen, summary } from './core/session.js';
import { sessionScore, totalScore } from './core/score.js';
import { studyOptions } from './core/lesson.js';
import { lessonPic } from './ui/lesson-pics.js';
import { drawKidMap, faceChips } from './ui/kidmap.js';
import { drawAreaTable, drawOctagon, octagonLegend } from './ui/octagon.js';
import { computeAreas, makeAreaSpec } from './core/areas.js';
import areasData from './content/areas.json';
import lessonsData from './content/lessons.json';
import * as B from './ui/boards.js';
import * as CB from './ui/chart-boards.js';
import * as PB from './ui/protractor-board.js';
import { fill, mixedEl, render, spoken } from './ui/frac-html.js';
import { reloadIfWaiting, setupOffline } from './ui/offline.js';
import { flush } from './ui/send.js';
import { setMuted, setVoicePreference, voicesReady } from './ui/speech.js';
import { loadPrefs, loadSessions, savePrefs, saveSession } from './ui/storage.js';
import { createTalker } from './ui/talker.js';
import { createTeacher } from './ui/teacher-view.js';
import { bankStale, figureURL, loadLocalBank, loadStoredBank, refreshBank } from './ui/bank-store.js';
import { bankBoard, bankSpoken, bankText } from './ui/bank-board.js';
import { loadSync } from './ui/sync.js';

const $ = (id) => document.getElementById(id);
const ctx = makeContext({ map: mapData, habits: habitsData, progress: progressData, lessons: lessonsData });
const areaSpec = makeAreaSpec(areasData);

// ---- 문제은행(비공개 저장소에서 읽어 이 기기에 담아 둔 것). 없으면 문제은행 없이 그대로 돈다 ----
let bank = null;
const wantLocalBank = import.meta.env?.DEV && new URLSearchParams(location.search).get('bank') === 'local';
const bankLoaded = (wantLocalBank ? loadLocalBank() : loadStoredBank())
  .then((b) => {
    bank = b;
  })
  .catch(() => {});
if (!wantLocalBank) {
  // 오래됐으면 뒤에서 다시 읽는다(설정이 없거나 인터넷이 없으면 조용히 넘어간다). 새것은 다음 판부터 쓴다
  bankLoaded.then(async () => {
    if (!bankStale()) return;
    const r = await refreshBank(loadSync());
    if (r.ok) bank = (await loadStoredBank()) ?? bank;
  });
}
/** 지금 쓸 계산 맥락(문제은행이 있으면 붙인다) */
const fullCtx = () => withBank(ctx, bank);
let runCtx = ctx; // 이 판의 계산 맥락(판 도중에 문제은행이 바뀌어도 판은 그대로)
const today = () => dayOf(new Date().toISOString());
const voice = teacherData.voice;
// 말하기 전에 기기의 목소리 목록이 다 올라오기를 기다린다(파이썬 앱과 같다: 판마다 await voicesReady()).
// 기다리지 않으면 첫 말은 목록이 빈 채로 기본 목소리로 나간다. 기본 목소리가 인터넷 음성이면
// 높낮이(pitch)가 먹지 않아 큐브 선생님이 어린이 목소리로 들리지 않는다.
function talker(stageId, captionId) {
  const t = createTalker({ teacher: createTeacher($(stageId), look, { unit: 2.5 }), caption: $(captionId), voice });
  let turn = 0;
  return {
    async say(text, pose) {
      const my = ++turn;
      await voicesReady();
      if (my === turn) return t.say(text, pose); // 기다리는 사이 다른 말이나 hush가 오면 이 말은 버린다
    },
    hush() {
      turn++;
      t.hush();
    },
  };
}
const talk = {
  home: talker('home-teacher', 'home-caption'),
  play: talker('play-teacher', 'play-caption'),
  end: talker('end-teacher', 'end-caption'),
};
voicesReady(); // 퍼즐 앱처럼 시작하자마자 목록을 불러 두게 한다

let session = null;
let item = null;
let answered = false; // 한 문항에 답은 한 번만("다 했어요"를 두 번 누르면 같은 답이 두 번 적힌다)
let board = null;
let shownAt = 0;
let startedAt = '';
const said = { why: false, hard: false };

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
}

function persist(ended = false) {
  // 판 기록의 꼴은 그대로(seed, startedAt, endedAt, probs, log). probs는 이제 "조각|얼굴" → 확률(근거가 생긴 칸만)
  saveSession({ seed: session.seed, startedAt, endedAt: ended ? new Date().toISOString() : null, probs: touchedProbs(session.cells), log: session.log });
}

// ---- 처음 화면 ----
function home() {
  if (reloadIfWaiting()) return; // 새 판이 받아져 있으면 처음 화면에서 다시 읽는다
  show('home');
  // 오늘 판을 이미 끝냈으면 알려 준다(막지는 않는다): 짧게 여러 번보다 하루 한 판이 잘 남는다(간격 두기)
  const doneToday = loadSessions().some((s) => s?.endedAt && dayOf(s.endedAt) === today() && (s.log?.filter((x) => x.kind === 'answer').length ?? 0) >= RULES.minItems);
  $('home-done').hidden = !doneToday;
  showTotal($('home-score'));
  talk.home.say([...T.home.lines, doneToday ? T.home.doneToday : ''].filter(Boolean).join(' '));
}

let starting = false;
let startCells = null;
/** 학습하기(앱이 고른 판). study: 공부하기에서 아이가 고른 강의 칸('조각|얼굴') */
async function start(study = null) {
  if (starting) return;
  starting = true;
  talk.home.hush();
  // 담아 둔 문제은행을 읽을 때까지 잠깐 기다린다(기기 안이라 빠르다. 늦으면 문제은행 없이 시작)
  await Promise.race([bankLoaded, new Promise((r) => setTimeout(r, 1500))]);
  runCtx = fullCtx();
  // 지난 판들의 기록 전체(와 문제집 첫 풀이)에서 지금 상태를 다시 계산하고, 그 상태로 오늘의 판을 짠다
  session = createSession(runCtx, Math.floor(Math.random() * 1e9), buildState(loadSessions(), runCtx, today()), study ? { study } : {});
  startCells = session.cells; // 판 앞의 칸(점수: 이 판에서 새로 밝힌 면). answer는 복사본을 돌려주므로 이것은 바뀌지 않는다
  lessonSaid = null;
  startedAt = new Date().toISOString();
  said.why = false;
  said.hard = false;
  starting = false;
  show('play');
  step();
}

/** 문항 화면을 띄울 때 늘 하는 것 */
function present(el, { later = true, doneText = T.play.done } = {}) {
  answered = false;
  $('board').replaceChildren(el);
  $('done').textContent = doneText;
  $('done').hidden = false;
  $('done').disabled = !board.ready();
  $('later').hidden = !later;
  $('later').disabled = false;
  $('defer-box').hidden = true;
  shownAt = performance.now();
  board.focus?.();
}

/** 보완 꾸러미 ① 예제 보기: 그 틀의 "왜 그런지"를 한 줄씩 보이고, 끝에 그림. 문항이 아니다(답하지 않는다) */
function showExample(it) {
  const G = T.gens[it.gen];
  const pic = whyPicture({ gen: it.gen, params: it.params });
  const vars = { ...it.params, ...(pic ?? {}) };
  const lines = String(G.why ?? '').split(/(?<=\.)\s+/).filter(Boolean);
  const title = document.createElement('span');
  title.className = 'example-title';
  title.textContent = `${T.play.example.title} `;
  $('prompt').replaceChildren(title, render(G.title ?? G.prompt, it.params));
  const box = document.createElement('div');
  box.className = 'board example';
  const list = document.createElement('ol');
  list.className = 'example-lines';
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'btn big example-next';
  more.textContent = T.play.example.next;
  box.append(list, more);
  let k = 0;
  const reveal = (lead = '') => {
    if (k >= lines.length) return;
    const li = document.createElement('li');
    li.append(render(lines[k], vars));
    list.append(li);
    talk.play.say([lead, spoken(lines[k], vars)].filter(Boolean).join(' '));
    k += 1;
    if (k >= lines.length) {
      more.hidden = true;
      if (pic) box.append(B.piecesPicture(pic));
      changed();
    }
  };
  more.addEventListener('click', () => reveal());
  board = { el: box, ready: () => k >= lines.length, response: () => null, edits: 0 };
  present(box, { later: false, doneText: T.play.example.done });
  reveal(T.play.example.lead);
}

// ---- 강의(학습하기·공부하기). 설계 docs/학습하기_공부하기_설계.md 2절 ----
let lessonSaid = null; // 이 판에서 강의 시작 말을 한 강의(한 번만)

/** 강의 중이면 문항 위에 "공부하는 중 · 조각 이름 · 면" */
function lessonTag(it) {
  const tag = $('lesson-tag');
  const on = !!it.lessonKey && it.slot !== 'break';
  tag.hidden = !on;
  if (on) tag.textContent = `${T.lesson.tag} · ${ctx.pieces[it.piece]?.name ?? ''} · ${T.faces[it.face] ?? ''}`;
}

/** 강의 안의 문항 앞의 말 */
function lessonLead(it) {
  if (!it.lessonStep) return '';
  let start = '';
  if (lessonSaid !== it.lessonKey) {
    lessonSaid = it.lessonKey;
    if (it.lessonOrigin === 'auto') start = T.lesson.startAuto;
    if (it.lessonOrigin === 'stuck') start = T.lesson.startStuck;
  }
  const by = { open: it.face === '낯선 꼴' ? T.lesson.tryFirst : T.lesson.openLead, pair: T.lesson.pairLead, pair2: T.lesson.pair2Lead, check: T.lesson.checkLead, break: T.lesson.breakLead };
  return [start, by[it.lessonStep] ?? ''].filter(Boolean).join(' ');
}

/** 그림 설명: 장면을 하나씩 쌓아 보인다(앞 장면을 남긴다). 다시 듣기, 설명 건너뛰기 */
function showExplain(it) {
  const L = runCtx.lessons?.[it.lessonKey];
  const scenes = [...(L?.explain ?? [])];
  const first = (it.lessonTags ?? []).map((t) => L?.fromMistake?.[t]).find(Boolean);
  if (first) scenes.unshift({ say: first });
  const title = document.createElement('span');
  title.className = 'example-title';
  title.textContent = L?.title ?? '';
  $('prompt').replaceChildren(title);
  const box = document.createElement('div');
  box.className = 'board example lesson-explain';
  const list = document.createElement('ol');
  list.className = 'lesson-scenes';
  const row = document.createElement('div');
  row.className = 'lesson-buttons';
  const mk = (text, cls) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn big ${cls}`;
    b.textContent = text;
    return b;
  };
  const again = mk(T.lesson.explainAgain, 'lesson-again');
  const next = mk(T.lesson.explainNext, 'example-next');
  const skip = mk(T.lesson.explainSkip, 'lesson-skip');
  row.append(again, next, skip);
  box.append(list, row);
  let k = 0;
  let skipped = false;
  let lastSay = '';
  const lead = lessonLead({ ...it, lessonStep: 'explain' });
  const reveal = (pre = '') => {
    if (k >= scenes.length) return;
    const sc = scenes[k];
    const li = document.createElement('li');
    li.className = 'lesson-scene';
    const p = document.createElement('p');
    p.append(render(sc.say));
    li.append(p);
    const pic = lessonPic(sc.pic);
    if (pic) li.append(pic);
    list.append(li);
    lastSay = spoken(sc.say);
    talk.play.say([pre, lastSay].filter(Boolean).join(' '));
    k += 1;
    if (k >= scenes.length) {
      next.hidden = true;
      skip.hidden = true;
      changed();
    }
    li.scrollIntoView?.({ block: 'nearest' });
  };
  next.addEventListener('click', () => reveal());
  again.addEventListener('click', () => lastSay && talk.play.say(lastSay));
  skip.addEventListener('click', () => {
    skipped = true;
    k = scenes.length;
    next.hidden = true;
    skip.hidden = true;
    talk.play.hush();
    changed();
  });
  board = { el: box, ready: () => k >= scenes.length, response: () => null, edits: 0, meta: () => ({ skipped }) };
  present(box, { later: false, doneText: T.lesson.explainDone });
  reveal(lead);
}

/** 공부하기에서 여는 확인을 맞혔다: 바로 짝 문제 / 설명도 */
function showChoose(it) {
  $('prompt').replaceChildren(document.createTextNode(T.lesson.chooseAsk));
  const box = document.createElement('div');
  box.className = 'board lesson-choose';
  const pick = (wantExplain) => {
    if (answered) return;
    answered = true;
    session = lessonChoose(runCtx, session, it, wantExplain, { ms: Math.round(performance.now() - shownAt) });
    persist();
    setTimeout(step, 200);
  };
  for (const [text, want] of [[T.lesson.chooseSkip, false], [T.lesson.chooseExplain, true]]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn big ${want ? '' : 'primary'}`;
    b.textContent = text;
    b.addEventListener('click', () => pick(want));
    box.append(b);
  }
  board = { el: box, ready: () => false, response: () => null, edits: 0 };
  present(box, { later: false });
  $('done').hidden = true;
  talk.play.say(T.lesson.chooseAsk);
}

/** 한 줄 정리. 지도는 아직 칠하지 않는다(다른 날 혼자 풀면 칠해진다) */
function showWrap(it) {
  const L = runCtx.lessons?.[it.lessonKey];
  const title = document.createElement('span');
  title.className = 'example-title';
  title.textContent = T.lesson.wrapTitle;
  $('prompt').replaceChildren(title);
  const box = document.createElement('div');
  box.className = 'board lesson-wrap';
  const idea = document.createElement('p');
  idea.className = 'lesson-idea';
  idea.append(render(L?.idea ?? ''));
  const after = document.createElement('p');
  after.className = 'lesson-after';
  after.textContent = it.lessonDown ? T.lesson.wrapDown : T.lesson.wrapLater;
  if (L?.idea) box.append(idea);
  box.append(after);
  board = { el: box, ready: () => true, response: () => null, edits: 0 };
  present(box, { later: false, doneText: T.lesson.wrapDone });
  talk.play.say([L?.idea ? spoken(L.idea) : '', after.textContent].filter(Boolean).join(' '));
}

/** 문제은행 문항: 책의 글과 그림, 답 칸. 출처(책·쪽)는 아이 화면에 보이지 않는다 */
function showBank(it) {
  const q = runCtx.bank?.byId?.[it.bank];
  if (!q?.spec) {
    // 문제은행이 사라졌으면(드문 일) 넘어간다
    session = defer(runCtx, session, it, null, { ms: 0, edits: 0 });
    return step();
  }
  $('prompt').replaceChildren(bankText(q.text));
  board = bankBoard(q.spec, { ...T.boards, ...T.boards.bank, emptyHint: T.play.emptyHint }, changed);
  const wrap = document.createElement('div');
  wrap.className = 'board stack';
  if (q.figure) {
    const img = document.createElement('img');
    img.className = 'bank-fig';
    img.alt = '';
    wrap.append(img);
    figureURL(q.figure).then((url) => {
      if (url) img.src = url;
      else img.remove();
    });
  }
  wrap.append(board.el);
  present(wrap);
  const hard = it.depth >= 3 && !said.hard;
  if (hard) said.hard = true;
  talk.play.say([hard ? T.play.hardFirst : '', bankSpoken(q.text)].filter(Boolean).join(' '));
}

// ---- 탐색 판 ----
function step() {
  item = nextItem(runCtx, session);
  if (!item) return finish();
  lessonTag(item);
  if (item.kind === 'show') {
    if (item.view === 'lesson-explain') return showExplain(item);
    if (item.view === 'lesson-choose') return showChoose(item);
    if (item.view === 'lesson-wrap') return showWrap(item);
    return showExample(item);
  }
  if (item.gen === 'bank') return showBank(item);
  const G = T.gens[item.gen];
  // 같은 틀에서 말이 갈리는 문항(항상·가끔·절대의 두 주장 등)은 variants에서 고른다
  const P = G.variants?.[item.params.variant] ?? G.prompt;
  $('prompt').replaceChildren(render(P, item.params));
  board = withSteps(item, makeBoard(item));
  present(board.el, { later: item.slot !== 'warm' }); // 몸풀기 퍼즐에는 "나중에"가 없다

  let lead = lessonLead(item);
  const hard = item.up || (item.piece && ctx.pieces[item.piece].sem > ctx.progress.courseIdx); // 교과 진도선 위
  if (lead) {
    // 강의 안의 문항은 강의의 말로 시작한다
  } else if (item.slot === 'warm') lead = T.play.warm;
  else if (item.face === '까닭' && !said.why) {
    lead = T.play.whyFirst;
    said.why = true;
  } else if (hard && !said.hard) {
    lead = T.play.hardFirst;
    said.hard = true;
  }
  talk.play.say([lead, spoken(G.title ?? P, item.params)].filter(Boolean).join(' '));
}

function changed() {
  $('done').disabled = answered || !board.ready();
}

/**
 * 단계 풀이(core/steps.js): 틀린 꼴에만 붙는다. 답 칸 위에 단계 칸을 놓는다.
 * 단계를 다 채워야 낼 수 있고, 틀린 단계가 있으면 처음 한 번은 그 단계를 표시하고 다시 보게만 한다(스스로 고치게).
 */
function withSteps(it, b) {
  const steps = stepsFor(it.gen, it.params ?? {}, it.scaffold ?? 0);
  if (!steps.length) return b;
  const S = T.steps;
  const vals = {};
  let edits = 0;
  let warned = false;
  const touch = () => {
    edits += 1;
    changed();
  };
  const wrap = document.createElement('div');
  wrap.className = 'board stack steps-wrap';
  const panel = document.createElement('div');
  panel.className = 'steps-panel';
  const head = document.createElement('div');
  head.className = 'steps-title';
  head.textContent = S.title;
  panel.append(head);
  const rows = {};
  const numBox = (onIn) => {
    const i = document.createElement('input');
    i.type = 'text';
    i.inputMode = 'numeric';
    i.className = 'step-in';
    i.addEventListener('input', () => {
      i.value = i.value.replace(/[^0-9]/g, '');
      onIn(i.value);
    });
    return i;
  };
  for (const st of steps) {
    const row = document.createElement('div');
    row.className = 'step-row';
    const label = document.createElement('div');
    label.className = 'step-text';
    label.append(render(S[st.id].text, st.vars ?? {}));
    row.append(label);
    const box = document.createElement('div');
    box.className = 'step-box';
    if (st.kind === 'num') {
      box.append(
        numBox((v) => {
          vals[st.id] = v === '' ? null : Number(v);
          touch();
        }),
      );
    } else if (st.kind === 'nums') {
      vals[st.id] = st.answer.map(() => null);
      st.answer.forEach((_, k) => {
        const part = document.createElement('label');
        part.className = 'step-part';
        part.append(
          document.createTextNode(S[st.id].parts[k]),
          numBox((v) => {
            vals[st.id][k] = v === '' ? null : Number(v);
            touch();
          }),
        );
        box.append(part);
      });
    } else {
      const btns = st.options.map((k) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn choice step-pick';
        btn.append(render(S[st.id].options[k], st.vars ?? {}));
        btn.setAttribute('aria-pressed', 'false');
        btn.addEventListener('click', () => {
          btns.forEach((x) => x.setAttribute('aria-pressed', 'false'));
          btn.setAttribute('aria-pressed', 'true');
          vals[st.id] = k;
          touch();
        });
        box.append(btn);
        return btn;
      });
    }
    row.append(box);
    rows[st.id] = row;
    panel.append(row);
  }
  wrap.append(panel, b.el);
  const filled = (st) => (Array.isArray(vals[st.id]) ? vals[st.id].every((x) => x != null) : vals[st.id] != null);
  return {
    el: wrap,
    ready: () => b.ready() && steps.every(filled),
    focus: b.focus,
    precheck() {
      if (warned) return true;
      const bad = steps.filter((st) => !stepRight(st, vals[st.id]));
      if (!bad.length) return true;
      warned = true;
      for (const st of bad) rows[st.id].classList.add('step-check');
      talk.play.say(S.checkAgain);
      return false;
    },
    response: () => ({ ...b.response(), steps: structuredClone(vals), stepsChecked: warned, stepsRight: steps.every((st) => stepRight(st, vals[st.id])) }),
    get edits() {
      return (b.edits ?? 0) + edits;
    },
  };
}

/** 그림 여럿을 세로로 */
function figStack(figs) {
  const box = document.createElement('div');
  box.className = 'fig-stack';
  for (const f of [].concat(figs)) box.append(B.figure(f));
  return box;
}

function makeBoard(it) {
  const p = it.params;
  const G = T.gens[it.gen];
  const L = { ...T.boards, emptyHint: T.play.emptyHint };
  switch (it.view) {
    case 'pairsum':
      return B.pairsum(T.boards.bars, changed);
    case 'numberline':
      // 분모가 다른 덧셈(nl-add-unlike)은 공통분모 L의 눈금으로 그려야 답을 세는 눈금과 같다(2026-12-02 고침:
      // 둘째 분모 d로 그려서 시드 300개 가운데 130개에서 눈금과 답이 어긋났다)
      return B.numberline(p.L ? { ...p, d: p.L } : p, changed);
    case 'bars':
      return B.bars(p, changed);
    case 'choice': {
      // 색칠된 그림을 보고 대분수 고르기
      const wrap = document.createElement('div');
      wrap.className = 'board stack';
      const pic = B.bars({ bars: p.bars, d: p.d }, () => {}, p.shaded);
      const c = B.choice(
        p.options.map((o) => mixedEl(o.w, o.n, o.d)),
        changed,
        'choices four',
      );
      wrap.append(pic.el, c.el);
      return { el: wrap, response: c.response, ready: c.ready, get edits() { return c.edits; } };
    }
    case 'choice3': {
      let left;
      let right;
      if (it.gen === 'cmp-mi') {
        const m = mixedEl(p.w, p.r, p.d);
        const f = mixedEl(0, p.n, p.d);
        [left, right] = p.side === 'mixed-left' ? [m, f] : [f, m];
      } else if (it.gen === 'cmp-unlike') {
        [left, right] = [mixedEl(0, p.a, p.b), mixedEl(0, p.c, p.d)];
      } else if (p.L != null) {
        // 소수 두 개(dec-cmp)
        [left, right] = [document.createTextNode(p.L), document.createTextNode(p.R)];
      } else {
        const big = mixedEl(p.w1, p.r1, p.d);
        const small = mixedEl(p.w2, p.r2, p.d);
        [left, right] = p.bigLeft ? [big, small] : [small, big];
      }
      return B.compare(left, right, T.boards, changed);
    }
    case 'fracin':
      return B.fracin(p, L, changed);
    case 'numin':
      return B.numin(p, changed);
    case 'equivbars':
      return B.equivbars(p, changed);
    case 'twotier': {
      if (it.gen === 'why-borrow') {
        const answers = p.options.map((o) => (o.key === 'swap-sub' ? render(G.swap, p) : mixedEl(o.w, o.n, o.d)));
        return B.twotier(render(G.q1, p), answers, T.boards.q2, p.reasons.map((k) => render(G.reasons[k], p)), changed);
      }
      const q1 = G.q1 ? render(G.q1, p) : T.boards.q1;
      const tt = B.twotier(q1, p.answers.map((k) => render(G.answers[k], p)), T.boards.q2, p.reasons.map((k) => render(G.reasons[k], p)), changed);
      if (p.fig) tt.el.prepend(B.figure(p.fig)); // 그림을 보고 친구 말을 판단하는 문항(equal-parts-friend)
      if (p.figs) tt.el.prepend(figStack(p.figs)); // 그래프·배열을 보고 판단하는 문항(자료·규칙 줄기)
      return tt;
    }
    case 'cards':
      return B.cards(p, L, changed);
    case 'chips':
      return B.chips(p, changed);
    // ---- 2026-12-02 더한 꼴 ----
    case 'decin':
      return B.decin({ unit: G.unit }, T.boards.decSlot, changed);
    case 'numberin':
      return B.numberin({ unit: G.unit }, T.boards.numSlot, changed);
    case 'grid100':
      return B.grid100(changed);
    case 'dots':
      return B.dots(p, changed);
    case 'order':
      return B.order(
        p.items.map((x) => (x.text != null ? document.createTextNode(x.text) : mixedEl(x.w, x.n, x.d))),
        G.order ?? T.boards.order,
        changed,
      );
    case 'pickmany':
      return B.pickMany(p.items.map((x) => mixedEl(x.w, x.n, x.d)), changed, 'choices four');
    case 'figpick': {
      const c = B.figChoice(p.options.map((o) => o.fig), { multi: p.multi }, changed);
      if (!p.given) return c;
      // 주어진 표를 보고 맞는 그래프 고르기(자료·규칙 줄기)
      const wrap = document.createElement('div');
      wrap.className = 'board stack';
      wrap.append(figStack(p.given), c.el);
      return { el: wrap, response: c.response, ready: c.ready, get edits() { return c.edits; } };
    }
    case 'bardraw':
    case 'lineplot':
    case 'pictomake': {
      // 그래프 그리기(자료·규칙 줄기): 위에 표, 아래에 그리기 판
      const wrap = document.createElement('div');
      wrap.className = 'board stack';
      const spec = { cats: p.cats, xs: p.xs, max: p.max, step: p.step, labelEvery: p.labelEvery, unit: p.unitName, big: p.big, small: p.small };
      const d = it.view === 'bardraw' ? CB.barDraw(spec, changed) : it.view === 'lineplot' ? CB.linePlot(spec, changed) : CB.pictoMake(spec, T.boards.picto, changed);
      wrap.append(figStack(p.given), d.el);
      return { el: wrap, response: d.response, ready: d.ready, get edits() { return d.edits; } };
    }
    case 'protmeasure': {
      // 끌어 대는 각도기(도형 줄기): 위에 각과 각도기, 아래에 읽은 수 칸
      const wrap = document.createElement('div');
      wrap.className = 'board stack';
      const pb = PB.protractorBoard(p, T.boards.protractor, changed);
      const n = B.numberin({ unit: '°' }, T.boards.numSlot, changed);
      wrap.append(pb.el, n.el);
      return { el: wrap, response: () => ({ ...n.response(), ...pb.response() }), ready: n.ready, focus: n.focus, get edits() { return pb.edits + n.edits; } };
    }
    case 'figmulti': {
      // 그림을 보고 글 보기를 모두 고르기(도형 줄기: 사각형에 붙일 수 있는 이름 모두)
      const wrap = document.createElement('div');
      wrap.className = 'board stack';
      const c = B.pickMany(p.options.map((o) => render(G.options[o.key], { ...p, ...o })), changed, 'choices pick-many');
      wrap.append(figStack(p.figs), c.el);
      return { el: wrap, response: c.response, ready: c.ready, get edits() { return c.edits; } };
    }
    case 'fignum': {
      // 그래프·표·배열을 보고 수 하나 적기(자료·규칙 줄기)
      const wrap = document.createElement('div');
      wrap.className = 'board stack';
      const n = B.numberin({ unit: p.unitName ?? G.unit }, T.boards.numSlot, changed);
      wrap.append(figStack(p.figs), n.el);
      return { el: wrap, response: n.response, ready: n.ready, focus: n.focus, get edits() { return n.edits; } };
    }
    case 'figtext': {
      // 그래프·배열을 보고 글 보기 하나 고르기(자료·규칙 줄기). 보기 글은 explore.json의 options[키]
      const wrap = document.createElement('div');
      wrap.className = 'board stack';
      const label = (o) => {
        const txt = render(G.options[o.key], { ...p, ...o });
        if (!o.fig) return txt;
        const span = document.createElement('span');
        span.className = 'opt-fig';
        span.append(B.figure(o.fig), txt); // 모양 보기(repeat-pos): 그림과 이름
        return span;
      };
      const c = B.choice(p.options.map(label), changed, 'choices');
      wrap.append(figStack(p.figs), c.el);
      return { el: wrap, response: c.response, ready: c.ready, get edits() { return c.edits; } };
    }
    case 'barpick': {
      // 색칠한 막대(전체의 a/b)를 보고 전체 막대 고르기
      const wrap = document.createElement('div');
      wrap.className = 'board stack';
      const part = B.figure(p.part);
      part.classList.add('fig-given');
      const c = B.figChoice(p.options.map((o) => o.fig), {}, changed);
      c.el.classList.add('bar-options');
      wrap.append(part, c.el);
      return { el: wrap, response: c.response, ready: c.ready, get edits() { return c.edits; } };
    }
    case 'picfrac': {
      // 그림을 보고 분수 칸에 적기
      const wrap = document.createElement('div');
      wrap.className = 'board stack';
      const f = B.fracin(p, L, changed);
      wrap.append(B.figure(p.fig), f.el);
      return { el: wrap, response: f.response, ready: f.ready, focus: f.focus, get edits() { return f.edits; } };
    }
    case 'picdec': {
      // 그림(막대 여럿)을 보고 소수 칸에 적기
      const wrap = document.createElement('div');
      wrap.className = 'board stack';
      const figs = document.createElement('div');
      figs.className = 'fig-row';
      for (const f of p.figs) figs.append(B.figure(f));
      const d = B.decin({ unit: G.unit }, T.boards.decSlot, changed);
      wrap.append(figs, d.el);
      return { el: wrap, response: d.response, ready: d.ready, focus: d.focus, get edits() { return d.edits; } };
    }
    case 'pairpick': {
      // 분수 쌍 넷 가운데 하나 고르기(common-den-pick)
      const pair = (o) => {
        const span = document.createElement('span');
        span.className = 'frac-pair';
        span.append(mixedEl(0, o.n1, o.d1), document.createTextNode(' , '), mixedEl(0, o.n2, o.d2));
        return span;
      };
      return B.choice(p.options.map(pair), changed, 'choices four');
    }
    case 'fracpair':
      return B.fracPair(p, L, changed);
    case 'cond':
      return B.conditions({ lines: p.conds.map((c) => render(G.conds[c.key], c)), scaffold: it.scaffold ?? 0 }, { ...L, ...T.boards.cond }, changed);
    case 'densteps':
      return B.denSteps(
        { rows: [mixedEl(0, p.a, p.b), mixedEl(0, p.c, p.d)], scaffold: it.scaffold ?? 0 },
        { ...L, ...T.boards.steps },
        changed,
      );
    default:
      throw new Error(`화면 꼴 없음: ${it.view}`);
  }
}

function submit() {
  if (answered || !board?.ready()) return;
  if (board.precheck && !board.precheck()) return; // 단계 풀이: 틀린 단계가 있으면 처음 한 번은 다시 보게 한다
  answered = true;
  $('done').disabled = true;
  $('later').disabled = true;
  talk.play.hush();
  const meta = { ms: Math.round(performance.now() - shownAt), edits: board.edits };
  if (item.kind === 'show') {
    // 예제를 다 봤다: 답이 아니다
    session = seen(runCtx, session, item, { ...meta, ...(board.meta?.() ?? {}) });
    persist();
    setTimeout(step, 300);
    return;
  }
  session = answer(runCtx, session, item, board.response(), meta);
  persist();
  const lines = T.play.after;
  const last = session.log.at(-1);
  // 강의 안의 짝·확인 문항과 공부하기의 여는 확인에는 맞음·틀림을 짧게 알린다(가르치는 중이라. 재는 문항에는 알리지 않는다)
  const teach = item.lessonStep && ['open', 'pair', 'pair2', 'check'].includes(item.lessonStep) && (item.lessonStep !== 'open' || item.lessonOrigin === 'kid');
  talk.play.say(teach ? (last.correct ? T.lesson.right : T.lesson.wrong) : lines[session.n % lines.length]);
  setTimeout(step, teach ? 1200 : 700);
}

function later() {
  if (answered) return;
  talk.play.hush();
  const box = $('defer-box');
  box.hidden = false;
  talk.play.say(T.play.deferAsk);
}

function deferWith(reason) {
  if (answered) return;
  answered = true;
  $('done').disabled = true;
  $('later').disabled = true;
  session = defer(runCtx, session, item, reason, { ms: Math.round(performance.now() - shownAt), edits: board?.edits ?? 0 });
  persist();
  $('defer-box').hidden = true;
  talk.play.say(T.play.deferDone);
  setTimeout(step, 900);
}

// ---- 판 끝 ----
function finish() {
  talk.play.hush();
  persist(true);
  flush(appVersion); // 판이 끝나면 기록을 올린다(설정이 없으면 건너뛴다)
  const sum = summary(runCtx, session);
  show('end');
  // 오늘 근거가 생긴 조각과 네 면. 오늘 본 면은 진하게, 근거가 있는 면은 칠하고, 아직 안 본 면은 흐리게. 잃는 표시는 없다
  const grid = $('pieces');
  grid.replaceChildren();
  for (const { piece, faces } of sum.pieces) {
    const card = document.createElement('div');
    card.className = 'piece touched';
    const title = document.createElement('div');
    title.className = 'piece-name';
    title.textContent = ctx.pieces[piece].name;
    card.append(title, faceChips(T, faces, sum.seen[piece]));
    grid.append(card);
  }
  const whys = $('whys');
  whys.replaceChildren();
  for (const a of sum.whys) {
    const G = T.gens[a.gen];
    const pic = whyPicture({ gen: a.gen, params: a.params });
    const vars = { ...a.params, ...(pic ?? {}) };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn why-open';
    btn.append(render(G.title ?? G.prompt, a.params)); // 보기만으로는 무엇을 물었는지 모르는 문항은 title을 쓴다
    const body = document.createElement('div');
    body.className = 'why-body';
    body.hidden = true;
    const text = document.createElement('p');
    text.append(render(G.why, vars));
    body.append(text);
    if (pic) body.append(B.piecesPicture(pic));
    btn.addEventListener('click', () => {
      body.hidden = !body.hidden;
      if (!body.hidden) talk.end.say(spoken(G.why, vars));
    });
    const box = document.createElement('div');
    box.className = 'why';
    box.append(btn, body);
    whys.append(box);
  }
  $('why-title').hidden = sum.whys.length === 0;
  $('next-name').textContent = sum.next ? ctx.pieces[sum.next].name : '';
  $('next').hidden = !sum.next;
  // 점수와 돌아보기(2026-12-03 부모 결정: 판 중간에는 보이지 않고 판이 끝나면 보인다)
  const sc = sessionScore(startCells ?? {}, session.cells, session.log);
  renderScore(sc);
  renderReview(sc);
  const prefs0 = loadPrefs();
  const intro = !prefs0.scoreIntro; // 점수 규칙은 처음 한 번 선생님이 말로 알려 준다(카드에는 늘 적혀 있다)
  if (intro) savePrefs({ ...prefs0, scoreIntro: true });
  talk.end.say([intro ? T.score.intro : '', fill(T.score.say, { points: sc.points }), T.end.done].filter(Boolean).join(' '));
}

/** 쌓인 점수를 한 줄로(처음 화면·끝 화면) */
function showTotal(el) {
  if (!el) return;
  try {
    const { total } = totalScore(loadSessions(), fullCtx(), today());
    el.textContent = fill(T.score.total, { total: total.toLocaleString('ko-KR') });
    el.hidden = total <= 0;
  } catch {
    el.hidden = true;
  }
}

/** 오늘 점수 카드: 얻은 점수, 어디서 왔는지, 빠른 답 규칙 */
function renderScore(sc) {
  $('score-points').textContent = fill(T.score.points, { points: sc.points });
  const parts = [fill(T.score.fromAnswers, { n: sc.answers, pts: sc.answerPts })];
  if (sc.newNear) parts.push(fill(T.score.fromNear, { n: sc.newNear, pts: sc.newNear * 10 }));
  if (sc.newStrong) parts.push(fill(T.score.fromStrong, { n: sc.newStrong, pts: sc.newStrong * 20 }));
  $('score-parts').textContent = parts.join(' · ');
  $('score-rule').textContent = sc.fast ? fill(T.score.ruleFast, { n: sc.fast }) : T.score.ruleOk;
  showTotal($('score-total'));
}

/** 오늘 푼 문제 돌아보기: 문항마다 물음, 맞음·틀림, 틀린 것은 바른 답(알 수 있는 틀만) */
function renderReview(sc) {
  const list = $('review');
  list.replaceChildren();
  const byI = Object.fromEntries(sc.items.map((x) => [x.i, x]));
  let k = 0;
  for (const e of session.log) {
    if (e.kind !== 'answer') continue;
    k += 1;
    const row = document.createElement('li');
    row.className = `rv ${e.correct ? 'rv-ok' : 'rv-no'}`;
    const mark = document.createElement('span');
    mark.className = 'rv-mark';
    mark.textContent = e.correct ? '○' : '✕';
    mark.setAttribute('aria-label', e.correct ? T.score.right : T.score.wrong);
    const q = document.createElement('span');
    q.className = 'rv-q';
    q.append(reviewPrompt(e));
    row.append(mark, q);
    if (byI[e.i]?.fast) {
      const f = document.createElement('span');
      f.className = 'rv-fast';
      f.textContent = T.score.fastTag;
      row.append(f);
    }
    if (!e.correct) {
      const ans = answerText(e);
      if (ans) {
        const a = document.createElement('div');
        a.className = 'rv-ans';
        a.append(document.createTextNode(`${T.score.answer}: `), ans);
        row.append(a);
      }
    }
    list.append(row);
  }
  $('review-title').hidden = k === 0;
}

/** 돌아보기의 물음 글(한 줄) */
function reviewPrompt(e) {
  if (e.gen === 'bank') {
    const q = runCtx.bank?.byId?.[e.bank];
    return q ? bankText(q.text) : document.createTextNode(T.score.bookItem);
  }
  const G = T.gens[e.gen];
  if (!G) return document.createTextNode(e.gen);
  return render(G.title ?? G.variants?.[e.params?.variant] ?? G.prompt, e.params ?? {});
}

/** 바른 답을 글로(앱이 바른 답을 아는 틀만. 모르면 null) */
function answerText(e) {
  if (e.gen === 'bank') {
    const q = runCtx.bank?.byId?.[e.bank];
    const a = q?.answer;
    return a == null ? null : document.createTextNode(Array.isArray(a) ? a.join(', ') : String(a));
  }
  const g = GENS[e.gen];
  const G = T.gens[e.gen];
  const p = e.params ?? {};
  let R = null;
  try {
    R = rightAnswer({ gen: e.gen, params: p });
  } catch {
    R = null; // 바른 답을 글로 만들 수 없는 틀은 보이지 않는다
  }
  if (!R || !G || !g) return null;
  const unit = p.unitName ?? G.unit ?? '';
  const view = g.view;
  const span = document.createElement('span');
  if ('x' in R && R.x != null) span.textContent = `${R.x}${unit ? ` ${unit}` : ''}`;
  else if ('text' in R && R.text != null) span.textContent = R.text;
  else if (view === 'figtext' && Number.isInteger(R.choice)) span.append(render(G.options[p.options[R.choice].key], { ...p, ...p.options[R.choice] }));
  else if (view === 'figmulti' && Array.isArray(R.picked)) span.append(render(R.picked.map((i) => G.options[p.options[i].key]).join(', '), p));
  else if (view === 'twotier' && Number.isInteger(R.answer) && p.answers && G.answers) {
    span.append(render(G.answers[p.answers[R.answer]], p), document.createTextNode(' — '), render(G.reasons[p.reasons[R.reason]], p));
  } else if (Array.isArray(R.vals)) span.textContent = R.vals.join(', ');
  else if (R.n != null && R.d != null) span.append(mixedEl(R.w ?? 0, R.n, R.d));
  else if (typeof R.choice === 'string' && T.boards[R.choice]) span.textContent = T.boards[R.choice]; // 왼쪽이 커요·같아요·오른쪽이 커요
  else if (Number.isInteger(R.choice) && p.options?.[R.choice]?.d) {
    const o = p.options[R.choice];
    span.append(mixedEl(o.w ?? 0, o.n, o.d));
  } else if (Number.isInteger(R.tick) && /^(nl-|equiv-nl)/.test(e.gen) && (p.L ?? p.d)) {
    const D = p.L ?? p.d;
    span.append(mixedEl(Math.floor(R.tick / D), R.tick % D, D));
  } else return null;
  return span;
}

// ---- 아이 지도 ----
function openMap() {
  if (reloadIfWaiting()) return;
  talk.home.hush();
  show('map');
  $('map-detail').hidden = true;
  const c = fullCtx();
  const st = buildState(loadSessions(), c, today());
  drawKidMap($('kidmap'), c, st.cells, T, showPiece);
}

// ---- 진도와 성취도 ----
async function openProgress() {
  if (reloadIfWaiting()) return;
  talk.home.hush();
  show('progress');
  // 단원 칸은 문제은행 첫 풀이로 채운다. 담아 둔 문제은행을 잠깐 기다린다
  await Promise.race([bankLoaded, new Promise((r) => setTimeout(r, 1500))]);
  const c = fullCtx();
  const st = buildState(loadSessions(), c, today());
  const res = computeAreas(c, areaSpec, st, { kid: true });
  const pickBand = (area, sem) => openStudy(c, st, res, area, sem);
  drawOctagon($('octagon'), res, c.progress, { onPick: pickBand });
  $('octagon-legend').replaceChildren(octagonLegend(T.progress));
  drawAreaTable($('area-table'), res, T.progress, { onPick: pickBand });
  $('study-box').hidden = true;
}

/** 공부하기: 칸(분야 × 학기)의 강의 목록. 약한 곳을 먼저 권하지만 아이가 고른다(설계 5절 1번) */
function openStudy(c, st, res, area, sem) {
  const band = res.bands[`${area}|${sem}`];
  const list = studyOptions(c, st, band);
  const a = res.areas.find((x) => x.id === area);
  $('study-title').textContent = `${a?.name ?? ''} 초${band?.semName ?? ''} · ${T.lesson.studyTitle}`;
  const box = $('study-list');
  box.replaceChildren();
  if (!list.length) {
    const p = document.createElement('p');
    p.textContent = T.lesson.studyNone;
    box.append(p);
  }
  for (const x of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn study-item${x.recommended ? ' recommended' : ''}`;
    const name = document.createElement('span');
    name.className = 'study-name';
    name.textContent = `${x.name} · ${T.faces[x.face]}`;
    b.append(name);
    if (x.recommended) {
      const tag = document.createElement('span');
      tag.className = 'study-tag';
      tag.textContent = T.lesson.studyRecommended;
      b.append(tag);
    }
    b.addEventListener('click', () => {
      $('study-box').hidden = true;
      start(x.key);
    });
    box.append(b);
  }
  $('study-box').hidden = false;
  $('study-box').scrollIntoView?.({ block: 'nearest' });
}

/** 칸을 누르면 이름과 네 면의 상태만(숫자·확률 없음) */
function showPiece(piece, faces) {
  $('map-detail-name').textContent = ctx.pieces[piece].name;
  const list = $('map-detail-faces');
  list.replaceChildren();
  for (const f of Object.keys(faces)) {
    const li = document.createElement('li');
    li.className = `detail-face st-${faces[f]}`;
    const name = document.createElement('b');
    name.textContent = T.faces[f];
    li.append(name, ` ${T.status[faces[f]]}`);
    list.append(li);
  }
  $('map-detail').hidden = false;
}

// ---- 시작 ----
function texts() {
  document.title = T.appName;
  for (const el of document.querySelectorAll('[data-t]')) {
    const v = el.dataset.t.split('.').reduce((o, k) => o?.[k], T);
    if (typeof v === 'string') el.textContent = v;
  }
  const box = $('defer-choices');
  for (const [k, v] of Object.entries(T.play.deferReasons)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn defer-choice';
    b.textContent = v;
    b.addEventListener('click', () => deferWith(k === 'later' ? 'later' : k));
    box.append(b);
  }
}

texts();
const prefs = loadPrefs();
for (const id of ['sound', 'sound-play']) {
  const box = $(id);
  box.checked = prefs.sound;
  box.addEventListener('change', () => {
    setMuted(!box.checked);
    for (const other of ['sound', 'sound-play']) $(other).checked = box.checked;
    savePrefs({ ...loadPrefs(), sound: box.checked });
  });
}
setMuted(!prefs.sound);
setVoicePreference(prefs.voice ?? null); // 부모용 화면에서 고른 목소리(없으면 저절로)
$('start').addEventListener('click', () => start());
$('study-close').addEventListener('click', () => ($('study-box').hidden = true));
$('done').addEventListener('click', submit);
$('later').addEventListener('click', later);
$('defer-skip').addEventListener('click', () => deferWith(null));
$('quit').addEventListener('click', finish);
$('again').addEventListener('click', home);
$('open-map').addEventListener('click', openMap);
$('open-progress').addEventListener('click', openProgress);
$('progress-back').addEventListener('click', home);
$('map-back').addEventListener('click', home);
$('map-detail-close').addEventListener('click', () => ($('map-detail').hidden = true));

// 개발 서버에서만: ?gen=틀이름 으로 그 틀의 문항 하나를 바로 띄운다(화면 점검용, 빌드에는 들어가지 않는다)
// 버릇 문항의 비계 단계는 ?scaffold=0|1|2 (문항의 scaffold. 나중에 판 짜기가 버릇 상태에 맞춰 붙인다)
const devGen = import.meta.env?.DEV && new URLSearchParams(location.search).get('gen');
if (devGen) {
  start().then(() => {
    item = makeItem(devGen, createRng(Number(new URLSearchParams(location.search).get('seed') ?? 1)), 'dev');
    Object.assign(item, ctx.genCell[devGen] ?? { piece: null, face: null, habits: [] }, { slot: 'dev', pred: null });
    item.scaffold = Number(new URLSearchParams(location.search).get('scaffold') ?? 0);
    const G = T.gens[item.gen];
    const P = G.variants?.[item.params.variant] ?? G.prompt;
    $('prompt').replaceChildren(render(P, item.params));
    board = withSteps(item, makeBoard(item));
    present(board.el);
    talk.play.say(spoken(G.title ?? P, item.params)); // 몸풀기 말 대신 이 문제를 읽는다
  });
} else home();
// 오프라인에서도 열리게(https 주소에서만 켜진다. 집 와이파이 주소(http)에서는 조용히 넘어간다)
setupOffline({ canReload: () => !$('home').hidden });

// 기록 보내기: 앱 판 번호를 붙여 올린다. 열 때와 인터넷이 돌아올 때 못 보낸 것을 올린다.
let appVersion = import.meta.env?.DEV ? 'dev' : 'unknown';
(async () => {
  if (!import.meta.env?.DEV) {
    try {
      appVersion = (await (await fetch('./build.json', { cache: 'no-store' })).json()).version;
    } catch {
      // 오프라인이면 판 번호 없이 둔다
    }
  }
  flush(appVersion);
})();
addEventListener('online', () => flush(appVersion));
