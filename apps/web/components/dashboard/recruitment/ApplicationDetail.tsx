'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ExternalLink, Download } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { StageProgressBar } from './StageProgressBar';
import { NotesTimeline } from './NotesTimeline';
import { useUpdateApplicationStage } from '@/lib/hooks/dashboard/useRecruitment';
import type { JobApplicationResource, JobStageResource } from '@hrm/types';

interface ApplicationDetailProps {
  application: JobApplicationResource;
  allStages: JobStageResource[];
}

export function ApplicationDetail({ application, allStages }: ApplicationDetailProps) {
  const t = useTranslations('recruitment');
  const moveStage = useUpdateApplicationStage();

  const sortedStages = [...allStages].filter((s) => s.is_active).sort((a, b) => a.order - b.order);

  const [selectedStageId, setSelectedStageId] = useState<string>(application.stage.id);
  const [sendEmail, setSendEmail] = useState(false);
  const [moveConfirm, setMoveConfirm] = useState(false);
  const [rejectConfirm, setRejectConfirm] = useState(false);

  const rejectStage =
    sortedStages.find((s) => s.name.toLowerCase().includes('reject')) ?? null;

  const selectedStage = sortedStages.find((s) => s.id === selectedStageId);
  const isSameStage = selectedStageId === application.stage.id;

  function handleMoveToStage() {
    if (!selectedStage || isSameStage) return;
    moveStage.mutate(
      { id: application.id, payload: { stage_id: selectedStageId, send_email: sendEmail } },
      { onSuccess: () => setMoveConfirm(false) }
    );
  }

  function handleReject() {
    if (!rejectStage) return;
    moveStage.mutate(
      { id: application.id, payload: { stage_id: rejectStage.id, send_email: sendEmail } },
      { onSuccess: () => setRejectConfirm(false) }
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-1">
              <CardTitle className="text-xl">
                {application.first_name} {application.last_name}
              </CardTitle>
              <StatusBadge
                status={application.status}
                label={t(`application.status.${application.status}`)}
              />
            </div>
            {/* Stage selector + actions */}
            <div className="flex flex-col gap-2 sm:items-end">
              <div className="flex items-center gap-2">
                <Select value={selectedStageId} onValueChange={(v) => { if (v) setSelectedStageId(v); }}>
                  <SelectTrigger className="w-48">
                    <SelectValue placeholder={t('application.stage_select_placeholder')} />
                  </SelectTrigger>
                  <SelectContent>
                    {sortedStages.map((stage) => (
                      <SelectItem key={stage.id} value={stage.id}>
                        <span className="flex items-center gap-2">
                          {stage.color && (
                            <span
                              className="h-2 w-2 rounded-full shrink-0 bg-[var(--sc)]"
                              style={{ '--sc': stage.color } as React.CSSProperties}
                            />
                          )}
                          {stage.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  onClick={() => setMoveConfirm(true)}
                  disabled={isSameStage || moveStage.isPending}
                >
                  {t('application.move_to_stage')}
                </Button>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendEmail}
                    onChange={(e) => setSendEmail(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-border"
                  />
                  {t('application.send_email_on_move')}
                </label>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    if (rejectStage) setSelectedStageId(rejectStage.id);
                    setRejectConfirm(true);
                  }}
                  disabled={!rejectStage || moveStage.isPending}
                >
                  {t('application.reject')}
                </Button>
              </div>
            </div>
          </div>
        </CardHeader>

        <Separator />

        <CardContent className="pt-4 space-y-3">
          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <dt className="font-medium text-muted-foreground">{t('application.email')}</dt>
            <dd>
              <a href={`mailto:${application.applicant_email}`} className="hover:underline">
                {application.applicant_email}
              </a>
            </dd>
            {application.applicant_phone && (
              <>
                <dt className="font-medium text-muted-foreground">{t('application.phone')}</dt>
                <dd>{application.applicant_phone}</dd>
              </>
            )}
            {application.linkedin_url && (
              <>
                <dt className="font-medium text-muted-foreground">{t('application.linkedin')}</dt>
                <dd>
                  <a
                    href={application.linkedin_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    {t('application.linkedin_label')}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </dd>
              </>
            )}
          </dl>

          {application.cv && (
            <a
              href={application.cv.url}
              download={application.cv.original_name}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <Download className="me-2 h-4 w-4" aria-hidden="true" />
              {t('application.cv_download')}
            </a>
          )}
        </CardContent>
      </Card>

      {/* Stage Progress */}
      {allStages.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <StageProgressBar allStages={allStages} currentStageId={application.stage.id} />
          </CardContent>
        </Card>
      )}

      {/* Answers */}
      {application.answers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t('application.answers_title')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {application.answers.map((answer) => (
              <div key={answer.id} className="space-y-1">
                <p className="text-sm font-medium">{answer.question_text}</p>
                <p className="text-sm text-muted-foreground">{answer.answer_text}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Notes Timeline */}
      <Card>
        <CardContent className="pt-6">
          <NotesTimeline notes={application.notes} applicationId={application.id} />
        </CardContent>
      </Card>

      {/* Move to Stage Confirm */}
      <ConfirmDialog
        open={moveConfirm}
        onOpenChange={setMoveConfirm}
        title={t('application.move_to_stage')}
        description={t('application.move_next_description')}
        confirmLabel={t('application.move_next_confirm')}
        onConfirm={handleMoveToStage}
        isLoading={moveStage.isPending}
      />

      {/* Reject Confirm */}
      <ConfirmDialog
        open={rejectConfirm}
        onOpenChange={setRejectConfirm}
        title={t('application.reject_title')}
        description={t('application.reject_description')}
        confirmLabel={t('application.reject_confirm')}
        variant="destructive"
        onConfirm={handleReject}
        isLoading={moveStage.isPending}
      />
    </div>
  );
}
