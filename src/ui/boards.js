// 탐색 판의 화면 꼴. 꼴마다 { el, response(), ready(), edits } 를 돌려준다.
// 맞음·틀림은 화면에 보이지 않는다(전략 17.2절). 고친 횟수(edits)는 기록에만 쓴다.
import { mixedEl, render } from './frac-html.js';
import { CHART_KINDS } from './charts.js';
import { GEO_KINDS } from './geo-figs.js';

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

/** 소수 눈금의 이름: 눈금 번호 t, 소수 자릿수 places → "0.3" (끝의 0은 뺀다) */
function decLabel(t, places) {
  const s0 = String(t).padStart(places + 1, '0');
  return `${s0.slice(0, -places)}.${s0.slice(-places)}`.replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * 수직선: 0부터 max까지, 1/d마다 눈금. 누르거나 끌면 깃발이 가장 가까운 눈금에 선다.
 * 소수 수직선(2026-12-02 넓힘): from·to(눈금 번호)로 한 구간만 크게 보이고(0.3~0.4를 0.01 눈금으로),
 * every마다 큰 눈금과 이름, places가 있으면 이름을 소수로 쓰고 큰 눈금 사이 가운데에 중간 눈금을 둔다.
 * 응답의 tick은 0에서부터 센 눈금 번호다(from이 0이면 예전과 같다).
 */
export function numberline({ max, d, from = 0, to = max * d, every = d, places = null }, onChange) {
  const W = 820;
  const H = 170;
  const left = 40;
  const right = W - 40;
  const y = 110;
  const steps = to - from;
  const x = (t) => left + ((right - left) * (t - from)) / steps;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'nl', role: 'img' });
  svg.append(s('line', { x1: left - 10, y1: y, x2: right + 10, y2: y, class: 'nl-axis' }));
  for (let t = from; t <= to; t++) {
    const whole = t % every === 0;
    const mid = !whole && places != null && every % 2 === 0 && t % (every / 2) === 0;
    const len = whole ? 22 : mid ? 17 : 12;
    svg.append(s('line', { x1: x(t), y1: y - len, x2: x(t), y2: y + len, class: whole ? 'nl-tick big' : 'nl-tick' }));
    if (whole) {
      const lab = s('text', { x: x(t), y: y + 52, class: 'nl-label' });
      lab.textContent = places == null ? String(t / d) : decLabel(t, places);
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
    const t = from + Math.max(0, Math.min(steps, Math.round(((px - left) / (right - left)) * steps)));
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
  // 칸은 분수 모양으로 놓는다: 자연수는 왼쪽, 분자는 위, 분모는 아래(가로로 늘어놓은
  // 칸에서는 분자·분모를 바꿔 넣기 쉽다). 빈 칸에는 이름을 흐리게 적는다.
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

// ---- 2026-12-02 더한 꼴: 소수 칸, 100칸 격자, 늘어놓기, 도형 그림, 수 칸, 구슬, 여럿 고르기, 통분 칸, 조건 칸, 통분 단계 칸 ----

/** 소수 칸 하나(숫자와 소수점만). unit이 있으면 칸 뒤에 붙인다 */
export function decin({ unit = '' } = {}, label, onChange) {
  const out = { el: h('div', 'board decin'), edits: 0 };
  const i = h('input', 'num-in dec-in');
  i.type = 'text';
  i.inputMode = 'decimal';
  i.autocomplete = 'off';
  i.maxLength = 8;
  i.setAttribute('aria-label', label);
  i.addEventListener('input', () => {
    // 숫자와 소수점 하나만 남긴다(쉼표는 소수점으로 읽는다)
    let v = i.value.replace(/,/g, '.').replace(/[^\d.]/g, '');
    const k = v.indexOf('.');
    if (k >= 0) v = v.slice(0, k + 1) + v.slice(k + 1).replace(/\./g, '');
    i.value = v;
    out.edits += 1;
    onChange();
  });
  const row = h('div', 'frac-box');
  row.append(i);
  if (unit) row.append(h('span', 'unit', unit));
  out.el.append(row);
  out.response = () => ({ text: i.value });
  out.ready = () => /^(\d+(\.\d+)?|\.\d+)$/.test(i.value);
  out.focus = () => i.focus();
  return out;
}

/** 자연수 칸 하나. unit이 있으면 칸 뒤에 붙인다(그루, 개, m) */
export function numberin({ unit = '' } = {}, label, onChange) {
  const out = { el: h('div', 'board decin'), edits: 0 };
  const i = numInput(label, () => {
    out.edits += 1;
    onChange();
  });
  const row = h('div', 'frac-box');
  row.append(i);
  if (unit) row.append(h('span', 'unit', unit));
  out.el.append(row);
  out.response = () => ({ x: i.value === '' ? null : Number(i.value) });
  out.ready = () => i.value !== '';
  out.focus = () => i.focus();
  return out;
}

/**
 * 칠하기 판: 칸을 누르거나 손가락으로 쓸면 칠해진다(처음 누른 칸이 비었으면 칠하고, 칠해져 있으면 지운다).
 * cells: 칸 요소들(누를 수 있는 것). 쓸기는 pointermove에서 손가락 아래 칸을 찾는다.
 */
function paintable(box, cells, out, onChange) {
  let mode = null;
  const set = (c) => {
    if (c.classList.contains('on') === mode) return;
    c.classList.toggle('on', mode);
    c.setAttribute('aria-pressed', String(mode));
  };
  box.addEventListener('pointerdown', (e) => {
    const c = e.target.closest?.('.paint-cell');
    if (!c || !box.contains(c)) return;
    e.preventDefault();
    mode = !c.classList.contains('on');
    set(c);
  });
  box.addEventListener('pointermove', (e) => {
    if (mode == null) return;
    const c = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.paint-cell');
    if (c && box.contains(c)) set(c);
  });
  const end = () => {
    if (mode == null) return;
    mode = null;
    out.edits += 1;
    onChange();
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
  box.addEventListener('pointerleave', end);
  // 키보드(Enter·Space)로 누를 때
  for (const c of cells) {
    c.addEventListener('click', (e) => {
      if (e.detail !== 0) return;
      mode = !c.classList.contains('on');
      set(c);
      end();
    });
  }
  out.response = () => ({ count: cells.filter((c) => c.classList.contains('on')).length, cells: cells.map((c) => (c.classList.contains('on') ? 1 : 0)).join('') });
  out.ready = () => cells.some((c) => c.classList.contains('on'));
}

/** 100칸 격자(10×10). 격자 한 장이 1 */
export function grid100(onChange) {
  const out = { el: h('div', 'board grid-wrap'), edits: 0 };
  const box = h('div', 'grid100');
  const cells = [];
  for (let k = 0; k < 100; k++) {
    const c = h('button', 'paint-cell g-cell');
    c.type = 'button';
    c.setAttribute('aria-label', `${Math.floor(k / 10) + 1}째 줄 ${(k % 10) + 1}째 칸`);
    c.setAttribute('aria-pressed', 'false');
    cells.push(c);
    box.append(c);
  }
  out.el.append(box);
  paintable(box, cells, out, onChange);
  return out;
}

/** 구슬 N개(묶지 않고 늘어놓음). 눌러서 칠한다 */
export function dots({ N, perRow }, onChange) {
  const out = { el: h('div', 'board dots-wrap'), edits: 0 };
  const box = h('div', 'dots');
  box.style.gridTemplateColumns = `repeat(${perRow}, 1fr)`;
  const cells = [];
  for (let k = 0; k < N; k++) {
    const c = h('button', 'paint-cell dot');
    c.type = 'button';
    c.setAttribute('aria-label', `구슬 ${k + 1}`);
    c.setAttribute('aria-pressed', 'false');
    cells.push(c);
    box.append(c);
  }
  out.el.append(box);
  paintable(box, cells, out, onChange);
  return out;
}

/** 늘어놓기: 보기를 작은 것부터 차례로 누른다. 늘어놓은 줄의 것을 누르면 빠진다 */
export function order(nodes, labels, onChange) {
  const out = { el: h('div', 'board order'), edits: 0 };
  const seq = [];
  const pool = h('div', 'order-pool');
  const line = h('div', 'order-line');
  const btns = nodes.map((node, i) => {
    const b = button(node, 'btn order-item');
    b.addEventListener('click', () => {
      if (seq.includes(i)) return;
      seq.push(i);
      out.edits += 1;
      draw();
      onChange();
    });
    pool.append(b);
    return b;
  });
  function draw() {
    btns.forEach((b, i) => (b.disabled = seq.includes(i)));
    line.replaceChildren(h('span', 'order-end', labels.small));
    seq.forEach((i, k) => {
      if (k > 0) line.append(h('span', 'order-lt', '<'));
      const chip = button(nodes[i].cloneNode(true), 'btn order-chip');
      chip.setAttribute('aria-label', '빼기');
      chip.addEventListener('click', () => {
        seq.splice(k, 1);
        out.edits += 1;
        draw();
        onChange();
      });
      line.append(chip);
    });
    for (let k = seq.length; k < nodes.length; k++) {
      if (k > 0) line.append(h('span', 'order-lt', '<'));
      line.append(h('span', 'order-slot', '?'));
    }
    line.append(h('span', 'order-end', labels.big));
  }
  out.el.append(h('p', 'hint', labels.hint), pool, line);
  draw();
  out.response = () => ({ order: [...seq] });
  out.ready = () => seq.length === nodes.length;
  return out;
}

/** 여럿 고르기(누를 때마다 고름·풂). nodes: 보기 요소들 */
export function pickMany(nodes, onChange, cls = 'choices pick-many') {
  const out = { el: h('div', `board ${cls}`), edits: 0 };
  const picked = new Set();
  nodes.forEach((node, i) => {
    const b = button(node, 'btn choice');
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      if (picked.has(i)) picked.delete(i);
      else picked.add(i);
      b.setAttribute('aria-pressed', String(picked.has(i)));
      out.edits += 1;
      onChange();
    });
    out.el.append(b);
  });
  out.response = () => ({ picked: [...picked].sort((a, b) => a - b) });
  out.ready = () => picked.size > 0;
  return out;
}

/**
 * 그림 하나(SVG). 꼴은 src/core/gens-meaning.js 머리말.
 * grid: 칸마다 조각 번호, 다른 조각 사이는 굵은 선, 같은 조각 안은 흐린 선(faint)
 * circle: 위에서 시계 방향으로 부채꼴
 * bar: 너비 parts, 긋지 않은 금 hide, span(여러 막대를 같은 눈금으로 그릴 때 전체 너비)
 */
export function figure(spec) {
  if (CHART_KINDS[spec.kind]) return CHART_KINDS[spec.kind](spec); // 자료·규칙 줄기의 그래프·표·배열(charts.js)
  if (GEO_KINDS[spec.kind]) return GEO_KINDS[spec.kind](spec); // 도형·측정 줄기의 도형·각도기(geo-figs.js)
  const shade = new Set(spec.shade ?? []);
  if (spec.kind === 'grid') {
    const C = 36;
    const rows = spec.rows;
    const R = rows.length;
    const K = rows[0].length;
    const svg = s('svg', { viewBox: `-4 -4 ${K * C + 8} ${R * C + 8}`, class: 'fig fig-grid', role: 'img' });
    const at = (r, c) => rows[r][c];
    for (let r = 0; r < R; r++) for (let c = 0; c < K; c++) svg.append(s('rect', { x: c * C, y: r * C, width: C, height: C, class: shade.has(Number(at(r, c))) ? 'fig-on' : 'fig-off' }));
    for (let r = 0; r < R; r++) {
      for (let c = 0; c < K; c++) {
        if (c + 1 < K) svg.append(s('line', { x1: (c + 1) * C, y1: r * C, x2: (c + 1) * C, y2: (r + 1) * C, class: at(r, c) === at(r, c + 1) ? 'fig-faint' : 'fig-cut' }));
        if (r + 1 < R) svg.append(s('line', { x1: c * C, y1: (r + 1) * C, x2: (c + 1) * C, y2: (r + 1) * C, class: at(r, c) === at(r + 1, c) ? 'fig-faint' : 'fig-cut' }));
      }
    }
    if (spec.faint === false) svg.querySelectorAll('.fig-faint').forEach((x) => x.remove());
    svg.append(s('rect', { x: 0, y: 0, width: K * C, height: R * C, class: 'fig-edge' }));
    return svg;
  }
  if (spec.kind === 'circle') {
    const r = 60;
    const svg = s('svg', { viewBox: '-66 -66 132 132', class: 'fig fig-circle', role: 'img' });
    let a0 = -90;
    spec.angles.forEach((deg, i) => {
      const a1 = a0 + deg;
      const p = (a) => [r * Math.cos((a * Math.PI) / 180), r * Math.sin((a * Math.PI) / 180)];
      const [x0, y0] = p(a0);
      const [x1, y1] = p(a1);
      const large = deg > 180 ? 1 : 0;
      const d = spec.angles.length === 1 ? `M ${-r} 0 A ${r} ${r} 0 1 1 ${r} 0 A ${r} ${r} 0 1 1 ${-r} 0 Z` : `M 0 0 L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
      svg.append(s('path', { d, class: `fig-sector ${shade.has(i) ? 'fig-on' : 'fig-off'}` }));
      a0 = a1;
    });
    return svg;
  }
  // bar
  const U = 40;
  const H = 56;
  const total = spec.parts.reduce((a, b) => a + b, 0);
  const span = spec.span ?? total;
  const svg = s('svg', { viewBox: `-3 -3 ${span * U + 6} ${H + 6}`, class: 'fig fig-bar', role: 'img' });
  const hide = new Set(spec.hide ?? []);
  let x0 = 0;
  spec.parts.forEach((w, i) => {
    svg.append(s('rect', { x: x0 * U, y: 0, width: w * U, height: H, class: shade.has(i) ? 'fig-on' : 'fig-off' }));
    x0 += w;
    if (i < spec.parts.length - 1 && !hide.has(i)) svg.append(s('line', { x1: x0 * U, y1: 0, x2: x0 * U, y2: H, class: 'fig-cut' }));
  });
  svg.append(s('rect', { x: 0, y: 0, width: total * U, height: H, class: 'fig-edge' }));
  return svg;
}

/** 그림 고르기: 하나(choice) 또는 여럿(picked) */
export function figChoice(specs, { multi = false } = {}, onChange) {
  const nodes = specs.map((sp) => figure(sp));
  return multi ? pickMany(nodes, onChange, 'choices figs') : choice(nodes, onChange, 'choices figs');
}

/** 통분 칸: 두 분수 옆에 새 분수 칸 둘 */
export function fracPair({ a, b, c, d }, labels, onChange) {
  const out = { el: h('div', 'board fracpair'), edits: 0 };
  const changed = () => {
    out.edits += 1;
    onChange();
  };
  const ins = [];
  const row = h('div', 'pair-row');
  for (const [n0, d0] of [[a, b], [c, d]]) {
    const n = numInput(labels.slotN, changed);
    const dd = numInput(labels.slotD, changed);
    const f = h('div', 'frac-in');
    f.append(n, h('div', 'frac-bar'), dd);
    const one = h('div', 'frac-box');
    one.append(mixedEl(0, n0, d0), h('span', 'eq-sign', '→'), f);
    row.append(one);
    ins.push(n, dd);
  }
  out.el.append(row);
  const num = (i) => (i.value === '' ? null : Number(i.value));
  out.response = () => ({ n1: num(ins[0]), d1: num(ins[1]), n2: num(ins[2]), d2: num(ins[3]) });
  out.ready = () => ins.every((i) => i.value !== '');
  out.focus = () => ins[0].focus();
  return out;
}

/**
 * 조건 칸(버릇 condition의 비계). lines: 조건 글 요소들.
 * scaffold 2: 조건마다 확인 칸(눌러 표시), 1: "조건은 모두 몇 개예요?" 칸 하나만, 0: 조건을 한 문단으로만 보인다.
 * 응답에 비계 단계와 쓴 흔적(checks, condCount, usedChecks)을 함께 적는다.
 */
export function conditions({ lines, scaffold = 0 }, labels, onChange) {
  const out = { el: h('div', 'board cond') };
  let edits = 0;
  const changed = () => {
    edits += 1;
    onChange();
  };
  const checks = [];
  let count = null;
  if (scaffold >= 2) {
    const list = h('ol', 'cond-list');
    for (const line of lines) {
      const li = h('li', 'cond-item');
      const b = button(labels.check, 'btn small cond-check');
      b.setAttribute('aria-pressed', 'false');
      const k = checks.length;
      checks.push(false);
      b.addEventListener('click', () => {
        checks[k] = !checks[k];
        b.setAttribute('aria-pressed', String(checks[k]));
        changed();
      });
      li.append(b, line);
      list.append(li);
    }
    out.el.append(list);
  } else {
    const para = h('p', 'cond-para');
    lines.forEach((line, k) => {
      if (k > 0) para.append(' ');
      para.append(line);
    });
    out.el.append(para);
    if (scaffold === 1) {
      const wrap = h('label', 'cond-count');
      count = numInput(labels.count, changed);
      wrap.append(h('span', null, labels.count), count);
      out.el.append(wrap);
    }
  }
  const f = fracin({ form: 'improper' }, labels, changed);
  out.el.append(f.el);
  out.response = () => ({
    ...f.response(),
    scaffold,
    checks: scaffold >= 2 ? [...checks] : null,
    condCount: count && count.value !== '' ? Number(count.value) : null,
    usedChecks: scaffold >= 2 ? checks.some(Boolean) : scaffold === 1 ? !!(count && count.value !== '') : false,
  });
  out.ready = f.ready;
  out.focus = f.focus;
  Object.defineProperty(out, 'edits', { get: () => edits });
  return out;
}

/**
 * 통분 단계 칸(버릇 den-only의 비계). rows: 분수 요소들(통분할 두 분수).
 * scaffold 2: 분수마다 "분모 ×□, 분자 ×□", 1: 단계 이름만 한 줄, 0: 없음. 아래에 답 칸(대분수 꼴, 자연수 칸은 비워도 됨).
 */
export function denSteps({ rows, scaffold = 0 }, labels, onChange) {
  const out = { el: h('div', 'board densteps') };
  let edits = 0;
  const changed = () => {
    edits += 1;
    onChange();
  };
  const steps = [];
  if (scaffold >= 2) {
    const box = h('div', 'steps');
    for (const node of rows) {
      const den = numInput(labels.stepDen, changed);
      const num = numInput(labels.stepNum, changed);
      const row = h('div', 'step-row');
      row.append(node, h('span', 'step-label', labels.stepDen), den, h('span', 'step-label', labels.stepNum), num);
      box.append(row);
      steps.push([den, num]);
    }
    out.el.append(box);
  } else if (scaffold === 1) {
    out.el.append(h('p', 'hint step-name', labels.stepName));
  }
  const f = fracin({ form: 'any' }, labels, changed);
  out.el.append(f.el);
  const v = (i) => (i.value === '' ? null : Number(i.value));
  out.response = () => ({
    ...f.response(),
    scaffold,
    steps: scaffold >= 2 ? steps.map(([den, num]) => ({ den: v(den), num: v(num) })) : null,
    usedSteps: steps.some(([den, num]) => den.value !== '' || num.value !== ''),
  });
  out.ready = f.ready;
  out.focus = f.focus;
  Object.defineProperty(out, 'edits', { get: () => edits });
  return out;
}

export { render, mixedEl };
