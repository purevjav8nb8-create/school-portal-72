'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { Copy, Eye, EyeOff } from 'lucide-react';
import { backendBaseUrl, fetchWithAuth } from '../../../lib/backendApi';
import { LINKS } from '../constants/links';

type Provider = 'gmail' | 'medle' | 'moes' | 'mozaik' | 'nuudel';
type LoginCredential = { username: string; password: string };
type LoginLink = { key: Provider; label: string; url?: string; color: string; logo?: string };

function googleSignInUrl(gmailUrl: string, email: string) {
  const signInUrl = new URL('https://accounts.google.com/AccountChooser');
  signInUrl.searchParams.set('continue', gmailUrl);
  signInUrl.searchParams.set('service', 'mail');
  signInUrl.searchParams.set('Email', email);
  return signInUrl.toString();
}

function microsoftSignInUrl(outlookUrl: string, email: string) {
  const signInUrl = new URL(outlookUrl);
  signInUrl.searchParams.set('login_hint', email);
  signInUrl.searchParams.set('prompt', 'select_account');
  return signInUrl.toString();
}

export default function ExternalLoginLinks({
  enableCredentialCopy = false,
  accountEmail,
}: {
  enableCredentialCopy?: boolean;
  accountEmail?: string;
}) {
  const [selectedProvider, setSelectedProvider] = useState<Provider>();
  const [credentials, setCredentials] = useState<LoginCredential>();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [visibleFields, setVisibleFields] = useState({ username: false, password: false });
  const [openedWindowCount, setOpenedWindowCount] = useState(0);
  const openedWindows = useRef<Window[]>([]);
  const links: LoginLink[] = [
    { key: 'gmail', label: 'Gmail', url: LINKS.gmail, color: '#4055e8', logo: '/external-logos/gmail.png' },
    { key: 'medle', label: 'Medle Office', url: LINKS.medle, color: '#00796f', logo: '/external-logos/medle-office.svg' },
    { key: 'mozaik', label: 'Mozaik', url: LINKS.mozaik, color: '#f4511e', logo: '/external-logos/mozaik.png' },
    { key: 'nuudel', label: 'Их Нүүдэл LMS', url: LINKS.lms, color: '#8218e8', logo: '/external-logos/ih-nuudel.png' },
    { key: 'moes', label: 'MOES хаяг', color: '#1d4ed8' },
  ];

  const forgetOpenedWindow = (externalWindow: Window) => {
    openedWindows.current = openedWindows.current.filter((item) => item !== externalWindow && !item.closed);
    setOpenedWindowCount(openedWindows.current.length);
  };

  const openLogin = async (provider: Provider, url?: string) => {
    const externalWindow = url
      ? window.open(
          enableCredentialCopy || provider === 'gmail' || provider === 'medle' ? 'about:blank' : url,
          '_blank',
        )
      : null;
    if (externalWindow) {
      externalWindow.opener = null;
      openedWindows.current = [...openedWindows.current.filter((item) => !item.closed), externalWindow];
      setOpenedWindowCount(openedWindows.current.length);
    }
    setSelectedProvider(provider);
    setCredentials(undefined);
    setErrorMessage(url && !externalWindow ? 'Нэвтрэх цонх нээгдсэнгүй. Хөтчийн popup зөвшөөрлийг шалгана уу.' : '');
    setCopyMessage('');
    setVisibleFields({ username: false, password: false });
    if (!enableCredentialCopy) {
      if (provider === 'gmail' && url && !externalWindow) return;
      if (provider === 'gmail' && url && externalWindow) {
        const expectedEmail = accountEmail?.trim();
        if (!expectedEmail) {
          externalWindow.close();
          forgetOpenedWindow(externalWindow);
          setErrorMessage('Таны MOES хаяг бүртгэлд алга байна. Админаас хаягаа шалгуулна уу.');
          return;
        }
        externalWindow.location.replace(googleSignInUrl(url, expectedEmail));
      }
      return;
    }

    setLoading(true);
    try {
      const response = await fetchWithAuth(`${backendBaseUrl}/api/teachers/me/external-logins/${provider}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? 'Нэвтрэх мэдээлэл уншигдсангүй.');
      const loginCredentials = result as LoginCredential;
      setCredentials(loginCredentials);
      if (url && !loginCredentials.username.trim()) {
        throw new Error(`${links.find((link) => link.key === provider)?.label} хаяг бүртгэлд алга байна. Админаас хаягаа шалгуулна уу.`);
      }
      if (provider === 'gmail' && url && externalWindow) {
        const expectedEmail = enableCredentialCopy
          ? loginCredentials.username.trim()
          : accountEmail?.trim();
        if (!expectedEmail) {
          throw new Error('Таны MOES хаяг бүртгэлд алга байна. Админаас хаягаа шалгуулна уу.');
        }
        externalWindow.location.replace(googleSignInUrl(url, expectedEmail));
      }
      if (provider === 'medle' && url && externalWindow) {
        const expectedEmail = loginCredentials.username.trim();
        if (!expectedEmail) {
          throw new Error('Таны Medle хаяг бүртгэлд алга байна. Админаас хаягаа шалгуулна уу.');
        }
        externalWindow.location.replace(microsoftSignInUrl(url, expectedEmail));
      }
      if (url && externalWindow && provider !== 'gmail' && provider !== 'medle') {
        externalWindow.location.replace(url);
      }
    } catch (error) {
      if (externalWindow) {
        externalWindow.close();
        forgetOpenedWindow(externalWindow);
      }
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

  const closeOpenedWindows = () => {
    openedWindows.current.forEach((externalWindow) => {
      if (!externalWindow.closed) externalWindow.close();
    });
    openedWindows.current = [];
    setOpenedWindowCount(0);
  };

  const selectedCredentials = credentials;

  return (
    <div className="xstyle-527b1a1e27">
      {links.filter((link) => enableCredentialCopy || link.url).map((link) => (
        <button
          key={link.key}
          className="xstyle-e8ec85ebba external-login-link" style={{ "backgroundColor": (link.color) }}
          title={link.url
            ? link.key === 'gmail'
              ? 'Бүртгэлтэй MOES хаягаар Google бүртгэлээ сонгох эсвэл нэвтрэх хуудас нээгдэнэ.'
              : link.key === 'medle'
                ? 'Бүртгэлтэй Medle хаягаар Microsoft бүртгэлээ сонгох эсвэл нэвтрэх хуудас нээгдэнэ.'
                : 'Нэвтрэх хуудас нээгдэнэ. Хэрэглэгчийн нэр, нууц үгийг тусад нь хуулж оруулаад өөрөө нэвтэрнэ.'
            : 'MOES хаягийн мэдээллээ хараад хуулна.'}
          onClick={() => void openLogin(link.key, link.url)}
        >
          {link.logo && <Image
            src={link.logo}
            alt=""
            width={24}
            height={24}
            className={`external-login-link-logo${link.key === 'medle' ? ' external-login-link-logo-office' : ''}${link.key === 'nuudel' ? ' external-login-link-logo-nuudel' : ''}`}
          />}
          <span>{link.label}</span>
        </button>
      ))}
      {openedWindowCount > 0 && <button
        type="button"
        className="xstyle-e8ec85ebba"
        onClick={closeOpenedWindows}
        style={{ backgroundColor: '#475569' }}
      >
        Нээгдсэн цонхнуудыг хаах ({openedWindowCount})
      </button>}
      {!enableCredentialCopy && errorMessage && <small role="alert" className="xstyle-e1799de988">{errorMessage}</small>}
      {enableCredentialCopy && selectedProvider && (
        <div className="xstyle-0f5f8bf9a8">
          <strong className="xstyle-143318dac8">Нэвтрэх мэдээлэл · {links.find((link) => link.key === selectedProvider)?.label}</strong>
          {loading ? <small role="status">Нэвтрэх мэдээлэл ачаалж байна...</small> : (
            <>
              <CredentialField
                label="Хэрэглэгчийн нэр"
                value={selectedCredentials?.username ?? ''}
                visible={visibleFields.username}
                onToggleVisibility={() => setVisibleFields((current) => ({ ...current, username: !current.username }))}
                onCopy={() => void copyCredential(selectedCredentials?.username ?? '', 'Хэрэглэгчийн нэр')}
              />
              <CredentialField
                label="Нууц үг"
                value={selectedCredentials?.password ?? ''}
                visible={visibleFields.password}
                onToggleVisibility={() => setVisibleFields((current) => ({ ...current, password: !current.password }))}
                onCopy={() => void copyCredential(selectedCredentials?.password ?? '', 'Нууц үг')}
              />
              {(!selectedCredentials?.username || !selectedCredentials.password) && (
                <small className="xstyle-9115531ad0">Энэ системийн нэвтрэх мэдээлэл бүртгэгдээгүй байна.</small>
              )}
            </>
          )}
          {errorMessage && <small role="alert" className="xstyle-e1799de988">{errorMessage}</small>}
          {copyMessage && <small role="status" className="xstyle-44e9cdc483">{copyMessage}</small>}
        </div>
      )}
    </div>
  );
}

function CredentialField({
  label,
  value,
  visible,
  onToggleVisibility,
  onCopy,
}: {
  label: string;
  value: string;
  visible: boolean;
  onToggleVisibility: () => void;
  onCopy: () => void;
}) {
  const actionStyle = {
    display: 'grid',
    placeItems: 'center',
    width: 36,
    minWidth: 36,
    height: 36,
    padding: 0,
    border: '1px solid #cbd5e1',
    borderRadius: 6,
    background: '#fff',
    color: '#334155',
    cursor: value ? 'pointer' : 'not-allowed',
  } as const;

  return (
    <div style={{ display: 'grid', gap: 4, color: '#475569', fontSize: 12 }}>
      <span>{label}</span>
      <span style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 36px 36px', gap: 6 }}>
        <input
          type={visible ? 'text' : 'password'}
          value={value}
          readOnly
          autoComplete="off"
          aria-label={label}
          style={{
            width: '100%',
            minWidth: 0,
            height: 36,
            padding: '0 10px',
            border: '1px solid #d1d5db',
            background: '#f1f1f1',
            color: '#334155',
          }}
        />
        <button
          type="button"
          disabled={!value}
          onClick={onCopy}
          aria-label={`${label} хуулах`}
          title={`${label} хуулах`}
          style={actionStyle}
        >
          <Copy size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          disabled={!value}
          onClick={onToggleVisibility}
          aria-label={visible ? `${label} нуух` : `${label} харах`}
          title={visible ? 'Нуух' : 'Харах'}
          style={actionStyle}
        >
          {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </button>
      </span>
    </div>
  );
}
