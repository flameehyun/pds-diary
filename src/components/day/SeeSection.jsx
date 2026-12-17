import { useState } from 'react';
import * as api from '../../lib/api.js';
import { Opt, Req, SectionHead } from '../ui.jsx';

const EMPTY = { body: '', improvement: '', new_estimated_minutes: '', new_success_criteria: '' };

// See 구역: 이날 숫자 요약 + 회고. 회고의 개선점은 고른 분야 계획의 새 버전으로 반영됩니다.
export default function SeeSection({ date, plan, plans, stats, review, act, notify, openBook }) {
  const [rv, setRv] = useState(EMPTY);
  const set = (k) => (e) => setRv({ ...rv, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    if (!rv.improvement.trim()) {
      notify('다음 계획에 반영할 개선점 한 줄을 적어 주세요.');
      return;
    }
    const r = await act(
      () => api.saveReview(plan.id, { review_date: date, ...rv }),
      (res) => `회고를 저장하고 계획 v${res.applied_version}에 반영했어요.`,
    );
    if (r !== undefined) setRv(EMPTY);
  };

  return (
    <section className="sec">
      <SectionHead mark="See" title="돌아보기" />
      {plans.length > 1 && (
        <p className="small muted">
          회고는 위에서 고른 계획 <strong>{plan.title}</strong>에 반영돼요.
        </p>
      )}
      <p className="lead">
        이날 {stats.minutes}분 공부했고, 할 일 {stats.done}개를 끝냈어요. 막힌 순간은 {stats.blocks}번이었어요.
      </p>

      {review ? (
        <div className="stack-sm">
          {review.body && <p className="serif prose">{review.body}</p>}
          <div className="note-box">
            <p className="small">다음 계획에 반영한 개선점 · R-{review.no}</p>
            <p>
              <strong>{review.improvement}</strong>
            </p>
            <button className="link" onClick={() => openBook('plan')}>
              계획 v{review.applied_version}에 반영됨 · 계획 노트에서 보기
            </button>
          </div>
        </div>
      ) : (
        <form className="stack-sm" onSubmit={save}>
          <label className="field">
            <span>
              오늘 어땠나요? <Opt />
            </span>
            <textarea
              className="lined"
              rows={4}
              value={rv.body}
              onChange={set('body')}
              maxLength={5000}
              placeholder="잘 된 점, 막힌 점, 예상과 달랐던 점"
            />
          </label>
          <label className="field">
            <span>
              다음 계획에 반영할 개선점 한 줄 <Req />
            </span>
            <input
              className="input"
              value={rv.improvement}
              onChange={set('improvement')}
              maxLength={300}
              required
              placeholder="예: 모델링 할 일은 예상 시간을 1.5배로 잡는다"
            />
          </label>
          <div className="row-form">
            <label className="field">
              <span>
                계획 예상 시간 바꾸기(분) <Opt />
              </span>
              <input
                className="input"
                type="number"
                min="1"
                value={rv.new_estimated_minutes}
                onChange={set('new_estimated_minutes')}
                placeholder={`지금 ${plan.estimated_minutes}`}
              />
            </label>
            <label className="field grow">
              <span>
                성공 기준 바꾸기 <Opt />
              </span>
              <input
                className="input"
                value={rv.new_success_criteria}
                onChange={set('new_success_criteria')}
                maxLength={500}
                placeholder={plan.success_criteria}
              />
            </label>
          </div>
          <div>
            <button className="btn btn-primary" type="submit">
              회고 저장 · 계획에 반영
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
