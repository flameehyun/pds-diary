import { useEffect, useState } from 'react';
import * as api from '../../lib/api.js';
import { daysBetween, fmtMinutes, shortDate, todayKST } from '../../lib/date.js';
import { PlanFields } from '../CreatePlan.jsx';
import { PrioBadge, Req } from '../ui.jsx';

const dLabel = (n) => (n > 0 ? `D-${n}` : n === 0 ? 'D-DAY' : `끝난 지 ${-n}일`);

// 맨 위 배너: 계획 이름·기간·성공 기준·진행률. 고치기를 누르면 같은 자리에서 수정 폼이 열립니다.
export default function PlanHero({ plan, col, s, act }) {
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
            <PrioBadge value={plan.priority} />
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
