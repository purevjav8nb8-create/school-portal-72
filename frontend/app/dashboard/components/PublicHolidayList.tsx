'use client';

import type { PublicHoliday } from './publicHolidaysApi';
import styles from '../../styles/TeacherDetailModal.module.css';

interface Props {
  loading: boolean;
  validYear: boolean;
  holidays: PublicHoliday[];
  deletingDate: string;
  onDelete: (holiday: PublicHoliday) => void;
}

export default function PublicHolidayList({ loading, validYear, holidays, deletingDate, onDelete }: Props) {
  if (loading) return <p className="xstyle-a0d12b6c5d">Жагсаалт ачаалж байна...</p>;
  if (!validYear) return null;
  if (holidays.length === 0) return <p className={[styles.empty, "xstyle-c05a9f8cb2"].filter(Boolean).join(' ')} >Энэ жил амралтын өдөр бүртгээгүй байна.</p>;

  return (
    <ul className="xstyle-878cf15c84">
      {holidays.map((holiday) => (
        <li key={holiday.date} className="xstyle-e002522a04">
          <span><strong>{holiday.date}</strong> · {holiday.name}</span>
          <button type="button" className={styles.button} disabled={deletingDate === holiday.date} onClick={() => onDelete(holiday)}>
            {deletingDate === holiday.date ? 'Устгаж байна...' : 'Устгах'}
          </button>
        </li>
      ))}
    </ul>
  );
}
