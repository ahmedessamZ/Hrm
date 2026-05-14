'use client';

import {
  useState,
  useCallback,
  useRef,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { useTranslations } from 'next-intl';
import { Upload, X, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { EmployeeSelect } from '@/components/shared/EmployeeSelect';
import {
  useFolders,
  useUploadDocument,
} from '@/lib/hooks/dashboard/useDocuments';
import { useUIStore } from '@/stores/ui';
import { ALLOWED_FILE_EXTENSIONS } from '@hrm/dto';
import { formatFileSize } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useLocale } from 'next-intl';

const MAX_BYTES = 20 * 1024 * 1024;
const ROOT = '__root__';

type QueuedFile = {
  id: string;
  file: File;
  status: 'queued' | 'uploading' | 'success' | 'failed' | 'invalid';
  error?: string;
  transferred: number;
  total: number;
  documentId?: string;
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pre-select this folder when the dialog opens. */
  defaultFolderId?: string | null;
}

function getExtension(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

export function UploadDialog({
  open,
  onOpenChange,
  defaultFolderId = null,
}: Props) {
  const t = useTranslations('documents.uploadDialog');
  const tFolder = useTranslations('documents.folder');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const pushToast = useUIStore((s) => s.pushToast);
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: folders } = useFolders();
  const mutation = useUploadDocument();

  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [folderId, setFolderId] = useState<string | null>(defaultFolderId);
  const [assignedTo, setAssignedTo] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reset = useCallback(() => {
    setFiles([]);
    setDescription('');
    setAssignedTo(null);
    setSubmitting(false);
  }, []);

  const validate = (file: File): { ok: true } | { ok: false; error: string } => {
    if (file.size > MAX_BYTES) {
      return { ok: false, error: t('tooLarge') };
    }
    const ext = getExtension(file.name);
    const allowed = ALLOWED_FILE_EXTENSIONS as readonly string[];
    if (!allowed.includes(ext)) {
      return { ok: false, error: t('wrongType') };
    }
    return { ok: true };
  };

  const addFiles = useCallback((picked: FileList | File[]) => {
    const arr = Array.from(picked);
    const queued: QueuedFile[] = arr.map((file) => {
      const v = validate(file);
      return {
        id: crypto.randomUUID(),
        file,
        status: v.ok ? ('queued' as const) : ('invalid' as const),
        error: v.ok ? undefined : v.error,
        transferred: 0,
        total: file.size,
      };
    });
    setFiles((prev) => [...prev, ...queued]);
  }, [t]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) addFiles(e.target.files);
    // Reset the native input so re-picking the same file fires onChange.
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files);
  };

  const removeFile = (id: string) =>
    setFiles((prev) => prev.filter((f) => f.id !== id));

  const handleUpload = async () => {
    const valid = files.filter((f) => f.status === 'queued');
    if (valid.length === 0) return;
    setSubmitting(true);

    // Track success count locally — reading from the `files` state after the
    // loop is unreliable because React batches the in-loop setFiles calls.
    let successCount = 0;

    for (const f of valid) {
      // Mark as uploading.
      setFiles((prev) =>
        prev.map((x) => (x.id === f.id ? { ...x, status: 'uploading' } : x)),
      );

      const formData = new FormData();
      formData.append('file', f.file);
      formData.append('title', f.file.name.replace(/\.[^.]+$/, ''));
      if (description) formData.append('description', description);
      if (folderId) formData.append('folder_id', folderId);
      if (assignedTo) formData.append('assigned_to', assignedTo);

      try {
        const doc = await mutation.mutateAsync({
          formData,
          onProgress: (transferred, total) => {
            setFiles((prev) =>
              prev.map((x) =>
                x.id === f.id ? { ...x, transferred, total } : x,
              ),
            );
          },
        });
        successCount += 1;
        setFiles((prev) =>
          prev.map((x) =>
            x.id === f.id
              ? { ...x, status: 'success', documentId: doc.id, transferred: x.total }
              : x,
          ),
        );
      } catch (err) {
        const message =
          err instanceof Error ? err.message : t('uploadError');
        setFiles((prev) =>
          prev.map((x) =>
            x.id === f.id ? { ...x, status: 'failed', error: message } : x,
          ),
        );
      }
    }

    setSubmitting(false);
    if (successCount > 0) {
      pushToast({ variant: 'success', title: t('uploadSuccess') });
    }
    // Auto-close if all uploaded successfully.
    setTimeout(() => {
      setFiles((current) => {
        const allDone = current.every(
          (f) => f.status === 'success' || f.status === 'invalid',
        );
        if (allDone) {
          onOpenChange(false);
          reset();
        }
        return current;
      });
    }, 600);
  };

  const validCount = files.filter((f) => f.status === 'queued').length;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        if (!submitting) onOpenChange(o);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Dropzone */}
          <div
            onDrop={handleDrop}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={cn(
              'border-border hover:bg-accent/40 flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed p-6 text-center transition-colors',
              dragOver && 'border-primary bg-accent/40',
            )}
          >
            <Upload className="text-muted-foreground mb-2 h-8 w-8" />
            <div className="text-sm font-medium">
              <span className="hidden md:inline">{t('dropzone')}</span>
              <span className="md:hidden">{t('dropzoneTouch')}</span>
            </div>
            <div className="text-muted-foreground mt-1 text-xs">
              {t('maxSize')}
            </div>
            <div className="text-muted-foreground text-xs">
              {t('allowedTypes')}
            </div>
            <input
              ref={inputRef}
              type="file"
              multiple
              hidden
              onChange={handleFileChange}
            />
          </div>

          {/* File queue */}
          {files.length > 0 && (
            <ul className="max-h-48 space-y-2 overflow-y-auto">
              {files.map((f) => (
                <li
                  key={f.id}
                  className="flex items-center gap-3 rounded-md border p-2"
                >
                  <FileStatusIcon status={f.status} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">
                      {f.file.name}
                    </div>
                    <div className="text-muted-foreground text-xs">
                      {f.status === 'invalid'
                        ? f.error
                        : f.status === 'failed'
                          ? f.error
                          : `${formatFileSize(f.transferred, locale)} / ${formatFileSize(f.total, locale)}`}
                    </div>
                    {f.status === 'uploading' && f.total > 0 && (
                      <div className="bg-muted mt-1 h-1 overflow-hidden rounded-full">
                        <div
                          className="bg-primary h-full transition-[width]"
                          style={{
                            width: `${Math.round((f.transferred / f.total) * 100)}%`,
                          }}
                        />
                      </div>
                    )}
                  </div>
                  {(f.status === 'queued' || f.status === 'invalid') && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => removeFile(f.id)}
                      aria-label={t('remove')}
                      className="h-7 w-7"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {/* Shared metadata */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>{t('folder')}</Label>
              <Select
                value={folderId ?? ROOT}
                onValueChange={(v) => setFolderId(v === ROOT ? null : v)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ROOT}>{tFolder('root')}</SelectItem>
                  {(folders ?? []).map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t('assignToOptional')}</Label>
              <EmployeeSelect
                value={assignedTo}
                onChange={setAssignedTo}
                full
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="upload-description">
                {t('description_field')}
              </Label>
              <Textarea
                id="upload-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            {tCommon('cancel')}
          </Button>
          <Button
            onClick={handleUpload}
            disabled={validCount === 0 || submitting}
          >
            {submitting ? (
              <LoadingSpinner size="sm" />
            ) : (
              t('submit')
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FileStatusIcon({ status }: { status: QueuedFile['status'] }) {
  switch (status) {
    case 'success':
      return <CheckCircle2 className="text-status-success-fg h-5 w-5 shrink-0" />;
    case 'failed':
    case 'invalid':
      return <AlertCircle className="text-destructive h-5 w-5 shrink-0" />;
    case 'uploading':
      return <Loader2 className="text-primary h-5 w-5 shrink-0 animate-spin" />;
    default:
      return <Upload className="text-muted-foreground h-5 w-5 shrink-0" />;
  }
}
