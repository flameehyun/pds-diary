import { useMemo } from 'react';
import { toKstDate, todayKST } from '../lib/date.js';
import StudyBoard from './StudyBoard.jsx';
import TimeTable from './TimeTable.jsx';
import { prioRank } from './ui.jsx';
import Calendar from './day/Calendar.jsx';
import DayHeader from './day/DayHeader.jsx';
import DoSection from './day/DoSection.jsx';
import NoteSection from './day/NoteSection.jsx';
import PlanSection from './day/PlanSection.jsx';
import SeeSection from './day/SeeSection.jsx';

// 하루 한 페이지.
//  위쪽: 공부 요약(D-day·목표) 한 줄, 그 아래 달력 | 타임테이블(계획·실제) 나란히
//  아래: 날짜·기분 머리 → Plan(할 일) → Do(실행 기록) → Note(키워드) → See(회고)
// 이 파일은 그날 데이터를 골라서 각 구역에 나눠 주는 일만 합니다.
export default function DayPage({ plan, plans, data, date, setDate, entryByDate, act, notify, openBook }) {
  const entry = entryByDate[date];
  const taskById = useMemo(() => Object.fromEntries(data.tasks.map((t) => [t.id, t])), [data.tasks]);

  // 달력에 점을 찍을 날: 무엇이든 기록이 있는 날
  const recorded = useMemo(() => {
    const s = new Set();
    data.executions.forEach((e) => s.add(toKstDate(e.started_at)));
    data.reviews.forEach((r) => s.add(r.review_date));
    data.keywords.forEach((k) => s.add(k.entry_date));
    data.dayEntries.forEach((d) => d.diary?.trim() && s.add(d.entry_date));
    return s;
  }, [data]);

  const isToday = date === todayKST();
  const dayTasks = data.tasks
    .filter((t) => t.due_date === date || (isToday && t.is_late))
    // 안 끝낸 일 먼저 → 우선순위(긴급→낮음) → 마감일 → 번호
    .sort(
      (a, b) =>
        Number(a.is_done) - Number(b.is_done) ||
        prioRank(a.priority) - prioRank(b.priority) ||
        a.due_date.localeCompare(b.due_date) ||
        a.no - b.no,
    );
  const dayExecs = data.executions
    .filter((e) => toKstDate(e.started_at) === date && taskById[e.task_id])
    .sort((a, b) => a.started_at.localeCompare(b.started_at));
  const openTasks = data.tasks.filter((t) => !t.is_done);

  const stats = {
    minutes: dayExecs.reduce((s, e) => s + e.actual_minutes, 0),
    blocks: dayExecs.filter((e) => e.blocker).length,
    done: data.completions.filter((c) => !c.canceled_at && toKstDate(c.completed_at) === date).length,
  };
  const review = data.reviews.find((r) => r.plan_id === plan.id && r.review_date === date);

  return (
    <div className="stack">
      <StudyBoard
        plan={plan}
        plans={plans}
        date={date}
        dayExecs={dayExecs}
        dayTasks={dayTasks}
        ddays={data.ddays}
        act={act}
      />
      <div className="day-top">
        <Calendar date={date} setDate={setDate} recorded={recorded} entryByDate={entryByDate} />
        <section className="card tt-card" aria-label="타임테이블">
          <TimeTable
            date={date}
            plan={plan}
            plans={plans}
            openTasks={openTasks}
            dayExecs={dayExecs}
            taskById={taskById}
            blocks={data.timeBlocks}
            act={act}
            notify={notify}
          />
        </section>
      </div>

      <article className="paper">
        <DayHeader date={date} setDate={setDate} plan={plan} entry={entry} act={act} />
        <PlanSection
          date={date}
          plan={plan}
          plans={plans}
          reviews={data.reviews}
          dayTasks={dayTasks}
          act={act}
          notify={notify}
        />
        <DoSection
          date={date}
          plans={plans}
          dayExecs={dayExecs}
          openTasks={openTasks}
          taskById={taskById}
          act={act}
          notify={notify}
        />
        <NoteSection date={date} keywords={data.keywords.filter((k) => k.entry_date === date)} act={act} />
        <SeeSection
          date={date}
          plan={plan}
          plans={plans}
          stats={stats}
          review={review}
          act={act}
          notify={notify}
          openBook={openBook}
        />
      </article>
    </div>
  );
}
