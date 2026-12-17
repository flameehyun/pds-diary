import { useMemo, useState } from 'react';
import { addDays, dayLabel, fmtMinutes, toKstDate, toKstTime, todayKST } from '../lib/date.js';
import { conditionOf, moodOf, planColor, weatherOf } from '../lib/moods.js';
import { PlanTag, PrioBadge } from './ui.jsx';

// 누적 기록: 분야별로 쌓인 시간·끝낸 일, 공부 잔디, 날짜별로 내가 한 일을 한 화면에 모아 봅니다.
const WEEKS = 12;

export default function History({ plans, data, goDay }) {
  const [only, setOnly] = useState('all');
  const today = todayKST();

  const taskById = useMemo(() => Object.fromEntries(data.tasks.map((t) => [t.id, t])), [data.tasks]);
  const inScope = (taskId) => taskById[taskId] && (only === 'all' || taskById[taskId].plan_id === only);
  const execs = data.executions.filter((e) => inScope(e.task_id));
  const comps = data.completions.filter((c) => !c.canceled_at && inScope(c.task_id));
  const reviews = data.reviews.filter((r) => only === 'all' || r.plan_id === only);
  const entryByDate = Object.fromEntries(data.dayEntries.map((d) => [d.entry_date, d]));

  // 날짜별로 모으기
  const days = useMemo(() => {
    const m = new Map();
    const day = (d) => {
      if (!m.has(d)) m.set(d, { date: d, minutes: 0, execs: [], done: [], reviews: [], keywords: 0 });
      return m.get(d);
    };
    execs.forEach((e) => {
      const g = day(toKstDate(e.started_at));
      g.minutes += e.actual_minutes;
      g.execs.push(e);
    });
    comps.forEach((c) => day(toKstDate(c.completed_at)).done.push(c));
    reviews.forEach((r) => day(r.review_date).reviews.push(r));
    if (only === 'all') {
      data.keywords.forEach((k) => {
        day(k.entry_date).keywords += 1;
      });
      data.dayEntries.forEach((d) => {
        if (d.diary?.trim() || d.weather || d.condition) day(d.entry_date);
      });
    }
    return [...m.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [execs, comps, reviews, only, data.keywords, data.dayEntries]);

  const minutesByDate = Object.fromEntries(days.map((d) => [d.date, d.minutes]));
  const totalMin = execs.reduce((s, e) => s + e.actual_minutes, 0);
  const recordedDays = days.length;

  // 연속 기록: 오늘(오늘 기록이 없으면 어제)부터 거꾸로 기록이 이어진 날 수
  const recordedSet = new Set(days.map((d) => d.date));
  let streak = 0;
  for (let d = recordedSet.has(today) ? today : addDays(today, -1); recordedSet.has(d); d = addDays(d, -1)) streak += 1;

  // 잔디: 최근 WEEKS주, 일요일 시작
  const lastSunday = addDays(today, -new Date(`${today}T00:00:00Z`).getUTCDay());
  const start = addDays(lastSunday, -7 * (WEEKS - 1));
  const grid = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i)));
  const level = (m) => (!m ? 0 : m < 30 ? 1 : m < 60 ? 2 : m < 120 ? 3 : 4);

  const perPlan = plans.map((p) => {
    const ts = data.tasks.filter((t) => t.plan_id === p.id);
    const done = ts.filter((t) => t.is_done).length;
    const min = data.executions
      .filter((e) => taskById[e.task_id]?.plan_id === p.id)
      .reduce((s, e) => s + e.actual_minutes, 0);
    return {
      p,
      col: planColor(plans, p.id),
      total: ts.length,
      done,
      min,
      reviews: data.reviews.filter((r) => r.plan_id === p.id).length,
    };
  });
  const maxMin = Math.max(1, ...perPlan.map((x) => x.min));

  return (
    <div className="stack">
      <section className="board">
        <div className="split">
          <h1 className="serif h1">누적 기록</h1>
          <div className="chips" role="radiogroup" aria-label="분야 고르기">
            <button
              role="radio"
              aria-checked={only === 'all'}
              className={only === 'all' ? 'chip on' : 'chip'}
              onClick={() => setOnly('all')}
            >
              전체
            </button>
            {plans.map((p) => (
              <button
                key={p.id}
                role="radio"
                aria-checked={only === p.id}
                className={only === p.id ? 'chip on' : 'chip'}
                onClick={() => setOnly(p.id)}
              >
                <span className="dot" style={{ background: planColor(plans, p.id).c }} aria-hidden="true" />
                {p.title}
              </button>
            ))}
          </div>
        </div>
        <div className="hist-stats">
          <div className="hist-stat">
            <span className="small muted">누적 시간</span>
            <strong>{fmtMinutes(totalMin)}</strong>
          </div>
          <div className="hist-stat">
            <span className="small muted">끝낸 일</span>
            <strong>{comps.length}개</strong>
          </div>
          <div className="hist-stat">
            <span className="small muted">기록한 날</span>
            <strong>{recordedDays}일</strong>
          </div>
          <div className="hist-stat">
            <span className="small muted">연속 기록</span>
            <strong>{streak}일</strong>
          </div>
        </div>
        <div className="grass-wrap">
          <div className="grass" role="img" aria-label={`최근 ${WEEKS}주 날짜별 기록 시간`}>
            {grid.map((week) => (
              <div key={week[0]} className="grass-col">
                {week.map((d) => (
                  <button
                    key={d}
                    className={`grass-cell l${level(minutesByDate[d])}${d === today ? ' today' : ''}`}
                    disabled={d > today}
                    title={`${dayLabel(d)} · ${minutesByDate[d] ?? 0}분`}
                    aria-label={`${d} ${minutesByDate[d] ?? 0}분`}
                    onClick={() => goDay(d)}
                  />
                ))}
              </div>
            ))}
          </div>
          <p className="small muted grass-legend">
            적음 <span className="grass-cell l1" />
            <span className="grass-cell l2" />
            <span className="grass-cell l3" />
            <span className="grass-cell l4" /> 많음 · 칸을 누르면 그날 페이지로
          </p>
        </div>
      </section>

      <section className="hist-plans">
        {perPlan.map(({ p, col, total, done, min, reviews: rv }) => (
          <button
            key={p.id}
            className="hist-plan"
            style={{ '--pc': col.c, '--pbg': col.bg }}
            onClick={() => setOnly(p.id)}
            aria-pressed={only === p.id}
          >
            <span className="hist-plan-title">
              <span className="dot" style={{ background: col.c }} aria-hidden="true" />
              {p.title}
            </span>
            <span className="small muted">
              {p.period_start} ~ {p.period_end} · 계획 v{p.current_version}
            </span>
            <span className="hist-plan-num">{fmtMinutes(min)}</span>
            <span className="bar">
              <span style={{ width: `${(min / maxMin) * 100}%`, background: col.c }} />
            </span>
            <span className="small">
              끝낸 일 {done} / {total} · 회고 {rv}개
            </span>
          </button>
        ))}
      </section>

      <section className="paper">
        <h2 className="serif h2">
          분야별 할 일 <span className="small muted">{only === 'all' ? '분야를 누르면 펼쳐져요' : '고른 분야'}</span>
        </h2>
        <div className="hist-tasks">
          {perPlan
            .filter(({ p }) => only === 'all' || p.id === only)
            .map(({ p, col }) => {
              const ts = data.tasks
                .filter((t) => t.plan_id === p.id)
                .sort(
                  (x, y) =>
                    Number(x.is_done) - Number(y.is_done) || x.due_date.localeCompare(y.due_date) || x.no - y.no,
                );
              const left = ts.filter((t) => !t.is_done).length;
              return (
                <details
                  key={p.id}
                  className="hist-tgroup"
                  open={only !== 'all'}
                  style={{ '--pc': col.c, '--pbg': col.bg }}
                >
                  <summary>
                    <span className="dot" style={{ background: col.c }} aria-hidden="true" />
                    {p.title}{' '}
                    <span className="small muted">
                      · 남은 일 {left} / 전체 {ts.length}
                    </span>
                  </summary>
                  {ts.length === 0 && <p className="small muted">아직 이 분야에 적은 할 일이 없어요.</p>}
                  {ts.map((t) => {
                    const st = t.is_done
                      ? ['done', '완료']
                      : t.is_late
                        ? ['late', '밀림']
                        : t.partial
                          ? ['part', '일부']
                          : ['todo', '할 일'];
                    return (
                      <div key={t.id} className="hist-item">
                        <span className={`tstat ${st[0]}`}>{st[1]}</span>
                        <div className="grow">
                          <p className={t.is_done ? 'task-title done' : ''}>
                            <PrioBadge value={t.priority} /> T-{t.no} {t.title}
                          </p>
                          <p className="small muted">
                            마감 {dayLabel(t.due_date)} · 예상 {t.estimated_minutes}분 · 실제 {t.actual_minutes}분
                            {t.has_blocker ? ' · 막힘 있었음' : ''}
                          </p>
                          {t.comment && <p className="small muted">💬 {t.comment}</p>}
                        </div>
                        <button className="link" onClick={() => goDay(t.due_date)}>
                          그날 →
                        </button>
                      </div>
                    );
                  })}
                </details>
              );
            })}
        </div>
      </section>

      <section className="paper">
        <h2 className="serif h2">
          날짜별로 쌓인 기록 <span className="small muted">{days.length}일 · 최근 순</span>
        </h2>
        {days.length === 0 && (
          <p className="muted">아직 쌓인 기록이 없어요. 오늘 페이지에서 실행 기록이나 완료를 남기면 여기에 모여요.</p>
        )}
        <div className="hist-days">
          {days.map((g) => {
            const e = entryByDate[g.date];
            const w = weatherOf(e?.weather);
            const c = conditionOf(e?.condition);
            const m = e?.mood ? moodOf(e.mood) : null;
            return (
              <article key={g.date} className="hist-day" style={m ? { '--dm': m.main } : undefined}>
                <header className="split">
                  <p className="h3">
                    {dayLabel(g.date)} {w && <span title={w.name}>{w.icon}</span>}{' '}
                    {c && <span title={`컨디션 ${c.name}`}>{c.icon}</span>}
                    {m && <span className="small muted"> · 기분 {m.name}</span>}
                  </p>
                  <div className="row-form">
                    <span className="pill-soft">{fmtMinutes(g.minutes)}</span>
                    <button className="link" onClick={() => goDay(g.date)}>
                      그날 페이지 →
                    </button>
                  </div>
                </header>
                {g.done.map((cp) => {
                  const t = taskById[cp.task_id];
                  return (
                    <div key={cp.id} className="hist-item">
                      <span className="hist-mark done" aria-hidden="true">
                        ✓
                      </span>
                      <div className="grow">
                        <p>
                          <PlanTag plans={plans} id={t.plan_id} />
                          {t.title}
                        </p>
                        {t.comment && <p className="small muted">💬 {t.comment}</p>}
                      </div>
                    </div>
                  );
                })}
                {g.execs
                  .slice()
                  .sort((a, b) => a.started_at.localeCompare(b.started_at))
                  .map((ex) => {
                    const t = taskById[ex.task_id];
                    return (
                      <div key={ex.id} className="hist-item">
                        <span className="hist-mark" aria-hidden="true">
                          ●
                        </span>
                        <div className="grow">
                          <p className="small">
                            {toKstTime(ex.started_at)}–{toKstTime(ex.ended_at)} · {ex.actual_minutes}분 ·{' '}
                            <PlanTag plans={plans} id={t.plan_id} />
                            {t.title}
                          </p>
                          {ex.blocker && <p className="small warn">막힘 · {ex.blocker}</p>}
                        </div>
                      </div>
                    );
                  })}
                {g.reviews.map((r) => (
                  <p key={r.id} className="note-box small">
                    회고 R-{r.no} · 개선점: <strong>{r.improvement}</strong>
                    {r.applied_version ? ` → 계획 v${r.applied_version}에 반영` : ''}
                  </p>
                ))}
                {(g.keywords > 0 || e?.diary?.trim()) && (
                  <p className="small muted">
                    {g.keywords > 0 ? `키워드 ${g.keywords}개` : ''}
                    {g.keywords > 0 && e?.diary?.trim() ? ' · ' : ''}
                    {e?.diary?.trim()
                      ? `일기: ${e.diary.trim().slice(0, 60)}${e.diary.trim().length > 60 ? '…' : ''}`
                      : ''}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
