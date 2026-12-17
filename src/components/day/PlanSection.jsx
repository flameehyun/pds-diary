import { useEffect, useState } from 'react';
import * as api from '../../lib/api.js';
import { addDays, dayLabel, shortDate } from '../../lib/date.js';
import { planColor } from '../../lib/moods.js';
import { CheckButton, TaskComment, TaskForm, taskMeta, useCompletion } from '../TaskBits.jsx';
import { ChipGroup, PlanTag, PrioBadge, SectionHead } from '../ui.jsx';

// Plan 구역: 지난 회고의 다짐, 분야별로 거를 수 있는 오늘 할 일, 할 일 적기
export default function PlanSection({ date, plan, plans, reviews, dayTasks, act, notify }) {
  const { toggle } = useCompletion(act, notify);
  const [editing, setEditing] = useState(null);
  const [only, setOnly] = useState('all');
  useEffect(() => setEditing(null), [date]);

  const pledge = reviews.find((r) => r.plan_id === plan.id && r.review_date < date);
  const shown = only === 'all' ? dayTasks : dayTasks.filter((t) => t.plan_id === only);
  const filterItems = [
    { id: 'all', title: '전체', count: dayTasks.length },
    ...plans.map((p) => ({ ...p, count: dayTasks.filter((t) => t.plan_id === p.id).length })),
  ];

  return (
    <section className="sec">
      <SectionHead mark="Plan" title="오늘 할 일" />
      {pledge && (
        <p className="pledge">
          지난 회고의 다짐 · {pledge.improvement}{' '}
          <span className="muted small">
            (R-{pledge.no}, {dayLabel(pledge.review_date)})
          </span>
        </p>
      )}

      {plans.length > 1 && (
        <ChipGroup
          label="분야별로 할 일 보기"
          items={filterItems}
          value={only}
          onPick={setOnly}
          renderItem={(x) => (
            <>
              {x.id !== 'all' && (
                <span className="dot" style={{ background: planColor(plans, x.id).c }} aria-hidden="true" />
              )}
              {x.title} {x.count}
            </>
          )}
        />
      )}

      {shown.map((t) =>
        editing === t.id ? (
          <TaskForm key={t.id} planId={plan.id} plans={plans} initial={t} act={act} onDone={() => setEditing(null)} />
        ) : (
          <TaskRow
            key={t.id}
            t={t}
            date={date}
            plans={plans}
            act={act}
            onToggle={toggle}
            onEdit={() => setEditing(t.id)}
          />
        ),
      )}
      {shown.length === 0 && (
        <p className="muted">
          {only === 'all'
            ? '이날 마감인 할 일이 없어요.'
            : '이 분야에는 이날 마감인 할 일이 없어요. 분야 전체 할 일은 누적 기록에서 볼 수 있어요.'}
        </p>
      )}
      <p className="small muted">
        ✓ 끝냄 · △ 일부만 함 (완료로 세지 않아요) · 미루면 마감일이 다음 날로 바뀌고 원래 날짜가 기록돼요
      </p>

      <details>
        <summary>+ 할 일 적기</summary>
        <TaskForm key={date + plan.id} planId={plan.id} plans={plans} defaultDue={date} act={act} />
      </details>
    </section>
  );
}

// 할 일 한 줄: 체크, 제목·정보·코멘트, 세모(일부만 함)·미루기·고치기
function TaskRow({ t, date, plans, act, onToggle, onEdit }) {
  const tomorrow = addDays(date, 1);
  const partialOn = t.partial && !t.is_done;
  return (
    <div className="task-row dashed">
      <CheckButton task={t} onToggle={onToggle} />
      <div className="grow">
        <p className={t.is_done ? 'task-title done' : 'task-title'}>
          <PrioBadge value={t.priority} />
          <PlanTag plans={plans} id={t.plan_id} />
          {t.title}
        </p>
        <p className="small muted">
          T-{t.no} · {taskMeta(t)}
          {t.due_date < date && !t.is_done && (
            <strong className="warn"> · 밀린 일 (마감 {shortDate(t.due_date)})</strong>
          )}
        </p>
        <TaskComment key={t.id + (t.comment ?? '')} task={t} act={act} />
      </div>
      <div className="row-actions">
        <button
          className={partialOn ? 'tri on' : 'tri'}
          aria-pressed={partialOn}
          aria-label="일부만 함 (세모)"
          disabled={t.is_done}
          onClick={() => act(() => api.setPartial(t.id, !t.partial))}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 4L21 20H3z" />
          </svg>
        </button>
        <button
          className="btn"
          disabled={t.is_done}
          onClick={() => act(() => api.postponeTask(t.id, tomorrow), `T-${t.no}를 ${shortDate(tomorrow)}로 미뤘어요.`)}
        >
          내일로 미루기
        </button>
        <button className="link" onClick={onEdit}>
          고치기
        </button>
      </div>
    </div>
  );
}
