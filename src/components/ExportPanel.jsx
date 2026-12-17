import { useEffect, useState } from 'react';
import { exportAll } from '../lib/api.js';
import { todayKST } from '../lib/date.js';

export default function ExportPanel({ onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    exportAll()
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  const text = data ? JSON.stringify(data, null, 2) : '';
  const fileName = `pds-export-${todayKST()}.json`;

  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="card">
      <div className="split">
        <div>
          <h2 className="h3">내 데이터 전체 내보내기 · {fileName}</h2>
          {data && (
            <p className="small muted">
              계획 {data.plans.length} · 수정 이력 {data.plan_revisions.length} · 할 일 {data.tasks.length} · 실행 기록{' '}
              {data.executions.length} · 완료 기록 {data.completions.length} · 회고 {data.reviews.length} · 미룬 기록{' '}
              {data.task_postpones.length} · 하루 기록 {data.day_entries.length} · 키워드 {data.keywords.length}
            </p>
          )}
        </div>
        <div className="row-form">
          <button className="btn btn-primary" disabled={!data} onClick={download}>
            파일로 저장
          </button>
          <button className="btn" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
      {error && <p className="warn">내보내기 실패: {error}</p>}
      {!data && !error && <p className="muted">모으는 중…</p>}
      {data && <pre className="json">{text}</pre>}
    </section>
  );
}
