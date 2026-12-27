import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOperationsSeries,
  canTransitionIncident,
  computeDashboardKPIs,
  computeProjectHealthBreakdown,
  daysUntil,
  getAllowedIncidentNextStatuses,
} from './workflows';
import { buildCsvDocument, escapeCsvCell } from './csv';
import type { Incident, Project, Task, TeamMember } from './types';

test('incident lifecycle enforces valid transitions and role rules', () => {
  assert.equal(canTransitionIncident('OPEN', 'ACKNOWLEDGED', 'TEAM_MEMBER').allowed, true);
  assert.equal(canTransitionIncident('OPEN', 'CLOSED', 'SUPER_ADMIN').allowed, false);
  assert.equal(canTransitionIncident('RESOLVED', 'CLOSED', 'TEAM_MEMBER').allowed, false);
  assert.equal(canTransitionIncident('RESOLVED', 'CLOSED', 'MANAGER').allowed, true);
  assert.equal(canTransitionIncident('CLOSED', 'INVESTIGATING', 'TEAM_MEMBER').allowed, false);
  assert.equal(canTransitionIncident('CLOSED', 'INVESTIGATING', 'ORG_ADMIN').allowed, true);
  assert.equal(canTransitionIncident('OPEN', 'ACKNOWLEDGED', 'VIEWER').allowed, false);

  const memberOptions = getAllowedIncidentNextStatuses('RESOLVED', 'TEAM_MEMBER');
  assert.deepEqual(memberOptions, ['INVESTIGATING']);
});

test('computeDashboardKPIs and project health breakdown compute from live records', () => {
  const projects: Project[] = [
    {
      id: 'p1',
      organizationId: 'o1',
      name: 'Alpha',
      description: 'Core',
      status: 'ACTIVE',
      health: 'ON_TRACK',
      priority: 'HIGH',
      progress: 80,
      ownerId: 'm1',
      memberIds: ['m1'],
      dueDate: '2026-12-30',
      iconKey: 'rocket',
      accent: 'purple',
      archived: false,
      createdAt: '2026-12-01',
      updatedAt: '2026-12-20',
    },
    {
      id: 'p2',
      organizationId: 'o1',
      name: 'Beta',
      description: 'Ops',
      status: 'COMPLETED',
      health: 'AT_RISK',
      priority: 'MEDIUM',
      progress: 100,
      ownerId: 'm1',
      memberIds: ['m1'],
      dueDate: '2026-12-29',
      iconKey: 'leaf',
      accent: 'green',
      archived: false,
      createdAt: '2026-12-01',
      updatedAt: '2026-12-20',
    },
    {
      id: 'p3',
      organizationId: 'o1',
      name: 'Archived',
      description: 'Old',
      status: 'CANCELLED',
      health: 'DELAYED',
      priority: 'LOW',
      progress: 10,
      ownerId: 'm1',
      memberIds: [],
      dueDate: '2026-12-01',
      iconKey: 'cart',
      accent: 'orange',
      archived: true,
      createdAt: '2026-11-01',
      updatedAt: '2026-11-15',
    },
  ];
  const tasks: Task[] = [
    {
      id: 't1',
      organizationId: 'o1',
      projectId: 'p1',
      title: 'T1',
      description: '',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      assigneeId: 'm1',
      dueDate: '2026-12-28',
      sortOrder: 0,
      comments: [],
      attachments: [],
      history: [],
      createdAt: '2026-12-20',
      updatedAt: '2026-12-20',
    },
    {
      id: 't2',
      organizationId: 'o1',
      projectId: 'p1',
      title: 'T2',
      description: '',
      status: 'DONE',
      priority: 'LOW',
      assigneeId: 'm1',
      dueDate: '2026-12-22',
      sortOrder: 1,
      comments: [],
      attachments: [],
      history: [],
      createdAt: '2026-12-20',
      updatedAt: '2026-12-20',
    },
  ];
  const incidents: Incident[] = [
    {
      id: 'i1',
      organizationId: 'o1',
      code: 'INC-1001',
      title: 'Latency spike',
      description: 'API delay',
      category: 'Network',
      severity: 'HIGH',
      status: 'OPEN',
      projectId: 'p1',
      assigneeId: 'm1',
      reporterId: 'm1',
      resolutionNotes: '',
      comments: [],
      history: [],
      createdAt: '2026-12-26',
      updatedAt: '2026-12-26',
    },
  ];
  const members: TeamMember[] = [
    {
      id: 'm1',
      organizationId: 'o1',
      name: 'Yeabsira',
      email: 'y@example.com',
      title: 'Director',
      role: 'SUPER_ADMIN',
      departmentId: 'd1',
      avatarUrl: '',
      active: true,
      joinedAt: '2025-01-01',
    },
    {
      id: 'm2',
      organizationId: 'o1',
      name: 'Inactive',
      email: 'i@example.com',
      title: 'Analyst',
      role: 'VIEWER',
      departmentId: 'd1',
      avatarUrl: '',
      active: false,
      joinedAt: '2025-01-01',
    },
  ];

  const kpis = computeDashboardKPIs(projects, tasks, incidents, members);
  assert.equal(kpis.totalProjects, 2);
  assert.equal(kpis.completedProjects, 1);
  assert.equal(kpis.activeTasks, 1);
  assert.equal(kpis.completedTasks, 1);
  assert.equal(kpis.openIncidents, 1);
  assert.equal(kpis.criticalOpenIncidents, 1);
  assert.equal(kpis.teamMembers, 1);
  assert.equal(kpis.averageProjectProgress, 90);

  const health = computeProjectHealthBreakdown(projects);
  assert.equal(health[0].percentage, 50);
  assert.equal(health[1].percentage, 50);
  assert.equal(health[2].percentage, 0);

  const series7D = buildOperationsSeries('7D', kpis);
  assert.equal(series7D.length, 7);
  assert.equal(daysUntil('2026-12-28', '2026-12-26'), 2);
});

test('CSV export neutralizes formula injection and escapes quotes', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');
  const csv = buildCsvDocument(['Name', 'Formula'], [['Alpha', '+1+1']]);
  assert.equal(csv, "Name,Formula\nAlpha,'+1+1");
});
