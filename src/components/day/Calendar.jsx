import { useState } from 'react';
import { addDays, monthCells, todayKST } from '../../lib/date.js';
import { moodOf, weatherOf } from '../../lib/moods.js';

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

// 기본은 한 달 전체, 버튼을 누르면 이번 주 한 줄만 보여 줍니다.
export default function Calendar({ date, setDate, recorded, entryByDate }) {
  const [open, setOpen] = useState(true);
  const { y, mo, cells } = monthCells(date);
  const today = todayKST();
  const count = cells.filter((d) => d && recorded.has(d)).length;
  const weekStart = addDays(date, -new Date(`${date}T00:00:00Z`).getUTCDay());
  const shown = open ? cells : Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return (
    <section className="card cal-card" aria-label="기록 달력">
      <div className="split">
        <p className="h3">
          {open ? `${y}년 ${mo}월` : `${mo}월 이번 주`} <span className="small muted">· 이번 달 기록 {count}일</span>
        </p>
        <button className="link" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? '한 주만 보기' : '한 달 보기'}
        </button>
      </div>
      <div className="cal-head">
        {DOW.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="cal">{shown.map((d, i) => (d ? renderDay(d) : <span key={`b${i}`} />))}</div>
    </section>
  );

  // 날짜 칸 하나: 기분 색으로 칠하고, 날씨 아이콘과 기록 점을 붙입니다.
  function renderDay(d) {
    const has = recorded.has(d);
    const entry = entryByDate[d];
    const mood = entry?.mood ? moodOf(entry.mood) : null;
    const weather = weatherOf(entry?.weather);
    const cls = `cal-day${has ? ' has' : ''}${d === date ? ' sel' : ''}${d === today ? ' today' : ''}`;
    return (
      <button
        key={d}
        onClick={() => setDate(d)}
        aria-current={d === date ? 'date' : undefined}
        aria-label={`${d} ${has ? '기록 있음' : '기록 없음'}`}
        className={cls}
        style={has && mood ? { '--cell': mood.tint } : undefined}
      >
        <span>{Number(d.slice(8))}</span>
        {weather && (
          <span className="cal-wx" aria-hidden="true">
            {weather.icon}
          </span>
        )}
        <span
          className="dot"
          style={{ background: has ? (mood ? mood.main : '#9AA1AF') : 'transparent' }}
          aria-hidden="true"
        />
      </button>
    );
  }
}
