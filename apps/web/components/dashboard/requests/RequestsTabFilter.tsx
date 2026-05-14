'use client';

import { useTranslations } from 'next-intl';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';

export type RequestTab = 'all' | 'pending' | 'approved' | 'rejected';

interface RequestsTabFilterProps {
  activeTab: RequestTab;
  onTabChange: (tab: RequestTab) => void;
  counts: { all: number; pending: number; approved: number; rejected: number };
}

export function RequestsTabFilter({ activeTab, onTabChange, counts }: RequestsTabFilterProps) {
  const t = useTranslations('requests');

  const tabs: { key: RequestTab; label: string }[] = [
    { key: 'all', label: t('tabs.all') },
    { key: 'pending', label: t('tabs.pending') },
    { key: 'approved', label: t('tabs.approved') },
    { key: 'rejected', label: t('tabs.rejected') },
  ];

  return (
    <Tabs value={activeTab} onValueChange={(v) => onTabChange(v as RequestTab)}>
      <TabsList className="h-auto gap-1 bg-transparent p-0">
        {tabs.map(({ key, label }) => (
          <TabsTrigger
            key={key}
            value={key}
            className="gap-2 data-[state=active]:bg-card data-[state=active]:text-foreground"
          >
            {label}
            {counts[key] > 0 && (
              <Badge
                variant="secondary"
                className="h-5 min-w-5 px-1 text-xs tabular-nums"
              >
                {counts[key]}
              </Badge>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
