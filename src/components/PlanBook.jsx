import { useEffect, useMemo, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { dayLabel, toKstDate, toKstTime } from '../lib/date.js';
import { planColor } from '../lib/moods.js';
import { CheckButton, useCompletion } from './TaskBits.jsx';
import { PrioBadge } from './ui.jsx';
import PlanHero from './plan/PlanHero.jsx';
import PlanSummary from './plan/PlanSummary.jsx';
import TasksTab from './plan/TasksTab.jsx';
import { NO_FILTER, useTaskFilters } from './plan/useTaskFilters.js';

export default function PlanBook({ plan, plans, data, version, act, notify, focus, setFocus, goDay }) {
  const s = data.summary ?? {};
  const col = planColor(plans, plan.id);
  const { toggle, keyFor } = useCompletion(act, notify);
  const bookRef = useRef(null);
  const [tab, setTab] = useState('tasks');
  const [testId, setTestId] = useState('');
  const [testLog, setTestLog] = useState([]);
  const planTasks = useMemo(() => data.tasks.filter((t) => t.plan_id === plan.id), [data.tasks, plan.id]);
  const taskById = useMemo(() => Object.fromEntries(planTasks.map((t) => [t.id, t])), [planTasks]);
  const tf = useTaskFilters({ plan, plans, version, notify });
  const { saveFilters, setDrill } = tf;

  useEffect(() => {
    setTestId('');
    setTestLog([]);
  }, [plan.id]);

  useEffect(() => {
    if (focus === 'plan') {
      setTab('history');
      document.getElementById('plan')?.scrollIntoView({ behavior: 'smooth' });
    }
    setFocus(null);
  }, [focus, setFocus]);

  const openTab = (t) => {
    setTab(t);
    bookRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  const goTasks = (status, label) => {
    saveFilters({ ...NO_FILTER, status });
    setDrill(label);
    openTab('tasks');
  };
  const goExecs = () => openTab('execs');

  const execs = data.executions.filter((e) => taskById[e.task_id]);
  const execSum = execs.reduce((a, e) => a + e.actual_minutes, 0);
  const comps = data.completions.filter((c) => taskById[c.task_id]);

  const kwGroups = useMemo(() => {
    const m = new Map();
    data.keywords.forEach((k) => {
      if (!m.has(k.entry_date)) m.set(k.entry_date, []);
      m.get(k.entry_date).push(k);
    });
    return [...m.entries()];
  }, [data.keywords]);

  // 완료 버튼 연속 두 번: 같은 키로 요청 두 개를 동시에 보냅니다.
  const doubleClick = async () => {
    // 실수로 다른 할 일이 완료되지 않도록, 시험할 할 일을 직접 고른 경우에만 보냅니다.
    const t = taskById[testId];
    if (!t || t.is_done) {
      notify('시험할 할 일을 먼저 골라 주세요.');
      return;
    }
    const key = keyFor(t.id);
    const before = s.done;
    const results = await act(() => Promise.all([api.completeTask(t.id, key), api.completeTask(t.id, key)]));
    if (!results) return;
    const after = await api.fetchSummary(plan.id);
    setTestLog([
      `T-${t.no} 요청 1 → ${results[0].status === 'created' ? '저장됨' : '중복이라 저장 안 함'}`,
      `T-${t.no} 요청 2 → ${results[1].status === 'created' ? '저장됨' : '중복이라 저장 안 함'}`,
      `회고 완료 수 ${before} → ${after.done} (증가 ${after.done - before})`,
    ]);
  };

  const TABS = [
    { id: 'tasks', label: '할 일', n: planTasks.length },
    { id: 'execs', label: '실행 기록', n: execs.length },
    { id: 'keywords', label: '키워드', n: data.keywords.length },
    { id: 'history', label: '계획 이력', n: data.revisions.length },
    { id: 'completions', label: '완료 확인', n: comps.length },
  ];

  return (
    <div className="stack">
      <PlanHero plan={plan} col={col} s={s} act={act} />

      <PlanSummary s={s} col={col} goTasks={goTasks} goExecs={goExecs} />

      <div className="book" ref={bookRef} style={{ '--pc': col.c, '--pbg': col.bg }}>
        <div className="book-tabs" role="tablist" aria-label="계획 노트 구역">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="book-panel"
              className={tab === t.id ? 'book-tab on' : 'book-tab'}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              <span className="book-n">{t.n}</span>
            </button>
          ))}
        </div>

        <section className="paper book-page" id="book-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === 'tasks' && (
            <TasksTab
              plan={plan}
              plans={plans}
              planTasks={planTasks}
              s={s}
              act={act}
              toggle={toggle}
              goDay={goDay}
              tf={tf}
            />
          )}

          {tab === 'execs' && (
            <>
              <h2 className="serif h2">
                모든 실행 기록{' '}
                <span className="small muted">
                  {execs.length}건 · 합계 {execSum}분 = 회고의 실제 시간
                </span>
              </h2>
              {execs.map((e) => (
                <div key={e.id} className="exec-row">
                  <p>
                    <strong>E-{e.no}</strong> · {dayLabel(toKstDate(e.started_at))} {toKstTime(e.started_at)}–
                    {toKstTime(e.ended_at)} · {e.actual_minutes}분
                  </p>
                  <p className="muted">
                    T-{taskById[e.task_id].no} {taskById[e.task_id].title}
                  </p>
                  <p className={e.blocker ? 'small warn full' : 'small muted full'}>
                    {e.blocker ? `막힘 · ${e.blocker}` : '막힘 없음'}
                  </p>
                </div>
              ))}
              {execs.length === 0 && (
                <p className="muted">아직 실행 기록이 없어요. 오늘 페이지의 Do 구역에서 남길 수 있어요.</p>
              )}
            </>
          )}

          {tab === 'keywords' && (
            <>
              <h2 className="serif h2">
                핵심 키워드 모아 보기 <span className="small muted">{data.keywords.length}개 · 시험 전에 훑어보기</span>
              </h2>
              {kwGroups.map(([d, list]) => (
                <div key={d} className="kw-group">
                  <button className="link" onClick={() => goDay(d)}>
                    {dayLabel(d)} 페이지로 →
                  </button>
                  {list.map((k) => (
                    <p key={k.id}>
                      <strong>{k.word}</strong> — {k.note}
                    </p>
                  ))}
                </div>
              ))}
              {kwGroups.length === 0 && <p className="muted">아직 키워드가 없어요.</p>}
            </>
          )}

          {tab === 'history' && (
            <>
              <h2 className="serif h2">
                계획 수정 이력 <span className="small muted">{data.revisions.length}개 · 최초 계획 보존</span>
              </h2>
              <div className="stack-sm">
                {data.revisions.map((v) => (
                  <div key={v.id} className={v.version === plan.current_version ? 'rev cur' : 'rev'}>
                    <p className="small">
                      <strong>v{v.version}</strong> · {toKstDate(v.created_at)} {v.version === 1 ? '· 최초 계획' : ''}
                      {v.version === plan.current_version ? '· 현재' : ''}
                    </p>
                    <p className="small muted">
                      {v.title} · {v.period_start}~{v.period_end} · <PrioBadge value={v.priority} /> · 예상{' '}
                      {v.estimated_minutes}분
                    </p>
                    <p className="small muted">성공 기준: {v.success_criteria}</p>
                    <p className="small">바꾼 이유: {v.reason}</p>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'completions' && (
            <>
              <h2 className="serif h2">완료 기록과 중복 방지</h2>
              <p className="small">
                고른 할 일은 실제로 완료 처리돼요. 끝낸 일로 시험하세요. 완료 요청마다 멱등성 키를 붙여요. 같은 키는 DB
                유니크 제약으로 한 번만 저장되고, 할 일 하나에 유효한 완료는 하나만 있어요. 완료 수는 이 기록에서 세요.
              </p>
              <div className="row-form">
                <label className="field grow">
                  시험할 할 일
                  <select className="input" value={testId} onChange={(e) => setTestId(e.target.value)}>
                    <option value="">할 일을 고르세요 (실제로 끝낸 일로)</option>
                    {planTasks
                      .filter((t) => !t.is_done)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          T-{t.no} {t.title}
                        </option>
                      ))}
                  </select>
                </label>
                <button className="btn btn-primary" onClick={doubleClick} disabled={!testId}>
                  완료 요청 두 번 동시에 보내기
                </button>
              </div>
              {testLog.length > 0 && (
                <div className="log">
                  {testLog.map((l) => (
                    <p key={l}>{l}</p>
                  ))}
                </div>
              )}
              <div className="scroll-x">
                <div className="comp-grid head">
                  <span>완료</span>
                  <span>할 일</span>
                  <span>멱등성 키</span>
                  <span>완료 시각</span>
                  <span>상태</span>
                </div>
                {comps.map((c) => (
                  <div key={c.id} className="comp-grid">
                    <span>C-{c.no}</span>
                    <span>T-{taskById[c.task_id].no}</span>
                    <span className="mono">{c.idempotency_key.slice(0, 8)}…</span>
                    <span>
                      {dayLabel(toKstDate(c.completed_at))} {toKstTime(c.completed_at)}
                    </span>
                    <span className={c.canceled_at ? 'muted' : 'accent'}>{c.canceled_at ? '취소됨' : '유효'}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
