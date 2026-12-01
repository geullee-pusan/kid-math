// 문제은행 읽기와 담아 두기. 문항 글은 앱 코드에 없다. 부모용 화면에 저장된 기록 보내기 설정(저장소·인증키)으로
// 비공개 저장소의 bank/*.json을 GitHub contents API(GET)로 읽어 이 기기의 IndexedDB에 담아 둔다(localStorage는 작다).
// 그림은 앱에서 낼 수 있는 문항의 것만 받아 data URL로 담아 둔다(오프라인에서도 낼 수 있게. 못 받은 그림의 문항은 내지 않는다).
// 설정이 없거나 인터넷이 없으면 문제은행 없이 그대로 돈다. 인증키는 화면·기록·콘솔에 남기지 않는다.
// 개발 서버에서만: 주소에 ?bank=local을 붙이면 C:\Math\data\bank를 vite 개발 서버(/__bank/)로 읽는다(빌드에는 없다).
import { makeBank } from '../core/bank.js';
import { load, save } from './storage.js';

const DB = 'mathmap-bank';
const STORE = 'kv';
const META = 'bankMeta';
const API = 'https://api.github.com';
/** 담아 두는 칸(풀이·근거 문장·사진 이름은 담지 않는다) */
const KEEP = ['id', 'stage', 'unit', 'text', 'figure', 'answerKind', 'answer', 'depth', 'piece', 'pieceFace', 'habits'];
/** 이만큼 지나면 앱을 열 때 다시 읽는다 */
const STALE_MS = 6 * 3600 * 1000;

let localMode = false;

function openDb() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error('IndexedDB 없음'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idb(mode, fn) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
const idbGet = (key) => idb('readonly', (s) => s.get(key));
const idbSet = (key, value) => idb('readwrite', (s) => s.put(value, key));

/** 마지막으로 읽은 결과 { count, servable, books, at, figures } (부모용 화면이 보인다). 없으면 null */
export function bankMeta() {
  return load(META, null);
}

function slim(file) {
  return {
    book: { id: file.book.id, title: file.book.title ?? '', current: file.book.current === true },
    items: file.items.map((it) => ({
      ...Object.fromEntries(KEEP.map((k) => [k, it[k] ?? null])),
      first: it.first ? { result: it.first.result ?? null, date: it.first.date ?? null } : null,
    })),
  };
}

/** 이 기기에 담아 둔 문제은행(없으면 null) */
export async function loadStoredBank() {
  try {
    const files = await idbGet('files');
    if (!Array.isArray(files) || !files.length) return null;
    const figures = new Set((await idbGet('figureList')) ?? []);
    return makeBank(files, { figures, loadedAt: bankMeta()?.at ?? null });
  } catch {
    return null;
  }
}

/** 개발 서버에서만: 로컬 data/bank를 읽는다(담아 두지 않는다) */
export async function loadLocalBank() {
  if (!import.meta.env?.DEV) return null;
  try {
    const index = await (await fetch('/__bank/index.json', { cache: 'no-store' })).json();
    const files = await Promise.all(index.files.map(async (f) => slim(await (await fetch(`/__bank/${f}`, { cache: 'no-store' })).json())));
    localMode = true;
    return makeBank(files, { loadedAt: new Date().toISOString() });
  } catch {
    return null;
  }
}

function contents(settings, path, accept) {
  return fetch(`${API}/repos/${settings.repo}/contents/${path}`, {
    headers: { Authorization: `Bearer ${settings.token}`, Accept: accept },
    cache: 'no-store',
  });
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function fetchFigure(settings, path) {
  try {
    const res = await contents(settings, `bank/${path}`, 'application/vnd.github.raw+json');
    if (!res.ok) return null;
    const blob = await res.blob();
    const typed = blob.type.startsWith('image/') ? blob : new Blob([blob], { type: path.endsWith('.png') ? 'image/png' : 'image/jpeg' });
    return await blobToDataURL(typed);
  } catch {
    return null;
  }
}

/**
 * 비공개 저장소에서 문제은행을 다시 읽어 담아 둔다.
 * 돌려주는 것: { ok, reason: 'nosync'|'offline'|'http'|'network'|'empty', status, count, servable, at }
 */
export async function refreshBank(settings) {
  const s = { repo: String(settings?.repo ?? '').trim(), token: String(settings?.token ?? '').trim() };
  if (!/^[\w.-]+\/[\w.-]+$/.test(s.repo) || !s.token) return { ok: false, reason: 'nosync', status: 0 };
  if (globalThis.navigator && navigator.onLine === false) return { ok: false, reason: 'offline', status: 0 };
  try {
    const list = await contents(s, 'bank', 'application/vnd.github+json');
    if (!list.ok) return { ok: false, reason: 'http', status: list.status };
    const entries = (await list.json()).filter((x) => x?.type === 'file' && /\.json$/i.test(x.name));
    const files = [];
    for (const e of entries) {
      const res = await contents(s, `bank/${e.name}`, 'application/vnd.github.raw+json');
      if (!res.ok) return { ok: false, reason: 'http', status: res.status };
      const j = await res.json();
      if (j?.book?.id && Array.isArray(j.items)) files.push(slim(j));
    }
    if (!files.length) return { ok: false, reason: 'empty', status: 0 };
    // 앱에서 낼 수 있는 문항(지도 조각이 있는 것) 가운데 그림이 필요한 것만 받아 둔다
    const probe = makeBank(files);
    const need = [...new Set(probe.items.filter((it) => it.servable && it.piece && it.figure).map((it) => it.figure))];
    const have = new Set((await idbGet('figureList').catch(() => null)) ?? []);
    for (const f of need) {
      if (have.has(f)) continue;
      const url = await fetchFigure(s, f);
      if (url) {
        await idbSet(`fig:${f}`, url);
        have.add(f);
      }
    }
    await idbSet('files', files);
    await idbSet('figureList', [...have]);
    const bank = makeBank(files, { figures: have });
    const meta = { count: bank.count, servable: bank.servable, books: files.map((f) => f.book.id), at: new Date().toISOString(), figures: have.size };
    save(META, meta);
    return { ok: true, status: 200, ...meta };
  } catch {
    return { ok: false, reason: 'network', status: 0 };
  }
}

/** 오래됐으면(또는 한 번도 안 읽었으면) 다시 읽을 때인가 */
export function bankStale() {
  const at = Date.parse(bankMeta()?.at ?? '');
  return !Number.isFinite(at) || Date.now() - at > STALE_MS;
}

/** 문항 그림의 data URL(담아 둔 것, 개발 서버의 로컬 파일). 없으면 null */
export async function figureURL(path) {
  if (!path) return null;
  if (localMode && import.meta.env?.DEV) {
    try {
      return await blobToDataURL(await (await fetch(`/__bank/${path}`)).blob());
    } catch {
      return null;
    }
  }
  try {
    return (await idbGet(`fig:${path}`)) ?? null;
  } catch {
    return null;
  }
}
