'use client';

import { useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { Button } from '@/components/ui/button';
import { usePortalJiraIssues } from '@/lib/hooks/portal/usePortalJira';
import { formatDate } from '@/lib/date';
import { cn } from '@/lib/utils';
import { JiraStatusBadge } from './JiraStatusBadge';
import { JiraPriorityBadge } from './JiraPriorityBadge';
import { JiraTaskDrawer } from './JiraTaskDrawer';

export function JiraTaskTable() {
  const t = useTranslations('portalJira');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [pageToken, setPageToken] = useState<string | undefined>(undefined);
  const { data, isLoading } = usePortalJiraIssues({ limit: 20, page_token: pageToken });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <span
          role="status"
          aria-label={tCommon('loading')}
          className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      </div>
    );
  }

  const issues = data?.data ?? [];
  const nextPageToken = data?.meta.next_page_token ?? null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{t('title')}</h1>

      {issues.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <p className="text-sm text-muted-foreground">{t('noIssues')}</p>
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/40">
                <tr>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('columns.title')}</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('columns.status')}</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('columns.priority')}</th>
                  <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('columns.dueDate')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {issues.map((issue) => {
                  const dueDate = issue.due_date ? new Date(issue.due_date) : null;
                  const isOverdue = dueDate !== null && dueDate < today;
                  return (
                    <tr
                      key={issue.issue_key}
                      onClick={() => setSelectedKey(issue.issue_key)}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="max-w-xs truncate font-medium">{issue.summary}</div>
                        <div className="text-xs text-muted-foreground">{issue.issue_key}</div>
                      </td>
                      <td className="px-4 py-3">
                        <JiraStatusBadge status={issue.status} />
                      </td>
                      <td className="px-4 py-3">
                        <JiraPriorityBadge priority={issue.priority} />
                      </td>
                      <td className={cn('px-4 py-3', isOverdue && 'text-destructive')}>
                        {dueDate ? formatDate(issue.due_date!, locale) : '—'}
                        {isOverdue && (
                          <span className="ms-1.5 text-xs">({t('overdue')})</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {nextPageToken && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPageToken(nextPageToken)}
              >
                {tCommon('next')}
              </Button>
            </div>
          )}
        </>
      )}

      <JiraTaskDrawer
        issueKey={selectedKey}
        onClose={() => setSelectedKey(null)}
      />
    </div>
  );
}
