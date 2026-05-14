import { Suspense } from 'react';
import { DashboardShellClient } from '@/components/dashboard/layout/DashboardShellClient';
import { MobileSidebar } from '@/components/dashboard/layout/MobileSidebar';
import { Sidebar } from '@/components/dashboard/layout/Sidebar';
import { AuthGatedTopNav, TopNavSkeleton } from '@/components/dashboard/layout/AuthGatedTopNav';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <DashboardShellClient>
      <div className="flex h-screen overflow-hidden">
        <Sidebar className="hidden lg:flex" />
        <MobileSidebar />
        <div className="flex flex-1 flex-col min-w-0">
          <Suspense fallback={<TopNavSkeleton />}>
            <AuthGatedTopNav />
          </Suspense>
          <main className="flex-1 overflow-y-auto p-6">{children}</main>
        </div>
      </div>
    </DashboardShellClient>
  );
}
