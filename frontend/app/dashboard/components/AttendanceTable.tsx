'use client';

import { useEffect, useState } from 'react';
import { Teacher } from '../types';
import { getMyOvertimeReport, getOvertimeReport, listAcademicYears, OvertimeTeacher } from './schoolScheduleApi';
import AttendanceSummaryBar from './AttendanceSummaryBar';
import TeacherAttendanceDialog from './TeacherAttendanceDialog';

interface Props {
  teachers: Teacher[];
  activeUnit: string;
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  onSelectTeacher: (teacher: Teacher) => void;
  onAttendanceChange: (id: number, status: Teacher['attendance']) => void;
  readOnly?: boolean;
  canManagePublicHolidays?: boolean;
}

export default function AttendanceTable({
  teachers,
  activeUnit,
  selectedMonth,
  setSelectedMonth,
  onSelectTeacher,
  onAttendanceChange,
  readOnly = false,
  canManagePublicHolidays = false,
}: Props) {
  const [selectedTeacher, setSelectedTeacher] = useState<Teacher | null>(null);
  const [overtimeByTeacher, setOvertimeByTeacher] = useState<Record<string, OvertimeTeacher>>({});
  useEffect(() => {
    let active = true;
    setOvertimeByTeacher({});
    if (readOnly) {
      void getMyOvertimeReport(selectedMonth)
        .then((report) => {
          if (!active) return;
          setOvertimeByTeacher(Object.fromEntries(
            report.teachers.map((item) => [item.teacher_id, item]),
          ));
        })
        .catch(() => {
          if (active) setOvertimeByTeacher({});
        });
      return () => { active = false; };
    }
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
        counts={{ present: presentCount, late: lateCount, leave: leaveCount, sick: sickCount, absent: absentCount }}
      />

      {/* Хүснэгт */}
      <div className="xstyle-43bdcc22b6">
        <table className="xstyle-32dbdbdb50">
          <thead>
            <tr className="xstyle-26071c6997">
              <th className="xstyle-baf2f168d1">Овог Нэр (Дарж өдөр бүрээр харах)</th>
              <th className="xstyle-baf2f168d1">Нэгдэл</th>
              <th className="xstyle-baf2f168d1">Мэргэжил</th>
              <th className="xstyle-baf2f168d1">7 хоногийн цаг</th>
              <th className="xstyle-baf2f168d1">Орлон заасан цаг</th>
              <th className="xstyle-baf2f168d1">Илүү цаг</th>
              <th className="xstyle-baf2f168d1">Сарын ирц (%)</th>
              <th className="xstyle-baf2f168d1">Өнөөдрийн Ирц</th>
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
                  const overtimeHours = overtime?.overtime_hours ?? (t.overtime_hours ?? Math.max(0, (t.weekly_teaching_hours ?? 0) - 19));
                  const substituteHours = overtime?.substitute_hours ?? t.substitute_hours ?? 0;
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
                  {overtimeHours}
                </td>
                <td className="xstyle-baf2f168d1">
                  <span className="xstyle-dd3d09b258">
                    {rate}%
                  </span>
                </td>
                <td className="xstyle-baf2f168d1">
                  {readOnly ? (
                    <span>{t.daily_records?.filter((record) => record.date.startsWith(selectedMonth)).sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.status ?? 'Бүртгэгдээгүй'}</span>
                  ) : (
                    <select
                      value={t.attendance}
                      onChange={(e) => onAttendanceChange(t.id, e.target.value as Teacher['attendance'])}
                      className="xstyle-e242fc731f"
                    >
                      <option value="Ирсэн">🟢 Ирсэн</option>
                      <option value="Хоцорсон">🟡 Хоцорсон</option>
                      <option value="Чөлөөтэй">🔵 Чөлөөтэй</option>
                      <option value="Өвчтэй">🟣 Өвчтэй</option>
                      <option value="Тасалсан">🔴 Тасалсан</option>
                    </select>
                  )}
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
        onClose={() => setSelectedTeacher(null)}
      />}
    </div>
  );
}
