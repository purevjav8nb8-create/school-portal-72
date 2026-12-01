'use client';

import { FormEvent, useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';

export default function ChangePasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) setMessage('');
  }, [open]);

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    if (newPassword !== confirmPassword) {
      setMessage('Нууц үг таарахгүй байна.');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setMessage('Нууц үг шинэчлэгдлээ.');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Нууц үгийг шинэчилж чадсангүй.');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;
  return (
    <div role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()} className="xstyle-b7bc342c25">
      <form role="dialog" aria-modal="true" aria-label="Нууц үг солих" onSubmit={(event) => void changePassword(event)} className="xstyle-95173dc74a">
        <h2 className="xstyle-11afc656ce">Нууц үг солих</h2>
        <label className="xstyle-ffc05da478">Шинэ нууц үг (8+ тэмдэгт)
          <input required type="password" minLength={8} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="xstyle-5b7633b779" />
        </label>
        <label className="xstyle-ffc05da478">Шинэ нууц үг давтах
          <input required type="password" minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="xstyle-5b7633b779" />
        </label>
        {message && <p role="status" className="xstyle-7c9528ae61" style={{ "color": (message.includes('шинэчлэгдлээ') ? '#047857' : '#b91c1c') }}>{message}</p>}
        <div className="xstyle-84025fa29e">
          <button type="button" onClick={onClose} className="xstyle-5960e9a9e9">Болих</button>
          <button type="submit" disabled={saving} className="xstyle-74e1529ecb">{saving ? 'Хадгалж байна...' : 'Хадгалах'}</button>
        </div>
      </form>
    </div>
  );
}
