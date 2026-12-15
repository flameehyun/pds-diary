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
