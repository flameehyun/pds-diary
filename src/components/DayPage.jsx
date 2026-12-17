import { useEffect, useMemo, useState } from 'react';
import * as api from '../lib/api.js';
import { addDays, dayLabel, kstISO, longTitle, minutesBetween, monthCells, shortDate, toKstDate, toKstTime, todayKST } from '../lib/date.js';
import { CONDITIONS, MOODS, SECTION_COLORS, WEATHERS, moodOf, planColor, weatherOf } from '../lib/moods.js';
import { CheckButton, TaskComment, TaskForm, taskMeta, useCompletion } from './TaskBits.jsx';
import StudyBoard from './StudyBoard.jsx';
import TimeTable from './TimeTable.jsx';

// 기본은 이번 주 한 줄만, 버튼을 누르면 한 달 전체가 펼쳐집니다.
function Calendar({ date, setDate, recorded, entryByDate }) {
  const [open, setOpen] = useState(false);
  const { y, mo, cells } = monthCells(date);
  const today = todayKST();
  const count = cells.filter((d) => d && recorded.has(d)).length;
  const weekStart = addDays(date, -new Date(`${date}T00:00:00Z`).getUTCDay());
  const shown = open ? cells : Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  return (
    <section className="card cal-card" aria-label="기록 달력">
      <div className="split">
        <p className="h3">{open ? `${y}년 ${mo}월` : `${mo}월 이번 주`} <span className="small muted">· 이번 달 기록 {count}일</span></p>
        <button className="link" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? '한 주만 보기' : '한 달 보기'}</button>
      </div>
      <div className="cal-head">{['일', '월', '화', '수', '목', '금', '토'].map((d) => <span key={d}>{d}</span>)}</div>
      <div className="cal">
        {shown.map((d, i) => {
          if (!d) return <span key={`b${i}`} />;
          const has = recorded.has(d);
          const m = entryByDate[d]?.mood ? moodOf(entryByDate[d].mood) : null;
          return (
            <button key={d} onClick={() => setDate(d)} aria-current={d === date ? 'date' : undefined}
              aria-label={`${d} ${has ? '기록 있음' : '기록 없음'}`}
              className={`cal-day${d === date ? ' sel' : ''}${d === today ? ' today' : ''}`}
              style={has ? { background: m ? m.tint : '#F1F2F4' } : undefined}>
              <span>{Number(d.slice(8))}</span>
              {weatherOf(entryByDate[d]?.weather) && <span className="cal-wx" aria-hidden="true">{weatherOf(entryByDate[d].weather).icon}</span>}
              <span className="dot" style={{ background: has ? (m ? m.main : '#9AA1AF') : 'transparent' }} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function SectionHead({ mark, title, htmlFor }) {
  const col = SECTION_COLORS[mark];
  return (
    <h2 className="sec-head" style={{ '--sec': col.c, '--sec-bg': col.bg }}>
      <span className="mark">{mark}</span>
      {htmlFor ? <label htmlFor={htmlFor} className="serif h2">{title}</label> : <span className="serif h2">{title}</span>}
    </h2>
  );
}

// 할 일이 어느 계획 것인지 작은 색 표시로 보여 줍니다.
export function PlanTag({ plans, id }) {
  const p = plans.find((x) => x.id === id);
  if (!p || plans.length < 2) return null;
  const col = planColor(plans, id);
  return <span className="plan-tag" style={{ color: col.c, background: col.bg }}>{p.title}</span>;
}

export default function DayPage({ plan, plans, data, date, setDate, entryByDate, act, notify, openBook }) {
  const today = todayKST();
  const entry = entryByDate[date];
  const { toggle } = useCompletion(act, notify);
  const [editing, setEditing] = useState(null);
  const [taskPlan, setTaskPlan] = useState('all');
  const taskById = useMemo(() => Object.fromEntries(data.tasks.map((t) => [t.id, t])), [data.tasks]);

  const recorded = useMemo(() => {
    const s = new Set();
    data.executions.forEach((e) => s.add(toKstDate(e.started_at)));
    data.reviews.forEach((r) => s.add(r.review_date));
    data.keywords.forEach((k) => s.add(k.entry_date));
    data.dayEntries.forEach((d) => { if (d.diary.trim()) s.add(d.entry_date); });
    return s;
  }, [data]);

  // Plan
  const pledge = data.reviews.find((r) => r.plan_id === plan.id && r.review_date < date);
  const dayTasks = data.tasks
    .filter((t) => t.due_date === date || (date === today && t.is_late))
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.no - b.no);

  const shownTasks = taskPlan === 'all' ? dayTasks : dayTasks.filter((t) => t.plan_id === taskPlan);

  // Do
  const dayExecs = data.executions.filter((e) => toKstDate(e.started_at) === date && taskById[e.task_id])
    .sort((a, b) => a.started_at.localeCompare(b.started_at));
  const openTasks = data.tasks.filter((t) => !t.is_done);
  const [ex, setEx] = useState({ task_id: '', start: '19:00', end: '20:00', blocker: '' });
  const exMin = minutesBetween(ex.start, ex.end);
  const saveExec = async (e) => {
    e.preventDefault();
    const taskId = ex.task_id || openTasks[0]?.id;
    if (!taskId || exMin <= 0) { notify('할 일과 시작·종료 시각을 확인해 주세요.'); return; }
    const r = await act(() => api.createExecution({ task_id: taskId, started_at: kstISO(date, ex.start), ended_at: kstISO(date, ex.end), blocker: ex.blocker }), '실행 기록을 남겼어요.');
    if (r !== undefined) setEx({ ...ex, blocker: '' });
  };

  // Note
  const dayKeywords = data.keywords.filter((k) => k.entry_date === date);
  const [kw, setKw] = useState({ word: '', note: '' });
  const addKw = async (e) => {
    e.preventDefault();
    if (!kw.word.trim()) return;
    const r = await act(() => api.addKeyword({ entry_date: date, ...kw }), '키워드를 정리했어요.');
    if (r !== undefined) setKw({ word: '', note: '' });
  };

  // See
  const dayMinutes = dayExecs.reduce((s, e) => s + e.actual_minutes, 0);
  const dayBlocks = dayExecs.filter((e) => e.blocker).length;
  const dayDone = data.completions.filter((c) => !c.canceled_at && toKstDate(c.completed_at) === date).length;
  const dayReview = data.reviews.find((r) => r.plan_id === plan.id && r.review_date === date);
  const [rv, setRv] = useState({ body: '', improvement: '', new_estimated_minutes: '', new_success_criteria: '' });
  const saveRv = async (e) => {
    e.preventDefault();
    if (!rv.improvement.trim()) { notify('다음 계획에 반영할 개선점 한 줄을 적어 주세요.'); return; }
    const r = await act(() => api.saveReview(plan.id, { review_date: date, ...rv }), (res) => `회고를 저장하고 계획 v${res.applied_version}에 반영했어요.`);
    if (r !== undefined) setRv({ body: '', improvement: '', new_estimated_minutes: '', new_success_criteria: '' });
  };

  // Diary
  const [diary, setDiary] = useState(entry?.diary ?? '');
  useEffect(() => { setDiary(entry?.diary ?? ''); setEditing(null); }, [date, entry?.diary]);
  const saveDiary = () => {
    if ((entry?.diary ?? '') === diary) return;
    act(() => api.upsertDayEntry({ entry_date: date, diary }), '일기를 저장했어요.');
  };
  const setMood = (id) => act(() => api.upsertDayEntry({ entry_date: date, mood: entry?.mood === id ? null : id }));
  // 같은 걸 다시 누르면 선택을 지웁니다.
  const setDayField = (field, id) => act(() => api.upsertDayEntry({ entry_date: date, [field]: entry?.[field] === id ? null : id }));

  return (
    <div className="stack">
      <StudyBoard plan={plan} plans={plans} date={date} dayExecs={dayExecs} dayTasks={dayTasks} ddays={data.ddays} act={act} />
      <Calendar date={date} setDate={setDate} recorded={recorded} entryByDate={entryByDate} />

      <article className="paper">
        <header className="page-head">
          <div className="date-nav">
            <button className="round" onClick={() => setDate(addDays(date, -1))} aria-label="이전 날">‹</button>
            <div>
              <h1 className="serif h1">{longTitle(date)}</h1>
              <p className="small muted">{date === today ? '오늘 · ' : ''}{plan.title} · 계획 v{plan.current_version}</p>
            </div>
            <button className="round" onClick={() => setDate(addDays(date, 1))} aria-label="다음 날">›</button>
          </div>
          <div className="day-meta">
            <div className="meta-row">
              <span className="meta-label">기분 <em className="opt">선택</em></span>
              <div className="chips" role="radiogroup" aria-label="이날 기분 (페이지 색이 바뀌어요)">
                {MOODS.map((m) => (
                  <button key={m.id} role="radio" aria-checked={entry?.mood === m.id} onClick={() => setMood(m.id)}
                    className={entry?.mood === m.id ? 'chip on' : 'chip'} style={entry?.mood === m.id ? { borderColor: m.main, background: m.tint } : undefined}>
                    <span className="dot" style={{ background: m.main }} aria-hidden="true" />{m.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="meta-row">
              <span className="meta-label">날씨 <em className="opt">선택</em></span>
              <div className="chips" role="radiogroup" aria-label="이날 날씨">
                {WEATHERS.map((w) => (
                  <button key={w.id} role="radio" aria-checked={entry?.weather === w.id} onClick={() => setDayField('weather', w.id)}
                    className={entry?.weather === w.id ? 'chip on' : 'chip'}>
                    <span aria-hidden="true">{w.icon}</span>{w.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="meta-row">
              <span className="meta-label">컨디션 <em className="opt">선택</em></span>
              <div className="chips" role="radiogroup" aria-label="이날 컨디션">
                {CONDITIONS.map((c) => (
                  <button key={c.id} role="radio" aria-checked={entry?.condition === c.id} onClick={() => setDayField('condition', c.id)}
                    className={entry?.condition === c.id ? 'chip on' : 'chip'}>
                    <span aria-hidden="true">{c.icon}</span>{c.name}
                  </button>
                ))}
              </div>
            </div>
            <p className="small muted">고르지 않아도 돼요. 고른 걸 한 번 더 누르면 선택이 풀려요.</p>
          </div>
        </header>

        <section className="sec">
          <SectionHead mark="Plan" title="오늘 할 일" />
          {pledge && <p className="pledge">지난 회고의 다짐 · {pledge.improvement} <span className="muted small">(R-{pledge.no}, {dayLabel(pledge.review_date)})</span></p>}
          {plans.length > 1 && (
            <div className="chips" role="radiogroup" aria-label="분야별로 할 일 보기">
              <button role="radio" aria-checked={taskPlan === 'all'} className={taskPlan === 'all' ? 'chip on' : 'chip'} onClick={() => setTaskPlan('all')}>전체 {dayTasks.length}</button>
              {plans.map((p) => {
                const n = dayTasks.filter((t) => t.plan_id === p.id).length;
                return (
                  <button key={p.id} role="radio" aria-checked={taskPlan === p.id} className={taskPlan === p.id ? 'chip on' : 'chip'} onClick={() => setTaskPlan(p.id)}>
                    <span className="dot" style={{ background: planColor(plans, p.id).c }} aria-hidden="true" />{p.title} {n}
                  </button>
                );
              })}
            </div>
          )}
          {shownTasks.map((t) => (
            editing === t.id
              ? <TaskForm key={t.id} planId={plan.id} plans={plans} initial={t} act={act} onDone={() => setEditing(null)} />
              : (
                <div key={t.id} className="task-row dashed">
                  <CheckButton task={t} onToggle={toggle} />
                  <div className="grow">
                    <p className={t.is_done ? 'task-title done' : 'task-title'}><PlanTag plans={plans} id={t.plan_id} />{t.title}</p>
                    <p className="small muted">T-{t.no} · {taskMeta(t)}{t.due_date < date && !t.is_done && <strong className="warn"> · 밀린 일 (마감 {shortDate(t.due_date)})</strong>}</p>
                    <TaskComment key={t.id + (t.comment ?? '')} task={t} act={act} />
                  </div>
                  <div className="row-actions">
                    <button className={t.partial && !t.is_done ? 'tri on' : 'tri'} aria-pressed={t.partial && !t.is_done} aria-label="일부만 함 (세모)" disabled={t.is_done}
                      onClick={() => act(() => api.setPartial(t.id, !t.partial))}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" aria-hidden="true"><path d="M12 4L21 20H3z" /></svg>
                    </button>
                    <button className="btn" disabled={t.is_done} onClick={() => act(() => api.postponeTask(t.id, addDays(date, 1)), `T-${t.no}를 ${shortDate(addDays(date, 1))}로 미뤘어요.`)}>내일로 미루기</button>
                    <button className="link" onClick={() => setEditing(t.id)}>고치기</button>
                  </div>
                </div>
              )
          ))}
          {shownTasks.length === 0 && <p className="muted">{taskPlan === 'all' ? '이날 마감인 할 일이 없어요.' : '이 분야에는 이날 마감인 할 일이 없어요. 분야 전체 할 일은 누적 기록에서 볼 수 있어요.'}</p>}
          <p className="small muted">✓ 끝냄 · △ 일부만 함 (완료로 세지 않아요) · 미루면 마감일이 다음 날로 바뀌고 원래 날짜가 기록돼요</p>
          <details>
            <summary>+ 할 일 적기</summary>
            <TaskForm key={date + plan.id} planId={plan.id} plans={plans} defaultDue={date} act={act} />
          </details>
        </section>

        <section className="sec">
          <SectionHead mark="Time" title="타임테이블 · 계획과 실제" />
          <TimeTable date={date} plan={plan} plans={plans} openTasks={openTasks} dayExecs={dayExecs} taskById={taskById} blocks={data.timeBlocks} act={act} notify={notify} />
        </section>

        <section className="sec">
          <SectionHead mark="Do" title="실제로 한 일" />
          <div className="timeline">
            {dayExecs.map((e) => (
              <div key={e.id} className="tl-item">
                <span className="tl-dot" aria-hidden="true" />
                <p className="small muted">{toKstTime(e.started_at)}–{toKstTime(e.ended_at)} · {e.actual_minutes}분 · E-{e.no}</p>
                <p><PlanTag plans={plans} id={taskById[e.task_id].plan_id} />T-{taskById[e.task_id].no} {taskById[e.task_id].title}</p>
                <p className={e.blocker ? 'small warn' : 'small muted'}>{e.blocker ? `막힘 · ${e.blocker}` : '막힘 없음'}</p>
              </div>
            ))}
            {dayExecs.length === 0 && <p className="muted tl-empty">이날 남긴 실행 기록이 없어요.</p>}
          </div>
          <details>
            <summary>+ 실행 기록 남기기</summary>
            <form className="stack-sm" onSubmit={saveExec}>
              <p className="small muted">어느 할 일을 했나요? <em className="req">필수</em></p>
              <div className="chips" role="radiogroup" aria-label="어느 할 일">
                {openTasks.map((t) => {
                  const on = (ex.task_id || openTasks[0]?.id) === t.id;
                  return <button type="button" key={t.id} role="radio" aria-checked={on} className={on ? 'chip on' : 'chip'} onClick={() => setEx({ ...ex, task_id: t.id })}><span className="dot" style={{ background: planColor(plans, t.plan_id).c }} aria-hidden="true" />T-{t.no} {t.title}</button>;
                })}
              </div>
              <div className="row-form">
                <label className="field"><span>시작 <em className="req">필수</em></span><input className="input" type="time" value={ex.start} onChange={(e) => setEx({ ...ex, start: e.target.value })} required /></label>
                <label className="field"><span>종료 <em className="req">필수</em></span><input className="input" type="time" value={ex.end} onChange={(e) => setEx({ ...ex, end: e.target.value })} required /></label>
                <div className="field narrow"><span>소요 시간</span><strong className={exMin > 0 ? 'accent big' : 'warn big'}>{exMin > 0 ? `${exMin}분` : '시간 확인'}</strong></div>
                <label className="field grow"><span>막힘 사유 (없으면 비워 두기) <em className="opt">선택</em></span><input className="input" value={ex.blocker} onChange={(e) => setEx({ ...ex, blocker: e.target.value })} maxLength={500} placeholder="예: 교차검증 코드에서 오류" /></label>
                <button className="btn btn-primary" type="submit">기록하기</button>
              </div>
              <p className="small muted">실행 기록은 새 줄로만 쌓여서, 저장해도 계획과 할 일의 원래 값은 바뀌지 않아요.</p>
            </form>
          </details>
        </section>

        <section className="sec">
          <SectionHead mark="Note" title="오늘 배운 핵심 키워드" />
          {dayKeywords.map((k) => (
            <div key={k.id} className="kw">
              <span className="kw-word">{k.word}</span>
              <p className="grow">{k.note}</p>
              <button className="x" aria-label="이 키워드 지우기" onClick={() => act(() => api.deleteKeyword(k.id))}>×</button>
            </div>
          ))}
          {dayKeywords.length === 0 && <p className="muted">아직 정리한 키워드가 없어요.</p>}
          <form className="row-form" onSubmit={addKw}>
            <label className="field"><span>키워드 <em className="req">필수</em></span><input className="input" value={kw.word} onChange={(e) => setKw({ ...kw, word: e.target.value })} maxLength={100} placeholder="예: train_test_split" /></label>
            <label className="field grow"><span>한 줄 정리 <em className="opt">선택</em></span><input className="input" value={kw.note} onChange={(e) => setKw({ ...kw, note: e.target.value })} maxLength={500} placeholder="시험에 나올 만한 핵심을 내 말로" /></label>
            <button className="btn btn-primary" type="submit">키워드 추가</button>
          </form>
        </section>

        <section className="sec">
          <SectionHead mark="See" title="돌아보기" />
          {plans.length > 1 && <p className="small muted">회고는 위에서 고른 계획 <strong>{plan.title}</strong>에 반영돼요.</p>}
          <p className="lead">이날 {dayMinutes}분 공부했고, 할 일 {dayDone}개를 끝냈어요. 막힌 순간은 {dayBlocks}번이었어요.</p>
          {dayReview ? (
            <div className="stack-sm">
              {dayReview.body && <p className="serif prose">{dayReview.body}</p>}
              <div className="note-box">
                <p className="small">다음 계획에 반영한 개선점 · R-{dayReview.no}</p>
                <p><strong>{dayReview.improvement}</strong></p>
                <button className="link" onClick={() => openBook('plan')}>계획 v{dayReview.applied_version}에 반영됨 · 계획 노트에서 보기</button>
              </div>
            </div>
          ) : (
            <form className="stack-sm" onSubmit={saveRv}>
              <label className="field"><span>오늘 어땠나요? <em className="opt">선택</em></span>
                <textarea className="lined" rows={4} value={rv.body} onChange={(e) => setRv({ ...rv, body: e.target.value })} maxLength={5000} placeholder="잘 된 점, 막힌 점, 예상과 달랐던 점" />
              </label>
              <label className="field"><span>다음 계획에 반영할 개선점 한 줄 <em className="req">필수</em></span>
                <input className="input" value={rv.improvement} onChange={(e) => setRv({ ...rv, improvement: e.target.value })} maxLength={300} required placeholder="예: 모델링 할 일은 예상 시간을 1.5배로 잡는다" />
              </label>
              <div className="row-form">
                <label className="field"><span>계획 예상 시간 바꾸기(분) <em className="opt">선택</em></span><input className="input" type="number" min="1" value={rv.new_estimated_minutes} onChange={(e) => setRv({ ...rv, new_estimated_minutes: e.target.value })} placeholder={`지금 ${plan.estimated_minutes}`} /></label>
                <label className="field grow"><span>성공 기준 바꾸기 <em className="opt">선택</em></span><input className="input" value={rv.new_success_criteria} onChange={(e) => setRv({ ...rv, new_success_criteria: e.target.value })} maxLength={500} placeholder={plan.success_criteria} /></label>
              </div>
              <div><button className="btn btn-primary" type="submit">회고 저장 · 계획에 반영</button></div>
            </form>
          )}
        </section>

        <section className="sec">
          <SectionHead mark="Diary" title="일기" htmlFor="diary" />
          <textarea id="diary" className="lined" rows={6} value={diary} onChange={(e) => setDiary(e.target.value)} onBlur={saveDiary} maxLength={10000}
            placeholder="공부 말고, 오늘 하루 이야기를 자유롭게. (공개되어도 괜찮은 내용만)" />
          <div className="split">
            <p className="small muted">{diary === (entry?.diary ?? '') ? (diary ? `저장됨 · ${diary.length}자` : '입력 칸을 벗어나면 저장돼요') : '저장 전'}</p>
            <button className="btn" onClick={saveDiary}>일기 저장</button>
          </div>
        </section>
      </article>
    </div>
  );
}
