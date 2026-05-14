'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  ChevronRight,
  Folder,
  FolderOpen,
  Plus,
  Trash2,
  MoreHorizontal,
  Pencil,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { useFolderTree } from '@/lib/hooks/dashboard/useDocuments';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import type { FolderNode } from '@/lib/helpers/buildFolderTree';

export type FolderSelection = string | 'trash' | null;

const EXPANSION_STORAGE_KEY = 'documents.tree.expanded';

/**
 * Persists the set of expanded folder IDs to localStorage so navigating away
 * and back doesn't collapse the tree. Root-level folders are not stored
 * explicitly — they default to expanded based on depth at render time.
 */
function useFolderExpansion() {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // Hydrate from localStorage after mount (SSR-safe).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(EXPANSION_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        setExpanded(new Set(parsed.filter((x): x is string => typeof x === 'string')));
      }
    } catch {
      // Corrupt JSON — silently reset.
    }
  }, []);

  const toggle = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        window.localStorage.setItem(
          EXPANSION_STORAGE_KEY,
          JSON.stringify(Array.from(next)),
        );
      } catch {
        // Quota / private mode — best-effort persistence.
      }
      return next;
    });
  }, []);

  return { expanded, toggle } as const;
}

interface Props {
  selected: FolderSelection;
  onSelect: (selection: FolderSelection) => void;
  onCreateFolderRequested?: (parentId: string | null) => void;
  onRenameFolderRequested?: (folder: FolderNode) => void;
  onDeleteFolderRequested?: (folder: FolderNode) => void;
}

export function FolderTree({
  selected,
  onSelect,
  onCreateFolderRequested,
  onRenameFolderRequested,
  onDeleteFolderRequested,
}: Props) {
  const t = useTranslations('documents');
  const tTrash = useTranslations('documents.trash');
  const { can } = usePermission();
  const { data: tree, isLoading, isError } = useFolderTree();
  const { expanded: persistedExpanded, toggle: toggleExpanded } =
    useFolderExpansion();

  const isTrashMode = selected === 'trash';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 pb-2">
        <button
          type="button"
          className={cn(
            'truncate text-start text-sm font-medium',
            selected === null && !isTrashMode && 'text-primary',
          )}
          onClick={() => onSelect(null)}
        >
          {t('rootFolder')}
        </button>
        {can(PERMISSIONS.DOCUMENTS_CREATE) && (
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            disabled={isTrashMode}
            onClick={() => onCreateFolderRequested?.(null)}
            aria-label={t('newFolder')}
          >
            <Plus className="h-4 w-4" />
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-4">
          <LoadingSpinner size="sm" />
        </div>
      ) : isError ? (
        <div className="text-destructive text-xs">{t('errors.treeLoadError')}</div>
      ) : (
        <ul className="space-y-1">
          {(tree ?? []).map((node) => (
            <FolderNodeRow
              key={node.id}
              node={node}
              depth={0}
              selected={selected}
              onSelect={onSelect}
              onCreateFolderRequested={onCreateFolderRequested}
              onRenameFolderRequested={onRenameFolderRequested}
              onDeleteFolderRequested={onDeleteFolderRequested}
              disabled={isTrashMode}
              persistedExpanded={persistedExpanded}
              toggleExpanded={toggleExpanded}
            />
          ))}
        </ul>
      )}

      {/* Pinned Trash pseudo-folder */}
      <div className="pt-2 mt-2 border-t border-border">
        <button
          type="button"
          onClick={() => onSelect('trash')}
          className={cn(
            'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm',
            'hover:bg-accent hover:text-accent-foreground',
            isTrashMode && 'bg-accent text-accent-foreground font-medium',
          )}
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          <span className="truncate">{tTrash('title')}</span>
        </button>
      </div>
    </div>
  );
}

function FolderNodeRow({
  node,
  depth,
  selected,
  onSelect,
  onCreateFolderRequested,
  onRenameFolderRequested,
  onDeleteFolderRequested,
  disabled,
  persistedExpanded,
  toggleExpanded,
}: {
  node: FolderNode;
  depth: number;
  selected: FolderSelection;
  onSelect: (s: FolderSelection) => void;
  onCreateFolderRequested?: (parentId: string | null) => void;
  onRenameFolderRequested?: (folder: FolderNode) => void;
  onDeleteFolderRequested?: (folder: FolderNode) => void;
  disabled?: boolean;
  persistedExpanded: Set<string>;
  toggleExpanded: (id: string) => void;
}) {
  const tFolder = useTranslations('documents.folder');
  const tCommon = useTranslations('common');
  const { can } = usePermission();
  // Roots default to expanded; deeper nodes follow the persisted set.
  const expanded = depth < 1 || persistedExpanded.has(node.id);
  const isSelected = selected === node.id;
  const hasChildren = node.children.length > 0;

  return (
    <li>
      <div
        className={cn(
          'flex items-center gap-1 rounded-md',
          isSelected && 'bg-accent text-accent-foreground',
          disabled && 'opacity-50',
        )}
        style={{ paddingInlineStart: `${depth * 12}px` }}
      >
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm"
          onClick={() => toggleExpanded(node.id)}
          disabled={!hasChildren}
          aria-label={tCommon('actions')}
        >
          {hasChildren && (
            <ChevronRight
              className={cn(
                'h-3.5 w-3.5 transition-transform',
                'rtl:rotate-180',
                expanded && 'rotate-90 rtl:rotate-90',
              )}
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => !disabled && onSelect(node.id)}
          className="flex flex-1 items-center gap-2 truncate py-1.5 text-start text-sm"
        >
          {expanded ? (
            <FolderOpen className="h-4 w-4 shrink-0" />
          ) : (
            <Folder className="h-4 w-4 shrink-0" />
          )}
          <span className="truncate">{node.name}</span>
          {node.documentsCount > 0 && (
            <span className="text-muted-foreground text-xs ms-1">
              ({node.documentsCount})
            </span>
          )}
        </button>

        {!disabled && (
          <DropdownMenu>
            {/*
              Base UI's MenuPrimitive.Trigger does NOT accept `asChild`. Use
              the `render` prop to compose the wrapped Button.
            */}
            <DropdownMenuTrigger
              aria-label={tCommon('actions')}
              render={
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-6 w-6 shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100"
                />
              }
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {can(PERMISSIONS.DOCUMENTS_CREATE) && (
                <DropdownMenuItem
                  onClick={() => onCreateFolderRequested?.(node.id)}
                >
                  <Plus className="me-2 h-4 w-4" />
                  {tFolder('createTitle')}
                </DropdownMenuItem>
              )}
              {can(PERMISSIONS.DOCUMENTS_UPDATE) && (
                <DropdownMenuItem
                  onClick={() => onRenameFolderRequested?.(node)}
                >
                  <Pencil className="me-2 h-4 w-4" />
                  {tFolder('rename')}
                </DropdownMenuItem>
              )}
              {can(PERMISSIONS.DOCUMENTS_DELETE) && (
                <DropdownMenuItem
                  onClick={() => onDeleteFolderRequested?.(node)}
                  className="text-destructive"
                >
                  <Trash2 className="me-2 h-4 w-4" />
                  {tFolder('delete')}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {expanded && hasChildren && (
        <ul className="space-y-1">
          {node.children.map((child) => (
            <FolderNodeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              selected={selected}
              onSelect={onSelect}
              onCreateFolderRequested={onCreateFolderRequested}
              onRenameFolderRequested={onRenameFolderRequested}
              onDeleteFolderRequested={onDeleteFolderRequested}
              disabled={disabled}
              persistedExpanded={persistedExpanded}
              toggleExpanded={toggleExpanded}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

