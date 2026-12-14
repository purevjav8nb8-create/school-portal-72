'use client';

import { useEffect, useState } from 'react';
import { AttendanceStatus, Teacher } from '../types';
import { getMyOvertimeReport, getOvertimeReport, listAcademicYears, OvertimeTeacher } from './schoolScheduleApi';
import { schoolToday, schoolWeekStart } from '../../../lib/schoolDate';
import AttendanceSummaryBar from './AttendanceSummaryBar';
import TeacherAttendanceDialog from './TeacherAttendanceDialog';

function addSchoolDays(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

interface Props {
  teachers: Teacher[];
  activeUnit: string;
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  selectedWeekStart: string;
  setSelectedWeekStart: (date: string) => void;
  onSelectTeacher: (teacher: Teacher) => void;
  onAttendanceChange: (id: number, date: string, status: AttendanceStatus) => void;
  readOnly?: boolean;
  canManagePublicHolidays?: boolean;
}

export default function AttendanceTable({
  teachers,
  activeUnit,
  selectedMonth,
  setSelectedMonth,
  selectedWeekStart,
  setSelectedWeekStart,
  onSelectTeacher,
  onAttendanceChange,
  readOnly = false,
  canManagePublicHolidays = false,
}: Props) {
  const [selectedTeacher, setSelectedTeacher] = useState<Teacher | null>(null);
  const [overtimeByTeacher, setOvertimeByTeacher] = useState<Record<string, OvertimeTeacher>>({});
  const [myOvertimeLoading, setMyOvertimeLoading] = useState(readOnly);
  const [myOvertimeError, setMyOvertimeError] = useState('');
  const today = schoolToday();
  const currentWeekStart = schoolWeekStart(today);
  const earliestEditableDate = addSchoolDays(today, -30);
  const previousWeekStart = addSchoolDays(selectedWeekStart, -7);
  const canGoPrevious = addSchoolDays(previousWeekStart, 4) >= earliestEditableDate;
  const weekDays = Array.from({ length: 5 }, (_, index) => {
    const date = addSchoolDays(selectedWeekStart, index);
    return { date, label: `${['Дав', 'Мяг', 'Лха', 'Пүр', 'Баа'][index]} ${Number(date.slice(-2))}` };
  });
  useEffect(() => {
    let active = true;
    setOvertimeByTeacher({});
    if (readOnly) {
      setMyOvertimeLoading(true);
      setMyOvertimeError('');
      void getMyOvertimeReport(selectedMonth)
        .then((report) => {
          if (!active) return;
          setOvertimeByTeacher(Object.fromEntries(
            report.teachers.map((item) => [item.teacher_id, item]),
          ));
          setMyOvertimeLoading(false);
        })
        .catch((error: unknown) => {
          if (!active) return;
          setOvertimeByTeacher({});
          setMyOvertimeError(error instanceof Error ? error.message : 'Сарын илүү цагийн тайлан уншигдсангүй.');
          setMyOvertimeLoading(false);
        });
      return () => { active = false; };
    }
    setMyOvertimeLoading(false);
    void listAcademicYears()
      .then(async (years) => {
        const monthStart = `${selectedMonth}-01`;
        const year = years.find((item) =>
          monthStart >= item.start_date && monthStart <= item.end_date,
        );
        if (!year) return;
        const report = await getOvertimeReport(year.academic_year, selectedMonth);
        if (!active) return;
        setOvertimeByTeacher(Object.fromEntries(
          report.teachers.map((item) => [item.teacher_id, item]),
        ));
      })
      .catch(() => {
        if (active) setOvertimeByTeacher({});
      });
    return () => { active = false; };
  }, [selectedMonth, readOnly]);
  const monthRecords = teachers.flatMap((teacher) => (teacher.daily_records ?? []).filter((record) => record.date.startsWith(selectedMonth)));
  const statuses = readOnly ? monthRecords.map((record) => record.status) : teachers.map((teacher) => teacher.attendance);
  const presentCount = statuses.filter(status => status === 'Ирсэн').length;
  const lateCount = statuses.filter(status => status === 'Хоцорсон').length;
  const leaveCount = statuses.filter(status => status === 'Чөлөөтэй').length;
  const sickCount = statuses.filter(status => status === 'Өвчтэй').length;
  const absentCount = statuses.filter(status => status === 'Тасалсан').length;
  const attendanceRate = readOnly
    ? (monthRecords.length > 0 ? Math.round((presentCount / monthRecords.length) * 100) : 0)
    : (teachers.length > 0 ? Math.round((presentCount / teachers.length) * 100) : 0);

  return (
    <div>
      <AttendanceSummaryBar
        activeUnit={activeUnit}
        selectedMonth={selectedMonth}
        setSelectedMonth={setSelectedMonth}
        readOnly={readOnly}
        canManagePublicHolidays={canManagePublicHolidays}
        attendanceRate={attendanceRate}
        counts={{
          present: presentCount,
          late: lateCount,
          leave: leaveCount,
          sick: sickCount,
          absent: absentCount,
        }}
      />
      {readOnly && myOvertimeError && <p role="alert" className="xstyle-e1799de988">{myOvertimeError}</p>}

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0' }}>
        <strong>
          7 хоногийн ирц: {selectedWeekStart} – {addSchoolDays(selectedWeekStart, 4)}
        </strong>
        <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
          <button
            type="button"
            className="xstyle-e242fc731f"
            disabled={!canGoPrevious}
            onClick={() => setSelectedWeekStart(previousWeekStart)}
          >
            Өмнөх 7 хоног
          </button>
          {selectedWeekStart !== currentWeekStart && <button
            type="button"
            className="xstyle-e242fc731f"
            onClick={() => setSelectedWeekStart(currentWeekStart)}
          >
            Энэ 7 хоног
          </button>}
        </div>
      </div>

      {/* Хүснэгт */}
      <div className="attendance-table-scroll">
        <table className="xstyle-32dbdbdb50">
          <colgroup>
            <col className="attendance-name-column" />
            <col className="attendance-unit-column" />
            <col className="attendance-subject-column" />
            <col className="attendance-hours-column" />
            <col className="attendance-substitute-column" />
            <col className="attendance-overtime-column" />
            <col className="attendance-month-column" />
            <col className="attendance-week-column" />
          </colgroup>
          <thead>
            <tr className="xstyle-26071c6997">
              <th className="xstyle-baf2f168d1">Овог Нэр (Дарж өдөр бүрээр харах)</th>
              <th className="xstyle-baf2f168d1">Нэгдэл</th>
              <th className="xstyle-baf2f168d1">Мэргэжил</th>
              <th className="xstyle-baf2f168d1">7 хоногийн цаг</th>
              <th className="xstyle-baf2f168d1">Орлон заасан цаг</th>
              <th className="xstyle-baf2f168d1">Илүү цаг</th>
              <th className="xstyle-baf2f168d1">Сарын ирц (%)</th>
              <th className="xstyle-baf2f168d1">
                <div>7 хоногийн ирц</div>
                <div className="attendance-week-grid">
                  {weekDays.map(({ date, label }) => (
                    <span key={date} className="attendance-day-label">
                      {date === today ? 'Өнөөдөр' : label}
                    </span>
                  ))}
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {teachers.map((t) => (
              <tr key={t.id} className="xstyle-9591e1c6f2">
                {(() => {
                  const records = (t.daily_records ?? []).filter((record) => record.date.startsWith(selectedMonth));
                  const rate = records.length
                    ? Math.round((records.filter((record) => record.status === 'Ирсэн').length / records.length) * 100)
                    : 0;
                  const overtime = t.auth_id ? overtimeByTeacher[t.auth_id] : undefined;
                  const weeklyHours = overtime
                    ? overtime.weekly_base_hours + overtime.weekly_even_hours + overtime.weekly_odd_hours
                    : (t.weekly_teaching_hours ?? 0);
                  const overtimeHours = overtime?.overtime_hours
                    ?? (readOnly ? undefined : t.overtime_hours ?? Math.max(0, (t.weekly_teaching_hours ?? 0) - 19));
                  const substituteHours = overtime?.substitute_hours ?? t.substitute_hours ?? 0;
                  const attendanceByDate = new Map((t.daily_records ?? []).map((record) => [record.date, record.status]));
                  return (
                    <>
                <td
                  onClick={() => {
                    onSelectTeacher(t);
                    if (readOnly) setSelectedTeacher(t);
                  }}
                  className="xstyle-1b2e88f4f3"
                >
                  👤 {t.last_name} {t.first_name}
                </td>
                <td className="xstyle-baf2f168d1">{t.unit}</td>
                <td className="xstyle-baf2f168d1">{t.subject}</td>
                <td className="xstyle-baf2f168d1">{weeklyHours}</td>
                <td className="xstyle-882ea3068d">{substituteHours}</td>
                <td className="xstyle-55351c0bf4">
                  {readOnly && myOvertimeLoading ? '…' : overtimeHours ?? '—'}
                </td>
                <td className="xstyle-baf2f168d1">
                  <span className="xstyle-dd3d09b258">
                    {rate}%
                  </span>
                </td>
                <td className="xstyle-baf2f168d1">
                  <div className="attendance-week-grid">
                    {weekDays.map(({ date }) => {
                      const status = attendanceByDate.get(date);
                      const editable = !readOnly && date >= earliestEditableDate && date <= today;
                      return (
                        <div key={date} className="attendance-day-cell">
                          {editable ? (
                            <select
                              aria-label={`${t.last_name} ${t.first_name} ${date} ирц`}
                              value={status ?? ''}
                              onChange={(event) => onAttendanceChange(t.id, date, event.target.value as AttendanceStatus)}
                              className="xstyle-e242fc731f attendance-status-select"
                            >
                              {!status && <option value="" disabled hidden></option>}
                              <option value="Ирсэн">Ирсэн</option>
                              <option value="Хоцорсон">Хоцорсон</option>
                              <option value="Чөлөөтэй">Чөлөөтэй</option>
                              <option value="Өвчтэй">Өвчтэй</option>
                              <option value="Тасалсан">Тасалсан</option>
                            </select>
                          ) : (
                            <span>{status ?? ''}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </td>
                    </>
                  );
                })()}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {readOnly && selectedTeacher && <TeacherAttendanceDialog
        teacher={selectedTeacher}
        month={selectedMonth}
        overtimeHours={selectedTeacher.auth_id
          ? overtimeByTeacher[selectedTeacher.auth_id]?.overtime_hours
          : undefined}
        overtimeLoading={myOvertimeLoading}
        overtimeError={myOvertimeError}
        onClose={() => setSelectedTeacher(null)}
      />}
    </div>
  );
}
