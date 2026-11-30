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
    <section style={{ display: 'grid', gap: 12 }}>
      <header>
        <h2 style={{ margin: 0 }}>Идэвхтэй хичээлийн хуваарь</h2>
        <p style={{ margin: '6px 0 0', color: '#64748b' }}>
          {today} · {weekType === 'odd' ? 'Сондгой' : 'Тэгш'} долоо хоног
        </p>
      </header>
      {!lessons.length ? (
        <p role="status" style={{ margin: 0, color: '#64748b' }}>
          Энэ долоо хоногт хүчинтэй хуваарь олдсонгүй. Хуваарь оруулсан эсэх болон улирлын хугацааг шалгана уу.
        </p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640, tableLayout: 'fixed' }}>
            <thead>
              <tr>
                <th style={{ ...cellStyle, width: 70 }}>Ээлж</th>
                <th style={{ ...cellStyle, width: 54 }}>Цаг</th>
                {weekdays.map((day, index) => (
                  <th
                    key={day}
                    style={{
                      ...cellStyle,
                      background: weekday === index + 1 ? '#dbeafe' : '#f8fafc',
                    }}
                  >
                    {day}
                    {weekday === index + 1 && <div style={{ fontSize: 11, fontWeight: 400 }}>Өнөөдөр</div>}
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
                          style={{ ...cellStyle, textAlign: 'center', background: '#f8fafc' }}
                        >
                          {shiftIndex === 0 ? 'I' : 'II'}
                        </th>
                      )}
                      <th scope="row" style={{ ...cellStyle, textAlign: 'center', background: '#f8fafc' }}>{period}</th>
                      {weekdays.map((day, dayIndex) => {
                        const slotLessons = lessonsBySlot.get(`${dayIndex + 1}-${lessonNumber}`) ?? [];
                        return (
                          <td
                            key={day}
                            style={{
                              ...cellStyle,
                              whiteSpace: 'normal',
                              verticalAlign: 'middle',
                              background: dayIndex + 1 === weekday ? '#eff6ff' : '#fff',
                            }}
                          >
                            {slotLessons.map((lesson) => (
                              <div key={`${lesson.grade}-${lesson.section}-${lesson.subject}`}>
                                <strong>{`${lesson.grade}${lesson.section.toLocaleLowerCase()}`}</strong>
                                <div style={{ color: '#64748b', fontSize: 11 }}>{lesson.subject}</div>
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

const cellStyle = {
  padding: '6px 8px',
  textAlign: 'left' as const,
  fontSize: 13,
  whiteSpace: 'nowrap' as const,
  border: '1px solid #cbd5e1',
};
