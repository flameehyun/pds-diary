import { useState } from 'react';
import * as api from '../lib/api.js';
import { daysBetween, fmtMinutes, shortDate } from '../lib/date.js';

// 스터디플래너식 요약: D-day, 오늘 공부 시간과 목표 진행률, 할 일 진행 (시간대는 옆 타임테이블에서)
function Ring({ pct }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(pct, 100));
  return (
    <svg width="64" height="64" viewBox="0 0 88 88" aria-hidden="true">
      <circle cx="44" cy="44" r={r} fill="none" stroke="var(--tint)" strokeWidth="9" />
      {p > 0 && (
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          stroke="var(--main)"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(p / 100) * c} ${c}`}
          transform="rotate(-90 44 44)"
        />
      )}
      <text x="44" y="49" textAnchor="middle" fontSize="17" fontWeight="700" fill="var(--ink)">
        {Math.round(pct)}%
      </text>
    </svg>
  );
}

const dLabel = (n) => (n > 0 ? `D-${n}` : n === 0 ? 'D-DAY' : `D+${-n}`);

export default function StudyBoard({ plan, plans, date, dayExecs, dayTasks, ddays, act }) {
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ title: '', target_date: '' });
  // 저장한 D-day가 없으면 계획 종료일을 대신 보여 줍니다.
  const list = ddays?.length ? ddays : [{ id: null, title: `${plan.title} 종료`, target_date: plan.period_end }];
  const save = async (e) => {
    e.preventDefault();
    if (!f.title.trim() || !f.target_date) return;
    const r = await act(() => api.addDday(f), 'D-day를 저장했어요.');
    if (r !== undefined) {
      setF({ title: '', target_date: '' });
      setAdding(false);
    }
  };
  // 하루 목표 = 이날 진행 중인 계획마다 (예상 시간 ÷ 기간 일수)를 더한 값
  const goalOf = (p) => p.estimated_minutes / Math.max(1, daysBetween(p.period_start, p.period_end) + 1);
  const active = plans.filter((p) => p.period_start <= date && date <= p.period_end);
  const goalPlans = active.length ? active : [plan];
  const dailyGoal = Math.max(1, Math.round(goalPlans.reduce((s, p) => s + goalOf(p), 0)));
  const studied = dayExecs.reduce((s, e) => s + e.actual_minutes, 0);
  const pct = (studied / dailyGoal) * 100;
  const done = dayTasks.filter((t) => t.is_done).length;
  const partial = dayTasks.filter((t) => !t.is_done && t.partial).length;

  return (
    <section className="board" aria-label="오늘의 공부 요약">
      <div className="board-top">
        <div className="dday">
          {list.map((d) => (
            <div key={d.id ?? 'plan'} className="dday-item">
              <span className="dday-num">{dLabel(daysBetween(date, d.target_date))}</span>
              <span className="small">
                {d.title} · {shortDate(d.target_date)}
              </span>
              {d.id && (
                <button
                  className="dday-x"
                  aria-label={`${d.title} D-day 지우기`}
                  onClick={() => act(() => api.deleteDday(d.id))}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          {ddays === null ? (
            <p className="small dday-hint">D-day를 저장하려면 Supabase에서 002_ddays.sql을 한 번 실행해 주세요.</p>
          ) : adding ? (
            <form className="dday-form" onSubmit={save}>
              <input
                className="input"
                value={f.title}
                onChange={(e) => setF({ ...f, title: e.target.value })}
                maxLength={60}
                required
                placeholder="예: AICE 시험"
                aria-label="D-day 이름"
              />
              <input
                className="input"
                type="date"
                value={f.target_date}
                onChange={(e) => setF({ ...f, target_date: e.target.value })}
                required
                aria-label="D-day 날짜"
              />
              <button className="btn" type="submit">
                저장
              </button>
              <button className="btn ghost" type="button" onClick={() => setAdding(false)}>
                취소
              </button>
            </form>
          ) : (
            <button className="dday-add" onClick={() => setAdding(true)}>
              + D-day 추가
            </button>
          )}
        </div>
        <div className="board-stat">
          <Ring pct={pct} />
          <div>
            <p className="small muted">오늘 공부</p>
            <p className="stat-big">{fmtMinutes(studied)}</p>
            <p className="small muted">하루 목표 {fmtMinutes(dailyGoal)}</p>
          </div>
        </div>
        <div className="board-stat col">
          <p className="small muted">오늘 할 일</p>
          <p className="stat-big">
            {done}
            <span className="stat-sub"> / {dayTasks.length}</span>
          </p>
          <div className="seg" aria-hidden="true">
            {dayTasks.map((t) => (
              <span key={t.id} className={t.is_done ? 'on' : t.partial ? 'half' : ''} />
            ))}
          </div>
          <p className="small muted">{partial ? `△ ${partial}개 일부만 함` : '✓ 끝낸 일만 셉니다'}</p>
        </div>
      </div>
      <p className="small muted">
        하루 목표 = {goalPlans.length > 1 ? '진행 중인 계획들의 ' : ''}계획 예상 시간 ÷ 기간 일수
        {goalPlans.length > 1 ? ' 합' : ''}
      </p>
    </section>
  );
}
