import { useState } from 'react';
import * as api from '../lib/api.js';
import { fmtMinutes, kstISO, todayKST } from '../lib/date.js';
import { planColor } from '../lib/moods.js';

// 타임테이블: 왼쪽 줄은 미리 잡은 시간 계획(time_blocks), 오른쪽 줄은 실제 실행 기록(executions)입니다.
const HOUR_PX = 36;
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
// 시간이 겹치는 칸은 나란히 놓습니다: 겹치는 묶음마다 줄(lane)을 나눠 줍니다.
function lanes(items) {
  const out = new Map();
  const sorted = [...items].sort((a, b) => a.s - b.s || b.t - a.t);
  let group = []; let groupEnd = -1;
  const flush = () => { const n = Math.max(...group.map((g) => out.get(g.key).lane)) + 1; group.forEach((g) => { out.get(g.key).lanes = n; }); group = []; };
  for (const it of sorted) {
    if (group.length && it.s >= groupEnd) flush();
    const used = new Set(group.filter((g) => g.t > it.s).map((g) => out.get(g.key).lane));
    let lane = 0; while (used.has(lane)) lane += 1;
    out.set(it.key, { lane, lanes: 1 });
    group.push(it); groupEnd = Math.max(groupEnd, it.t);
  }
  if (group.length) flush();
  return out;
}
const laneStyle = (l) => (l && l.lanes > 1 ? { left: `calc(4px + (100% - 8px) * ${l.lane} / ${l.lanes})`, width: `calc((100% - 8px) / ${l.lanes} - 2px)`, right: 'auto' } : {});
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

export default function TimeTable({ date, plan, plans, openTasks, dayExecs, taskById, blocks, act, notify }) {
  const [f, setF] = useState({ start: '09:00', end: '10:00', task_id: '', title: '' });
  const today = todayKST();

  if (blocks === null) {
    return <p className="note-box small">타임테이블 표가 아직 DB에 없어요. Supabase SQL Editor에서 <code>supabase/005_timetable.sql</code>을 한 번 실행하면 켜져요.</p>;
  }

  const dayStart = Date.parse(`${date}T00:00:00+09:00`);
  const clamp = (m) => Math.max(0, Math.min(1440, m));
  const planned = blocks.filter((b) => b.block_date === date);
  const actual = dayExecs.map((e) => ({
    e,
    s: clamp(Math.round((Date.parse(e.started_at) - dayStart) / 60000)),
    t: clamp(Math.round((Date.parse(e.ended_at) - dayStart) / 60000)),
  })).filter((x) => x.t > x.s);

  // 보이는 시간대: 기본 7시~24시, 그 밖의 기록이 있으면 넓힙니다.
  const all = [...planned.map((b) => [b.start_min, b.end_min]), ...actual.map((x) => [x.s, x.t])];
  const from = Math.min(7, ...all.map(([s]) => Math.floor(s / 60)));
  const to = Math.max(24, ...all.map(([, t]) => Math.ceil(t / 60)));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const top = (m) => ((m - from * 60) / 60) * HOUR_PX;
  const planLanes = lanes(planned.map((b) => ({ key: b.id, s: b.start_min, t: b.end_min })));
  const actLanes = lanes(actual.map((x) => ({ key: x.e.id, s: x.s, t: x.t })));
  const height = (s, t) => Math.max(14, ((t - s) / 60) * HOUR_PX - 2);

  // 정리: 계획한 시간, 실제 시간, 계획한 시간대에 실제로 한 시간(겹친 분)
  // 같은 시간대에 기록이 여러 개여도 두 번 세지 않도록 1분 단위로 칠해서 셉니다.
  const paint = (ranges) => { const m = new Uint8Array(1440); ranges.forEach(([a, z]) => m.fill(1, a, z)); return m; };
  const pm = paint(planned.map((x) => [x.start_min, x.end_min]));
  const am = paint(actual.map((x) => [x.s, x.t]));
  let planMin = 0; let actMin = 0; let overlap = 0;
  for (let i = 0; i < 1440; i++) { planMin += pm[i]; actMin += am[i]; overlap += pm[i] & am[i]; }

  const s = toMin(f.start); const t = toMin(f.end);
  const len = t - s;
  const task = taskById[f.task_id];
  const add = async (e) => {
    e.preventDefault();
    const title = f.title.trim() || task?.title || '';
    if (len <= 0) { notify('끝나는 시각이 시작 시각보다 늦어야 해요.'); return; }
    if (!title) { notify('할 일을 고르거나 내용을 적어 주세요.'); return; }
    const r = await act(() => api.addTimeBlock({ block_date: date, start_min: s, end_min: t, title, plan_id: task?.plan_id ?? plan.id, task_id: f.task_id }), '시간 계획을 넣었어요.');
    if (r !== undefined) setF({ start: f.end, end: hhmm(Math.min(1439, t + 60)), task_id: '', title: '' });
  };
  // 계획대로 했으면 같은 시간으로 실행 기록을 남깁니다.
  const didIt = (b) => act(() => api.createExecution({ task_id: b.task_id, started_at: kstISO(date, hhmm(b.start_min)), ended_at: kstISO(date, hhmm(Math.min(b.end_min, 1439))), blocker: '' }), '계획한 시간대로 실행 기록을 남겼어요.');

  return (
    <div className="stack-sm">
      <div className="tt-sum">
        <span className="pill-soft">계획한 시간대 {fmtMinutes(planMin)}</span>
        <span className="pill-soft" title="같은 시간에 겹친 기록은 한 번만 세요">실제 쓴 시간대 {fmtMinutes(actMin)}</span>
        <span className="pill-soft">계획대로 한 시간 {fmtMinutes(overlap)}{planMin > 0 ? ` (${Math.round((overlap / planMin) * 100)}%)` : ''}</span>
      </div>
      <div className="tt" style={{ height: hours.length * HOUR_PX }}>
        <div className="tt-hours" aria-hidden="true">
          {hours.map((h) => <span key={h} style={{ top: (h - from) * HOUR_PX }}>{pad(h % 24)}</span>)}
        </div>
        <div className="tt-col" aria-label="시간 계획">
          <span className="tt-colhead">계획</span>
          {hours.map((h) => <span key={h} className="tt-line" style={{ top: (h - from) * HOUR_PX }} />)}
          {planned.map((b) => {
            const col = planColor(plans, b.plan_id ?? plan.id);
            const done = b.task_id && actual.some((x) => x.e.task_id === b.task_id && Math.min(b.end_min, x.t) > Math.max(b.start_min, x.s));
            return (
              <div key={b.id} className="tt-block plan" style={{ top: top(b.start_min), height: height(b.start_min, b.end_min), '--bc': col.c, '--bb': col.bg, ...laneStyle(planLanes.get(b.id)) }}>
                <span className="tt-time">{hhmm(b.start_min)}–{hhmm(b.end_min)}</span>
                <span className="tt-title">{b.title}</span>
                <span className="tt-acts">
                  {b.task_id && !done && date <= today && taskById[b.task_id] && <button className="tt-btn" onClick={() => didIt(b)} title="이 시간대로 실행 기록 남기기">한 대로 기록</button>}
                  {done && <span className="tt-ok">✓ 실행</span>}
                  <button className="x" aria-label={`${b.title} 시간 계획 지우기`} onClick={() => act(() => api.deleteTimeBlock(b.id))}>×</button>
                </span>
              </div>
            );
          })}
        </div>
        <div className="tt-col" aria-label="실제로 한 일">
          <span className="tt-colhead">실제</span>
          {hours.map((h) => <span key={h} className="tt-line" style={{ top: (h - from) * HOUR_PX }} />)}
          {actual.map(({ e, s: as, t: at }) => {
            const tk = taskById[e.task_id];
            const col = planColor(plans, tk.plan_id);
            return (
              <div key={e.id} className={e.blocker ? 'tt-block act blocked' : 'tt-block act'} style={{ top: top(as), height: height(as, at), '--bc': col.c, '--bb': col.bg, ...laneStyle(actLanes.get(e.id)) }}
                title={e.blocker ? `막힘 · ${e.blocker}` : undefined}>
                <span className="tt-time">{hhmm(as)}–{hhmm(at)}</span>
                <span className="tt-title">{tk.title}{e.blocker ? ' · 막힘' : ''}</span>
              </div>
            );
          })}
        </div>
      </div>
      {planned.length === 0 && actual.length === 0 && <p className="muted small">아직 이날 시간 계획이 없어요. 아래에서 시간대를 잡아 보세요.</p>}
      <details>
        <summary>+ 시간 계획 넣기</summary>
        <form className="row-form" onSubmit={add}>
          <label className="field"><span>시작 <em className="req">필수</em></span><input className="input" type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} required /></label>
          <label className="field"><span>종료 <em className="req">필수</em></span><input className="input" type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} required /></label>
          <label className="field grow"><span>할 일 <em className="opt">선택</em></span>
            <select className="input" value={f.task_id} onChange={(e) => setF({ ...f, task_id: e.target.value })}>
              <option value="">고르지 않음 (아래에 직접 적기)</option>
              {openTasks.map((x) => <option key={x.id} value={x.id}>T-{x.no} {x.title}</option>)}
            </select>
          </label>
          <label className="field grow"><span>내용 {task ? <em className="opt">선택</em> : <em className="req">필수</em>}</span>
            <input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={100} placeholder={task ? task.title : '예: 점심, 기출 1회 풀기'} />
          </label>
          <button className="btn btn-primary" type="submit">시간 넣기</button>
        </form>
        <p className="small muted">할 일을 고르면 그 분야 색으로 칠해지고, 그 시간에 하면 "한 대로 기록"으로 실행 기록을 바로 남길 수 있어요.</p>
      </details>
    </div>
  );
}
