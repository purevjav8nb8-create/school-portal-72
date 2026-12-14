'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { backendBaseUrl, fetchWithAuth } from '../../../lib/backendApi';
import { Teacher } from '../types';
import { accessToken, CreatedTeacher, ManagedUser, requestAdminJson, toTeacher } from './adminTeacherToolsApi';

export default function useAdminTeacherTools(
  onTeachersAdded: (teachers: Teacher[]) => void,
  onTeacherRemoved: (authId: string) => void,
) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [targetPassword, setTargetPassword] = useState('');
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [teacher, setTeacher] = useState({ first_name: '', last_name: '', email: '', unit: 'БАЗАН' as Teacher['unit'], subject: '', password: '', esis_id: '', esis_pass: '', medle_id: '', medle_pass: '', moes_id: '', moes_pass: '' });
  const [isManager, setIsManager] = useState(false);
  const [managerBands, setManagerBands] = useState<Array<'primary' | 'middle' | 'high'>>([]);
  const [managerUnit, setManagerUnit] = useState<'БУЗАН' | 'НУЗАН' | ''>('');

  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(() => setMessage(''), 30_000);
    return () => window.clearTimeout(timer);
  }, [message]);

  const usersLoaded = useRef(false);
  const loadUsers = () => {
    if (usersLoaded.current) return;
    usersLoaded.current = true;
    requestAdminJson('/api/teachers/users')
      .then((result) => setManagedUsers(result as ManagedUser[]))
      .catch((error) => {
        usersLoaded.current = false;
        setMessage(error instanceof Error ? error.message : 'Хэрэглэгчдийн жагсаалт уншигдсангүй.');
      });
  };

  const run = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : fallback);
      return false;
    } finally {
      setBusy(false);
    }
    return true;
  };

  const addTeacher = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    return run(async () => {
      if (isManager) {
        if (!managerBands.length) throw new Error('Менежерийн хариуцах бага, дунд, ахлах ангийн аль нэгийг сонгоно уу.');
        const result = await requestAdminJson('/api/teachers/managers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            first_name: teacher.first_name,
            last_name: teacher.last_name,
            email: teacher.email,
            password: teacher.password,
            manager_bands: managerBands,
            manager_unit: managerUnit || undefined,
          }),
        }) as { manager: { email: string } };
        setMessage(`${result.manager.email} сургалтын менежерийн эрхтэй боллоо.`);
        usersLoaded.current = false;
        setTeacher({ first_name: '', last_name: '', email: '', unit: 'БАЗАН', subject: '', password: '', esis_id: '', esis_pass: '', medle_id: '', medle_pass: '', moes_id: '', moes_pass: '' });
        setIsManager(false);
        setManagerBands([]);
        setManagerUnit('');
        return;
      }
      const result = await requestAdminJson('/api/teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...teacher, password: teacher.password || undefined }),
      });
      const created = (result as { teacher: CreatedTeacher }).teacher;
      onTeachersAdded([toTeacher(created, Date.now())]);
      setMessage(created.invitation_sent
        ? `${created.email} хаягт нэвтрэх урилга илгээлээ.`
        : `${created.email} хэрэглэгч үүслээ. Нэвтрэхдээ оруулсан нууц үгийг ашиглана.`);
      setTeacher({ first_name: '', last_name: '', email: '', unit: 'БАЗАН', subject: '', password: '', esis_id: '', esis_pass: '', medle_id: '', medle_pass: '', moes_id: '', moes_pass: '' });
      setIsManager(false);
      setManagerBands([]);
      setManagerUnit('');
    }, 'Багш нэмэхэд алдаа гарлаа.');
  };

  const importTeachers = (file?: File) => {
    if (!file) return Promise.resolve(true);
    return run(async () => {
      const formData = new FormData();
      formData.append('file', file);
      const token = await accessToken();
      const response = await fetchWithAuth(`${backendBaseUrl}/api/teachers/bulk-upload`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formData });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? 'Файл боловсруулахад алдаа гарлаа.');
      const created = result.created as CreatedTeacher[];
      const failed = (result.failed ?? []) as { row: number; detail: string }[];
      onTeachersAdded(created.map((item, index) => toTeacher(item, Date.now() + index)));
      const credentials = created.map((item) => item.invitation_sent
        ? `${item.email}: урилгын и-мэйл илгээсэн`
        : `${item.email}: Excel файлаар өгсөн нууц үгтэй`);
      const failures = failed.map((item) => `Мөр ${item.row}: ${item.detail}`);
      setMessage([...credentials, ...failures].join('\n') || 'Файлаас хэрэглэгч үүсгэсэнгүй.');
    }, 'Файл боловсруулахад алдаа гарлаа.');
  };

  const previewTeacherImport = async (file: File) => {
    let preview: { total_rows: number; rows: Array<Record<string, string>> } | undefined;
    const success = await run(async () => {
      const formData = new FormData();
      formData.append('file', file);
      const token = await accessToken();
      const response = await fetchWithAuth(`${backendBaseUrl}/api/teachers/bulk-upload/preview`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? 'XLSX файлыг уншиж чадсангүй.');
      preview = result as { total_rows: number; rows: Array<Record<string, string>> };
    }, 'XLSX файлыг уншиж чадсангүй.');
    return success ? preview : undefined;
  };

  const deleteTeacher = (close: () => void) => run(async () => {
    await requestAdminJson(`/api/teachers/${selectedTeacherId}`, { method: 'DELETE' });
    onTeacherRemoved(selectedTeacherId);
    setSelectedTeacherId('');
    setConfirmDelete(false);
    close();
  }, 'Багшийг устгаж чадсангүй.');

  const resetTeacherPassword = (event: FormEvent<HTMLFormElement>, close: () => void) => {
    event.preventDefault();
    if (!selectedTeacherId) return Promise.resolve(false);
    return run(async () => {
      await requestAdminJson(`/api/teachers/users/${selectedTeacherId}/password`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: targetPassword }) });
      setMessage('Сонгосон хэрэглэгчийн нууц үг шинэчлэгдлээ.');
      setTargetPassword('');
      setSelectedTeacherId('');
      close();
    }, 'Нууц үг шинэчлэгдсэнгүй.');
  };

  const updateManagerUnit = (userId: string, managerUnit: 'БУЗАН' | 'НУЗАН') => run(async () => {
    await requestAdminJson(`/api/teachers/managers/${userId}/unit`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ manager_unit: managerUnit }),
    });
    setManagedUsers((current) => current.map((user) => user.id === userId ? { ...user, unit: managerUnit } : user));
    setMessage('Менежерийн хариуцах ЗАН шинэчлэгдлээ.');
  }, 'Менежерийн хариуцах ЗАН шинэчлэгдсэнгүй.');

  const downloadTemplate = (exampleUnit: Teacher['unit'] = 'БАЗАН') => {
    const csv = [
      'first_name,last_name,email,unit,subject,password,esis_id,esis_pass,medle_id,medle_pass,moes_id,moes_pass',
      `Болормаа,Бат,bagsh@moes.edu.mn,${exampleUnit},Математик,,,,,,,`,
    ].join('\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'teacher-import-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const downloadTeacherDirectory = () => run(async () => {
    const token = await accessToken();
    const response = await fetchWithAuth(`${backendBaseUrl}/api/teachers/export/excel`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.detail ?? 'Багшийн жагсаалт татаж чадсангүй.');
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bagshiin-jagsaalt.xlsx';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }, 'Багшийн жагсаалт татаж чадсангүй.');

  return {
    busy, message, teacher, setTeacher, isManager, setIsManager, managerBands, setManagerBands, managerUnit, setManagerUnit, selectedTeacherId, setSelectedTeacherId,
    targetPassword, setTargetPassword, managedUsers, confirmDelete, setConfirmDelete,
    addTeacher, importTeachers, previewTeacherImport, deleteTeacher, resetTeacherPassword, updateManagerUnit, downloadTemplate, downloadTeacherDirectory, loadUsers,
  };
}
