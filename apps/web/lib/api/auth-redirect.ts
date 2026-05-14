import { redirect } from 'next/navigation';
import { ApiError } from './client';

/**
 * Server-component helper — handle the auth-error branch of an `apiFetch`
 * failure. On 401, redirects to `/${locale}/login` (which `next/navigation`
 * implements via a thrown sentinel, so the caller MUST let this throw — do not
 * wrap in another try/catch).
 *
 * On any non-`ApiError` or non-401 error, this is a no-op and the caller is
 * responsible for surfacing it (typically by falling through with `undefined`
 * initial data so the client component retries the query and renders its own
 * error UI).
 *
 * Usage:
 *   try {
 *     initialList = await serverApiFetch(...);
 *   } catch (err) {
 *     handleServerAuthError(err, locale);
 *     // 5xx / 403 / network errors fall through here; render with no
 *     // initial data and let the client retry.
 *   }
 */
export function handleServerAuthError(err: unknown, locale: string): void {
  if (err instanceof ApiError && err.status === 401) {
    redirect(`/${locale}/login`);
  }
}
