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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { Pagination } from '@/components/shared/Pagination';
import { DocumentCard, type DocumentMode } from './DocumentCard';
import { getMimeIcon } from '@/lib/helpers/getMimeIcon';
import { getDownloadUrl } from '@/lib/api/dashboard/documents';
import { formatDate } from '@/lib/date';
import { formatFileSize } from '@/lib/format';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';
import type { DocumentResource } from '@hrm/types';
import type { ViewMode } from './ViewToggle';
import { cn } from '@/lib/utils';

interface Props {
  documents: DocumentResource[];
  isLoading: boolean;
  mode: DocumentMode;
  view: ViewMode;
  page: number;
  pageCount: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onEdit?: (doc: DocumentResource) => void;
  onAssign?: (doc: DocumentResource) => void;
  onDelete?: (doc: DocumentResource) => void;
  onRestore?: (doc: DocumentResource) => void;
}

export function DocumentList({
  documents,
  isLoading,
  mode,
  view,
  page,
  pageCount,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onEdit,
  onAssign,
  onDelete,
  onRestore,
}: Props) {
  const t = useTranslations('documents');
  const tActions = useTranslations('documents.actions');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const { can } = usePermission();
  const isTrash = mode === 'trash';

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="text-muted-foreground py-12 text-center text-sm">
        {isTrash ? t('trash.empty') : t('noDocuments')}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {view === 'grid' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {documents.map((doc) => (
            <DocumentCard
              key={doc.id}
              document={doc}
              mode={mode}
              onEdit={onEdit}
              onAssign={onAssign}
              onDelete={onDelete}
              onRestore={onRestore}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12" />
                <TableHead>{t('list.title')}</TableHead>
                <TableHead className="hidden sm:table-cell">
                  {t('list.size_short')}
                </TableHead>
                <TableHead className="hidden md:table-cell">
                  {t('list.assignee_short')}
                </TableHead>
                <TableHead className="hidden lg:table-cell">
                  {t('list.created_short')}
                </TableHead>
                {isTrash && (
                  <TableHead className="hidden md:table-cell">
                    {t('list.deletedOn_short')}
                  </TableHead>
                )}
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {documents.map((doc) => {
                const Icon = getMimeIcon(doc.file.mime_type);
                return (
                  <TableRow
                    key={doc.id}
                    className={cn(isTrash && 'opacity-75')}
                  >
                    <TableCell>
                      <Icon className="text-muted-foreground h-5 w-5" />
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{doc.title}</div>
                      {doc.description && (
                        <div className="text-muted-foreground line-clamp-1 text-xs">
                          {doc.description}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs sm:table-cell">
                      {formatFileSize(doc.file.size, locale)}
                    </TableCell>
                    <TableCell className="hidden text-xs md:table-cell">
                      {doc.assigned_to ? (
                        <span>
                          {doc.assigned_to.name}{' '}
                          <span className="text-muted-foreground font-mono">
                            {doc.assigned_to.employee_id}
                          </span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                      {formatDate(doc.created_at, locale)}
                    </TableCell>
                    {isTrash && (
                      <TableCell
                        className="text-destructive hidden text-xs md:table-cell"
                        data-deleted-at={doc.deleted_at ?? ''}
                      >
                        {doc.deleted_at
                          ? formatDate(doc.deleted_at, locale)
                          : ''}
                      </TableCell>
                    )}
                    <TableCell>
                      <DropdownMenu>
                        {/*
                          Base UI primitives don't accept Radix-style `asChild`.
                          Use the `render` prop to compose the wrapped element
                          while preserving the primitive's own props/events.
                        */}
                        <DropdownMenuTrigger
                          aria-label={tCommon('actions')}
                          render={
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                            />
                          }
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {!isTrash && (
                            <>
                              {/* `render={<a ... />}` is Base UI's canonical
                                  replacement for Radix's `asChild`. The browser
                                  receives a real <a> with the `download` attr;
                                  same-origin httpOnly cookies are sent
                                  automatically per ratified Q5. */}
                              <DropdownMenuItem
                                render={
                                  <a
                                    href={getDownloadUrl(doc.id)}
                                    download
                                    rel="noopener"
                                  />
                                }
                              >
                                <Download className="me-2 h-4 w-4" />
                                {tActions('download')}
                              </DropdownMenuItem>
                              {can(PERMISSIONS.DOCUMENTS_UPDATE) && onEdit && (
                                <DropdownMenuItem onClick={() => onEdit(doc)}>
                                  <Pencil className="me-2 h-4 w-4" />
                                  {tActions('edit')}
                                </DropdownMenuItem>
                              )}
                              {can(PERMISSIONS.DOCUMENTS_ASSIGN) && onAssign && (
                                <DropdownMenuItem
                                  onClick={() => onAssign(doc)}
                                >
                                  <UserPlus className="me-2 h-4 w-4" />
                                  {tActions('assign')}
                                </DropdownMenuItem>
                              )}
                              {can(PERMISSIONS.DOCUMENTS_DELETE) && onDelete && (
                                <DropdownMenuItem
                                  onClick={() => onDelete(doc)}
                                  className="text-destructive"
                                >
                                  <Trash2 className="me-2 h-4 w-4" />
                                  {tActions('delete')}
                                </DropdownMenuItem>
                              )}
                            </>
                          )}
                          {isTrash &&
                            can(PERMISSIONS.DOCUMENTS_DELETE) &&
                            onRestore && (
                              <DropdownMenuItem
                                onClick={() => onRestore(doc)}
                              >
                                <Undo2 className="me-2 h-4 w-4" />
                                {tActions('restore')}
                              </DropdownMenuItem>
                            )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <Pagination
        pageIndex={page - 1}
        pageCount={pageCount}
        pageSize={pageSize}
        onPageChange={(p) => onPageChange(p + 1)}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
}
