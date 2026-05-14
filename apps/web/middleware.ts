import createIntlMiddleware from 'next-intl/middleware';
import { type NextRequest, NextResponse } from 'next/server';
import { routing } from './i18n/routing';

const intlMiddleware = createIntlMiddleware(routing);
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

type Role = 'admin' | 'employee';

interface SilentRefreshResult {
  setCookies: string[];
  newAccessToken: string | null;
  newRefreshToken: string | null;
}

function cookieNames(role: Role): { access: string; refresh: string } {
  return role === 'admin'
    ? { access: 'hrm_admin_access_token', refresh: 'hrm_admin_refresh_token' }
    : { access: 'hrm_employee_access_token', refresh: 'hrm_employee_refresh_token' };
}

function refreshPath(role: Role): string {
  return role === 'admin' ? '/auth/admin/refresh' : '/auth/employee/refresh';
}

async function silentRefresh(role: Role, refreshTokenValue: string): Promise<SilentRefreshResult | null> {
  const names = cookieNames(role);
  try {
    const res = await fetch(`${API_BASE}${refreshPath(role)}`, {
      method: 'POST',
      headers: { Cookie: `${names.refresh}=${refreshTokenValue}` },
    });
    if (!res.ok) return null;

    const setCookies = res.headers.getSetCookie();
    if (setCookies.length === 0) return null;

    const extract = (name: string): string | null => {
      for (const h of setCookies) {
        const m = h.match(new RegExp(`^${name}=([^;]+)`));
        if (m) return m[1];
      }
      return null;
    };

    return {
      setCookies,
      newAccessToken: extract(names.access),
      newRefreshToken: extract(names.refresh),
    };
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const localeMatch = pathname.match(/^\/(en|ar)(\/|$)/);
  const locale = localeMatch
    ? localeMatch[1]
    : request.headers.get('accept-language')?.startsWith('ar')
      ? 'ar'
      : 'en';
  const pathWithoutLocale = localeMatch
    ? pathname.slice(locale.length + 1)
    : pathname;

  const isPortal = pathWithoutLocale.startsWith('/portal');
  const role: Role = isPortal ? 'employee' : 'admin';
  const names = cookieNames(role);
  const accessToken = request.cookies.get(names.access);
  const refreshToken = request.cookies.get(names.refresh);

  const isAuthPage = isPortal
    ? (pathWithoutLocale.startsWith('/portal/login') ||
       pathWithoutLocale.startsWith('/portal/forgot-password') ||
       pathWithoutLocale.startsWith('/portal/reset-password'))
    : (pathWithoutLocale === '/login' ||
       pathWithoutLocale.startsWith('/login/') ||
       pathWithoutLocale.startsWith('/forgot-password') ||
       pathWithoutLocale.startsWith('/reset-password'));

  const loginPath = isPortal ? `/${locale}/portal/login` : `/${locale}/login`;
  const homePath = isPortal ? `/${locale}/portal` : `/${locale}`;

  // Already authenticated for THIS portal — bounce off auth pages.
  // Cross-portal cookies don't trigger this (admin token doesn't bounce you off /portal/login).
  if (accessToken && isAuthPage) {
    return NextResponse.redirect(new URL(homePath, request.url));
  }

  // Needs auth — try silent refresh before redirecting to login
  let refreshedCookies: string[] = [];
  let updatedCookieHeader: string | null = null;

  if (!accessToken && !isAuthPage) {
    if (!refreshToken) {
      return NextResponse.redirect(new URL(loginPath, request.url));
    }

    const result = await silentRefresh(role, refreshToken.value);
    if (!result) {
      return NextResponse.redirect(new URL(loginPath, request.url));
    }

    refreshedCookies = result.setCookies;

    // Inject new tokens into the forwarded Cookie header so RSC/cookies() sees them.
    // Only the role's pair is touched — the other portal's cookies (if any) pass through untouched.
    const parts = (request.headers.get('cookie') ?? '')
      .split(';')
      .map((c) => c.trim())
      .filter((c) => !c.startsWith(`${names.access}=`) && !c.startsWith(`${names.refresh}=`));
    if (result.newAccessToken) parts.push(`${names.access}=${result.newAccessToken}`);
    if (result.newRefreshToken) parts.push(`${names.refresh}=${result.newRefreshToken}`);
    updatedCookieHeader = parts.filter(Boolean).join('; ');
  }

  // Forward x-locale on the request headers so RSC can read it via headers()
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-locale', locale);
  if (updatedCookieHeader !== null) {
    requestHeaders.set('cookie', updatedCookieHeader);
  }

  const intlResponse = intlMiddleware(request);

  // Redirects don't render RSC — return as-is (still attach any refresh cookies)
  if (intlResponse.status >= 300) {
    for (const cookie of refreshedCookies) {
      intlResponse.headers.append('set-cookie', cookie);
    }
    return intlResponse;
  }

  // Pass-through: create NextResponse.next() with the modified request headers,
  // then copy intlMiddleware's response headers (cookies, x-next-intl-*, etc.)
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  intlResponse.headers.forEach((value, key) => {
    response.headers.set(key, value);
  });
  for (const cookie of refreshedCookies) {
    response.headers.append('set-cookie', cookie);
  }
  return response;
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon\\.ico|uploads).*)'],
};
