import { apiFetch } from '@/lib/api/client';
import type {
  ApiResponse,
  FolderResource,
} from '@hrm/types';
import type {
  CreateFolderDto,
  UpdateFolderDto,
  FolderQueryDto,
} from '@hrm/dto';

export interface FolderListQuery extends Partial<FolderQueryDto> {
  /** M024 follow-up to Q4 — eager full-tree fetch flag (added to M11 in this PR). */
  include_descendants?: boolean;
}

export async function listFolders(
  query?: FolderListQuery,
): Promise<FolderResource[]> {
  const params = new URLSearchParams();
  if (query?.parent_id) params.set('parent_id', query.parent_id);
  if (query?.include_descendants) params.set('include_descendants', 'true');
  const qs = params.toString();
  const path = qs ? `/admin/folders?${qs}` : '/admin/folders';
  const res = await apiFetch<ApiResponse<FolderResource[]>>(path);
  return res.data ?? [];
}

export async function getFolder(id: string): Promise<FolderResource> {
  const res = await apiFetch<ApiResponse<FolderResource>>(
    `/admin/folders/${id}`,
  );
  return res.data!;
}

export async function createFolder(
  data: CreateFolderDto,
): Promise<FolderResource> {
  const res = await apiFetch<ApiResponse<FolderResource>>('/admin/folders', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data!;
}

export async function updateFolder(
  id: string,
  data: UpdateFolderDto,
): Promise<FolderResource> {
  const res = await apiFetch<ApiResponse<FolderResource>>(
    `/admin/folders/${id}`,
    {
      method: 'PATCH',
      body: JSON.stringify(data),
    },
  );
  return res.data!;
}

export async function deleteFolder(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(`/admin/folders/${id}`, {
    method: 'DELETE',
  });
}
