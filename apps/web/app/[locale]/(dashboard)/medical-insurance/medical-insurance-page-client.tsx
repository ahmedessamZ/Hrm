'use client';

import { useCallback, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter, usePathname } from '@/i18n/navigation';
import { Plus, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SearchInput } from '@/components/shared/SearchInput';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { MedicalRecordStats } from '@/components/dashboard/medical-insurance/MedicalRecordStats';
import { MedicalRecordFilterChips } from '@/components/dashboard/medical-insurance/MedicalRecordFilterChips';
import { MedicalRecordTable } from '@/components/dashboard/medical-insurance/MedicalRecordTable';
import { MedicalRecordForm } from '@/components/dashboard/medical-insurance/MedicalRecordForm';
import {
  useDeleteMedicalRecord,
  useMedicalRecordStats,
} from '@/lib/hooks/dashboard/useMedicalRecords';
import type { MedicalRecordFilters } from '@/lib/api/dashboard/medical-records';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type {
  InsuranceRelation,
  MedicalRecordResource,
  PaginatedResponse,
} from '@hrm/types';

interface Props {
  initialList?: PaginatedResponse<MedicalRecordResource>;
  initialFilters: MedicalRecordFilters;
}

const SORT_OPTIONS: ReadonlyArray<NonNullable<MedicalRecordFilters['sort_by']>> = [
  'created_at',
  'annual_cost',
  'monthly_cost',
  'activation_date',
];

const RELATIONS: InsuranceRelation[] = ['self', 'spouse', 'child', 'parent'];

export function MedicalInsurancePageClient({
  initialList,
  initialFilters,
}: Props) {
  const t = useTranslations('medicalInsurance');
  const tRelation = useTranslations('medicalInsurance.relation');
  const tSort = useTranslations('medicalInsurance.sort');
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();

  const [filters, setFilters] = useState<MedicalRecordFilters>(initialFilters);
  const [search, setSearch] = useState(initialFilters.search ?? '');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MedicalRecordResource | null>(null);
  const [deleting, setDeleting] = useState<MedicalRecordResource | null>(null);

  const deleteMutation = useDeleteMedicalRecord();
  const { data: stats } = useMedicalRecordStats();

  const syncUrl = useCallback(
    (next: MedicalRecordFilters) => {
      const qs = new URLSearchParams();
      if (next.search) qs.set('search', next.search);
      if (next.insurance_status) qs.set('status', next.insurance_status);
      if (next.insurance_relation) qs.set('relation', next.insurance_relation);
      if (next.sort_by) qs.set('sort_by', next.sort_by);
      if (next.sort_order) qs.set('sort_order', next.sort_order);
      if (next.page && next.page > 1) qs.set('page', String(next.page));
      if (next.limit && next.limit !== 15) qs.set('limit', String(next.limit));
      const query = qs.toString();
      startTransition(() => {
        router.replace(query ? `${pathname}?${query}` : pathname);
      });
    },
    [pathname, router],
  );

  const updateFilters = useCallback(
    (next: MedicalRecordFilters) => {
      setFilters(next);
      syncUrl(next);
    },
    [syncUrl],
  );

  const handleSearchChange = (value: string) => {
    setSearch(value);
    updateFilters({ ...filters, search: value || undefined, page: 1 });
  };

  const handleStatusChip = (
    next: MedicalRecordFilters['insurance_status'] | null,
  ) => {
    updateFilters({
      ...filters,
      insurance_status: next ?? undefined,
      page: 1,
    });
  };

  const handleRelationFilter = (next: string | null) => {
    if (next === null) return;
    updateFilters({
      ...filters,
      insurance_relation:
        next === 'all' ? undefined : (next as InsuranceRelation),
      page: 1,
    });
  };

  const handleSortChange = (next: string | null) => {
    if (next === null) return;
    updateFilters({
      ...filters,
      sort_by: next as MedicalRecordFilters['sort_by'],
      sort_order: filters.sort_order ?? 'desc',
      page: 1,
    });
  };

  const handleAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const handleEdit = (record: MedicalRecordResource) => {
    setEditing(record);
    setFormOpen(true);
  };

  const handleDelete = (record: MedicalRecordResource) => {
    setDeleting(record);
  };

  const handleConfirmDelete = () => {
    if (!deleting) return;
    deleteMutation.mutate(deleting.id, {
      onSuccess: () => setDeleting(null),
    });
  };

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-baseline md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
          <p className="text-muted-foreground text-sm">
            {t('subtitle', {
              count: stats?.total ?? 0,
              employees:
                // For now, we approximate "employees covered" as total records
                // (the backend doesn't distinguish — every record references
                // an employee but a single employee may have several).
                stats?.total ?? 0,
            })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Export CSV — non-functional in v1 per spec.md Out of scope. */}
          <Button variant="outline" disabled aria-disabled="true">
            <Download className="me-2 h-4 w-4" />
            {t('exportCsv')}
          </Button>
          <Button onClick={handleAdd}>
            <Plus className="me-2 h-4 w-4" />
            {t('add')}
          </Button>
        </div>
      </div>

      {/* Stat tiles */}
      <MedicalRecordStats />

      {/* Chip-row filter (status) */}
      <MedicalRecordFilterChips
        value={filters.insurance_status ?? null}
        onChange={handleStatusChip}
      />

      {/* Toolbar — search + sort + relation filter */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
          <div className="md:w-80">
            <SearchInput
              value={search}
              onChange={handleSearchChange}
              placeholder={t('search')}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 md:ms-auto">
            {/* Sort */}
            <Select
              value={filters.sort_by ?? 'created_at'}
              onValueChange={handleSortChange}
            >
              <SelectTrigger className="w-[180px]" aria-label={tSort('label')}>
                <SelectValue placeholder={tSort('label')} />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((key) => (
                  <SelectItem key={key} value={key}>
                    {tSort(key)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Relation filter */}
            <Select
              value={filters.insurance_relation ?? 'all'}
              onValueChange={handleRelationFilter}
            >
              <SelectTrigger
                className="w-[160px]"
                aria-label={t('filters.relation')}
              >
                <SelectValue placeholder={t('filters.relation')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('filters.allRelations')}</SelectItem>
                {RELATIONS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {tRelation(r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {/* Table + mobile cards + pagination */}
      <MedicalRecordTable
        filters={filters}
        onFiltersChange={updateFilters}
        onEdit={handleEdit}
        onDelete={handleDelete}
        initialList={initialList}
        initialFilters={initialFilters}
      />

      {/* Form dialog (create + edit) */}
      <MedicalRecordForm
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditing(null);
        }}
        record={editing}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t('delete.title')}
        description={
          deleting
            ? t('delete.message', {
                name: deleting.employee.name,
                relation: tRelation(deleting.insurance_relation),
              })
            : ''
        }
        confirmLabel={t('delete.confirm')}
        variant="destructive"
        onConfirm={handleConfirmDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
