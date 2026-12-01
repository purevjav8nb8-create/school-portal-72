'use client';

import { useState } from 'react';
import { backendBaseUrl, fetchWithAuth } from '../../../lib/backendApi';
import { LINKS } from '../constants/links';

type Provider = 'gmail' | 'medle' | 'moes' | 'mozaik' | 'nuudel';
type LoginCredential = { username: string; password: string };
type LoginLink = { key: Provider; label: string; url?: string; color: string };

function buttonStyle(color: string) {
  return {
    backgroundColor: color,
    color: 'white',
    border: 'none',
    padding: '9px 10px',
    borderRadius: '10px',
    fontWeight: 'bold' as const,
    cursor: 'pointer',
    fontSize: '12px',
    width: '100%',
  };
}

export default function ExternalLoginLinks({ enableCredentialCopy = false }: { enableCredentialCopy?: boolean }) {
  const [selectedProvider, setSelectedProvider] = useState<Provider>();
  const [credentials, setCredentials] = useState<LoginCredential>();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const links: LoginLink[] = [
    { key: 'gmail', label: '📧 Gmail', url: LINKS.gmail, color: '#2563eb' },
    { key: 'medle', label: '🏢 Medle Office', url: LINKS.medle, color: '#0f766e' },
    { key: 'mozaik', label: '📖 Mozaik', url: LINKS.mozaik, color: '#ea580c' },
    { key: 'nuudel', label: '📚 Их Нүүдэл LMS', url: LINKS.lms, color: '#7c3aed' },
    { key: 'moes', label: '🏫 MOES хаяг', color: '#1d4ed8' },
  ];

  const openLogin = async (provider: Provider, url?: string) => {
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
    setSelectedProvider(provider);
    setCredentials(undefined);
    setErrorMessage('');
    setCopyMessage('');
    if (!enableCredentialCopy) return;

    setLoading(true);
    try {
      const response = await fetchWithAuth(`${backendBaseUrl}/api/teachers/me/external-logins/${provider}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? 'Нэвтрэх мэдээлэл уншигдсангүй.');
      setCredentials(result as LoginCredential);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Нэвтрэх мэдээлэл уншигдсангүй.');
    } finally {
      setLoading(false);
    }
  };

  const copyCredential = async (value: string, label: string) => {
    setErrorMessage('');
    setCopyMessage('');
    try {
      await navigator.clipboard.writeText(value);
      setCopyMessage(`${label} хууллаа. Нэвтрэх хуудсанд paste хийнэ үү.`);
    } catch {
      setErrorMessage('Clipboard-д хуулах боломжгүй байна. Хөтчийн зөвшөөрлийг шалгана уу.');
    }
  };

  const selectedCredentials = credentials;

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {links.filter((link) => enableCredentialCopy || link.url).map((link) => (
        <button
          key={link.key}
          style={buttonStyle(link.color)}
          title={link.url
            ? 'Нэвтрэх хуудас нээгдэнэ. Хэрэглэгчийн нэр, нууц үгийг тусад нь хуулж оруулаад өөрөө нэвтэрнэ.'
            : 'MOES хаягийн мэдээллээ хараад хуулна.'}
          onClick={() => void openLogin(link.key, link.url)}
        >
          {link.label}
        </button>
      ))}
      {enableCredentialCopy && selectedProvider && (
        <div style={{ display: 'grid', gap: 8, padding: 10, border: '1px solid #cbd5e1', borderRadius: 10, background: '#fff' }}>
          <strong style={{ color: '#334155', fontSize: 12 }}>Нэвтрэх мэдээлэл · {links.find((link) => link.key === selectedProvider)?.label}</strong>
          {loading ? <small role="status">Нэвтрэх мэдээлэл ачаалж байна...</small> : (
            <>
              <button
                type="button"
                disabled={!selectedCredentials?.username}
                style={buttonStyle('#475569')}
                onClick={() => selectedCredentials && void copyCredential(selectedCredentials.username, 'Хэрэглэгчийн нэр')}
              >
                Хэрэглэгчийн нэр хуулах
              </button>
              <button
                type="button"
                disabled={!selectedCredentials?.password}
                style={buttonStyle('#475569')}
                onClick={() => selectedCredentials && void copyCredential(selectedCredentials.password, 'Нууц үг')}
              >
                Нууц үг хуулах
              </button>
              {(!selectedCredentials?.username || !selectedCredentials.password) && (
                <small style={{ color: '#64748b' }}>Энэ системийн нэвтрэх мэдээлэл бүртгэгдээгүй байна.</small>
              )}
            </>
          )}
          {errorMessage && <small role="alert" style={{ color: '#b91c1c' }}>{errorMessage}</small>}
          {copyMessage && <small role="status" style={{ color: '#15803d' }}>{copyMessage}</small>}
        </div>
      )}
    </div>
  );
}
