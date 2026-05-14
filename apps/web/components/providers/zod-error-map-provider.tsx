'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { z } from 'zod';
import { buildZodErrorMap } from '@/lib/zod-error-map';

export function ZodErrorMapProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations('validation');

  // `z.setErrorMap` is a process-global side effect — it replaces Zod's
  // default error formatter for every schema in the bundle. We re-run it
  // whenever the `t` function changes (locale switch) so issue codes resolve
  // through the active locale. Mounted once at the root via app/[locale]/layout.tsx.
  useEffect(() => {
    z.setErrorMap(buildZodErrorMap(t));
  }, [t]);

  return <>{children}</>;
}
