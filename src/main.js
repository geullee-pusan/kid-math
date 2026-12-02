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
import { makeItem, whyPicture } from './core/items.js';
import { withBank } from './core/bank.js';
import { createRng } from './core/rng.js';
import { makeContext } from './core/mapdata.js';
import { buildState, dayOf, touchedProbs } from './core/state.js';
import { answer, createSession, defer, nextItem, seen, summary } from './core/session.js';
import { drawKidMap, faceChips } from './ui/kidmap.js';
import { drawAreaTable, drawOctagon, octagonLegend } from './ui/octagon.js';
import { computeAreas, makeAreaSpec } from './core/areas.js';
import areasData from './content/areas.json';
import * as B from './ui/boards.js';
import { mixedEl, render, spoken } from './ui/frac-html.js';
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
const ctx = makeContext({ map: mapData, habits: habitsData, progress: progressData });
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
  talk.home.say(T.home.lines.join(' '));
}

let starting = false;
async function start() {
  if (starting) return;
  starting = true;
  talk.home.hush();
  // 담아 둔 문제은행을 읽을 때까지 잠깐 기다린다(기기 안이라 빠르다. 늦으면 문제은행 없이 시작)
  await Promise.race([bankLoaded, new Promise((r) => setTimeout(r, 1500))]);
  runCtx = fullCtx();
  // 지난 판들의 기록 전체(와 문제집 첫 풀이)에서 지금 상태를 다시 계산하고, 그 상태로 오늘의 판을 짠다
  session = createSession(runCtx, Math.floor(Math.random() * 1e9), buildState(loadSessions(), runCtx, today()));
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
  if (item.kind === 'show') return showExample(item);
  if (item.gen === 'bank') return showBank(item);
  const G = T.gens[item.gen];
  $('prompt').replaceChildren(render(G.prompt, item.params));
  board = makeBoard(item);
  present(board.el, { later: item.slot !== 'warm' }); // 몸풀기 퍼즐에는 "나중에"가 없다

  let lead = '';
  const hard = item.up || (item.piece && ctx.pieces[item.piece].sem > ctx.progress.courseIdx); // 교과 진도선 위
  if (item.slot === 'warm') lead = T.play.warm;
  else if (item.face === '까닭' && !said.why) {
    lead = T.play.whyFirst;
    said.why = true;
  } else if (hard && !said.hard) {
    lead = T.play.hardFirst;
    said.hard = true;
  }
  talk.play.say([lead, spoken(G.title ?? G.prompt, item.params)].filter(Boolean).join(' '));
}

function changed() {
  $('done').disabled = answered || !board.ready();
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
      return B.twotier(q1, p.answers.map((k) => render(G.answers[k], p)), T.boards.q2, p.reasons.map((k) => render(G.reasons[k], p)), changed);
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
    case 'figpick':
      return B.figChoice(p.options.map((o) => o.fig), { multi: p.multi }, changed);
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
  answered = true;
  $('done').disabled = true;
  $('later').disabled = true;
  talk.play.hush();
  const meta = { ms: Math.round(performance.now() - shownAt), edits: board.edits };
  if (item.kind === 'show') {
    // 예제를 다 봤다: 답이 아니다
    session = seen(runCtx, session, item, meta);
    persist();
    setTimeout(step, 300);
    return;
  }
  session = answer(runCtx, session, item, board.response(), meta);
  persist();
  const lines = T.play.after;
  talk.play.say(lines[session.n % lines.length]);
  setTimeout(step, 700);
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
  talk.end.say(T.end.line);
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
  drawOctagon($('octagon'), res, c.progress);
  $('octagon-legend').replaceChildren(octagonLegend(T.progress));
  drawAreaTable($('area-table'), res, T.progress);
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
$('start').addEventListener('click', start);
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
    $('prompt').replaceChildren(render(T.gens[item.gen].prompt, item.params));
    board = makeBoard(item);
    present(board.el);
    talk.play.say(spoken(T.gens[item.gen].title ?? T.gens[item.gen].prompt, item.params)); // 몸풀기 말 대신 이 문제를 읽는다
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
