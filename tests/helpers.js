// 시험용: 틀마다 맞는 답과 틀린 답을 만든다(가상 학생이 쓴다).
import { add, frac, mixed, sub } from '../src/core/frac.js';
import { decText } from '../src/core/gens-decimal.js';
import { DATA_GENS } from '../src/core/gens-data.js';
import { GEO_GENS } from '../src/core/gens-geo.js';

const asMixed = (v) => ({ w: Math.floor(v.n / v.d), n: v.n % v.d, d: v.d });
const asImproper = (v) => ({ n: v.n, d: v.d });

export function rightAnswer(item) {
  const p = item.params;
  if (DATA_GENS[item.gen]) return DATA_GENS[item.gen].right(p); // 자료·규칙 줄기 틀은 맞는 답을 스스로 안다
  if (GEO_GENS[item.gen]) return GEO_GENS[item.gen].right(p); // 도형 줄기 틀도 그렇다
  switch (item.gen) {
    case 'pairsum':
      return { a: p.a, b: p.b, c: p.c };
    case 'nl-place':
      return { tick: p.a };
    case 'bar-shade':
      return { count: p.a };
    case 'bar-mixed':
      return { count: p.w * p.d + p.r };
    case 'bar-read':
      return { choice: p.options.findIndex((o) => o.key === 'ok') };
    case 'to-mixed':
      return asMixed(frac(p.n, p.d));
    case 'to-improper':
      return asImproper(mixed(p.w, p.r, p.d));
    case 'cmp-mi': {
      const m = mixed(p.w, p.r, p.d);
      const i = frac(p.n, p.d);
      const mixedBigger = m.n * i.d > i.n * m.d;
      const left = p.side === 'mixed-left' ? mixedBigger : !mixedBigger;
      return { choice: left ? 'left' : 'right' };
    }
    case 'cmp-mm':
      return { choice: p.bigLeft ? 'left' : 'right' };
    case 'nl-add':
      return { tick: p.a + p.b };
    case 'nl-sub':
      return { tick: p.a - p.b };
    case 'why-denoms':
      return { answer: p.answers.indexOf('eul'), reason: p.reasons.indexOf('ok') };
    case 'why-same':
      return { answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') };
    case 'add-in':
      return asImproper(frac(p.a + p.b, p.d));
    case 'sub-in':
      return asImproper(frac(p.a - p.b, p.d));
    case 'madd-in':
      return asMixed(add(mixed(p.w1, p.a, p.d), mixed(p.w2, p.b, p.d)));
    case 'msub-in':
      return asMixed(sub(mixed(p.w1, p.a, p.d), mixed(p.w2, p.b, p.d)));
    case 'nsub-in':
      return asMixed(sub(frac(p.W), mixed(p.w, p.b, p.d)));
    case 'why-borrow':
      return { answer: p.options.findIndex((o) => o.key === 'ok'), reason: p.reasons.indexOf('ok') };
    case 'cards-mixed':
    case 'cards-proper':
      return { list: p.answer.map((x) => [...x]) };
    case 'bound-mixed':
    case 'bound-improper':
      return { picked: [...p.answer] };
    case 'equiv-shade':
      return { count: p.k * p.a };
    case 'equiv-nl':
      return { tick: p.k * p.a };
    case 'equiv-missing':
      return { x: p.ask === 'num' ? p.N : p.D };
    case 'reduce':
      return { n: p.a, d: p.b };
    case 'why-equiv':
      return { answer: p.answers.indexOf('eul'), reason: p.reasons.indexOf('ok') };
    case 'cmp-unlike':
      return { choice: p.a * p.d > p.c * p.b ? 'left' : 'right' };
    case 'add-unlike-in':
      return asImproper(add(frac(p.a, p.b), frac(p.c, p.d)));
    case 'sub-unlike-in':
      return asImproper(sub(frac(p.a, p.b), frac(p.c, p.d)));
    case 'nl-add-unlike':
      return { tick: (p.a * p.L) / p.b + (p.c * p.L) / p.d };
    case 'why-unlike':
      return { answer: p.answers.indexOf('eul'), reason: p.reasons.findIndex((k) => k === 'ok' || k === 'estimate') };
    case 'msub-unlike-in':
      return asMixed(sub(mixed(p.w1, p.a, p.b), mixed(p.w2, p.c, p.d)));
    // ---- 2026-12-02 더한 틀 ----
    case 'dec-nl-tenths':
      return { tick: p.k };
    case 'dec-tenths-frac':
      return { w: 0, n: p.k, d: 10 };
    case 'dec-frac-tenths':
      return { text: decText(p.k * 100) };
    case 'dec-place-in':
    case 'dec-digit-value':
    case 'dec-times-in':
    case 'dec-part-in':
    case 'dec-addsub-in':
      return { text: decText(p.m) };
    case 'dec-grid-shade':
    case 'dec-grid-add':
    case 'set-frac-dots':
      return { count: p.c };
    case 'dec-nl-hundredths':
      return { tick: 10 * p.a + p.b };
    case 'why-tenths':
    case 'why-tenfold':
    case 'why-dec-compare':
    case 'why-unitfrac':
      return { answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') };
    case 'why-cmp-one':
    case 'why-cmp-half':
      return { answer: p.answers.indexOf('eul'), reason: p.reasons.indexOf('ok') };
    case 'dec-order':
      return { order: p.items.map((_, i) => i).sort((i, j) => p.items[i].m - p.items[j].m) };
    case 'unitfrac-order':
      return { order: p.items.map((_, i) => i).sort((i, j) => p.items[j].d - p.items[i].d) };
    case 'equal-parts-pick':
      return { picked: p.options.map((o, i) => (o.key === 'unequal' ? -1 : i)).filter((i) => i >= 0) };
    case 'whole-pick':
    case 'unitfrac-pick':
      return { choice: p.options.findIndex((o) => o.key === 'ok') };
    case 'unitfrac-name':
    case 'unitfrac-partial':
      return { w: 0, n: 1, d: p.n };
    case 'set-frac-of':
    case 'part-whole-blocks':
    case 'iv-both':
    case 'iv-none':
    case 'iv-loop':
    case 'iv-length':
      return { x: p.x };
    case 'set-frac-name':
      return { w: 0, n: p.a, d: p.b };
    case 'half-sort':
      return { picked: [...p.answer] };
    case 'common-den-in':
      return { n1: (p.a * p.L) / p.b, d1: p.L, n2: (p.c * p.L) / p.d, d2: p.L };
    case 'cond-frac':
      return { n: p.n, d: p.d, scaffold: 0 };
    case 'msub-den-steps':
      return asMixed(sub(mixed(p.w1, p.a, p.b), mixed(p.w2, p.c, p.d)));
    // ---- 2026-12-03 둘째 틀(gens-check.js) ----
    case 'dec-cmp':
      return { choice: p.lm > p.rm ? 'left' : p.lm < p.rm ? 'right' : 'same' };
    case 'dec-bar-read':
      return { text: decText(p.k * 100) };
    case 'dec-missing-in':
      return { text: decText(p.m) };
    case 'dec-grid-sub':
      return { count: p.c };
    case 'common-den-pick':
      return { choice: p.options.findIndex((o) => o.key === 'ok') };
    case 'part-whole-find':
      return { x: p.x };
    case 'why-tenths-mixed':
    case 'why-tenth-part':
    case 'why-dec-zero':
    case 'why-borrow-friend':
    case 'why-unlike-sub':
      return { answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('ok') };
    case 'equal-parts-friend':
      return p.kind === 'unequal'
        ? { answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('size-differs') }
        : { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('size-same') };
    case 'why-unitfrac-always':
      return { answer: p.answers.indexOf(p.variant === 'smaller' ? 'always' : 'never'), reason: p.reasons.indexOf('ok') };
    default:
      throw new Error(`답을 모르는 틀: ${item.gen}`);
  }
}

/** 흔한 틀린 생각 하나로 만든 답 */
export function wrongAnswer(item) {
  const p = item.params;
  if (DATA_GENS[item.gen]) return DATA_GENS[item.gen].wrongs(p)[0].r;
  if (GEO_GENS[item.gen]) {
    const w = GEO_GENS[item.gen].wrongs(p)[0];
    if (w) return w.r;
    // 틀린 생각이 없는 경우(예각삼각형을 고르는 문항 등): 아무 틀린 보기
    const r0 = GEO_GENS[item.gen].right(p);
    return 'choice' in r0 ? { choice: (r0.choice + 1) % p.options.length } : { x: (r0.x ?? 0) + 1 };
  }
  const r = rightAnswer(item);
  switch (item.gen) {
    case 'pairsum':
      return { ...r, a: r.a + 1 };
    case 'nl-place':
    case 'nl-sub':
      return { tick: r.tick + 1 };
    case 'nl-add':
      return { tick: (p.a + p.b) / 2 };
    case 'bar-shade':
    case 'bar-mixed':
      return { count: r.count - 1 };
    case 'bar-read':
      return { choice: p.options.findIndex((o) => o.key === 'den-all-pieces') };
    case 'cmp-mi':
    case 'cmp-mm':
      return { choice: r.choice === 'left' ? 'right' : 'left' };
    case 'why-denoms':
      return { answer: p.answers.indexOf('gap'), reason: p.reasons.indexOf('add-denoms') };
    case 'why-same':
      return { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('reduce-justifies') };
    case 'why-borrow':
      return { answer: p.options.findIndex((o) => o.key === 'borrow-10'), reason: p.reasons.indexOf('borrow-10') };
    case 'cards-mixed':
    case 'cards-proper':
      return { list: r.list.slice(1) };
    case 'bound-mixed':
    case 'bound-improper':
      return { picked: [p.k, ...r.picked] };
    case 'equiv-shade':
      return { count: p.a };
    case 'equiv-nl':
      return { tick: p.a };
    case 'equiv-missing':
      return { x: (p.ask === 'num' ? p.N : p.D) + 1 };
    case 'why-equiv':
      return { answer: p.answers.indexOf('gap'), reason: p.reasons.indexOf('add-same') };
    case 'cmp-unlike':
      return { choice: r.choice === 'left' ? 'right' : 'left' };
    case 'nl-add-unlike':
      return { tick: r.tick + 1 };
    case 'why-unlike':
      return { answer: p.answers.indexOf('gap'), reason: p.reasons.indexOf('add-denoms') };
    case 'reduce':
      return { n: p.n, d: p.d };
    // ---- 2026-12-02 더한 틀: 대표 덫으로 만든 답 ----
    case 'dec-nl-tenths':
    case 'dec-nl-hundredths':
      return { tick: r.tick + 1 };
    case 'dec-tenths-frac':
      return p.k < 10 ? { w: 0, n: 1, d: p.k } : { w: 0, n: Math.floor(p.k / 10), d: p.k % 10 };
    case 'dec-frac-tenths':
      return { text: decText(p.k * 10) };
    case 'dec-place-in':
      return { text: decText(p.m * 10) };
    case 'dec-digit-value':
      return { text: String(p.g) };
    case 'dec-times-in':
      return { text: `${p.x}0` };
    case 'dec-part-in':
      return { text: p.x };
    case 'dec-addsub-in':
      return { text: decText(p.trap) };
    case 'dec-grid-shade':
      return { count: p.kind === 'inner' ? p.c * 10 : p.kind === 'tenths' ? p.c / 10 : p.c + 1 };
    case 'dec-grid-add':
      return { count: p.trap };
    case 'why-tenths':
      return { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('reciprocal-decimal') };
    case 'why-tenfold':
      return { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('times-ten-append-zero') };
    case 'why-dec-compare':
      return { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf(p.trap) };
    case 'why-unitfrac':
      return { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('larger-denominator-larger') };
    case 'why-cmp-one':
      return { answer: p.answers.indexOf('gap'), reason: p.reasons.indexOf('residual-pieces-count') };
    case 'why-cmp-half':
      return { answer: p.answers.indexOf('gap'), reason: p.reasons.indexOf('compare-numerators') };
    case 'dec-order':
      return { order: p.items.map((_, i) => i).sort((i, j) => p.items[i].key - p.items[j].key) };
    case 'unitfrac-order':
      return { order: p.items.map((_, i) => i).sort((i, j) => p.items[i].d - p.items[j].d) };
    case 'equal-parts-pick':
      return { picked: p.options.map((_, i) => i) };
    case 'whole-pick':
      return { choice: p.options.findIndex((o) => o.key === 'find-whole-from-part') };
    case 'unitfrac-pick':
      return { choice: p.options.findIndex((o) => o.key === 'unit-fraction-one-piece') };
    case 'unitfrac-name':
      return { w: 0, n: p.n, d: 1 };
    case 'unitfrac-partial':
      return { w: 0, n: 1, d: p.k + 1 };
    case 'set-frac-of':
      return { x: p.k };
    case 'set-frac-name':
      return { w: 0, n: p.P, d: p.N - p.P };
    case 'set-frac-dots':
      return { count: p.a };
    case 'part-whole-blocks':
      return { x: p.W };
    case 'half-sort':
      return { picked: [...p.answer, p.items.findIndex((x) => 2 * x.n === x.d)] };
    case 'common-den-in':
      return { n1: p.a, d1: p.L, n2: p.c, d2: p.L };
    case 'cond-frac':
      return { n: p.d, d: p.n, scaffold: 0 };
    case 'iv-both':
      return { x: p.k };
    case 'iv-none':
    case 'iv-loop':
      return { x: p.k + 1 };
    case 'iv-length':
      return { x: p.g * p.N };
    case 'msub-den-steps':
      return asMixed(sub(mixed(p.w1, p.a, p.D), mixed(p.w2, p.c, p.D)));
    // ---- 2026-12-03 둘째 틀 ----
    case 'dec-cmp':
      return { choice: p.trap === 'shorter' ? (p.longSide === 'left' ? 'right' : 'left') : p.longSide };
    case 'dec-bar-read':
      return { text: decText(p.k * 1000) };
    case 'dec-missing-in':
      return { text: decText(p.trap) };
    case 'dec-grid-sub':
      return { count: p.trap };
    case 'common-den-pick':
      return { choice: p.options.findIndex((o) => o.key === 'den-only') };
    case 'part-whole-find':
      return { x: p.N };
    case 'why-tenths-mixed':
      return { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('decimal-digits-to-fraction') };
    case 'why-tenth-part':
      return { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('separate-whole-and-decimal-parts') };
    case 'why-dec-zero':
      return { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('longer-is-larger') };
    case 'why-borrow-friend':
      return { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('swap-sub') };
    case 'why-unlike-sub':
      return { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('add-denoms') };
    case 'equal-parts-friend':
      return p.kind === 'unequal'
        ? { answer: p.answers.indexOf('right'), reason: p.reasons.indexOf('unequal-parts-count') }
        : { answer: p.answers.indexOf('wrong'), reason: p.reasons.indexOf('same-shape-required') };
    case 'why-unitfrac-always':
      return { answer: p.answers.indexOf(p.variant === 'smaller' ? 'never' : 'always'), reason: p.reasons.indexOf('count-pieces') };
    default:
      // 분수 칸: 분자를 하나 늘린다
      return { ...r, n: r.n + 1 };
  }
}

/** 아무거나 찍는 학생의 답: 고르기는 아무 보기나, 놓기·색칠은 아무 칸이나, 적기는 아무 수나 */
export function randomAnswer(item, rng) {
  const p = item.params;
  const pickIdx = (n) => Math.floor(rng() * n);
  const anyInt = (lo, hi) => lo + pickIdx(hi - lo + 1);
  const subset = (n) => [...Array(n).keys()].filter(() => rng() < 0.5);
  const perm = (n) => {
    const a = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) {
      const j = pickIdx(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  switch (item.view) {
    case 'choice':
    case 'figpick':
    case 'barpick':
    case 'pairpick':
      if (item.view === 'figpick' && p.multi) return { picked: subset(p.options.length) };
      return { choice: pickIdx(p.options.length) };
    case 'choice3':
      return { choice: ['left', 'same', 'right'][pickIdx(3)] };
    case 'twotier': {
      const na = p.answers?.length ?? p.options?.length ?? 2;
      return { answer: pickIdx(na), reason: pickIdx(p.reasons.length) };
    }
    case 'order':
      return { order: perm(p.items.length) };
    case 'pickmany':
      return { picked: subset(p.items.length) };
    case 'numberline':
      return { tick: anyInt(1, (p.max ?? 2) * (p.L ?? p.d ?? 10)) };
    case 'bars':
      return { count: anyInt(1, (p.bars ?? 2) * (p.d ?? 4)) };
    case 'equivbars':
      return { count: anyInt(1, p.D ?? 12) };
    case 'grid100':
      return { count: anyInt(1, 100) };
    case 'dots':
      return { count: anyInt(1, p.N ?? 12) };
    case 'chips':
      return { picked: subset(p.upto ?? 9).map((x) => x + 1) };
    case 'cards':
      return { list: [] };
    case 'pairsum':
      return { a: anyInt(2, 9), b: anyInt(2, 9), c: anyInt(2, 9) };
    case 'decin':
    case 'picdec':
      return { text: String(anyInt(1, 99) / 10) };
    case 'numberin':
    case 'numin':
    case 'fignum':
      return { x: anyInt(1, 30) };
    case 'figtext':
      return { choice: pickIdx(p.options.length) };
    case 'figmulti':
      return { picked: subset(p.options.length) };
    case 'protmeasure':
      return { x: anyInt(1, 179), center: anyInt(0, 200), rotErr: anyInt(0, 90) };
    case 'bardraw':
    case 'lineplot':
      return { vals: (p.cats ?? p.xs).map(() => anyInt(1, p.max / p.step) * p.step) };
    case 'pictomake':
      return { counts: p.cats.map(() => [anyInt(0, 5), anyInt(0, 9)]) };
    case 'fracpair':
      return { n1: anyInt(1, 9), d1: anyInt(2, 12), n2: anyInt(1, 9), d2: anyInt(2, 12) };
    default:
      // 분수 칸(fracin, picfrac, cond, densteps): 아무 분수
      return { w: anyInt(0, 2), n: anyInt(1, 9), d: anyInt(2, 9) };
  }
}
