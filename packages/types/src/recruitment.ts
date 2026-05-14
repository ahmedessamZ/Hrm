// M09 — Recruitment resource types

export type WorkType = 'full_time' | 'part_time' | 'contract' | 'internship';
export type WorkMode = 'remote' | 'onsite' | 'hybrid';
export type ExperienceLevel = 'entry' | 'junior' | 'mid' | 'senior' | 'lead';
export type JobStatus = 'draft' | 'open' | 'closed' | 'archived';
export type ApplicationStatus = 'new' | 'in_review' | 'shortlisted' | 'rejected' | 'hired';
export type QuestionType = 'text' | 'textarea' | 'select' | 'checkbox' | 'date' | 'file_upload' | 'toggle';

export interface JobCategoryResource {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  jobs_count: number;
  created_at: string;
  updated_at: string;
}

export interface JobStageResource {
  id: string;
  name: string;
  order: number;
  color: string | null;
  email_subject: string | null;
  email_body: string | null;
  send_email: boolean;
  is_default: boolean;
  is_active: boolean;
  applications_count: number;
  created_at: string;
  updated_at: string;
}

export interface CustomQuestionResource {
  id: string;
  question_text: string;
  question_type: QuestionType;
  options: string[] | null;
  is_required: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface JobOpeningListResource {
  id: string;
  title: string;
  slug: string;
  department: { id: string; name: string };
  category: { id: string; name: string } | null;
  work_type: WorkType;
  work_mode: WorkMode | null;
  experience_level: ExperienceLevel;
  status: JobStatus;
  start_date: string;
  end_date: string | null;
  applications_count: number;
  created_at: string;
}

export interface JobOpeningResource extends JobOpeningListResource {
  position: { id: string; name: string };
  short_description: string;
  long_description: string | null;
  requirements: string | null;
  benefits: string | null;
  created_by: { id: string; name: string };
  custom_questions: Array<{
    id: string;
    question_text: string;
    question_type: QuestionType;
    options: string[] | null;
    is_required: boolean;
    order: number;
  }>;
  updated_at: string;
}

export interface ApplicationNoteResource {
  id: string;
  note: string;
  is_internal: boolean;
  admin: { id: string; name: string };
  created_at: string;
}

export interface JobApplicationListResource {
  id: string;
  job: { id: string; title: string; slug: string };
  stage: { id: string; name: string; color: string | null };
  first_name: string;
  last_name: string;
  applicant_email: string;
  applicant_phone: string | null;
  status: ApplicationStatus;
  applied_at: string;
}

export interface JobApplicationResource extends JobApplicationListResource {
  linkedin_url: string | null;
  cover_letter: string | null;
  years_of_experience: number;
  cv: { id: string; url: string; original_name: string } | null;
  answers: Array<{
    id: string;
    question_text: string;
    question_type: QuestionType;
    answer_text: string;
  }>;
  notes: ApplicationNoteResource[];
  created_at: string;
  updated_at: string;
}
