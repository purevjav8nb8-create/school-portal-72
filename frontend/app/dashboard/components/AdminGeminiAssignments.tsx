'use client';

import { useEffect, useState } from 'react';
import { requestAdminJson } from './adminTeacherToolsApi';

type TeacherAssignment = {
  teacher_id: string;
  teacher_email: string;
  teacher_name: string;
  manager_id: string | null;
};

type ManagerOption = {
  manager_id: string;
  manager_email: string;
  manager_name: string;
  gemini_configured: boolean;
};

type Assignments = { teachers: TeacherAssignment[]; managers: ManagerOption[] };

export default function AdminGeminiAssignments({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<Assignments | null>(null);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    requestAdminJson('/api/teachers/users/gemini-assignments')
      .then((result) => { if (active) setData(result as Assignments); })
      .catch((error) => { if (active) setMessage(error instanceof Error ? error.message : 'Менежерийн оноолт уншигдсангүй.'); });
    return () => { active = false; };
  }, []);

  const save = async (teacher: TeacherAssignment) => {
    setBusyId(teacher.teacher_id);
    setMessage('');
    try {
      const managerId = selected[teacher.teacher_id] ?? teacher.manager_id ?? '';
      await requestAdminJson(`/api/teachers/users/${teacher.teacher_id}/gemini-manager`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manager_id: managerId || null }),
      });
      setData((current) => current && ({
        ...current,
        teachers: current.teachers.map((item) => item.teacher_id === teacher.teacher_id
          ? { ...item, manager_id: managerId || null }
          : item),
      }));
      setMessage('Менежерийн оноолт хадгалагдлаа.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Менежерийн оноолт хадгалагдсангүй.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="xstyle-527b1a1e27">
      <button type="button" onClick={onBack} className="xstyle-3c0b22cf84">Буцах</button>
      {!data && !message && <p>Ачаалж байна...</p>}
      {data && !data.managers.length && <p>MOES хаягтай сургалтын менежер бүртгэлгүй байна.</p>}
      {data?.teachers.map((teacher) => (
        <div key={teacher.teacher_id} className="xstyle-527b1a1e27">
          <strong>{teacher.teacher_name || teacher.teacher_email}</strong>
          <small>{teacher.teacher_email}</small>
          <select
            aria-label={`${teacher.teacher_email} багшийн хариуцсан менежер`}
            value={selected[teacher.teacher_id] ?? teacher.manager_id ?? ''}
            onChange={(event) => setSelected((current) => ({ ...current, [teacher.teacher_id]: event.target.value }))}
          >
            <option value="">Менежер оноогоогүй</option>
            {data?.managers.map((manager) => (
              <option key={manager.manager_id} value={manager.manager_id}>
                {manager.manager_name || manager.manager_email} ({manager.gemini_configured ? 'Gemini тохируулсан' : 'Gemini тохируулаагүй'})
              </option>
            ))}
          </select>
          <button type="button" disabled={busyId === teacher.teacher_id} onClick={() => void save(teacher)} className="xstyle-15d0092c01">
            {busyId === teacher.teacher_id ? 'Хадгалж байна...' : 'Оноолт хадгалах'}
          </button>
        </div>
      ))}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
