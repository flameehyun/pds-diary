import { useState } from 'react';
import { Req } from './ui.jsx';
import * as api from '../lib/api.js';
import { todayKST, addDays } from '../lib/date.js';

// 우선순위 4단계: 긴급(오늘 당장) → 높음 → 보통 → 낮음
export const PRIORITIES = ['긴급', '높음', '보통', '낮음'];

export function PlanFields({ value, onChange }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid-form">
      <label className="field wide">
        <span>
          분야 이름 <Req />
        </span>
        <input className="input" value={value.title} onChange={set('title')} maxLength={200} required />
      </label>
      <label className="field">
        <span>
          시작일 <Req />
        </span>
        <input className="input" type="date" value={value.period_start} onChange={set('period_start')} required />
      </label>
      <label className="field">
        <span>
          종료일 <Req />
        </span>
        <input className="input" type="date" value={value.period_end} onChange={set('period_end')} required />
      </label>
      <label className="field">
        <span>
          우선순위 <Req />
        </span>
        <select className="input" value={value.priority} onChange={set('priority')}>
          {PRIORITIES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>
          전체 기간 예상 시간(분) <Req />
        </span>
        <input
          className="input"
          type="number"
          min="1"
          value={value.estimated_minutes}
          onChange={set('estimated_minutes')}
          required
        />
      </label>
      <label className="field wide">
        <span>
          성공 기준 <Req />
        </span>
        <input
          className="input"
          value={value.success_criteria}
          onChange={set('success_criteria')}
          maxLength={500}
          required
          placeholder="무엇이 되면 성공인지 숫자로"
        />
      </label>
    </div>
  );
}

export default function CreatePlan({
  act,
  heading = '첫 계획 세우기',
  hint = '지금 실제로 하고 있는 일 하나를 계획으로 적어요. 예시가 아니라 내 계획이어야 해요.',
  onCreated,
  onCancel,
}) {
  const today = todayKST();
  const [form, setForm] = useState({
    title: '',
    period_start: today,
    period_end: addDays(today, 14),
    priority: '높음',
    estimated_minutes: '',
    success_criteria: '',
  });

  const submit = async (e) => {
    e.preventDefault();
    if (form.period_end < form.period_start) return;
    const id = await act(() => api.createPlan(form), '계획을 저장했어요. 최초 계획(v1)도 이력에 남았어요.');
    if (id) onCreated?.(id);
  };

  return (
    <form className="paper" onSubmit={submit}>
      <h1 className="serif h1">{heading}</h1>
      <p className="muted">{hint}</p>
      <p className="small muted">
        <Req /> 표시는 꼭 채워야 저장돼요.
      </p>
      <PlanFields value={form} onChange={setForm} />
      <div className="row-form">
        <button className="btn btn-primary" type="submit">
          계획 저장
        </button>
        {onCancel && (
          <button className="btn" type="button" onClick={onCancel}>
            취소
          </button>
        )}
      </div>
    </form>
  );
}
