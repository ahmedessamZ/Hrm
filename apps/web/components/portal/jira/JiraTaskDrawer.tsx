'use client';

import { useTranslations } from 'next-intl';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetClose,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { usePortalJiraIssue, usePortalJiraTransition } from '@/lib/hooks/portal/usePortalJira';
import { useUIStore } from '@/stores/ui';
import { JiraStatusBadge } from './JiraStatusBadge';

interface JiraTaskDrawerProps {
  issueKey: string | null;
  onClose: () => void;
}

export function JiraTaskDrawer({ issueKey, onClose }: JiraTaskDrawerProps) {
  const t = useTranslations('portalJira');
  const tCommon = useTranslations('common');
  const pushToast = useUIStore((s) => s.pushToast);
  const { data, isLoading } = usePortalJiraIssue(issueKey ?? '');
  const transition = usePortalJiraTransition();
  const issue = data?.data;

  function handleTransition(transitionId: string) {
    if (!issueKey) return;
    transition.mutate(
      { issueKey, transitionId },
      {
        onSuccess: () => onClose(),
        onError: () => pushToast({ variant: 'error', title: tCommon('errors.generic') }),
      },
    );
  }

  return (
    <Sheet open={!!issueKey} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto flex flex-col gap-6">
        {isLoading ? (
          <div className="flex flex-1 items-center justify-center">
            <span
              role="status"
              aria-label={tCommon('loading')}
              className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent"
            />
          </div>
        ) : issue ? (
          <>
            <SheetHeader className="space-y-2">
              <SheetTitle className="text-start text-base leading-snug">{issue.summary}</SheetTitle>
              <div className="flex items-center gap-2">
                <JiraStatusBadge status={issue.status} />
                <span className="text-xs text-muted-foreground">{issue.issue_key}</span>
              </div>
            </SheetHeader>

            <section className="space-y-2">
              <h3 className="text-sm font-semibold">{t('drawer.description')}</h3>
              <p className="text-sm text-muted-foreground whitespace-pre-line">
                {issue.description || t('drawer.noDescription')}
              </p>
            </section>

            {issue.available_transitions.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">{t('drawer.transitions')}</h3>
                <div className="flex flex-wrap gap-2">
                  {issue.available_transitions.map((tr) => (
                    <Button
                      key={tr.id}
                      variant="outline"
                      onClick={() => handleTransition(tr.id)}
                      disabled={transition.isPending}
                    >
                      {tr.name}
                    </Button>
                  ))}
                </div>
              </section>
            )}

            {issue.available_transitions.length === 0 && (
              <p className="text-sm text-muted-foreground">{t('drawer.noTransitions')}</p>
            )}

            <section className="space-y-2">
              <h3 className="text-sm font-semibold">{t('drawer.comments')}</h3>
              <p className="text-sm text-muted-foreground">{t('drawer.noComments')}</p>
            </section>
          </>
        ) : null}

        <div className="mt-auto pt-4">
          <SheetClose className="inline-flex w-full items-center justify-center rounded-lg px-2.5 py-2 text-sm font-medium transition-colors hover:bg-muted hover:text-foreground">
            {t('drawer.close')}
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
