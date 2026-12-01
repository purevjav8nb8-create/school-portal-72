'use client';

import type { SchedulePreviewLesson } from './schoolScheduleApi';

const weekdays = ['Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан'];
const weekdayColors = ['#e8eef8', '#e8f4ee', '#f5eddf', '#f3e8f4', '#fdebea'];
const cellStyle = {
  padding: '8px 9px',
  textAlign: 'left' as const,
  fontSize: 12,
  whiteSpace: 'nowrap' as const,
};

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

  if (!rows.length) return <p style={{ margin: 0, color: '#64748b' }}>Хуваарийн мөр олдсонгүй.</p>;
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 366 + totalSlotWidth, tableLayout: 'fixed' }}>
      <thead>
        <tr>
          <th rowSpan={3} style={{ ...cellStyle, width: 36 }}>№</th>
          <th rowSpan={3} style={{ ...cellStyle, width: 150 }}>Мэргэжил</th>
          <th rowSpan={3} style={{ ...cellStyle, width: 180 }}>Багш нарын нэр</th>
          {weekdays.map((weekday, index) => <th key={weekday} colSpan={14} style={{ ...cellStyle, textAlign: 'center', borderLeft: '1px solid #cbd5e1', background: weekdayColors[index] }}>{weekday}</th>)}
        </tr>
        <tr>
          {weekdays.flatMap((weekday, index) => [
            <th key={`${weekday}-first`} colSpan={7} style={{ ...cellStyle, textAlign: 'center', borderLeft: '1px solid #cbd5e1', background: weekdayColors[index] }}>I ээлж</th>,
            <th key={`${weekday}-second`} colSpan={7} style={{ ...cellStyle, textAlign: 'center', borderLeft: '1px solid #cbd5e1', background: weekdayColors[index] }}>II ээлж</th>,
          ])}
        </tr>
        <tr>
          {weekdays.flatMap((weekday, weekdayIndex) =>
            Array.from({ length: 14 }, (_, periodIndex) => (
              <th key={`${weekday}-${periodIndex + 1}`} style={{ ...cellStyle, width: slotWidths[weekdayIndex][periodIndex], textAlign: 'center', borderLeft: '1px solid #e2e8f0', background: weekdayColors[weekdayIndex] }}>
                {(periodIndex % 7) + 1}
              </th>
            ))
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={`${row.subject}-${row.teacherName}-${index}`} style={{ borderTop: '1px solid #e2e8f0' }}>
            <td style={cellStyle}>{index + 1}</td><td style={cellStyle}>{row.subject}</td><td style={cellStyle}>{row.teacherName}</td>
            {weekdays.flatMap((_, weekdayIndex) =>
              Array.from({ length: 14 }, (_, periodIndex) => {
                const matching = row.lessons.filter((item) =>
                  item.weekday === weekdayIndex + 1 && item.lesson_number === periodIndex + 1
                );
                const values = [...new Set(matching.map((item) => item.section ? `${item.grade}${item.section}` : ''))].filter(Boolean);
                const value = values.join(' ');
                return <td key={`${weekdayIndex}-${periodIndex}`} style={{ ...cellStyle, width: slotWidths[weekdayIndex][periodIndex], textAlign: 'center', borderLeft: '1px solid #e2e8f0', background: value ? weekdayColors[weekdayIndex] : '#fff' }}>{value}</td>;
              })
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
