import { useState } from 'react';
import * as api from '../../lib/api.js';
import { Opt, Req, SectionHead } from '../ui.jsx';

// Note 구역: 이날 배운 핵심 키워드 + 한 줄 정리
export default function NoteSection({ date, keywords, act }) {
  const [kw, setKw] = useState({ word: '', note: '' });
  const set = (k) => (e) => setKw({ ...kw, [k]: e.target.value });

  const add = async (e) => {
    e.preventDefault();
    if (!kw.word.trim()) return;
    const r = await act(() => api.addKeyword({ entry_date: date, ...kw }), '키워드를 정리했어요.');
    if (r !== undefined) setKw({ word: '', note: '' });
  };

  return (
    <section className="sec">
      <SectionHead mark="Note" title="오늘 배운 핵심 키워드" />
      {keywords.map((k) => (
        <div key={k.id} className="kw">
          <span className="kw-word">{k.word}</span>
          <p className="grow">{k.note}</p>
          <button className="x" aria-label="이 키워드 지우기" onClick={() => act(() => api.deleteKeyword(k.id))}>
            ×
          </button>
        </div>
      ))}
      {keywords.length === 0 && <p className="muted">아직 정리한 키워드가 없어요.</p>}

      <form className="row-form" onSubmit={add}>
        <label className="field">
          <span>
            키워드 <Req />
          </span>
          <input
            className="input"
            value={kw.word}
            onChange={set('word')}
            maxLength={100}
            placeholder="예: train_test_split"
          />
        </label>
        <label className="field grow">
          <span>
            한 줄 정리 <Opt />
          </span>
          <input
            className="input"
            value={kw.note}
            onChange={set('note')}
            maxLength={500}
            placeholder="시험에 나올 만한 핵심을 내 말로"
          />
        </label>
        <button className="btn btn-primary" type="submit">
          키워드 추가
        </button>
      </form>
    </section>
  );
}
