import * as api from '../../lib/api.js';
import { addDays, longTitle, todayKST } from '../../lib/date.js';
import { CONDITIONS, MOODS, WEATHERS } from '../../lib/moods.js';
import { ChipGroup, Opt } from '../ui.jsx';

// 페이지 머리: 날짜 이동 + 기분 · 날씨 · 컨디션 (모두 선택, 다시 누르면 해제)
export default function DayHeader({ date, setDate, plan, entry, act }) {
  const today = todayKST();

  // 같은 걸 다시 누르면 null로 저장해서 선택을 지웁니다.
  const toggleField = (field) => (id) =>
    act(() => api.upsertDayEntry({ entry_date: date, [field]: entry?.[field] === id ? null : id }));

  const iconChip = (x) => (
    <>
      <span aria-hidden="true">{x.icon}</span>
      {x.name}
    </>
  );

  return (
    <header className="page-head">
      <div className="date-nav">
        <button className="round" onClick={() => setDate(addDays(date, -1))} aria-label="이전 날">
          ‹
        </button>
        <div>
          <h1 className="serif h1">{longTitle(date)}</h1>
          <p className="small muted">
            {date === today ? '오늘 · ' : ''}
            {plan.title} · 계획 v{plan.current_version}
          </p>
        </div>
        <button className="round" onClick={() => setDate(addDays(date, 1))} aria-label="다음 날">
          ›
        </button>
      </div>

      <div className="day-meta">
        <MetaRow label="기분">
          <ChipGroup
            label="이날 기분 (페이지 색이 바뀌어요)"
            items={MOODS}
            value={entry?.mood}
            onPick={toggleField('mood')}
            renderItem={(m) => (
              <>
                <span className="dot" style={{ background: m.main }} aria-hidden="true" />
                {m.name}
              </>
            )}
          />
        </MetaRow>
        <MetaRow label="날씨">
          <ChipGroup
            label="이날 날씨"
            items={WEATHERS}
            value={entry?.weather}
            onPick={toggleField('weather')}
            renderItem={iconChip}
          />
        </MetaRow>
        <MetaRow label="컨디션">
          <ChipGroup
            label="이날 컨디션"
            items={CONDITIONS}
            value={entry?.condition}
            onPick={toggleField('condition')}
            renderItem={iconChip}
          />
        </MetaRow>
        <p className="small muted">고르지 않아도 돼요. 고른 걸 한 번 더 누르면 선택이 풀려요.</p>
      </div>
    </header>
  );
}

function MetaRow({ label, children }) {
  return (
    <div className="meta-row">
      <span className="meta-label">
        {label} <Opt />
      </span>
      {children}
    </div>
  );
}
