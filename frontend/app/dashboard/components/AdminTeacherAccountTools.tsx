'use client';

import { Dispatch, SetStateAction } from 'react';
import { Trash2 } from 'lucide-react';
import { Teacher } from '../types';
import { formatTeacherName } from '../utils/teacherName';

const actionStyle = { display: 'inline-flex', alignItems: 'center', justifySelf: 'start' as const, gap: 8, width: 'fit-content', maxWidth: '100%', minHeight: 36, padding: '8px 12px', border: 'none', borderRadius: 8, background: '#fb923c', color: '#fff', fontWeight: 600, fontSize: 12, cursor: 'pointer', whiteSpace: 'normal' as const };
const fieldStyle = { width: '100%', boxSizing: 'border-box' as const, padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, background: '#f8fafc', color: '#1e293b', fontSize: 13, outline: 'none' };

export default function AdminTeacherAccountTools({
  teachers, busy, selectedTeacherId, setSelectedTeacherId,
  confirmDelete, setConfirmDelete, onDelete, onClose,
}: {
  teachers: Teacher[];
  busy: boolean;
  selectedTeacherId: string;
  setSelectedTeacherId: Dispatch<SetStateAction<string>>;
  confirmDelete: boolean;
  setConfirmDelete: Dispatch<SetStateAction<boolean>>;
  onDelete: (close: () => void) => Promise<boolean>;
  onClose: () => void;
}) {
  return <div style={{ display: 'grid', gap: 12 }}>
        <select value={selectedTeacherId} onChange={(event) => { setSelectedTeacherId(event.target.value); setConfirmDelete(false); }} style={fieldStyle}>
          <option value="">Багш сонгох</option>
          {teachers.map((item) => <option key={item.auth_id} value={item.auth_id}>{formatTeacherName(`${item.last_name} ${item.first_name}`)} — {item.email}</option>)}
        </select>
        {!confirmDelete ? <button type="button" disabled={!selectedTeacherId} onClick={() => setConfirmDelete(true)} style={{ ...actionStyle, justifyContent: 'center', background: '#dc2626', borderRadius: 9 }}>Устгах</button> : (
          <div style={{ display: 'grid', gap: 10, padding: 14, borderRadius: 10, background: '#fef2f2', border: '1px solid #fecaca' }}>
            <strong>Сонгосон багшийг устгах уу?</strong>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => void onDelete(onClose)} disabled={busy} style={{ ...actionStyle, justifyContent: 'center', background: '#dc2626', borderRadius: 8 }}>Тийм, устгах</button>
              <button type="button" onClick={() => setConfirmDelete(false)} style={{ ...actionStyle, justifyContent: 'center', background: '#64748b', borderRadius: 8 }}>Буцах</button>
            </div>
          </div>
        )}
      </div>;
}
