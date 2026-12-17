import { useState } from 'react';
import { Opt, Req } from './ui.jsx';
import * as api from '../lib/api.js';
import { shortDate } from '../lib/date.js';
import { PRIORITIES } from './CreatePlan.jsx';

const toTags = (s) => [
  ...new Set(
    s
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];

// plans를 넘기면(오늘 페이지) 어느 계획의 할 일인지 고를 수 있어요.
export function TaskForm({ planId, plans, initial, defaultDue, act, onDone }) {
  const [pid, setPid] = useState(initial?.plan_id ?? planId);
  const [f, setF] = useState(() =>
    initial
      ? {
          title: initial.title,
          due_date: initial.due_date,
          priority: initial.priority,
          tags: initial.tags.join(', '),
          estimated_minutes: String(initial.estimated_minutes),
        }
      : { title: '', due_date: defaultDue, priority: '보통', tags: '', estimated_minutes: '60' },
  );
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (!f.title.trim() || !(Number(f.estimated_minutes) > 0)) return;
    const body = { ...f, tags: toTags(f.tags) };
    const ok = initial
      ? await act(() => api.updateTask(initial.id, { ...body, plan_id: pid }), '할 일을 고쳤어요.')
      : await act(() => api.createTask(pid, body), '할 일을 적었어요.');
    if (ok !== undefined) onDone?.();
    if (!initial) setF({ ...f, title: '', tags: '' });
  };

  const remove = async () => {
    await act(() => api.softDeleteTask(initial.id), '할 일을 삭제했어요. (기록은 삭제 표시로 남아요)');
    onDone?.();
  };

  return (
    <form className="row-form" onSubmit={submit}>
      {plans?.length > 1 && (
        <label className="field">
          <span>
            분야 <Req />
          </span>
          <select className="input" value={pid} onChange={(e) => setPid(e.target.value)}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field grow">
        <span>
          할 일 <Req />
        </span>
        <input
          className="input"
          value={f.title}
          onChange={set('title')}
          maxLength={200}
          required
          placeholder="예: 의사결정나무 실습"
        />
      </label>
      <label className="field">
        <span>
          마감일 <Req />
        </span>
        <input className="input" type="date" value={f.due_date} onChange={set('due_date')} required />
      </label>
      <label className="field">
        <span>
          우선순위 <Req />
        </span>
        <select className="input" value={f.priority} onChange={set('priority')}>
          {PRIORITIES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>
          태그(쉼표) <Opt />
        </span>
        <input className="input" value={f.tags} onChange={set('tags')} placeholder="모델링" />
      </label>
      <label className="field narrow">
        <span>
          예상(분) <Req />
        </span>
        <input
          className="input"
          type="number"
          min="1"
          value={f.estimated_minutes}
          onChange={set('estimated_minutes')}
          required
        />
      </label>
      <button className="btn btn-primary" type="submit">
        {initial ? '고친 내용 저장' : '적기'}
      </button>
      {initial && (
        <button className="btn danger" type="button" onClick={remove}>
          삭제
        </button>
      )}
      {initial && (
        <button className="btn" type="button" onClick={onDone}>
          취소
        </button>
      )}
    </form>
  );
}

// 완료 버튼: 같은 할 일에 대한 요청은 같은 멱등성 키를 씁니다.
// 연속으로 두 번 눌러도 DB의 유니크 제약 때문에 완료 기록은 한 건만 남습니다.
// 키 보관함은 화면(오늘 페이지·계획 노트) 사이에서 같이 씁니다.
const KEYS = { current: {} };

export function useCompletion(act, notify) {
  const keys = KEYS;
  const keyFor = (taskId) => {
    if (!keys.current[taskId]) keys.current[taskId] = crypto.randomUUID();
    return keys.current[taskId];
  };
  const complete = async (task) => {
    const r = await act(() => api.completeTask(task.id, keyFor(task.id)));
    if (r?.status === 'duplicate') notify('이미 처리된 완료 요청이라 다시 저장하지 않았어요.');
    else if (r?.status === 'created') notify(`T-${task.no} 완료!`);
  };
  const cancel = async (task) => {
    await act(() => api.cancelCompletion(task.id), `T-${task.no} 완료를 취소했어요.`);
    delete keys.current[task.id];
  };
  return { keyFor, complete, cancel, toggle: (t) => (t.is_done ? cancel(t) : complete(t)) };
}

export function CheckButton({ task, onToggle }) {
  return (
    <button
      className={task.is_done ? 'check on' : 'check'}
      onClick={() => onToggle(task)}
      aria-label={task.is_done ? '완료 취소' : '완료 처리'}
      aria-pressed={task.is_done}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 12l5 5 9-10" />
      </svg>
    </button>
  );
}

export function taskMeta(t) {
  const bits = [`우선순위 ${t.priority}`, `예상 ${t.estimated_minutes}분`, `실제 ${t.actual_minutes}분`];
  if (t.tags.length) bits.push(t.tags.map((x) => `#${x}`).join(' '));
  if (t.partial && !t.is_done) bits.push('△ 일부만 함');
  if (t.postpone_count > 0) bits.push(`미룸 ${t.postpone_count}회 (원래 ${shortDate(t.original_due)})`);
  return bits.join(' · ');
}

// 할 일 코멘트: 체크만 하고 끝내지 않고, 한 일에 대한 메모를 남깁니다.
export function TaskComment({ task, act }) {
  const saved = task.comment ?? '';
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(saved);
  const save = async (e) => {
    e.preventDefault();
    const r = await act(
      () => api.setTaskComment(task.id, text),
      text.trim() ? '코멘트를 남겼어요.' : '코멘트를 지웠어요.',
    );
    if (r !== undefined) setOpen(false);
  };
  if (open) {
    return (
      <form className="comment-form" onSubmit={save}>
        <textarea
          className="input comment-input"
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
          autoFocus
          aria-label={`T-${task.no} 코멘트`}
          placeholder="어떻게 했는지, 다음엔 뭘 할지, 느낀 점을 자유롭게"
        />
        <div className="row-form">
          <button className="btn btn-primary" type="submit">
            저장
          </button>
          <button
            className="btn"
            type="button"
            onClick={() => {
              setText(saved);
              setOpen(false);
            }}
          >
            취소
          </button>
        </div>
      </form>
    );
  }
  return saved ? (
    <button
      className="comment"
      onClick={() => {
        setText(saved);
        setOpen(true);
      }}
      aria-label={`T-${task.no} 코멘트 고치기`}
    >
      <span aria-hidden="true">💬</span>
      <span className="comment-text">{saved}</span>
    </button>
  ) : (
    <button
      className="comment-add"
      onClick={() => {
        setText('');
        setOpen(true);
      }}
    >
      💬 코멘트 남기기
    </button>
  );
}
