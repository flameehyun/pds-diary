import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { configured } from './lib/supabase.js';
import * as api from './lib/api.js';
import { dowOf, todayKST } from './lib/date.js';
import SeoulClock from './components/SeoulClock.jsx';
import { DiaryLogo } from './components/icons.jsx';
import { moodOf, planColor } from './lib/moods.js';
import CreatePlan from './components/CreatePlan.jsx';
import DayPage from './components/DayPage.jsx';
import PlanBook from './components/PlanBook.jsx';
import ExportPanel from './components/ExportPanel.jsx';
import History from './components/History.jsx';

const EMPTY = {
  tasks: [],
  executions: [],
  completions: [],
  reviews: [],
  revisions: [],
  summary: null,
  dayEntries: [],
  keywords: [],
  postpones: [],
  ddays: [],
  timeBlocks: [],
};
const PLAN_KEY = 'pds-selected-plan';
const THEME_KEY = 'pds-theme';

// 상단 인덱스 탭 (다이어리 옆에 붙은 색 인덱스처럼)
const NAV = [
  { id: 'day', label: '오늘 페이지' },
  { id: 'book', label: '계획 노트' },
  { id: 'history', label: '누적 기록' },
];

// 처음에는 기기 설정(밝게/어둡게)을 따르고, 버튼으로 바꾸면 그 선택을 기억합니다.
const initialTheme = () =>
  localStorage.getItem(THEME_KEY) ?? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'night' : 'day');

export default function App() {
  const [plans, setPlans] = useState([]);
  const [planId, setPlanId] = useState(() => localStorage.getItem(PLAN_KEY) ?? '');
  const [data, setData] = useState(EMPTY);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [view, setView] = useState('day');
  const [theme, setTheme] = useState(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggleTheme = () =>
    setTheme((t) => {
      const next = t === 'night' ? 'day' : 'night';
      localStorage.setItem(THEME_KEY, next);
      return next;
    });
  const [date, setDate] = useState(todayKST());
  const [showExport, setShowExport] = useState(false);
  const [addingPlan, setAddingPlan] = useState(false);
  const [bookFocus, setBookFocus] = useState(null);
  const planIdRef = useRef(planId);
  planIdRef.current = planId;

  const toastTimer = useRef(0);
  const notify = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 3500);
  }, []);

  const reload = useCallback(async () => {
    if (!configured) return;
    try {
      const ps = await api.fetchPlans();
      setPlans(ps);
      if (!ps.length) {
        setData(EMPTY);
        return;
      }
      const p = ps.find((x) => x.id === planIdRef.current) ?? ps[0];
      const [
        tasks,
        executions,
        completions,
        reviews,
        revisions,
        summary,
        dayEntries,
        keywords,
        postpones,
        ddays,
        timeBlocks,
      ] = await Promise.all([
        api.fetchAllTasks(),
        api.fetchExecutions(),
        api.fetchCompletions(),
        api.fetchReviews(),
        api.fetchRevisions(p.id),
        api.fetchSummary(p.id),
        api.fetchDayEntries(),
        api.fetchKeywords(),
        api.fetchPostpones(),
        api.fetchDdays(),
        api.fetchTimeBlocks(),
      ]);
      setData({
        tasks,
        executions,
        completions,
        reviews,
        revisions,
        summary,
        dayEntries,
        keywords,
        postpones,
        ddays,
        timeBlocks,
      });
      setVersion((v) => v + 1);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload, planId]);

  // 화면에서 데이터를 바꾸는 모든 동작은 이 함수를 거쳐 저장 → 다시 불러오기를 합니다.
  const act = useCallback(
    async (fn, okMsg) => {
      try {
        const r = await fn();
        await reload();
        if (okMsg) notify(typeof okMsg === 'function' ? okMsg(r) : okMsg);
        return r;
      } catch (e) {
        notify(`저장하지 못했어요: ${e.message}`);
        return undefined;
      }
    },
    [reload, notify],
  );

  const plan = plans.find((p) => p.id === planId) ?? plans[0] ?? null;
  const choosePlan = (id) => {
    localStorage.setItem(PLAN_KEY, id);
    setPlanId(id);
    setAddingPlan(false);
  };

  const entryByDate = useMemo(
    () => Object.fromEntries(data.dayEntries.map((d) => [d.entry_date, d])),
    [data.dayEntries],
  );
  const mood = moodOf(entryByDate[date]?.mood);
  // 기분 색: 밤 모드에서는 밝은 쪽 색을 글자·버튼에, 어두운 쪽을 바탕에 씁니다.
  const themeStyle =
    theme === 'night'
      ? { '--main': mood.glow, '--on-main': '#0f1530', '--tint': '#222c56', '--glow': 'transparent' }
      : { '--main': mood.main, '--tint': mood.tint, '--glow': mood.glow };

  const openBook = (focus) => {
    setBookFocus(focus ?? null);
    setView('book');
  };

  return (
    <div className="app" style={themeStyle}>
      {/* 상단 바: 다이어리 표지처럼. 왼쪽 로고·제목·날짜 도장, 오른쪽 인덱스 탭 */}
      <header className="topbar">
        <div className="topbar-in">
          <div className="brand-box">
            <DiaryLogo />
            <div>
              <p className="eyebrow">PLAN · DO · SEE</p>
              <p className="brand">{view === 'book' && plan ? plan.title : '나의 계획 일지'}</p>
            </div>
            <span className="date-stamp">
              {todayKST().replaceAll('-', '. ')} {dowOf(todayKST())}
            </span>
          </div>
          <div className="top-tools">
            <SeoulClock className="top-clock" timeOnly />
            <div className="theme-switch" role="group" aria-label="화면 밝기">
              {[
                ['day', 'Light'],
                ['night', 'Dark'],
              ].map(([k, label]) => (
                <button key={k} aria-pressed={theme === k} onClick={() => theme !== k && toggleTheme()}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="top-right">
            {plan && (
              <nav className="top-nav" aria-label="화면 고르기">
                {NAV.map(({ id, label }) => (
                  <button
                    key={id}
                    className={view === id ? `nav-btn on nav-${id}` : `nav-btn nav-${id}`}
                    aria-current={view === id ? 'page' : undefined}
                    onClick={() => (id === 'book' ? openBook(null) : setView(id))}
                  >
                    {label}
                  </button>
                ))}
                <button className="nav-btn ghost" aria-expanded={showExport} onClick={() => setShowExport((x) => !x)}>
                  JSON 내보내기
                </button>
              </nav>
            )}
          </div>
        </div>
      </header>

      <div className="wrap">
        <p className="notice" role="note">
          지금은 로그인이 없어 링크를 아는 사람은 누구나 볼 수 있습니다. 남이 봐도 괜찮은 내용만 넣으세요.
        </p>

        {!configured && (
          <div className="card error">
            Supabase 설정이 없어요. <code>.env.example</code>을 <code>.env.local</code>로 복사해 URL과 anon 키를 넣은 뒤
            다시 실행하세요.
          </div>
        )}
        {error && (
          <div className="card error" role="alert">
            데이터를 불러오지 못했어요: {error}
          </div>
        )}
        {configured && loading && <p className="muted">불러오는 중…</p>}

        {showExport && plan && <ExportPanel onClose={() => setShowExport(false)} />}

        {configured && !loading && !plan && !error && <CreatePlan act={act} onCreated={choosePlan} />}

        {plan && (
          <nav className="plan-tabs" aria-label="분야 고르기">
            <span className="plan-tabs-label">분야</span>
            {plans.map((p) => {
              const col = planColor(plans, p.id);
              const on = p.id === plan.id;
              return (
                <button
                  key={p.id}
                  className={on ? 'plan-tab on' : 'plan-tab'}
                  aria-pressed={on}
                  onClick={() => choosePlan(p.id)}
                  style={{ '--pc': col.c, '--pbg': col.bg }}
                >
                  <span className="dot" style={{ background: col.c }} aria-hidden="true" />
                  {p.title}
                </button>
              );
            })}
            <button className="plan-tab add" aria-expanded={addingPlan} onClick={() => setAddingPlan((a) => !a)}>
              + 분야 추가
            </button>
          </nav>
        )}
        {plan && addingPlan && (
          <CreatePlan
            act={act}
            heading="새 분야 추가"
            hint="공부·업무 분야 하나(예: 팀프로젝트, 보안팀 업무)를 계획으로 적어요. 기간·성공 기준·예상 시간은 나중에 고칠 수 있어요."
            onCreated={choosePlan}
            onCancel={() => setAddingPlan(false)}
          />
        )}

        {plan && view === 'day' && (
          <DayPage
            plan={plan}
            plans={plans}
            data={data}
            date={date}
            setDate={setDate}
            entryByDate={entryByDate}
            act={act}
            notify={notify}
            openBook={openBook}
          />
        )}
        {plan && view === 'history' && (
          <History
            plans={plans}
            data={data}
            goDay={(d) => {
              setDate(d);
              setView('day');
            }}
          />
        )}
        {plan && view === 'book' && (
          <PlanBook
            plan={plan}
            plans={plans}
            data={data}
            version={version}
            act={act}
            notify={notify}
            focus={bookFocus}
            setFocus={setBookFocus}
            goDay={(d) => {
              setDate(d);
              setView('day');
            }}
          />
        )}

        <footer className="foot">
          <SeoulClock />
          <p>시각은 UTC로 저장해 서울 시간으로 표시하고, 시간 값은 모두 분 단위 정수입니다.</p>
        </footer>
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
