export type Activity = {
  id: string;
  category: string;
  title: string;
  date: string;
  note: string;
  grade?: number;
  section?: string;
  subject?: string;
  images?: string[];
  attachments?: { name: string; url: string; file_type: 'image' | 'document' }[];
  review_status: 'pending' | 'approved' | 'rejected';
  admin_note: string;
};

export type GradeBand = 'all' | 'primary' | 'middle' | 'high';
export type ProgramPlanDocument = { documentUrl: string; documentName: string };
export type ProgramPlanRecordType = 'plan' | 'curriculum';
export type CurriculumType = 'unit' | 'lesson';

export function getProgramPlanDocuments(plan: {
  documents?: ProgramPlanDocument[];
  documentUrl?: string;
  documentName?: string;
}): ProgramPlanDocument[] {
  if (plan.documents?.length) return plan.documents;
  return plan.documentUrl
    ? [{ documentUrl: plan.documentUrl, documentName: plan.documentName || 'Төлөвлөгөө.pdf' }]
    : [];
}

export type ApprovalAssets = { signature_url: string; stamp_url: string; composite_url: string };
export type ManagerApprovalAsset = {
  user_id: string;
  email: string;
  name: string;
  composite_url: string;
};

export type AdminProgramPlan = {
  id: string;
  documentUrl: string;
  documentName?: string;
  documents?: ProgramPlanDocument[];
  record_type?: ProgramPlanRecordType;
  curriculum_type?: CurriculumType;
  curriculum_name?: string;
  unit_plan_id?: string;
  note: string;
  grade?: number;
  section?: string;
  subject?: string;
  approved: boolean;
  returned?: boolean;
  return_reason?: string;
  review_status?: 'pending' | 'returned' | 'approved';
  submittedAt: string;
  reviewedAt?: string;
  alignment_status?: 'aligned' | 'misaligned' | 'no_objectives' | 'unreadable' | 'disabled';
  alignment_score?: number | null;
  matched_terms?: string[];
  gemini_review?: {
    status: 'pending' | 'aligned' | 'partially_aligned' | 'misaligned' | 'needs_review' | 'failed' | 'unconfigured' | 'no_objectives' | 'disabled';
    summary?: string;
    evidence?: string[];
    confidence?: number | null;
    model?: string;
    error_code?: string;
    error_detail?: string;
    updated_at?: string;
  };
};

export type TeacherRecords = {
  user_id: string;
  teacher: { name: string; email: string; unit: string; subject: string };
  program_plan?: AdminProgramPlan;
  program_plans?: AdminProgramPlan[];
  activities: Activity[];
  awards: {
    id: string;
    name: string;
    certificate_number: string;
    certificate_url: string;
    organization?: string;
    status?: string;
    application_url?: string;
    meeting_minutes_url?: string;
    reference_url?: string;
    justification?: string;
    awarded_date?: string;
  }[];
  professional_degrees: {
    id: string;
    name: string;
    certificate_number: string;
    certificate_url: string;
    status: string;
    issued_date?: string;
  }[];
  evaluations: {
    id: string;
    grade: number;
    section: string;
    subject: string;
    level: string;
    students_count: number;
    average_score: number;
    createdAt?: string;
    evaluation_date: string;
  }[];
};

export type SubmittedPlanRecord = Omit<TeacherRecords, 'program_plan' | 'program_plans'> & {
  program_plan: AdminProgramPlan;
};
