'use client';

import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { Camera } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { EmployeeForm } from './EmployeeForm';
import { useEmployee, useUpdateEmployee, useUploadAvatar } from '@/lib/hooks/dashboard/useEmployees';
import { useUIStore } from '@/stores/ui';
import { getInitials } from '@/lib/format';
import type { UpdateEmployeeDto } from '@hrm/dto';

function AvatarUpload({
  employeeId,
  name,
  avatarUrl,
}: {
  employeeId: string;
  name: string;
  avatarUrl?: string;
}) {
  const t = useTranslations('employees.avatar');
  const uploadMutation = useUploadAvatar(employeeId);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    uploadMutation.mutate(file);
  };

  return (
    <div className="flex items-center gap-4">
      <div className="relative">
        <Avatar className="h-20 w-20">
          <AvatarImage src={avatarUrl} alt={name} />
          <AvatarFallback className="text-xl">{getInitials(name)}</AvatarFallback>
        </Avatar>
        <button
          type="button"
          className="absolute bottom-0 end-0 rounded-full bg-primary p-1.5 text-primary-foreground shadow-sm hover:bg-primary/90"
          onClick={() => inputRef.current?.click()}
          aria-label={t('change')}
        >
          <Camera className="h-3.5 w-3.5" />
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={uploadMutation.isPending}
        >
          {uploadMutation.isPending ? t('uploading') : t('change')}
        </Button>
      </div>
    </div>
  );
}

export function EmployeeEditContent({ id }: { id: string }) {
  const t = useTranslations('employees');
  const router = useRouter();
  const pushToast = useUIStore((s) => s.pushToast);

  const { data: employee, isLoading } = useEmployee(id);
  const updateMutation = useUpdateEmployee(id);

  const handleSubmit = (data: UpdateEmployeeDto) => {
    updateMutation.mutate(data, {
      onSuccess: () => {
        pushToast({ variant: 'success', title: t('edit.success') });
        router.push(`/employees/${id}`);
      },
      onError: () => {
        pushToast({ variant: 'error', title: t('edit.error') });
      },
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="flex items-center justify-center py-16">
        <p className="text-muted-foreground">{t('not_found')}</p>
      </div>
    );
  }

  const defaultValues: Partial<UpdateEmployeeDto> = {
    name: employee.name,
    email: employee.email,
    phone: employee.phone,
    personal_email: employee.personal_email ?? undefined,
    business_phone: employee.business_phone ?? undefined,
    national_id: employee.national_id ?? undefined,
    date_of_birth: employee.date_of_birth ?? undefined,
    gender: employee.gender,
    marital_status: employee.marital_status ?? undefined,
    department_id: employee.department?.id,
    position_id: employee.position?.id,
    level: employee.level,
    contract_type: employee.contract_type,
    company_date_of_joining: employee.company_date_of_joining,
    reporting_to: employee.manager?.id ?? undefined,
    social_insurance_status: employee.social_insurance_status ?? undefined,
    social_insurance_number: employee.social_insurance_number ?? undefined,
    address: employee.address ?? undefined,
    emergency_contact_name: employee.emergency_contact_name ?? undefined,
    emergency_contact_phone: employee.emergency_contact_phone ?? undefined,
    emergency_contact_relation: employee.emergency_contact_relation ?? undefined,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('edit.title')}</h1>
        <p className="text-muted-foreground">{t('edit.subtitle')}</p>
      </div>

      <AvatarUpload
        employeeId={employee.id}
        name={employee.name}
        avatarUrl={employee.avatar?.url ?? undefined}
      />

      <EmployeeForm
        mode="edit"
        defaultValues={defaultValues}
        onSubmit={handleSubmit}
        isLoading={updateMutation.isPending}
      />
    </div>
  );
}
