'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { SearchInput } from '@/components/shared/SearchInput';
import {
  FolderTree,
  type FolderSelection,
} from '@/components/dashboard/documents/FolderTree';
import { FolderTreeDrawer } from '@/components/dashboard/documents/FolderTreeDrawer';
import { DocumentList } from '@/components/dashboard/documents/DocumentList';
import { CreateFolderDialog } from '@/components/dashboard/documents/CreateFolderDialog';
import { UploadDialog } from '@/components/dashboard/documents/UploadDialog';
import { AssignDocumentDialog } from '@/components/dashboard/documents/AssignDocumentDialog';
import {
  ViewToggle,
  usePersistedViewMode,
} from '@/components/dashboard/documents/ViewToggle';
import {
  useDocuments,
  useDeleteFolder,
  useSoftDeleteDocument,
  useRestoreDocument,
} from '@/lib/hooks/dashboard/useDocuments';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';
import type { DocumentResource } from '@hrm/types';
import type { FolderNode } from '@/lib/helpers/buildFolderTree';

export function DocumentsPageClient() {
  const t = useTranslations('documents');
  const tFolder = useTranslations('documents.folder');
  const tTrash = useTranslations('documents.trash');
  const tDelete = useTranslations('documents.delete');
  const { can } = usePermission();

  const [selected, setSelected] = useState<FolderSelection>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const { mode: viewMode, setMode: setViewMode } = usePersistedViewMode();

  const [createParentId, setCreateParentId] = useState<string | null>(null);
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<DocumentResource | null>(null);
  const [deleteDocTarget, setDeleteDocTarget] = useState<DocumentResource | null>(null);
  const [restoreDocTarget, setRestoreDocTarget] = useState<DocumentResource | null>(null);
  const [deleteFolderTarget, setDeleteFolderTarget] = useState<FolderNode | null>(null);

  const isTrash = selected === 'trash';
  const filters = useMemo(
    () => ({
      search: search || undefined,
      folder_id: !isTrash && typeof selected === 'string' ? selected : undefined,
      page,
      per_page: perPage,
      mode: isTrash ? ('trash' as const) : ('active' as const),
    }),
    [search, selected, isTrash, page, perPage],
  );

  const { data, isLoading } = useDocuments(filters);
  const documents = data?.data ?? [];
  const totalPages = data?.meta?.totalPages ?? 1;

  const deleteFolderMutation = useDeleteFolder();
  const softDeleteDocMutation = useSoftDeleteDocument();
  const restoreDocMutation = useRestoreDocument();

  const handleCreateFolderRequest = (parentId: string | null) => {
    setCreateParentId(parentId);
    setCreateFolderOpen(true);
  };

  const handleSelectFolder = (selection: FolderSelection) => {
    setSelected(selection);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {/* Mobile drawer trigger — visible <md */}
      <div className="md:hidden">
        <FolderTreeDrawer
          selected={selected}
          onSelect={handleSelectFolder}
          onCreateFolderRequested={handleCreateFolderRequest}
          onDeleteFolderRequested={(f) => setDeleteFolderTarget(f)}
        />
      </div>

      <div className="grid gap-6 md:grid-cols-[260px_1fr]">
        {/* Desktop folder tree — visible md+ */}
        <aside className="hidden md:block">
          <div className="sticky top-4">
            <FolderTree
              selected={selected}
              onSelect={handleSelectFolder}
              onCreateFolderRequested={handleCreateFolderRequest}
              onDeleteFolderRequested={(f) => setDeleteFolderTarget(f)}
            />
          </div>
        </aside>

        <main className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="md:w-80">
              <SearchInput
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  setPage(1);
                }}
                placeholder={t('search')}
              />
            </div>
            <div className="flex items-center justify-between gap-2 md:justify-end">
              <ViewToggle value={viewMode} onChange={setViewMode} />
              {!isTrash && can(PERMISSIONS.DOCUMENTS_CREATE) && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleCreateFolderRequest(null)}
                    disabled={isTrash}
                  >
                    <Plus className="me-2 h-4 w-4" />
                    {t('newFolder')}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setUploadOpen(true)}
                    disabled={isTrash}
                  >
                    <Upload className="me-2 h-4 w-4" />
                    {t('upload')}
                  </Button>
                </>
              )}
            </div>
          </div>

          <DocumentList
            documents={documents}
            isLoading={isLoading}
            mode={isTrash ? 'trash' : 'active'}
            view={viewMode}
            page={page}
            pageCount={totalPages}
            pageSize={perPage}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPage(1);
              setPerPage(size);
            }}
            onAssign={(doc) => setAssignTarget(doc)}
            onDelete={(doc) => setDeleteDocTarget(doc)}
            onRestore={(doc) => setRestoreDocTarget(doc)}
          />
        </main>
      </div>

      <CreateFolderDialog
        open={createFolderOpen}
        onOpenChange={setCreateFolderOpen}
        defaultParentId={createParentId}
      />

      <UploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        defaultFolderId={typeof selected === 'string' && selected !== 'trash' ? selected : null}
      />

      <AssignDocumentDialog
        open={!!assignTarget}
        onOpenChange={(o) => !o && setAssignTarget(null)}
        document={assignTarget}
      />

      {/* Soft-delete document */}
      <ConfirmDialog
        open={!!deleteDocTarget}
        onOpenChange={(o) => !o && setDeleteDocTarget(null)}
        title={tDelete('title')}
        description={
          deleteDocTarget
            ? tDelete('message', { title: deleteDocTarget.title })
            : ''
        }
        confirmLabel={tDelete('confirm')}
        variant="destructive"
        onConfirm={() => {
          if (!deleteDocTarget) return;
          softDeleteDocMutation.mutate(deleteDocTarget.id, {
            onSuccess: () => setDeleteDocTarget(null),
          });
        }}
        isLoading={softDeleteDocMutation.isPending}
      />

      {/* Restore from trash */}
      <ConfirmDialog
        open={!!restoreDocTarget}
        onOpenChange={(o) => !o && setRestoreDocTarget(null)}
        title={tTrash('title')}
        description={tTrash('restoreConfirm')}
        onConfirm={() => {
          if (!restoreDocTarget) return;
          restoreDocMutation.mutate(restoreDocTarget.id, {
            onSuccess: () => setRestoreDocTarget(null),
          });
        }}
        isLoading={restoreDocMutation.isPending}
      />

      {/* Delete folder */}
      <ConfirmDialog
        open={!!deleteFolderTarget}
        onOpenChange={(o) => !o && setDeleteFolderTarget(null)}
        title={tFolder('deleteTitle')}
        description={tFolder('deleteConfirm')}
        confirmLabel={tFolder('delete')}
        variant="destructive"
        onConfirm={() => {
          if (!deleteFolderTarget) return;
          deleteFolderMutation.mutate(deleteFolderTarget.id, {
            onSuccess: () => {
              setDeleteFolderTarget(null);
              if (selected === deleteFolderTarget.id) setSelected(null);
            },
          });
        }}
        isLoading={deleteFolderMutation.isPending}
      />
    </div>
  );
}
