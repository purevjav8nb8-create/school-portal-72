'use client';

import { useEffect, useState } from 'react';
import { backendBaseUrl, fetchWithAuth } from '../../../lib/backendApi';
import MetricProgress from './data-usage/MetricProgress';
import VercelMonthlyUsageCard from './data-usage/VercelMonthlyUsageCard';
import { UsageProvider, VercelMonthlyUsage, VercelWebAnalytics } from './data-usage/types';

const statusLabels: Record<UsageProvider['status'], string> = {
  connected: 'Холбогдсон',
  not_configured: 'Тохируулаагүй',
  no_data: 'Өгөгдөл олдсонгүй',
  error: 'Холболтын алдаа',
};

const statusColors: Record<UsageProvider['status'], string> = {
  connected: '#15803d',
  not_configured: '#a16207',
  no_data: '#64748b',
  error: '#b91c1c',
};

const primaryMetricsByProvider: Record<string, readonly string[]> = {
  cloudinary: ['Сарын кредит', 'Хадгалалт'],
  supabase: ['Өгөгдлийн сан', 'File Storage'],
  render: ['Сарын траффик'],
};

export default function DataUsagePanel() {
  const [providers, setProviders] = useState<UsageProvider[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [monthlyUsage, setMonthlyUsage] = useState<VercelMonthlyUsage | null>(null);
  const [monthlyLoading, setMonthlyLoading] = useState(false);
  const [monthlyError, setMonthlyError] = useState('');
  const [vercelAnalytics, setVercelAnalytics] = useState<VercelWebAnalytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');

  const loadUsage = async () => {
    setLoading(true);
    setError('');
    setMonthlyLoading(true);
    setMonthlyError('');
    setAnalyticsLoading(true);
    setAnalyticsError('');
    const results = await Promise.allSettled([
      fetchWithAuth(`${backendBaseUrl}/api/teachers/admin/data-usage`).then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail ?? 'Data ашиглалтын мэдээлэл ачаалж чадсангүй.');
        setProviders(result.providers ?? []);
      }),
      fetchWithAuth(`${backendBaseUrl}/api/teachers/admin/data-usage/vercel-monthly`).then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail ?? 'Vercel сарын хэрэглээ ачаалж чадсангүй.');
        setMonthlyUsage(result);
      }),
      fetchWithAuth(`${backendBaseUrl}/api/teachers/admin/data-usage/vercel-analytics`).then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail ?? 'Vercel Analytics мэдээлэл ачаалж чадсангүй.');
        setVercelAnalytics(result);
      }),
    ]);

    const errorMessage = (reason: unknown, fallback: string) =>
      reason instanceof Error ? reason.message : fallback;
    if (results[0].status === 'rejected') setError(errorMessage(results[0].reason, 'Data ашиглалтын мэдээлэл ачаалж чадсангүй.'));
    if (results[1].status === 'rejected') setMonthlyError(errorMessage(results[1].reason, 'Vercel сарын хэрэглээ ачаалж чадсангүй.'));
    if (results[2].status === 'rejected') setAnalyticsError(errorMessage(results[2].reason, 'Vercel Analytics мэдээлэл ачаалж чадсангүй.'));
    setUpdatedAt(new Date().toLocaleString('mn-MN'));
    setLoading(false);
    setMonthlyLoading(false);
    setAnalyticsLoading(false);
  };

  useEffect(() => {
    void loadUsage();
  }, []);

  return (
    <section className="xstyle-564c62e75b">
      <header className="xstyle-448c78b33d">
        <div>
          <h2 className="xstyle-59cf568133">Data ашиглалт</h2>
          <p className="xstyle-45a85668f9">Үйлчилгээ бүрийн үндсэн хэрэглээ болон Vercel сарын квотыг харуулна.</p>
        </div>
        <button type="button" onClick={() => void loadUsage()} disabled={loading} className="xstyle-f5a11000aa" style={{ "background": (loading ? '#94a3b8' : 'var(--school-primary)'), "cursor": (loading ? 'wait' : 'pointer') }}>
          {loading ? 'Шинэчилж байна...' : 'Шинэчлэх'}
        </button>
      </header>
      {updatedAt && <small className="xstyle-9115531ad0">Сүүлд шинэчилсэн: {updatedAt}</small>}
      {error && <p role="alert" className="xstyle-c38bf8b3de">{error}</p>}
      {loading && providers.length === 0 && <p className="xstyle-9115531ad0">Хэрэглээний мэдээлэл ачаалж байна...</p>}
      <div className="xstyle-05bcd094c3">
        {providers.map((provider) => {
          const primaryNames = primaryMetricsByProvider[provider.id];
          const metrics = primaryNames
            ? provider.metrics.filter((metric) => primaryNames.includes(metric.name))
            : provider.metrics;
          return (
            <article key={provider.id} className="xstyle-54a4e1bcb5">
              <header className="xstyle-3b91670c7e">
                <h3 className="xstyle-671a90168b">{provider.name}</h3>
                <span className="xstyle-7ed5afb42b" style={{ "color": (statusColors[provider.status]) }}>{statusLabels[provider.status]}</span>
              </header>
              {provider.message && <p className="xstyle-c2694d0f3a" style={{ "color": (provider.status === 'error' ? '#b91c1c' : '#64748b') }}>{provider.message}</p>}
              {metrics.length > 0
                ? <div className="xstyle-564c62e75b">{metrics.map((metric) => <MetricProgress key={`${provider.id}-${metric.name}`} metric={metric} />)}</div>
                : !provider.message && <p className="xstyle-6b3858c142">Одоогоор харуулах хэмжүүр алга.</p>}
            </article>
          );
        })}
        <VercelMonthlyUsageCard
          usage={monthlyUsage}
          analytics={vercelAnalytics}
          loading={monthlyLoading}
          analyticsLoading={analyticsLoading}
          error={monthlyError}
          analyticsError={analyticsError}
          onSaved={setMonthlyUsage}
        />
      </div>
    </section>
  );
}
