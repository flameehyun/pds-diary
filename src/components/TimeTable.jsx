import { useState } from 'react';
import * as api from '../lib/api.js';
import { fmtMinutes, kstISO, todayKST } from '../lib/date.js';
import { planColor } from '../lib/moods.js';
import { Opt, Req } from './ui.jsx';

// 타임테이블: 한 줄 위에 미리 잡은 시간 계획(time_blocks)은 연하게, 실제 실행 기록(executions)은 진하게 겹쳐 그립니다.
const HOUR_PX = 13;
const FIRST_HOUR = 8;
const ACT_WIDTH = 0.62; // 실제 막대가 차지하는 너비. 남은 오른쪽에 계획 이름과 버튼이 보여요.

const pad = (n) => String(n).padStart(2, '0');
const hhmm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const toMin = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

// 시간이 겹치는 실제 기록은 나란히 놓습니다: 겹치는 묶음마다 줄(lane) 번호와 줄 수를 정해 줍니다.
function assignLanes(items) {
  const out = new Map();
  const sorted = [...items].sort((a, b) => a.s - b.s || b.t - a.t);
  let group = [];
  let groupEnd = -1;
  const flush = () => {
    const n = Math.max(...group.map((g) => out.get(g.key).lane)) + 1;
    group.forEach((g) => (out.get(g.key).lanes = n));
    group = [];
  };
  for (const it of sorted) {
    if (group.length && it.s >= groupEnd) flush();
    const used = new Set(group.filter((g) => g.t > it.s).map((g) => out.get(g.key).lane));
    let lane = 0;
    while (used.has(lane)) lane += 1;
    out.set(it.key, { lane, lanes: 1 });
    group.push(it);
    groupEnd = Math.max(groupEnd, it.t);
  }
  if (group.length) flush();
  return out;
}

// 1분 단위로 칠해서, 같은 시간대에 기록이 여러 개여도 한 번만 셉니다.
function minuteStats(planned, actual) {
  const paint = (ranges) => {
    const m = new Uint8Array(1440);
    ranges.forEach(([a, z]) => m.fill(1, a, z));
    return m;
  };
  const pm = paint(planned.map((b) => [b.start_min, b.end_min]));
  const am = paint(actual.map((x) => [x.s, x.t]));
  let plan = 0;
  let act = 0;
  let both = 0;
  for (let i = 0; i < 1440; i++) {
    plan += pm[i];
    act += am[i];
    both += pm[i] & am[i];
  }
  return { plan, act, both };
}

export default function TimeTable({ date, plan, plans, openTasks, dayExecs, taskById, blocks, act, notify }) {
  const [f, setF] = useState({ start: '09:00', end: '10:00', task_id: '', title: '' });
  const today = todayKST();

  if (blocks === null) {
    return (
      <p className="note-box small">
        타임테이블 표가 아직 DB에 없어요. Supabase SQL Editor에서 <code>supabase/005_timetable.sql</code>을 한 번
        실행하면 켜져요.
      </p>
    );
  }

  // 이날의 계획 블록과 실제 기록(그날 0시부터 센 분)
  const dayStart = Date.parse(`${date}T00:00:00+09:00`);
  const toDayMin = (iso) => Math.max(0, Math.min(1440, Math.round((Date.parse(iso) - dayStart) / 60000)));
  const planned = blocks.filter((b) => b.block_date === date);
  const actual = dayExecs
    .map((e) => ({ e, s: toDayMin(e.started_at), t: toDayMin(e.ended_at) }))
    .filter((x) => x.t > x.s);

  // 보이는 시간대: 기본 7시~24시, 그 밖의 기록이 있으면 넓힙니다.
  const ranges = [...planned.map((b) => [b.start_min, b.end_min]), ...actual.map((x) => [x.s, x.t])];
  const from = Math.min(FIRST_HOUR, ...ranges.map(([s]) => Math.floor(s / 60)));
  const to = Math.max(24, ...ranges.map(([, t]) => Math.ceil(t / 60)));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const y = (m) => ((m - from * 60) / 60) * HOUR_PX;
  const h = (s, t) => Math.max(9, ((t - s) / 60) * HOUR_PX - 1);

  const lanes = assignLanes(actual.map((x) => ({ key: x.e.id, s: x.s, t: x.t })));
  const actPos = (id) => {
    const { lane, lanes: n } = lanes.get(id);
    const w = (ACT_WIDTH * 100) / n;
    return { left: `calc(${lane * w}% + 4px)`, width: `calc(${w}% - 6px)` };
  };
  const stats = minuteStats(planned, actual);
  const ranAt = (b) =>
    b.task_id && actual.some((x) => x.e.task_id === b.task_id && Math.min(b.end_min, x.t) > Math.max(b.start_min, x.s));

  // 새 시간 계획
  const task = taskById[f.task_id];
  const add = async (e) => {
    e.preventDefault();
    const s = toMin(f.start);
    const t = toMin(f.end);
    const title = f.title.trim() || task?.title || '';
    if (t <= s) return notify('끝나는 시각이 시작 시각보다 늦어야 해요.');
    if (!title) return notify('할 일을 고르거나 내용을 적어 주세요.');
    const block = {
      block_date: date,
      start_min: s,
      end_min: t,
      title,
      plan_id: task?.plan_id ?? plan.id,
      task_id: f.task_id,
    };
    const r = await act(() => api.addTimeBlock(block), '시간 계획을 넣었어요.');
    if (r !== undefined) setF({ start: f.end, end: hhmm(Math.min(1439, t + 60)), task_id: '', title: '' });
  };

  // 계획대로 했으면 같은 시간으로 실행 기록을 남깁니다.
  const didIt = (b) => {
    const row = {
      task_id: b.task_id,
      started_at: kstISO(date, hhmm(b.start_min)),
      ended_at: kstISO(date, hhmm(Math.min(b.end_min, 1439))),
      blocker: '',
    };
    return act(() => api.createExecution(row), '계획한 시간대로 실행 기록을 남겼어요.');
  };

  return (
    <div className="stack-sm">
      <div className="tt-head">
        <p className="h3">타임테이블</p>
        <div className="tt-sum">
          <span className="pill-soft tt-key plan">계획 {fmtMinutes(stats.plan)}</span>
          <span className="pill-soft tt-key act" title="같은 시간에 겹친 기록은 한 번만 세요">
            실제 {fmtMinutes(stats.act)}
          </span>
          <span className="pill-soft">
            계획대로 {fmtMinutes(stats.both)}
            {stats.plan > 0 ? ` (${Math.round((stats.both / stats.plan) * 100)}%)` : ''}
          </span>
        </div>
      </div>

      <div className="tt" style={{ height: hours.length * HOUR_PX }}>
        <div className="tt-hours" aria-hidden="true">
          {hours.map((hr) => (
            <span key={hr} style={{ top: (hr - from) * HOUR_PX }}>
              {hr % 2 === 0 ? pad(hr % 24) : ''}
            </span>
          ))}
        </div>
        <div className="tt-col" aria-label="시간 계획(연하게)과 실제 한 일(진하게)">
          {hours.map((hr) => (
            <span key={hr} className="tt-line" style={{ top: (hr - from) * HOUR_PX }} />
          ))}

          {planned.map((b) => {
            const col = planColor(plans, b.plan_id ?? plan.id);
            const ran = ranAt(b);
            const canLog = b.task_id && !ran && date <= today && taskById[b.task_id];
            return (
              <div
                key={b.id}
                className="tt-block plan"
                style={{ top: y(b.start_min), height: h(b.start_min, b.end_min), '--bc': col.c }}
                title={`계획 ${hhmm(b.start_min)}–${hhmm(b.end_min)} ${b.title}`}
              >
                <span className="tt-title">{b.title}</span>
                {ran && <span className="tt-ok">✓</span>}
                {canLog && (
                  <button className="tt-btn" onClick={() => didIt(b)} title="이 시간대로 실행 기록 남기기">
                    기록
                  </button>
                )}
                <button
                  className="x"
                  aria-label={`${b.title} 시간 계획 지우기`}
                  onClick={() => act(() => api.deleteTimeBlock(b.id))}
                >
                  ×
                </button>
              </div>
            );
          })}

          {actual.map(({ e, s, t }) => {
            const tk = taskById[e.task_id];
            const col = planColor(plans, tk.plan_id);
            return (
              <div
                key={e.id}
                className={e.blocker ? 'tt-block act blocked' : 'tt-block act'}
                style={{ top: y(s), height: h(s, t), '--bc': col.c, ...actPos(e.id) }}
                title={`실제 ${hhmm(s)}–${hhmm(t)} ${tk.title}${e.blocker ? ` · 막힘: ${e.blocker}` : ''}`}
              >
                <span className="tt-title">
                  {tk.title}
                  {e.blocker ? ' · 막힘' : ''}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      {planned.length === 0 && actual.length === 0 && <p className="muted small">아직 이날 시간 계획이 없어요.</p>}

      <details>
        <summary>+ 시간 계획 넣기</summary>
        <form className="row-form" onSubmit={add}>
          <label className="field">
            <span>
              시작 <Req />
            </span>
            <input
              className="input"
              type="time"
              value={f.start}
              onChange={(e) => setF({ ...f, start: e.target.value })}
              required
            />
          </label>
          <label className="field">
            <span>
              종료 <Req />
            </span>
            <input
              className="input"
              type="time"
              value={f.end}
              onChange={(e) => setF({ ...f, end: e.target.value })}
              required
            />
          </label>
          <label className="field grow">
            <span>
              할 일 <Opt />
            </span>
            <select className="input" value={f.task_id} onChange={(e) => setF({ ...f, task_id: e.target.value })}>
              <option value="">고르지 않음 (아래에 직접 적기)</option>
              {openTasks.map((x) => (
                <option key={x.id} value={x.id}>
                  T-{x.no} {x.title}
                </option>
              ))}
            </select>
          </label>
          <label className="field grow">
            <span>내용 {task ? <Opt /> : <Req />}</span>
            <input
              className="input"
              value={f.title}
              onChange={(e) => setF({ ...f, title: e.target.value })}
              maxLength={100}
              placeholder={task ? task.title : '예: 점심, 기출 1회 풀기'}
            />
          </label>
          <button className="btn btn-primary" type="submit">
            시간 넣기
          </button>
        </form>
        <p className="small muted">
          할 일을 고르면 그 분야 색으로 칠해지고, 그 시간에 하면 "한 대로 기록"으로 실행 기록을 바로 남길 수 있어요.
        </p>
      </details>
    </div>
  );
}
