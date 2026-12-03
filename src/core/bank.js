// 문제은행(비공개). 문항 글은 이 코드에 없다. 실행 중에 비공개 저장소(kid-math-data의 bank/)에서 읽은 JSON을 받아서 쓴다.
// 근거: 학습전략_설계.md 3.4절(문제은행), 4.3절(심화 사다리), 2.4절(버릇 찾기: 문제집 첫 풀이도 같은 표시로 읽는다),
//       data/bank/README.md(꼴과 4주 규칙), 전략.md 16.4절(수업 직후는 독립 증거가 아니다).
// 순수 함수만 둔다(화면·저장 없음). 큰 수도 틀리지 않게 값은 BigInt 분수로 견준다.
import { FACES } from './mapdata.js';

/** 문제은행 규칙. 숫자는 임시 */
export const BANK = {
  bookWeight: 0.6, // 문제집 첫 풀이의 근거 세기(앱 문항 1에 견줌). 채점이 너그럽고 날짜가 흐리다(전략 17.4절)
  lessonWeight: 0.5, // 보완 판의 답(수업 직후)의 근거 세기
  defaultDay: '2026-12-01', // 첫 풀이 날짜가 없거나 날까지 적히지 않은 것(예: "2026-09", "2026-09 이전(추정)")
  repeatDays: 28, // 같은 문항을 원래 그대로 다시 낼 때는 첫 풀이(또는 앱에서 낸 날)부터 28일 뒤에만
  // 지금 푸는 책(문제은행의 book.current가 true인 책)은 내지 않는다. 어떤 책인지는 비공개 문제은행에만 적는다
  kinds: ['number', 'fraction', 'choice', 'set', 'multi'], // 앱에서 내는 답 꼴(text는 내지 않는다)
  ladderFrom: 2, // 심화 사다리는 깊이 2 → 3 → 4
  ladderTo: 4,
};

/** 몰라도 맞힐 확률(η). 고르기는 보기 수로 정한다 */
const ETA = { number: 0.03, fraction: 0.03, multi: 0.02, set: 0.05, choice: 0.25, text: 0.03 };

const FAMILIES = [
  [...'①②③④⑤⑥⑦⑧⑨⑩'],
  [...'㉠㉡㉢㉣㉤㉥㉦㉧㉨㉩㉪㉫㉬㉭'],
  [...'㉮㉯㉰㉱㉲㉳㉴㉵㉶㉷㉸㉹㉺㉻'],
  ['>', '=', '<'],
];

/** 첫 풀이 날짜(YYYY-MM-DD). 날까지 적힌 것만 그대로 쓰고, 나머지는 2026-12-01 */
export function firstDay(first) {
  const s = String(first?.date ?? '');
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : BANK.defaultDay;
}

/**
 * 다시 낼 날을 셀 때 쓰는 첫 풀이 날: 풀었을 수 있는 가장 늦은 날.
 * 날까지 적혔으면 그날, 달까지만 적혔으면("2026-10", "2026-09 이전(추정)") 그 달 마지막 날, 없으면 2026-12-01.
 * 근거의 날짜(firstDay)는 그대로 두고 28일 규칙에만 쓴다.
 */
export function serveDay(first) {
  const s = String(first?.date ?? '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{4})-(\d{2})(?!\d)/.exec(s);
  if (!m) return BANK.defaultDay;
  const last = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).toISOString().slice(0, 10);
  return last < BANK.defaultDay ? last : BANK.defaultDay;
}

function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

// ---- 값 ----
const big = (s) => BigInt(String(s));
function q(n, d = 1n) {
  if (d === 0n) return null;
  if (d < 0n) [n, d] = [-n, -d];
  return { n, d };
}
const same = (a, b) => !!(a && b && a.n * b.d === b.n * a.d);

/** "1,234.5" → 값. 숫자가 아니면 null */
function decimal(s) {
  const m = /^(\d[\d,]*)(?:\.(\d+))?$/.exec(s);
  if (!m) return null;
  const int = m[1].replace(/,/g, '');
  if (!/^\d+$/.test(int)) return null;
  const frac = m[2] ?? '';
  return q(big(int + frac), 10n ** BigInt(frac.length));
}

/** 큰 수의 만·억·조 꼴("620억 8000만"). 그 꼴이 아니면 null */
function korean(s) {
  const m = /^(?:(\d+)조)?\s*(?:(\d+)억)?\s*(?:(\d+)만)?\s*(\d+)?$/.exec(s);
  if (!m || !(m[1] || m[2] || m[3])) return null;
  const v = [m[1], m[2], m[3], m[4]].reduce((acc, x, i) => acc + (x ? big(x) * 10000n ** BigInt(3 - i) : 0n), 0n);
  return q(v);
}

/**
 * 정답 한 칸을 읽는다.
 *   { t: 'num', v, unit, kor } 수(단위는 화면에 칸 뒤 글자로), { t: 'frac', v } 분수·대분수, { t: 'sym', s, fam } 기호(①, ㉠, >)
 * 앱에서 채점할 수 없는 꼴(말, 식, 여러 단위)은 null.
 */
export function parseAtom(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  for (let f = 0; f < FAMILIES.length; f++) if (FAMILIES[f].includes(s)) return { t: 'sym', s, fam: f };
  let m = /^\[f:(\d+)\/(\d+)\]$/.exec(s) ?? /^(\d+)\/(\d+)$/.exec(s);
  if (m) return { t: 'frac', v: q(big(m[1]), big(m[2])) };
  m = /^\[m:(\d+)\|(\d+)\/(\d+)\]$/.exec(s) ?? /^(\d+)\s+(\d+)\/(\d+)$/.exec(s);
  if (m) return { t: 'frac', v: q(big(m[1]) * big(m[3]) + big(m[2]), big(m[3])) };
  const k = korean(s);
  if (k) return { t: 'num', v: k, unit: '', kor: true };
  m = /^(\d[\d,]*(?:\.\d+)?)\s*(.*)$/.exec(s);
  if (!m) return null;
  const unit = m[2];
  if (unit && !/^(?:[가-힣]{1,3}|[a-zA-Z]{1,2}|°|\(2\))$/.test(unit)) return null;
  const v = decimal(m[1]);
  return v ? { t: 'num', v, unit, kor: false } : null;
}

/** 아이가 적은 수(쉼표·빈칸·단위 글자는 무시, 만·억·조 꼴도 읽음). 못 읽으면 null */
export function readNumber(text) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const k = korean(s.replace(/[^\d조억만 ]/g, '').trim());
  if (k && /[조억만]/.test(s)) return k;
  const m = /^(\d[\d,]*(?:\.\d+)?)/.exec(s.replace(/\s/g, ''));
  return m ? decimal(m[1]) : null;
}

/** 아이가 적은 분수 칸 {w, n, d} → 값. 분자·분모가 비면 null */
export function readFraction(r) {
  if (!r || r.n == null || r.d == null || r.n === '' || r.d === '') return null;
  const ok = (x) => /^\d+$/.test(String(x));
  const w = r.w == null || r.w === '' ? '0' : String(r.w);
  if (!ok(w) || !ok(r.n) || !ok(r.d)) return null;
  return q(big(w) * big(r.d) + big(r.n), big(r.d));
}

const asList = (a) => (Array.isArray(a) ? a : [a]);

/** 보기 기호: 그 가족 가운데 문항 글에 나온 것(정답 기호는 꼭 넣는다). 글에 둘도 없으면 앞에서부터 넉넉히 */
function optionsFor(fam, text, answers) {
  const list = FAMILIES[fam];
  if (fam === 3) return [...list];
  const inText = new Set([...String(text ?? '')].filter((ch) => list.includes(ch)));
  for (const a of answers) inText.add(a);
  if (inText.size >= 2) return list.filter((x) => inText.has(x));
  const top = Math.max(...answers.map((a) => list.indexOf(a)));
  return list.slice(0, Math.max(top + 1, fam === 0 ? 5 : 4));
}

/**
 * 앱에서 낼 수 있는 답 꼴(화면과 채점이 함께 쓴다). 낼 수 없으면 null.
 *   number { unit, kor } · fraction · choice { options, multi } · set { slot: num|frac|sym, unit, options } · multi { slots: [...] }
 * 아이의 응답 꼴: number {x: '글'}, fraction {w, n, d}, choice {picked: [기호]}, set·multi {list: [글 | {w,n,d} | 기호]}
 */
export function answerSpec(item) {
  const kind = item?.answerKind;
  if (!BANK.kinds.includes(kind)) return null;
  const raw = asList(item.answer);
  if (!raw.length) return null;
  const atoms = raw.map(parseAtom);
  if (atoms.some((a) => !a)) return null;
  const syms = atoms.filter((a) => a.t === 'sym');
  const fam = syms.length ? syms[0].fam : null;
  if (syms.some((a) => a.fam !== fam)) return null;
  const opts = () => optionsFor(fam, item.text, syms.map((a) => a.s));
  switch (kind) {
    case 'number':
      return atoms.length === 1 && atoms[0].t === 'num' ? { kind, unit: atoms[0].unit, kor: atoms[0].kor, atoms } : null;
    case 'fraction':
      return atoms.length === 1 && atoms[0].t === 'frac' ? { kind, atoms } : null;
    case 'choice':
      return syms.length === atoms.length ? { kind, options: opts(), multi: atoms.length > 1, atoms } : null;
    case 'set': {
      const types = new Set(atoms.map((a) => a.t));
      if (types.size !== 1) return null;
      const t = atoms[0].t;
      if (t === 'num' && new Set(atoms.map((a) => a.unit)).size !== 1) return null;
      return { kind, slot: t, unit: t === 'num' ? atoms[0].unit : '', kor: atoms.some((a) => a.kor), options: t === 'sym' ? opts() : null, atoms };
    }
    case 'multi':
      if (atoms.length < 2) return null;
      return { kind, slots: atoms.map((a) => (a.t === 'sym' ? { type: 'sym', options: opts() } : a.t === 'frac' ? { type: 'frac' } : { type: 'num', unit: a.unit, kor: a.kor })), atoms };
    default:
      return null;
  }
}

/** 아이가 적은 한 칸이 정답 한 칸과 같은 값인가(분수는 같은 값이면 맞음) */
function matches(atom, got, exactForm = false) {
  if (got == null) return false;
  if (atom.t === 'sym') return got === atom.s;
  const v = typeof got === 'object' ? readFraction(got) : readNumber(got);
  if (!v) return false;
  if (exactForm && atom.t === 'frac' && typeof got === 'object') {
    const w = got.w == null || got.w === '' ? 0n : big(got.w);
    return big(got.n) + w * big(got.d) === atom.v.n && big(got.d) === atom.v.d;
  }
  return same(atom.v, v);
}

/**
 * 채점. { correct, tags } — 맞음·틀림은 기록에만 쓰고 아이에게 보이지 않는다.
 * 모두 고르기(set): 빠뜨린 것이 있으면 missed-cases(경우 빠뜨리기의 표시),
 *   더 넣은 것이 있으면 extra, 그 문항이 조건 덫이면 one-condition-missed(조건 하나 놓치기의 표시)도 붙인다.
 */
export function gradeBank(item, response) {
  const spec = item?.spec ?? answerSpec(item);
  if (!spec || !response) return { correct: false, tags: [] };
  const atoms = spec.atoms;
  switch (spec.kind) {
    case 'number':
      return { correct: matches(atoms[0], response.x), tags: [] };
    case 'fraction':
      return { correct: matches(atoms[0], response), tags: [] };
    case 'choice':
    case 'set': {
      const got = spec.kind === 'choice' ? asList(response.picked ?? []) : asList(response.list ?? []);
      // 정답에 값이 같은 분수가 둘 이상이면(2/3과 4/6을 모두 적기) 꼴까지 견준다
      const exact = atoms.some((a, i) => atoms.some((b, j) => j > i && a.t === 'frac' && same(a.v, b.v)));
      const used = new Set();
      let missing = 0;
      for (const a of atoms) {
        const k = got.findIndex((g, i) => !used.has(i) && matches(a, g, exact));
        if (k < 0) missing += 1;
        else used.add(k);
      }
      const extra = got.length - used.size;
      const tags = [];
      if (missing) tags.push('missed-cases');
      if (extra) {
        tags.push('extra');
        if ((item.habits ?? []).includes('condition')) tags.push('one-condition-missed');
      }
      return { correct: !missing && !extra, tags };
    }
    case 'multi': {
      const got = asList(response.list ?? []);
      return { correct: atoms.every((a, i) => matches(a, got[i])), tags: [] };
    }
    default:
      return { correct: false, tags: [] };
  }
}

/** 몰라도 맞힐 확률 */
export function etaOf(item) {
  const spec = item?.spec;
  if (spec?.kind === 'choice') return spec.multi ? 0.1 : 1 / Math.max(2, spec.options.length);
  return ETA[item?.answerKind] ?? 0.05;
}

/**
 * 읽어 온 책 파일들을 앱이 쓰는 꼴로. 문항마다 답 꼴(spec)과 첫 풀이 날짜를 붙인다.
 * files: [{ book: {id}, items: [...] }]. figures: 받아 둔 그림 경로의 Set(없으면 모든 그림이 있다고 본다: 시험·개발용)
 */
/** 글에서 학년-학기 '3-2' 꼴을 찾는다. 없으면 null */
export function semOfText(text) {
  const m = /(중)?([1-6])-([12])(?!\d)/.exec(String(text ?? ''));
  return m ? `${m[1] ?? ''}${m[2]}-${m[3]}` : null;
}

export function makeBank(files,{ figures = null, loadedAt = null } = {}) {
  const items = [];
  const byId = {};
  const byPiece = {};
  for (const f of files ?? []) {
    const book = f?.book?.id;
    const current = f?.book?.current === true;
    if (!book || !Array.isArray(f.items)) continue;
    // 책의 학년-학기(진도와 성취도 화면이 단원 칸을 찾을 때 쓴다). book.grade가 없으면 책 이름의 "3-2" 꼴에서 읽는다
    const bookSem = semOfText(f.book.grade) ?? semOfText(f.book.title);
    for (const raw of f.items) {
      if (!raw?.id || byId[raw.id]) continue;
      const it = {
        id: raw.id,
        book,
        stage: raw.stage ?? '',
        unit: raw.unit ?? '',
        sem: semOfText(raw.grade) ?? bookSem,
        text: raw.text ?? '',
        figure: raw.figure ?? null,
        answerKind: raw.answerKind,
        answer: raw.answer,
        depth: Number(raw.depth) || 0,
        piece: raw.piece ?? null,
        face: raw.pieceFace ?? null,
        habits: [...(raw.habits ?? [])],
        first: raw.first ? { result: raw.first.result ?? null, day: firstDay(raw.first), until: serveDay(raw.first) } : null,
      };
      it.spec = answerSpec(it);
      it.eta = etaOf(it);
      // 앱에서 낼 수 있는가: 답 꼴이 되고, 지금 푸는 책(book.current)이 아니고, 그림이 필요하면 그림을 받아 두었다
      it.servable = !!it.spec && !current && (!it.figure || !figures || figures.has(it.figure));
      items.push(it);
      byId[it.id] = it;
      if (it.piece) (byPiece[it.piece] ??= []).push(it);
    }
  }
  return { items, byId, byPiece, count: items.length, servable: items.filter((x) => x.servable).length, loadedAt };
}

/** 계산 맥락에 문제은행을 붙인다(없으면 그대로). 판 짜기와 상태 계산이 ctx.bank를 본다 */
export function withBank(ctx, bank) {
  return bank ? { ...ctx, bank } : ctx;
}

/**
 * 이 문항을 오늘 원래 그대로 낼 수 있는가: 낼 수 있는 꼴이고, 첫 풀이(있으면)와 앱에서 마지막으로 낸 날(있으면)부터 28일이 지났다.
 */
export function canServe(item, today, lastSeen = null) {
  if (!item?.servable) return false;
  const days = [item.first ? item.first.until ?? item.first.day : null, lastSeen].filter(Boolean);
  return days.every((d) => daysBetween(d, today) >= BANK.repeatDays);
}

/** 조각·얼굴이 지도에 있는 문항인가 */
export function onMap(ctx, item) {
  return !!(item?.piece && ctx.pieces[item.piece] && FACES.includes(item.face));
}

/**
 * 문제집 첫 풀이를 근거로(설계 Q1·Q4). 맞음·틀림만 쓴다(덜 됨·안 풂·판단 보류는 틀린 증거가 아니다: 17.6절).
 *   - 조각이 있는 문항: 그 조각·얼굴의 근거(세기 0.6, 출처 "문제집")
 *   - 버릇이 붙은 문항의 틀림: 그 버릇의 증거(찾기 단계. 덫으로 재기는 앱이 한다)
 * 돌려주는 것: 날짜 순서의 근거 목록(state.js가 앱 답과 함께 시간 순서로 넣는다)
 */
export function bookEvidence(ctx, bank) {
  const out = [];
  for (const it of bank?.items ?? []) {
    const r = it.first?.result;
    if (r !== '맞음' && r !== '틀림') continue;
    const correct = r === '맞음';
    const placed = onMap(ctx, it);
    const habitHits = correct ? [] : it.habits.filter((h) => ctx.habits.some((x) => x.id === h));
    if (!placed && !habitHits.length) continue;
    out.push({
      src: 'book',
      gen: 'bank',
      bank: it.id,
      book: it.book,
      piece: placed ? it.piece : null,
      face: placed ? it.face : null,
      depth: it.depth,
      day: it.first.day,
      correct,
      weak: false,
      w: BANK.bookWeight,
      eta: it.eta,
      key: `bank:${it.id}`,
      tags: [],
      trapHabits: [],
      habitHits,
      scaffold: 0,
    });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || a.bank.localeCompare(b.bank));
}

/** 판 기록에 남기는 문제은행 문항(글은 남기지 않고 id만) */
export function bankItem(it, id) {
  return { id, gen: 'bank', bank: it.id, unit: null, view: 'bank', eta: it.eta, depth: it.depth, cards: [], params: { id: it.id } };
}
