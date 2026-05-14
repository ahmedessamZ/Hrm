'use client';

import { useTranslations } from 'next-intl';
import { FileText, Download } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { usePortalMyDocuments } from '@/lib/hooks/portal/usePortalDocuments';
import { portalGetDocumentDownloadUrl } from '@/lib/api/portal/documents';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PortalDocumentList() {
  const t = useTranslations('portalDocuments');
  const tCommon = useTranslations('common');
  const { data, isLoading } = usePortalMyDocuments({ per_page: 50 });
  const documents = data?.data ?? [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <span role="status" aria-label={tCommon('loading')} className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{t('title')}</h1>

      {documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <p className="text-sm text-muted-foreground">{t('noDocuments')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {documents.map((doc) => (
            <div key={doc.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <FileText className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm truncate">{doc.name}</p>
                  {doc.folder?.name && (
                    <p className="text-xs text-muted-foreground">{doc.folder.name}</p>
                  )}
                  <p className="text-xs text-muted-foreground">{formatBytes(doc.size)}</p>
                </div>
                <a
                  href={portalGetDocumentDownloadUrl(doc.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0 min-h-11')}
                >
                  <Download className="h-4 w-4 me-1.5" aria-hidden="true" />
                  {t('download')}
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
