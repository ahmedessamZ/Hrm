'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Upload, X, AlertCircle, CheckCircle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useImportEmployees } from '@/lib/hooks/dashboard/useEmployees';
import { downloadImportTemplate } from '@/lib/api/dashboard/employees';

const ACCEPTED_MIME = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'application/csv',
];

interface EmployeeImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type ImportState =
  | { phase: 'idle' }
  | { phase: 'uploading'; file: File; progress: number }
  | {
      phase: 'done';
      file: File;
      imported: number;
      failed: number;
      errors: { row: number; message: string }[];
    }
  | { phase: 'error'; file: File; message: string };

export function EmployeeImportDialog({ open, onOpenChange }: EmployeeImportDialogProps) {
  const t = useTranslations('employees.import_dialog');
  const [state, setState] = useState<ImportState>({ phase: 'idle' });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const progressTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const importMutation = useImportEmployees();

  useEffect(() => {
    return () => {
      if (progressTimerRef.current !== null) clearInterval(progressTimerRef.current);
    };
  }, []);

  const reset = useCallback(() => {
    setState({ phase: 'idle' });
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const handleClose = useCallback(() => {
    if (importMutation.isPending) return;
    reset();
    onOpenChange(false);
  }, [importMutation.isPending, reset, onOpenChange]);

  const processFile = useCallback(
    (file: File) => {
      setState({ phase: 'uploading', file, progress: 10 });

      progressTimerRef.current = setInterval(() => {
        setState((prev) => {
          if (prev.phase !== 'uploading') return prev;
          const next = Math.min(prev.progress + 15, 85);
          return { ...prev, progress: next };
        });
      }, 300);

      importMutation.mutate(file, {
        onSuccess: (result) => {
          if (progressTimerRef.current !== null) {
            clearInterval(progressTimerRef.current);
            progressTimerRef.current = null;
          }
          setState({
            phase: 'done',
            file,
            imported: result.imported,
            failed: result.failed,
            errors: result.errors,
          });
        },
        onError: (err) => {
          if (progressTimerRef.current !== null) {
            clearInterval(progressTimerRef.current);
            progressTimerRef.current = null;
          }
          setState({
            phase: 'error',
            file,
            message: err instanceof Error ? err.message : t('network_error'),
          });
        },
      });
    },
    [importMutation, t]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!file.name.match(/\.(xlsx|csv)$/i) && !ACCEPTED_MIME.includes(file.type)) return;
      processFile(file);
    },
    [processFile]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (!file || (!file.name.match(/\.(xlsx|csv)$/i) && !ACCEPTED_MIME.includes(file.type))) return;
      processFile(file);
    },
    [processFile]
  );

  const handleRetry = useCallback(() => {
    if (state.phase !== 'error' && state.phase !== 'done') return;
    processFile(state.file);
  }, [state, processFile]);

  const handleDownloadTemplate = useCallback(() => {
    const url = downloadImportTemplate();
    const a = document.createElement('a');
    a.href = url;
    a.download = 'employees-import-template.xlsx';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, []);

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {state.phase === 'idle' && (
            <div
              role="region"
              aria-label={t('drop_zone')}
              className="flex flex-col items-center gap-3 rounded-lg border-2 border-dashed border-border p-8 text-center"
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
            >
              <Upload className="h-8 w-8 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">{t('drop_zone')}</p>
                <p className="text-xs text-muted-foreground">{t('accepted_formats')}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                {t('browse_files')}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv"
                className="hidden"
                onChange={handleFileSelect}
              />
            </div>
          )}

          {state.phase === 'uploading' && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                {t('uploading', { name: state.file.name })}
              </p>
              <Progress value={state.progress} />
            </div>
          )}

          {state.phase === 'done' && (
            <div className="space-y-3">
              <Progress value={100} />
              <div className="flex items-center gap-2 text-sm">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <span>{t('success', { count: state.imported })}</span>
              </div>
              {state.failed > 0 && (
                <div className="flex items-start gap-2 text-sm text-destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{t('failed', { count: state.failed })}</span>
                </div>
              )}
              {state.errors.length > 0 && (
                <div className="max-h-40 overflow-y-auto rounded-md border bg-muted/50 p-2 text-xs space-y-1">
                  {/* Row error messages are already translated by the backend via Accept-Language */}
                  {state.errors.map((err) => (
                    <p key={err.row} className="text-destructive">
                      {t('row_error', { row: err.row, message: err.message })}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {state.phase === 'error' && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{state.message}</span>
            </div>
          )}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row">
          <Button variant="ghost" size="sm" onClick={handleDownloadTemplate} type="button">
            {t('download_template')}
          </Button>
          <div className="flex gap-2 sm:ms-auto">
            {(state.phase === 'error' || (state.phase === 'done' && state.failed > 0)) && (
              <Button variant="outline" onClick={handleRetry} type="button">
                {t('retry')}
              </Button>
            )}
            <Button
              variant="outline"
              onClick={handleClose}
              disabled={importMutation.isPending}
              type="button"
            >
              <X className="me-2 h-4 w-4" />
              {t('close')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
