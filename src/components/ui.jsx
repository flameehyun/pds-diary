// 여러 화면에서 같이 쓰는 작은 표시들입니다.
import { SECTION_COLORS, planColor } from '../lib/moods.js';

// 우선순위 4단계: 긴급(오늘 당장) → 높음 → 보통 → 낮음
export const PRIORITIES = ['긴급', '높음', '보통', '낮음'];
// 정렬용 순위: 긴급 0 … 낮음 3 (모르는 값은 맨 뒤)
export const prioRank = (p) => (PRIORITIES.includes(p) ? PRIORITIES.indexOf(p) : PRIORITIES.length);

// 우선순위 색 배지 (긴급 빨강 · 높음 주황 · 보통 파랑 · 낮음 회색)
export function PrioBadge({ value }) {
  const i = PRIORITIES.indexOf(value);
  if (i < 0) return null;
  return (
    <span className={`prio prio-${i}`} title={`우선순위 ${value}`}>
      {value}
    </span>
  );
}

// 입력 칸 옆의 필수 / 선택 표시
export const Req = () => <em className="req">필수</em>;
export const Opt = () => <em className="opt">선택</em>;

// 구역 제목 (Plan · Time · Do · Note · See · Diary)
export function SectionHead({ mark, title, htmlFor }) {
  const col = SECTION_COLORS[mark];
  return (
    <h2 className="sec-head" style={{ '--sec': col.c, '--sec-bg': col.bg }}>
      <span className="mark">{mark}</span>
      {htmlFor ? (
        <label htmlFor={htmlFor} className="serif h2">
          {title}
        </label>
      ) : (
        <span className="serif h2">{title}</span>
      )}
    </h2>
  );
}

// 할 일이 어느 분야 것인지 작은 색 표시로 보여 줍니다. 분야가 하나뿐이면 숨깁니다.
export function PlanTag({ plans, id }) {
  const p = plans.find((x) => x.id === id);
  if (!p || plans.length < 2) return null;
  const col = planColor(plans, id);
  return (
    <span className="plan-tag" style={{ color: col.c, background: col.bg }}>
      {p.title}
    </span>
  );
}

// 하나만 고르는 칩 묶음. 고른 걸 다시 누르면 onPick(같은 id)이 불리므로, 해제는 부르는 쪽에서 정합니다.
export function ChipGroup({ label, items, value, onPick, renderItem }) {
  return (
    <div className="chips" role="radiogroup" aria-label={label}>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          role="radio"
          aria-checked={value === it.id}
          className={value === it.id ? 'chip on' : 'chip'}
          onClick={() => onPick(it.id)}
        >
          {renderItem(it)}
        </button>
      ))}
    </div>
  );
}
