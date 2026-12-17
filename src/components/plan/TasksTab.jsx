import { useMemo, useState } from 'react';
import * as api from '../../lib/api.js';
import { dayLabel } from '../../lib/date.js';
import { CheckButton, TaskComment, TaskForm, taskMeta } from '../TaskBits.jsx';
import { PlanTag, PrioBadge, PRIORITIES } from '../ui.jsx';
import { DUE_LABEL, NO_FILTER, STATUS_LABEL } from './useTaskFilters.js';

// 계획 노트 → 할 일 탭: 조건 고르기 · 걸린 조건 칩 · 목록 · 추가
export default function TasksTab({ plan, plans, planTasks, s, act, toggle, goDay, tf }) {
  const { filters, saveFilters, drill, setDrill, rows, activeChips } = tf;
  const [editing, setEditing] = useState(null);
  const allTags = useMemo(() => [...new Set(planTasks.flatMap((t) => t.tags))].sort(), [planTasks]);

  return (
    <>
      <h2 className="serif h2">모든 할 일</h2>
      {drill && (
        <div className="drill">
          <span>근거 기록 · {drill}</span>
          <button
            className="btn"
            onClick={() => {
              setDrill('');
              saveFilters({ ...filters, status: 'all' });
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
            onChange={(e) => saveFilters({ ...filters, q: e.target.value })}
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
              saveFilters({ ...filters, status: e.target.value });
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
            onChange={(e) => saveFilters({ ...filters, scope: e.target.value })}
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
            onChange={(e) => saveFilters({ ...filters, prio: e.target.value })}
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
            onChange={(e) => saveFilters({ ...filters, due: e.target.value })}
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
                onChange={(e) => saveFilters({ ...filters, from: e.target.value })}
              />
            </label>
            <label className="field">
              까지
              <input
                className="input"
                type="date"
                value={filters.to}
                min={filters.from || undefined}
                onChange={(e) => saveFilters({ ...filters, to: e.target.value })}
              />
            </label>
          </>
        )}
        <label className="field">
          태그
          <select
            className="input"
            value={filters.tag}
            onChange={(e) => saveFilters({ ...filters, tag: e.target.value })}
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
            onChange={(e) => saveFilters({ ...filters, sort: e.target.value })}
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
            <button key={key} className="fchip" onClick={() => saveFilters({ ...filters, ...reset })}>
              {label} <span aria-hidden="true">×</span>
              <span className="sr-only"> 조건 풀기</span>
            </button>
          ))}
          <button
            className="fchip clear"
            onClick={() => {
              setDrill('');
              saveFilters(NO_FILTER);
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
            <TaskForm key={t.id} planId={plan.id} plans={plans} initial={t} act={act} onDone={() => setEditing(null)} />
          ) : (
            <div key={t.id} className="task-row">
              <CheckButton task={t} onToggle={toggle} />
              <div className="grow">
                <p className={t.is_done ? 'task-title done' : 'task-title'}>
                  <PrioBadge value={t.priority} />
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
  );
}
