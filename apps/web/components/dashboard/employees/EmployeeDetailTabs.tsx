'use client';

import { useTranslations, useLocale } from 'next-intl';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDate, formatDateTime } from '@/lib/date';
import type { EmployeeResource } from '@hrm/types';
import { useAzureSettings, useAzureUserByEmployee } from '@/lib/hooks/dashboard/useAzure';
import { ProvisionAzureForm } from '@/components/dashboard/azure/ProvisionAzureForm';
import { Link } from '@/i18n/navigation';

interface EmployeeDetailTabsProps {
  employee: EmployeeResource;
}

function ProfileField({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium">{value || '—'}</dd>
    </div>
  );
}

function ProfileTab({ employee, locale }: { employee: EmployeeResource; locale: string }) {
  const t = useTranslations('employees');
  const tf = useTranslations('employees.form.fields');
  const td = useTranslations('employees.detail');

  return (
    <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      <div className="sm:col-span-2 lg:col-span-3 pb-2">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
          {t('form.sections.personal')}
        </p>
      </div>

      <ProfileField label={tf('name')} value={employee.name} />
      <ProfileField label={tf('email')} value={employee.email} />
      <ProfileField label={tf('phone')} value={employee.phone} />
      <ProfileField label={tf('personal_email')} value={employee.personal_email} />
      <ProfileField label={tf('business_phone')} value={employee.business_phone} />
      <ProfileField label={tf('national_id')} value={employee.national_id} />
      <ProfileField
        label={tf('date_of_birth')}
        value={employee.date_of_birth ? formatDate(employee.date_of_birth, locale) : null}
      />
      <ProfileField
        label={tf('gender')}
        value={employee.gender ? t(`gender.${employee.gender}`) : null}
      />
      <ProfileField
        label={tf('marital_status')}
        value={employee.marital_status ? t(`marital_status.${employee.marital_status}`) : null}
      />

      <div className="sm:col-span-2 lg:col-span-3 border-t pt-4">
        <p className="text-xs font-semibold text-muted-foreground mb-4 uppercase tracking-wide">
          {t('form.sections.employment')}
        </p>
      </div>

      <ProfileField label={td('employee_id')} value={employee.employee_id} />
      <ProfileField label={td('department')} value={employee.department?.name} />
      <ProfileField label={td('position')} value={employee.position?.name} />
      <ProfileField
        label={tf('level')}
        value={employee.level ? t(`level.${employee.level}`) : null}
      />
      <ProfileField
        label={tf('contract_type')}
        value={employee.contract_type ? t(`contract_type.${employee.contract_type}`) : null}
      />
      <ProfileField
        label={td('joining_date')}
        value={employee.company_date_of_joining ? formatDate(employee.company_date_of_joining, locale) : null}
      />
      <ProfileField
        label={tf('reporting_to')}
        value={employee.manager?.name ?? null}
      />
      <ProfileField
        label={tf('social_insurance_status')}
        value={employee.social_insurance_status ? t(`social_insurance_status.${employee.social_insurance_status}`) : null}
      />
      <ProfileField label={tf('social_insurance_number')} value={employee.social_insurance_number} />

      <div className="sm:col-span-2 lg:col-span-3 border-t pt-4">
        <p className="text-xs font-semibold text-muted-foreground mb-4 uppercase tracking-wide">
          {t('form.sections.contact')}
        </p>
      </div>

      <ProfileField label={tf('address')} value={employee.address} />

      <div className="sm:col-span-2 lg:col-span-3 border-t pt-4">
        <p className="text-xs font-semibold text-muted-foreground mb-4 uppercase tracking-wide">
          {t('form.sections.emergency')}
        </p>
      </div>

      <ProfileField label={tf('emergency_contact_name')} value={employee.emergency_contact_name} />
      <ProfileField label={tf('emergency_contact_phone')} value={employee.emergency_contact_phone} />
      <ProfileField label={tf('emergency_contact_relation')} value={employee.emergency_contact_relation} />

      <div className="sm:col-span-2 lg:col-span-3 border-t pt-4 text-xs text-muted-foreground">
        {formatDateTime(employee.created_at, locale)}
      </div>
    </dl>
  );
}

function AzureTab({ employee }: { employee: EmployeeResource }) {
  const t = useTranslations('azure');
  const tCommon = useTranslations('common');
  const { data: mapping, isLoading } = useAzureUserByEmployee(employee.id);

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">{tCommon('loading')}</p>;
  }

  if (mapping) {
    return (
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div className="space-y-0.5">
            <dt className="text-xs text-muted-foreground">{t('azureObjectIdLabel')}</dt>
            <dd className="font-mono text-xs">{mapping.azure_object_id}</dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-xs text-muted-foreground">{t('upn')}</dt>
            <dd>{mapping.azure_upn}</dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-xs text-muted-foreground">{t('manageLicenses')}</dt>
            <dd>{t('licenseCount', { count: mapping.license_count })}</dd>
          </div>
        </dl>
        <Link href={`/azure/${mapping.id}`} className="text-sm text-primary hover:underline">
          {t('azureTab')} →
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t('notLinked')}</p>
      <ProvisionAzureForm
        employeeId={employee.id}
        defaultDisplayName={employee.name}
        defaultUpn={employee.email}
      />
    </div>
  );
}

export function EmployeeDetailTabs({ employee }: EmployeeDetailTabsProps) {
  const t = useTranslations('employees.detail');
  const locale = useLocale();
  const { data: azureSettings } = useAzureSettings();
  const azureConfigured = !!azureSettings?.tenant_id;

  return (
    <Tabs defaultValue="profile">
      <TabsList className="w-full justify-start overflow-x-auto">
        <TabsTrigger value="profile">{t('tabs.profile')}</TabsTrigger>
        <TabsTrigger value="attendance">{t('tabs.attendance')}</TabsTrigger>
        <TabsTrigger value="requests">{t('tabs.requests')}</TabsTrigger>
        <TabsTrigger value="assets">{t('tabs.assets')}</TabsTrigger>
        <TabsTrigger value="documents">{t('tabs.documents')}</TabsTrigger>
        <TabsTrigger value="medical">{t('tabs.medical')}</TabsTrigger>
        {azureConfigured && <TabsTrigger value="azure">{t('tabs.azure')}</TabsTrigger>}
      </TabsList>

      <TabsContent value="profile" className="pt-6">
        <ProfileTab employee={employee} locale={locale} />
      </TabsContent>

      <TabsContent value="attendance" className="pt-6">
        <p className="text-sm text-muted-foreground">{t('coming_soon')}</p>
      </TabsContent>

      <TabsContent value="requests" className="pt-6">
        <p className="text-sm text-muted-foreground">{t('coming_soon')}</p>
      </TabsContent>

      <TabsContent value="assets" className="pt-6">
        <p className="text-sm text-muted-foreground">{t('coming_soon')}</p>
      </TabsContent>

      <TabsContent value="documents" className="pt-6">
        <p className="text-sm text-muted-foreground">{t('coming_soon')}</p>
      </TabsContent>

      <TabsContent value="medical" className="pt-6">
        <p className="text-sm text-muted-foreground">{t('coming_soon')}</p>
      </TabsContent>

      {azureConfigured && (
        <TabsContent value="azure" className="pt-6">
          <AzureTab employee={employee} />
        </TabsContent>
      )}
    </Tabs>
  );
}
