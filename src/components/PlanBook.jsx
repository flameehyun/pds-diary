import { useEffect, useMemo, useRef, useState } from 'react';
import { PlanTag, Req } from './ui.jsx';
import * as api from '../lib/api.js';
import { addDays, dayLabel, daysBetween, fmtMinutes, shortDate, todayKST, toKstDate, toKstTime } from '../lib/date.js';
import { planColor } from '../lib/moods.js';
import { PlanFields, PRIORITIES } from './CreatePlan.jsx';
import { CheckButton, TaskComment, TaskForm, taskMeta, useCompletion } from './TaskBits.jsx';

const dLabel = (n) => (n > 0 ? `D-${n}` : n === 0 ? 'D-DAY' : `끝난 지 ${-n}일`);

// 맨 위 배너: 계획 이름·기간·성공 기준·진행률. 고치기를 누르면 같은 자리에서 수정 폼이 열립니다.
function PlanHero({ plan, col, s, act }) {
  const [edit, setEdit] = useState(null);
  const [reason, setReason] = useState('');
  useEffect(() => {
    setEdit(null);
    setReason('');
  }, [plan.id]);
  const save = async (e) => {
    e.preventDefault();
    if (!reason.trim()) return;
    const r = await act(
      () => api.revisePlan(plan.id, edit, reason.trim()),
      (v) => `계획을 v${v}로 고쳤어요. 이전 내용은 이력에 남았어요.`,
    );
    if (r !== undefined) {
      setEdit(null);
      setReason('');
    }
  };
  const planned = s.planned ?? 0;
  const done = s.done ?? 0;
  const pct = planned ? Math.round((done / planned) * 100) : 0;
  const left = daysBetween(todayKST(), plan.period_end);

  if (edit) {
    return (
      <form className="paper" onSubmit={save} id="plan">
        <p className="small muted">
          계획 고치기 · 지금 v{plan.current_version} → 저장하면 v{plan.current_version + 1}
        </p>
        <PlanFields value={edit} onChange={setEdit} />
        <label className="field">
          <span>
            바꾼 이유 <Req />
          </span>
          <input
            className="input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            maxLength={300}
          />
        </label>
        <div className="row-form">
          <button className="btn btn-primary" type="submit">
            새 버전으로 저장
          </button>
          <button className="btn" type="button" onClick={() => setEdit(null)}>
            취소
          </button>
        </div>
      </form>
    );
  }
  return (
    <section className="hero" id="plan" style={{ '--pc': col.c }}>
      <div className="hero-head">
        <div>
          <p className="hero-kicker">
            계획 노트 · v{plan.current_version} · {dLabel(left)}
          </p>
          <h1 className="hero-title">{plan.title}</h1>
        </div>
        <button className="btn" onClick={() => setEdit({ ...plan })}>
          계획 고치기
        </button>
      </div>
      <dl className="hero-info">
        <div>
          <dt>ID</dt>
          <dd title={plan.id}>{plan.no ? `P-${plan.no}` : plan.id.slice(0, 8)}</dd>
        </div>
        <div>
          <dt>기간</dt>
          <dd>
            {shortDate(plan.period_start)} ~ {shortDate(plan.period_end)}
          </dd>
        </div>
        <div>
          <dt>우선순위</dt>
          <dd>
            <span className={`prio prio-${PRIORITIES.indexOf(plan.priority)}`}>{plan.priority}</span>
          </dd>
        </div>
        <div>
          <dt>예상 시간</dt>
          <dd>{fmtMinutes(plan.estimated_minutes)}</dd>
        </div>
        <div className="wide">
          <dt>성공 기준</dt>
          <dd>{plan.success_criteria}</dd>
        </div>
      </dl>
      <div className="hero-progress">
        <div className="hero-bar" role="img" aria-label={`할 일 ${planned}개 중 ${done}개 완료`}>
          <div style={{ width: `${pct}%` }} />
        </div>
        <span className="small muted">
          할 일 {done}/{planned} 완료 · {pct}%
        </span>
      </div>
    </section>
  );
}

// 필터 기본값. scope: 'plan'(이 분야) | 'all'(모든 분야) | 분야 id, due: 마감일 범위
const NO_FILTER = {
  q: '',
  status: 'all',
  tag: 'all',
  sort: 'due',
  scope: 'plan',
  prio: 'all',
  due: 'all',
  from: '',
  to: '',
};

const DUE_LABEL = {
  all: '전체',
  today: '오늘',
  week: '이번 주',
  next7: '앞으로 7일',
  past: '지난 마감',
  range: '직접 고르기',
};

// 마감일 범위 → { from, to }
function dueRange(due, today, from, to) {
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // 월요일 0
  if (due === 'today') return { from: today, to: today };
  if (due === 'week') return { from: addDays(today, -dow), to: addDays(today, 6 - dow) };
  if (due === 'next7') return { from: today, to: addDays(today, 6) };
  if (due === 'past') return { from: '', to: addDays(today, -1) };
  if (due === 'range') return { from, to };
  return { from: '', to: '' };
}

const STATUS_LABEL = {
  all: '전체',
  todo: '진행 중',
  done: '완료',
  late: '지연',
  blocked: '막힘 있음',
  partial: '△ 일부만 함',
  postponed: '미룬 적 있음',
};

export default function PlanBook({ plan, plans, data, version, act, notify, focus, setFocus, goDay }) {
  const s = data.summary ?? {};
  const col = planColor(plans, plan.id);
  const { toggle, keyFor } = useCompletion(act, notify);
  const bookRef = useRef(null);
  const [tab, setTab] = useState('tasks');
  const [filters, setFilters] = useState(NO_FILTER);
  const [drill, setDrill] = useState('');
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const [testId, setTestId] = useState('');
  const [testLog, setTestLog] = useState([]);
  const planTasks = useMemo(() => data.tasks.filter((t) => t.plan_id === plan.id), [data.tasks, plan.id]);
  const taskById = useMemo(() => Object.fromEntries(planTasks.map((t) => [t.id, t])), [planTasks]);
  const planById = useMemo(() => Object.fromEntries(plans.map((p) => [p.id, p])), [plans]);
  // 지금 걸린 조건들: [키, 보여줄 글, 풀 때 되돌릴 값]
  const activeChips = [
    filters.scope !== 'plan' && [
      'scope',
      `분야: ${filters.scope === 'all' ? '모든 분야' : planById[filters.scope]?.title}`,
      { scope: 'plan' },
    ],
    filters.status !== 'all' && ['status', `상태: ${STATUS_LABEL[filters.status]}`, { status: 'all' }],
    filters.prio !== 'all' && ['prio', `우선순위: ${filters.prio}`, { prio: 'all' }],
    filters.due !== 'all' && [
      'due',
      `마감: ${filters.due === 'range' ? `${filters.from || '처음'} ~ ${filters.to || '끝'}` : DUE_LABEL[filters.due]}`,
      { due: 'all', from: '', to: '' },
    ],
    filters.tag !== 'all' && ['tag', `태그: #${filters.tag}`, { tag: 'all' }],
    filters.q.trim() && ['q', `검색: ${filters.q.trim()}`, { q: '' }],
  ].filter(Boolean);
  const allTags = useMemo(() => [...new Set(planTasks.flatMap((t) => t.tags))].sort(), [planTasks]);

  useEffect(() => {
    setDrill('');
    setTestId('');
    setTestLog([]);
    setFilters(NO_FILTER);
  }, [plan.id]);

  useEffect(() => {
    let alive = true;
    api
      .fetchTasks(plan.id, {
        ...filters,
        scope: filters.scope === 'plan' ? plan.id : filters.scope,
        ...dueRange(filters.due, todayKST(), filters.from, filters.to),
      })
      .then((r) => {
        if (alive) setRows(r);
      })
      .catch((e) => notify(e.message));
    return () => {
      alive = false;
    };
  }, [plan.id, filters, version, notify]);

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
    setFilters({ ...NO_FILTER, status });
    setDrill(label);
    openTab('tasks');
  };
  const goExecs = () => openTab('execs');

  const tiles = [
    {
      label: '계획 수',
      value: s.planned,
      unit: '개',
      c: '#2F7FD0',
      go: () => goTasks('all', `계획 수 ${s.planned}개 = 삭제되지 않은 할 일`),
    },
    {
      label: '완료',
      value: s.done,
      unit: '개',
      c: '#6A4FD8',
      go: () => goTasks('done', `완료 ${s.done}개 = 지금 완료 상태인 할 일`),
    },
    {
      label: '지연',
      alert: true,
      value: s.late,
      unit: '개',
      c: '#8A3A3A',
      go: () => goTasks('late', `지연 ${s.late}개 = 미완료이면서 마감일이 ${s.today_kst}(서울)보다 앞선 할 일`),
    },
    {
      label: '막힘',
      alert: true,
      value: s.blocked,
      unit: '개',
      c: '#B0662B',
      go: () => goTasks('blocked', `막힘 ${s.blocked}개 = 막힘 사유가 기록된 할 일`),
    },
    {
      label: '예상 시간',
      value: s.estimated_minutes,
      unit: '분',
      c: '#1F8FB3',
      go: () => goTasks('all', `예상 ${s.estimated_minutes}분 = 아래 할 일들의 예상 시간 합`),
    },
    { label: '실제 시간', value: s.actual_minutes, unit: '분', c: '#2B3E7A', go: goExecs },
    {
      label: '차이',
      value: s.diff_minutes > 0 ? `+${s.diff_minutes}` : s.diff_minutes,
      unit: '분',
      c: '#8A5CC2',
      go: goExecs,
    },
  ];
  const dEst = s.done_estimated ?? 0;
  const dAct = s.done_actual ?? 0;
  const mx = Math.max(dEst, dAct, 1);
  const pct = dEst ? Math.round(((dAct - dEst) / dEst) * 100) : 0;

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

      <section className="card">
        <div className="split">
          <h2 className="h2">회고 집계</h2>
          <p className="small muted">{s.today_kst} 기준 · 숫자를 누르면 근거 목록으로</p>
        </div>
        <div className="agg">
          <div className="agg-group">
            <p className="agg-label">할 일 (개)</p>
            <div className="agg-row">
              {tiles
                .filter((k) => k.unit === '개')
                .map((k) => (
                  <button key={k.label} className={k.alert && k.value > 0 ? 'stat alert' : 'stat'} onClick={k.go}>
                    <span className="stat-num">{k.value ?? 0}</span>
                    <span className="stat-label">{k.label}</span>
                  </button>
                ))}
            </div>
          </div>
          <div className="agg-group">
            <p className="agg-label">시간 (분)</p>
            <div className="agg-row">
              {tiles
                .filter((k) => k.unit === '분')
                .map((k) => (
                  <button key={k.label} className={k.alert && k.value > 0 ? 'stat alert' : 'stat'} onClick={k.go}>
                    <span className="stat-num">{k.value ?? 0}</span>
                    <span className="stat-label">{k.label}</span>
                  </button>
                ))}
            </div>
            <div className="bars">
              <div className="bar-row">
                <span>예상</span>
                <div className="bar">
                  <div style={{ width: `${(dEst / mx) * 100}%`, background: 'var(--muted)' }} />
                </div>
                <span>{dEst}분</span>
              </div>
              <div className="bar-row">
                <span>실제</span>
                <div className="bar">
                  <div style={{ width: `${(dAct / mx) * 100}%`, background: col.c }} />
                </div>
                <span>{dAct}분</span>
              </div>
            </div>
          </div>
        </div>
        <p className="small muted agg-note">
          {dEst
            ? `끝낸 할 일 ${s.done}개는 예상 ${dEst}분이었는데 실제로는 ${dAct}분 걸렸어요 (${pct >= 0 ? '+' : ''}${pct}%).`
            : '끝낸 할 일이 아직 없어요.'}
        </p>
      </section>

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
            <>
              <h2 className="serif h2">모든 할 일</h2>
              {drill && (
                <div className="drill">
                  <span>근거 기록 · {drill}</span>
                  <button
                    className="btn"
                    onClick={() => {
                      setDrill('');
                      setFilters({ ...filters, status: 'all' });
                    }}
                  >
                    조건 해제
                  </button>
                </div>
              )}
              <div className="row-form">
                <label className="field grow">
                  검색
                  <input
                    className="input"
                    type="search"
                    value={filters.q}
                    onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                    placeholder="할 일 내용이나 태그"
                  />
                </label>
                <label className="field">
                  상태
                  <select
                    className="input"
                    value={filters.status}
                    onChange={(e) => {
                      setDrill('');
                      setFilters({ ...filters, status: e.target.value });
                    }}
                  >
                    {Object.entries(STATUS_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  분야
                  <select
                    className="input"
                    value={filters.scope}
                    onChange={(e) => setFilters({ ...filters, scope: e.target.value })}
                  >
                    <option value="plan">이 분야만</option>
                    <option value="all">모든 분야</option>
                    {plans
                      .filter((p) => p.id !== plan.id)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="field">
                  우선순위
                  <select
                    className="input"
                    value={filters.prio}
                    onChange={(e) => setFilters({ ...filters, prio: e.target.value })}
                  >
                    <option value="all">전체</option>
                    {PRIORITIES.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  마감일
                  <select
                    className="input"
                    value={filters.due}
                    onChange={(e) => setFilters({ ...filters, due: e.target.value })}
                  >
                    {Object.entries(DUE_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                {filters.due === 'range' && (
                  <>
                    <label className="field">
                      부터
                      <input
                        className="input"
                        type="date"
                        value={filters.from}
                        onChange={(e) => setFilters({ ...filters, from: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      까지
                      <input
                        className="input"
                        type="date"
                        value={filters.to}
                        min={filters.from || undefined}
                        onChange={(e) => setFilters({ ...filters, to: e.target.value })}
                      />
                    </label>
                  </>
                )}
                <label className="field">
                  태그
                  <select
                    className="input"
                    value={filters.tag}
                    onChange={(e) => setFilters({ ...filters, tag: e.target.value })}
                  >
                    <option value="all">전체</option>
                    {allTags.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  정렬
                  <select
                    className="input"
                    value={filters.sort}
                    onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
                  >
                    {Object.entries(api.SORTS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {activeChips.length > 0 && (
                <div className="filter-chips" aria-label="걸린 조건">
                  {activeChips.map(([key, label, reset]) => (
                    <button key={key} className="fchip" onClick={() => setFilters({ ...filters, ...reset })}>
                      {label} <span aria-hidden="true">×</span>
                      <span className="sr-only"> 조건 풀기</span>
                    </button>
                  ))}
                  <button
                    className="fchip clear"
                    onClick={() => {
                      setDrill('');
                      setFilters(NO_FILTER);
                    }}
                  >
                    모두 풀기
                  </button>
                </div>
              )}
              <p className="small">
                정렬 기준: <strong>{api.SORTS[filters.sort].label}</strong> · 같으면 {api.SORTS[filters.sort].tie} ·{' '}
                {rows.length}건 (서버에서 검색·필터·정렬)
              </p>
              <div>
                {rows.map((t) =>
                  editing === t.id ? (
                    <TaskForm
                      key={t.id}
                      planId={plan.id}
                      plans={plans}
                      initial={t}
                      act={act}
                      onDone={() => setEditing(null)}
                    />
                  ) : (
                    <div key={t.id} className="task-row">
                      <CheckButton task={t} onToggle={toggle} />
                      <div className="grow">
                        <p className={t.is_done ? 'task-title done' : 'task-title'}>
                          {t.plan_id !== plan.id && <PlanTag plans={plans} id={t.plan_id} />} {t.title}
                        </p>
                        <p className="small muted">
                          T-{t.no} · 마감 {dayLabel(t.due_date)}
                          {t.is_late && <strong className="warn"> (지연)</strong>} · {taskMeta(t)}
                        </p>
                        <TaskComment key={t.id + (t.comment ?? '')} task={t} act={act} />
                      </div>
                      <div className="row-actions">
                        <button className="btn" onClick={() => goDay(t.due_date)}>
                          그날 페이지
                        </button>
                        <button className="btn" onClick={() => setEditing(t.id)}>
                          수정
                        </button>
                        <button
                          className="btn danger"
                          onClick={() => act(() => api.softDeleteTask(t.id), '삭제했어요. (삭제 표시로 남아요)')}
                        >
                          삭제
                        </button>
                      </div>
                    </div>
                  ),
                )}
                {rows.length === 0 && <p className="muted">조건에 맞는 할 일이 없어요.</p>}
              </div>
              <details>
                <summary>+ 할 일 추가</summary>
                <TaskForm key={plan.id} planId={plan.id} defaultDue={s.today_kst ?? plan.period_start} act={act} />
              </details>
            </>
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
                      {v.title} · {v.period_start}~{v.period_end} · {v.priority} · 예상 {v.estimated_minutes}분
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
