import { cookies } from 'next/headers';
import { apiFetch } from './client';

/**
 * Server-side only wrapper around apiFetch.
 * Forwards the incoming request cookies to the API so RSC layouts and pages
 * can make authenticated calls. Never import this in a client component.
 */
export async function serverApiFetch<T>(
  path: string,
  options: RequestInit = {},
  locale: string
): Promise<T> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();

  return apiFetch<T>(path, {
    ...options,
    headers: {
      ...(options.headers as Record<string, string>),
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    },
  }, locale);
}
