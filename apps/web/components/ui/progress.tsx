'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

function Progress({
  className,
  value,
  ...props
}: React.ComponentProps<'div'> & { value?: number }) {
  return (
    <div
      data-slot="progress"
      role="progressbar"
      aria-valuenow={value ?? 0}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('relative h-2 w-full overflow-hidden rounded-full bg-primary/20', className)}
      {...props}
    >
      <div
        className="h-full w-full bg-primary transition-all origin-[left_center] rtl:origin-[right_center]"
        style={{ transform: `scaleX(${(value ?? 0) / 100})` }}
      />
    </div>
  );
}

export { Progress };
