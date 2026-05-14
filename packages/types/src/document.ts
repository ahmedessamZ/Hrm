// M11 — Document & Folder resource types

import type { PaginationMeta } from './api-response';
import type { AssigneeSummary } from './asset';
export type { AssigneeSummary };

export interface CreatorSummary {
  id: string;
  name: string;
}

export interface FolderSummary {
  id: string;
  name: string;
}

export interface FileSummary {
  id: string;
  original_name: string;
  mime_type: string;
  size: number;
}

export interface FolderChildSummary {
  id: string;
  name: string;
  parent_id: string | null;
  children_count: number;
  documents_count: number;
}

export interface FolderResource {
  id: string;
  name: string;
  description: string | null;
  color: string;
  is_private: boolean;
  parent_id: string | null;
  created_by: CreatorSummary;
  children_count: number;
  documents_count: number;
  children?: FolderChildSummary[];
  created_at: string;
  updated_at: string;
}

export interface DocumentResource {
  id: string;
  title: string;
  description: string | null;
  folder: FolderSummary | null;
  file: FileSummary;
  assigned_to: AssigneeSummary | null;
  is_private: boolean;
  created_by: CreatorSummary;
  metadata: Record<string, unknown> | null;
  last_accessed_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentEmployeeResource {
  id: string;
  title: string;
  description: string | null;
  folder: FolderSummary | null;
  file: Omit<FileSummary, 'id'>;
  created_at: string;
}

export interface DocumentListResponse {
  data: DocumentResource[];
  meta: PaginationMeta;
}

export interface DocumentEmployeeListResponse {
  data: DocumentEmployeeResource[];
  meta: PaginationMeta;
}
