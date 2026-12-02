// 2026-12-02 더한 문항 틀(소수, 분수의 뜻 아래 칸, 5-1 통분·어림, 버릇의 덫)의 시험.
// 틀마다 대표 덫(tags) 하나 이상, 답이 하나로 정해지는지, 보기가 겹치지 않는지 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { frac, mixed, sub } from '../src/core/frac.js';
import { DECIMAL_GENS, decText, readDec } from '../src/core/gens-decimal.js';
import { HABIT_GENS } from '../src/core/gens-habit.js';
import { EQUAL_FIGS, MEANING_GENS } from '../src/core/gens-meaning.js';
import { CHECK_GENS, areaOf } from '../src/core/gens-check.js';
import { GENS, gradeItem, makeItem } from '../src/core/items.js';
import { createRng } from '../src/core/rng.js';
import { same } from '../src/core/gen-util.js';

const SEEDS = 300;
const NEW = [...Object.keys(DECIMAL_GENS), ...Object.keys(MEANING_GENS), ...Object.keys(HABIT_GENS), ...Object.keys(CHECK_GENS)];
const each = (gen, f) => {
  for (let s = 0; s < SEEDS; s++) f(makeItem(gen, createRng(s * 104729 + 17), `n${s}`).params, s);
};
const tagsOf = (gen, p, r) => gradeItem({ gen, params: p }, r);
const idx = (n) => [...Array(n).keys()];

test('소수 글자 읽기: 천분의 몇 정수로, 끝의 0은 값이 같고, 잘못된 꼴은 null', () => {
  assert.equal(readDec('0.35'), 350);
  assert.equal(readDec('0.350'), 350);
  assert.equal(readDec('.5'), 500);
  assert.equal(readDec('12'), 12000);
  assert.equal(readDec('2.074'), 2074);
  assert.equal(readDec('0.0010'), 1);
  assert.ok(Number.isNaN(readDec('0.0005')));
  for (const bad of ['', '1.2.3', 'a', '1.', '-1', null, undefined]) assert.equal(readDec(bad), null, String(bad));
  for (const m of [1, 7, 70, 350, 1000, 2074, 99900]) assert.equal(readDec(decText(m)), m);
  assert.equal(decText(4000), '4');
  assert.equal(decText(70), '0.07');
});

test('새 틀은 모두 GENS에 있고 unit이 없다(옛 단위 표를 건드리지 않는다)', () => {
  assert.equal(NEW.length, 49);
  for (const g of NEW) {
    assert.ok(GENS[g], g);
    assert.equal(GENS[g].unit, null, g);
  }
});

test('화면 글과 지도 대응: 새 틀마다 explore.json의 글과 gen_mapping이 있다', () => {
  const T = JSON.parse(readFileSync(new URL('../src/content/explore.json', import.meta.url), 'utf8'));
  const map = JSON.parse(readFileSync(new URL('../src/content/map.json', import.meta.url), 'utf8'));
  for (const g of NEW) {
    assert.ok(T.gens[g]?.prompt, `글 없음 ${g}`);
    assert.ok(map.gens[g], `지도 대응 없음 ${g}`);
  }
  for (const g of Object.keys(GENS)) if (g !== 'pairsum') assert.ok(T.gens[g], g);
  // 두 단 문항의 보기 글이 모두 있다
  for (const g of NEW.filter((x) => GENS[x].view === 'twotier')) {
    const p = makeItem(g, createRng(1), 'x').params;
    for (const k of p.answers) assert.ok(T.gens[g].answers?.[k], `${g} 답 ${k}`);
    for (const k of p.reasons) assert.ok(T.gens[g].reasons?.[k], `${g} 까닭 ${k}`);
  }
  // 조건 글
  for (const k of ['improper', 'proper', 'diff', 'sum', 'rule']) assert.ok(T.gens['cond-frac'].conds[k], k);
});

// ---- 소수 ----
test('dm-tenths: 0.4를 1/4로, 1.3을 1/3으로, 1.3을 0.3에 놓기', () => {
  each('dec-tenths-frac', (p) => {
    const w = Math.floor(p.k / 10);
    const t = p.k % 10;
    if (w === 0) assert.ok(tagsOf('dec-tenths-frac', p, { w: 0, n: 1, d: t }).tags.includes('reciprocal-decimal'));
    else assert.ok(tagsOf('dec-tenths-frac', p, { w: 0, n: w, d: t }).tags.includes('decimal-digits-to-fraction'));
    assert.equal(tagsOf('dec-tenths-frac', p, { w: 0, n: 2 * p.k, d: 20 }).correct, true, '크기가 같은 분수도 받는다');
  });
  each('dec-nl-tenths', (p) => {
    if (p.k > 10) assert.ok(tagsOf('dec-nl-tenths', p, { tick: p.k - 10 }).tags.includes('ignore-whole'));
    assert.ok(p.k > 0 && p.k < 20 && p.k !== 10);
  });
  each('dec-frac-tenths', (p) => {
    const g = tagsOf('dec-frac-tenths', p, { text: decText(p.k * 10) });
    assert.ok(g.tags.includes(p.k < 10 ? 'fraction-to-decimal-zero-count' : 'digits-after-point'));
  });
  each('why-tenths', (p) => {
    const g = tagsOf('why-tenths', p, { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('pseudo') });
    assert.ok(g.tags.includes('reciprocal-decimal') && g.tags.includes('pseudo'));
    const c = tagsOf('why-tenths', p, { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('ok') });
    assert.equal(c.weak, true, '답은 틀리고 까닭은 맞으면 약한 증거');
  });
});

test('dm-place: 중간 0을 지움, 0 개수 어긋남, 자리 이름 거울, 격자의 0.07을 70칸', () => {
  let inner = 0;
  each('dec-place-in', (p) => {
    assert.ok(tagsOf('dec-place-in', p, { text: decText(p.m * 10) }).tags.includes('fraction-to-decimal-zero-count'));
    const t = decText(p.m);
    const dropped = t.replace(/\.0+(?=\d)/, '.');
    if (dropped !== t) {
      inner += 1;
      assert.ok(tagsOf('dec-place-in', p, { text: dropped }).tags.includes('internal-zero-ignored'), t);
    }
  });
  assert.ok(inner > 50, `중간 0이 있는 수가 충분히 나온다 ${inner}`);
  each('dec-digit-value', (p) => {
    assert.ok(tagsOf('dec-digit-value', p, { text: decText(p.m * 10) }).tags.includes('decimal-place-names-mirror'));
    assert.ok(tagsOf('dec-digit-value', p, { text: String(p.g) }).correct === (p.q === 0));
    // 숫자는 수 안에 한 번만 나온다(어느 자리인지 하나로 정해진다)
    assert.equal(p.x.split('').filter((ch) => ch === String(p.g)).length, 1, p.x);
  });
  each('dec-grid-shade', (p) => {
    if (p.kind === 'inner') assert.ok(tagsOf('dec-grid-shade', p, { count: p.c * 10 }).tags.includes('internal-zero-ignored'));
    if (p.kind === 'tenths') assert.ok(tagsOf('dec-grid-shade', p, { count: p.c / 10 }).tags.includes('tenths-as-hundredths'));
    assert.ok(p.c > 0 && p.c < 100);
  });
  each('dec-nl-hundredths', (p) => {
    const want = 10 * p.a + p.b;
    assert.ok(want > p.from && want < p.to, '답이 수직선 안(끝이 아닌 곳)에 있다');
    assert.ok(tagsOf('dec-nl-hundredths', p, { tick: want - 1 }).tags.includes('count-ticks'));
  });
});

test('dm-tenfold: 끝에 0 붙이기, 자리 하나 더 옮기기, 자연수 부분만', () => {
  each('dec-times-in', (p) => {
    assert.ok(tagsOf('dec-times-in', p, { text: `${p.x}0` }).tags.includes('times-ten-append-zero'));
    assert.ok(tagsOf('dec-times-in', p, { text: decText(p.s * (p.k === 10 ? 100 : 10)) }).tags.includes('shift-count'));
    const w = Math.floor(p.s / 1000);
    if (w > 0) assert.ok(tagsOf('dec-times-in', p, { text: decText(w * p.k * 1000 + (p.s % 1000)) }).tags.includes('separate-whole-and-decimal-parts'));
    assert.ok(Number.isInteger(p.m));
  });
  each('dec-part-in', (p) => {
    assert.ok(Number.isInteger(p.m) && p.m > 0, '답은 소수 세 자리 안');
    assert.ok(tagsOf('dec-part-in', p, { text: decText(p.s / (p.k === 10 ? 100 : 10)) }).tags.includes('shift-count'));
    assert.ok(tagsOf('dec-part-in', p, { text: decText(p.s * p.k) }).tags.includes('wrong-direction'));
  });
  each('why-tenfold', (p) => {
    const g = tagsOf('why-tenfold', p, { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('times-ten-append-zero') });
    assert.ok(g.tags.includes('times-ten-append-zero'));
    assert.equal(readDec(p.claim), readDec(p.x), '친구의 답은 값이 그대로인 수');
    assert.equal(readDec(p.ans), p.s * 10);
  });
});

test('dm-compare: 한 늘어놓기 문항이 "자릿수가 많으면 크다"와 "짧으면 크다"를 함께 가른다', () => {
  each('dec-order', (p) => {
    const order = (f) => idx(4).sort((i, j) => f(p.items[i], p.items[j]));
    const longer = tagsOf('dec-order', p, { order: order((u, v) => u.key - v.key) });
    const shorter = tagsOf('dec-order', p, { order: order((u, v) => v.len - u.len || u.m - v.m) });
    assert.deepEqual(longer, { correct: false, tags: ['longer-is-larger'] });
    assert.deepEqual(shorter, { correct: false, tags: ['shorter-is-larger'] });
    assert.equal(new Set(p.items.map((x) => x.text)).size, 4);
    assert.ok(p.items.some((x) => /\.0/.test(x.text)), '중간 0이 있는 수가 하나 있다');
  });
  assert.equal(tagsOf('dec-order', makeItem('dec-order', createRng(1), 'x').params, { order: [0, 1, 2] }).correct, false, '덜 늘어놓으면 틀림');
  each('why-dec-compare', (p) => {
    const g = tagsOf('why-dec-compare', p, { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf(p.trap) });
    assert.ok(g.tags.includes(p.trap));
    assert.ok(readDec(p.P) < readDec(p.Q), '친구가 크다고 한 수가 실제로는 작다');
    assert.notEqual(p.tp, p.tq);
  });
});

test('da-addsub: 오른쪽 끝을 맞춘 답(0.4 + 0.35 → 0.39)', () => {
  each('dec-addsub-in', (p) => {
    assert.ok(tagsOf('dec-addsub-in', p, { text: decText(p.trap) }).tags.includes('add-right-aligned'));
    assert.ok(p.m > 0 && p.trap !== p.m);
    assert.notEqual(p.x.split('.')[1]?.length ?? 0, p.y.split('.')[1]?.length ?? 0, '자릿수가 다르다');
  });
  const fixed = { a: 400, b: 350, x: '0.4', y: '0.35', op: '+', m: 750, trap: 390 };
  assert.ok(tagsOf('dec-addsub-in', fixed, { text: '0.39' }).tags.includes('add-right-aligned'));
  each('dec-grid-add', (p) => {
    assert.ok(tagsOf('dec-grid-add', p, { count: p.trap }).tags.includes('add-right-aligned'));
    assert.ok(p.c < 100 && p.trap !== p.c);
  });
});

// ---- 분수의 뜻 아래 칸 ----
test('fm-equal-parts: 꼴 목록이 맞고, 크기가 다른 조각을 고르면 / 모양이 다른 같은 조각을 빼면 표시', () => {
  for (const [n, lib] of Object.entries(EQUAL_FIGS)) {
    for (const [kind, figs] of Object.entries(lib)) {
      for (const f of figs) {
        const sizes = f.kind === 'grid' ? Object.values([...f.rows.join('')].reduce((o, ch) => ({ ...o, [ch]: (o[ch] ?? 0) + 1 }), {})) : f.angles;
        assert.equal(sizes.length, Number(n), `${n} ${kind} ${JSON.stringify(f)}`);
        const equal = sizes.every((x) => x === sizes[0]);
        assert.equal(equal, kind !== 'unequal', `${n} ${kind} ${JSON.stringify(f)}`);
        if (f.kind === 'circle') assert.equal(f.angles.reduce((a, b) => a + b), 360);
        if (f.kind === 'grid') assert.ok(f.rows.every((r) => r.length === f.rows[0].length));
      }
    }
  }
  each('equal-parts-pick', (p) => {
    assert.equal(p.options.length, 4);
    assert.ok(p.options.some((o) => o.key === 'unequal') && p.options.some((o) => o.key !== 'unequal'));
    const all = tagsOf('equal-parts-pick', p, { picked: idx(4) });
    assert.ok(all.tags.includes('unequal-parts-count') && !all.correct);
    if (p.options.some((o) => o.key === 'diff')) {
      const onlySame = p.options.map((o, i) => (o.key === 'same' ? i : -1)).filter((i) => i >= 0);
      assert.ok(tagsOf('equal-parts-pick', p, { picked: onlySame }).tags.includes('same-shape-required'));
    }
    assert.equal(new Set(p.options.map((o) => JSON.stringify(o.fig))).size, 4, '같은 그림이 두 번 나오지 않는다');
  });
});

test('fm-unit-whole·fm-unit-frac: 전체 고르기와 단위분수 고르기의 보기가 겹치지 않고 덫이 선다', () => {
  each('whole-pick', (p) => {
    assert.equal(new Set(p.options.map((o) => o.len)).size, 4);
    const i = p.options.findIndex((o) => o.key === 'find-whole-from-part');
    assert.deepEqual(tagsOf('whole-pick', p, { choice: i }).tags, ['find-whole-from-part']);
  });
  each('unitfrac-pick', (p) => {
    const counts = p.options.map((o) => (o.fig.parts ?? o.fig.angles).length);
    assert.equal(new Set(counts.filter((c, i) => p.options[i].key !== 'unequal-parts-count')).size, 3);
    assert.ok(tagsOf('unitfrac-pick', p, { choice: p.options.findIndex((o) => o.key === 'unit-fraction-one-piece') }).tags.includes('unit-fraction-one-piece'));
  });
  each('unitfrac-name', (p) => assert.ok(tagsOf('unitfrac-name', p, { w: 0, n: p.n, d: 1 }).tags.includes('num-den-swap')));
  each('unitfrac-partial', (p) => {
    assert.ok(tagsOf('unitfrac-partial', p, { w: 0, n: 1, d: p.k + 1 }).tags.includes('partial-partition-miscount'));
    assert.equal(p.fig.parts.length - 1 - p.fig.hide.length, p.k, '그은 금이 k개');
  });
});

test('fc-unit-frac: 분모가 작은 것부터 늘어놓으면 "분모가 크면 크다"', () => {
  each('unitfrac-order', (p) => {
    const byDen = idx(4).sort((i, j) => p.items[i].d - p.items[j].d);
    assert.deepEqual(tagsOf('unitfrac-order', p, { order: byDen }).tags, ['larger-denominator-larger']);
  });
  each('why-unitfrac', (p) => {
    assert.ok(p.a < p.b);
    const g = tagsOf('why-unitfrac', p, { answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('same-numerator') });
    assert.ok(g.tags.includes('right-answer-wrong-reason'));
  });
});

test('fm-set-fraction: 분자로 나누기, 부분:부분, 한 묶음 개수를 분모로, 분자만큼 색칠', () => {
  each('set-frac-of', (p) => {
    assert.ok(tagsOf('set-frac-of', p, { x: p.k }).tags.includes('fraction-of-divide-by-numerator'));
    assert.ok(p.x !== p.k && p.x !== p.N - p.x, '덫 답이 맞는 답과 겹치지 않는다(b−a=1이면 k와 N−x는 같은 수라 두 표시가 함께 붙는다)');
  });
  each('set-frac-name', (p) => {
    assert.ok(tagsOf('set-frac-name', p, { w: 0, n: p.P, d: p.N - p.P }).tags.includes('part-part-as-fraction'));
    assert.ok(tagsOf('set-frac-name', p, { w: 0, n: p.a, d: p.k }).tags.includes('set-subset-size-as-name'));
    assert.ok(tagsOf('set-frac-name', p, { w: 0, n: p.P, d: p.N }).correct, '약분하지 않은 답도 받는다');
  });
  each('set-frac-dots', (p) => {
    assert.ok(tagsOf('set-frac-dots', p, { count: p.a }).tags.includes('numerator-as-count'));
    assert.ok(p.N <= 24 && p.c !== p.a && p.c !== p.N - p.c);
  });
});

test('fm-part-to-whole: 블록 N개가 1과 몇 분의 몇일 때. 주어진 블록에 분수를 곱하면 덫', () => {
  each('part-whole-blocks', (p) => {
    assert.ok(p.xw >= 1 && p.xn >= 1 && p.xn < p.q, '주어진 양은 대분수');
    assert.equal(p.N * p.q, p.W * p.p);
    assert.ok(tagsOf('part-whole-blocks', p, { x: p.W }).tags.includes('stop-at-whole'));
    if ((p.N * p.r) % p.s === 0) assert.ok(tagsOf('part-whole-blocks', p, { x: (p.N * p.r) / p.s }).tags.includes('find-whole-from-part'));
  });
});

// ---- 5-1 어림·통분 ----
test('fc-cmp-sense: 모자란 조각 수로 같다고 함, 분자만 견줌, 1/2과 같은 것을 고름', () => {
  each('why-cmp-one', (p) => {
    const g = tagsOf('why-cmp-one', p, { answer: p.answers.indexOf('gap'), reason: p.reasons.indexOf('residual-pieces-count') });
    assert.ok(g.tags.includes('residual-pieces-count'));
    assert.ok(p.n < p.m);
  });
  each('why-cmp-half', (p) => {
    assert.ok(2 * p.a < p.b && 2 * p.c > p.d && p.a > p.c, `${p.a}/${p.b} ${p.c}/${p.d}`);
    assert.ok(p.d < p.b && p.d - p.c < p.b - p.a, '틀린 까닭 둘이 맞는 답을 가리킨다(답은 맞고 까닭이 틀린 것을 가른다)');
    assert.ok(tagsOf('why-cmp-half', p, { answer: p.answers.indexOf('gap'), reason: p.reasons.indexOf('ok') }).tags.includes('compare-numerators'));
  });
  each('half-sort', (p) => {
    const vals = p.items.map((x) => x.n / x.d);
    assert.equal(new Set(vals).size, 6, '같은 크기의 분수가 없다');
    assert.equal(p.items.filter((x) => 2 * x.n === x.d).length, 1);
    const half = p.items.findIndex((x) => 2 * x.n === x.d);
    assert.ok(tagsOf('half-sort', p, { picked: [...p.answer, half] }).tags.includes('boundary-in'));
    const byNum = p.items.map((x, i) => (x.n >= 3 ? i : -1)).filter((i) => i >= 0);
    if (byNum.length) assert.equal(tagsOf('half-sort', p, { picked: byNum }).correct, false);
  });
});

test('fc-common-den: 공배수면 어느 공통분모든 받고, 분모만 바꾼 답은 den-only', () => {
  each('common-den-in', (p) => {
    const D = p.b * p.d;
    assert.ok(tagsOf('common-den-in', p, { n1: p.a * p.d, d1: D, n2: p.c * p.b, d2: D }).correct, '분모의 곱');
    assert.ok(tagsOf('common-den-in', p, { n1: p.a, d1: p.L, n2: p.c, d2: p.L }).tags.includes('den-only'));
    assert.ok(tagsOf('common-den-in', p, { n1: p.a, d1: p.b, n2: p.c, d2: p.d }).tags.includes('not-common'));
  });
});

// ---- 버릇의 덫 ----
test('condition: 조건을 모두 만족하는 분수는 하나뿐이고, 하나를 놓친 답은 one-condition-missed', () => {
  each('cond-frac', (p) => {
    const sols = [];
    for (let n = 1; n <= 60; n++) for (let d = 1; d <= 60; d++) if (tagsOf('cond-frac', p, { n, d }).correct) sols.push([n, d]);
    assert.deepEqual(sols, [[p.n, p.d]], JSON.stringify(p.conds));
    const g = tagsOf('cond-frac', p, { n: p.d, d: p.n });
    assert.ok(g.tags.includes('one-condition-missed'), JSON.stringify(p));
    assert.ok(p.conds.length >= 2 && p.conds.length <= 3);
  });
  // 비계를 쓴 기록은 채점을 바꾸지 않는다
  const p = makeItem('cond-frac', createRng(3), 'c').params;
  const a = tagsOf('cond-frac', p, { n: p.n, d: p.d, scaffold: 2, checks: [true, true, true], usedChecks: true });
  const b = tagsOf('cond-frac', p, { n: p.n, d: p.d, scaffold: 0 });
  assert.deepEqual(a, b);
});

test('interval: 양 끝 포함·불포함, 닫힌 둘레, 개수 → 길이에서 하나 어긋남', () => {
  each('iv-both', (p) => assert.ok(tagsOf('iv-both', p, { x: p.L / p.g }).tags.includes('ends-missed')));
  each('iv-none', (p) => assert.ok(tagsOf('iv-none', p, { x: p.L / p.g + 1 }).tags.includes('ends-included')));
  each('iv-loop', (p) => assert.ok(tagsOf('iv-loop', p, { x: p.L / p.g + 1 }).tags.includes('closed-loop-extra')));
  each('iv-length', (p) => {
    const g = tagsOf('iv-length', p, { x: p.N * p.g });
    assert.ok(g.tags.includes('count-as-gaps') && g.tags.includes('interval-off-by-one'));
  });
});

test('den-only: 분모만 통분한 대분수 뺄셈의 답과 단계 칸', () => {
  each('msub-den-steps', (p) => {
    const trap = sub(mixed(p.w1, p.a, p.D), mixed(p.w2, p.c, p.D));
    const r = { w: Math.floor(trap.n / trap.d), n: trap.n % trap.d, d: trap.d };
    assert.ok(tagsOf('msub-den-steps', p, r).tags.includes('den-only'));
    const kb = p.D / p.b;
    const steps = [{ den: kb, num: 1 }, { den: p.D / p.d, num: p.D / p.d }];
    const want = sub(mixed(p.w1, p.a, p.b), mixed(p.w2, p.c, p.d));
    const g = tagsOf('msub-den-steps', p, { w: 0, n: want.n, d: want.d, steps, scaffold: 2 });
    assert.ok(g.correct && g.tags.includes('den-only-step'), '답이 맞아도 단계 칸의 분모만 곱함은 적는다');
    assert.ok(p.a * p.d < p.c * p.b, '받아내림이 있다');
  });
});

// ---- 2026-12-03 둘째 틀: 강의 안 "다른 꼴 확인"이 비던 13칸 ----
test('둘째 틀: 시드 300개에서 맞는 답은 맞고, 대표 틀린 답은 틀리고 그 틀린 생각이 표시된다', async () => {
  const { rightAnswer, wrongAnswer } = await import('./helpers.js');
  const WANT = {
    'dec-bar-read': 'drop-denominator',
    'why-tenths-mixed': 'decimal-digits-to-fraction',
    'why-tenth-part': 'separate-whole-and-decimal-parts',
    'why-dec-zero': 'longer-is-larger',
    'dec-missing-in': 'add-right-aligned',
    'dec-grid-sub': 'add-right-aligned',
    'common-den-pick': 'den-only',
    'why-borrow-friend': 'swap-sub',
    'why-unlike-sub': 'add-denoms',
    'part-whole-find': 'part-as-whole',
    'why-unitfrac-always': 'count-pieces',
  };
  for (const gen of Object.keys(CHECK_GENS)) {
    each(gen, (p, s) => {
      const it = { gen, params: p, view: GENS[gen].view };
      const ok = gradeItem(it, rightAnswer(it));
      assert.ok(ok.correct && ok.tags.length === 0, `${gen} 시드 ${s}: 맞는 답 ${JSON.stringify(ok)}`);
      const bad = gradeItem(it, wrongAnswer(it));
      assert.ok(!bad.correct, `${gen} 시드 ${s}: 틀린 답이 맞음`);
      if (WANT[gen]) assert.ok(bad.tags.includes(WANT[gen]), `${gen} 시드 ${s}: ${bad.tags}`);
    });
  }
});

test('dec-cmp: 길면 크다 / 짧으면 크다 / 끝의 0을 가르고, 끝의 0은 "같다"가 답', () => {
  const seen = new Set();
  each('dec-cmp', (p) => {
    seen.add(p.trap);
    if (p.trap === 'zero') assert.equal(p.lm, p.rm);
    else assert.notEqual(p.lm, p.rm);
    const g = tagsOf('dec-cmp', p, { choice: p.longSide });
    if (p.trap !== 'shorter') assert.ok(!g.correct && g.tags.includes('longer-is-larger'));
    else assert.ok(g.correct);
  });
  assert.equal(seen.size, 3);
});

test('dec-missing-in·dec-grid-sub: 답이 양수이고 끝자리 맞추기 덫과 다르다', () => {
  each('dec-missing-in', (p) => {
    assert.ok(p.m > 0 && p.m !== p.trap);
    assert.equal(p.ym + p.m, p.zm);
  });
  each('dec-grid-sub', (p) => assert.ok(p.c > 0 && p.c < 100 && p.trap !== p.c && p.trap <= 100));
});

test('common-den-pick: 보기 넷이 서로 다르고 맞는 보기만 크기가 같은 공통분모 쌍이다', () => {
  each('common-den-pick', (p) => {
    for (const o of p.options) {
      const keep = same(frac(o.n1, o.d1), frac(p.a, p.b)) && same(frac(o.n2, o.d2), frac(p.c, p.d)) && o.d1 === o.d2;
      assert.equal(keep, o.key === 'ok', `${JSON.stringify(o)}`);
    }
  });
});

test('친구 문항: 친구의 답은 늘 틀리고, 보기 글에 맞는 답이 있다', () => {
  each('why-borrow-friend', (p) => {
    const want = sub(mixed(p.w1, p.a, p.d), mixed(p.w2, p.b, p.d));
    assert.ok(!same(mixed(p.fw, p.fn, p.d), want));
    assert.ok(same(mixed(p.aw, p.an, p.d), want) && p.aw >= 1 && p.an > 0 && p.an < p.d);
  });
  each('why-unlike-sub', (p) => {
    const want = sub(frac(p.a, p.b), frac(p.c, p.d));
    assert.ok(same(frac(p.S, p.L), want) && !same(frac(p.s1, p.d1), want) && p.S > 0);
  });
  each('why-tenth-part', (p) => assert.ok(readDec(p.ans) * 10 === readDec(p.x) && p.claim !== p.ans));
  each('part-whole-find', (p) => assert.ok(p.x * p.a === p.N * p.b && new Set([p.x, p.N, p.a * p.u]).size === 2));
});

test('equal-parts-friend: 크기가 다른 조각이면 "틀렸어요", 모양만 다르면 "맞아요". 맞는 까닭을 바꿔 고르면 표시 없이 틀림', () => {
  const kinds = new Set();
  each('equal-parts-friend', (p) => {
    kinds.add(p.kind);
    assert.ok(EQUAL_FIGS[p.n][p.kind].some((f) => f.rows ? JSON.stringify(f.rows) === JSON.stringify(p.fig.rows) : JSON.stringify(f.angles) === JSON.stringify(p.fig.angles)));
    // 칠한 조각의 넓이: 크기가 다른 그림이면 1/n이 아니고(친구 말이 틀림), 모양만 다른 그림이면 1/n이다
    assert.equal(same(areaOf(p.fig, p.fig.shade[0]), frac(1, p.n)), p.kind === 'diff');
    const otherGood = p.kind === 'unequal' ? 'size-same' : 'size-differs';
    const right = p.kind === 'unequal' ? 'wrong' : 'right';
    const g = tagsOf('equal-parts-friend', p, { answer: p.answers.indexOf(right), reason: p.reasons.indexOf(otherGood) });
    assert.ok(!g.correct && !g.tags.includes(otherGood));
  });
  assert.equal(kinds.size, 2);
});
