'use client';

import { PenLine } from 'lucide-react';
import ApprovalAssetsDialog from './ApprovalAssetsDialog';
import EvaluationSummary from './EvaluationSummary';
import PlanReviewList from './PlanReviewList';
import { GradeBand } from './adminReviewTypes';
import useAdminReviewPanel from './useAdminReviewPanel';

interface Props {
  summaryOnly?: boolean;
  isPrimaryAdmin?: boolean;
  selectedBand: GradeBand;
  setSelectedBand: (band: GradeBand) => void;
  selectedSubject: string;
  setSelectedSubject: (subject: string) => void;
  unreadNotificationKeys?: ReadonlySet<string>;
  onPlanViewed?: (userId: string, submittedAt: string) => void;
  onEvaluationViewed?: (ids: string[]) => void;
}

export default function AdminReviewPanel({
  summaryOnly = false,
  isPrimaryAdmin = false,
  selectedBand,
  setSelectedBand,
  selectedSubject,
  setSelectedSubject,
  unreadNotificationKeys = new Set(),
  onPlanViewed,
  onEvaluationViewed,
}: Props) {
  const {
    records, loading, errorMessage, approvalAssets, approvalAssetsDraft, setApprovalAssetsDraft,
    managerApprovalAssets, approvalAssetsOpen, setApprovalAssetsOpen, savingApprovalAssets,
    reviewingPlan, saveApprovalAssets, reviewPlan, deletePlan, returnPlan, submittedRecords,
  } = useAdminReviewPanel({ summaryOnly, isPrimaryAdmin });

  if (loading) return <p>Материал ачаалж байна...</p>;

  return (
    <section>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <h2 style={{ marginTop: 0 }}>{summaryOnly ? 'Үнэлгээний нэгтгэл' : 'Багшийн материал хянах'}</h2>
        {!summaryOnly && <button type="button" aria-label="Гарын үсэг, тамганы тохиргоо" title="Гарын үсэг, тамганы тохиргоо" onClick={() => { setApprovalAssetsDraft(approvalAssets); setApprovalAssetsOpen(true); }} style={{ display: 'grid', placeItems: 'center', width: 36, height: 36, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff', color: '#1d4ed8', cursor: 'pointer' }}>
          <PenLine size={18} />
        </button>}
      </header>
      {errorMessage && <p role="alert" style={{ color: '#b91c1c' }}>{errorMessage}</p>}
      {!summaryOnly && <ApprovalAssetsDialog
        open={approvalAssetsOpen}
        assets={approvalAssetsDraft}
        saving={savingApprovalAssets}
        onChange={(assets) => setApprovalAssetsDraft({ ...assets, composite_url: '' })}
        onClose={() => setApprovalAssetsOpen(false)}
        onSave={() => void saveApprovalAssets()}
      />}
      {!summaryOnly && managerApprovalAssets.length > 0 && <details style={{ margin: '0 0 16px', padding: '10px 12px', border: '1px solid #dbeafe', borderRadius: 10, background: '#f8fbff' }}>
        <summary style={{ color: '#1e40af', fontWeight: 700, cursor: 'pointer' }}>
          Менежерүүдийн нэгтгэсэн гарын үсэг, тамга ({managerApprovalAssets.length})
        </summary>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginTop: 12 }}>
          {managerApprovalAssets.map((manager) => (
            <figure key={manager.user_id} style={{ margin: 0, display: 'grid', alignContent: 'start', justifyItems: 'center', gap: 6, padding: 10, border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff' }}>
              <figcaption style={{ textAlign: 'center', fontSize: 12, fontWeight: 700, color: '#334155' }}>
                {manager.name || manager.email}
                <small style={{ display: 'block', fontWeight: 400 }}>{manager.email}</small>
              </figcaption>
              {manager.composite_url
                ? <img src={manager.composite_url} alt={`${manager.name || manager.email} гарын үсэг, тамганы нийлмэл зураг`} style={{ width: '100%', maxWidth: 240, height: 140, objectFit: 'contain', background: '#fff' }} />
                : <p style={{ margin: 0, color: '#64748b', fontSize: 12 }}>Одоогоор зураг хадгалаагүй.</p>}
            </figure>
          ))}
        </div>
      </details>}
      {summaryOnly && <EvaluationSummary
        records={records}
        selectedBand={selectedBand}
        setSelectedBand={setSelectedBand}
        selectedSubject={selectedSubject}
        setSelectedSubject={setSelectedSubject}
        unreadNotificationKeys={unreadNotificationKeys}
        onEvaluationViewed={onEvaluationViewed}
      />}
      {!summaryOnly && <PlanReviewList
        records={submittedRecords}
        reviewingPlan={reviewingPlan}
        unreadNotificationKeys={unreadNotificationKeys}
        onPlanViewed={onPlanViewed}
        onReview={(userId, approved) => void reviewPlan(userId, approved)}
        onReturn={(userId) => void returnPlan(userId)}
        onDelete={(userId) => void deletePlan(userId)}
      />}
    </section>
  );
}
