import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { RequestsPageClient } from './requests-page-client';

function RequestsPageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <Skeleton className="h-10 w-full max-w-lg" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

export default function RequestsPage() {
  return (
    <Suspense fallback={<RequestsPageSkeleton />}>
      <RequestsPageClient />
    </Suspense>
  );
}
