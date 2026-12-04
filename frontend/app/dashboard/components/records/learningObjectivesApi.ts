import { adminReviewRequest } from './adminReviewApi';

export type LearningObjective = {
  id: string;
  grade: number;
  subject: string;
  document_url?: string;
  document_name: string;
  uploaded_at: string;
};

export type WorkbookPreview = {
  document_name: string;
  sheets: { name: string; row_count: number; column_count: number }[];
  sheet_index: number;
  offset: number;
  limit: number;
  rows: string[][];
};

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
