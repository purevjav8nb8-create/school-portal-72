import styles from '../../styles/AttendanceSummaryBar.module.css';
import PublicHolidayManager from './PublicHolidayManager';
import { schoolMonth } from '../../../lib/schoolDate';

interface Props {
  activeUnit: string;
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  readOnly: boolean;
  attendanceRate: number;
  counts: { present: number; late: number; leave: number; sick: number; absent: number };
  canManagePublicHolidays?: boolean;
}

export default function AttendanceSummaryBar({
  activeUnit, selectedMonth, setSelectedMonth, readOnly, attendanceRate, counts, canManagePublicHolidays = false,
}: Props) {
  const [currentYear, currentMonth] = schoolMonth().split('-').map(Number);
  const months = Array.from({ length: 12 }, (_, offset) => {
    const date = new Date(Date.UTC(currentYear, currentMonth - 1 - offset, 1));
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    return { value: `${year}-${month}`, label: `${year} оны ${month}-р сар` };
  });

  return (
    <header className={styles.header}>
      <div className={styles.titleRow}>
        <h3>{readOnly ? 'Миний ирц' : `${activeUnit} · Багш нарын ирц`}</h3>
        <label className={styles.monthPicker}>Сар сонгох
          <select value={selectedMonth} onChange={(event) => setSelectedMonth(event.target.value)}>
            {months.map((month) => <option key={month.value} value={month.value}>{month.label}</option>)}
          </select>
        </label>
      </div>
      {canManagePublicHolidays && <div className="xstyle-0e15c73ff8">
        <PublicHolidayManager initialYear={Number(selectedMonth.slice(0, 4))} />
      </div>}
      <div className={styles.summary}>
        <div className={styles.rate}>
          <span>Ирцийн хувь <b>{attendanceRate}%</b></span>
          <div className={styles.progress}><span style={{ "width": (`${attendanceRate}%`) }} /></div>
        </div>
        <div className={styles.counts}>
          <span className={styles.present}>Ирсэн <b>{counts.present}</b></span>
          <span className={styles.late}>Хоцорсон <b>{counts.late}</b></span>
          <span className={styles.leave}>Чөлөөтэй <b>{counts.leave}</b></span>
          <span className={styles.sick}>Өвчтэй <b>{counts.sick}</b></span>
          <span className={styles.absent}>Тасалсан <b>{counts.absent}</b></span>
        </div>
      </div>
    </header>
  );
}
