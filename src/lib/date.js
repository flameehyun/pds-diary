// 날짜 규칙: 시각은 UTC로 저장, 화면은 Asia/Seoul. 날짜 문자열은 YYYY-MM-DD.
export const TZ = 'Asia/Seoul';
const DOW = ['일', '월', '화', '수', '목', '금', '토'];

const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });

export const todayKST = () => dateFmt.format(new Date());
export const toKstDate = (iso) => dateFmt.format(new Date(iso));
export const toKstTime = (iso) => timeFmt.format(new Date(iso));

// 서울 시간 날짜 + 시각을 '+09:00' 오프셋이 붙은 ISO 문자열로
export const kstISO = (date, time) => `${date}T${time}:00+09:00`;

export function addDays(date, n) {
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export const dowOf = (date) => DOW[new Date(`${date}T00:00:00Z`).getUTCDay()];
export const shortDate = (date) => date.slice(5).replace('-', '.');
export const dayLabel = (date) => `${shortDate(date)} (${dowOf(date)})`;
export const longTitle = (date) =>
  `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일 ${dowOf(date)}요일`;

export function minutesBetween(start, end) {
  const toMin = (s) => {
    const [h, m] = (s || '').split(':').map(Number);
    return h * 60 + m;
  };
  const m = toMin(end) - toMin(start);
  return Number.isFinite(m) ? m : 0;
}

// 두 날짜(YYYY-MM-DD) 사이 일수: b - a
export const daysBetween = (a, b) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

// 실행 기록들을 그날(서울) 시간대별 분으로 나눕니다. 결과: 길이 24 배열
export function minutesByHour(executions, date) {
  const out = Array(24).fill(0);
  const dayStart = Date.parse(`${date}T00:00:00+09:00`);
  for (const e of executions) {
    const s = Date.parse(e.started_at);
    const t = Date.parse(e.ended_at);
    for (let h = 0; h < 24; h++) {
      const hs = dayStart + h * 3600000;
      const overlap = Math.min(t, hs + 3600000) - Math.max(s, hs);
      if (overlap > 0) out[h] += Math.round(overlap / 60000);
    }
  }
  return out;
}

export const fmtMinutes = (m) => (m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`);

export function monthCells(date) {
  const y = Number(date.slice(0, 4));
  const mo = Number(date.slice(5, 7));
  const first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const cells = Array.from({ length: first }, () => null);
  for (let d = 1; d <= days; d++) cells.push(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  return { y, mo, cells };
}
