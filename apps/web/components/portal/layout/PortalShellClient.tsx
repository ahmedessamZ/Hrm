'use client';

import { useEffect } from 'react';
import type { EmployeeProfile } from '@hrm/types';
import { usePortalAuthStore } from '@/stores/portalAuth';

interface PortalShellClientProps {
  employee: EmployeeProfile;
  jiraEnabled?: boolean;
  children: React.ReactNode;
}

export function PortalShellClient({ employee, children }: PortalShellClientProps) {
  // Hydrate after mount. Downstream components (PortalTopNav, PortalSidebar)
  // already guard on `employee == null`, so the one-paint flash before the
  // effect fires is harmless. setState during render would violate React's
  // purity contract and trigger StrictMode warnings.
  useEffect(() => {
    usePortalAuthStore.setState({ employee });
  }, [employee]);

  return <>{children}</>;
}
