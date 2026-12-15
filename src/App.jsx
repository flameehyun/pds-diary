import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { configured } from './lib/supabase.js';
import * as api from './lib/api.js';
import { todayKST } from './lib/date.js';
import { moodOf } from './lib/moods.js';
import CreatePlan from './components/CreatePlan.jsx';
import DayPage from './components/DayPage.jsx';
import PlanBook from './components/PlanBook.jsx';
import ExportPanel from './components/ExportPanel.jsx';

const EMPTY = { tasks: [], executions: [], completions: [], reviews: [], revisions: [], summary: null, dayEntries: [], keywords: [], postpones: [], ddays: [] };

export default function App() {
  const [plan, setPlan] = useState(null);
  const [data, setData] = useState(EMPTY);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [view, setView] = useState('day');
  const [date, setDate] = useState(todayKST());
  const [showExport, setShowExport] = useState(false);
  const [bookFocus, setBookFocus] = useState(null);

  const toastTimer = useRef(0);
  const notify = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 3500);
  }, []);

  const reload = useCallback(async () => {
    if (!configured) return;
    try {
      const p = await api.fetchPlan();
      setPlan(p);
      if (!p) { setData(EMPTY); return; }
      const [tasks, executions, completions, reviews, revisions, summary, dayEntries, keywords, postpones, ddays] = await Promise.all([
        api.fetchAllTasks(p.id), api.fetchExecutions(), api.fetchCompletions(), api.fetchReviews(p.id),
        api.fetchRevisions(p.id), api.fetchSummary(p.id), api.fetchDayEntries(), api.fetchKeywords(), api.fetchPostpones(),
        api.fetchDdays(),
      ]);
      setData({ tasks, executions, completions, reviews, revisions, summary, dayEntries, keywords, postpones, ddays });
      setVersion((v) => v + 1);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  // 화면에서 데이터를 바꾸는 모든 동작은 이 함수를 거쳐 저장 → 다시 불러오기를 합니다.
  const act = useCallback(async (fn, okMsg) => {
    try {
      const r = await fn();
      await reload();
      if (okMsg) notify(typeof okMsg === 'function' ? okMsg(r) : okMsg);
      return r;
    } catch (e) {
      notify(`저장하지 못했어요: ${e.message}`);
      return undefined;
    }
  }, [reload, notify]);

  const entryByDate = useMemo(() => Object.fromEntries(data.dayEntries.map((d) => [d.entry_date, d])), [data.dayEntries]);
  const mood = moodOf(entryByDate[date]?.mood);
  const themeStyle = { '--main': mood.main, '--tint': mood.tint, '--glow': mood.glow };

  const openBook = (focus) => { setBookFocus(focus ?? null); setView('book'); };

  return (
    <div className="app" style={themeStyle}>
      <div className="wrap">
        <header className="top">
          <div>
            <p className="eyebrow">Plan-Do-See 다이어리</p>
            <p className="brand">{plan ? plan.title : '나의 계획 일지'}</p>
          </div>
          {plan && (
            <div className="top-actions">
              <button className={view === 'day' ? 'btn btn-primary' : 'btn'} aria-current={view === 'day' ? 'page' : undefined} onClick={() => setView('day')}>오늘 페이지</button>
              <button className={view === 'book' ? 'btn btn-primary' : 'btn'} aria-current={view === 'book' ? 'page' : undefined} onClick={() => openBook(null)}>계획 노트</button>
              <button className="btn" aria-expanded={showExport} onClick={() => setShowExport((s) => !s)}>JSON 내보내기</button>
            </div>
          )}
        </header>

        <p className="notice" role="note">지금은 로그인이 없어 링크를 아는 사람은 누구나 볼 수 있습니다. 남이 봐도 괜찮은 내용만 넣으세요.</p>

        {!configured && (
          <div className="card error">Supabase 설정이 없어요. <code>.env.example</code>을 <code>.env.local</code>로 복사해 URL과 anon 키를 넣은 뒤 다시 실행하세요.</div>
        )}
        {error && <div className="card error" role="alert">데이터를 불러오지 못했어요: {error}</div>}
        {configured && loading && <p className="muted">불러오는 중…</p>}

        {showExport && plan && <ExportPanel onClose={() => setShowExport(false)} />}

        {configured && !loading && !plan && !error && <CreatePlan act={act} />}

        {plan && view === 'day' && (
          <DayPage plan={plan} data={data} date={date} setDate={setDate} entryByDate={entryByDate} act={act} notify={notify} openBook={openBook} />
        )}
        {plan && view === 'book' && (
          <PlanBook plan={plan} data={data} version={version} act={act} notify={notify} focus={bookFocus} setFocus={setBookFocus}
            goDay={(d) => { setDate(d); setView('day'); }} />
        )}

        <p className="foot muted">시각은 UTC로 저장해 서울 시간으로 표시하고, 시간 값은 모두 분 단위 정수입니다.</p>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
