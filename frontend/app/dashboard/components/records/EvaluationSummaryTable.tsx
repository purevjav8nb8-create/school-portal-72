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
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
        <thead>
          <tr>{['Анги', ...(!activeSubject ? ['Хичээл'] : []), ...evaluationLevels, 'Нийт', 'Дундаж', 'Багш (тоо)'].map((label) => <th key={label} style={{ padding: '4px 6px', background: '#fff' }}>{label}</th>)}</tr>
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
                style={{
                  borderTop: '1px solid #e2e8f0',
                  fontWeight: isUnread ? 600 : 400,
                  cursor: isUnread ? 'pointer' : undefined,
                }}
              >
                <td style={{ padding: '4px 6px' }}>{item.grade}-{item.section}</td>
                {!activeSubject && <td style={{ padding: '4px 6px' }}>{item.subject}</td>}
                {evaluationLevels.map((level) => <td key={level} style={{ padding: '4px 6px' }}>{item.levels[level] ?? 0}</td>)}
                <td style={{ padding: '4px 6px' }}>{item.students}</td>
                <td style={{ padding: '4px 6px' }}>{item.average.toFixed(1)}</td>
                <td style={{ padding: '4px 6px' }}>{item.teacherNames}{item.teacherCount ? ` (${item.teacherCount})` : ''}</td>
              </tr>
            );
          })}
          <tr style={{ borderTop: '2px solid #94a3b8', background: '#e2e8f0', fontWeight: 700 }}>
            <td style={{ padding: '4px 6px' }}>Нэгтгэл</td>
            {!activeSubject && <td style={{ padding: '4px 6px' }} />}
            {evaluationLevels.map((level) => <td key={level} style={{ padding: '4px 6px' }}>{totals.levels[level]}</td>)}
            <td style={{ padding: '4px 6px' }}>{totals.students}</td>
            <td style={{ padding: '4px 6px' }}>{(totals.students ? totals.weightedScore / totals.students : 0).toFixed(1)}</td>
            <td style={{ padding: '4px 6px' }} />
          </tr>
        </tbody>
      </table>
    </div>
  );
}
