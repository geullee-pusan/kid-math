// 부모용 화면. 지도로 다시 계산한 지금 상태(조각 × 얼굴: 확률·답한 수·마지막·다음 확인·근거), 버릇(상태·덫에 걸린 비율·비계),
// 지난 판 기록(문항, 아이의 답, 채점, 틀린 생각 표시, 미룬 까닭, 예측)을 보인다. 계산은 src/core(아이 화면과 같은 함수).
import './app.css';
import './check.css';
import T from './content/explore.json';
import mapData from './content/map.json';
import habitsData from './content/habits.json';
import progressData from './content/progress.json';
import { FACES, makeContext } from './core/mapdata.js';
import { buildState, dayOf, faceStatus, kidFaceStatus } from './core/state.js';
import teacherData from './content/teacher.json';
import { koreanVoices, pickVoice, setVoicePreference, speak, stopSpeaking, voicesReady } from './ui/speech.js';
import { loadPrefs, loadSessions, savePrefs } from './ui/storage.js';
import { counts, flush } from './ui/send.js';
import { loadSync, logPath, putFile, saveSync } from './ui/sync.js';
import { BANK, withBank } from './core/bank.js';
import { bankMeta, bankStale, loadLocalBank, loadStoredBank, refreshBank } from './ui/bank-store.js';
import { computeAreas, makeAreaSpec } from './core/areas.js';
import { drawAreaTable, drawOctagon, octagonLegend } from './ui/octagon.js';
import areasData from './content/areas.json';

const areaSpec = makeAreaSpec(areasData);

// ---- 선생님 목소리 고르기 ----
async function drawVoices() {
  await voicesReady();
  const box = document.getElementById('voices');
  const prefs = loadPrefs();
  setVoicePreference(prefs.voice ?? null);
  const sample = '안녕하세요. 저는 큐브 선생님이에요. 오늘은 분수 지도를 그려 볼 거예요.';
  const rows = [{ name: null, label: '기본(퍼즐 연구소·파이썬 앱과 같음, 기기 목소리)' }, ...koreanVoices().map((v) => ({ name: v.name, label: `${v.name} (${v.localService ? '기기' : '인터넷'})` }))];
  box.replaceChildren();
  for (const r of rows) {
    const row = document.createElement('div');
    row.className = 'voice-row';
    const pick = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'voice';
    radio.checked = (prefs.voice ?? null) === r.name;
    radio.addEventListener('change', () => {
      savePrefs({ ...loadPrefs(), voice: r.name });
      setVoicePreference(r.name);
      now.textContent = `지금 쓰는 목소리: ${pickVoice()?.name ?? '기기 기본(언어만 정함)'}`;
    });
    pick.append(radio, ` ${r.label}`);
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'btn small';
    play.textContent = '들어 보기';
    play.addEventListener('click', () => {
      stopSpeaking();
      setVoicePreference(r.name);
      speak(sample, teacherData.voice).finally(() => setVoicePreference(loadPrefs().voice ?? null));
    });
    row.append(pick, play);
    box.append(row);
  }
  const now = document.createElement('p');
  now.className = 'muted';
  now.textContent = `지금 쓰는 목소리: ${pickVoice()?.name ?? '기기 기본(언어만 정함)'}`;
  box.append(now);
}
drawVoices();

// ---- 기록 보내기 설정(형제 앱 점검 화면과 같은 꼴) ----
const failText = (result) => `보내지 못했어요 (${result.status || '연결 안 됨'}) ${result.detail ?? ''}`;
const sync = loadSync();
const keyNote = () => (sync.token ? '저장된 키가 있어요 (바꾸려면 새로 입력)' : '');
const drawCounts = () => {
  const c = counts();
  document.getElementById('counts').textContent = `이 기기의 판 기록 ${c.all}개, 아직 못 보낸 것 ${c.unsent}개`;
};
document.getElementById('repo').value = sync.repo;
document.getElementById('token').placeholder = keyNote();
const currentSync = () => ({ repo: document.getElementById('repo').value || document.getElementById('repo').placeholder, token: document.getElementById('token').value || sync.token });
document.getElementById('syncform').addEventListener('submit', async (event) => {
  event.preventDefault();
  const next = currentSync();
  const saved = saveSync(next);
  sync.repo = next.repo.trim();
  sync.token = next.token.trim();
  document.getElementById('repo').value = sync.repo;
  document.getElementById('token').value = '';
  document.getElementById('token').placeholder = keyNote();
  document.getElementById('syncstatus').textContent = saved ? '이 기기에 저장했어요. 쌓인 기록을 보내는 중…' : '저장하지 못했어요.';
  if (saved) {
    const r = await flush('check');
    document.getElementById('syncstatus').textContent = r.ok ? `저장했어요. 기록 ${r.sent}개를 보냈어요.` : `저장했어요. ${failText(r)}`;
    drawCounts();
  }
});
document.getElementById('synctest').addEventListener('click', async () => {
  document.getElementById('syncstatus').textContent = '보내는 중…';
  const body = { kind: 'sync-test', at: new Date().toISOString() };
  const result = await putFile(currentSync(), logPath('sync-test'), `${JSON.stringify(body, null, 2)}\n`, '기록 전송 시험');
  document.getElementById('syncstatus').textContent = result.ok ? `보냈어요: ${result.detail}` : failText(result);
});
document.getElementById('flush').addEventListener('click', async () => {
  document.getElementById('syncstatus').textContent = '보내는 중…';
  const r = await flush('check');
  document.getElementById('syncstatus').textContent = r.skipped ? '저장소와 인증키를 먼저 저장해 주세요.' : r.ok ? `${r.sent}개 보냈어요.` : `${r.sent}개 보낸 뒤 멈췄어요. ${failText(r)}`;
  drawCounts();
});
drawCounts();

const $ = (id) => document.getElementById(id);
const sessions = loadSessions().sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));

// ---- 지도로 다시 계산한 지금 상태(Q1)와 버릇(Q4). 문제은행이 담겨 있으면 문제집 첫 풀이도 근거로 넣는다 ----
const baseCtx = makeContext({ map: mapData, habits: habitsData, progress: progressData });
const today = dayOf(new Date().toISOString());
let ctx = baseCtx;
let state = buildState(sessions, ctx, today);

/** 부모 화면의 상태 이름(아이 화면과 달리 빈 곳을 그대로 적는다) */
const PARENT_STATUS = { open: '근거 없음·아직 모름', near: '거의', strong: '튼튼', deeper: '비어 있음(다질 곳)' };
const KID_STATUS = T.status;
const HABIT_STATE = { none: '근거 없음', candidate: '후보', present: '있음', reduced: '줄어듦', fixed: '고쳐짐' };
const SLOT_NAME = { lesson: '강의', probe: '다시 재기', break: '숨 고르기(강의 안)', warm: '몸풀기', review: '다시 확인', return: '미뤘던 것', fix: '보완 꾸러미', redo: '다질 곳 다시 재기', root: '아래 칸(보완 뒤)', course: '지금 단원', ladder: '심화 사다리', explore: '탐색', trap: '버릇 덫', easy: '쉬운 문항(잇단 틀림 뒤)', dev: '개발' };
const STEP_NAME = { show: '① 예제 보기', pair: '② 짝 문항', other: '③ 다른 틀', open: '여는 확인', explain: '그림 설명', choose: '고르기', pair2: '둘째 짝 문항', check: '다른 꼴 확인', wrap: '한 줄 정리' };

function cell(tr, text, cls) {
  const td = document.createElement('td');
  td.textContent = text;
  if (cls) td.className = cls;
  tr.append(td);
}
function table(headers) {
  const tbl = document.createElement('table');
  const tr = document.createElement('tr');
  for (const h of headers) {
    const th = document.createElement('th');
    th.textContent = h;
    tr.append(th);
  }
  const thead = document.createElement('thead');
  thead.append(tr);
  const tb = document.createElement('tbody');
  tbl.append(thead, tb);
  return { tbl, tb };
}
const pieceName = (id) => ctx.pieces[id]?.name ?? id;
const laneName = (id) => ctx.lanes.find((l) => l.id === id)?.name ?? id;

/** 기록 한 줄이 재는 칸의 이름. 옛 기록(조각 칸이 없음)은 gen으로 붙인다. 몸풀기와 조각 없는 덫 문항은 따로 이름 */
function itemName(x) {
  const where = x.piece !== undefined ? { piece: x.piece, face: x.face } : ctx.genCell[x.gen] ?? { piece: null };
  if (x.gen === 'pairsum') return '몸풀기(지도에 칠하지 않음)';
  if (x.gen === 'bank' && !where.piece) return '문제은행(지도 조각 없음)';
  if (!where.piece) {
    const hs = x.habits ?? ctx.genCell[x.gen]?.habits ?? [];
    return hs.length ? `버릇 덫: ${hs.map((h) => ctx.habits.find((y) => y.id === h)?.name ?? h).join(', ')}` : '지도 밖 문항';
  }
  return `${pieceName(where.piece)} · ${T.faces[where.face]}`;
}

function drawState() {
  const p = ctx.progress;
  $('state-note').textContent = `진도선: 학교 ${p.school}, 교과 ${p.course} (src/content/progress.json). 오늘 ${today}. 확률은 시작 확률(진도선 × 얼굴)에서 기록 전체를 다시 계산한 값입니다. 답한 수 0인 칸은 시작 확률 그대로입니다. 근거 출처: 앱 문항(세기 1), 문제은행(앱에서 낸 책 문항, 세기 1), 문제집(첫 풀이, 세기 ${BOOK_W}, 날짜가 흐리면 2026-12-01로 셈), 보완 판(수업 직후, 세기 ${LESSON_W}, 답한 수·튼튼의 근거로는 세지 않음). 아이 화면에는 숫자·출처 없이 "아이에게" 칸의 말만 보입니다.`;
  const { tbl, tb } = table(['학기', '갈래', '조각', '얼굴', '상태', '아이에게', '"안다" 확률', '답한 수', '마지막', '다음 확인', '근거 출처']);
  const touched = Object.keys(state.cells).filter((k) => state.cells[k].n > 0 || state.cells[k].src.lesson > 0);
  const keys = [...new Set([...Object.keys(ctx.cellGens), ...touched])].sort((a, b) => {
    const [pa, fa] = a.split('|');
    const [pb, fb] = b.split('|');
    return (ctx.pieces[pa].sem ?? 99) - (ctx.pieces[pb].sem ?? 99) || ctx.pieceList.indexOf(pa) - ctx.pieceList.indexOf(pb) || FACES.indexOf(fa) - FACES.indexOf(fb);
  });
  for (const k of keys) {
    const [piece, face] = k.split('|');
    const c = state.cells[k];
    const tr = document.createElement('tr');
    const st = faceStatus(c);
    cell(tr, ctx.pieces[piece].grade);
    cell(tr, laneName(ctx.pieces[piece].lane));
    cell(tr, pieceName(piece));
    cell(tr, T.faces[face]);
    cell(tr, PARENT_STATUS[st], st === 'strong' ? 'ok' : st === 'deeper' ? 'no' : '');
    cell(tr, KID_STATUS[kidFaceStatus(c)]);
    cell(tr, c.p.toFixed(2));
    cell(tr, String(c.n));
    cell(tr, c.last ?? '');
    cell(tr, c.due ? (c.due <= today ? `${c.due} (지남)` : c.due) : '');
    cell(tr, sourceText(c));
    tb.append(tr);
  }
  $('state').replaceChildren(tbl);
}

/** 근거 출처 한 줄(부모 화면만) */
function sourceText(c) {
  const parts = [];
  if (c.src.app) parts.push(`앱 문항 ${c.src.app}(${c.gens.join(', ')})`);
  if (c.src.bank) parts.push(`문제은행 ${c.src.bank}`);
  if (c.src.book) parts.push(`문제집 ${c.src.book}(첫 풀이: ${c.books.join(', ')})`);
  if (c.src.lesson) parts.push(`보완 판 ${c.src.lesson}`);
  if (!parts.length) return '없음(시작 확률)';
  return `${parts.join(' · ')}. 서로 다른 문항 ${c.items.length}개, 맞힌 날 ${c.rightDays.length}일`;
}

function drawHabits() {
  const { tbl, tb } = table(['버릇', '상태', '덫 문항', '걸림', '덫에 걸린 비율', '비계 단계', '증거(표시) 수', '그 가운데 문제집 첫 풀이', '마지막 덫']);
  for (const h of ctx.habits) {
    const s = state.habits[h.id];
    const tr = document.createElement('tr');
    cell(tr, h.name);
    cell(tr, HABIT_STATE[s.state], s.state === 'present' ? 'no' : s.state === 'fixed' ? 'ok' : '');
    cell(tr, h.trapGens.length || s.traps ? String(s.traps) : '덫 문항 틀 없음');
    cell(tr, String(s.caught));
    cell(tr, s.rate == null ? '' : `${Math.round(s.rate * 100)}%`);
    cell(tr, s.state === 'present' || s.state === 'reduced' ? `${s.scaffold}: ${h.scaffoldNames[s.scaffold] ?? ''}` : '');
    cell(tr, String(s.hits));
    cell(tr, String(s.bookHits ?? 0));
    cell(tr, s.lastTrap ?? '');
    tb.append(tr);
  }
  $('habits').replaceChildren(tbl);
}

/** 판 하나의 예측 보정: 낸 문항의 예상 정답률(pred)과 실제(맞음 1, 틀림 0)의 차이 제곱 평균(브라이어 점수, 낮을수록 잘 맞힘) */
function brier(log) {
  const xs = log.filter((x) => x.kind === 'answer' && typeof x.pred === 'number');
  if (!xs.length) return null;
  return xs.reduce((a, x) => a + (x.pred - (x.correct ? 1 : 0)) ** 2, 0) / xs.length;
}

function drawSessions() {
  const box = $('sessions');
  if (!sessions.length) box.textContent = '아직 기록이 없습니다.';
  for (const s of sessions) {
    const sec = document.createElement('section');
    sec.className = 'panel sess';
    const h = document.createElement('h2');
    const b = brier(s.log ?? []);
    h.textContent = `${new Date(s.startedAt).toLocaleString('ko-KR')} ${s.endedAt ? '' : '(끝나지 않음)'}${b == null ? '' : ` · 예측 보정(브라이어) ${b.toFixed(3)}`}`;
    sec.append(h);
    const { tbl, tb } = table(['#', '칸(조각 · 얼굴)', '판의 칸', '틀', '아이의 답', '채점', '틀린 생각·신호', '비계', '예측', '시간(초)', '고침']);
    for (const x of s.log ?? []) {
      const tr = document.createElement('tr');
      cell(tr, String(x.i));
      cell(tr, itemName(x));
      cell(tr, x.slot ? `${SLOT_NAME[x.slot] ?? x.slot}${x.step ? ` ${STEP_NAME[x.step] ?? x.step}` : ''}` : '(옛 판)');
      cell(tr, x.gen === 'bank' ? `문제은행 ${x.bank ?? x.params?.id ?? ''}(깊이 ${x.depth ?? '?'})` : x.gen);
      if (x.kind === 'show') {
        cell(tr, '예제를 봄(답 없음)');
        cell(tr, '—');
        cell(tr, '');
      } else if (x.kind === 'defer') {
        cell(tr, `나중에 (${x.reason ? T.play.deferReasons[x.reason] : '고르지 않음'})`, 'defer');
        cell(tr, '—');
        cell(tr, '미룸');
      } else {
        cell(tr, JSON.stringify(x.response));
        cell(tr, x.correct ? '○' : '×', x.correct ? 'ok' : 'no');
        cell(tr, (x.tags ?? []).join(', '));
      }
      cell(tr, x.scaffold ? String(x.scaffold) : '');
      cell(tr, typeof x.pred === 'number' ? x.pred.toFixed(2) : '');
      cell(tr, x.ms != null ? (x.ms / 1000).toFixed(1) : '');
      cell(tr, x.edits != null ? String(x.edits) : '');
      tb.append(tr);
    }
    sec.append(tbl);
    // 그 판이 끝날 때 적어 둔 확률(옛 판은 옛 단위 이름 U1~U20). 지금 상태는 위 표가 기록 전체에서 다시 계산한 값이다
    const probs = Object.entries(s.probs ?? {});
    if (probs.length) {
      const pp = document.createElement('p');
      pp.className = 'muted';
      pp.textContent = `판 끝에 적어 둔 확률: ${probs.map(([k, v]) => `${k.includes('|') ? `${pieceName(k.split('|')[0])}·${T.faces[k.split('|')[1]] ?? ''}` : `옛 단위 ${k}`} ${Number(v).toFixed(2)}`).join(', ')}`;
      sec.append(pp);
    }
    box.append(sec);
  }
}

// ---- 문제은행(비공개) 상태와 다시 읽기 ----
const BOOK_W = BANK.bookWeight;
const LESSON_W = BANK.lessonWeight;
const wantLocalBank = import.meta.env?.DEV && new URLSearchParams(location.search).get('bank') === 'local';
function drawBank(bank, note = '') {
  const meta = bankMeta();
  const sync = loadSync();
  const lines = [];
  if (wantLocalBank) lines.push(bank ? `개발 서버: 로컬 data/bank에서 읽음. 문항 ${bank.count}개, 앱에서 낼 수 있는 것 ${bank.servable}개(이 기기에 담지 않음).` : '개발 서버: 로컬 data/bank를 읽지 못했어요.');
  else if (!sync.repo || !sync.token) lines.push('설정 없음: 위 "기록 보내기 설정"(저장소·인증키)이 있어야 읽어요. 없으면 앱은 문제은행 없이 그대로 돕니다.');
  if (!wantLocalBank && meta) lines.push(`읽은 문항 ${meta.count}개(앱에서 낼 수 있는 것 ${meta.servable}개, 받아 둔 그림 ${meta.figures}개), 책 ${(meta.books ?? []).join(', ')}. 마지막으로 읽은 때 ${new Date(meta.at).toLocaleString('ko-KR')}.`);
  else if (!wantLocalBank) lines.push('아직 읽은 적이 없어요.');
  if (bank) lines.push(`상태 계산에 넣은 문제집 첫 풀이 ${state.book}개(맞음·틀림만).`);
  if (note) lines.push(note);
  $('bank-status').textContent = lines.join(' ');
}
const REASON = { nosync: '설정 없음(저장소·인증키를 먼저 저장해 주세요)', offline: '인터넷이 없어요', http: '저장소에서 거절했어요', network: '연결하지 못했어요', empty: '문제은행 파일이 없어요' };
function redraw(bank) {
  ctx = withBank(baseCtx, bank);
  state = buildState(sessions, ctx, today);
  drawState();
  drawHabits();
  drawProgress();
}
/** 진도와 성취도(부모 화면은 지금 값: kid false) */
function drawProgress() {
  const res = computeAreas(ctx, areaSpec, state, { kid: false });
  drawOctagon($('octagon'), res, ctx.progress);
  $('octagon-legend').replaceChildren(octagonLegend(T.progress));
  drawAreaTable($('area-table'), res, T.progress, { detail: true });
}
async function reloadBank(force) {
  let bank = wantLocalBank ? await loadLocalBank() : await loadStoredBank();
  let note = '';
  if (!wantLocalBank && (force || bankStale())) {
    $('bank-status').textContent = '문제은행을 읽는 중…';
    const r = await refreshBank(loadSync());
    if (r.ok) bank = (await loadStoredBank()) ?? bank;
    else if (force || r.reason !== 'nosync') note = `이번에는 읽지 못했어요: ${REASON[r.reason] ?? r.reason}${r.status ? ` (${r.status})` : ''}.`;
  }
  redraw(bank);
  drawBank(bank, note);
}
$('bank-reload').addEventListener('click', () => reloadBank(true));

drawState();
drawHabits();
drawProgress();
drawSessions();
reloadBank(false);

$('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(sessions, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `수학지도_기록_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});

// 판 번호: 탭이 새 판을 쓰고 있는지 확인한다
(async () => {
  try {
    const b = await (await fetch('./build.json', { cache: 'no-store' })).json();
    document.getElementById('build').textContent = `판 ${b.version} (${b.builtAt.slice(0, 16).replace('T', ' ')} UTC)`;
  } catch {
    document.getElementById('build').textContent = import.meta.env?.DEV ? '개발 서버' : '';
  }
})();
