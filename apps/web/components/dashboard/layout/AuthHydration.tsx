'use client';

import { useEffect } from 'react';
import type { AdminProfile } from '@hrm/types';
import { useAuthStore } from '@/stores/auth';

export function AuthHydration({ user }: { user: AdminProfile }) {
  const setUser = useAuthStore((s) => s.setUser);
  useEffect(() => {
    setUser(user);
  }, [user, setUser]);
  return null;
}
