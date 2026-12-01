'use client';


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
    <section className="xstyle-17e1e6d6bc">
      <div className="xstyle-dd71d73481">
        <h3 className="xstyle-a2803e8fe0">Сарын цагийн тооцоо</h3>
        <label className="xstyle-1ae1933db9">Сар
          <input type="month" value={month} min={startDate.slice(0, 7)} max={endDate.slice(0, 7)} onChange={(event) => {
            if (event.target.value) setMonth(event.target.value);
          }} className="xstyle-0ec04fdeaf" />
        </label>
        <button type="button" disabled={!savedYear || calculating} onClick={() => void calculateReport()} className={["xstyle-7e73e2bfab", "xstyle-c667717a26"].filter(Boolean).join(' ')} >
          {calculating ? 'Тооцоолж байна...' : 'Тооцоо шинэчлэх'}
        </button>
      </div>
      {!report ? <p className="xstyle-a0d12b6c5d">Сар сонгоод тооцоог шинэчилнэ үү. Менежер орлон цагийг багш бүрээр оруулаад хадгална.</p> : <>
        <p className="xstyle-ca8a6d27a6">Сарын бодит цаг = хуваарийн цаг + орлон цаг · Сарын норм = 19 ÷ 5 × цэвэр хичээлийн өдөр · Илүү цаг = бодит − норм (доод тал нь 0).</p>
        <div className="xstyle-b6e2194ac5">
          <table className="xstyle-684c43757f">
            <thead><tr>{['Багш', 'Долоо хоногт үндсэн / тэгш / сондгой', 'Хичээллэх өдөр', 'Хуваарийн цаг', 'Орлон цаг (менежер)', 'Бодит цаг', 'Норм цаг', 'Илүү цаг'].map((title) => <th key={title} className="xstyle-309526b9d5">{title}</th>)}</tr></thead>
            <tbody>
              {report.teachers.map((teacher) => <tr key={teacher.teacher_id} className="xstyle-1caff18334">
                <td className="xstyle-309526b9d5"><strong>{teacher.teacher_name || teacher.email}</strong><small className="xstyle-3577fff872">{teacher.email}</small></td>
                <td className="xstyle-309526b9d5">{teacher.weekly_base_hours} / {teacher.weekly_even_hours} / {teacher.weekly_odd_hours}</td>
                <td className="xstyle-309526b9d5">{teacher.active_workdays}</td><td className="xstyle-309526b9d5">{teacher.scheduled_hours}</td>
                <td className="xstyle-309526b9d5"><input type="number" min={0} max={400} step={0.5} value={teacher.substitute_hours} onChange={(event) => setSubstituteHours(teacher.teacher_id, Math.max(0, Number(event.target.value)))} className="xstyle-ffdd3e7e70" /></td>
                <td className="xstyle-309526b9d5">{teacher.actual_hours}</td><td className="xstyle-309526b9d5">{teacher.norm_hours}</td>
                <td className="xstyle-786313983d" style={{ "color": (teacher.overtime_hours > 0 ? '#b91c1c' : '#15803d') }}>{teacher.overtime_hours}</td>
              </tr>)}
              {report.teachers.length === 0 && <tr><td colSpan={8} className="xstyle-309526b9d5">Багшийн хуваарь олдсонгүй.</td></tr>}
            </tbody>
          </table>
        </div>
        <button type="button" disabled={savingSubstitutes} onClick={() => void saveSubstitutes()} className={["xstyle-87e087921f", "xstyle-3dcd5adea4"].filter(Boolean).join(' ')} >
          {savingSubstitutes ? 'Хадгалж байна...' : 'Орлон цаг хадгалах'}
        </button>
      </>}
    </section>
  );
}
