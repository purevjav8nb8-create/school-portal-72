'use client';

import { useState } from 'react';
import { UserProfile } from '../types';
import ChangePasswordDialog from './ChangePasswordDialog';
import { formatTeacherName } from '../utils/teacherName';
import { SCHOOL_BRAND } from '../../school-brand';

interface Props {
  user: UserProfile | null;
  onLogout: () => void;
}

export default function Header({
  user,
  onLogout,
}: Props) {
  const [passwordDialog, setPasswordDialog] = useState(false);
  return (
    <div
      className="xstyle-a8223990a3"
    >
      <div>
        <img
          src={SCHOOL_BRAND.logoPath}
          alt={SCHOOL_BRAND.name}
          className="xstyle-3cd6ece369"
        />
      </div>

      <div
        className="xstyle-be5d92b1fc"
      >
        <h1
          className="xstyle-a19b54c320"
        >
          {user?.role === 'admin' ? 'Админ хяналт самбар' : user?.role === 'manager' ? 'Менежер хяналт самбар' : 'Багшийн самбар'}
        </h1>

        <div
          className="xstyle-f2d7d47752"
        >
          {SCHOOL_BRAND.nameGenitive} нэгдсэн систем
        </div>
      </div>

      <div
        className="xstyle-b82ee0e68d"
      >
        {user?.role === 'admin' && (
          <button type="button" onClick={() => setPasswordDialog(true)} className="xstyle-9703772ec3">
            Нууц үг солих
          </button>
        )}
        {user && (
          <div className="xstyle-f17fe45127">
            <span
              className="xstyle-5daf6db4c3"
            >
              👤 {formatTeacherName(`${user.last_name} ${user.first_name}`)}
            </span>

            <small
              className="xstyle-90d3dc3101"
            >
              {user.role === 'admin' || user.role === 'manager'
                ? (user.role === 'manager' ? '📋 Сургалтын менежер' : '🔑 Системийн Админ')
                : `👨‍🏫 ${user.unit} - ${user.subject}`}
            </small>
          </div>
        )}

        <button
          onClick={onLogout}
          className="xstyle-dcdfcd9ad1"
        >
          Гарах
        </button>
      </div>
      {user?.role === 'admin' && <ChangePasswordDialog open={passwordDialog} onClose={() => setPasswordDialog(false)} />}
    </div>
  );
}