import type { Role } from './types.ts';

export type Permission =
  | 'org:manage'
  | 'org:view'
  | 'project:create'
  | 'project:edit'
  | 'project:delete'
  | 'project:archive'
  | 'task:create'
  | 'task:edit_any'
  | 'task:edit_assigned'
  | 'task:delete'
  | 'incident:create'
  | 'incident:manage'
  | 'incident:reopen'
  | 'team:invite'
  | 'team:manage_roles'
  | 'team:deactivate'
  | 'reports:view'
  | 'reports:export';

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  SUPER_ADMIN: [
    'org:manage',
    'org:view',
    'project:create',
    'project:edit',
    'project:delete',
    'project:archive',
    'task:create',
    'task:edit_any',
    'task:edit_assigned',
    'task:delete',
    'incident:create',
    'incident:manage',
    'incident:reopen',
    'team:invite',
    'team:manage_roles',
    'team:deactivate',
    'reports:view',
    'reports:export',
  ],
  ORG_ADMIN: [
    'org:manage',
    'org:view',
    'project:create',
    'project:edit',
    'project:delete',
    'project:archive',
    'task:create',
    'task:edit_any',
    'task:edit_assigned',
    'task:delete',
    'incident:create',
    'incident:manage',
    'incident:reopen',
    'team:invite',
    'team:manage_roles',
    'team:deactivate',
    'reports:view',
    'reports:export',
  ],
  MANAGER: [
    'org:view',
    'project:create',
    'project:edit',
    'project:archive',
    'task:create',
    'task:edit_any',
    'task:edit_assigned',
    'task:delete',
    'incident:create',
    'incident:manage',
    'incident:reopen',
    'reports:view',
    'reports:export',
  ],
  TEAM_MEMBER: [
    'org:view',
    'task:create',
    'task:edit_assigned',
    'incident:create',
    'reports:view',
  ],
  VIEWER: ['org:view', 'reports:view'],
};

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: 'Super Admin',
  ORG_ADMIN: 'Org Admin',
  MANAGER: 'Manager',
  TEAM_MEMBER: 'Team Member',
  VIEWER: 'Viewer',
};

export const ROLE_ORDER: Role[] = [
  'SUPER_ADMIN',
  'ORG_ADMIN',
  'MANAGER',
  'TEAM_MEMBER',
  'VIEWER',
];

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canEditTask(
  role: Role,
  isAssignee: boolean
): boolean {
  if (hasPermission(role, 'task:edit_any')) {
    return true;
  }
  return hasPermission(role, 'task:edit_assigned') && isAssignee;
}

export function isRoleAtLeast(role: Role, minimum: Role): boolean {
  return ROLE_ORDER.indexOf(role) <= ROLE_ORDER.indexOf(minimum);
}

export function isSameOrganization(
  userOrgId: string,
  resourceOrgId: string
): boolean {
  return Boolean(userOrgId) && userOrgId === resourceOrgId;
}
