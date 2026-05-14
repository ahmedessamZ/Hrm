import { cache } from 'react';
import type { AdminProfile, ApiResponse } from '@hrm/types';
import { serverApiFetch } from './server-fetch';
import { ApiError } from './client';

export const getCurrentAdmin = cache(async (locale: string): Promise<AdminProfile | null> => {
  try {
    const res = await serverApiFetch<ApiResponse<AdminProfile>>('/auth/admin/me', {}, locale);
    return res.data;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
});
