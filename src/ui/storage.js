// 기록 저장. 이 기기의 브라우저 안(localStorage)에 둔다. 부모가 기록 저장소와 인증키를 넣으면
// 비공개 저장소로도 올린다(src/ui/sync.js, 형제 앱과 같은 방식).
// 저장이 막힌 브라우저(사생활 보호 창 등)에서도 판은 그대로 돌아간다.
const PREFIX = 'mathmap.v1.';
const KEY = `${PREFIX}sessions`;
const PREFS = `${PREFIX}prefs`;

/** 저장된 값을 읽는다. 없거나 깨졌으면 fallback */
export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw == null) return fallback;
    const value = JSON.parse(raw);
    return value == null ? fallback : value;
  } catch {
    return fallback;
  }
}

/** 값을 저장한다. 저장했으면 true */
export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSessions() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeSessions(all) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // 저장하지 못해도 판은 이어 간다.
  }
}

/** 판 하나를 저장한다(같은 시드면 바꿔 넣는다). 저장할 때마다 고친 번호(rev)가 오른다. 보낸 번호(sentRev)는 지킨다. */
export function saveSession(record) {
  const all = loadSessions();
  const before = all.find((x) => x.seed === record.seed);
  const next = { ...record, rev: (before?.rev ?? 0) + 1, sentRev: before?.sentRev ?? 0 };
  writeSessions([...all.filter((x) => x.seed !== record.seed), next]);
  return next;
}

/** 이 판의 이 번호까지 보냈다고 적는다 */
export function markSent(seed, rev) {
  const all = loadSessions();
  const s = all.find((x) => x.seed === seed);
  if (!s) return;
  // 전송 기능 전에 저장된 판에는 rev가 없다. 그런 판은 1번으로 본다(없으면 보낸 뒤에도 늘 "안 보냄"으로 남아 되풀이해 올라갔다).
  s.rev ??= 1;
  s.sentRev = Math.max(Number(s.sentRev) || 0, Number(rev) || 1);
  writeSessions(all);
}

/** 아직 보내지 않은 판(문항이 하나라도 있는 것) */
export function unsentSessions() {
  return loadSessions().filter((x) => (x.log?.length ?? 0) > 0 && (Number(x.rev) || 1) > (Number(x.sentRev) || 0));
}

export function loadPrefs() {
  try {
    return { sound: true, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') };
  } catch {
    return { sound: true };
  }
}

export function savePrefs(p) {
  try {
    localStorage.setItem(PREFS, JSON.stringify(p));
  } catch {
    // 무시
  }
}
