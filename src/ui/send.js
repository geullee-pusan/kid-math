// 판 기록을 비공개 저장소로 올린다(형제 앱의 log.flush와 같은 방식).
// - 인증키가 없으면 조용히 건너뛴다. 화면에 오류를 띄우지 않는다. 못 보내도 판은 그대로 된다.
// - 판 하나가 파일 하나다(logs/2026-12/20261201T084723Z-ab12.json). 같은 판을 고쳐 저장하면(rev가 오르면) 새 파일로 한 번 더 올린다.
// - 판이 끝날 때, 앱을 열 때, 인터넷이 돌아올 때 올린다.
import { load, loadSessions, markSent, save, unsentSessions } from './storage.js';

const LOCK = 'sending';
import { loadSync, logPath, putFile } from './sync.js';

let sending = false;

/** @returns {Promise<{ok: boolean, sent: number, skipped?: boolean, status?: number, detail?: string}>} */
export async function flush(app = 'dev') {
  const settings = loadSync();
  if (!settings.repo || !settings.token) return { ok: false, sent: 0, skipped: true };
  if (sending) return { ok: false, sent: 0, skipped: true };
  // 앱 화면과 부모용 화면이 함께 열려 있으면 둘이 같은 판을 동시에 올릴 수 있다. 기기 안에서 30초짜리 자물쇠를 건다.
  const held = Number(load(LOCK, 0)) || 0;
  if (Date.now() - held < 30000) return { ok: false, sent: 0, skipped: true, detail: '다른 화면이 보내는 중이에요' };
  save(LOCK, Date.now());
  sending = true;
  let sent = 0;
  try {
    for (const s of unsentSessions()) {
      const when = new Date(s.endedAt ?? s.startedAt ?? Date.now());
      const record = { kind: 'explore', app, ...s };
      delete record.sentRev;
      const result = await putFile(settings, logPath('logs', Number.isNaN(when.getTime()) ? new Date() : when), `${JSON.stringify(record, null, 1)}\n`, '수학 지도 기록');
      if (!result.ok) return { ok: false, sent, status: result.status, detail: result.detail };
      markSent(s.seed, s.rev ?? 1);
      sent += 1;
    }
    return { ok: true, sent };
  } finally {
    sending = false;
    save(LOCK, 0);
  }
}

export const counts = () => ({ all: loadSessions().filter((x) => (x.log?.length ?? 0) > 0).length, unsent: unsentSessions().length });
