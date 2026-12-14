'use client';

import { Dispatch, SetStateAction } from 'react';
import { Trash2 } from 'lucide-react';
import { Teacher } from '../types';
import { formatTeacherName } from '../utils/teacherName';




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
  const selectedTeacher = teachers.find((item) => item.auth_id === selectedTeacherId);
  const selectedRole = selectedTeacher?.role === 'manager' ? 'менежерийг' : 'багшийг';

  return <div className="xstyle-564c62e75b">
        <select value={selectedTeacherId} onChange={(event) => { setSelectedTeacherId(event.target.value); setConfirmDelete(false); }} className="xstyle-ba842a5626">
          <option value="">Багш эсвэл менежер сонгох</option>
          {teachers.map((item) => <option key={item.auth_id} value={item.auth_id}>{formatTeacherName(`${item.last_name} ${item.first_name}`)}{item.role === 'manager' ? ' — Сургалтын менежер' : ''} — {item.email}</option>)}
        </select>
        {!confirmDelete ? <button type="button" disabled={!selectedTeacherId} onClick={() => setConfirmDelete(true)} className="xstyle-2d9cbf8c54">Устгах</button> : (
          <div className="xstyle-01d3736008">
            <strong>Сонгосон {selectedRole} устгах уу?</strong>
            <div className="xstyle-65b28caa76">
              <button type="button" onClick={() => void onDelete(onClose)} disabled={busy} className="xstyle-479ded4587">Тийм, устгах</button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="xstyle-1c99d4b37c">Буцах</button>
            </div>
          </div>
        )}
      </div>;
}
