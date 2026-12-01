// 문제은행 문항의 화면: 문항 글(분수 표시 [f:]·[m:]), 그림, 답 칸(number·fraction·choice·set·multi).
// 응답 꼴은 src/core/bank.js answerSpec의 설명과 같다. 맞음·틀림은 화면에 보이지 않는다.
// 문항 글은 비공개 저장소에서 실행 중에 읽은 것이고, 책의 글을 그대로 보인다(조사 고치기 없이).
import { fracin, pickMany, choice } from './boards.js';
import { mixedEl } from './frac-html.js';

function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

const MARK = /\[(f|m):([^\]]+)\]/g;

/** 문항 글 → 요소(줄바꿈은 그대로) */
export function bankText(text) {
  const box = h('span', 'bank-text');
  const s = String(text ?? '');
  let last = 0;
  for (const m of s.matchAll(MARK)) {
    box.append(document.createTextNode(s.slice(last, m.index)));
    if (m[1] === 'f') {
      const [n, d] = m[2].split('/');
      box.append(mixedEl(0, n, d));
    } else {
      const [w, rest] = m[2].split('|');
      const [n, d] = String(rest ?? '').split('/');
      box.append(mixedEl(w, n, d));
    }
    last = m.index + m[0].length;
  }
  box.append(document.createTextNode(s.slice(last)));
  return box;
}

/** 선생님이 읽을 글 */
export function bankSpoken(text) {
  return String(text ?? '')
    .replace(/\[f:([^/\]]+)\/([^\]]+)\]/g, (a, n, d) => `${d}분의 ${n}`)
    .replace(/\[m:([^|\]]+)\|([^/\]]+)\/([^\]]+)\]/g, (a, w, n, d) => `${w}와 ${d}분의 ${n}`)
    .replace(/□/g, '네모')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 수 칸 하나(쉼표·소수점 됨). kor이면 만·억·조 글자도 적을 수 있다 */
function textIn({ unit = '', kor = false, label = '' }, onInput) {
  const row = h('span', 'frac-box bank-num');
  const i = h('input', 'num-in bank-in');
  i.type = 'text';
  i.inputMode = kor ? 'text' : 'decimal';
  i.autocomplete = 'off';
  i.maxLength = 24;
  i.setAttribute('aria-label', label);
  i.addEventListener('input', () => {
    if (!kor) i.value = i.value.replace(/[^\d.,]/g, '');
    onInput();
  });
  row.append(i);
  if (unit) row.append(h('span', 'unit', unit));
  return { el: row, input: i, value: () => i.value.trim(), clear: () => (i.value = '') };
}

/** 분수 칸(자연수 칸은 비워도 된다) */
function fracIn(L, onInput) {
  const f = fracin({ form: 'any' }, L, onInput);
  const hint = f.el.querySelector('.hint');
  if (hint) hint.remove();
  const inputs = [...f.el.querySelectorAll('input')];
  return { el: f.el, value: () => (f.ready() ? f.response() : null), clear: () => inputs.forEach((x) => (x.value = '')), focus: f.focus };
}

/** 기호 고르기(하나) */
function symPick(options, onPick) {
  const c = choice(options.map((o) => document.createTextNode(o)), onPick, 'choices bank-sym');
  return { el: c.el, value: () => (c.picked == null ? null : options[c.picked]) };
}

const fracLabel = (v) => `${v.w ? `${v.w}와 ` : ''}${v.d}분의 ${v.n}`;

/**
 * spec: answerSpec 결과. L: 화면 글(T.boards + T.boards.bank). 돌려주는 것: { el, response(), ready(), edits, focus() }
 */
export function bankBoard(spec, L, onChange) {
  const out = { el: h('div', 'board bank-board'), edits: 0 };
  const changed = () => {
    out.edits += 1;
    onChange();
  };
  switch (spec.kind) {
    case 'number': {
      const t = textIn({ unit: spec.unit, kor: spec.kor, label: L.numSlot }, changed);
      out.el.append(t.el);
      out.response = () => ({ x: t.value() });
      out.ready = () => t.value() !== '';
      out.focus = () => t.input.focus();
      return out;
    }
    case 'fraction': {
      const f = fracIn(L, changed);
      out.el.append(f.el, h('p', 'hint', L.emptyHint));
      out.response = () => f.value() ?? {};
      out.ready = () => f.value() != null;
      out.focus = f.focus;
      return out;
    }
    case 'choice': {
      const nodes = spec.options.map((o) => document.createTextNode(o));
      const c = spec.multi ? pickMany(nodes, changed, 'choices pick-many bank-sym') : choice(nodes, changed, 'choices bank-sym');
      out.el.append(c.el);
      out.response = () => ({ picked: spec.multi ? c.response().picked.map((i) => spec.options[i]) : c.picked == null ? [] : [spec.options[c.picked]] });
      out.ready = c.ready;
      return out;
    }
    case 'set': {
      if (spec.slot === 'sym') {
        const c = pickMany(spec.options.map((o) => document.createTextNode(o)), changed, 'choices pick-many bank-sym');
        out.el.append(h('p', 'hint', L.pickAll), c.el);
        out.response = () => ({ list: c.response().picked.map((i) => spec.options[i]) });
        out.ready = c.ready;
        return out;
      }
      // 하나씩 적어 두기(목록). 적어 둔 것을 누르면 빠진다
      const entry = spec.slot === 'frac' ? fracIn(L, changed) : textIn({ unit: spec.unit, kor: spec.kor, label: L.numSlot }, changed);
      const list = [];
      const chips = h('div', 'bank-list');
      const draw = () => {
        chips.replaceChildren();
        list.forEach((v, i) => {
          const b = h('button', 'btn small bank-chip');
          b.type = 'button';
          if (typeof v === 'object') b.append(mixedEl(v.w || 0, v.n, v.d));
          else b.textContent = `${v}${spec.unit ?? ''}`;
          b.setAttribute('aria-label', typeof v === 'object' ? fracLabel(v) : v);
          b.addEventListener('click', () => {
            list.splice(i, 1);
            draw();
            changed();
          });
          chips.append(b);
        });
      };
      const add = h('button', 'btn bank-add', L.keep);
      add.type = 'button';
      add.addEventListener('click', () => {
        const v = entry.value();
        if (v == null || v === '') return;
        list.push(v);
        entry.clear();
        draw();
        changed();
      });
      const row = h('div', 'bank-entry');
      row.append(entry.el, add);
      out.el.append(h('p', 'hint', L.listHint), row, h('p', 'bank-list-title', L.listTitle), chips);
      const pending = () => {
        const v = entry.value();
        return v == null || v === '' ? [] : [v];
      };
      out.response = () => ({ list: [...list, ...pending()] });
      out.ready = () => list.length + pending().length > 0;
      out.focus = () => entry.input?.focus() ?? entry.focus?.();
      return out;
    }
    case 'multi': {
      const slots = spec.slots.map((sl, i) => {
        const row = h('div', 'bank-slot');
        row.append(h('span', 'bank-slot-no', `(${i + 1})`));
        const w = sl.type === 'frac' ? fracIn(L, changed) : sl.type === 'sym' ? symPick(sl.options, changed) : textIn({ unit: sl.unit, kor: sl.kor, label: `${L.numSlot} ${i + 1}` }, changed);
        row.append(w.el);
        out.el.append(row);
        return w;
      });
      out.response = () => ({ list: slots.map((w) => w.value()) });
      out.ready = () => slots.every((w) => {
        const v = w.value();
        return v != null && v !== '';
      });
      out.focus = () => slots[0].input?.focus();
      return out;
    }
    default:
      throw new Error(`문제은행 답 꼴 없음: ${spec.kind}`);
  }
}
