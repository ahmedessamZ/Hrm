export interface UserWithRoles {
  id: string;
  type: 'admin' | 'employee';
  roles: string[];
}

export interface RoleWithPermissions {
  id: string;
  name: string;
  permissions: string[];
}
