import {
  BarChart3,
  Bell,
  Briefcase,
  ClipboardList,
  Clock,
  FileText,
  FolderOpen,
  House,
  User,
  type LucideIcon,
} from 'lucide-react';

export type PortalNavItem = {
  href:
    | '/portal'
    | '/portal/attendance'
    | '/portal/requests'
    | '/portal/balance'
    | '/portal/documents'
    | '/portal/assets'
    | '/portal/profile'
    | '/portal/notifications'
    | '/portal/jira';
  labelKey: 'home' | 'attendance' | 'requests' | 'balance' | 'documents' | 'assets' | 'profile' | 'notifications' | 'jira';
  icon: LucideIcon;
};

export const PORTAL_NAV_ITEMS: readonly PortalNavItem[] = [
  { href: '/portal',               labelKey: 'home',          icon: House      },
  { href: '/portal/attendance',    labelKey: 'attendance',    icon: Clock      },
  { href: '/portal/requests',      labelKey: 'requests',      icon: FileText   },
  { href: '/portal/balance',       labelKey: 'balance',       icon: BarChart3  },
  { href: '/portal/documents',     labelKey: 'documents',     icon: FolderOpen },
  { href: '/portal/assets',        labelKey: 'assets',        icon: Briefcase  },
  { href: '/portal/profile',       labelKey: 'profile',       icon: User       },
  { href: '/portal/notifications', labelKey: 'notifications', icon: Bell       },
] as const;

export const PORTAL_JIRA_NAV_ITEM: PortalNavItem = {
  href: '/portal/jira',
  labelKey: 'jira',
  icon: ClipboardList,
};
