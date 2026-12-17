// 회고 집계: 할 일(개) | 시간(분). 숫자를 누르면 근거 목록으로 이동
export default function PlanSummary({ s, col, goTasks, goExecs }) {
  const tiles = [
    {
      label: '계획 수',
      value: s.planned,
      unit: '개',
      c: '#2F7FD0',
      go: () => goTasks('all', `계획 수 ${s.planned}개 = 삭제되지 않은 할 일`),
    },
    {
      label: '완료',
      value: s.done,
      unit: '개',
      c: '#6A4FD8',
      go: () => goTasks('done', `완료 ${s.done}개 = 지금 완료 상태인 할 일`),
    },
    {
      label: '지연',
      alert: true,
      value: s.late,
      unit: '개',
      c: '#8A3A3A',
      go: () => goTasks('late', `지연 ${s.late}개 = 미완료이면서 마감일이 ${s.today_kst}(서울)보다 앞선 할 일`),
    },
    {
      label: '막힘',
      alert: true,
      value: s.blocked,
      unit: '개',
      c: '#B0662B',
      go: () => goTasks('blocked', `막힘 ${s.blocked}개 = 막힘 사유가 기록된 할 일`),
    },
    {
      label: '예상 시간',
      value: s.estimated_minutes,
      unit: '분',
      c: '#1F8FB3',
      go: () => goTasks('all', `예상 ${s.estimated_minutes}분 = 아래 할 일들의 예상 시간 합`),
    },
    { label: '실제 시간', value: s.actual_minutes, unit: '분', c: '#2B3E7A', go: goExecs },
    {
      label: '차이',
      value: s.diff_minutes > 0 ? `+${s.diff_minutes}` : s.diff_minutes,
      unit: '분',
      c: '#8A5CC2',
      go: goExecs,
    },
  ];
  const dEst = s.done_estimated ?? 0;
  const dAct = s.done_actual ?? 0;
  const mx = Math.max(dEst, dAct, 1);
  const pct = dEst ? Math.round(((dAct - dEst) / dEst) * 100) : 0;

  return (
    <section className="card">
      <div className="split">
        <h2 className="h2">회고 집계</h2>
        <p className="small muted">{s.today_kst} 기준 · 숫자를 누르면 근거 목록으로</p>
      </div>
      <div className="agg">
        <div className="agg-group">
          <p className="agg-label">할 일 (개)</p>
          <div className="agg-row">
            {tiles
              .filter((k) => k.unit === '개')
              .map((k) => (
                <button key={k.label} className={k.alert && k.value > 0 ? 'stat alert' : 'stat'} onClick={k.go}>
                  <span className="stat-num">{k.value ?? 0}</span>
                  <span className="stat-label">{k.label}</span>
                </button>
              ))}
          </div>
        </div>
        <div className="agg-group">
          <p className="agg-label">시간 (분)</p>
          <div className="agg-row">
            {tiles
              .filter((k) => k.unit === '분')
              .map((k) => (
                <button key={k.label} className={k.alert && k.value > 0 ? 'stat alert' : 'stat'} onClick={k.go}>
                  <span className="stat-num">{k.value ?? 0}</span>
                  <span className="stat-label">{k.label}</span>
                </button>
              ))}
          </div>
          <div className="bars">
            <div className="bar-row">
              <span>예상</span>
              <div className="bar">
                <div style={{ width: `${(dEst / mx) * 100}%`, background: 'var(--muted)' }} />
              </div>
              <span>{dEst}분</span>
            </div>
            <div className="bar-row">
              <span>실제</span>
              <div className="bar">
                <div style={{ width: `${(dAct / mx) * 100}%`, background: col.c }} />
              </div>
              <span>{dAct}분</span>
            </div>
          </div>
        </div>
      </div>
      <p className="small muted agg-note">
        {dEst
          ? `끝낸 할 일 ${s.done}개는 예상 ${dEst}분이었는데 실제로는 ${dAct}분 걸렸어요 (${pct >= 0 ? '+' : ''}${pct}%).`
          : '끝낸 할 일이 아직 없어요.'}
      </p>
    </section>
  );
}
