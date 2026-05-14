export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV !== 'production'
    ? 'http://localhost:3001/api/v1'
    : (() => {
        throw new Error('NEXT_PUBLIC_API_URL is not set');
      })());

type Role = 'admin' | 'employee';

// De-duplicates concurrent 401s per role — refresh tokens are single-use so only one call
// per role must win. Admin and employee refreshes are independent so they don't share state.
const refreshPromises: { admin: Promise<boolean> | null; employee: Promise<boolean> | null } = {
  admin: null,
  employee: null,
};

function getLocale(): string {
  return typeof document !== 'undefined' ? document.documentElement.lang || 'en' : 'en';
}

function detectRole(): Role {
  if (typeof window === 'undefined') return 'admin';
  return window.location.pathname.includes('/portal') ? 'employee' : 'admin';
}

function refreshPath(role: Role): string {
  return role === 'admin' ? '/auth/admin/refresh' : '/auth/employee/refresh';
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors?: Record<string, string[]>
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function parseErrorBody(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => ({ message: 'Request failed' }))) as {
    message?: string;
    errors?: Record<string, string[]>;
  };
  return new ApiError(res.status, body.message ?? 'Request failed', body.errors);
}

function redirectToLogin(resolvedLocale: string): void {
  if (typeof window === 'undefined') return;
  const isPortal = window.location.pathname.includes('/portal');
  window.location.href = isPortal
    ? `/${resolvedLocale}/portal/login`
    : `/${resolvedLocale}/login`;
}

const REQUEST_TIMEOUT_MS = 30_000;

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  locale?: string
): Promise<T> {
  if (typeof window === 'undefined' && !locale) {
    throw new Error(
      `apiFetch called server-side without a locale. ` +
      `Pass locale as the third argument: apiFetch(path, options, await getLocale())`
    );
  }

  const resolvedLocale = locale ?? getLocale();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    Accept: 'application/json',
    'Accept-Language': resolvedLocale,
    ...(options.headers as Record<string, string>),
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: 'include',
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(408, 'Request timed out');
    }
    throw err;
  }
  clearTimeout(timeoutId);

  if (res.status === 401) {
    const role = detectRole();
    if (!refreshPromises[role]) {
      refreshPromises[role] = fetch(`${API_BASE}${refreshPath(role)}`, {
        method: 'POST',
        credentials: 'include',
      })
        .then((r) => r.ok)
        .finally(() => {
          refreshPromises[role] = null;
        });
    }

    const refreshed = await refreshPromises[role];

    if (refreshed) {
      const retryController = new AbortController();
      const retryTimeoutId = setTimeout(() => retryController.abort(), REQUEST_TIMEOUT_MS);
      let retryRes: Response;
      try {
        retryRes = await fetch(`${API_BASE}${path}`, {
          ...options,
          credentials: 'include',
          headers,
          signal: retryController.signal,
        });
      } finally {
        clearTimeout(retryTimeoutId);
      }
      if (retryRes.ok) {
        return retryRes.json() as Promise<T>;
      }
      // Retry returned a real error (e.g. 422, 500) — surface it, don't redirect.
      throw await parseErrorBody(retryRes);
    }

    redirectToLogin(resolvedLocale);
    throw new ApiError(401, 'Unauthenticated');
  }

  if (!res.ok) {
    throw await parseErrorBody(res);
  }

  return res.json() as Promise<T>;
}
