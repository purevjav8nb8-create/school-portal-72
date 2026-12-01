'use client';

import { useState } from 'react';
import { backendBaseUrl, fetchWithAuth } from '../../../../lib/backendApi';
import MetricProgress from './MetricProgress';
import { VercelMonthlyUsage, VercelMonthlyUsageDraft, VercelWebAnalytics } from './types';

const monthlyUsageFields: Array<{
  key: keyof VercelMonthlyUsageDraft;
  label: string;
  unit: string;
  step: string;
}> = [
  { key: 'fast_data_transfer_gb', label: 'Fast Data Transfer', unit: 'GB', step: '0.00000001' },
  { key: 'fast_origin_transfer_gb', label: 'Fast Origin Transfer', unit: 'GB', step: '0.00000001' },
  { key: 'cdn_requests', label: 'CDN Requests', unit: 'хүсэлт', step: '1' },
  { key: 'isr_reads', label: 'ISR Reads', unit: '8 KB-н нэгж', step: '1' },
];

interface Props {
  usage: VercelMonthlyUsage | null;
  analytics: VercelWebAnalytics | null;
  loading: boolean;
  analyticsLoading: boolean;
  error: string;
  analyticsError: string;
  onSaved: (usage: VercelMonthlyUsage) => void;
}

export default function VercelMonthlyUsageCard({
  usage,
  analytics,
  loading,
  analyticsLoading,
  error,
  analyticsError,
  onSaved,
}: Props) {
  const [draft, setDraft] = useState<VercelMonthlyUsageDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const startEditing = () => {
    setDraft({
      fast_data_transfer_gb: String(usage?.fast_data_transfer_gb ?? 0),
      fast_origin_transfer_gb: String(usage?.fast_origin_transfer_gb ?? 0),
      cdn_requests: String(usage?.cdn_requests ?? 0),
      isr_reads: String(usage?.isr_reads ?? 0),
    });
    setSaveError('');
  };

  const saveUsage = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);
    setSaveError('');
    try {
      const response = await fetchWithAuth(`${backendBaseUrl}/api/teachers/admin/data-usage/vercel-monthly`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fast_data_transfer_gb: Number(draft.fast_data_transfer_gb),
          fast_origin_transfer_gb: Number(draft.fast_origin_transfer_gb),
          cdn_requests: Number(draft.cdn_requests),
          isr_reads: Number(draft.isr_reads),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? 'Vercel сарын хэрэглээг хадгалж чадсангүй.');
      onSaved(result);
      setDraft(null);
    } catch (saveErrorValue) {
      setSaveError(saveErrorValue instanceof Error ? saveErrorValue.message : 'Vercel сарын хэрэглээг хадгалж чадсангүй.');
    } finally {
      setSaving(false);
    }
  };

  const quotaMetrics = usage
    ? [
      { name: 'Fast Data Transfer', unit: 'GB', total: usage.fast_data_transfer_gb, limit: 100 },
      { name: 'Fast Origin Transfer', unit: 'GB', total: usage.fast_origin_transfer_gb, limit: 10 },
      { name: 'CDN Requests', unit: 'хүсэлт', total: usage.cdn_requests, limit: 1_000_000 },
    ]
    : [];

  return (
    <article className="xstyle-4e102b5181">
      <header className="xstyle-e9fb6e42e0">
        <div>
          <h3 className="xstyle-671a90168b">Vercel сарын хэрэглээ</h3>
          <p className="xstyle-45a85668f9">
            {usage ? `${usage.month} · Хадгалсан утгууд автоматаар харагдана.` : 'Энэ сарын Vercel Usage утгууд.'}
          </p>
        </div>
        <div className="xstyle-dc55c765f2">
          <a
            href="https://vercel.com/portal72/portal72/usage"
            target="_blank"
            rel="noopener noreferrer"
            className="xstyle-54d789181f"
          >
            Vercel Usage нээх
          </a>
          <button type="button" onClick={draft ? () => setDraft(null) : startEditing} disabled={loading || saving} className="xstyle-5b83179f01" style={{ "cursor": (loading || saving ? 'wait' : 'pointer') }}>
            {draft ? 'Болих' : 'Тоонууд оруулах'}
          </button>
        </div>
      </header>
      {error && <p role="alert" className="xstyle-ad58828897">{error}</p>}
      {!usage && loading && <p className="xstyle-d60a6c4912">Сарын хэрэглээг ачаалж байна...</p>}
      {draft
        ? <form onSubmit={saveUsage} className="xstyle-7e1b025c59">
          {monthlyUsageFields.map((field) => (
            <label key={field.key} className="xstyle-27bd6fa3d2">
              {field.label} ({field.unit})
              <input
                type="number"
                min="0"
                step={field.step}
                required
                value={draft[field.key]}
                onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })}
                className="xstyle-53c960735c"
              />
            </label>
          ))}
          <p className="xstyle-85393da348">
            ISR Reads нь 8 KB-ийн уншилтын нэгжээр хэмжигддэг бөгөөд Hobby-д тогтсон сарын квотгүй тул хувийн зураас харуулахгүй.
          </p>
          {saveError && <p role="alert" className="xstyle-a5e9d0746d">{saveError}</p>}
          <button type="submit" disabled={saving} className="xstyle-3d5c00203a" style={{ "background": (saving ? '#94a3b8' : '#15803d'), "cursor": (saving ? 'wait' : 'pointer') }}>
            {saving ? 'Хадгалж байна...' : 'Хадгалах'}
          </button>
        </form>
        : usage && <div className="xstyle-af6c05c70e">
          {quotaMetrics.map((metric) => (
            <MetricProgress key={metric.name} metric={{ ...metric, points: [{ date: usage.month, value: metric.total }] }} />
          ))}
          <div className="xstyle-40348ab8c4">
            <strong className="xstyle-91869e1461">ISR Reads (8 KB-н нэгж)</strong>
            <span className="xstyle-54fd62789a">{usage.isr_reads.toLocaleString('mn-MN')}</span>
          </div>
          <small className="xstyle-90d3dc3101">
            Дараагийн календарь сарын эхэнд хэрэглээ автоматаар 0-оос эхэлнэ.
            {usage.updated_at ? ` Сүүлд хадгалсан: ${new Date(usage.updated_at).toLocaleString('mn-MN')}.` : ' Одоогоор утга оруулаагүй.'}
          </small>
          <AnalyticsSummary analytics={analytics} loading={analyticsLoading} error={analyticsError} month={usage.month} />
        </div>}
    </article>
  );
}

function AnalyticsSummary({
  analytics,
  loading,
  error,
  month,
}: {
  analytics: VercelWebAnalytics | null;
  loading: boolean;
  error: string;
  month: string;
}) {
  return (
    <div className="xstyle-f7a08891a4">
      <div className="xstyle-40348ab8c4">
        <strong className="xstyle-91869e1461">Vercel Web Analytics · {analytics?.month ?? month}</strong>
        {analytics?.status === 'connected' && <span className="xstyle-51c0e2453e">Шууд холбогдсон</span>}
      </div>
      <p className="xstyle-7a60199922">
        Хуудасны бодит үзэлт ба давтагдаагүй хэрэглэгчийг Vercel API-аас авна. Энэ нь transfer/CDN/ISR usage биш.
      </p>
      {loading
        ? <small className="xstyle-9115531ad0">Analytics мэдээлэл ачаалж байна...</small>
        : error
          ? <p role="alert" className="xstyle-0057755c2c">{error}</p>
          : analytics?.status === 'connected'
            ? <div className="xstyle-ad9b0713ff">
              <div><small className="xstyle-9115531ad0">Хуудас үзэлт</small><div className="xstyle-80fb5c3a2f">{analytics.pageviews?.toLocaleString('mn-MN')}</div></div>
              <div><small className="xstyle-9115531ad0">Давтагдаагүй хэрэглэгч</small><div className="xstyle-80fb5c3a2f">{analytics.visitors?.toLocaleString('mn-MN')}</div></div>
            </div>
            : <p role={analytics?.status === 'error' ? 'alert' : 'status'} className="xstyle-7f2f75dd15" style={{ "color": (analytics?.status === 'error' ? '#b91c1c' : '#64748b') }}>
              {analytics?.message ?? 'Vercel Web Analytics тохиргоо хүлээгдэж байна.'}
            </p>}
      {analytics?.updated_at && <small className="xstyle-154d1fea69">API-аас сүүлд авсан: {new Date(analytics.updated_at).toLocaleString('mn-MN')}</small>}
    </div>
  );
}
