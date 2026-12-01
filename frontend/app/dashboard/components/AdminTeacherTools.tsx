'use client';

import { Download } from 'lucide-react';
import { Teacher } from '../types';
import AdminTeacherAccountTools from './AdminTeacherAccountTools';
import AdminTeacherCreationTools from './AdminTeacherCreationTools';
import useAdminTeacherTools from './useAdminTeacherTools';

interface Props {
  teachers: Teacher[];
  onTeachersAdded: (teachers: Teacher[]) => void;
  onTeacherRemoved: (authId: string) => void;
  canManagePasswords: boolean;
}

export default function AdminTeacherTools({ teachers, onTeachersAdded, onTeacherRemoved, canManagePasswords }: Props) {
  const tools = useAdminTeacherTools(onTeachersAdded, onTeacherRemoved);
  return <section style={{ display: 'grid', gap: 8, marginTop: 16 }}>
    <AdminTeacherCreationTools
      busy={tools.busy}
      canManagePasswords={canManagePasswords}
      teacher={tools.teacher}
      setTeacher={tools.setTeacher}
      isManager={tools.isManager}
      setIsManager={tools.setIsManager}
      managedUsers={tools.managedUsers}
      selectedUserId={tools.selectedTeacherId}
      setSelectedUserId={tools.setSelectedTeacherId}
      targetPassword={tools.targetPassword}
      setTargetPassword={tools.setTargetPassword}
      onAddTeacher={tools.addTeacher}
      onResetPassword={tools.resetTeacherPassword}
      onDownloadTemplate={tools.downloadTemplate}
      onImport={tools.importTeachers}
      onNeedUsers={tools.loadUsers}
    />
    <button
      type="button"
      disabled={tools.busy}
      onClick={() => void tools.downloadTeacherDirectory()}
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, width: '100%', padding: '9px 10px', border: 0, borderRadius: 24, background: '#0f766e', color: '#fff', fontSize: 12, fontWeight: 700, cursor: tools.busy ? 'wait' : 'pointer', opacity: tools.busy ? 0.7 : 1 }}
    >
      <Download size={15} aria-hidden="true" />
      {tools.busy ? 'Боловсруулж байна...' : 'Багшийн жагсаалт татах'}
    </button>
    <AdminTeacherAccountTools
      teachers={teachers}
      busy={tools.busy}
      selectedTeacherId={tools.selectedTeacherId}
      setSelectedTeacherId={tools.setSelectedTeacherId}
      confirmDelete={tools.confirmDelete}
      setConfirmDelete={tools.setConfirmDelete}
      onDelete={tools.deleteTeacher}
    />
    {tools.message && <pre role="status" style={{ maxHeight: 180, overflow: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 11 }}>{tools.message}</pre>}
  </section>;
}
