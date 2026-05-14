'use client';

import { useState } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { useTranslations } from 'next-intl';
import { LogOut } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import { usePortalLogout } from '@/lib/hooks/portal/usePortalAuth';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { cn } from '@/lib/utils';

const logoutButtonVariants = cva('w-full min-h-11', {
  variants: {
    variant: {
      // Full-width prominent button (e.g. M31 Profile page)
      full: '',
      // Compact ghost+icon row (sidebar footer)
      compact: 'justify-start',
    },
  },
  defaultVariants: { variant: 'compact' },
});

interface LogoutButtonProps extends VariantProps<typeof logoutButtonVariants> {
  className?: string;
}

export function LogoutButton({ variant = 'compact', className }: LogoutButtonProps) {
  const tNav = useTranslations('portal.nav');
  const tAuth = useTranslations('portal.auth');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const logout = usePortalLogout();
  const [open, setOpen] = useState(false);

  async function handleConfirm() {
    try {
      await logout.mutateAsync();
    } finally {
      // `onSettled` already clears the store and query cache.
      setOpen(false);
      router.replace('/portal/login');
    }
  }

  return (
    <>
      <Button
        type="button"
        variant={variant === 'compact' ? 'ghost' : 'destructive'}
        onClick={() => setOpen(true)}
        className={cn(logoutButtonVariants({ variant }), className)}
      >
        {variant === 'compact' ? <LogOut className="h-4 w-4 me-2" aria-hidden="true" /> : null}
        {tNav('logout')}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={tNav('logout')}
        description={tAuth('logoutConfirm')}
        confirmLabel={tNav('logout')}
        cancelLabel={tCommon('cancel')}
        variant="destructive"
        onConfirm={handleConfirm}
        isLoading={logout.isPending}
      />
    </>
  );
}
