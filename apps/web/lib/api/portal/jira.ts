import { apiFetch } from '@/lib/api/client';
import type { ApiResponse, JiraTaskListItem, JiraTaskDetail, JiraTaskListMeta } from '@hrm/types';

export interface JiraIssuesResponse {
  status: boolean;
  data: JiraTaskListItem[];
  meta: JiraTaskListMeta;
}

export function portalListJiraIssues(params?: { limit?: number; page_token?: string }) {
  const qs = new URLSearchParams();
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.page_token) qs.set('page_token', params.page_token);
  const query = qs.toString();
  return apiFetch<JiraIssuesResponse>(
    `/employee/jira/tasks${query ? `?${query}` : ''}`,
  );
}

export function portalGetJiraIssue(issueKey: string) {
  return apiFetch<ApiResponse<JiraTaskDetail>>(`/employee/jira/tasks/${issueKey}`);
}

export function portalJiraTransition(issueKey: string, transitionId: string) {
  return apiFetch<ApiResponse<{ issue_key: string; transition_id: string }>>(
    `/employee/jira/tasks/${issueKey}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ transition_id: transitionId }),
    },
  );
}
