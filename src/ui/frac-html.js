// 글 속의 분수 표시를 그림 글자로 바꾼다. [f:3/5]는 분수, [m:2|3/5]는 대분수.
// {이름}은 먼저 vars의 값으로 채운다.

export function fill(text, vars = {}) {
  return josa(String(text).replace(/\{(\w+)\}/g, (all, k) => (k in vars ? String(vars[k]) : all)));
}

// 숫자 뒤의 조사를 읽는 소리에 맞춘다. 분수는 분자를 마지막에 읽는다(5분의 3 → 삼).
// 받침 없음: 2(이) 4(사) 5(오) 9(구) □(네모), ㄹ받침: 1(일) 7(칠) 8(팔), 그 밖의 받침: 0(영·십·백) 3(삼) 6(육)
const PAIRS = [
  ['이에요', '예요'],
  ['이라고', '라고'],
  ['으로', '로'],
  ['을', '를'],
  ['이', '가'],
  ['은', '는'],
  ['과', '와'],
];
function ending(ch) {
  if ('2459□'.includes(ch)) return 'vowel';
  if ('178'.includes(ch)) return 'rieul';
  return 'consonant';
}
function pick(ch, pair) {
  const e = ending(ch);
  if (pair[0] === '으로') return e === 'consonant' ? '으로' : '로';
  return e === 'vowel' ? pair[1] : pair[0];
}
const ALT = PAIRS.flat().join('|');
export function josa(s) {
  // [f:3/5]을, [m:2|3/5]이에요 처럼 분수 표시 바로 뒤. 소리는 분자로 끝나므로 분자의 끝 숫자를 본다
  s = s.replace(new RegExp(`(\\[(?:f|m):(?:[^|\\]]*\\|)?[^/\\]]*?([0-9□])\\/[^\\]]*\\])(${ALT})`, 'g'), (all, tok, ch, p) => {
    const pair = PAIRS.find((x) => x.includes(p));
    return tok + pick(ch, pair);
  });
  // 그냥 수 바로 뒤(뒤에 한글이 더 붙지 않는 조사만)
  return s.replace(new RegExp(`(^|[^0-9/|])([0-9]+)(${ALT})(?![가-힣])`, 'g'), (all, pre, num, p) => {
    const pair = PAIRS.find((x) => x.includes(p));
    return pre + num + pick(num.at(-1), pair);
  });
}

function fracEl(n, d) {
  const f = document.createElement('span');
  f.className = 'frac';
  const top = document.createElement('span');
  top.className = 'num';
  top.textContent = n;
  const bottom = document.createElement('span');
  bottom.className = 'den';
  bottom.textContent = d;
  f.append(top, bottom);
  return f;
}

/** 대분수(또는 분수) 하나를 그린다. w가 0이면 분수만 */
export function mixedEl(w, n, d) {
  const span = document.createElement('span');
  span.className = 'mixed';
  if (w) {
    const whole = document.createElement('span');
    whole.className = 'whole';
    whole.textContent = w;
    span.append(whole);
  }
  span.append(fracEl(n, d));
  return span;
}

/** 표시가 섞인 글을 요소로. 말로 읽을 글도 함께 돌려준다 */
export function render(text, vars = {}) {
  const s = fill(text, vars);
  const box = document.createElement('span');
  const re = /\[(f|m):([^\]]+)\]/g;
  let last = 0;
  let m;
  while ((m = re.exec(s))) {
    box.append(document.createTextNode(s.slice(last, m.index)));
    if (m[1] === 'f') {
      const [n, d] = m[2].split('/');
      box.append(mixedEl(0, n, d));
    } else {
      const [w, rest] = m[2].split('|');
      const [n, d] = rest.split('/');
      box.append(mixedEl(w, n, d));
    }
    last = re.lastIndex;
  }
  box.append(document.createTextNode(s.slice(last)));
  return box;
}

/** 선생님이 소리로 읽을 글: "3/5"는 "5분의 3", "2|3/5"는 "2와 5분의 3" */
export function spoken(text, vars = {}) {
  return fill(text, vars)
    .replace(/\[f:([^/\]]+)\/([^\]]+)\]/g, (a, n, d) => `${d}분의 ${n}`)
    .replace(/\[m:([^|\]]+)\|([^/\]]+)\/([^\]]+)\]/g, (a, w, n, d) => `${w}${pick(w.at(-1), ['과', '와'])} ${d}분의 ${n}`)
    .replace(/□/g, '네모')
    .replace(/−/g, '빼기')
    .replace(/\+/g, '더하기');
}
