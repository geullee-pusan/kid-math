// 부모용 기록 보기. 판마다 문항, 아이의 답, 채점, 틀린 생각 표시, 미룬 까닭, 끝의 "안다" 확률을 보인다.
import './app.css';
import './check.css';
import T from './content/explore.json';
import { UNITS } from './core/model.js';
import teacherData from './content/teacher.json';
import { koreanVoices, pickVoice, setVoicePreference, speak, stopSpeaking, voicesReady } from './ui/speech.js';
import { loadPrefs, loadSessions, savePrefs } from './ui/storage.js';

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
