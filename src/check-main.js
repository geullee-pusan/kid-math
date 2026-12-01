// 부모용 기록 보기. 판마다 문항, 아이의 답, 채점, 틀린 생각 표시, 미룬 까닭, 끝의 "안다" 확률을 보인다.
import './app.css';
import './check.css';
import T from './content/explore.json';
import { UNITS } from './core/model.js';
import teacherData from './content/teacher.json';
import { koreanVoices, pickVoice, setVoicePreference, speak, stopSpeaking, voicesReady } from './ui/speech.js';
import { loadPrefs, loadSessions, savePrefs } from './ui/storage.js';
import { counts, flush } from './ui/send.js';
import { loadSync, logPath, putFile, saveSync } from './ui/sync.js';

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

function cell(tr, text, cls) {
  const td = document.createElement('td');
  td.textContent = text;
  if (cls) td.className = cls;
  tr.append(td);
}

function unitName(u) {
  if (!u) return '쉬어 가기';
  const x = UNITS[u];
  return `${T.pieces[x.piece]} · ${T.faces[x.face]}`;
}

const box = $('sessions');
if (!sessions.length) box.textContent = '아직 기록이 없습니다.';
for (const s of sessions) {
  const sec = document.createElement('section');
  sec.className = 'panel sess';
  const h = document.createElement('h2');
  h.textContent = `${new Date(s.startedAt).toLocaleString('ko-KR')} ${s.endedAt ? '' : '(끝나지 않음)'}`;
  sec.append(h);

  const tbl = document.createElement('table');
  tbl.innerHTML = '<thead><tr><th>#</th><th>단위</th><th>틀</th><th>아이의 답</th><th>채점</th><th>틀린 생각·신호</th><th>시간(초)</th><th>고침</th></tr></thead>';
  const tb = document.createElement('tbody');
  for (const x of s.log) {
    const tr = document.createElement('tr');
    cell(tr, String(x.i));
    cell(tr, unitName(x.unit));
    cell(tr, x.gen);
    if (x.kind === 'defer') {
      cell(tr, `나중에 (${x.reason ? T.play.deferReasons[x.reason] : '고르지 않음'})`, 'defer');
      cell(tr, '—');
      cell(tr, '미룸');
    } else {
      cell(tr, JSON.stringify(x.response));
      cell(tr, x.correct ? '○' : '×', x.correct ? 'ok' : 'no');
      cell(tr, (x.tags ?? []).join(', '));
    }
    cell(tr, x.ms != null ? (x.ms / 1000).toFixed(1) : '');
    cell(tr, x.edits != null ? String(x.edits) : '');
    tb.append(tr);
  }
  tbl.append(tb);
  sec.append(tbl);

  const ph = document.createElement('h3');
  ph.textContent = '판 끝의 "안다" 확률 (0.85 위: 근거 있음, 0.15 아래: 비어 있음, 그 사이: 아직 모름)';
  sec.append(ph);
  const pt = document.createElement('table');
  pt.innerHTML = '<thead><tr><th>단위</th><th>성취기준</th><th>확률</th></tr></thead>';
  const pb = document.createElement('tbody');
  for (const [u, p] of Object.entries(s.probs ?? {})) {
    const tr = document.createElement('tr');
    cell(tr, unitName(u));
    cell(tr, UNITS[u]?.std ?? '성취기준 밖(전략)');
    cell(tr, p.toFixed(2), p > 0.85 ? 'ok' : p < 0.15 ? 'no' : '');
    pb.append(tr);
  }
  pt.append(pb);
  sec.append(pt);
  box.append(sec);
}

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
