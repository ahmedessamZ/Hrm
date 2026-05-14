import { create } from 'zustand';
import type { AdminProfile } from '@hrm/types';

type AuthState = {
  user: AdminProfile | null;
};

type AuthActions = {
  setUser: (user: AdminProfile) => void;
  clear: () => void;
};

export const useAuthStore = create<AuthState & AuthActions>()((set) => ({
  user: null,
  setUser: (user) => set({ user }),
  clear: () => set({ user: null }),
}));
