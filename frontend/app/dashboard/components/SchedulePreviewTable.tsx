'use client';

import type { SchedulePreviewLesson } from './schoolScheduleApi';

const weekdays = ['Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан'];
const weekdayColors = ['#e8eef8', '#e8f4ee', '#f5eddf', '#f3e8f4', '#fdebea'];


interface Props {
  lessons: SchedulePreviewLesson[];
}

export default function SchedulePreviewTable({ lessons }: Props) {
  const grouped = new Map<string, { subject: string; teacherName: string; lessons: SchedulePreviewLesson[] }>();
  for (const lesson of lessons) {
    const teacherName = lesson.teacher_name || lesson.teacher_email;
    const key = `${lesson.subject}\u0000${teacherName}`;
    const current = grouped.get(key);
    if (current) current.lessons.push(lesson);
    else grouped.set(key, { subject: lesson.subject, teacherName, lessons: [lesson] });
  }
  const rows = [...grouped.values()].sort((left, right) =>
    left.subject.localeCompare(right.subject) || left.teacherName.localeCompare(right.teacherName)
  );
  const slotWidths = weekdays.map((weekday, weekdayIndex) =>
    Array.from({ length: 14 }, (_, periodIndex) => {
      const internalLessonNumber = periodIndex + 1;
      const values = rows
        .flatMap((row) => row.lessons.filter((lesson) =>
          lesson.weekday === weekdayIndex + 1 && lesson.lesson_number === internalLessonNumber
        ))
        .map((lesson) => `${lesson.grade}${lesson.section}`)
        .filter((value, index, all) => all.indexOf(value) === index);
      return Math.max(34, String(periodIndex + 1).length * 7, ...values.map((value) => value.length * 9));
    })
  );
  const totalSlotWidth = slotWidths.flat().reduce((total, width) => total + width, 0);

  if (!rows.length) return <p className="xstyle-685973d382">Хуваарийн мөр олдсонгүй.</p>;
  return (
    <table className="xstyle-79a07fa472" style={{ "minWidth": (366 + totalSlotWidth) }}>
      <thead>
        <tr>
          <th rowSpan={3} className="xstyle-e94c7361fc">№</th>
          <th rowSpan={3} className="xstyle-02c980c461">Мэргэжил</th>
          <th rowSpan={3} className="xstyle-479dc89019">Багш нарын нэр</th>
          {weekdays.map((weekday, index) => <th key={weekday} colSpan={14} className="xstyle-d718ade7cb" style={{ "background": (weekdayColors[index]) }}>{weekday}</th>)}
        </tr>
        <tr>
          {weekdays.flatMap((weekday, index) => [
            <th key={`${weekday}-first`} colSpan={7} className="xstyle-d718ade7cb" style={{ "background": (weekdayColors[index]) }}>I ээлж</th>,
            <th key={`${weekday}-second`} colSpan={7} className="xstyle-d718ade7cb" style={{ "background": (weekdayColors[index]) }}>II ээлж</th>,
          ])}
        </tr>
        <tr>
          {weekdays.flatMap((weekday, weekdayIndex) =>
            Array.from({ length: 14 }, (_, periodIndex) => (
              <th key={`${weekday}-${periodIndex + 1}`} className="xstyle-d0748834df" style={{ "width": (slotWidths[weekdayIndex][periodIndex]), "background": (weekdayColors[weekdayIndex]) }}>
                {(periodIndex % 7) + 1}
              </th>
            ))
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={`${row.subject}-${row.teacherName}-${index}`} className="xstyle-1caff18334">
            <td className="xstyle-3ba409092d">{index + 1}</td><td className="xstyle-3ba409092d">{row.subject}</td><td className="xstyle-3ba409092d">{row.teacherName}</td>
            {weekdays.flatMap((_, weekdayIndex) =>
              Array.from({ length: 14 }, (_, periodIndex) => {
                const matching = row.lessons.filter((item) =>
                  item.weekday === weekdayIndex + 1 && item.lesson_number === periodIndex + 1
                );
                const values = [...new Set(matching.map((item) => item.section ? `${item.grade}${item.section}` : ''))].filter(Boolean);
                const value = values.join(' ');
                return <td key={`${weekdayIndex}-${periodIndex}`} className="xstyle-d0748834df" style={{ "width": (slotWidths[weekdayIndex][periodIndex]), "background": (value ? weekdayColors[weekdayIndex] : '#fff') }}>{value}</td>;
              })
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
