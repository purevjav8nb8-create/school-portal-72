'use client';

import type { PublicHoliday } from './publicHolidaysApi';
import styles from './TeacherDetailModal.module.css';

interface Props {
  loading: boolean;
  validYear: boolean;
  holidays: PublicHoliday[];
  deletingDate: string;
  onDelete: (holiday: PublicHoliday) => void;
}

export default function PublicHolidayList({ loading, validYear, holidays, deletingDate, onDelete }: Props) {
  if (loading) return <p style={{ margin: '12px 0 0', color: '#64748b' }}>Жагсаалт ачаалж байна...</p>;
  if (!validYear) return null;
  if (holidays.length === 0) return <p className={styles.empty} style={{ marginTop: 12 }}>Энэ жил амралтын өдөр бүртгээгүй байна.</p>;

  return (
    <ul style={{ display: 'grid', gap: 6, margin: '12px 0 0', padding: 0, listStyle: 'none' }}>
      {holidays.map((holiday) => (
        <li key={holiday.date} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '7px 10px', border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff' }}>
          <span><strong>{holiday.date}</strong> · {holiday.name}</span>
          <button type="button" className={styles.button} disabled={deletingDate === holiday.date} onClick={() => onDelete(holiday)}>
            {deletingDate === holiday.date ? 'Устгаж байна...' : 'Устгах'}
          </button>
        </li>
      ))}
    </ul>
  );
}
