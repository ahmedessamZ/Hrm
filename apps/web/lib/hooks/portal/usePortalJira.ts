'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { portalListJiraIssues, portalGetJiraIssue, portalJiraTransition } from '@/lib/api/portal/jira';

export function usePortalJiraIssues(params?: { limit?: number; page_token?: string }) {
  return useQuery({
    queryKey: ['portal', 'jira', 'tasks', params],
    queryFn: () => portalListJiraIssues(params),
  });
}

export function usePortalJiraIssue(issueKey: string) {
  return useQuery({
    queryKey: ['portal', 'jira', 'tasks', issueKey],
    queryFn: () => portalGetJiraIssue(issueKey),
    enabled: !!issueKey,
  });
}

export function usePortalJiraTransition() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ issueKey, transitionId }: { issueKey: string; transitionId: string }) =>
      portalJiraTransition(issueKey, transitionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portal', 'jira', 'tasks'] });
    },
  });
}
