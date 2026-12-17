import { useState } from 'react';
import * as api from '../../lib/api.js';
import { kstISO, minutesBetween, toKstTime } from '../../lib/date.js';
import { planColor } from '../../lib/moods.js';
import { ChipGroup, Opt, PlanTag, Req, SectionHead } from '../ui.jsx';

// Do 구역: 이날 실행 기록 타임라인과 새 실행 기록 남기기 (기록은 새 줄로만 쌓여요)
export default function DoSection({ date, plans, dayExecs, openTasks, taskById, act, notify }) {
  const [ex, setEx] = useState({ task_id: '', start: '19:00', end: '20:00', blocker: '' });
  const set = (k) => (e) => setEx({ ...ex, [k]: e.target.value });
  const taskId = ex.task_id || openTasks[0]?.id;
  const minutes = minutesBetween(ex.start, ex.end);

  const save = async (e) => {
    e.preventDefault();
    if (!taskId || minutes <= 0) {
      notify('할 일과 시작·종료 시각을 확인해 주세요.');
      return;
    }
    const row = {
      task_id: taskId,
      started_at: kstISO(date, ex.start),
      ended_at: kstISO(date, ex.end),
      blocker: ex.blocker,
    };
    const r = await act(() => api.createExecution(row), '실행 기록을 남겼어요.');
    if (r !== undefined) setEx({ ...ex, blocker: '' });
  };

  return (
    <section className="sec">
      <SectionHead mark="Do" title="실제로 한 일" />
      <div className="timeline">
        {dayExecs.map((e) => {
          const t = taskById[e.task_id];
          return (
            <div key={e.id} className="tl-item">
              <span className="tl-dot" aria-hidden="true" />
              <p className="small muted">
                {toKstTime(e.started_at)}–{toKstTime(e.ended_at)} · {e.actual_minutes}분 · E-{e.no}
              </p>
              <p>
                <PlanTag plans={plans} id={t.plan_id} />
                T-{t.no} {t.title}
              </p>
              <p className={e.blocker ? 'small warn' : 'small muted'}>
                {e.blocker ? `막힘 · ${e.blocker}` : '막힘 없음'}
              </p>
            </div>
          );
        })}
        {dayExecs.length === 0 && <p className="muted tl-empty">이날 남긴 실행 기록이 없어요.</p>}
      </div>

      <details>
        <summary>+ 실행 기록 남기기</summary>
        <form className="stack-sm" onSubmit={save}>
          <p className="small muted">
            어느 할 일을 했나요? <Req />
          </p>
          <ChipGroup
            label="어느 할 일"
            items={openTasks}
            value={taskId}
            onPick={(id) => setEx({ ...ex, task_id: id })}
            renderItem={(t) => (
              <>
                <span className="dot" style={{ background: planColor(plans, t.plan_id).c }} aria-hidden="true" />
                T-{t.no} {t.title}
              </>
            )}
          />
          <div className="row-form">
            <label className="field">
              <span>
                시작 <Req />
              </span>
              <input className="input" type="time" value={ex.start} onChange={set('start')} required />
            </label>
            <label className="field">
              <span>
                종료 <Req />
              </span>
              <input className="input" type="time" value={ex.end} onChange={set('end')} required />
            </label>
            <div className="field narrow">
              <span>소요 시간</span>
              <strong className={minutes > 0 ? 'accent big' : 'warn big'}>
                {minutes > 0 ? `${minutes}분` : '시간 확인'}
              </strong>
            </div>
            <label className="field grow">
              <span>
                막힘 사유 (없으면 비워 두기) <Opt />
              </span>
              <input
                className="input"
                value={ex.blocker}
                onChange={set('blocker')}
                maxLength={500}
                placeholder="예: 교차검증 코드에서 오류"
              />
            </label>
            <button className="btn btn-primary" type="submit">
              기록하기
            </button>
          </div>
          <p className="small muted">실행 기록은 새 줄로만 쌓여서, 저장해도 계획과 할 일의 원래 값은 바뀌지 않아요.</p>
        </form>
      </details>
    </section>
  );
}
