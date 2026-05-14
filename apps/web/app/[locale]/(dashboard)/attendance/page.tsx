import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { ApiError } from '@/lib/api/client';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { ATTENDANCE_MAX_RANGE_DAYS, toYmd } from '@/lib/date';
import { Skeleton } from '@/components/ui/skeleton';
import { AttendancePageClient } from './attendance-page-client';
import type {
  AdminAttendanceStatsResponse,
  ApiResponse,
  AttendanceResource,
  PaginationMeta,
} from '@hrm/types';

/**
 * Skeleton shown while the client component initializes. Required for the
 * `<Suspense>` boundary that wraps `AttendancePageClient` (it calls
 * `useSearchParams()`, which Next 15 forbids outside a Suspense boundary
 * during static optimization).
 */
function AttendancePageSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-9 w-64" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <Skeleton className="h-10 w-full max-w-3xl" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Empty fallback used when we render the page in forbidden mode. */
const EMPTY_LIST: { data: AttendanceResource[]; meta: PaginationMeta } = {
  data: [],
  meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
};

export default async function AttendancePage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  const sp = await searchParams;

  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

  const dateFrom = (sp.date_from as string) || toYmd(monthStart);
  let dateTo = (sp.date_to as string) || toYmd(today);

  // Clamp to 366 days server-side too (defense-in-depth).
  const fromDate = new Date(dateFrom);
  const toDate = new Date(dateTo);
  const days = Math.round((toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24));
  if (days > ATTENDANCE_MAX_RANGE_DAYS) {
    const clamped = new Date(fromDate);
    clamped.setDate(clamped.getDate() + ATTENDANCE_MAX_RANGE_DAYS);
    dateTo = toYmd(clamped);
  }

  const employeeId = sp.employee_id as string | undefined;
  const departmentId = sp.department_id as string | undefined;
  const perPageRaw = Number((sp.per_page as string) || 20);
  const perPage = [10, 20, 50].includes(perPageRaw) ? perPageRaw : 20;
  const page = Math.max(1, Number((sp.page as string) || 1));
  const sortBy = sp.sort_by === 'created_at' ? 'created_at' : 'date';
  const sortOrder = sp.sort_order === 'asc' ? 'asc' : 'desc';

  const qs = new URLSearchParams();
  qs.set('date_from', dateFrom);
  qs.set('date_to', dateTo);
  if (employeeId) qs.set('employee_id', employeeId);
  if (departmentId) qs.set('department_id', departmentId);
  qs.set('page', String(page));
  qs.set('per_page', String(perPage));
  qs.set('sort_by', sortBy);
  qs.set('sort_order', sortOrder);

  // Fetch list + stats in parallel. Stats may 403 if the admin lacks
  // `attendance.view-reports`; we tolerate that and pass null.
  let initialList: { data: AttendanceResource[]; meta: PaginationMeta };
  let initialStats: AdminAttendanceStatsResponse | null = null;

  try {
    const [listRes, statsRes] = await Promise.allSettled([
      serverApiFetch<ApiResponse<AttendanceResource[]> & { meta: PaginationMeta }>(
        `/admin/attendance?${qs}`,
        {},
        locale,
      ),
      serverApiFetch<ApiResponse<AdminAttendanceStatsResponse>>(
        '/admin/attendance/stats',
        {},
        locale,
      ),
    ]);

    if (listRes.status === 'rejected') {
      const err = listRes.reason;
      // Render in-place forbidden state instead of redirecting. A redirect to
      // `?error=forbidden` + client-side strip would cause an infinite loop
      // for admins who lack ATTENDANCE_VIEW entirely (server keeps 403'ing).
      if (err instanceof ApiError && err.status === 403) {
        return (
          <Suspense fallback={<AttendancePageSkeleton />}>
            <AttendancePageClient initialList={EMPTY_LIST} initialStats={null} forbidden />
          </Suspense>
        );
      }
      throw err;
    }
    initialList = { data: listRes.value.data ?? [], meta: listRes.value.meta! };

    if (statsRes.status === 'fulfilled') {
      initialStats = statsRes.value.data ?? null;
    }
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      redirect(`/${locale}/login`);
    }
    throw err;
  }

  return (
    <Suspense fallback={<AttendancePageSkeleton />}>
      <AttendancePageClient initialList={initialList} initialStats={initialStats} />
    </Suspense>
  );
}
