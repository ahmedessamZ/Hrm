'use client';

import { MoreHorizontal, Pencil, ToggleLeft, ToggleRight, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { PositionResource } from '@hrm/types';

interface PositionRowActionsProps {
  row: PositionResource;
  onEdit: () => void;
  onDelete: () => void;
  onToggleActive: () => void;
}

export function PositionRowActions({
  row,
  onEdit,
  onDelete,
  onToggleActive,
}: PositionRowActionsProps) {
  const t = useTranslations('positions');
  const tc = useTranslations('common');

  const deleteBlocked = row.employees_count > 0;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={tc('actions')}
        render={<Button variant="ghost" size="icon" />}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEdit}>
          <Pencil className="me-2 h-4 w-4" aria-hidden="true" />
          {t('edit')}
        </DropdownMenuItem>

        <DropdownMenuItem onClick={onToggleActive}>
          {row.is_active ? (
            <ToggleLeft className="me-2 h-4 w-4" aria-hidden="true" />
          ) : (
            <ToggleRight className="me-2 h-4 w-4" aria-hidden="true" />
          )}
          {row.is_active ? t('deactivate') : t('activate')}
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger render={<span />}>
              <DropdownMenuItem
                variant="destructive"
                onClick={deleteBlocked ? undefined : onDelete}
                disabled={deleteBlocked}
                aria-disabled={deleteBlocked}
              >
                <Trash2 className="me-2 h-4 w-4" aria-hidden="true" />
                {t('delete')}
              </DropdownMenuItem>
            </TooltipTrigger>
            {deleteBlocked && (
              <TooltipContent>
                {t('delete_blocked_tooltip', { employees: row.employees_count })}
              </TooltipContent>
            )}
          </Tooltip>
        </TooltipProvider>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
