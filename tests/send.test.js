import assert from 'node:assert/strict';
import { test } from 'node:test';

// 브라우저 저장소와 GitHub를 흉내 낸다
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const puts = [];
let fail = false;
globalThis.fetch = async (url, opts) => {
  puts.push({ url, body: JSON.parse(opts.body) });
  return fail ? { ok: false, status: 401, json: async () => ({ message: 'Bad credentials' }) } : { ok: true, status: 201 };
};

const { saveSession, loadSessions } = await import('../src/ui/storage.js');
const { saveSync } = await import('../src/ui/sync.js');
const { flush, counts } = await import('../src/ui/send.js');

test('설정이 없으면 보내지 않는다', async () => {
  saveSession({ seed: 1, startedAt: '2026-12-01T08:44:26Z', log: [{ i: 0 }] });
  assert.deepEqual(await flush(), { ok: false, sent: 0, skipped: true });
  assert.equal(puts.length, 0);
});

test('설정하면 쌓인 판을 보내고, 빈 판은 보내지 않으며, 다시 보내지 않는다', async () => {
  saveSession({ seed: 2, startedAt: '2026-12-01T08:47:34Z', log: [] });
  saveSync({ repo: 'geullee-pusan/kid-math-data', token: 'test-token' });
  const r = await flush('v1');
  assert.equal(r.ok, true);
  assert.equal(r.sent, 1);
  assert.match(puts[0].url, /^https:\/\/api\.github\.com\/repos\/geullee-pusan\/kid-math-data\/contents\/logs\/2026-12\//);
  const sent = JSON.parse(Buffer.from(puts[0].body.content, 'base64').toString('utf8'));
  assert.equal(sent.seed, 1);
  assert.equal(sent.app, 'v1');
  assert.equal(sent.sentRev, undefined);
  assert.equal((await flush()).sent, 0);
  assert.deepEqual(counts(), { all: 1, unsent: 0 });
});

test('같은 판이 고쳐지면 한 번 더 보내고, 실패하면 남겨 둔다', async () => {
  saveSession({ seed: 1, startedAt: '2026-12-01T08:44:26Z', endedAt: '2026-12-01T08:50:00Z', log: [{ i: 0 }, { i: 1 }] });
  fail = true;
  const r = await flush();
  assert.equal(r.ok, false);
  assert.equal(r.status, 401);
  assert.equal(counts().unsent, 1);
  fail = false;
  assert.equal((await flush()).sent, 1);
  assert.equal(loadSessions().find((x) => x.seed === 1).sentRev, 2);
});
