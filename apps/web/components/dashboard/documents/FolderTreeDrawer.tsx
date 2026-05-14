'use client';

import { useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { ChevronDown, FolderOpen, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { FolderTree, type FolderSelection } from './FolderTree';
import type { FolderNode } from '@/lib/helpers/buildFolderTree';
import { useFolders } from '@/lib/hooks/dashboard/useDocuments';

interface Props {
  selected: FolderSelection;
  onSelect: (selection: FolderSelection) => void;
  onCreateFolderRequested?: (parentId: string | null) => void;
  onRenameFolderRequested?: (folder: FolderNode) => void;
  onDeleteFolderRequested?: (folder: FolderNode) => void;
}

export function FolderTreeDrawer({
  selected,
  onSelect,
  ...rest
}: Props) {
  const t = useTranslations('documents');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const { data: folders } = useFolders();

  const triggerLabel =
    selected === 'trash'
      ? t('trash.title')
      : selected
        ? folders?.find((f) => f.id === selected)?.name ?? t('rootFolder')
        : t('rootFolder');

  // shadcn's Sheet primitive accepts only physical sides. To slide from the
  // "start" edge in both LTR and RTL, swap left/right based on locale. This
  // avoids fighting the primitive's data-[side=...] cascade with !important
  // RTL overrides.
  const drawerSide = locale === 'ar' ? 'right' : 'left';

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {/*
        Base UI's DialogPrimitive.Trigger does NOT accept `asChild`. Use the
        `render` prop to compose the wrapped Button.
      */}
      <SheetTrigger
        render={<Button variant="outline" className="w-full justify-between" />}
      >
        <span className="flex items-center gap-2 truncate">
          {selected === 'trash' ? (
            <Trash2 className="h-4 w-4 shrink-0" />
          ) : (
            <FolderOpen className="h-4 w-4 shrink-0" />
          )}
          <span className="truncate">{triggerLabel}</span>
        </span>
        <ChevronDown className="h-4 w-4 shrink-0" />
      </SheetTrigger>
      <SheetContent
        side={drawerSide}
        className="w-80 max-w-[80vw] overflow-y-auto"
      >
        <SheetHeader>
          <SheetTitle>{t('title')}</SheetTitle>
        </SheetHeader>
        <div className="mt-4">
          <FolderTree
            selected={selected}
            onSelect={(s) => {
              onSelect(s);
              setOpen(false);
            }}
            {...rest}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
