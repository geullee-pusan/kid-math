// 도형·측정 줄기 문항 틀의 시험(2026-12-03).
// 채점(맞는 답, 틀린 생각의 표시)과 함께, 그림이 문항과 맞는지 좌표로 확인한다:
// 적힌 각도·직각 표시·?(정답)가 실제 각과 같고, 같은 길이 표시는 길이가 같고, 평행 표시는 정말 평행하다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GEO_GENS, QUAD_NAMES } from '../src/core/gens-geo.js';
import { GENS, gradeItem, makeItem } from '../src/core/items.js';
import { createRng } from '../src/core/rng.js';

const SEEDS = 300;
const NAMES = Object.keys(GEO_GENS);
const each = (gen, f) => {
  for (let s = 0; s < SEEDS; s++) f(makeItem(gen, createRng(s * 6151 + 11), `g${s}`).params, s);
};
const grade = (gen, p, r) => gradeItem({ gen, params: p }, r);
const T = JSON.parse(readFileSync(new URL('../src/content/explore.json', import.meta.url), 'utf8'));
const MAP = JSON.parse(readFileSync(new URL('../src/content/map.json', import.meta.url), 'utf8'));

test('도형 틀은 GENS에 있고, 화면 글과 지도 대응이 다 있다', () => {
  assert.equal(NAMES.length, 39);
  for (const g of NAMES) {
    assert.ok(GENS[g], g);
    assert.equal(GENS[g].unit, null);
    const G = T.gens[g];
    assert.ok(G?.prompt, `글 없음 ${g}`);
    assert.ok(MAP.gens[g]?.piece, `지도 대응 없음 ${g}`);
    assert.ok(MAP.pieces.some((x) => x.id === MAP.gens[g].piece), `${g}의 조각이 지도에 없다`);
    each(g, (p) => {
      if (p.variant != null && G.variants) assert.ok(G.variants[p.variant], `${g} 말 ${p.variant}`);
      if (GENS[g].view === 'twotier') {
        for (const k of p.answers) assert.ok(G.answers?.[k], `${g} 답 ${k}`);
        for (const k of p.reasons) assert.ok(G.reasons?.[k], `${g} 까닭 ${k}`);
      }
      if (['figtext', 'figmulti'].includes(GENS[g].view)) for (const o of p.options) assert.ok(G.options?.[o.key], `${g} 보기 ${o.key}`);
    });
  }
});

test('맞는 응답은 맞고, 틀린 생각의 응답에는 그 표시가 붙고, 엉뚱한 응답에도 깨지지 않는다', () => {
  for (const g of NAMES) {
    each(g, (p, s) => {
      const r = grade(g, p, GEO_GENS[g].right(p));
      assert.equal(r.correct, true, `${g} 시드 ${s}`);
      assert.deepEqual(r.tags, [], `${g} 시드 ${s}`);
      for (const w of GEO_GENS[g].wrongs(p)) {
        const q = grade(g, p, w.r);
        assert.equal(q.correct, false, `${g} ${JSON.stringify(w)}`);
        for (const tag of w.tags) assert.ok(q.tags.includes(tag), `${g} ${tag} 시드 ${s}`);
      }
      for (const junk of [null, {}, { x: null }, { choice: 99 }, { picked: [] }, { answer: 9, reason: 9 }]) assert.equal(grade(g, p, junk).correct, false, g);
    });
  }
});

// ---- 그림의 기하 ----
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (v) => Math.hypot(v[0], v[1]);
function angleBetween(V, A, B) {
  const u = sub(A, V);
  const w = sub(B, V);
  const c = (u[0] * w[0] + u[1] * w[1]) / (len(u) * len(w));
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}
const cross = (u, w) => u[0] * w[1] - u[1] * w[0];

/** 그림 하나의 표시가 좌표와 맞는지. answer: '?'가 나타내는 값 */
function checkShape(fig, answer, where) {
  const n = fig.pts.length;
  for (const a of fig.angles ?? []) {
    const V = a.v ?? fig.pts[a.at];
    const A = a.from ?? fig.pts[(a.at - 1 + n) % n];
    const B = a.to ?? fig.pts[(a.at + 1) % n];
    const deg = angleBetween(V, A, B);
    if (a.right) assert.ok(Math.abs(deg - 90) < 0.6, `${where} 직각 표시가 ${deg.toFixed(1)}°`);
    if (a.text === '?') assert.ok(Math.abs(deg - answer) < 0.6, `${where} ?는 ${answer}인데 그림은 ${deg.toFixed(1)}°`);
    else if (a.text) assert.ok(Math.abs(deg - Number(a.text.replace('°', ''))) < 0.6, `${where} ${a.text}인데 그림은 ${deg.toFixed(1)}°`);
  }
  const edge = ([i, j]) => sub(fig.pts[j], fig.pts[i]);
  const groups = (list) => {
    const g = {};
    for (const x of list ?? []) (g[x[2]] ??= []).push(x);
    return Object.values(g);
  };
  for (const grp of groups(fig.ticks)) {
    const ls = grp.map((x) => len(edge(x)));
    assert.ok(Math.max(...ls) - Math.min(...ls) < 0.02, `${where} 같은 길이 표시인데 ${ls.map((l) => l.toFixed(2))}`);
  }
  for (const grp of groups(fig.par)) {
    for (const x of grp) assert.ok(Math.abs(cross(edge(grp[0]), edge(x))) / (len(edge(grp[0])) * len(edge(x))) < 0.005, `${where} 평행 표시인데 평행이 아니다`);
  }
}

test('그림의 각도·직각·같은 길이·평행 표시가 좌표와 맞고, ?는 정답 각이다', () => {
  for (const g of NAMES) {
    each(g, (p, s) => {
      const figs = [...(p.figs ?? []), ...(p.fig ? [p.fig] : [])].filter((f) => f.kind === 'shape');
      for (const f of figs) checkShape(f, p.x, `${g} 시드 ${s}`);
    });
  }
});

test('삼각형의 종류·각의 합·사각형 이름이 그림과 맞다', () => {
  each('tri-kind-angles', (p) => {
    assert.equal(p.ang.reduce((a, b) => a + b, 0), 180);
    assert.equal(p.options.filter((o) => o.ok).length, 1);
    const want = p.ang.includes(90) ? 'right' : p.ang.some((x) => x > 90) ? 'obtuse' : 'acute';
    assert.equal(p.kind, want);
  });
  each('tri-kind-two', (p) => {
    const want = p.c === 90 ? 'right' : p.c > 90 ? 'obtuse' : 'acute';
    assert.equal(p.kind, want);
    assert.ok(p.a < 90 && p.b < 90, '주어진 두 각은 늘 예각(나머지를 구해야 한다)');
  });
  each('quad-fourth', (p) => assert.equal(p.a.reduce((a, b) => a + b, 0) + p.x, 360));
  each('quad-names', (p) => {
    const ok = p.options.filter((o) => o.ok).map((o) => o.key).sort();
    assert.deepEqual(ok, [...QUAD_NAMES[p.kind]].sort());
    assert.ok(ok.includes('trapezoid'), '평행한 변이 있는 사각형은 모두 사다리꼴(2022 교과서 정의)');
  });
  each('parallel-distance', (p) => {
    assert.equal(p.options.filter((o) => o.ok).length, 1);
    const segs = p.figs[0].segs.slice(2);
    const i = p.options.findIndex((o) => o.ok);
    assert.equal(segs[i].a[0], segs[i].b[0], '수선은 세로');
  });
  each('iso-perimeter', (p) => {
    assert.equal(2 * p.a + p.x, p.P);
    assert.ok(p.x < 2 * p.a, '삼각형이 된다');
  });
  each('protractor-read', (p) => assert.ok(p.a % 5 === 0 && p.a !== 90 && p.a > 0 && p.a < 180));
  each('regular-angle', (p) => assert.ok(Number.isInteger(p.x)));
});

test('끌어 대는 각도기: 각이 판 안에 들어가고, 맞춤 오차를 바르게 재며, 맞추지 않고 틀리면 표시', async () => {
  const { BOARD, rotError } = await import('../src/ui/protractor-board.js');
  each('protractor-measure', (p) => {
    for (const d of [p.r0, p.r0 + p.a]) {
      const x = p.vx + BOARD.arm * Math.cos((d * Math.PI) / 180);
      const y = p.vy - BOARD.arm * Math.sin((d * Math.PI) / 180);
      assert.ok(x > 0 && x < BOARD.W && y > 0 && y < BOARD.H, '변이 판 밖으로 나간다');
    }
    assert.equal(p.a % 5, 0);
    // 0° 선을 어느 변에 맞추든, 양쪽 끝 어느 쪽이든 오차 0
    for (const rot of [p.r0, p.r0 + 180, p.r0 + p.a, p.r0 + p.a + 180]) assert.equal(rotError(rot, [p.r0, p.r0 + p.a]), 0);
    assert.equal(rotError(p.r0 + 7, [p.r0, p.r0 + p.a]) <= 7, true);
    // 맞췄는데 다른 눈금: wrong-scale만. 맞추지 않고 틀림: ruler-zero-point
    assert.deepEqual(grade('protractor-measure', p, { x: 180 - p.a, center: 0, rotErr: 1 }).tags, ['protractor-wrong-scale']);
    assert.deepEqual(grade('protractor-measure', p, { x: p.a + 5, center: 60, rotErr: 0 }).tags, ['ruler-zero-point']);
    // 맞추지 않았어도 바른 수를 적으면 맞음(어림이나 다른 방법으로 잴 수도 있다)
    assert.equal(grade('protractor-measure', p, { x: p.a, center: 80, rotErr: 30 }).correct, true);
  });
});

test('변의 길이를 견주는 각 문항은 두 각을 한 그림에(같은 비율로) 그린다', () => {
  for (const g of ['why-angle-arm', 'why-angle-same']) {
    each(g, (p) => {
      assert.equal(p.figs.length, 1, `${g}: 그림을 따로 그리면 각자 줄어 변의 길이 차가 사라진다`);
      const [f] = p.figs;
      const lens = f.segs.map((s) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]));
      assert.ok(Math.max(...lens) / Math.min(...lens) > 2, `${g}: 긴 변과 짧은 변의 차가 보여야 한다`);
    });
  }
});
