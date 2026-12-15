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
