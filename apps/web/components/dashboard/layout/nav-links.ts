import {
  LayoutDashboard,
  Users,
  Clock,
  FileText,
  Briefcase,
  Package,
  FolderOpen,
  HeartPulse,
  CalendarDays,
  Bell,
  Settings,
  Building2,
  IdCard,
  QrCode,
  Palmtree,
  CalendarCheck,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';

export type NavLink = { key: string; href: string; icon: LucideIcon };
export type NavGroup = { groupKey: string; links: readonly NavLink[] };

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    groupKey: 'workspace',
    links: [
      { key: 'overview',   href: '/',           icon: LayoutDashboard },
      { key: 'employees',  href: '/employees',  icon: Users },
      { key: 'attendance', href: '/attendance', icon: Clock },
    ],
  },
  {
    groupKey: 'organization',
    links: [
      { key: 'departments', href: '/departments', icon: Building2 },
      { key: 'positions',   href: '/positions',   icon: IdCard },
    ],
  },
  {
    groupKey: 'leave',
    links: [
      { key: 'requests',          href: '/requests',                    icon: FileText     },
      { key: 'vacation_types',    href: '/requests/vacation-types',     icon: Palmtree     },
      { key: 'attendance_types',  href: '/requests/attendance-types',   icon: CalendarCheck },
    ],
  },
  {
    groupKey: 'operations',
    links: [
      { key: 'recruitment',       href: '/recruitment',       icon: Briefcase   },
      { key: 'assets',            href: '/assets',            icon: Package     },
      { key: 'documents',         href: '/documents',         icon: FolderOpen  },
      { key: 'medical_insurance', href: '/medical-insurance', icon: HeartPulse  },
      { key: 'holidays',          href: '/holidays',          icon: CalendarDays },
      { key: 'notifications',     href: '/notifications',     icon: Bell        },
      { key: 'qr_codes',          href: '/qr-codes',          icon: QrCode      },
    ],
  },
  {
    groupKey: 'integrations',
    links: [
      { key: 'azure', href: '/azure', icon: ShieldCheck },
    ],
  },
  {
    groupKey: 'system',
    links: [
      { key: 'settings', href: '/settings', icon: Settings },
    ],
  },
] as const;

/** Flat list kept for backwards-compat with any code that still reads it. */
export const NAV_LINKS = NAV_GROUPS.flatMap((g) => g.links);
