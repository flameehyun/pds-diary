-- 003: 하루 페이지에 날씨와 컨디션 추가
-- 이미 schema.sql(과 002)을 실행한 DB에서는 이 파일만 SQL Editor에서 한 번 실행하면 됩니다.
alter table day_entries add column if not exists weather text
  check (weather is null or weather in ('sunny', 'partly', 'cloudy', 'rain', 'snow'));
alter table day_entries add column if not exists condition text
  check (condition is null or condition in ('great', 'good', 'okay', 'tired', 'sick'));

-- Data API가 새 칸을 바로 알아보도록 스키마를 다시 읽게 합니다.
notify pgrst, 'reload schema';
ㅇ