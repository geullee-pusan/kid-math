// 버릇 상태(Q4). 답의 틀린 생각 표시(tags)와 덫 문항 기록에서 버릇마다 상태를 다시 계산한다. 순수 함수.
// 근거: 학습전략_설계.md 2.4절(찾기 → 이름 붙이기 → 덫으로 재기 → 비계로 고치기 → 비계 거두기 → 다시 확인), 4.2절,
//       data/map/habits.json의 rules. 숫자는 임시.
//
// 상태: none(근거 없음) → candidate 후보 → present 있음 → reduced 줄어듦 → fixed 고쳐짐
//   후보: 같은 버릇의 증거(표시)가 두 번 이상이고, 서로 다른 조각이나 다른 날에서 나옴
//   있음: 후보 뒤 덫 문항에서 한 번 더 걸림. 비계는 가장 강한 단계(보통 2)로 시작
//   비계 거두기: 있음일 때 비계를 쓴 덫 문항에서 세 번 잇달아 피하면 한 단계 줄임. 걸리면 한 단계 되돌림
//   줄어듦: 비계 0에서 다른 날 덫을 두 번 피함
//   고쳐짐: 줄어듦 뒤 FIX_DAYS일이 지나서도 피함. 고쳐짐·줄어듦에서 다시 걸리면 있음(비계 1)으로 돌아간다
// "걸림" = 덫 문항에서 그 버릇의 표시가 붙음. "피함" = 덫 문항을 맞힘. 덫 문항을 다른 까닭으로 틀리면 어느 쪽도 아니다.

export const HABIT_RULES = {
  candidateHits: 2,
  fadeRun: 3,
  reducedDays: 2,
  fixDays: 14, // 2~3주(임시: 2주)
  recheckDays: 30, // 고쳐진 버릇도 한 달에 한 번 덫 문항으로 본다
};

function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/**
 * answers: state.js collectEntries의 답(시간 순서). { gen, piece, day, correct, tags, trapHabits, scaffold }
 * 돌려주는 것: 버릇 id → { id, name, state, scaffold, traps, caught, rate, hits, last, lastTrap }
 */
export function computeHabits(answers, ctx) {
  const out = {};
  for (const h of ctx.habits) {
    const tagSet = new Set(h.tags);
    const st = { id: h.id, name: h.name, state: 'none', scaffold: 0, traps: 0, caught: 0, rate: null, hits: 0, bookHits: 0, last: null, lastTrap: null, run: 0, cleanDays: [], reducedDay: null };
    const evid = [];
    for (const e of answers) {
      const isTrap = (e.trapHabits ?? []).includes(h.id);
      // 증거: 채점 표시(tags), 또는 문제집 첫 풀이에서 그 버릇의 덫이 붙은 문항을 틀림(habitHits, 찾기 단계 2.4절 1번)
      const hit = (e.tags ?? []).some((t) => tagSet.has(t)) || (e.habitHits ?? []).includes(h.id);
      if (!isTrap && !hit) continue;
      st.last = e.day;
      if (hit) {
        st.hits += 1;
        if (e.src === 'book') st.bookHits += 1;
        evid.push({ where: e.piece ?? e.bank ?? e.gen, day: e.day });
      }
      if (isTrap) {
        st.traps += 1;
        st.lastTrap = e.day;
        if (hit) st.caught += 1;
      }
      const avoided = isTrap && !hit && e.correct;
      switch (st.state) {
        case 'none':
          if (hit && evid.length >= HABIT_RULES.candidateHits && (new Set(evid.map((x) => x.where)).size >= 2 || new Set(evid.map((x) => x.day)).size >= 2)) st.state = 'candidate';
          break;
        case 'candidate':
          if (isTrap && hit) {
            st.state = 'present';
            st.scaffold = h.maxScaffold;
            st.run = 0;
            st.cleanDays = [];
          }
          break;
        case 'present':
          if (isTrap && hit) {
            st.scaffold = Math.min(h.maxScaffold, st.scaffold + 1);
            st.run = 0;
            st.cleanDays = [];
          } else if (avoided) {
            if (st.scaffold > 0) {
              // 비계를 쓴 덫 문항만 센다. 비계를 그릴 수 있는 덫 문항이 없는 버릇은 그냥 피한 것도 센다.
              if (e.scaffold > 0 || !h.scaffoldable) st.run += 1;
              if (st.run >= HABIT_RULES.fadeRun) {
                st.scaffold -= 1;
                st.run = 0;
              }
            } else {
              if (!st.cleanDays.includes(e.day)) st.cleanDays.push(e.day);
              if (st.cleanDays.length >= HABIT_RULES.reducedDays) {
                st.state = 'reduced';
                st.reducedDay = e.day;
              }
            }
          }
          break;
        case 'reduced':
        case 'fixed':
          if (isTrap && hit) {
            st.state = 'present';
            st.scaffold = Math.min(h.maxScaffold, 1);
            st.run = 0;
            st.cleanDays = [];
          } else if (avoided && st.state === 'reduced' && daysBetween(st.reducedDay, e.day) >= HABIT_RULES.fixDays) {
            st.state = 'fixed';
          }
          break;
        default:
          break;
      }
    }
    st.rate = st.traps ? st.caught / st.traps : null;
    delete st.run;
    delete st.cleanDays;
    out[h.id] = st;
  }
  return out;
}

/**
 * 오늘의 판에 낼 덫 문항의 버릇 하나(설계 4.3절). 없으면 null.
 * 차례: 있음·줄어듦 → 후보(두 판 안에 이름 붙이기 위해 한 번 더 본다) → 한 달이 지난 고쳐짐 → 앱에서 한 번도 재지 않은 버릇(찾기)
 *   → 그 밖에 덫 문항이 있는 버릇(덫 칸은 판마다 늘 하나: 5단계, 지금모양.md "고칠 곳")
 * 같은 차례 안에서는 덫을 본 지 오래된 것부터.
 */
export function pickTrapHabit(habits, ctx, today) {
  const usable = ctx.habits.filter((h) => h.trapGens.length && habits[h.id]);
  const old = (a, b) => String(habits[a.id].lastTrap ?? '').localeCompare(String(habits[b.id].lastTrap ?? '')) || a.id.localeCompare(b.id);
  const tiers = [
    usable.filter((h) => ['present', 'reduced'].includes(habits[h.id]?.state)),
    usable.filter((h) => habits[h.id]?.state === 'candidate'),
    usable.filter((h) => habits[h.id]?.state === 'fixed' && (!habits[h.id].lastTrap || daysBetween(habits[h.id].lastTrap, today) >= HABIT_RULES.recheckDays)),
    usable.filter((h) => habits[h.id]?.state === 'none' && habits[h.id].traps === 0),
    usable,
  ];
  for (const t of tiers) {
    if (!t.length) continue;
    const h = [...t].sort(old)[0];
    const s = habits[h.id];
    return { habit: h.id, scaffold: s.state === 'present' ? s.scaffold : 0, state: s.state };
  }
  return null;
}
