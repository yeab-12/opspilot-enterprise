import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canEditTask,
  hasPermission,
  isRoleAtLeast,
  isSameOrganization,
} from './permissions';

test('SUPER_ADMIN and ORG_ADMIN hold full management permissions', () => {
  assert.equal(hasPermission('SUPER_ADMIN', 'project:delete'), true);
  assert.equal(hasPermission('ORG_ADMIN', 'team:invite'), true);
  assert.equal(hasPermission('ORG_ADMIN', 'org:manage'), true);
});

test('VIEWER is strictly read-only', () => {
  assert.equal(hasPermission('VIEWER', 'org:view'), true);
  assert.equal(hasPermission('VIEWER', 'reports:view'), true);
  assert.equal(hasPermission('VIEWER', 'project:create'), false);
  assert.equal(hasPermission('VIEWER', 'task:create'), false);
  assert.equal(hasPermission('VIEWER', 'incident:create'), false);
  assert.equal(hasPermission('VIEWER', 'reports:export'), false);
});

test('TEAM_MEMBER can edit only assigned tasks while MANAGER can edit any task', () => {
  assert.equal(canEditTask('TEAM_MEMBER', true), true);
  assert.equal(canEditTask('TEAM_MEMBER', false), false);
  assert.equal(canEditTask('MANAGER', false), true);
  assert.equal(canEditTask('VIEWER', true), false);
});

test('role hierarchy and tenant isolation checks', () => {
  assert.equal(isRoleAtLeast('ORG_ADMIN', 'MANAGER'), true);
  assert.equal(isRoleAtLeast('TEAM_MEMBER', 'MANAGER'), false);
  assert.equal(isSameOrganization('org-1', 'org-1'), true);
  assert.equal(isSameOrganization('org-1', 'org-2'), false);
  assert.equal(isSameOrganization('', 'org-1'), false);
});
