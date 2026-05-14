import { getLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import type { ApiResponse, EmployeeProfile, PublicSettingsResource } from '@hrm/types';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { ApiError } from '@/lib/api/client';
import { PortalShellClient } from '@/components/portal/layout/PortalShellClient';
import { PortalTopNav } from '@/components/portal/layout/PortalTopNav';
import { PortalSidebar } from '@/components/portal/layout/PortalSidebar';

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();

  let employee: EmployeeProfile | null = null;
  try {
    const response = await serverApiFetch<ApiResponse<EmployeeProfile>>(
      '/employee/profile',
      {},
      locale
    );
    employee = response.data;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      // fall through to redirect below
    } else {
      throw err;
    }
  }

  if (!employee) {
    redirect(`/${locale}/portal/login`);
  }

  let jiraEnabled = false;
  try {
    const settings = await serverApiFetch<ApiResponse<PublicSettingsResource>>(
      '/settings/public',
      {},
      locale
    );
    jiraEnabled = settings.data?.jira_enabled ?? false;
  } catch {
    // non-critical — Jira nav item stays hidden on error
  }

  return (
    <PortalShellClient employee={employee} jiraEnabled={jiraEnabled}>
      <div className="flex min-h-screen">
        <PortalSidebar jiraEnabled={jiraEnabled} />
        <div className="flex flex-1 flex-col min-w-0">
          <PortalTopNav />
          <main className="flex-1 p-4 lg:p-6">{children}</main>
        </div>
      </div>
    </PortalShellClient>
  );
}
