'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { AzureUserMappingResponse, AzureAuditLogResponse } from '@hrm/types';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';
import { useAzureAuditLogs } from '@/lib/hooks/dashboard/useAzure';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { DeactivateUserModal } from './DeactivateUserModal';
import { AzureLicenseDialog } from './AzureLicenseDialog';
import { AzureManagerDialog } from './AzureManagerDialog';

type Tab = 'overview' | 'licenses' | 'audit';

interface Props {
  user: AzureUserMappingResponse;
}

export function AzureUserDetail({ user }: Props) {
  const t = useTranslations('azure');
  const { can } = usePermission();
  const canManage = can(PERMISSIONS.AZURE_USERS_MANAGE);
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [licenseOpen, setLicenseOpen] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);

  const { data: auditLogs } = useAzureAuditLogs({ mappingId: user.id, limit: 20 });

  const tabs = [
    { id: 'overview' as const, label: t('overview') },
    { id: 'licenses' as const, label: t('licenseTitle') },
    { id: 'audit' as const, label: t('auditLogsTitle') },
  ];

  const accountStatus = user.account_enabled ? 'active' : 'inactive';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold">{user.display_name ?? user.azure_upn}</h2>
          <p className="text-sm text-muted-foreground">{user.azure_upn}</p>
          <StatusBadge status={accountStatus} label={t(`status.${accountStatus}`)} />
        </div>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setManagerOpen(true)}>
              {t('editManager')}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setLicenseOpen(true)}>
              {t('manageLicenses')}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={!user.account_enabled}
              onClick={() => setDeactivateOpen(true)}
            >
              {t('deactivateUser')}
            </Button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-border">
        <nav className="flex gap-1" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab content */}
      {activeTab === 'overview' && (
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div className="space-y-1">
            <dt className="text-muted-foreground">{t('azureObjectIdLabel')}</dt>
            <dd className="font-mono text-xs">{user.azure_object_id}</dd>
          </div>
          <div className="space-y-1">
            <dt className="text-muted-foreground">{t('manageLicenses')}</dt>
            <dd>{t('licenseCount', { count: user.license_count })}</dd>
          </div>
          {user.employee && (
            <>
              <div className="space-y-1">
                <dt className="text-muted-foreground">{t('employeeLabel')}</dt>
                <dd>{user.employee.name}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">{t('departmentLabel')}</dt>
                <dd>{user.employee.department ?? '—'}</dd>
              </div>
            </>
          )}
        </dl>
      )}

      {activeTab === 'licenses' && (
        <div className="space-y-2">
          {user.licenses.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('noLicenses')}</p>
          ) : (
            user.licenses.map((lic) => (
              <div
                key={lic.sku_id}
                className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm"
              >
                <span>{lic.display_name || lic.sku_part_number || lic.sku_id}</span>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="space-y-2">
          {auditLogs?.data?.map((log) => {
            const entry = log as unknown as AzureAuditLogResponse;
            return (
              <div
                key={entry.id}
                className="rounded-md border border-border px-3 py-2 text-sm space-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium capitalize">{entry.operation.replace(/_/g, ' ')}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(entry.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="text-muted-foreground text-xs">
                  {t('auditActor')}: {entry.actor_admin?.name ?? 'System'}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Dialogs */}
      <DeactivateUserModal user={user} open={deactivateOpen} onOpenChange={setDeactivateOpen} />
      <AzureLicenseDialog user={user} open={licenseOpen} onOpenChange={setLicenseOpen} />
      <AzureManagerDialog user={user} open={managerOpen} onOpenChange={setManagerOpen} />
    </div>
  );
}
