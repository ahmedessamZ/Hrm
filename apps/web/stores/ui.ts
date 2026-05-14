import { create } from 'zustand';
import { toast } from 'sonner';

type ToastVariant = 'success' | 'error' | 'info' | 'warning';

interface ToastInput {
  variant: ToastVariant;
  title: string;
  description?: string;
}

type UIActions = {
  pushToast: (t: ToastInput) => void;
};

export const useUIStore = create<UIActions>()(() => ({
  pushToast: (t) => {
    const opts = t.description ? { description: t.description } : undefined;
    if (t.variant === 'success') toast.success(t.title, opts);
    else if (t.variant === 'error') toast.error(t.title, opts);
    else if (t.variant === 'warning') toast.warning(t.title, opts);
    else toast.info(t.title, opts);
  },
}));
