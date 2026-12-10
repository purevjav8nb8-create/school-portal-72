'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { requestAdminJson } from './adminTeacherToolsApi';
import FloatingComposer from './records/FloatingComposer';

type Settings = { configured: boolean; consented: boolean; ai_enabled: boolean };

export default function ManagerGeminiSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    requestAdminJson('/api/teachers/review/gemini-settings')
      .then((result) => { if (active) setSettings(result as Settings); })
      .catch((error) => { if (active) setMessage(error instanceof Error ? error.message : 'Gemini тохиргоо уншигдсангүй.'); });
    return () => { active = false; };
  }, []);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const result = await requestAdminJson('/api/teachers/review/gemini-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: apiKey, unpaid_terms_acknowledged: acknowledged }),
      });
      setSettings((current) => ({ ...(current ?? { ai_enabled: false }), ...(result as Omit<Settings, 'ai_enabled'>) }));
      setApiKey('');
      setMessage('Gemini түлхүүр шифрлэгдэн хадгалагдлаа. Түлхүүрийг дахин харуулахгүй.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gemini түлхүүр хадгалагдсангүй.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setMessage('');
    try {
      const result = await requestAdminJson('/api/teachers/review/gemini-settings', { method: 'DELETE' });
      setSettings((current) => ({ ...(current ?? { ai_enabled: false }), ...(result as Omit<Settings, 'ai_enabled'>) }));
      setMessage('Gemini түлхүүр устгагдлаа.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gemini түлхүүр устгагдсангүй.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <a
        href="/gemini_api_key_guide.txt"
        download="Gemini_API_key_авах_шинэ_заавар.txt"
        className="xstyle-15d0092c01"
        aria-label="Gemini API түлхүүр авах заавар татах"
      >
        <Download size={16} aria-hidden="true" /> Заавар татах
      </a>
      <FloatingComposer
        title="Gemini AI тохиргоо"
        label="Gemini AI тохиргоо"
        trigger={
          <button
            type="button"
            aria-label="Gemini API түлхүүр оруулах"
            title="Gemini API тохиргоо"
            style={{
              width: 44,
              height: 44,
              border: 0,
              borderRadius: 9,
              background: '#0f766e',
              color: '#fff',
              fontSize: 24,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 3px 8px rgba(15, 118, 110, 0.25)',
            }}
          >
            +
          </button>
        }
      >
        {() => (
          <div className="xstyle-527b1a1e27">
            {settings && <p role="status">{settings.configured ? 'Түлхүүр тохируулсан' : 'Түлхүүр тохируулаагүй'}</p>}
            {settings && !settings.ai_enabled && <p role="status">AI үнэлгээ системийн тохиргоогоор одоогоор идэвхгүй байна.</p>}
            <p>Өөрийн MOES хаягаар Google AI Studio-д үүсгэсэн Gemini API key-г оруулна. API key-г шифрлэж хадгална, дахин харуулахгүй.</p>
            <p><strong>Нууцлал:</strong> Үнэгүй API үйлчилгээний өгөгдөл Google-ийн бүтээгдэхүүнийг сайжруулахад ашиглагдаж, хүний хяналтад орох боломжтой. Текстээс и-мэйл, утас, регистр, холбоосыг автоматаар халхлах боловч хүний нэр, сургууль зэрэг бүх мэдээллийг таньж халхлах баталгаа байхгүй. Хувийн болон нууц мэдээлэлтэй материал илгээхгүй; AI дүгнэлтийг хүн заавал хянана.</p>
            <form onSubmit={save} className="xstyle-527b1a1e27">
              <label className="xstyle-16fc38910f">
                Gemini API key
                <input
                  type="password"
                  autoComplete="new-password"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  required
                  minLength={16}
                  maxLength={512}
                />
              </label>
              <label className="xstyle-16fc38910f">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(event) => setAcknowledged(event.target.checked)}
                  required
                />
                Үнэгүй Gemini API-н өгөгдөл ашиглах нөхцөл болон дээрх нууцлалын анхааруулгыг ойлгож зөвшөөрөв.
              </label>
              <button type="submit" disabled={busy || !settings} className="xstyle-15d0092c01">
                {busy ? 'Хадгалж байна...' : 'Түлхүүр хадгалах'}
              </button>
            </form>
            {settings?.configured && <button type="button" disabled={busy} onClick={() => void remove()} className="xstyle-15d0092c01">Түлхүүр устгах</button>}
            {message && <p role="status">{message}</p>}
          </div>
        )}
      </FloatingComposer>
    </div>
  );
}
