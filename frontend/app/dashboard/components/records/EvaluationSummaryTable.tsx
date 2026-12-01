'use client';

export const evaluationLevels = ['VIII', 'VII', 'VI', 'V', 'IV', 'III', 'II', 'I'] as const;

interface EvaluationRow {
  grade: number;
  section: string;
  subject: string;
  levels: Record<string, number>;
  students: number;
  teacherCount: number;
  teacherNames: string;
  average: number;
  notificationIds: string[];
}

interface Totals {
  levels: Record<string, number>;
  students: number;
  weightedScore: number;
}

interface Props {
  rows: EvaluationRow[];
  activeSubject: string;
  totals: Totals;
  unreadNotificationKeys?: ReadonlySet<string>;
  onEvaluationViewed?: (ids: string[]) => void;
}

export default function EvaluationSummaryTable({
  rows,
  activeSubject,
  totals,
  unreadNotificationKeys = new Set(),
  onEvaluationViewed,
}: Props) {
  return (
    <div className="xstyle-b6e2194ac5">
      <table className="xstyle-b92495a9a6">
        <thead>
          <tr>{['Анги', ...(!activeSubject ? ['Хичээл'] : []), ...evaluationLevels, 'Нийт', 'Дундаж', 'Багш (тоо)'].map((label) => <th key={label} className="xstyle-43e59ffc96">{label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((item) => {
            const isUnread = item.notificationIds.some((id) => unreadNotificationKeys.has(`Үнэлгээ:${id}`));
            const markViewed = () => onEvaluationViewed?.(item.notificationIds);
            return (
              <tr
                key={`${item.grade}-${item.section}-${item.subject}`}
                tabIndex={isUnread ? 0 : undefined}
                onClick={isUnread ? markViewed : undefined}
                onKeyDown={isUnread ? (event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    markViewed();
                  }
                } : undefined}
                className="xstyle-1caff18334" style={{ "fontWeight": (isUnread ? 600 : 400), "cursor": (isUnread ? 'pointer' : undefined) }}
              >
                <td className="xstyle-0999b868a2">{item.grade}-{item.section}</td>
                {!activeSubject && <td className="xstyle-0999b868a2">{item.subject}</td>}
                {evaluationLevels.map((level) => <td key={level} className="xstyle-0999b868a2">{item.levels[level] ?? 0}</td>)}
                <td className="xstyle-0999b868a2">{item.students}</td>
                <td className="xstyle-0999b868a2">{item.average.toFixed(1)}</td>
                <td className="xstyle-0999b868a2">{item.teacherNames}{item.teacherCount ? ` (${item.teacherCount})` : ''}</td>
              </tr>
            );
          })}
          <tr className="xstyle-d219f45767">
            <td className="xstyle-0999b868a2">Нэгтгэл</td>
            {!activeSubject && <td className="xstyle-0999b868a2" />}
            {evaluationLevels.map((level) => <td key={level} className="xstyle-0999b868a2">{totals.levels[level]}</td>)}
            <td className="xstyle-0999b868a2">{totals.students}</td>
            <td className="xstyle-0999b868a2">{(totals.students ? totals.weightedScore / totals.students : 0).toFixed(1)}</td>
            <td className="xstyle-0999b868a2" />
          </tr>
        </tbody>
      </table>
    </div>
  );
}
