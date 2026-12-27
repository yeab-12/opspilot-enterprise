import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createIncidentSchema,
  createInvitationSchema,
  createProjectSchema,
  createTaskSchema,
} from './schemas';

test('project schema validates required fields and bounds', () => {
  const valid = createProjectSchema.safeParse({
    name: 'Cloud Migration',
    description: 'Move core APIs to europe-west2',
    ownerId: 'm1',
    dueDate: '2027-01-15',
    progress: 40,
  });
  assert.equal(valid.success, true);

  const invalid = createProjectSchema.safeParse({
    name: 'A',
    description: 'x',
    ownerId: '',
    dueDate: 'invalid',
    progress: 120,
  });
  assert.equal(invalid.success, false);
});

test('task, incident, and invitation schemas reject malformed input', () => {
  assert.equal(
    createTaskSchema.safeParse({
      projectId: 'p1',
      title: 'Add audit index',
      assigneeId: 'm2',
      dueDate: '2026-12-30',
    }).success,
    true
  );

  assert.equal(
    createIncidentSchema.safeParse({
      title: 'Payment timeout',
      description: 'Gateway exceeded 5s p99 latency',
      category: 'Payments',
      severity: 'HIGH',
      projectId: 'p1',
      assigneeId: 'm3',
    }).success,
    true
  );

  assert.equal(
    createInvitationSchema.safeParse({
      email: 'not-an-email',
      role: 'MANAGER',
      departmentId: 'd1',
    }).success,
    false
  );
});
