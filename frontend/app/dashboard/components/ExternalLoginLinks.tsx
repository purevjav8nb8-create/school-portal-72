'use client';

import Image from 'next/image';
import { useState } from 'react';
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
  const links: LoginLink[] = [
    { key: 'gmail', label: 'Gmail', url: LINKS.gmail, color: '#4055e8', logo: '/external-logos/gmail.png' },
    { key: 'medle', label: 'Medle Office', url: LINKS.medle, color: '#00796f', logo: '/external-logos/medle-office.svg' },
    { key: 'mozaik', label: 'Mozaik', url: LINKS.mozaik, color: '#f4511e', logo: '/external-logos/mozaik.png' },
    { key: 'nuudel', label: 'Их Нүүдэл LMS', url: LINKS.lms, color: '#8218e8', logo: '/external-logos/ih-nuudel.png' },
    { key: 'moes', label: 'MOES хаяг', color: '#1d4ed8' },
  ];

  const openLogin = async (provider: Provider, url?: string) => {
    const gmailPopup = provider === 'gmail' && url ? window.open('about:blank', '_blank') : null;
    if (provider === 'gmail' && url && !gmailPopup) {
      setErrorMessage('Google нэвтрэх цонх нээгдсэнгүй. Popup зөвшөөрлийг шалгана уу.');
      return;
    }
    if (gmailPopup) gmailPopup.opener = null;
    if (provider !== 'gmail' && url) window.open(url, '_blank', 'noopener,noreferrer');
    setSelectedProvider(provider);
    setCredentials(undefined);
    setErrorMessage('');
    setCopyMessage('');
    if (!enableCredentialCopy) {
      if (provider === 'gmail' && url && gmailPopup) {
        const expectedEmail = accountEmail?.trim();
        if (!expectedEmail) {
          gmailPopup.close();
          setErrorMessage('Таны MOES хаяг бүртгэлд алга байна. Админаас хаягаа шалгуулна уу.');
          return;
        }
        gmailPopup.location.replace(googleSignInUrl(url, expectedEmail));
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
      if (provider === 'gmail' && url && gmailPopup) {
        const expectedEmail = enableCredentialCopy
          ? loginCredentials.username.trim()
          : accountEmail?.trim();
        if (!expectedEmail) {
          throw new Error('Таны MOES хаяг бүртгэлд алга байна. Админаас хаягаа шалгуулна уу.');
        }
        gmailPopup.location.replace(googleSignInUrl(url, expectedEmail));
      }
    } catch (error) {
      gmailPopup?.close();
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
    <div className="xstyle-527b1a1e27">
      {links.filter((link) => enableCredentialCopy || link.url).map((link) => (
        <button
          key={link.key}
          className="xstyle-e8ec85ebba external-login-link" style={{ "backgroundColor": (link.color) }}
          title={link.url
            ? link.key === 'gmail'
              ? 'Бүртгэлтэй MOES хаягаар Google бүртгэлээ сонгох эсвэл нэвтрэх хуудас нээгдэнэ.'
              : 'Нэвтрэх хуудас нээгдэнэ. Хэрэглэгчийн нэр, нууц үгийг тусад нь хуулж оруулаад өөрөө нэвтэрнэ.'
            : 'MOES хаягийн мэдээллээ хараад хуулна.'}
          onClick={() => void openLogin(link.key, link.url)}
        >
          {link.logo && <Image
            src={link.logo}
            alt=""
            width={26}
            height={26}
            className={`external-login-link-logo${link.key === 'medle' ? ' external-login-link-logo-office' : ''}${link.key === 'nuudel' ? ' external-login-link-logo-nuudel' : ''}`}
          />}
          <span>{link.label}</span>
        </button>
      ))}
      {enableCredentialCopy && selectedProvider && (
        <div className="xstyle-0f5f8bf9a8">
          <strong className="xstyle-143318dac8">Нэвтрэх мэдээлэл · {links.find((link) => link.key === selectedProvider)?.label}</strong>
          {loading ? <small role="status">Нэвтрэх мэдээлэл ачаалж байна...</small> : (
            <>
              <button
                type="button"
                disabled={!selectedCredentials?.username}
                className={["xstyle-e8ec85ebba", "xstyle-6055d98f73"].filter(Boolean).join(' ')}
                onClick={() => selectedCredentials && void copyCredential(selectedCredentials.username, 'Хэрэглэгчийн нэр')}
              >
                Хэрэглэгчийн нэр хуулах
              </button>
              <button
                type="button"
                disabled={!selectedCredentials?.password}
                className={["xstyle-e8ec85ebba", "xstyle-6055d98f73"].filter(Boolean).join(' ')}
                onClick={() => selectedCredentials && void copyCredential(selectedCredentials.password, 'Нууц үг')}
              >
                Нууц үг хуулах
              </button>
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
