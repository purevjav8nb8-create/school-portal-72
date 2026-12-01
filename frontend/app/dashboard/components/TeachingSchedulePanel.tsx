'use client';

import { useMemo } from 'react';
import { schoolToday } from '../../../lib/schoolDate';
import type { TeachingScheduleAssignment } from '../types';

const weekdays = ['Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан'];
const periodsPerShift = 7;

function utcDay(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function activeWeekType(today: string, yearStart: string) {
  const weekNumber = Math.floor((utcDay(today) - utcDay(yearStart)) / 604_800_000) + 1;
  return weekNumber % 2 ? 'odd' : 'even';
}

export default function TeachingSchedulePanel({
  teachingSchedule,
}: {
  teachingSchedule: TeachingScheduleAssignment[];
}) {
  const today = schoolToday();
  const todayDate = new Date(`${today}T12:00:00+08:00`);
  const weekday = todayDate.getUTCDay();
  const weekType = useMemo(() => {
    const activeYear = teachingSchedule.find(
      (item) => item.start_date <= today && today <= item.end_date,
    );
    return activeYear?.academic_year_start_date
      ? activeWeekType(today, activeYear.academic_year_start_date)
      : 'odd';
  }, [teachingSchedule, today]);
  const lessons = teachingSchedule
    .filter((item) => (
      item.start_date <= today
      && today <= item.end_date
      && Number.isInteger(item.weekday)
      && Number.isInteger(item.lesson_number)
      && (item.week_type === 'all' || !item.week_type || item.week_type === weekType)
    ))
    .sort((first, second) => (
      (first.weekday ?? 0) - (second.weekday ?? 0)
      || (first.lesson_number ?? 0) - (second.lesson_number ?? 0)
      || first.grade - second.grade
      || first.section.localeCompare(second.section)
    ));
  const lessonsBySlot = new Map<string, TeachingScheduleAssignment[]>();
  for (const lesson of lessons) {
    const key = `${lesson.weekday}-${lesson.lesson_number}`;
    lessonsBySlot.set(key, [...(lessonsBySlot.get(key) ?? []), lesson]);
  }
  const shiftCount = lessons.some((lesson) => (lesson.lesson_number ?? 0) > periodsPerShift) ? 2 : 1;

  return (
    <section className="xstyle-564c62e75b">
      <header>
        <h2 className="xstyle-7c9528ae61">Идэвхтэй хичээлийн хуваарь</h2>
        <p className="xstyle-6498331997">
          {today} · {weekType === 'odd' ? 'Сондгой' : 'Тэгш'} долоо хоног
        </p>
      </header>
      {!lessons.length ? (
        <p role="status" className="xstyle-685973d382">
          Энэ долоо хоногт хүчинтэй хуваарь олдсонгүй. Хуваарь оруулсан эсэх болон улирлын хугацааг шалгана уу.
        </p>
      ) : (
        <div className="xstyle-b6e2194ac5">
          <table className="xstyle-3ed7388d4b">
            <thead>
              <tr>
                <th className="xstyle-d9d84ffc03">Ээлж</th>
                <th className="xstyle-3fd381c2c1">Цаг</th>
                {weekdays.map((day, index) => (
                  <th
                    key={day}
                    className="xstyle-e56f61f140" style={{ "background": (weekday === index + 1 ? 'var(--school-primary-light)' : '#f8fafc') }}
                  >
                    {day}
                    {weekday === index + 1 && <div className="xstyle-81282c90d4">Өнөөдөр</div>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: shiftCount }, (_, shiftIndex) => (
                Array.from({ length: periodsPerShift }, (_, periodIndex) => {
                  const period = periodIndex + 1;
                  const lessonNumber = shiftIndex * periodsPerShift + period;
                  return (
                    <tr key={`${shiftIndex}-${period}`}>
                      {periodIndex === 0 && (
                        <th
                          scope="rowgroup"
                          rowSpan={periodsPerShift}
                          className="xstyle-092980e7b2"
                        >
                          {shiftIndex === 0 ? 'I' : 'II'}
                        </th>
                      )}
                      <th scope="row" className="xstyle-092980e7b2">{period}</th>
                      {weekdays.map((day, dayIndex) => {
                        const slotLessons = lessonsBySlot.get(`${dayIndex + 1}-${lessonNumber}`) ?? [];
                        return (
                          <td
                            key={day}
                            className="xstyle-be6b009cac" style={{ "background": (dayIndex + 1 === weekday ? 'var(--school-primary-tint)' : '#fff') }}
                          >
                            {slotLessons.map((lesson) => (
                              <div key={`${lesson.grade}-${lesson.section}-${lesson.subject}`}>
                                <strong>{`${lesson.grade}${lesson.section.toLocaleLowerCase()}`}</strong>
                                <div className="xstyle-90d3dc3101">{lesson.subject}</div>
                              </div>
                            ))}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
