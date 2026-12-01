'use client';

import { Dispatch, FormEvent, SetStateAction, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Teacher } from '../types';
import { subjectsForUnit } from './records/ClassFields';
import { ManagedUser } from './adminTeacherToolsApi';
import { formatTeacherName } from '../utils/teacherName';

type TeacherDraft = {
  first_name: string;
  last_name: string;
  email: string;
  unit: Teacher['unit'];
  subject: string;
  password: string;
  esis_id: string;
  esis_pass: string;
  medle_id: string;
  medle_pass: string;
  moes_id: string;
  moes_pass: string;
};
const actionStyle = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', justifySelf: 'start' as const, gap: 8, width: 'fit-content', maxWidth: '100%', minHeight: 36, padding: '8px 12px', border: 'none', borderRadius: 8, background: '#fb923c', color: '#fff', fontWeight: 600, fontSize: 12, cursor: 'pointer', whiteSpace: 'normal' as const };
const backStyle = { display: 'inline-flex', alignItems: 'center', justifySelf: 'start' as const, width: 'fit-content', maxWidth: '100%', minHeight: 34, padding: '7px 11px', border: '1px solid #cbd5e1', borderRadius: 8, background: '#f8fafc', color: '#475569', fontWeight: 600, fontSize: 12, cursor: 'pointer' };
const fieldStyle = { width: '100%', boxSizing: 'border-box' as const, padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, background: '#f8fafc', color: '#1e293b', fontSize: 13, outline: 'none' };
const passwordToggleStyle = { position: 'absolute' as const, right: 6, top: 0, bottom: 0, display: 'grid', placeItems: 'center', width: 34, border: 0, background: 'transparent', color: '#64748b', cursor: 'pointer' };

export default function AdminTeacherCreationTools({
  mode, busy, teacher, setTeacher, isManager, setIsManager, managedUsers, selectedUserId,
  setSelectedUserId, targetPassword, setTargetPassword, onAddTeacher, onResetPassword, onBack, onClose,
}: {
  mode: 'add' | 'reset';
  busy: boolean;
  teacher: TeacherDraft;
  setTeacher: Dispatch<SetStateAction<TeacherDraft>>;
  isManager: boolean;
  setIsManager: Dispatch<SetStateAction<boolean>>;
  managedUsers: ManagedUser[];
  selectedUserId: string;
  setSelectedUserId: Dispatch<SetStateAction<string>>;
  targetPassword: string;
  setTargetPassword: Dispatch<SetStateAction<string>>;
  onAddTeacher: (event: React.FormEvent<HTMLFormElement>) => Promise<boolean>;
  onResetPassword: (event: FormEvent<HTMLFormElement>, close: () => void) => Promise<boolean>;
  onBack: () => void;
  onClose: () => void;
}) {
  const showResetMode = mode === 'reset';
  const [userSearch, setUserSearch] = useState('');
  const [userOptionsOpen, setUserOptionsOpen] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showTeacherPassword, setShowTeacherPassword] = useState(false);
  const [showEsisPassword, setShowEsisPassword] = useState(false);
  const [showMedlePassword, setShowMedlePassword] = useState(false);
  const [showMoesPassword, setShowMoesPassword] = useState(false);
  const filteredUsers = managedUsers.filter((item) =>
    `${item.last_name} ${item.first_name} ${item.email} ${item.role}`.toLocaleLowerCase().includes(userSearch.trim().toLocaleLowerCase())
  );
  const selectedUser = managedUsers.find((item) => item.id === selectedUserId);
  const userLabel = (item: ManagedUser) => `${formatTeacherName(`${item.last_name} ${item.first_name}`)} — ${item.email} (${item.role})`;
  const passwordInput = (
    value: string,
    onChange: (value: string) => void,
    visible: boolean,
    onToggle: () => void,
    options: { required?: boolean; minLength?: number; placeholder?: string } = {},
  ) => (
    <div style={{ position: 'relative' }}>
      <input
        required={options.required}
        minLength={options.minLength}
        type={visible ? 'text' : 'password'}
        autoComplete="new-password"
        placeholder={options.placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        style={{ ...fieldStyle, paddingRight: 42 }}
      />
      <button
        type="button"
        aria-label={visible ? 'Нууц үг нуух' : 'Нууц үг харах'}
        onClick={onToggle}
        style={passwordToggleStyle}
      >
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  );
  return showResetMode ? <form onSubmit={(event) => void onResetPassword(event, onClose)} style={{ display: 'grid', gap: 12 }}>
        <button type="button" onClick={onBack} style={backStyle}>Буцах</button>
        <div style={labelStyle}>
          <label htmlFor="password-user-search">Хэрэглэгч</label>
          <div style={{ position: 'relative' }}>
            <input
              id="password-user-search"
              type="search"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={userOptionsOpen}
              aria-controls="password-user-options"
              aria-label="Хэрэглэгч хайж сонгох"
              required
              value={selectedUser ? userLabel(selectedUser) : userSearch}
              onFocus={() => setUserOptionsOpen(true)}
              onBlur={() => setUserOptionsOpen(false)}
              onChange={(event) => {
                setSelectedUserId('');
                setUserSearch(event.target.value);
                setUserOptionsOpen(true);
              }}
              placeholder="Нэр, овог эсвэл имэйлээр хайх"
              style={fieldStyle}
            />
            {userOptionsOpen && <div id="password-user-options" role="listbox" style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 5, maxHeight: 220, overflowY: 'auto', border: '1px solid #cbd5e1', borderRadius: 8, background: '#fff', boxShadow: '0 8px 20px rgba(15,23,42,.14)' }}>
              {filteredUsers.length ? filteredUsers.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={item.id === selectedUserId}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setSelectedUserId(item.id);
                    setUserSearch(userLabel(item));
                    setUserOptionsOpen(false);
                  }}
                  style={{ display: 'block', width: '100%', padding: '9px 10px', border: 0, borderBottom: '1px solid #e2e8f0', background: item.id === selectedUserId ? '#eff6ff' : '#fff', color: '#1e293b', textAlign: 'left', cursor: 'pointer' }}
                >
                  {userLabel(item)}
                </button>
              )) : <p style={{ margin: 0, padding: 10, color: '#b91c1c', fontWeight: 400 }}>Хайлтад тохирох хэрэглэгч олдсонгүй.</p>}
            </div>}
          </div>
        </div>
        <label style={labelStyle}>Шинэ нууц үг (8+ тэмдэгт)
          {passwordInput(targetPassword, setTargetPassword, showResetPassword, () => setShowResetPassword((shown) => !shown), { required: true, minLength: 8 })}
        </label>
        <button type="submit" disabled={busy || !selectedUserId} style={{ ...submitStyle, justifyContent: 'center' }}>{busy ? 'Шинэчилж байна...' : 'Нууц үг шинэчлэх'}</button>
      </form> : <form onSubmit={async (event) => { if (await onAddTeacher(event)) onClose(); }} style={{ display: 'grid', gap: 12 }}>
        <button type="button" onClick={onBack} style={backStyle}>Буцах</button>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}><input type="checkbox" checked={isManager} onChange={(event) => setIsManager(event.target.checked)} /> Сургалтын менежер</label>
        <label style={labelStyle}>Овог<input required placeholder="Овог" value={teacher.last_name} onChange={(event) => setTeacher({ ...teacher, last_name: event.target.value })} style={fieldStyle} /></label>
        <label style={labelStyle}>Нэр<input required placeholder="Нэр" value={teacher.first_name} onChange={(event) => setTeacher({ ...teacher, first_name: event.target.value })} style={fieldStyle} /></label>
        <label style={labelStyle}>И-мэйл<input required type="email" pattern=".+@moes\.edu\.mn" placeholder="Нэр@moes.edu.mn" value={teacher.email} onChange={(event) => setTeacher({ ...teacher, email: event.target.value })} style={fieldStyle} /></label>
        {!isManager && <>
          <label style={labelStyle}>Нэгж<select value={teacher.unit} onChange={(event) => setTeacher({ ...teacher, unit: event.target.value as Teacher['unit'], subject: '' })} style={fieldStyle}><option>БАЗАН</option><option>БУЗАН</option><option>НУЗАН</option></select></label>
          <label style={labelStyle}>Заах хичээл<select required value={teacher.subject} onChange={(event) => setTeacher({ ...teacher, subject: event.target.value })} style={fieldStyle}><option value="" disabled>Заах хичээл сонгох</option>{subjectsForUnit(teacher.unit).map((subject) => <option key={subject}>{subject}</option>)}</select></label>
        </>}
        <label style={labelStyle}>{isManager ? 'Нууц үг' : 'Нууц үг (заавал биш)'}
          {passwordInput(
            teacher.password,
            (password) => setTeacher({ ...teacher, password }),
            showTeacherPassword,
            () => setShowTeacherPassword((shown) => !shown),
            { required: isManager, minLength: isManager ? 6 : 8, placeholder: isManager ? 'Дор хаяж 6 тэмдэгт' : 'Хоосон орхивол и-мэйл урилга илгээнэ' },
          )}
        </label>
        {!isManager && <>
          <small style={{ color: '#64748b' }}>Дээрх нууц үгийг Portal-д ашиглана. Gmail болон Mozaik-д доорх MOES хэрэглэгчийн нэр, нууц үгийг ашиглана.</small>
          <label style={labelStyle}>Их Нүүдэл · ESIS хэрэглэгчийн нэр<input autoComplete="off" value={teacher.esis_id} onChange={(event) => setTeacher({ ...teacher, esis_id: event.target.value })} style={fieldStyle} /></label>
          <label style={labelStyle}>Их Нүүдэл · ESIS нууц үг
            {passwordInput(teacher.esis_pass, (esis_pass) => setTeacher({ ...teacher, esis_pass }), showEsisPassword, () => setShowEsisPassword((shown) => !shown))}
          </label>
          <label style={labelStyle}>Medle Office хэрэглэгчийн нэр<input autoComplete="off" value={teacher.medle_id} onChange={(event) => setTeacher({ ...teacher, medle_id: event.target.value })} style={fieldStyle} /></label>
          <label style={labelStyle}>Medle Office нууц үг
            {passwordInput(teacher.medle_pass, (medle_pass) => setTeacher({ ...teacher, medle_pass }), showMedlePassword, () => setShowMedlePassword((shown) => !shown))}
          </label>
          <label style={labelStyle}>MOES хэрэглэгчийн нэр<input autoComplete="off" value={teacher.moes_id} onChange={(event) => setTeacher({ ...teacher, moes_id: event.target.value })} style={fieldStyle} /></label>
          <label style={labelStyle}>MOES нууц үг
            {passwordInput(teacher.moes_pass, (moes_pass) => setTeacher({ ...teacher, moes_pass }), showMoesPassword, () => setShowMoesPassword((shown) => !shown))}
          </label>
        </>}
        {isManager && <small style={{ color: '#b45309' }}>Нууц үгийг зөвхөн админ өөрчилнө.</small>}
        <button type="submit" disabled={busy} style={submitStyle}>{busy ? 'Нэмж байна...' : `${isManager ? 'Менежер' : 'Багш'} үүсгэх`}</button>
      </form>;
}

const labelStyle = { display: 'grid', gap: 4, fontWeight: 600 as const };
const submitStyle = { ...actionStyle, padding: '9px 14px' };