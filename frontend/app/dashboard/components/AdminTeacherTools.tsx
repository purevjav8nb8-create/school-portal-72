'use client';

import { ChangeEvent, useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileUp, KeyRound, Trash2, UserPlus } from 'lucide-react';
import { Teacher } from '../types';
import AdminTeacherAccountTools from './AdminTeacherAccountTools';
import AdminTeacherCreationTools from './AdminTeacherCreationTools';
import FloatingComposer from './records/FloatingComposer';
import useAdminTeacherTools from './useAdminTeacherTools';

interface Props {
  teachers: Teacher[];
  onTeachersAdded: (teachers: Teacher[]) => void;
  onTeacherRemoved: (authId: string) => void;
  canManagePasswords: boolean;
}

export default function AdminTeacherTools({ teachers, onTeachersAdded, onTeacherRemoved, canManagePasswords }: Props) {
  const tools = useAdminTeacherTools(onTeachersAdded, onTeacherRemoved);
  const [panel, setPanel] = useState<'menu' | 'add' | 'delete' | 'reset'>('menu');
  const fileInput = useRef<HTMLInputElement>(null);
  const panelTitle = {
    menu: 'Багшийн үйлдлүүд',
    add: 'Багш нэмэх',
    delete: 'Багш устгах',
    reset: 'Нууц үг солих',
  }[panel];
  const actionStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    justifySelf: 'start' as const,
    gap: 8,
    width: 'fit-content',
    maxWidth: '100%',
    minHeight: 36,
    padding: '8px 12px',
    border: 'none',
    borderRadius: 10,
    background: '#f1f5f9',
    color: '#1e293b',
    fontSize: 12,
    fontWeight: 700,
    textAlign: 'left' as const,
    cursor: 'pointer',
    whiteSpace: 'normal' as const,
  };
  const backButton = <button type="button" onClick={() => setPanel('menu')} style={{ ...actionStyle, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569' }}>Буцах</button>;

  return <section style={{ display: 'grid', gap: 8, marginTop: 16 }}>
    <FloatingComposer
      title={panelTitle}
      label="Багшийн үйлдлүүд"
      onOpen={() => setPanel('menu')}
      trigger={<button type="button" style={{ ...actionStyle, justifyContent: 'center', borderRadius: 24, background: '#fb923c', color: '#fff' }} disabled={tools.busy}>Багш</button>}
    >
      {(close) => <>
        {panel === 'menu' ? <div style={{ display: 'grid', gap: 8 }}>
          <button type="button" disabled={tools.busy} onClick={() => setPanel('add')} style={actionStyle}><UserPlus size={16} aria-hidden="true" /> Багш нэмэх</button>
          <button type="button" disabled={tools.busy} onClick={() => { close(); fileInput.current?.click(); }} style={actionStyle}><FileUp size={16} aria-hidden="true" /> Файлаар оруулах</button>
          <button type="button" disabled={tools.busy} onClick={() => setPanel('delete')} style={actionStyle}><Trash2 size={16} aria-hidden="true" /> Багш устгах</button>
          <button type="button" disabled={tools.busy} onClick={() => { tools.downloadTemplate(); close(); }} style={actionStyle}><FileSpreadsheet size={16} aria-hidden="true" /> Загвар татах</button>
          <button type="button" disabled={tools.busy} onClick={() => { close(); void tools.downloadTeacherDirectory(); }} style={actionStyle}><Download size={16} aria-hidden="true" /> Багшийн жагсаалт татах</button>
          {canManagePasswords && <button type="button" disabled={tools.busy} onClick={() => { tools.loadUsers(); setPanel('reset'); }} style={actionStyle}><KeyRound size={16} aria-hidden="true" /> Нууц үг солих</button>}
          <small style={{ color: '#64748b' }}>Загвар файлд Gmail/Mozaik, Их Нүүдэл, Medle Office, MOES-ийн нэвтрэх мэдээллийн баганууд орсон.</small>
        </div> : panel === 'delete' ? <>
          {backButton}
          <AdminTeacherAccountTools
            teachers={teachers}
            busy={tools.busy}
            selectedTeacherId={tools.selectedTeacherId}
            setSelectedTeacherId={tools.setSelectedTeacherId}
            confirmDelete={tools.confirmDelete}
            setConfirmDelete={tools.setConfirmDelete}
            onDelete={tools.deleteTeacher}
            onClose={close}
          />
        </> : <>
          <AdminTeacherCreationTools
            mode={panel}
            busy={tools.busy}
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
            onBack={() => setPanel('menu')}
            onClose={close}
          />
        </>}
        {panel !== 'menu' && tools.message && <pre role="status" style={{ maxHeight: 180, overflow: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 11 }}>{tools.message}</pre>}
      </>}
    </FloatingComposer>
    <input ref={fileInput} type="file" accept=".xlsx,.csv" aria-label="Багшийн Excel эсвэл CSV файл" hidden onChange={(event: ChangeEvent<HTMLInputElement>) => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (file) void tools.importTeachers(file);
    }} />
    {tools.message && <pre role="status" style={{ maxHeight: 180, overflow: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 11 }}>{tools.message}</pre>}
  </section>;
}
