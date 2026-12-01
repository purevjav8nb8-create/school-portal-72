'use client';

import { buttonStyle, cardStyle, fieldStyle, inputStyle, sectionTitle, tableCell } from './academicScheduleStyles';
import type { OvertimeReport } from './schoolScheduleApi';

interface Props {
  startDate: string;
  endDate: string;
  month: string;
  setMonth: (month: string) => void;
  report: OvertimeReport | null;
  savedYear: boolean;
  calculating: boolean;
  savingSubstitutes: boolean;
  calculateReport: () => Promise<void>;
  saveSubstitutes: () => Promise<void>;
  setSubstituteHours: (teacherId: string, value: number) => void;
}

export default function OvertimeReportSection(props: Props) {
  const { startDate, endDate, month, setMonth, report, savedYear, calculating, savingSubstitutes,
    calculateReport, saveSubstitutes, setSubstituteHours } = props;
  return (
    <section style={cardStyle}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 9 }}>
        <h3 style={{ ...sectionTitle, margin: '0 auto 0 0' }}>Сарын цагийн тооцоо</h3>
        <label style={fieldStyle}>Сар
          <input type="month" value={month} min={startDate.slice(0, 7)} max={endDate.slice(0, 7)} onChange={(event) => {
            if (event.target.value) setMonth(event.target.value);
          }} style={inputStyle} />
        </label>
        <button type="button" disabled={!savedYear || calculating} onClick={() => void calculateReport()} style={buttonStyle('#2563eb')}>
          {calculating ? 'Тооцоолж байна...' : 'Тооцоо шинэчлэх'}
        </button>
      </div>
      {!report ? <p style={{ margin: '12px 0 0', color: '#64748b' }}>Сар сонгоод тооцоог шинэчилнэ үү. Менежер орлон цагийг багш бүрээр оруулаад хадгална.</p> : <>
        <p style={{ margin: '8px 0', color: '#475569', fontSize: 13 }}>Сарын бодит цаг = хуваарийн цаг + орлон цаг · Сарын норм = 19 ÷ 5 × цэвэр хичээлийн өдөр · Илүү цаг = бодит − норм (доод тал нь 0).</p>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 1050 }}>
            <thead><tr>{['Багш', 'Долоо хоногт үндсэн / тэгш / сондгой', 'Хичээллэх өдөр', 'Хуваарийн цаг', 'Орлон цаг (менежер)', 'Бодит цаг', 'Норм цаг', 'Илүү цаг'].map((title) => <th key={title} style={tableCell}>{title}</th>)}</tr></thead>
            <tbody>
              {report.teachers.map((teacher) => <tr key={teacher.teacher_id} style={{ borderTop: '1px solid #e2e8f0' }}>
                <td style={tableCell}><strong>{teacher.teacher_name || teacher.email}</strong><small style={{ display: 'block', color: '#64748b' }}>{teacher.email}</small></td>
                <td style={tableCell}>{teacher.weekly_base_hours} / {teacher.weekly_even_hours} / {teacher.weekly_odd_hours}</td>
                <td style={tableCell}>{teacher.active_workdays}</td><td style={tableCell}>{teacher.scheduled_hours}</td>
                <td style={tableCell}><input type="number" min={0} max={400} step={0.5} value={teacher.substitute_hours} onChange={(event) => setSubstituteHours(teacher.teacher_id, Math.max(0, Number(event.target.value)))} style={{ ...inputStyle, minWidth: 90 }} /></td>
                <td style={tableCell}>{teacher.actual_hours}</td><td style={tableCell}>{teacher.norm_hours}</td>
                <td style={{ ...tableCell, color: teacher.overtime_hours > 0 ? '#b91c1c' : '#15803d', fontWeight: 800 }}>{teacher.overtime_hours}</td>
              </tr>)}
              {report.teachers.length === 0 && <tr><td colSpan={8} style={tableCell}>Багшийн хуваарь олдсонгүй.</td></tr>}
            </tbody>
          </table>
        </div>
        <button type="button" disabled={savingSubstitutes} onClick={() => void saveSubstitutes()} style={{ ...buttonStyle('#15803d'), marginTop: 10 }}>
          {savingSubstitutes ? 'Хадгалж байна...' : 'Орлон цаг хадгалах'}
        </button>
      </>}
    </section>
  );
}
