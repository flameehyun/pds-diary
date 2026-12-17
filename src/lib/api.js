import { supabase } from './supabase.js';

// Supabase 응답에서 오류면 던지고, 아니면 data만 돌려줍니다.
async function run(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

// 계획 ---------------------------------------------------------------
// 계획은 여러 개(예: AICE 시험 준비, 팀프로젝트)를 만들 수 있어요. 만든 순서대로.
export const fetchPlans = () => run(supabase.from('plans').select('*').order('created_at', { ascending: true }));

export const createPlan = (p) =>
  run(
    supabase.rpc('create_plan', {
      p_title: p.title,
      p_period_start: p.period_start,
      p_period_end: p.period_end,
      p_priority: p.priority,
      p_success_criteria: p.success_criteria,
      p_estimated_minutes: Number(p.estimated_minutes),
    }),
  );

export const revisePlan = (planId, p, reason, reviewId = null) =>
  run(
    supabase.rpc('revise_plan', {
      p_plan_id: planId,
      p_title: p.title,
      p_period_start: p.period_start,
      p_period_end: p.period_end,
      p_priority: p.priority,
      p_success_criteria: p.success_criteria,
      p_estimated_minutes: Number(p.estimated_minutes),
      p_reason: reason,
      p_review_id: reviewId,
    }),
  );

export const fetchRevisions = (planId) =>
  run(supabase.from('plan_revisions').select('*').eq('plan_id', planId).order('version', { ascending: false }));

export const fetchSummary = (planId) => run(supabase.rpc('review_summary', { p_plan_id: planId }));

// 할 일 ---------------------------------------------------------------
// 오늘 페이지는 모든 계획의 할 일을 한꺼번에 보여 줍니다.
export const fetchAllTasks = () =>
  run(supabase.from('task_status').select('*').is('deleted_at', null).order('due_date').order('no'));

// 검색어에서 PostgREST 필터 문법에 쓰이는 글자를 빼서, 입력이 조건식을 바꾸지 못하게 합니다.
const cleanSearch = (q) => (q || '').replace(/[,()*%{}"\\:.]/g, ' ').trim();

export const SORTS = {
  due: {
    label: '마감일 빠른 순',
    tie: '우선순위 높은 순 → 번호 순',
    order: [
      ['due_date', true],
      ['priority_rank', true],
      ['no', true],
    ],
  },
  priority: {
    label: '우선순위 높은 순',
    tie: '마감일 빠른 순 → 번호 순',
    order: [
      ['priority_rank', true],
      ['due_date', true],
      ['no', true],
    ],
  },
  est: {
    label: '예상 시간 긴 순',
    tie: '마감일 빠른 순 → 번호 순',
    order: [
      ['estimated_minutes', false],
      ['due_date', true],
      ['no', true],
    ],
  },
};

// 검색·필터·정렬은 서버(DB)에서 처리합니다. 정렬 키가 같으면 보조 기준으로 순서를 고정합니다.
// 조건별 조회. scope: 'all'(모든 분야) 또는 분야 id, prio: 우선순위, from/to: 마감일 범위(YYYY-MM-DD)
export function fetchTasks(planId, { q, status, tag, sort, scope, prio, from, to }) {
  let query = supabase.from('task_status').select('*').is('deleted_at', null);
  if (scope !== 'all') query = query.eq('plan_id', scope || planId);
  if (prio && prio !== 'all') query = query.eq('priority', prio);
  if (from) query = query.gte('due_date', from);
  if (to) query = query.lte('due_date', to);
  const s = cleanSearch(q);
  if (s) query = query.or(`title.ilike.*${s}*,tags.cs.{${s}}`);
  if (tag && tag !== 'all') query = query.contains('tags', [tag]);
  if (status === 'todo') query = query.eq('is_done', false);
  if (status === 'done') query = query.eq('is_done', true);
  if (status === 'late') query = query.eq('is_late', true);
  if (status === 'blocked') query = query.eq('has_blocker', true);
  if (status === 'partial') query = query.eq('partial', true).eq('is_done', false);
  if (status === 'postponed') query = query.gt('postpone_count', 0);
  for (const [col, asc] of (SORTS[sort] ?? SORTS.due).order) query = query.order(col, { ascending: asc });
  return run(query);
}

export const createTask = (planId, t) =>
  run(
    supabase.from('tasks').insert({
      plan_id: planId,
      title: t.title.trim(),
      due_date: t.due_date,
      priority: t.priority,
      tags: t.tags,
      estimated_minutes: Number(t.estimated_minutes),
    }),
  );

export const updateTask = (id, t) =>
  run(
    supabase
      .from('tasks')
      .update({
        title: t.title.trim(),
        due_date: t.due_date,
        priority: t.priority,
        tags: t.tags,
        estimated_minutes: Number(t.estimated_minutes),
        updated_at: new Date().toISOString(),
        ...(t.plan_id ? { plan_id: t.plan_id } : {}),
      })
      .eq('id', id),
  );

export const softDeleteTask = (id) =>
  run(supabase.from('tasks').update({ deleted_at: new Date().toISOString() }).eq('id', id));

export const setTaskComment = (id, comment) =>
  run(supabase.from('tasks').update({ comment: comment.trim(), updated_at: new Date().toISOString() }).eq('id', id));

export const setPartial = (id, partial) =>
  run(supabase.from('tasks').update({ partial, updated_at: new Date().toISOString() }).eq('id', id));

export const postponeTask = (id, toDue) => run(supabase.rpc('postpone_task', { p_task_id: id, p_to_due: toDue }));

// 완료 (멱등성 키) -------------------------------------------------------
export const completeTask = (id, key) => run(supabase.rpc('complete_task', { p_task_id: id, p_idempotency_key: key }));
export const cancelCompletion = (id) => run(supabase.rpc('cancel_completion', { p_task_id: id }));
export const fetchCompletions = () => run(supabase.from('completions').select('*').order('no', { ascending: false }));

// 실행 기록 -------------------------------------------------------------
export const fetchExecutions = () =>
  run(supabase.from('executions').select('*').order('started_at', { ascending: false }));

export const createExecution = (e) =>
  run(
    supabase.from('executions').insert({
      task_id: e.task_id,
      started_at: e.started_at,
      ended_at: e.ended_at,
      blocker: e.blocker?.trim() ? e.blocker.trim() : null,
    }),
  );

// 회고 -----------------------------------------------------------------
export const fetchReviews = () =>
  run(
    supabase.from('reviews').select('*').order('review_date', { ascending: false }).order('no', { ascending: false }),
  );

export const saveReview = (planId, r) =>
  run(
    supabase.rpc('save_review', {
      p_plan_id: planId,
      p_review_date: r.review_date,
      p_body: r.body,
      p_improvement: r.improvement.trim(),
      p_new_estimated_minutes: r.new_estimated_minutes ? Number(r.new_estimated_minutes) : null,
      p_new_success_criteria: r.new_success_criteria || null,
    }),
  );

// 하루 기록 · 키워드 · 미룬 기록 -------------------------------------------
export const fetchDayEntries = () => run(supabase.from('day_entries').select('*'));

export const upsertDayEntry = (entry) =>
  run(
    supabase
      .from('day_entries')
      .upsert({ ...entry, updated_at: new Date().toISOString() }, { onConflict: 'entry_date' }),
  );

export const fetchKeywords = () =>
  run(supabase.from('keywords').select('*').order('entry_date', { ascending: false }).order('created_at'));

export const addKeyword = (k) =>
  run(supabase.from('keywords').insert({ entry_date: k.entry_date, word: k.word.trim(), note: (k.note || '').trim() }));

export const deleteKeyword = (id) => run(supabase.from('keywords').delete().eq('id', id));

// D-day: 표가 아직 없으면(002_ddays.sql 실행 전) 빈 목록으로 둡니다.
export async function fetchDdays() {
  const { data, error } = await supabase.from('ddays').select('*').order('target_date');
  if (error) return null;
  return data;
}
export const addDday = (d) => run(supabase.from('ddays').insert({ title: d.title.trim(), target_date: d.target_date }));
export const deleteDday = (id) => run(supabase.from('ddays').delete().eq('id', id));

// 타임테이블: 표가 아직 없으면(005_timetable.sql 실행 전) null을 돌려줘서 화면이 안내를 띄웁니다.
export async function fetchTimeBlocks() {
  const { data, error } = await supabase.from('time_blocks').select('*').order('block_date').order('start_min');
  if (error) return null;
  return data;
}
export const addTimeBlock = (b) =>
  run(
    supabase.from('time_blocks').insert({
      block_date: b.block_date,
      start_min: b.start_min,
      end_min: b.end_min,
      title: b.title.trim(),
      plan_id: b.plan_id || null,
      task_id: b.task_id || null,
    }),
  );
export const deleteTimeBlock = (id) => run(supabase.from('time_blocks').delete().eq('id', id));

export const fetchPostpones = () => run(supabase.from('task_postpones').select('*').order('created_at'));

// 내보내기: 내 데이터 전체를 JSON 하나로 ----------------------------------
export async function exportAll() {
  const tables = [
    'plans',
    'plan_revisions',
    'tasks',
    'task_postpones',
    'executions',
    'completions',
    'reviews',
    'day_entries',
    'keywords',
    'ddays',
    'time_blocks',
  ];
  const results = await Promise.all(
    tables.map((t) =>
      t === 'ddays'
        ? fetchDdays().then((r) => r ?? [])
        : t === 'time_blocks'
          ? fetchTimeBlocks().then((r) => r ?? [])
          : run(supabase.from(t).select('*')),
    ),
  );
  const out = {
    schema: 'pds-schema-v2',
    exported_at: new Date().toISOString(),
    timezone: 'Asia/Seoul (시각은 UTC로 저장)',
    time_unit: 'minutes',
  };
  tables.forEach((t, i) => {
    out[t] = results[i];
  });
  return out;
}
