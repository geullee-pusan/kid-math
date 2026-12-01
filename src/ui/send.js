// 판 기록을 비공개 저장소로 올린다(형제 앱의 log.flush와 같은 방식).
// - 인증키가 없으면 조용히 건너뛴다. 화면에 오류를 띄우지 않는다. 못 보내도 판은 그대로 된다.
// - 판 하나가 파일 하나다(logs/2026-12/20261201T084723Z-ab12.json). 같은 판을 고쳐 저장하면(rev가 오르면) 새 파일로 한 번 더 올린다.
// - 판이 끝날 때, 앱을 열 때, 인터넷이 돌아올 때 올린다.
import { loadSessions, markSent, unsentSessions } from './storage.js';
import { loadSync, logPath, putFile } from './sync.js';

let sending = false;

/** @returns {Promise<{ok: boolean, sent: number, skipped?: boolean, status?: number, detail?: string}>} */
export async function flush(app = 'dev') {
  const settings = loadSync();
  if (!settings.repo || !settings.token) return { ok: false, sent: 0, skipped: true };
  if (sending) return { ok: false, sent: 0, skipped: true };
  sending = true;
  let sent = 0;
  try {
    for (const s of unsentSessions()) {
      const when = new Date(s.endedAt ?? s.startedAt ?? Date.now());
      const record = { kind: 'explore', app, ...s };
      delete record.sentRev;
      const result = await putFile(settings, logPath('logs', Number.isNaN(when.getTime()) ? new Date() : when), `${JSON.stringify(record, null, 1)}\n`, '수학 지도 기록');
      if (!result.ok) return { ok: false, sent, status: result.status, detail: result.detail };
      markSent(s.seed, s.rev);
      sent += 1;
    }
    return { ok: true, sent };
  } finally {
    sending = false;
  }
}

export const counts = () => ({ all: loadSessions().filter((x) => (x.log?.length ?? 0) > 0).length, unsent: unsentSessions().length });
