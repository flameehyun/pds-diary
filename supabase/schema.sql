-- PDS 다이어리 (T06) DB 스키마
-- Supabase 대시보드 > SQL Editor에 통째로 붙여 넣고 한 번 실행하세요.
-- 규칙
--   * 시각(timestamptz)은 UTC로 저장하고, 화면에서는 Asia/Seoul로 표시합니다.
--   * 날짜(date)는 서울 시간 기준 달력 날짜입니다. "오늘"도 서울 시간으로 계산합니다.
--   * 시간 값은 모두 분 단위 정수입니다.
--   * T06은 로그인이 없으므로 anon 역할에 읽기·쓰기를 열어 둡니다. T07에서 user_id + RLS로 바꿉니다.

create extension if not exists pgcrypto;

-- 1. 계획 --------------------------------------------------------------
create table if not exists plans (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null check (char_length(title) between 1 and 200),
  period_start       date not null,
  period_end         date not null,
  priority           text not null check (priority in ('높음', '보통', '낮음')),
  success_criteria   text not null check (char_length(success_criteria) between 1 and 500),
  estimated_minutes  integer not null check (estimated_minutes > 0),
  current_version    integer not null default 1,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (period_end >= period_start)
);

-- 2. 회고 (계획 수정 이력이 참조하므로 먼저 만듭니다) --------------------
create table if not exists reviews (
  id               uuid primary key default gen_random_uuid(),
  no               bigint generated always as identity unique,
  plan_id          uuid not null references plans(id),
  review_date      date not null,
  body             text not null default '' check (char_length(body) <= 5000),
  improvement      text not null check (char_length(improvement) between 1 and 300),
  applied_version  integer,
  created_at       timestamptz not null default now()
);

-- 3. 계획 수정 이력: 추가만 하고 고치거나 지우지 않습니다 -----------------
create table if not exists plan_revisions (
  id                 uuid primary key default gen_random_uuid(),
  plan_id            uuid not null references plans(id),
  version            integer not null,
  title              text not null,
  period_start       date not null,
  period_end         date not null,
  priority           text not null,
  success_criteria   text not null,
  estimated_minutes  integer not null,
  reason             text not null,
  review_id          uuid references reviews(id),
  created_at         timestamptz not null default now(),
  unique (plan_id, version)
);

-- 4. 할 일 (삭제는 deleted_at 표시) ----------------------------------------
create table if not exists tasks (
  id                 uuid primary key default gen_random_uuid(),
  no                 bigint generated always as identity unique,
  plan_id            uuid not null references plans(id),
  title              text not null check (char_length(title) between 1 and 200),
  due_date           date not null,
  priority           text not null check (priority in ('높음', '보통', '낮음')),
  tags               text[] not null default '{}',
  estimated_minutes  integer not null check (estimated_minutes > 0),
  partial            boolean not null default false,
  deleted_at         timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- 5. 미룬 기록 -------------------------------------------------------------
create table if not exists task_postpones (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references tasks(id),
  from_due    date not null,
  to_due      date not null,
  created_at  timestamptz not null default now()
);

-- 6. 실행 기록: 계획·할 일 값을 바꾸지 않고 새 줄로만 쌓입니다 --------------
create table if not exists executions (
  id              uuid primary key default gen_random_uuid(),
  no              bigint generated always as identity unique,
  task_id         uuid not null references tasks(id),
  started_at      timestamptz not null,
  ended_at        timestamptz not null,
  actual_minutes  integer generated always as ((extract(epoch from (ended_at - started_at)) / 60)::integer) stored,
  blocker         text check (blocker is null or char_length(blocker) <= 500),
  created_at      timestamptz not null default now(),
  check (ended_at > started_at)
);

-- 7. 완료 기록: 멱등성 키 유니크 + 할 일당 유효한 완료 1건 --------------------
create table if not exists completions (
  id               uuid primary key default gen_random_uuid(),
  no               bigint generated always as identity unique,
  task_id          uuid not null references tasks(id),
  idempotency_key  text not null unique,
  completed_at     timestamptz not null default now(),
  canceled_at      timestamptz
);
create unique index if not exists completions_one_active_per_task
  on completions (task_id) where canceled_at is null;

-- 8. 하루 기록(기분·일기)과 핵심 키워드 -------------------------------------
create table if not exists day_entries (
  entry_date  date primary key,
  mood        text check (mood is null or mood in ('clear', 'calm', 'focus', 'tired')),
  diary       text not null default '' check (char_length(diary) <= 10000),
  updated_at  timestamptz not null default now()
);

create table if not exists keywords (
  id          uuid primary key default gen_random_uuid(),
  entry_date  date not null,
  word        text not null check (char_length(word) between 1 and 100),
  note        text not null default '' check (char_length(note) <= 500),
  created_at  timestamptz not null default now()
);

-- 할 일 상태를 한곳에서 계산하는 뷰 ----------------------------------------
-- 회고 집계와 "근거 기록" 목록이 모두 이 뷰를 쓰므로 숫자와 목록이 어긋나지 않습니다.
create or replace view task_status with (security_invoker = true) as
select
  t.*,
  case t.priority when '높음' then 0 when '보통' then 1 else 2 end as priority_rank,
  s.is_done,
  (not s.is_done and t.due_date < (now() at time zone 'Asia/Seoul')::date) as is_late,
  s.has_blocker,
  s.actual_minutes,
  s.postpone_count,
  s.original_due
from tasks t
cross join lateral (
  select
    exists (select 1 from completions c where c.task_id = t.id and c.canceled_at is null) as is_done,
    exists (select 1 from executions e where e.task_id = t.id and nullif(btrim(e.blocker), '') is not null) as has_blocker,
    coalesce((select sum(e.actual_minutes) from executions e where e.task_id = t.id), 0)::integer as actual_minutes,
    (select count(*) from task_postpones p where p.task_id = t.id)::integer as postpone_count,
    (select p.from_due from task_postpones p where p.task_id = t.id order by p.created_at limit 1) as original_due
) s;

-- 회고 집계: 카드 4 통과 기준을 그대로 옮긴 식 ------------------------------
create or replace function review_summary(p_plan_id uuid)
returns json
language sql stable security invoker
as $$
  select json_build_object(
    'today_kst',          (now() at time zone 'Asia/Seoul')::date,
    'planned',            count(*),
    'done',               count(*) filter (where is_done),
    'late',               count(*) filter (where is_late),
    'blocked',            count(*) filter (where has_blocker),
    'estimated_minutes',  coalesce(sum(estimated_minutes), 0),
    'actual_minutes',     coalesce(sum(actual_minutes), 0),
    'diff_minutes',       coalesce(sum(actual_minutes), 0) - coalesce(sum(estimated_minutes), 0),
    'done_estimated',     coalesce(sum(estimated_minutes) filter (where is_done), 0),
    'done_actual',        coalesce(sum(actual_minutes) filter (where is_done), 0)
  )
  from task_status
  where plan_id = p_plan_id and deleted_at is null;
$$;

-- 계획 만들기: 계획과 최초 계획(v1) 이력을 함께 저장 --------------------------
create or replace function create_plan(
  p_title text, p_period_start date, p_period_end date, p_priority text,
  p_success_criteria text, p_estimated_minutes integer
) returns uuid
language plpgsql security invoker
as $$
declare v_id uuid;
begin
  insert into plans (title, period_start, period_end, priority, success_criteria, estimated_minutes)
  values (p_title, p_period_start, p_period_end, p_priority, p_success_criteria, p_estimated_minutes)
  returning id into v_id;

  insert into plan_revisions (plan_id, version, title, period_start, period_end, priority, success_criteria, estimated_minutes, reason)
  values (v_id, 1, p_title, p_period_start, p_period_end, p_priority, p_success_criteria, p_estimated_minutes, '최초 계획');
  return v_id;
end $$;

-- 계획 고치기: 계획 ID는 그대로, 내용과 새 버전 이력을 함께 저장 --------------
create or replace function revise_plan(
  p_plan_id uuid, p_title text, p_period_start date, p_period_end date, p_priority text,
  p_success_criteria text, p_estimated_minutes integer, p_reason text, p_review_id uuid default null
) returns integer
language plpgsql security invoker
as $$
declare v_version integer;
begin
  if coalesce(btrim(p_reason), '') = '' then
    raise exception '바꾼 이유를 적어 주세요';
  end if;

  update plans set
    title = p_title, period_start = p_period_start, period_end = p_period_end, priority = p_priority,
    success_criteria = p_success_criteria, estimated_minutes = p_estimated_minutes,
    current_version = current_version + 1, updated_at = now()
  where id = p_plan_id
  returning current_version into v_version;

  if v_version is null then
    raise exception '계획을 찾을 수 없어요';
  end if;

  insert into plan_revisions (plan_id, version, title, period_start, period_end, priority, success_criteria, estimated_minutes, reason, review_id)
  values (p_plan_id, v_version, p_title, p_period_start, p_period_end, p_priority, p_success_criteria, p_estimated_minutes, p_reason, p_review_id);
  return v_version;
end $$;

-- 회고 저장 + 개선점을 다음 계획(새 버전)에 반영 -----------------------------
create or replace function save_review(
  p_plan_id uuid, p_review_date date, p_body text, p_improvement text,
  p_new_estimated_minutes integer default null, p_new_success_criteria text default null
) returns json
language plpgsql security invoker
as $$
declare
  v_plan plans%rowtype;
  v_review reviews%rowtype;
  v_version integer;
begin
  select * into v_plan from plans where id = p_plan_id;
  if not found then raise exception '계획을 찾을 수 없어요'; end if;

  insert into reviews (plan_id, review_date, body, improvement)
  values (p_plan_id, p_review_date, coalesce(p_body, ''), p_improvement)
  returning * into v_review;

  v_version := revise_plan(
    p_plan_id, v_plan.title, v_plan.period_start, v_plan.period_end, v_plan.priority,
    coalesce(nullif(btrim(p_new_success_criteria), ''), v_plan.success_criteria),
    coalesce(p_new_estimated_minutes, v_plan.estimated_minutes),
    'R-' || v_review.no || ' 개선점 반영: ' || p_improvement,
    v_review.id
  );

  update reviews set applied_version = v_version where id = v_review.id;
  return json_build_object('review_id', v_review.id, 'review_no', v_review.no, 'applied_version', v_version);
end $$;

-- 완료 처리: 같은 키나 이미 유효한 완료가 있으면 저장하지 않음 -----------------
create or replace function complete_task(p_task_id uuid, p_idempotency_key text)
returns json
language plpgsql security invoker
as $$
declare v_id uuid;
begin
  insert into completions (task_id, idempotency_key)
  values (p_task_id, p_idempotency_key)
  on conflict do nothing
  returning id into v_id;

  if v_id is null then
    return json_build_object('status', 'duplicate');
  end if;

  update tasks set partial = false, updated_at = now() where id = p_task_id;
  return json_build_object('status', 'created', 'completion_id', v_id);
end $$;

-- 완료 취소: 기록을 지우지 않고 취소 시각만 남김 ------------------------------
create or replace function cancel_completion(p_task_id uuid)
returns integer
language sql security invoker
as $$
  with c as (
    update completions set canceled_at = now()
    where task_id = p_task_id and canceled_at is null
    returning 1
  ) select count(*)::integer from c;
$$;

-- 미루기: 마감일을 바꾸고 원래 날짜를 기록 ----------------------------------
create or replace function postpone_task(p_task_id uuid, p_to_due date)
returns void
language plpgsql security invoker
as $$
declare v_from date;
begin
  select due_date into v_from from tasks where id = p_task_id and deleted_at is null;
  if v_from is null then raise exception '할 일을 찾을 수 없어요'; end if;
  insert into task_postpones (task_id, from_due, to_due) values (p_task_id, v_from, p_to_due);
  update tasks set due_date = p_to_due, updated_at = now() where id = p_task_id;
end $$;

-- 접근 권한 (T06: 로그인 없음) ---------------------------------------------
alter table plans          enable row level security;
alter table plan_revisions enable row level security;
alter table reviews        enable row level security;
alter table tasks          enable row level security;
alter table task_postpones enable row level security;
alter table executions     enable row level security;
alter table completions    enable row level security;
alter table day_entries    enable row level security;
alter table keywords       enable row level security;

-- 읽기: 모두 공개 (첫 화면에 안내 문구 표시)
create policy t06_read on plans          for select to anon, authenticated using (true);
create policy t06_read on plan_revisions for select to anon, authenticated using (true);
create policy t06_read on reviews        for select to anon, authenticated using (true);
create policy t06_read on tasks          for select to anon, authenticated using (true);
create policy t06_read on task_postpones for select to anon, authenticated using (true);
create policy t06_read on executions     for select to anon, authenticated using (true);
create policy t06_read on completions    for select to anon, authenticated using (true);
create policy t06_read on day_entries    for select to anon, authenticated using (true);
create policy t06_read on keywords       for select to anon, authenticated using (true);

-- 쓰기: 이력 표(plan_revisions, task_postpones)는 추가만, 할 일은 삭제 대신 deleted_at 표시
create policy t06_insert on plans          for insert to anon, authenticated with check (true);
create policy t06_update on plans          for update to anon, authenticated using (true) with check (true);
create policy t06_insert on plan_revisions for insert to anon, authenticated with check (true);
create policy t06_insert on reviews        for insert to anon, authenticated with check (true);
create policy t06_update on reviews        for update to anon, authenticated using (true) with check (true);
create policy t06_insert on tasks          for insert to anon, authenticated with check (true);
create policy t06_update on tasks          for update to anon, authenticated using (true) with check (true);
create policy t06_insert on task_postpones for insert to anon, authenticated with check (true);
create policy t06_insert on executions     for insert to anon, authenticated with check (true);
create policy t06_insert on completions    for insert to anon, authenticated with check (true);
create policy t06_update on completions    for update to anon, authenticated using (true) with check (true);
create policy t06_insert on day_entries    for insert to anon, authenticated with check (true);
create policy t06_update on day_entries    for update to anon, authenticated using (true) with check (true);
create policy t06_insert on keywords       for insert to anon, authenticated with check (true);
create policy t06_delete on keywords       for delete to anon, authenticated using (true);

-- Data API 권한: 새 표에 자동으로 권한을 주지 않는 프로젝트에서도 동작하도록 직접 줍니다.
-- 정책과 같은 범위만 줍니다 (이력 표는 추가만, 할 일·실행 기록은 삭제 권한 없음).
grant usage on schema public to anon, authenticated;
grant select, insert         on plan_revisions, task_postpones, executions to anon, authenticated;
grant select, insert, update on plans, reviews, tasks, completions, day_entries to anon, authenticated;
grant select, insert, delete on keywords to anon, authenticated;
grant select on task_status to anon, authenticated;
grant execute on function review_summary(uuid), create_plan(text, date, date, text, text, integer),
  revise_plan(uuid, text, date, date, text, text, integer, text, uuid), save_review(uuid, date, text, text, integer, text),
  complete_task(uuid, text), cancel_completion(uuid), postpone_task(uuid, date) to anon, authenticated;

-- 002: D-day (시험일·수료일 같은 목표 날짜) 표 추가
-- 이미 schema.sql을 실행한 DB에서는 이 파일만 SQL Editor에서 실행하면 됩니다.
create table if not exists ddays (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 1 and 60),
  target_date  date not null,
  created_at   timestamptz not null default now()
);

alter table ddays enable row level security;

drop policy if exists t06_read   on ddays;
drop policy if exists t06_insert on ddays;
drop policy if exists t06_update on ddays;
drop policy if exists t06_delete on ddays;
create policy t06_read   on ddays for select to anon, authenticated using (true);
create policy t06_insert on ddays for insert to anon, authenticated with check (true);
create policy t06_update on ddays for update to anon, authenticated using (true) with check (true);
create policy t06_delete on ddays for delete to anon, authenticated using (true);

grant select, insert, update, delete on ddays to anon, authenticated;

-- Data API가 새 표를 바로 알아보도록 알림
notify pgrst, 'reload schema';


-- 003: 하루 페이지에 날씨와 컨디션 추가
-- 이미 schema.sql(과 002)을 실행한 DB에서는 이 파일만 SQL Editor에서 한 번 실행하면 됩니다.
alter table day_entries add column if not exists weather text
  check (weather is null or weather in ('sunny', 'partly', 'cloudy', 'rain', 'snow'));
alter table day_entries add column if not exists condition text
  check (condition is null or condition in ('great', 'good', 'okay', 'tired', 'sick'));

-- Data API가 새 칸을 바로 알아보도록 스키마를 다시 읽게 합니다.
notify pgrst, 'reload schema';

-- 004: 할 일마다 코멘트(한 일에 대한 메모) 추가
-- 이미 앞의 SQL을 실행한 DB에서는 이 파일만 SQL Editor에서 한 번 실행하면 됩니다.
alter table tasks add column if not exists comment text not null default ''
  check (char_length(comment) <= 1000);

-- task_status 보기는 tasks의 칸 목록을 만들 때 고정하므로, 새 칸이 보이도록 다시 만듭니다.
drop view if exists task_status;
create view task_status with (security_invoker = true) as
select
  t.*,
  case t.priority when '높음' then 0 when '보통' then 1 else 2 end as priority_rank,
  s.is_done,
  (not s.is_done and t.due_date < (now() at time zone 'Asia/Seoul')::date) as is_late,
  s.has_blocker,
  s.actual_minutes,
  s.postpone_count,
  s.original_due
from tasks t
cross join lateral (
  select
    exists (select 1 from completions c where c.task_id = t.id and c.canceled_at is null) as is_done,
    exists (select 1 from executions e where e.task_id = t.id and nullif(btrim(e.blocker), '') is not null) as has_blocker,
    coalesce((select sum(e.actual_minutes) from executions e where e.task_id = t.id), 0)::integer as actual_minutes,
    (select count(*) from task_postpones p where p.task_id = t.id)::integer as postpone_count,
    (select p.from_due from task_postpones p where p.task_id = t.id order by p.created_at limit 1) as original_due
) s;
grant select on task_status to anon, authenticated;

notify pgrst, 'reload schema';

-- 005: 타임테이블 (하루 시간 계획) 표 추가
-- 이미 앞의 SQL을 실행한 DB에서는 이 파일만 SQL Editor에서 한 번 실행하면 됩니다.
-- 시간은 그날 0시부터 센 분(0~1440)으로 저장합니다. 실제 한 일은 executions 표를 그대로 씁니다.
create table if not exists time_blocks (
  id          uuid primary key default gen_random_uuid(),
  block_date  date not null,
  start_min   integer not null check (start_min between 0 and 1439),
  end_min     integer not null check (end_min between 1 and 1440),
  title       text not null check (char_length(btrim(title)) between 1 and 100),
  plan_id     uuid references plans(id),
  task_id     uuid references tasks(id),
  created_at  timestamptz not null default now(),
  check (end_min > start_min)
);
create index if not exists time_blocks_date_idx on time_blocks (block_date);

alter table time_blocks enable row level security;

drop policy if exists t06_read   on time_blocks;
drop policy if exists t06_insert on time_blocks;
drop policy if exists t06_delete on time_blocks;
create policy t06_read   on time_blocks for select to anon, authenticated using (true);
create policy t06_insert on time_blocks for insert to anon, authenticated with check (true);
create policy t06_delete on time_blocks for delete to anon, authenticated using (true);

grant select, insert, delete on time_blocks to anon, authenticated;

notify pgrst, 'reload schema';

-- 006: 우선순위를 4단계(긴급 · 높음 · 보통 · 낮음)로 늘리고, 계획 번호(P-n)를 붙입니다.
-- 이미 앞의 SQL을 실행한 DB에서는 이 파일만 SQL Editor에서 한 번 실행하면 됩니다.
-- 기존 값(높음 · 보통 · 낮음)은 그대로 유지되고, '긴급'이 새로 추가됩니다.

-- 0) 계획에도 사람이 읽는 번호(P-1, P-2 …)를 붙입니다. 기존 계획은 만든 순서대로 채워져요.
alter table plans add column if not exists no bigint generated always as identity unique;

-- 1) plans · tasks의 우선순위 검사 규칙을 지우고 4단계로 다시 만듭니다.
do $$
declare r record;
begin
  for r in
    select conrelid::regclass as tbl, conname
    from pg_constraint
    where contype = 'c'
      and conrelid in ('plans'::regclass, 'tasks'::regclass)
      and pg_get_constraintdef(oid) like '%priority%'
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

alter table plans add constraint plans_priority_check check (priority in ('긴급', '높음', '보통', '낮음'));
alter table tasks add constraint tasks_priority_check check (priority in ('긴급', '높음', '보통', '낮음'));

-- 2) 정렬용 순위(priority_rank)도 4단계로: 긴급 0 → 높음 1 → 보통 2 → 낮음 3
drop view if exists task_status;
create view task_status with (security_invoker = true) as
select
  t.*,
  case t.priority when '긴급' then 0 when '높음' then 1 when '보통' then 2 else 3 end as priority_rank,
  s.is_done,
  (not s.is_done and t.due_date < (now() at time zone 'Asia/Seoul')::date) as is_late,
  s.has_blocker,
  s.actual_minutes,
  s.postpone_count,
  s.original_due
from tasks t
cross join lateral (
  select
    exists (select 1 from completions c where c.task_id = t.id and c.canceled_at is null) as is_done,
    exists (select 1 from executions e where e.task_id = t.id and nullif(btrim(e.blocker), '') is not null) as has_blocker,
    coalesce((select sum(e.actual_minutes) from executions e where e.task_id = t.id), 0)::integer as actual_minutes,
    (select count(*) from task_postpones p where p.task_id = t.id)::integer as postpone_count,
    (select p.from_due from task_postpones p where p.task_id = t.id order by p.created_at limit 1) as original_due
) s;
grant select on task_status to anon, authenticated;

notify pgrst, 'reload schema';
