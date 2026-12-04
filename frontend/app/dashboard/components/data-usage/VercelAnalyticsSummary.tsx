import type { VercelWebAnalytics } from './types';

interface Props {
  analytics: VercelWebAnalytics | null;
  loading: boolean;
  error: string;
  month: string;
}

export default function VercelAnalyticsSummary({ analytics, loading, error, month }: Props) {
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
