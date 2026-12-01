// 아이 지도 화면과 네 면 칩. 학년-학기 계단(아래가 앞 학년) 위에 갈래별로 조각 칸을 놓고, 칸 안에 네 면 점을 둔다.
// 근거: 학습전략_설계.md 3.3절(진도선), 4.4절(아이 지도), 전략.md 17.6절 장치 1(네 면은 정보, 개수·점수·잃는 표시 없음).
// 점은 "근거 있음(거의·튼튼)"과 "아직 안 봄" 두 가지뿐이다. 칸을 누르면 이름과 네 면의 상태 말만 보인다(숫자·확률 없음).
import { FACES, askableFaces, semIndex } from '../core/mapdata.js';
import { pieceStatus } from '../core/state.js';

const h = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};

/** '4-2' → '4학년 2학기', '중1-1' → '중학교 1학년 1학기' */
export function gradeLabel(T, grade) {
  const m = /^(중)?(\d)-(\d)$/.exec(grade ?? '');
  if (!m) return grade ?? '';
  const tpl = m[1] ? T.map.middle : T.map.grade;
  return tpl.replace('{g}', m[2]).replace('{s}', m[3]);
}

const evidenced = (st) => st === 'near' || st === 'strong';

/** 네 면 점(근거 있음 / 아직 안 봄) */
function faceDots(T, faces) {
  const box = h('span', 'fdots');
  for (const f of FACES) {
    const d = h('span', evidenced(faces[f]) ? 'fdot on' : 'fdot');
    d.title = T.faces[f];
    box.append(d);
  }
  return box;
}

/**
 * 판 끝의 네 면 칩. faces: 얼굴 → 아이 상태, seenToday: 오늘 본 얼굴들.
 * 오늘 본 면은 진하게, 근거가 있는 면은 칠하고, 아직 안 본 면은 흐리게 둔다.
 */
export function faceChips(T, faces, seenToday = []) {
  const box = h('div', 'faces');
  for (const f of FACES) {
    const cls = ['face'];
    if (evidenced(faces[f])) cls.push('has');
    if (seenToday.includes(f)) cls.push('seen');
    box.append(h('span', cls.join(' '), T.faces[f]));
  }
  return box;
}

/**
 * 지도를 그린다. onPick(piece, faces)는 칸을 눌렀을 때.
 * 학교 진도선·교과 진도선은 그 학기 줄의 위쪽 테두리로 긋는다(그 줄까지가 진도선 아래).
 */
export function drawKidMap(box, ctx, cells, T, onPick) {
  const sems = [...new Set(Object.values(ctx.pieces).map((p) => p.sem).filter((s) => s != null))].sort((a, b) => b - a);
  const gradeOf = {};
  for (const p of Object.values(ctx.pieces)) if (p.sem != null) gradeOf[p.sem] ??= p.grade;
  const { school, course } = ctx.progress;
  const table = h('table', 'kidmap-table');
  const head = h('tr');
  head.append(h('th', 'sem-head'));
  for (const lane of ctx.lanes) head.append(h('th', 'lane-head', lane.name));
  const thead = h('thead');
  thead.append(head);
  const tbody = h('tbody');
  for (const sem of sems) {
    const grade = gradeOf[sem];
    const tr = h('tr', 'sem-row');
    const label = h('th', 'sem-label');
    label.append(h('span', 'sem-name', gradeLabel(T, grade)));
    if (semIndex(school) === sem) {
      tr.classList.add('line-school');
      label.append(h('span', 'line-tag school', T.map.school));
    }
    if (semIndex(course) === sem) {
      tr.classList.add('line-course');
      label.append(h('span', 'line-tag course', T.map.course));
    }
    tr.append(label);
    for (const lane of ctx.lanes) {
      const td = h('td', 'lane-cell');
      for (const id of ctx.pieceList) {
        const p = ctx.pieces[id];
        if (p.sem !== sem || p.lane !== lane.id) continue;
        const ps = pieceStatus(ctx, cells, id, true);
        const b = h('button', `ptile st-${ps.status}${askableFaces(ctx, id).length ? '' : ' no-items'}`);
        b.type = 'button';
        b.append(h('span', 'ptile-name', p.name), faceDots(T, ps.faces));
        b.addEventListener('click', () => onPick(id, ps.faces));
        td.append(b);
      }
      tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(thead, tbody);
  box.replaceChildren(table);
  // 처음에는 지금 배우는 곳(교과 진도선과 학교 진도선 사이)이 가운데 오게 내린다. 위쪽 학년은 올려서 본다
  const row = tbody.querySelector('.line-course') ?? tbody.querySelector('.line-school');
  if (row) box.scrollTop = Math.max(0, row.offsetTop - box.clientHeight / 3);
}
