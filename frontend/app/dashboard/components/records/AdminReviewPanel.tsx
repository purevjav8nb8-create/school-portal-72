'use client';

import { PenLine } from 'lucide-react';
import ApprovalAssetsDialog from './ApprovalAssetsDialog';
import EvaluationSummary from './EvaluationSummary';
import ManagerGeminiSettings from '../ManagerGeminiSettings';
import PlanReviewList from './PlanReviewList';
import { GradeBand } from './adminReviewTypes';
import useAdminReviewPanel from './useAdminReviewPanel';

interface Props {
  summaryOnly?: boolean;
  isPrimaryAdmin?: boolean;
  isManager?: boolean;
  allowDelete?: boolean;
  selectedBand: GradeBand;
  allowedEvaluationBands?: GradeBand[];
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
  isManager = false,
  allowDelete = false,
  selectedBand,
  allowedEvaluationBands,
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
    reviewingPlan, geminiCheckingPlan, saveApprovalAssets, reviewPlan, deletePlan, returnPlan, recheckPlanWithGemini, submittedRecords,
  } = useAdminReviewPanel({ summaryOnly, isPrimaryAdmin });

  if (loading) return <p>Материал ачаалж байна...</p>;

  return (
    <section>
      <header className="xstyle-60a8e58e9b">
        <h2 className="xstyle-0a3bd04ed3">{summaryOnly ? 'Үнэлгээний нэгтгэл' : 'Багшийн хөтөлбөр, төлөвлөгөө'}</h2>
        {!summaryOnly && isManager && <ManagerGeminiSettings />}
        {!summaryOnly && <button type="button" aria-label="Гарын үсэг, тамганы тохиргоо" title="Гарын үсэг, тамганы тохиргоо" onClick={() => { setApprovalAssetsDraft(approvalAssets); setApprovalAssetsOpen(true); }} className="xstyle-6ef8605183">
          <PenLine size={18} />
        </button>}
      </header>
      {errorMessage && <p role="alert" className="xstyle-e1799de988">{errorMessage}</p>}
      {!summaryOnly && <ApprovalAssetsDialog
        open={approvalAssetsOpen}
        assets={approvalAssetsDraft}
        saving={savingApprovalAssets}
        onChange={(assets) => setApprovalAssetsDraft({ ...assets, composite_url: '' })}
        onClose={() => setApprovalAssetsOpen(false)}
        onSave={() => void saveApprovalAssets()}
      />}
      {!summaryOnly && managerApprovalAssets.length > 0 && <details className="xstyle-eb331cd519">
        <summary className="xstyle-7cc3d9d9f3">
          Менежерүүдийн нэгтгэсэн гарын үсэг, тамга ({managerApprovalAssets.length})
        </summary>
        <div className="xstyle-17a3af4dad">
          {managerApprovalAssets.map((manager) => (
            <figure key={manager.user_id} className="xstyle-9910eafddf">
              <figcaption className="xstyle-6a76dea96d">
                {manager.name || manager.email}
                <small className="xstyle-8fbc2954fc">{manager.email}</small>
              </figcaption>
              {manager.composite_url
                ? <img src={manager.composite_url} alt={`${manager.name || manager.email} гарын үсэг, тамганы нийлмэл зураг`} className="xstyle-8755eb6d98" />
                : <p className="xstyle-8514984fc2">Одоогоор зураг хадгалаагүй.</p>}
            </figure>
          ))}
        </div>
      </details>}
      {summaryOnly && <EvaluationSummary
        records={records}
        selectedBand={selectedBand}
        allowedBands={allowedEvaluationBands}
        setSelectedBand={setSelectedBand}
        selectedSubject={selectedSubject}
        setSelectedSubject={setSelectedSubject}
        unreadNotificationKeys={unreadNotificationKeys}
        onEvaluationViewed={onEvaluationViewed}
      />}
      {!summaryOnly && <PlanReviewList
        records={submittedRecords}
        reviewingPlan={reviewingPlan}
        geminiCheckingPlan={geminiCheckingPlan}
        unreadNotificationKeys={unreadNotificationKeys}
        onPlanViewed={onPlanViewed}
        onReview={(userId, planId, approved) => void reviewPlan(userId, planId, approved)}
        onReturn={(userId, planId, reason) => returnPlan(userId, planId, reason)}
        onGeminiReview={(userId, planId) => void recheckPlanWithGemini(userId, planId)}
        onDelete={(userId, planId) => void deletePlan(userId, planId)}
        allowDelete={allowDelete}
      />}
    </section>
  );
}
