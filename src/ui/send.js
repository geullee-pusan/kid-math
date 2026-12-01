// 판 기록을 비공개 저장소로 올린다(형제 앱의 log.flush와 같은 방식).
// - 인증키가 없으면 조용히 건너뛴다. 화면에 오류를 띄우지 않는다. 못 보내도 판은 그대로 된다.
// - 판이 끝날 때, 앱을 열 때, 인터넷이 돌아올 때 올린다.
// - 같은 판의 같은 고친 번호(rev)는 늘 같은 파일 이름으로 올린다(logs/2026-12/20261201T084723Z-s775256936-r1.json).
//   이미 있으면 GitHub가 422로 거절하고, 그것을 "보냈음"으로 친다. 그래서 탭에 옛 판과 새 판 화면이 함께 열려
//   기기 안의 "보냈음" 표시가 엇갈려도 저장소에 같은 판이 두 번 쌓이지 않는다(2026-12-01 첫 판이 10번 올라간 일).
import { load, loadSessions, markSent, save, unsentSessions } from './storage.js';
import { loadSync, putFile } from './sync.js';

const LOCK = 'sending';
let sending = false;

/** 판 하나의 파일 이름. 같은 판·같은 rev면 늘 같다 */
export function sessionPath(s) {
  const when = new Date(s.endedAt ?? s.startedAt ?? 0);
  const d = Number.isNaN(when.getTime()) ? new Date(0) : when;
  const stamp = d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return `logs/${d.toISOString().slice(0, 7)}/${stamp}-s${s.seed}-r${Number(s.rev) || 1}.json`;
}

/** @returns {Promise<{ok: boolean, sent: number, skipped?: boolean, status?: number, detail?: string}>} */
export async function flush(app = 'dev') {
  const settings = loadSync();
  if (!settings.repo || !settings.token) return { ok: false, sent: 0, skipped: true };
  if (sending) return { ok: false, sent: 0, skipped: true };
  // 앱 화면과 부모용 화면이 함께 열려 있으면 둘이 동시에 올릴 수 있다. 기기 안에서 30초짜리 자물쇠를 건다.
  const held = Number(load(LOCK, 0)) || 0;
  if (Date.now() - held < 30000) return { ok: false, sent: 0, skipped: true, detail: '다른 화면이 보내는 중이에요' };
  save(LOCK, Date.now());
  sending = true;
  let sent = 0;
  try {
    for (const s of unsentSessions()) {
      const rev = Number(s.rev) || 1;
      const record = { kind: 'explore', app, ...s, rev };
      delete record.sentRev;
      const result = await putFile(settings, sessionPath({ ...s, rev }), `${JSON.stringify(record, null, 1)}\n`, '수학 지도 기록');
      const already = result.status === 422; // 같은 이름의 파일이 이미 있다 = 이미 보냈다
      if (!result.ok && !already) return { ok: false, sent, status: result.status, detail: result.detail };
      markSent(s.seed, rev);
      if (!already) sent += 1;
    }
    return { ok: true, sent };
  } finally {
    sending = false;
    save(LOCK, 0);
  }
}

export const counts = () => ({ all: loadSessions().filter((x) => (x.log?.length ?? 0) > 0).length, unsent: unsentSessions().length });
