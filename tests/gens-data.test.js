// 셋째 줄기(4학년까지의 자료와 규칙) 문항 틀의 시험(2026-12-02).
// 틀마다 맞는 응답이 맞고, 틀린 생각이 낳는 응답에 그 표시가 붙는지, 그림 데이터가 문항과 맞는지 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CALC, DATA_GENS, GROW } from '../src/core/gens-data.js';
import { GENS, gradeItem, makeItem } from '../src/core/items.js';
import { createRng } from '../src/core/rng.js';

const SEEDS = 300;
const NAMES = Object.keys(DATA_GENS);
const each = (gen, f) => {
  for (let s = 0; s < SEEDS; s++) f(makeItem(gen, createRng(s * 7919 + 3), `d${s}`).params, s);
};
const grade = (gen, p, r) => gradeItem({ gen, params: p }, r);
const T = JSON.parse(readFileSync(new URL('../src/content/explore.json', import.meta.url), 'utf8'));

test('자료·규칙 틀은 GENS에 있고 unit이 없으며 화면 글이 다 있다', () => {
  assert.equal(NAMES.length, 26);
  for (const g of NAMES) {
    assert.ok(GENS[g], g);
    assert.equal(GENS[g].unit, null, g);
    const G = T.gens[g];
    assert.ok(G?.prompt, `글 없음 ${g}`);
    each(g, (p) => {
      if (p.variant != null && G.variants) assert.ok(G.variants[p.variant], `${g} 말 ${p.variant}`);
      if (GENS[g].view === 'twotier') {
        for (const k of p.answers) assert.ok(G.answers?.[k], `${g} 답 ${k}`);
        for (const k of p.reasons) assert.ok(G.reasons?.[k], `${g} 까닭 ${k}`);
      }
      if (GENS[g].view === 'figtext') for (const o of p.options) assert.ok(G.options?.[o.key], `${g} 보기 ${o.key}`);
    });
  }
});

test('맞는 응답은 맞고 표시가 없으며, 틀린 생각의 응답은 틀리고 그 표시가 붙는다', () => {
  for (const g of NAMES) {
    each(g, (p, s) => {
      const r = grade(g, p, DATA_GENS[g].right(p));
      assert.equal(r.correct, true, `${g} 시드 ${s}`);
      assert.deepEqual(r.tags, [], `${g} 시드 ${s}`);
      for (const w of DATA_GENS[g].wrongs(p)) {
        const q = grade(g, p, w.r);
        assert.equal(q.correct, false, `${g} ${JSON.stringify(w)}`);
        for (const tag of w.tags) assert.ok(q.tags.includes(tag), `${g} ${tag} 시드 ${s}`);
      }
    });
  }
});

test('빈 응답·엉뚱한 응답에도 채점이 깨지지 않는다', () => {
  for (const g of NAMES) {
    each(g, (p) => {
      for (const r of [null, {}, { x: null }, { choice: 99 }, { answer: 9, reason: 9 }]) {
        const q = grade(g, p, r);
        assert.equal(q.correct, false, g);
        assert.ok(Array.isArray(q.tags));
      }
    });
  }
});

const barOK = (f) => {
  assert.equal(f.kind, 'bargraph');
  assert.equal(f.cats.length, f.vals.length);
  for (const v of f.vals) {
    assert.equal(v % f.step, 0, '막대는 눈금 위에서 끝난다');
    assert.ok(v > (f.base ?? 0) && v <= f.max, `막대 ${v} 눈금 ${f.max}`);
  }
  assert.equal((f.max - (f.base ?? 0)) % (f.step * f.labelEvery), 0, '맨 위 눈금에 이름이 있다');
};

test('막대그래프: 묻는 막대는 이름 없는 눈금 위, 찢어진 막대는 합계로 하나로 정해진다', () => {
  each('bar-read-scale', (p) => {
    barOK(p.figs[0]);
    assert.notEqual((p.v / p.step) % p.figs[0].labelEvery, 0);
    assert.ok(p.step > 1, '한 칸이 1이면 덫이 없다');
  });
  each('bar-diff', (p) => {
    barOK(p.figs[0]);
    assert.ok(p.A > p.B);
  });
  each('bar-torn', (p) => {
    const f = p.figs[0];
    barOK(f);
    assert.equal(f.vals.reduce((a, b) => a + b, 0), p.total);
    assert.equal(f.vals[f.torn], p.v);
  });
  each('bar-from-table', (p) => {
    const keys = p.options.map((o) => o.key).sort();
    assert.deepEqual(keys, ['category-mismatch', 'ok', 'unit-scale-prototype']);
    for (const o of p.options) barOK(o.fig);
    const ok = p.options.find((o) => o.key === 'ok').fig;
    assert.deepEqual(ok.vals, p.given[0].rows[0].slice(1, -1), '맞는 그래프는 표와 같다');
    const sigs = p.options.map((o) => JSON.stringify(o.fig.vals));
    assert.equal(new Set(sigs).size, 3, '세 그래프가 서로 다르다');
  });
});

test('그림그래프: 큰 그림과 작은 그림으로 값이 남김없이 나뉘고, 두 덫 값이 서로 다르다', () => {
  each('picto-read', (p) => {
    const f = p.figs[0];
    for (const v of f.vals) assert.equal(v % f.small, 0);
    assert.equal(p.v, p.t * p.big + p.o * p.small);
    assert.ok(p.o * p.small < p.big, '작은 그림이 큰 그림 하나보다 적다');
    assert.equal(new Set([p.v, p.t + p.o, p.o * p.big + p.t * p.small]).size, 3);
  });
});

test('꺾은선그래프: 사이 값은 눈금 위, 가장 많이 변한 때는 하나이고 가장 높은 때와 다르다', () => {
  each('line-read-mid', (p) => {
    const f = p.figs[0];
    assert.equal(f.vals[2], null);
    assert.equal(p.mid % f.step, 0);
    assert.ok(p.mid > 0 && Math.max(...f.vals.filter((v) => v != null)) <= f.max);
    assert.notEqual(p.before, p.after);
  });
  each('line-max-change', (p) => {
    const v = p.figs[0].vals;
    const d = v.slice(1).map((x, i) => x - v[i]);
    assert.equal(d.filter((x) => x === Math.max(...d)).length, 1);
    assert.equal(p.options.filter((o) => o.ok).length, 1);
    assert.equal(p.options.findIndex((o) => o.ok), d.indexOf(Math.max(...d)));
    assert.equal(v.indexOf(Math.max(...v)), 4, '가장 높은 때는 끝(덫)');
  });
  each('why-wave', (p) => {
    const [a, b] = p.figs;
    assert.deepEqual(a.vals, b.vals, '같은 자료');
    const wave = p.figs.find((f) => f.base > 0);
    assert.equal(wave.title, p.waveName);
    for (const v of wave.vals) assert.ok(v > wave.base && v <= wave.max);
  });
  each('why-scale-compare', (p) => {
    const [a, b] = p.figs;
    assert.ok(p.B > p.A, '나 반이 실제로 많다');
    assert.ok(p.B / b.step < p.A / a.step, '그런데 막대는 가 반이 길다');
  });
});

test('규칙: 수 배열표·자라는 배열·계산식 배열의 답이 규칙과 맞다', () => {
  each('numtable-hole', (p) => {
    const rows = p.figs[0].rows;
    assert.equal(rows[p.hi][p.hj], '?');
    assert.equal(rows[0][1] - rows[0][0], p.a);
    assert.equal(rows[1][0] - rows[0][0], p.b);
    assert.notEqual(p.a, p.b);
    assert.equal(rows[p.hi][0] + p.hj * p.a, p.x);
  });
  each('grow-count', (p) => {
    const G = GROW[p.shape];
    p.figs[0].stages.forEach((rows, i) => assert.equal(rows.join('').split('').filter((c) => c === '1').length, G.count(i + 1)));
    assert.ok(p.k >= 6);
    assert.notEqual(p.x, p.next);
  });
  each('calc-rows-next', (p) => {
    const F = CALC[p.fam];
    // 보이는 줄의 식이 실제로 그 값이다(× 와 + 만 쓴다)
    for (const line of p.figs[0].lines.slice(0, 4)) {
      const [lhs, rhs] = line.split(' = ');
      const val = Function(`return ${lhs.replace(/×/g, '*')}`)();
      assert.equal(val, Number(rhs), line);
    }
    assert.equal(Function(`return ${F.line(p.k, p.s).replace(/×/g, '*')}`)(), p.x);
  });
  each('why-calc-rows', (p) => {
    const sums = p.figs[0].lines.map((l) => Number(l.split(' = ')[1]));
    const d = sums[1] - sums[0];
    assert.equal(d, p.variant === 'both' ? 20 : 0);
    assert.equal(sums[2] - sums[1], d);
  });
});

test('등호: □의 값이 양쪽을 같게 하고, 친구의 식은 정말 맞거나 틀리다', () => {
  each('equal-missing', (p) => {
    const lhs = p.form === 'sub' ? p.a - p.b : p.a + p.b;
    const rhs = p.form === 'sub' ? p.x - p.c : p.x + p.c;
    assert.equal(lhs, rhs);
    assert.ok(p.x > 0);
  });
  each('why-equal-sign', (p) => {
    const [l, r] = p.eq.split(' = ').map((side) => Function(`return ${side}`)());
    assert.equal(l === r, p.variant !== 'running', p.eq);
  });
});

test('반복 규칙: 보기는 서로 다르고 맞는 것은 하나, 그 자리의 모양이다', () => {
  each('repeat-pos', (p) => {
    assert.equal(new Set(p.options.map((o) => o.key)).size, p.options.length);
    assert.ok(p.options.length >= 3);
    assert.equal(p.options.filter((o) => o.ok).length, 1);
    const seq = p.figs[0].seq;
    const unit = seq.slice(0, p.unitLen);
    assert.equal(p.options.find((o) => o.ok).key, unit[(p.n - 1) % p.unitLen]);
  });
});

test('그리기: 표와 정답이 같고, 막대·점은 눈금선 위, 그림은 큰 그림을 가장 많이 쓴 꼴이다', () => {
  for (const g of ['bar-draw', 'line-plot']) {
    each(g, (p) => {
      assert.deepEqual(p.given[0].rows[0].slice(1), p.vals, '표와 정답');
      for (const v of p.vals) {
        assert.equal(v % p.step, 0, '눈금선 위');
        assert.ok(v > 0 && v <= p.max);
      }
      assert.equal(p.max % (p.step * p.labelEvery), 0, '맨 위 눈금에 이름');
      assert.ok(p.step > 1, '한 칸이 1이면 덫이 없다');
      // 하나만 틀리게 그리면 틀림, 표시는 없다
      const one = [...p.vals];
      one[0] = one[0] + p.step <= p.max ? one[0] + p.step : one[0] - p.step;
      assert.deepEqual(grade(g, p, { vals: one }), { correct: false, tags: [] });
      assert.equal(grade(g, p, { vals: p.vals.map(() => null) }).correct, false, '덜 그림');
    });
  }
  each('picto-make', (p) => {
    assert.deepEqual(p.given[0].rows[0].slice(1), p.vals);
    p.counts.forEach(([b, sm], i) => {
      assert.equal(b * p.big + sm * p.small, p.vals[i]);
      assert.ok(sm * p.small < p.big, '작은 그림이 큰 그림 하나 몫보다 적다');
    });
  });
});
