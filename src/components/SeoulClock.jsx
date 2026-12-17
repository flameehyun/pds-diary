import { useEffect, useState } from 'react';
import { longTitle, toKstDate, toKstTime } from '../lib/date.js';

// 서울 기준 오늘 날짜와 지금 시각. 매 분 바뀝니다.
export default function SeoulClock({ className = '' }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  const iso = now.toISOString();
  return (
    <span className={`seoul-clock ${className}`}>
      <b>SEOUL</b>
      <span>{longTitle(toKstDate(iso))}</span>
      <time dateTime={iso}>{toKstTime(iso)}</time>
    </span>
  );
}
