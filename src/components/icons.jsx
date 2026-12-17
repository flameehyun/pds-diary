// 다이어리 느낌의 선 아이콘. 색은 글자색(currentColor)을 따라갑니다.
function Svg({ size = 18, children, ...rest }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

// 로고: 끈 책갈피가 달린 스프링 다이어리
export function DiaryLogo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="diary-logo">
      <rect x="8" y="4" width="26" height="32" rx="4" fill="var(--logo-cover)" />
      <rect x="12" y="4" width="22" height="32" rx="3" fill="var(--logo-page)" opacity="0.18" />
      <path d="M27 4v13l-3-2.4-3 2.4V4z" fill="var(--logo-ribbon)" />
      <path d="M15 22h13M15 26.5h13M15 31h8" stroke="var(--logo-page)" strokeWidth="1.6" strokeLinecap="round" />
      {[9, 15, 21, 27, 33].map((y) => (
        <rect key={y} x="5" y={y - 1.5} width="7" height="3" rx="1.5" fill="var(--logo-ring)" />
      ))}
    </svg>
  );
}

export const MoonIcon = (p) => (
  <Svg {...p}>
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
  </Svg>
);

export const SunIcon = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </Svg>
);
