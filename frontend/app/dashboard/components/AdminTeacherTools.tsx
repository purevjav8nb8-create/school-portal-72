'use client';

import { ChangeEvent, useRef, useState } from 'react';
import { Building2, Download, FileSpreadsheet, FileUp, KeyRound, Trash2, UserPlus } from 'lucide-react';
import { Teacher } from '../types';
import AdminTeacherAccountTools from './AdminTeacherAccountTools';
import AdminTeacherCreationTools from './AdminTeacherCreationTools';
import AdminManagerUnitTools from './AdminManagerUnitTools';
import FloatingComposer from './records/FloatingComposer';
import useAdminTeacherTools from './useAdminTeacherTools';

interface Props {
  teachers: Teacher[];
  onTeachersAdded: (teachers: Teacher[]) => void;
  onTeacherRemoved: (authId: string) => void;
  canManagePasswords: boolean;
  canManageTeacherAccounts: boolean;
  canCreateManagers: boolean;
  allowedTeacherUnits: Array<Teacher['unit']>;
}

export default function AdminTeacherTools({ teachers, onTeachersAdded, onTeacherRemoved, canManagePasswords, canManageTeacherAccounts, canCreateManagers, allowedTeacherUnits }: Props) {
  const tools = useAdminTeacherTools(onTeachersAdded, onTeacherRemoved);
  const [panel, setPanel] = useState<'menu' | 'add' | 'delete' | 'reset' | 'manager-unit'>('menu');
  const [pendingImport, setPendingImport] = useState<File>();
  const [teacherPreview, setTeacherPreview] = useState<{ total_rows: number; rows: Array<Record<string, string>> }>();
  const fileInput = useRef<HTMLInputElement>(null);
  const panelTitle = {
    menu: 'Багшийн үйлдлүүд',
    add: 'Багш нэмэх',
    delete: 'Багш устгах',
    reset: 'Нууц үг солих',
    'manager-unit': 'Менежерийн ЗАН тохируулах',
  }[panel];

  const backButton = <button type="button" onClick={() => setPanel('menu')} className="xstyle-3c0b22cf84">Буцах</button>;

  return <section className="xstyle-57804d6211">
    <FloatingComposer
      title={panelTitle}
      label="Багшийн үйлдлүүд"
      onOpen={() => setPanel('menu')}
      trigger={<button type="button" className="xstyle-07d1641724 dashboard-teacher-button" disabled={tools.busy}>Багш</button>}
    >
      {(close) => <>
        {panel === 'menu' ? <div className="xstyle-527b1a1e27 admin-teacher-actions">
          <button type="button" disabled={tools.busy} onClick={() => setPanel('add')} className="xstyle-15d0092c01 admin-teacher-action"><UserPlus size={16} aria-hidden="true" /> Багш нэмэх</button>
          {canManageTeacherAccounts && <>
            <button type="button" disabled={tools.busy} onClick={() => { close(); fileInput.current?.click(); }} className="xstyle-15d0092c01 admin-teacher-action"><FileUp size={16} aria-hidden="true" /> Файлаар оруулах</button>
            <button type="button" disabled={tools.busy} onClick={() => setPanel('delete')} className="xstyle-15d0092c01 admin-teacher-action"><Trash2 size={16} aria-hidden="true" /> Багш устгах</button>
            <button type="button" disabled={tools.busy} onClick={() => { tools.downloadTemplate(allowedTeacherUnits[0] ?? 'БАЗАН'); close(); }} className="xstyle-15d0092c01 admin-teacher-action"><FileSpreadsheet size={16} aria-hidden="true" /> Загвар татах</button>
            <button type="button" disabled={tools.busy} onClick={() => { close(); void tools.downloadTeacherDirectory(); }} className="xstyle-15d0092c01 admin-teacher-action"><Download size={16} aria-hidden="true" /> Багшийн жагсаалт татах</button>
          </>}
          {canManagePasswords && <button type="button" disabled={tools.busy} onClick={() => { tools.loadUsers(); setPanel('reset'); }} className="xstyle-15d0092c01 admin-teacher-action"><KeyRound size={16} aria-hidden="true" /> Нууц үг солих</button>}
          {canCreateManagers && <button type="button" disabled={tools.busy} onClick={() => { tools.loadUsers(); setPanel('manager-unit'); }} className="xstyle-15d0092c01 admin-teacher-action"><Building2 size={16} aria-hidden="true" /> Менежерийн ЗАН тохируулах</button>}
          {canCreateManagers && <small className="xstyle-9115531ad0">Загвар файлд Gmail/Mozaik, Их Нүүдэл, Medle Office, MOES-ийн нэвтрэх мэдээллийн баганууд орсон.</small>}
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
        </> : panel === 'manager-unit' ? <>
          <AdminManagerUnitTools
            users={tools.managedUsers}
            busy={tools.busy}
            onSave={tools.updateManagerUnit}
            onBack={() => setPanel('menu')}
          />
        </> : <>
          <AdminTeacherCreationTools
            mode={panel}
            busy={tools.busy}
            teacher={tools.teacher}
            setTeacher={tools.setTeacher}
            isManager={tools.isManager}
            setIsManager={tools.setIsManager}
            managerBands={tools.managerBands}
            setManagerBands={tools.setManagerBands}
            managerUnit={tools.managerUnit}
            setManagerUnit={tools.setManagerUnit}
            canCreateManagers={canCreateManagers}
            allowedTeacherUnits={allowedTeacherUnits}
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
        {panel !== 'menu' && tools.message && <pre role="status" className="xstyle-dc6e60726a">{tools.message}</pre>}
      </>}
    </FloatingComposer>
    {pendingImport && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !tools.busy) { setPendingImport(undefined); setTeacherPreview(undefined); } }} className="xstyle-06786caad3">
      <section role="dialog" aria-modal="true" aria-label="Багшийн XLSX файлыг урьдчилан харах" className="xstyle-e9d31bc5fd" style={{ width: 'min(96vw, 1000px)', maxHeight: '90vh', overflow: 'auto' }}>
        <header className="xstyle-e856cfb859">
          <strong>{pendingImport.name}</strong>
          <button type="button" disabled={tools.busy} onClick={() => { setPendingImport(undefined); setTeacherPreview(undefined); }} aria-label="Хаах" className="xstyle-63682c6212">×</button>
        </header>
        {!teacherPreview ? <p style={{ padding: 16 }}>{tools.busy ? 'XLSX файлыг уншиж байна...' : tools.message || 'Файлын урьдчилсан харагдац алга.'}</p> : <>
          <p style={{ padding: '0 16px' }}>Нийт {teacherPreview.total_rows} багшийн мөр. Нууц үг болон бусад нэвтрэх мэдээллийг урьдчилан харагдацад харуулахгүй.</p>
          <div style={{ overflowX: 'auto', padding: 16 }}>
            <table style={{ borderCollapse: 'collapse', minWidth: '100%' }}>
              <thead><tr>{['first_name', 'last_name', 'email', 'unit', 'subject'].map((column) => <th key={column} style={{ border: '1px solid #cbd5e1', padding: 8, textAlign: 'left' }}>{column}</th>)}</tr></thead>
              <tbody>{teacherPreview.rows.map((row, index) => <tr key={index}>
                {['first_name', 'last_name', 'email', 'unit', 'subject'].map((column) => <td key={column} style={{ border: '1px solid #cbd5e1', padding: 8 }}>{row[column] ?? ''}</td>)}
              </tr>)}</tbody>
            </table>
            {teacherPreview.total_rows > teacherPreview.rows.length && <small>Эхний {teacherPreview.rows.length} мөрийг харуулав.</small>}
          </div>
          <footer style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: 16 }}>
            <button type="button" disabled={tools.busy} onClick={() => { setPendingImport(undefined); setTeacherPreview(undefined); }}>Болих</button>
            <button type="button" disabled={tools.busy} onClick={() => {
              const file = pendingImport;
              void tools.importTeachers(file).then((success) => {
                if (success) {
                  setPendingImport(undefined);
                  setTeacherPreview(undefined);
                }
              });
            }}>{tools.busy ? 'Импортолж байна...' : 'Багш нэмэх'}</button>
          </footer>
        </>}
      </section>
    </div>}
    <input ref={fileInput} type="file" accept=".xlsx,.csv" aria-label="Багшийн Excel эсвэл CSV файл" hidden onChange={(event: ChangeEvent<HTMLInputElement>) => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (!file) return;
      if (file.name.toLowerCase().endsWith('.xlsx')) {
        setPendingImport(file);
        setTeacherPreview(undefined);
        void tools.previewTeacherImport(file).then((preview) => {
          if (preview) setTeacherPreview(preview);
          else setPendingImport(undefined);
        });
        return;
      }
      void tools.importTeachers(file);
    }} />
    {tools.message && <pre role="status" className="xstyle-dc6e60726a">{tools.message}</pre>}
  </section>;
}
