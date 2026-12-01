// 기록 저장. 이 기기의 브라우저 안(localStorage)에만 둔다. 밖으로 보내지 않는다(시제품).
// 저장이 막힌 브라우저(사생활 보호 창 등)에서도 판은 그대로 돌아간다.
const KEY = 'mathmap.v1.sessions';
const PREFS = 'mathmap.v1.prefs';

export function loadSessions() {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}

/** 판 하나를 저장한다(같은 시드면 덮어쓴다) */
export function saveSession(record) {
  try {
    const all = loadSessions().filter((x) => x.seed !== record.seed);
    all.push(record);
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // 저장하지 못해도 판은 이어 간다.
  }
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
