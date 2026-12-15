'use client';

import { useEffect, useRef, useState } from 'react';
import { uploadCloudinaryFile } from '../../../../components/LosslessCloudinaryUpload';
import { isValidEvaluationRecord } from '../../hooks/notificationData';
import { adminReviewFetch, adminReviewRequest, adminReviewResponseError, invalidateAdminReviewCache } from './adminReviewApi';
import { AdminProgramPlan, ApprovalAssets, getProgramPlanDocuments, GradeBand, ManagerApprovalAsset, SubmittedPlanRecord, TeacherRecords } from './adminReviewTypes';
import { DASHBOARD_DATA_CHANGED_EVENT } from '../../../../lib/dashboardDataCache';

interface Options {
  summaryOnly: boolean;
  isPrimaryAdmin: boolean;
}

export default function useAdminReviewPanel({ summaryOnly, isPrimaryAdmin }: Options) {
  const [records, setRecords] = useState<TeacherRecords[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [approvalAssets, setApprovalAssets] = useState<ApprovalAssets>({ signature_url: '', stamp_url: '', composite_url: '' });
  const [approvalAssetsDraft, setApprovalAssetsDraft] = useState(approvalAssets);
  const [managerApprovalAssets, setManagerApprovalAssets] = useState<ManagerApprovalAsset[]>([]);
  const [approvalAssetsOpen, setApprovalAssetsOpen] = useState(false);
  const [savingApprovalAssets, setSavingApprovalAssets] = useState(false);
  const [reviewingPlan, setReviewingPlan] = useState('');
  const [geminiCheckingPlan, setGeminiCheckingPlan] = useState('');
  const pendingReviewRefreshes = useRef(0);

  const loadRecords = async (showLoading = true, forceRefresh = false) => {
    if (showLoading) setLoading(true);
    try {
      const result = await adminReviewRequest<TeacherRecords[]>(
        `/api/teachers/review${summaryOnly ? '?view=evaluations' : '?view=plans'}`,
        'GET',
        undefined,
        forceRefresh ? { cache: 'no-store' } : undefined,
      );
      setRecords(Array.isArray(result) ? result.map((record) => ({
        ...record,
        program_plans: Array.isArray(record.program_plans)
          ? record.program_plans
          : record.program_plan ? [record.program_plan] : [],
        evaluations: Array.isArray(record.evaluations) ? record.evaluations.filter(isValidEvaluationRecord) : [],
        awards: Array.isArray(record.awards) ? record.awards : [],
        professional_degrees: Array.isArray(record.professional_degrees) ? record.professional_degrees : [],
      })) : []);
      setErrorMessage('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Материал уншигдсангүй.');
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const loadApprovalAssets = async () => {
    try {
      const assets = await adminReviewRequest<ApprovalAssets>('/api/teachers/review/program-plan/approval-assets');
      setApprovalAssets(assets);
      setApprovalAssetsDraft(assets);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Гарын үсэг, тамганы тохиргоо уншигдсангүй.');
    }
  };

  const loadManagerApprovalAssets = async () => {
    if (!isPrimaryAdmin) return;
    try {
      const assets = await adminReviewRequest<ManagerApprovalAsset[]>('/api/teachers/review/program-plan/approval-assets/managers');
      setManagerApprovalAssets(assets);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Менежерүүдийн гарын үсэг, тамганы зураг уншигдсангүй.');
    }
  };

  useEffect(() => {
    void loadRecords();
    if (!summaryOnly) {
      void loadApprovalAssets();
      void loadManagerApprovalAssets();
    }
    const refreshAfterChange = () => {
      invalidateAdminReviewCache();
      void loadRecords(false);
    };
    window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, refreshAfterChange);
    return () => window.removeEventListener(DASHBOARD_DATA_CHANGED_EVENT, refreshAfterChange);
  }, []);

  const hasPendingAiReview = records.some((record) =>
    (record.program_plans ?? []).some((plan) => plan.gemini_review?.status === 'pending'),
  );
  useEffect(() => {
    if (summaryOnly || !hasPendingAiReview) {
      pendingReviewRefreshes.current = 0;
      return;
    }
    if (pendingReviewRefreshes.current >= 12) return;
    const timer = window.setTimeout(() => {
      pendingReviewRefreshes.current += 1;
      invalidateAdminReviewCache();
      void loadRecords(false, true);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [hasPendingAiReview, records, summaryOnly]);

  const saveApprovalAssets = async () => {
    if (!approvalAssetsDraft.signature_url || !approvalAssetsDraft.stamp_url) {
      setErrorMessage('Гарын үсэг, тамганы зургийг хоёуланг нь оруулна уу.');
      return;
    }
    setSavingApprovalAssets(true);
    try {
      const compositeResponse = await adminReviewFetch('/api/teachers/review/program-plan/approval-assets/composite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signature_url: approvalAssetsDraft.signature_url,
          stamp_url: approvalAssetsDraft.stamp_url,
        }),
      });
      if (!compositeResponse.ok) throw await adminReviewResponseError(compositeResponse, 'Тунгалаг гарын үсэг, тамганы зураг үүсгэсэнгүй.');
      const compositeFile = new File([await compositeResponse.blob()], 'approval-signature-stamp.png', { type: 'image/png' });
      const compositeUrl = (await uploadCloudinaryFile(compositeFile, ['png'], { preserveQuality: true })).url;
      const saved = await adminReviewRequest<ApprovalAssets>('/api/teachers/review/program-plan/approval-assets', 'PUT', {
        ...approvalAssetsDraft,
        composite_url: compositeUrl,
      });
      setApprovalAssets(saved);
      setApprovalAssetsDraft(saved);
      setErrorMessage('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Гарын үсэг, тамга хадгалагдсангүй.');
    } finally {
      setSavingApprovalAssets(false);
    }
  };

  const reviewPlan = async (userId: string, planId: string, approved: boolean) => {
    const plan = records.flatMap((record) => record.program_plans ?? [])
      .find((item) => item.id === planId);
    if (!plan) {
      setErrorMessage('Хөтөлбөр, төлөвлөгөө олдсонгүй.');
      return;
    }
    const planDocuments = getProgramPlanDocuments(plan);
    const isPdf = planDocuments.length > 0
      && planDocuments.every((document) => document.documentName.toLowerCase().endsWith('.pdf'));
    if (approved && isPdf && (!approvalAssets.signature_url || !approvalAssets.stamp_url || !approvalAssets.composite_url)) {
      setErrorMessage('PDF батлахын өмнө гарын үсэг, тамгаа оруулаад “Хадгалах” товчийг дарна уу.');
      return;
    }
    setReviewingPlan(`${userId}:${planId}`);
    try {
      const signedDocumentUrls: string[] = [];
      if (approved && isPdf) {
        for (const [documentIndex, document] of planDocuments.entries()) {
          const response = await adminReviewFetch(
            `/api/teachers/review/${userId}/program-plans/${planId}/approved-pdf?document_index=${documentIndex}`,
            { method: 'POST' },
          );
          if (!response.ok) throw await adminReviewResponseError(response, 'PDF-д гарын үсэг, тамга нэгтгэсэнгүй.');
          const pdf = new File([await response.blob()], document.documentName, { type: 'application/pdf' });
          signedDocumentUrls.push((await uploadCloudinaryFile(pdf, ['pdf'], { preserveQuality: true })).url);
        }
      }
      await adminReviewRequest(`/api/teachers/review/${userId}/program-plans/${planId}`, 'PATCH', {
        approved,
        ...(signedDocumentUrls.length ? { signed_document_urls: signedDocumentUrls } : {}),
      });
      await loadRecords();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Төлөвлөгөөний төлөв хадгалагдсангүй.');
    } finally {
      setReviewingPlan('');
    }
  };

  const deletePlan = async (userId: string, planId: string) => {
    if (!window.confirm('Энэ багшийн хөтөлбөр, төлөвлөгөөг устгах уу?')) return;
    setReviewingPlan(`${userId}:${planId}`);
    try {
      await adminReviewRequest(`/api/teachers/review/${userId}/program-plans/${planId}`, 'DELETE');
      setErrorMessage('');
      await loadRecords();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Хөтөлбөр, төлөвлөгөө устгагдсангүй.');
    } finally {
      setReviewingPlan('');
    }
  };

  const returnPlan = async (userId: string, planId: string, reason: string): Promise<boolean> => {
    setReviewingPlan(`${userId}:${planId}`);
    try {
      const result = await adminReviewRequest<{ program_plan: AdminProgramPlan }>(
        `/api/teachers/review/${userId}/program-plans/${planId}/return`,
        'POST',
        { reason },
      );
      setErrorMessage('');
      setRecords((current) => current.map((record) => record.user_id === userId
        ? { ...record, program_plans: (record.program_plans ?? []).map((plan) => plan.id === planId ? result.program_plan : plan) }
        : record));
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Хөтөлбөр, төлөвлөгөөг буцааж чадсангүй.');
      return false;
    } finally {
      setReviewingPlan('');
    }
  };

  const recheckPlanWithGemini = async (userId: string, planId: string) => {
    setGeminiCheckingPlan(`${userId}:${planId}`);
    try {
      await adminReviewRequest(
        `/api/teachers/review/${userId}/program-plans/${planId}/gemini-review`,
        'POST',
      );
      setRecords((current) => current.map((record) => record.user_id === userId
        ? {
          ...record,
          program_plans: (record.program_plans ?? []).map((plan) => plan.id === planId
            ? {
              ...plan,
              gemini_review: {
                status: 'pending',
                summary: '',
                evidence: [],
              },
            }
            : plan),
        }
        : record));
      setErrorMessage('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gemini шалгалтыг эхлүүлж чадсангүй.');
    } finally {
      setGeminiCheckingPlan('');
    }
  };

  const submittedRecords: SubmittedPlanRecord[] = records.flatMap((record) =>
    (record.program_plans ?? [])
      .filter((plan) => !plan.returned && plan.review_status !== 'returned')
      .map((program_plan, index) => ({
        ...record,
        awards: index === 0 ? record.awards : [],
        professional_degrees: index === 0 ? record.professional_degrees : [],
        program_plan,
      })),
  );

  return {
    records, loading, errorMessage, approvalAssets, approvalAssetsDraft, setApprovalAssetsDraft,
    managerApprovalAssets, approvalAssetsOpen, setApprovalAssetsOpen, savingApprovalAssets,
    reviewingPlan, geminiCheckingPlan, saveApprovalAssets, reviewPlan, deletePlan, returnPlan, recheckPlanWithGemini, submittedRecords,
  };
}
