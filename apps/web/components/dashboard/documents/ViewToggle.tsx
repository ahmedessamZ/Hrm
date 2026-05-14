'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { LayoutGrid, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type ViewMode = 'grid' | 'list';

interface Props {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}

const STORAGE_KEY = 'documents.viewMode';

export function ViewToggle({ value, onChange }: Props) {
  const t = useTranslations('documents');

  return (
    <div className="bg-muted inline-flex rounded-md border p-0.5">
      <Button
        size="sm"
        variant="ghost"
        className={cn(
          'h-7 px-2.5',
          value === 'grid' && 'bg-background shadow-sm',
        )}
        onClick={() => onChange('grid')}
        aria-label={t('gridView')}
        aria-pressed={value === 'grid'}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className={cn(
          'h-7 px-2.5',
          value === 'list' && 'bg-background shadow-sm',
        )}
        onClick={() => onChange('list')}
        aria-label={t('listView')}
        aria-pressed={value === 'list'}
      >
        <List className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

/**
 * Reads the persisted view-mode preference from `localStorage`. Returns
 * `'list'` on SSR and on first render to keep hydration stable.
 */
export function usePersistedViewMode(initial: ViewMode = 'list'): {
  mode: ViewMode;
  setMode: (mode: ViewMode) => void;
} {
  const [mode, setModeState] = useState<ViewMode>(initial);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'grid' || saved === 'list') {
        setModeState(saved);
      }
    } catch {
      // localStorage unavailable — stay on default
    }
  }, []);

  const setMode = (next: ViewMode) => {
    setModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  return { mode, setMode };
}
