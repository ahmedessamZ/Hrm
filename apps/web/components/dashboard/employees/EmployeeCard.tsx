'use client';

import { useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { Pencil, Mail, Phone, Calendar } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { useUpdateEmployee } from '@/lib/hooks/dashboard/useEmployees';
import { useUIStore } from '@/stores/ui';
import { formatDate } from '@/lib/date';
import { getInitials } from '@/lib/format';
import { EmployeeStatus } from '@hrm/types';
import type { EmployeeResource } from '@hrm/types';

interface EmployeeCardProps {
  employee: EmployeeResource;
}

export function EmployeeCard({ employee }: EmployeeCardProps) {
  const t = useTranslations('employees');
  const locale = useLocale();
  const router = useRouter();
  const pushToast = useUIStore((s) => s.pushToast);
  const updateMutation = useUpdateEmployee(employee.id);

  const isActive = employee.status === 'active' || employee.status === 'probation';
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleStatusToggle = () => {
    const newStatus = isActive ? EmployeeStatus.Inactive : EmployeeStatus.Active;
    updateMutation.mutate(
      { status: newStatus },
      {
        onSuccess: () => {
          setConfirmOpen(false);
          pushToast({
            variant: 'success',
            title: isActive ? t('deactivate.success') : t('activate.success'),
          });
        },
        onError: () => {
          pushToast({
            variant: 'error',
            title: isActive ? t('deactivate.error') : t('activate.error'),
          });
        },
      }
    );
  };

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <Avatar className="h-16 w-16 shrink-0">
            <AvatarImage src={employee.avatar?.url ?? undefined} alt={employee.name} />
            <AvatarFallback className="text-lg">{getInitials(employee.name)}</AvatarFallback>
          </Avatar>

          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold">{employee.name}</h2>
              <Badge variant="outline" className="font-mono text-xs">
                {employee.employee_id}
              </Badge>
              <StatusBadge
                status={employee.status}
                label={t(`status.${employee.status}`)}
              />
            </div>

            <p className="text-sm text-muted-foreground">
              {[employee.department?.name, employee.position?.name].filter(Boolean).join(' · ')}
            </p>

            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
              {employee.email && (
                <span className="flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" />
                  {employee.email}
                </span>
              )}
              {employee.phone && (
                <span className="flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" />
                  {employee.phone}
                </span>
              )}
              {employee.company_date_of_joining && (
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {formatDate(employee.company_date_of_joining, locale)}
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push(`/employees/${employee.id}/edit`)}
            >
              <Pencil className="me-2 h-4 w-4" />
              {t('actions.edit')}
            </Button>
            <Button
              variant={isActive ? 'destructive' : 'default'}
              size="sm"
              onClick={() => setConfirmOpen(true)}
              disabled={updateMutation.isPending}
            >
              {isActive ? t('actions.deactivate') : t('actions.activate')}
            </Button>
          </div>
        </div>
      </CardContent>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(o) => !updateMutation.isPending && setConfirmOpen(o)}
        title={isActive ? t('deactivate.confirm_title') : t('activate.confirm_title')}
        description={
          isActive ? t('deactivate.confirm_description') : t('activate.confirm_description')
        }
        variant={isActive ? 'destructive' : 'default'}
        onConfirm={handleStatusToggle}
        isLoading={updateMutation.isPending}
      />
    </Card>
  );
}

export function EmployeeCardSkeleton() {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex gap-4">
          <Skeleton className="h-16 w-16 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-64" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
