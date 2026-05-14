'use client';

import { useEffect } from 'react';
import { usePublicSettings } from '@/lib/hooks/dashboard/useSettings';
import { SidebarProvider } from './SidebarContext';

interface DashboardShellClientProps {
  children: React.ReactNode;
}

export function DashboardShellClient({ children }: DashboardShellClientProps) {
  const { data: publicSettings } = usePublicSettings();
  const primaryColor = publicSettings?.primary_color;

  // Known limitation: on hard reload the design system's compiled `--primary`
  // (oklch default) renders for a single frame before this effect overrides
  // it with the brand color. Removing the flash would require inlining a
  // <style> tag in the RSC layout with the server-fetched color — not worth
  // the complexity for v1. Live SPA navigation has no flash.
  useEffect(() => {
    if (!primaryColor) return;
    const root = document.documentElement;
    const previous = root.style.getPropertyValue('--primary');
    root.style.setProperty('--primary', primaryColor);
    return () => {
      if (previous) root.style.setProperty('--primary', previous);
      else root.style.removeProperty('--primary');
    };
  }, [primaryColor]);

  return <SidebarProvider>{children}</SidebarProvider>;
}
