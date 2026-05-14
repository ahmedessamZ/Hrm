'use client';

import { useTranslations, useLocale } from 'next-intl';
import {
  Download,
  Pencil,
  UserPlus,
  Trash2,
  Undo2,
  MoreHorizontal,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { getMimeIcon } from '@/lib/helpers/getMimeIcon';
import { getDownloadUrl } from '@/lib/api/dashboard/documents';
import { formatDate } from '@/lib/date';
import { formatFileSize } from '@/lib/format';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import type { DocumentResource } from '@hrm/types';

export type DocumentMode = 'active' | 'trash';

interface Props {
  document: DocumentResource;
  mode: DocumentMode;
  onEdit?: (doc: DocumentResource) => void;
  onAssign?: (doc: DocumentResource) => void;
  onDelete?: (doc: DocumentResource) => void;
  onRestore?: (doc: DocumentResource) => void;
}

export function DocumentCard({
  document,
  mode,
  onEdit,
  onAssign,
  onDelete,
  onRestore,
}: Props) {
  const t = useTranslations('documents');
  const tActions = useTranslations('documents.actions');
  const tList = useTranslations('documents.list');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const { can } = usePermission();
  const Icon = getMimeIcon(document.file.mime_type);
  const isTrash = mode === 'trash';

  return (
    <Card className={cn(isTrash && 'opacity-75')}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <Icon className="text-muted-foreground h-9 w-9 shrink-0" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="truncate font-medium">{document.title}</div>
            {document.description && (
              <div className="text-muted-foreground line-clamp-2 text-xs">
                {document.description}
              </div>
            )}
            <div className="text-muted-foreground space-y-0.5 text-xs">
              <div>{tList('size', { size: formatFileSize(document.file.size, locale) })}</div>
              <div>
                {tList('createdOn', { date: formatDate(document.created_at, locale) })}
              </div>
              {document.assigned_to && (
                <div className="truncate">
                  {tList('assignee', { name: document.assigned_to.name })}
                </div>
              )}
              {isTrash && document.deleted_at && (
                <div className="text-destructive">
                  {t('trash.deletedOn', { date: formatDate(document.deleted_at, locale) })}
                </div>
              )}
            </div>
          </div>

          <DropdownMenu>
            {/* Base UI primitives don't accept Radix's `asChild` — use `render`. */}
            <DropdownMenuTrigger
              aria-label={tCommon('actions')}
              render={
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 shrink-0"
                />
              }
            >
              <MoreHorizontal className="h-4 w-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {!isTrash && (
                <>
                  {/* `render={<a ... />}` keeps the menu item as a real <a>
                      with the `download` attribute; same-origin httpOnly cookies
                      are sent automatically per ratified Q5. */}
                  <DropdownMenuItem
                    render={
                      <a
                        href={getDownloadUrl(document.id)}
                        download
                        rel="noopener"
                      />
                    }
                  >
                    <Download className="me-2 h-4 w-4" />
                    {tActions('download')}
                  </DropdownMenuItem>
                  {can(PERMISSIONS.DOCUMENTS_UPDATE) && onEdit && (
                    <DropdownMenuItem onClick={() => onEdit(document)}>
                      <Pencil className="me-2 h-4 w-4" />
                      {tActions('edit')}
                    </DropdownMenuItem>
                  )}
                  {can(PERMISSIONS.DOCUMENTS_ASSIGN) && onAssign && (
                    <DropdownMenuItem onClick={() => onAssign(document)}>
                      <UserPlus className="me-2 h-4 w-4" />
                      {tActions('assign')}
                    </DropdownMenuItem>
                  )}
                  {can(PERMISSIONS.DOCUMENTS_DELETE) && onDelete && (
                    <DropdownMenuItem
                      onClick={() => onDelete(document)}
                      className="text-destructive"
                    >
                      <Trash2 className="me-2 h-4 w-4" />
                      {tActions('delete')}
                    </DropdownMenuItem>
                  )}
                </>
              )}
              {isTrash && can(PERMISSIONS.DOCUMENTS_DELETE) && onRestore && (
                <DropdownMenuItem onClick={() => onRestore(document)}>
                  <Undo2 className="me-2 h-4 w-4" />
                  {tActions('restore')}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardContent>
    </Card>
  );
}
