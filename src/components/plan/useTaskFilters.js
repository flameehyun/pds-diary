import { useEffect, useMemo, useState } from 'react';
import * as api from '../../lib/api.js';
import { addDays, todayKST } from '../../lib/date.js';

// 필터 기본값. scope: 'plan'(이 분야) | 'all'(모든 분야) | 분야 id, due: 마감일 범위
export const NO_FILTER = {
  q: '',
  status: 'all',
  tag: 'all',
  sort: 'due',
  scope: 'plan',
  prio: 'all',
  due: 'all',
  from: '',
  to: '',
};

// 필터 기억 (이 브라우저에만, 분야마다 따로)
const FILTER_KEY = 'pds-filter:';
function loadFilter(planId) {
  try {
    return { ...NO_FILTER, ...JSON.parse(localStorage.getItem(FILTER_KEY + planId) || '{}') };
  } catch {
    return NO_FILTER;
  }
}

export const DUE_LABEL = {
  all: '전체',
  today: '오늘',
  week: '이번 주',
  next7: '앞으로 7일',
  past: '지난 마감',
  range: '직접 고르기',
};

// 마감일 범위 → { from, to }
function dueRange(due, today, from, to) {
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // 월요일 0
  if (due === 'today') return { from: today, to: today };
  if (due === 'week') return { from: addDays(today, -dow), to: addDays(today, 6 - dow) };
  if (due === 'next7') return { from: today, to: addDays(today, 6) };
  if (due === 'past') return { from: '', to: addDays(today, -1) };
  if (due === 'range') return { from, to };
  return { from: '', to: '' };
}

export const STATUS_LABEL = {
  all: '전체',
  todo: '진행 중',
  done: '완료',
  late: '지연',
  blocked: '막힘 있음',
  partial: '△ 일부만 함',
  postponed: '미룬 적 있음',
};

// 할 일 탭의 조건 상태: 조건 · 근거 안내(drill) · 서버 조회 결과 · 걸린 조건 칩
export function useTaskFilters({ plan, plans, version, notify }) {
  const [filters, setFilters] = useState(() => loadFilter(plan.id));
  // 조건을 바꿀 때마다 분야별로 기억 → 새로고침하거나 다른 화면에 다녀와도 그대로
  const saveFilters = (f) => {
    setFilters(f);
    try {
      localStorage.setItem(FILTER_KEY + plan.id, JSON.stringify({ ...f, q: f.q.slice(0, 100) }));
    } catch {
      /* 저장 못 해도 화면은 그대로 동작 */
    }
  };
  const [drill, setDrill] = useState('');
  const [rows, setRows] = useState([]);
  const planById = useMemo(() => Object.fromEntries(plans.map((p) => [p.id, p])), [plans]);
  // 지금 걸린 조건들: [키, 보여줄 글, 풀 때 되돌릴 값]
  const activeChips = [
    filters.scope !== 'plan' && [
      'scope',
      `분야: ${filters.scope === 'all' ? '모든 분야' : planById[filters.scope]?.title}`,
      { scope: 'plan' },
    ],
    filters.status !== 'all' && ['status', `상태: ${STATUS_LABEL[filters.status]}`, { status: 'all' }],
    filters.prio !== 'all' && ['prio', `우선순위: ${filters.prio}`, { prio: 'all' }],
    filters.due !== 'all' && [
      'due',
      `마감: ${filters.due === 'range' ? `${filters.from || '처음'} ~ ${filters.to || '끝'}` : DUE_LABEL[filters.due]}`,
      { due: 'all', from: '', to: '' },
    ],
    filters.tag !== 'all' && ['tag', `태그: #${filters.tag}`, { tag: 'all' }],
    filters.q.trim() && ['q', `검색: ${filters.q.trim()}`, { q: '' }],
  ].filter(Boolean);

  // 분야를 바꾸면 그 분야에서 기억한 조건으로
  useEffect(() => {
    setDrill('');
    setFilters(loadFilter(plan.id));
  }, [plan.id]);

  useEffect(() => {
    let alive = true;
    api
      .fetchTasks(plan.id, {
        ...filters,
        scope: filters.scope === 'plan' ? plan.id : filters.scope,
        ...dueRange(filters.due, todayKST(), filters.from, filters.to),
      })
      .then((r) => {
        if (alive) setRows(r);
      })
      .catch((e) => notify(e.message));
    return () => {
      alive = false;
    };
  }, [plan.id, filters, version, notify]);

  return { filters, saveFilters, drill, setDrill, rows, activeChips };
}
