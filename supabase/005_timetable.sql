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
