'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { AlertTriangle, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import type { AzureUserMappingResponse, DeactivationStepResult } from '@hrm/types';
import { useDeactivateAzureUser, useDirectReports, useRetryHrmTermination, useSharedMailboxes } from '@/lib/hooks/dashboard/useAzure';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface Props {
  user: AzureUserMappingResponse;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type StepStatus = 'idle' | 'running' | 'done';

export function DeactivateUserModal({ user, open, onOpenChange }: Props) {
  const t = useTranslations('azure');
  const tCommon = useTranslations('common');
  const pushToast = useUIStore((s) => s.pushToast);

  const [removeLicenses, setRemoveLicenses] = useState(true);
  const [reassignDirectReports, setReassignDirectReports] = useState(false);
  const [replacementManagerId, setReplacementManagerId] = useState('');
  const [forwardEmail, setForwardEmail] = useState(false);
  const [selectedMailboxes, setSelectedMailboxes] = useState<string[]>([]);
  const [stepStatus, setStepStatus] = useState<StepStatus>('idle');
  const [stepResults, setStepResults] = useState<DeactivationStepResult[]>([]);

  const deactivateMutation = useDeactivateAzureUser(user.id);
  const retryMutation = useRetryHrmTermination(user.id);
  const { data: directReports } = useDirectReports(user.id);
  const { data: sharedMailboxes } = useSharedMailboxes();

  const terminateStep = stepResults.find((s) => s.name === 'terminate_hrm');
  const needsRetry = terminateStep?.status === 'failed';

  async function handleConfirm() {
    setStepStatus('running');
    try {
      const result = await deactivateMutation.mutateAsync({
        removeLicenses,
        reassignDirectReports,
        replacementManagerAzureObjectId: reassignDirectReports ? replacementManagerId : undefined,
        forwardEmail,
        forwardingMailboxAddresses: forwardEmail ? selectedMailboxes : [],
      });
      setStepResults(result.steps);
      setStepStatus('done');
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t('deactivateUser');
      pushToast({ variant: 'error', title: message });
      setStepStatus('idle');
    }
  }

  async function handleRetryTermination() {
    try {
      await retryMutation.mutateAsync();
      setStepResults((prev) =>
        prev.map((s) => (s.name === 'terminate_hrm' ? { ...s, status: 'success', error: null } : s)),
      );
      pushToast({ variant: 'success', title: t('hrmTerminationRetried') });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t('stepFailed');
      pushToast({ variant: 'error', title: message });
    }
  }

  const stepIcon = (status: DeactivationStepResult['status']) => {
    if (status === 'success') return <CheckCircle2 className="h-4 w-4 text-green-500" aria-hidden="true" />;
    if (status === 'failed') return <XCircle className="h-4 w-4 text-destructive" aria-hidden="true" />;
    return <span className="h-4 w-4 text-muted-foreground text-xs">—</span>;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('deactivateTitle')}</DialogTitle>
          <DialogDescription>
            {t('deactivateDescription')} <strong>{user.azure_upn}</strong>
          </DialogDescription>
        </DialogHeader>

        {stepStatus === 'done' ? (
          <div className="space-y-3">
            {stepResults.map((step) => (
              <div key={step.name} className="flex items-center gap-2 text-sm">
                {stepIcon(step.status)}
                <span className="capitalize">{step.name.replace(/_/g, ' ')}</span>
                <span className={cn('ms-auto text-xs', step.status === 'failed' && 'text-destructive')}>
                  {step.status === 'success'
                    ? t('stepSuccess')
                    : step.status === 'failed'
                      ? t('stepFailed')
                      : t('stepSkipped')}
                </span>
              </div>
            ))}

            {needsRetry && (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400">
                <p className="mb-2">{t('hrmTerminationFailed')}</p>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={retryMutation.isPending}
                  onClick={handleRetryTermination}
                >
                  {retryMutation.isPending && (
                    <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  {t('retryHrmTermination')}
                </Button>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button onClick={() => onOpenChange(false)}>{t('done')}</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Licenses */}
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={removeLicenses}
                onChange={(e) => setRemoveLicenses(e.target.checked)}
                className="h-4 w-4"
              />
              <span className="text-sm font-medium">{t('removeLicenses')}</span>
            </label>

            {/* Reassign direct reports */}
            <div className="space-y-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reassignDirectReports}
                  onChange={(e) => setReassignDirectReports(e.target.checked)}
                  disabled={!directReports?.length}
                  className="h-4 w-4"
                />
                <span className="text-sm font-medium">
                  {t('reassignDirectReports')}
                  {!directReports?.length && (
                    <span className="ms-2 text-xs text-muted-foreground">({t('noDirectReports')})</span>
                  )}
                </span>
              </label>
              {reassignDirectReports && directReports && directReports.length > 0 && (
                <div className="ms-7">
                  <select
                    value={replacementManagerId}
                    onChange={(e) => setReplacementManagerId(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="">{t('replacementManager')}...</option>
                  </select>
                </div>
              )}
            </div>

            {/* Forward email */}
            <div className="space-y-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forwardEmail}
                  onChange={(e) => setForwardEmail(e.target.checked)}
                  className="h-4 w-4"
                />
                <span className="text-sm font-medium">{t('forwardEmail')}</span>
              </label>
              {forwardEmail && sharedMailboxes && (
                <div className="ms-7 space-y-1">
                  {sharedMailboxes.map((mb) => (
                    <label key={mb.id} className="flex items-center gap-2 cursor-pointer text-sm">
                      <input
                        type="checkbox"
                        checked={selectedMailboxes.includes(mb.primary_smtp_address)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedMailboxes((prev) => [...prev, mb.primary_smtp_address]);
                          } else {
                            setSelectedMailboxes((prev) => prev.filter((a) => a !== mb.primary_smtp_address));
                          }
                        }}
                        className="h-4 w-4"
                      />
                      <span>{mb.display_name}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Warning */}
            <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t('deactivateDescription')}</span>
            </div>

            <div className="flex items-center justify-end gap-3">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {tCommon('cancel')}
              </Button>
              <Button
                variant="destructive"
                disabled={stepStatus === 'running'}
                onClick={handleConfirm}
              >
                {stepStatus === 'running' && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                {t('confirmDeactivation')}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
