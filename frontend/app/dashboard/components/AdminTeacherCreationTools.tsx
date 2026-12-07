'use client';

import { Dispatch, FormEvent, SetStateAction, useEffect, useState } from 'react';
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

export default function AdminTeacherCreationTools({
  mode, busy, teacher, setTeacher, isManager, setIsManager, managedUsers, selectedUserId,
  managerBands, setManagerBands, canCreateManagers, allowedTeacherUnits, setSelectedUserId, targetPassword, setTargetPassword, onAddTeacher, onResetPassword, onBack, onClose,
  managerUnit, setManagerUnit,
}: {
  mode: 'add' | 'reset';
  busy: boolean;
  teacher: TeacherDraft;
  setTeacher: Dispatch<SetStateAction<TeacherDraft>>;
  isManager: boolean;
  setIsManager: Dispatch<SetStateAction<boolean>>;
  managerBands: Array<'primary' | 'middle' | 'high'>;
  setManagerBands: Dispatch<SetStateAction<Array<'primary' | 'middle' | 'high'>>>;
  managerUnit: 'БУЗАН' | 'НУЗАН' | '';
  setManagerUnit: Dispatch<SetStateAction<'БУЗАН' | 'НУЗАН' | ''>>;
  canCreateManagers: boolean;
  allowedTeacherUnits: Array<Teacher['unit']>;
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
  useEffect(() => {
    if (!isManager && mode === 'add' && allowedTeacherUnits.length && !allowedTeacherUnits.includes(teacher.unit)) {
      setTeacher((current) => ({ ...current, unit: allowedTeacherUnits[0], subject: '' }));
    }
  }, [allowedTeacherUnits, isManager, mode, setTeacher, teacher.unit]);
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
    <div className="xstyle-89cfc4f3d1">
      <input
        required={options.required}
        minLength={options.minLength}
        type={visible ? 'text' : 'password'}
        autoComplete="new-password"
        placeholder={options.placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="xstyle-3af30aaeea"
      />
      <button
        type="button"
        aria-label={visible ? 'Нууц үг нуух' : 'Нууц үг харах'}
        onClick={onToggle}
        className="xstyle-b57ecfc7a2"
      >
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  );
  return showResetMode ? <form onSubmit={(event) => void onResetPassword(event, onClose)} className="xstyle-564c62e75b">
        <button type="button" onClick={onBack} className="xstyle-fb3fcffeed">Буцах</button>
        <div className="xstyle-52939dd7b9">
          <label htmlFor="password-user-search">Хэрэглэгч</label>
          <div className="xstyle-89cfc4f3d1">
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
              className="xstyle-ba842a5626"
            />
            {userOptionsOpen && <div id="password-user-options" role="listbox" className="xstyle-ea73e0361d">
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
                  className="xstyle-878deefbd2" style={{ "background": (item.id === selectedUserId ? 'var(--school-primary-tint)' : '#fff') }}
                >
                  {userLabel(item)}
                </button>
              )) : <p className="xstyle-8c9980a142">Хайлтад тохирох хэрэглэгч олдсонгүй.</p>}
            </div>}
          </div>
        </div>
        <label className="xstyle-52939dd7b9">Шинэ нууц үг (8+ тэмдэгт)
          {passwordInput(targetPassword, setTargetPassword, showResetPassword, () => setShowResetPassword((shown) => !shown), { required: true, minLength: 8 })}
        </label>
        <button type="submit" disabled={busy || !selectedUserId} className="xstyle-d3b0bb1f03">{busy ? 'Шинэчилж байна...' : 'Нууц үг шинэчлэх'}</button>
      </form> : <form onSubmit={async (event) => { if (await onAddTeacher(event)) onClose(); }} className="xstyle-564c62e75b">
        <button type="button" onClick={onBack} className="xstyle-fb3fcffeed">Буцах</button>
        {canCreateManagers && <label className="xstyle-16fc38910f"><input type="checkbox" checked={isManager} onChange={(event) => {
          setIsManager(event.target.checked);
          if (!event.target.checked) {
            setManagerBands([]);
            setManagerUnit('');
          }
        }} /> Сургалтын менежер</label>}
        {isManager && canCreateManagers && <fieldset className="xstyle-52939dd7b9">
          <legend>Хариуцах анги (нэг эсвэл хэдийг сонгоно)</legend>
          {([
            ['primary', 'Бага анги (1-5)'],
            ['middle', 'Дунд анги (6-9)'],
            ['high', 'Ахлах анги (10-12)'],
          ] as const).map(([band, label]) => (
            <label key={band} className="xstyle-16fc38910f">
              <input
                type="checkbox"
                checked={managerBands.includes(band)}
                onChange={(event) => {
                  const next = event.target.checked
                    ? [...managerBands, band]
                    : managerBands.filter((item) => item !== band);
                  setManagerBands(next);
                  if (!next.some((item) => item === 'middle' || item === 'high')) setManagerUnit('');
                }}
              />
              {label}
            </label>
          ))}
          {managerBands.some((band) => band === 'middle' || band === 'high') && (
            <label className="xstyle-52939dd7b9">Хариуцах ЗАН
              <select required value={managerUnit} onChange={(event) => setManagerUnit(event.target.value as 'БУЗАН' | 'НУЗАН' | '')} className="xstyle-ba842a5626">
                <option value="" disabled>ЗАН сонгох</option>
                <option value="БУЗАН">БУЗАН</option>
                <option value="НУЗАН">НУЗАН</option>
              </select>
            </label>
          )}
        </fieldset>}
        <label className="xstyle-52939dd7b9">Овог<input required placeholder="Овог" value={teacher.last_name} onChange={(event) => setTeacher({ ...teacher, last_name: event.target.value })} className="xstyle-ba842a5626" /></label>
        <label className="xstyle-52939dd7b9">Нэр<input required placeholder="Нэр" value={teacher.first_name} onChange={(event) => setTeacher({ ...teacher, first_name: event.target.value })} className="xstyle-ba842a5626" /></label>
        <label className="xstyle-52939dd7b9">И-мэйл<input required type="email" pattern=".+@moes\.edu\.mn" placeholder="Нэр@moes.edu.mn" value={teacher.email} onChange={(event) => setTeacher({ ...teacher, email: event.target.value })} className="xstyle-ba842a5626" /></label>
        {!isManager && <>
          <label className="xstyle-52939dd7b9">Нэгж<select value={teacher.unit} onChange={(event) => setTeacher({ ...teacher, unit: event.target.value as Teacher['unit'], subject: '' })} className="xstyle-ba842a5626">{allowedTeacherUnits.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
          <label className="xstyle-52939dd7b9">Заах хичээл<select required value={teacher.subject} onChange={(event) => setTeacher({ ...teacher, subject: event.target.value })} className="xstyle-ba842a5626"><option value="" disabled>Заах хичээл сонгох</option>{subjectsForUnit(teacher.unit).map((subject) => <option key={subject}>{subject}</option>)}</select></label>
        </>}
        <label className="xstyle-52939dd7b9">{isManager ? 'Нууц үг' : 'Нууц үг (заавал биш)'}
          {passwordInput(
            teacher.password,
            (password) => setTeacher({ ...teacher, password }),
            showTeacherPassword,
            () => setShowTeacherPassword((shown) => !shown),
            { required: isManager, minLength: isManager ? 6 : 8, placeholder: isManager ? 'Дор хаяж 6 тэмдэгт' : 'Хоосон орхивол и-мэйл урилга илгээнэ' },
          )}
        </label>
        {!isManager && <>
          <small className="xstyle-9115531ad0">Дээрх нууц үгийг Portal-д ашиглана. Gmail болон Mozaik-д доорх MOES хэрэглэгчийн нэр, нууц үгийг ашиглана.</small>
          <label className="xstyle-52939dd7b9">Их Нүүдэл · ESIS хэрэглэгчийн нэр<input autoComplete="off" value={teacher.esis_id} onChange={(event) => setTeacher({ ...teacher, esis_id: event.target.value })} className="xstyle-ba842a5626" /></label>
          <label className="xstyle-52939dd7b9">Их Нүүдэл · ESIS нууц үг
            {passwordInput(teacher.esis_pass, (esis_pass) => setTeacher({ ...teacher, esis_pass }), showEsisPassword, () => setShowEsisPassword((shown) => !shown))}
          </label>
          <label className="xstyle-52939dd7b9">Medle Office хэрэглэгчийн нэр<input autoComplete="off" value={teacher.medle_id} onChange={(event) => setTeacher({ ...teacher, medle_id: event.target.value })} className="xstyle-ba842a5626" /></label>
          <label className="xstyle-52939dd7b9">Medle Office нууц үг
            {passwordInput(teacher.medle_pass, (medle_pass) => setTeacher({ ...teacher, medle_pass }), showMedlePassword, () => setShowMedlePassword((shown) => !shown))}
          </label>
          <label className="xstyle-52939dd7b9">MOES хэрэглэгчийн нэр<input autoComplete="off" value={teacher.moes_id} onChange={(event) => setTeacher({ ...teacher, moes_id: event.target.value })} className="xstyle-ba842a5626" /></label>
          <label className="xstyle-52939dd7b9">MOES нууц үг
            {passwordInput(teacher.moes_pass, (moes_pass) => setTeacher({ ...teacher, moes_pass }), showMoesPassword, () => setShowMoesPassword((shown) => !shown))}
          </label>
        </>}
        {isManager && <small className="xstyle-70428ecffb">Нууц үгийг зөвхөн админ өөрчилнө.</small>}
        <button type="submit" disabled={busy} className="xstyle-52b57dd9b9">{busy ? 'Нэмж байна...' : `${isManager ? 'Менежер' : 'Багш'} үүсгэх`}</button>
      </form>;
}
