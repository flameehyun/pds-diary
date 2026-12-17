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
