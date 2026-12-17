// 그날 기분이 페이지 전체의 중심색을 정합니다. (하늘 · 네이비 · 보라 · 회청)
export const MOODS = [
  { id: 'clear', name: '상쾌', main: '#2F7FD0', tint: '#E3F0FC', glow: '#BFDDF8' },
  { id: 'calm', name: '차분', main: '#2B3E7A', tint: '#E5E9F5', glow: '#C5CEEA' },
  { id: 'focus', name: '집중', main: '#6A4FD8', tint: '#EEEAFC', glow: '#D4CBF6' },
  { id: 'tired', name: '지침', main: '#5B6782', tint: '#ECEEF3', glow: '#D3D8E3' },
];

export const moodOf = (id) => MOODS.find((m) => m.id === id) ?? MOODS[0];

// 하루 페이지 구역별 색 (중심색과 별개로 고정)
export const SECTION_COLORS = {
  Plan: { c: '#2F7FD0', bg: '#E3F0FC' },
  Time: { c: '#1F8FB3', bg: '#DFF3F9' },
  Do: { c: '#6A4FD8', bg: '#EEEAFC' },
  Note: { c: '#1F8FB3', bg: '#DFF3F9' },
  See: { c: '#2B3E7A', bg: '#E5E9F5' },
  Diary: { c: '#8A5CC2', bg: '#F3ECFA' },
};

// 계획마다 고정 색 (만든 순서대로). c2는 배너 그라데이션 끝 색.
export const PLAN_COLORS = [
  { c: '#2F7FD0', c2: '#6A4FD8', bg: '#E3F0FC' },
  { c: '#6A4FD8', c2: '#2B3E7A', bg: '#EEEAFC' },
  { c: '#2B3E7A', c2: '#1F8FB3', bg: '#E5E9F5' },
  { c: '#1F8FB3', c2: '#2F7FD0', bg: '#DFF3F9' },
];
export const planColor = (plans, id) =>
  PLAN_COLORS[
    Math.max(
      0,
      plans.findIndex((p) => p.id === id),
    ) % PLAN_COLORS.length
  ];

// 그날 날씨와 컨디션 (하루 기록에 저장, 기분과 따로 고름)
export const WEATHERS = [
  { id: 'sunny', icon: '☀️', name: '맑음' },
  { id: 'partly', icon: '⛅', name: '구름 조금' },
  { id: 'cloudy', icon: '☁️', name: '흐림' },
  { id: 'rain', icon: '🌧️', name: '비' },
  { id: 'snow', icon: '❄️', name: '눈' },
];
export const CONDITIONS = [
  { id: 'great', icon: '💪', name: '최고' },
  { id: 'good', icon: '🙂', name: '좋음' },
  { id: 'okay', icon: '😐', name: '보통' },
  { id: 'tired', icon: '😪', name: '피곤' },
  { id: 'sick', icon: '🤒', name: '아픔' },
];
export const weatherOf = (id) => WEATHERS.find((w) => w.id === id);
export const conditionOf = (id) => CONDITIONS.find((c) => c.id === id);
