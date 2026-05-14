import { create } from 'zustand';
import type { EmployeeProfile } from '@hrm/types';

type PortalAuthState = {
  employee: EmployeeProfile | null;
};

type PortalAuthActions = {
  setEmployee: (employee: EmployeeProfile) => void;
  clear: () => void;
};

export const usePortalAuthStore = create<PortalAuthState & PortalAuthActions>()((set) => ({
  employee: null,
  setEmployee: (employee) => set({ employee }),
  clear: () => set({ employee: null }),
}));
