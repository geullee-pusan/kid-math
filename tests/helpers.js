// 시험용: 틀마다 맞는 답과 틀린 답을 만든다(가상 학생이 쓴다).
import { add, frac, mixed, sub } from '../src/core/frac.js';

const asMixed = (v) => ({ w: Math.floor(v.n / v.d), n: v.n % v.d, d: v.d });
const asImproper = (v) => ({ n: v.n, d: v.d });

export function rightAnswer(item) {
  const p = item.params;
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
    default:
      throw new Error(`답을 모르는 틀: ${item.gen}`);
  }
}

/** 흔한 틀린 생각 하나로 만든 답 */
export function wrongAnswer(item) {
  const p = item.params;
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
    default:
      // 분수 칸: 분자를 하나 늘린다
      return { ...r, n: r.n + 1 };
  }
}
