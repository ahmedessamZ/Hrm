'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import type { JobStageResource } from '@hrm/types';

interface StageProgressBarProps {
  allStages: JobStageResource[];
  currentStageId: string;
}

export function StageProgressBar({ allStages, currentStageId }: StageProgressBarProps) {
  const t = useTranslations('recruitment');
  const sorted = [...allStages].sort((a, b) => a.order - b.order);
  const currentIndex = sorted.findIndex((s) => s.id === currentStageId);

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex min-w-max items-start gap-0">
        {sorted.map((stage, idx) => {
          const isCompleted = idx < currentIndex;
          const isCurrent = idx === currentIndex;
          const isPending = idx > currentIndex;

          return (
            <div key={stage.id} className="flex flex-1 items-center">
              {/* Step */}
              <div className="flex flex-col items-center gap-1">
                <div
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-semibold transition-colors',
                    isCompleted && 'border-primary bg-primary text-primary-foreground',
                    isCurrent && 'border-primary bg-background text-primary',
                    isPending && 'border-muted-foreground/30 bg-background text-muted-foreground'
                  )}
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  {isCompleted ? '✓' : idx + 1}
                </div>
                <span
                  className={cn(
                    'max-w-20 text-center text-xs leading-tight',
                    isCurrent && 'font-semibold text-primary',
                    isPending && 'text-muted-foreground'
                  )}
                >
                  {stage.name}
                </span>
                {isCurrent && (
                  <span className="text-xs text-primary">{t('progress_bar.current')}</span>
                )}
              </div>

              {/* Connector line (not after last item) */}
              {idx < sorted.length - 1 && (
                <div
                  className={cn(
                    'mb-5 h-0.5 flex-1',
                    idx < currentIndex ? 'bg-primary' : 'bg-muted-foreground/20'
                  )}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
