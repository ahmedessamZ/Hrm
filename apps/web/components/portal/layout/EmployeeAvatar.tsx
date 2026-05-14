'use client';

import type { EmployeeProfile } from '@hrm/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getInitials } from '@/lib/format';
import { cn } from '@/lib/utils';

type Size = 32 | 40 | 64 | 96;

const sizeClass: Record<Size, string> = {
  32: 'h-8 w-8 text-sm',
  40: 'h-10 w-10 text-base',
  64: 'h-16 w-16 text-2xl',
  96: 'h-24 w-24 text-3xl',
};

interface EmployeeAvatarProps {
  employee: Pick<EmployeeProfile, 'name' | 'avatarUrl'>;
  size: Size;
  className?: string;
}

export function EmployeeAvatar({ employee, size, className }: EmployeeAvatarProps) {
  const initials = getInitials(employee.name);
  return (
    <Avatar className={cn(sizeClass[size], className)}>
      {employee.avatarUrl ? (
        <AvatarImage src={employee.avatarUrl} alt={employee.name} />
      ) : null}
      <AvatarFallback>{initials}</AvatarFallback>
    </Avatar>
  );
}
