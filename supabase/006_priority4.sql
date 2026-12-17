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
