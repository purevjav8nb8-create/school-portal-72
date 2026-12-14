import { adminReviewRequest } from './adminReviewApi';
import type { WorkbookPreviewData } from './workbookPreviewTypes';

export type LearningObjective = {
  id: string;
  grade: number;
  subject: string;
  document_url?: string;
  document_name: string;
  uploaded_at: string;
};

export type WorkbookPreview = WorkbookPreviewData;

const endpoint = '/api/teachers/review/learning-objectives';

export function listLearningObjectives() {
  return adminReviewRequest<LearningObjective[]>(endpoint);
}

export function saveLearningObjective(
  grade: number,
  subject: string,
  documentUrl: string,
  documentName: string,
) {
  return adminReviewRequest(`${endpoint}`, 'POST', {
    grade,
    subject,
    document_url: documentUrl,
    document_name: documentName,
  });
}

export function deleteLearningObjective(id: string) {
  return adminReviewRequest(`${endpoint}/${id}`, 'DELETE');
}

export function getWorkbookPreview(id: string, sheet: number, offset: number, limit = 100) {
  return adminReviewRequest<WorkbookPreview>(`${endpoint}/${id}/preview?sheet=${sheet}&offset=${offset}&limit=${limit}`);
}
