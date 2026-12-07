'use client';

import { useEffect, useState } from 'react';
import { ManagedUser } from './adminTeacherToolsApi';
import { formatTeacherName } from '../utils/teacherName';

interface Props {
  users: ManagedUser[];
  busy: boolean;
  onSave: (userId: string, managerUnit: 'БУЗАН' | 'НУЗАН') => Promise<boolean>;
  onBack: () => void;
}

export default function AdminManagerUnitTools({ users, busy, onSave, onBack }: Props) {
  const managers = users.filter((user) => user.role === 'manager');
  const [selectedId, setSelectedId] = useState('');
  const [managerUnit, setManagerUnit] = useState<'БУЗАН' | 'НУЗАН'>('БУЗАН');
  const selectedManager = managers.find((user) => user.id === selectedId);

  useEffect(() => {
    if (selectedManager?.unit === 'БУЗАН' || selectedManager?.unit === 'НУЗАН') {
      setManagerUnit(selectedManager.unit);
    } else {
      setManagerUnit('БУЗАН');
    }
  }, [selectedManager]);

  return (
    <form
      className="xstyle-564c62e75b"
      onSubmit={(event) => {
        event.preventDefault();
        if (selectedId) void onSave(selectedId, managerUnit);
      }}
    >
      <button type="button" onClick={onBack} className="xstyle-fb3fcffeed">Буцах</button>
      <label className="xstyle-52939dd7b9">Сургалтын менежер
        <select required value={selectedId} onChange={(event) => setSelectedId(event.target.value)} className="xstyle-ba842a5626">
          <option value="" disabled>Менежер сонгох</option>
          {managers.map((manager) => (
            <option key={manager.id} value={manager.id}>
              {formatTeacherName(`${manager.last_name} ${manager.first_name}`)} — {manager.email}
            </option>
          ))}
        </select>
      </label>
      <label className="xstyle-52939dd7b9">Хариуцах ЗАН
        <select required value={managerUnit} onChange={(event) => setManagerUnit(event.target.value as 'БУЗАН' | 'НУЗАН')} className="xstyle-ba842a5626">
          <option value="БУЗАН">БУЗАН</option>
          <option value="НУЗАН">НУЗАН</option>
        </select>
      </label>
      <small className="xstyle-9115531ad0">Хуучин менежерийн ЗАН тохиргоо буруу эсвэл байхгүй бол энд шинэчилнэ.</small>
      <button type="submit" disabled={busy || !selectedId} className="xstyle-d3b0bb1f03">
        {busy ? 'Хадгалж байна...' : 'ЗАН хадгалах'}
      </button>
      {!managers.length && <p>Менежерийн бүртгэл олдсонгүй.</p>}
    </form>
  );
}
