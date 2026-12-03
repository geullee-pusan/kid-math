// 틀마다 맞는 응답(2026-12-03: 시험의 가상 학생과 판 끝 돌아보기의 "바른 답"이 함께 쓴다).
// 자료·규칙·도형 틀은 틀이 스스로 안다(right). 나머지는 여기서 문항 수로 만든다.
import { add, frac, mixed, sub } from './frac.js';
import { decText } from './gens-decimal.js';
import { DATA_GENS } from './gens-data.js';
import { GEO_GENS } from './gens-geo.js';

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
