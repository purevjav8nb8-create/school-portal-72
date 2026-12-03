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
  { key: 'fast_data_transfer_gb', label: 'Fast Data Transfer', unit: 'MB', step: '0.01' },
];

const vercelUsageUrl = 'https://vercel.com/portal72/portal72/usage';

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
      fast_data_transfer_gb: String(Number(((usage?.fast_data_transfer_gb ?? 0) * 1000).toFixed(2))),
      fast_origin_transfer_gb: String(usage?.fast_origin_transfer_gb ?? 0),
      cdn_requests: String(usage?.cdn_requests ?? 0),
      isr_reads: String(usage?.isr_reads ?? 0),
    });
    setSaveError('');
  };

  const toggleUsageEditor = () => {
    if (draft) {
      setDraft(null);
      return;
    }

    window.open(vercelUsageUrl, '_blank', 'noopener,noreferrer');
    startEditing();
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
          fast_data_transfer_gb: Number(draft.fast_data_transfer_gb) / 1000,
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
    ]
    : [];

  return (
    <article className="xstyle-4e102b5181">
      <header className="xstyle-e9fb6e42e0">
        <div>
          <h3 className="xstyle-671a90168b">Vercel сарын хэрэглээ</h3>
          <p className="xstyle-45a85668f9">
            {usage
              ? `${usage.month} · ${usage.fast_data_transfer_source === 'vercel_api' ? 'Vercel API-аас татсан' : 'Хадгалсан утга'}`
              : 'Энэ сарын Vercel Usage утгууд.'}
          </p>
        </div>
        <button
          type="button"
          onClick={toggleUsageEditor}
          disabled={loading || saving}
          aria-label={draft ? 'Хаах' : 'Vercel Usage нээж тоо оруулах'}
          title={draft ? 'Хаах' : 'Vercel Usage нээж тоо оруулах'}
          className="vercel-usage-add-button"
        >
          {draft ? '×' : '+'}
        </button>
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
          {saveError && <p role="alert" className="xstyle-a5e9d0746d">{saveError}</p>}
          <button type="submit" disabled={saving} className="xstyle-3d5c00203a" style={{ "background": (saving ? '#94a3b8' : '#15803d'), "cursor": (saving ? 'wait' : 'pointer') }}>
            {saving ? 'Хадгалж байна...' : 'Хадгалах'}
          </button>
        </form>
        : usage && <div className="xstyle-af6c05c70e">
          <div className="vercel-key-card">
            <div className="vercel-key-values">
            {usage.fast_data_transfer_source !== 'unavailable' && quotaMetrics.map((metric) => (
              <div key={metric.name} className="vercel-key-value">
                <MetricProgress metric={{ ...metric, points: [{ date: usage.month, value: metric.total }] }} />
              </div>
            ))}
            <AnalyticsSummary analytics={analytics} loading={analyticsLoading} error={analyticsError} month={usage.month} />
            </div>
          </div>
          {usage.fast_data_transfer_message && (
            <p role="status" className="xstyle-ad58828897">{usage.fast_data_transfer_message}</p>
          )}
          <small className="xstyle-90d3dc3101">
            Fast Data Transfer-ийн ойролцоо хэрэглээ болон үзсэн хуудасны тоог харуулав. Transfer хэрэглээг Vercel Billing API-аас татах бөгөөд олдохгүй бол хадгалсан утгыг ашиглана.
            {usage.fast_data_transfer_source === 'vercel_api' && usage.fast_data_transfer_updated_at
              ? ` Vercel-ээс татсан: ${new Date(usage.fast_data_transfer_updated_at).toLocaleString('mn-MN')}.`
              : usage.fast_data_transfer_source === 'manual' && usage.fast_data_transfer_updated_at
                ? ` Гараар хадгалсан: ${new Date(usage.fast_data_transfer_updated_at).toLocaleString('mn-MN')}.`
                : ' Transfer-ийн API өгөгдөл одоогоор алга.'}
            {analytics?.updated_at ? ` Analytics сүүлд татсан: ${new Date(analytics.updated_at).toLocaleString('mn-MN')}.` : ''}
          </small>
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
  const isConnected = analytics?.status === 'connected';
  const unavailableMessage = loading
    ? 'Ачаалж байна...'
    : error || analytics?.message || 'Analytics мэдээлэл олдсонгүй.';

  return (
    <div className="vercel-key-value">
      <small className="vercel-summary-caption">Web Analytics · {analytics?.month ?? month}</small>
      <div className="vercel-analytics-values">
        <div>
          <span className="vercel-summary-label">Үзсэн хуудас</span>
          <strong className="vercel-summary-value">
            {isConnected && analytics.pageviews !== null
              ? analytics.pageviews.toLocaleString('mn-MN')
              : '—'}
          </strong>
        </div>
        <div>
          <span className="vercel-summary-label">Давтагдаагүй хэрэглэгч</span>
          <strong className="vercel-summary-value">
            {isConnected && analytics.visitors !== null
              ? analytics.visitors.toLocaleString('mn-MN')
              : '—'}
          </strong>
        </div>
      </div>
      {!isConnected && <small className="vercel-summary-message">{unavailableMessage}</small>}
    </div>
  );
}
