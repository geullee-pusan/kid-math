// 탐색 판의 화면 꼴. 꼴마다 { el, response(), ready(), edits } 를 돌려준다.
// 맞음·틀림은 화면에 보이지 않는다(전략 17.2절). 고친 횟수(edits)는 기록에만 쓴다.
import { mixedEl, render } from './frac-html.js';

const SVG = 'http://www.w3.org/2000/svg';

function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function s(tag, attrs = {}) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
function button(text, cls = 'btn') {
  const b = h('button', cls);
  b.type = 'button';
  if (text instanceof Node) b.append(text);
  else b.textContent = text;
  return b;
}

/** 수직선: 0부터 max까지, 1/d마다 눈금. 누르거나 끌면 깃발이 가장 가까운 눈금에 선다. */
export function numberline({ max, d }, onChange) {
  const W = 820;
  const H = 170;
  const left = 40;
  const right = W - 40;
  const y = 110;
  const steps = max * d;
  const x = (t) => left + ((right - left) * t) / steps;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'nl', role: 'img' });
  svg.append(s('line', { x1: left - 10, y1: y, x2: right + 10, y2: y, class: 'nl-axis' }));
  for (let t = 0; t <= steps; t++) {
    const whole = t % d === 0;
    svg.append(s('line', { x1: x(t), y1: y - (whole ? 22 : 12), x2: x(t), y2: y + (whole ? 22 : 12), class: whole ? 'nl-tick big' : 'nl-tick' }));
    if (whole) {
      const lab = s('text', { x: x(t), y: y + 52, class: 'nl-label' });
      lab.textContent = String(t / d);
      svg.append(lab);
    }
  }
  const flag = s('g', { class: 'nl-flag', visibility: 'hidden' });
  flag.append(s('line', { x1: 0, y1: 0, x2: 0, y2: -70, class: 'nl-pole' }), s('path', { d: 'M0,-70 L44,-58 L0,-46 Z', class: 'nl-cloth' }));
  svg.append(flag);
  const out = { el: h('div', 'board nl-wrap'), edits: 0, tick: null };
  out.el.append(svg);
  const place = (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    const t = Math.max(0, Math.min(steps, Math.round(((px - left) / (right - left)) * steps)));
    if (t !== out.tick) {
      out.tick = t;
      out.edits += 1;
      flag.setAttribute('transform', `translate(${x(t)},${y})`);
      flag.setAttribute('visibility', 'visible');
      onChange();
    }
  };
  let down = false;
  svg.addEventListener('pointerdown', (e) => {
    down = true;
    svg.setPointerCapture(e.pointerId);
    place(e);
  });
  svg.addEventListener('pointermove', (e) => down && place(e));
  svg.addEventListener('pointerup', () => (down = false));
  out.response = () => ({ tick: out.tick });
  out.ready = () => out.tick != null;
  return out;
}

/** 막대들: 칸을 눌러 색칠한다. given이 있으면 미리 색칠된 그림(누를 수 없음) */
export function bars({ bars: n, d }, onChange, given = null) {
  const out = { el: h('div', 'board bars'), edits: 0 };
  const cells = [];
  for (let b = 0; b < n; b++) {
    const row = h('div', 'bar');
    for (let c = 0; c < d; c++) {
      const cell = h('button', 'bar-cell');
      cell.type = 'button';
      cell.setAttribute('aria-label', `${b + 1}번째 막대 ${c + 1}번째 칸`);
      const k = b * d + c;
      if (given != null) {
        cell.disabled = true;
        if (k < given) cell.classList.add('on');
      } else {
        cell.addEventListener('click', () => {
          cell.classList.toggle('on');
          cell.setAttribute('aria-pressed', cell.classList.contains('on'));
          out.edits += 1;
          onChange();
        });
      }
      cells.push(cell);
      row.append(cell);
    }
    out.el.append(row);
  }
  out.response = () => ({ count: cells.filter((c) => c.classList.contains('on')).length, cells: cells.map((c) => (c.classList.contains('on') ? 1 : 0)).join('') });
  out.ready = () => given != null || cells.some((c) => c.classList.contains('on'));
  return out;
}

/** 보기 고르기. options: 요소들의 배열 */
export function choice(options, onChange, cls = 'choices') {
  const out = { el: h('div', `board ${cls}`), edits: 0, picked: null };
  const btns = options.map((node, i) => {
    const b = button(node, 'btn choice');
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      btns.forEach((x) => x.setAttribute('aria-pressed', 'false'));
      b.setAttribute('aria-pressed', 'true');
      if (out.picked !== i) out.edits += 1;
      out.picked = i;
      onChange();
    });
    out.el.append(b);
    return b;
  });
  out.response = () => ({ choice: out.picked });
  out.ready = () => out.picked != null;
  return out;
}

/** 크기 비교: 왼쪽 수, 오른쪽 수, 세 단추 */
export function compare(leftNode, rightNode, labels, onChange) {
  const out = { el: h('div', 'board compare'), edits: 0 };
  const row = h('div', 'cmp-row');
  const l = h('div', 'cmp-side');
  l.append(leftNode);
  const r = h('div', 'cmp-side');
  r.append(rightNode);
  row.append(l, h('div', 'cmp-mid', '○'), r);
  const keys = ['left', 'same', 'right'];
  const c = choice([labels.left, labels.same, labels.right], onChange, 'choices three');
  out.el.append(row, c.el);
  out.response = () => ({ choice: c.picked == null ? null : keys[c.picked] });
  out.ready = c.ready;
  Object.defineProperty(out, 'edits', { get: () => c.edits });
  return out;
}

function numInput(label, onInput) {
  const i = h('input', 'num-in');
  i.type = 'text';
  i.inputMode = 'numeric';
  i.autocomplete = 'off';
  i.maxLength = 3;
  i.setAttribute('aria-label', label);
  i.addEventListener('input', () => {
    i.value = i.value.replace(/\D/g, '');
    onInput();
  });
  return i;
}

/** 분수 칸: form이 'mixed'면 자연수 칸이 꼭, 'improper'면 자연수 칸이 없음, 'any'면 자연수 칸은 비워도 된다 */
export function fracin({ form }, labels, onChange) {
  const out = { el: h('div', 'board fracin'), edits: 0 };
  const changed = () => {
    out.edits += 1;
    onChange();
  };
  const w = form === 'improper' ? null : numInput(labels.slotW, changed);
  const n = numInput(labels.slotN, changed);
  const d = numInput(labels.slotD, changed);
  const box = h('div', 'frac-box');
  if (w) box.append(w);
  const f = h('div', 'frac-in');
  f.append(n, h('div', 'frac-bar'), d);
  box.append(f);
  out.el.append(box);
  if (form === 'any') out.el.append(h('p', 'hint', labels.emptyHint));
  const num = (i) => (i && i.value !== '' ? Number(i.value) : null);
  out.response = () => ({ w: num(w) ?? 0, n: num(n), d: num(d) });
  out.ready = () => num(n) != null && num(d) != null && (form !== 'mixed' || num(w) != null);
  out.focus = () => (w ?? n).focus();
  return out;
}

/** 두 단 문항: 답 고르기 + 까닭 고르기 */
export function twotier(q1, answers, q2, reasons, onChange) {
  const out = { el: h('div', 'board twotier') };
  const a = choice(answers, onChange, 'choices answers');
  const r = choice(reasons, onChange, 'choices reasons');
  const q = (x) => {
    const p = h('p', 'q');
    p.append(x); // 글이든 분수 그림이 섞인 요소든
    return p;
  };
  out.el.append(q(q1), a.el, q(q2), r.el);
  out.response = () => ({ answer: a.picked, reason: r.picked });
  out.ready = () => a.ready() && r.ready();
  Object.defineProperty(out, 'edits', { get: () => a.edits + r.edits });
  return out;
}

/** 카드로 수 만들기와 "적어 두기" 목록. slots 3: 자연수·분자·분모, slots 2: 분자·분모 */
export function cards({ digits, slots }, labels, onChange) {
  const out = { el: h('div', 'board cards'), edits: 0 };
  const names = slots === 3 ? [labels.slotW, labels.slotN, labels.slotD] : [labels.slotN, labels.slotD];
  const filled = Array(slots).fill(null); // 카드 번호
  const list = [];
  const deck = h('div', 'deck');
  const cardBtns = digits.map((g, i) => {
    const b = button(String(g), 'btn card');
    b.addEventListener('click', () => {
      const at = filled.indexOf(null);
      if (at < 0 || filled.includes(i)) return;
      filled[at] = i;
      draw();
    });
    deck.append(b);
    return b;
  });
  // 칸은 분수 모양으로 놓는다: 자연수는 왼쪽, 분자는 위, 분모는 아래(2026-12-01 첫 기록에서 가로로 늘어놓은
  // 칸 때문에 분자·분모를 바꿔 넣은 것으로 보여 고쳤다). 빈 칸에는 이름을 흐리게 적는다.
  const slotRow = h('div', 'slots frac-slots');
  const slotBtns = names.map((nm, k) => {
    const b = button('', 'btn slot');
    b.dataset.name = nm;
    b.setAttribute('aria-label', nm);
    b.addEventListener('click', () => {
      filled[k] = null;
      draw();
    });
    return b;
  });
  const [wBtn, nBtn, dBtn] = slots === 3 ? slotBtns : [null, ...slotBtns];
  if (wBtn) slotRow.append(wBtn);
  const fracBox = h('div', 'frac-in');
  fracBox.append(nBtn, h('div', 'frac-bar'), dBtn);
  slotRow.append(fracBox);
  const keep = button(labels.keep, 'btn primary keep');
  const listBox = h('div', 'kept');
  keep.addEventListener('click', () => {
    if (filled.includes(null)) return;
    const vals = filled.map((i) => digits[i]);
    const item = slots === 3 ? vals : [0, ...vals];
    if (!list.some((x) => x.join() === item.join())) list.push(item);
    filled.fill(null);
    out.edits += 1;
    draw();
    onChange();
  });
  function draw() {
    slotBtns.forEach((b, k) => {
      b.textContent = filled[k] == null ? b.dataset.name : String(digits[filled[k]]);
      b.classList.toggle('empty', filled[k] == null);
    });
    cardBtns.forEach((b, i) => (b.disabled = filled.includes(i)));
    keep.disabled = filled.includes(null);
    listBox.replaceChildren(h('span', 'kept-title', labels.listTitle));
    list.forEach((x, k) => {
      const chip = button(mixedEl(x[0], x[1], x[2]), 'btn kept-chip');
      chip.append(h('span', 'x', ' ×'));
      chip.setAttribute('aria-label', '지우기');
      chip.addEventListener('click', () => {
        list.splice(k, 1);
        out.edits += 1;
        draw();
        onChange();
      });
      listBox.append(chip);
    });
  }
  out.el.append(deck, slotRow, keep, listBox);
  draw();
  out.response = () => ({ list: list.map((x) => [...x]) });
  out.ready = () => list.length > 0;
  return out;
}

/** 수 고르기(여러 개). 1부터 upto까지 */
export function chips({ upto }, onChange) {
  const out = { el: h('div', 'board chips'), edits: 0 };
  const picked = new Set();
  for (let k = 1; k <= upto; k++) {
    const b = button(String(k), 'btn chip');
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      if (picked.has(k)) picked.delete(k);
      else picked.add(k);
      b.setAttribute('aria-pressed', String(picked.has(k)));
      out.edits += 1;
      onChange();
    });
    out.el.append(b);
  }
  out.response = () => ({ picked: [...picked].sort((a, b) => a - b) });
  out.ready = () => picked.size > 0;
  return out;
}

/** 막대 셋의 짝지은 합: 세 칸 */
export function pairsum(names, onChange) {
  const out = { el: h('div', 'board pairsum'), edits: 0 };
  const ins = names.map((nm) => {
    const wrap = h('label', 'ps-cell');
    const i = numInput(nm, () => {
      out.edits += 1;
      onChange();
    });
    wrap.append(h('span', 'ps-name', nm), i);
    out.el.append(wrap);
    return i;
  });
  const v = (i) => (i.value === '' ? null : Number(i.value));
  out.response = () => ({ a: v(ins[0]), b: v(ins[1]), c: v(ins[2]) });
  out.ready = () => ins.every((i) => i.value !== '');
  return out;
}

/** 크기가 같은 분수의 그림: 위 막대(b칸 중 a칸 색칠)와 같은 양을 아래 막대(D칸)에 색칠한다 */
export function equivbars({ a, b, D }, onChange) {
  const out = { el: h('div', 'board stack equiv') };
  const top = bars({ bars: 1, d: b }, () => {}, a);
  const bottom = bars({ bars: 1, d: D }, onChange);
  out.el.append(top.el, bottom.el);
  out.response = () => ({ count: bottom.response().count, cells: bottom.response().cells });
  out.ready = bottom.ready;
  Object.defineProperty(out, 'edits', { get: () => bottom.edits });
  return out;
}

/** 빈칸 하나: a/b = □/D 또는 a/b = N/□ */
export function numin({ a, b, ask, N, D }, onChange) {
  const out = { el: h('div', 'board numin'), edits: 0 };
  const box = numInput('빈칸', () => {
    out.edits += 1;
    onChange();
  });
  const right = h('div', 'frac-in');
  const top = ask === 'num' ? box : h('div', 'frac-fixed', String(N));
  const bottom = ask === 'den' ? box : h('div', 'frac-fixed', String(D));
  right.append(top, h('div', 'frac-bar'), bottom);
  const left = h('div', 'frac-in');
  left.append(h('div', 'frac-fixed', String(a)), h('div', 'frac-bar'), h('div', 'frac-fixed', String(b)));
  const row = h('div', 'frac-box');
  row.append(left, h('div', 'eq-sign', '='), right);
  out.el.append(row);
  out.response = () => ({ x: box.value === '' ? null : Number(box.value) });
  out.ready = () => box.value !== '';
  out.focus = () => box.focus();
  return out;
}

/** "왜 그런지"의 조각 그림: 1/d 조각 count개를 막대에 채워 보인다 */
export function piecesPicture({ count, d }) {
  const n = Math.max(1, Math.ceil(count / d));
  return bars({ bars: n, d }, () => {}, count).el;
}

export { render, mixedEl };
