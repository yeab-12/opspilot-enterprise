import express from 'express';
import http from 'http';
import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';
import { and, eq } from 'drizzle-orm';
import Redis from 'ioredis';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { isAuthorizedWebSocketSubscription } from './src/middleware/websocket-auth.ts';
import { verifyFirebaseIdToken } from './src/lib/firebase-id-token.ts';
import { db } from './src/db/index.ts';
import {
  departments,
  incidentComments,
  incidentHistory,
  incidents,
  invitations,
  notifications,
  organizationMembers,
  organizations,
  projects,
  taskAttachments,
  taskComments,
  tasks,
} from './src/db/schema.ts';
import {
  acceptInvitationForUser,
  createOrgNotification,
  createOrganizationForUser,
  getMemberForOrg,
  getPendingInvitationsForEmail,
  getUserByUid,
  getUserPreferences,
  loadWorkspace,
  logOrgActivity,
  recordTaskHistory,
  saveUserPreferences,
  syncUserAndEnsureWorkspace,
  updateUserProfile,
  verifyIncidentInOrg,
  verifyProjectInOrg,
  verifyTaskInOrg,
} from './src/db/repository.ts';
import { canEditTask, hasPermission } from './src/domain/permissions.ts';
import { canTransitionIncident } from './src/domain/workflows.ts';
import {
  buildAllowedOrigins,
  createRateLimiter,
  isAllowedAttachmentMime,
  isSafeHttpUrl,
  sanitizeFileName,
} from './src/domain/security.ts';
import {
  createAttachmentSchema,
  createCommentSchema,
  createDepartmentSchema,
  createIncidentSchema,
  createInvitationSchema,
  createOrgSchema,
  createProjectSchema,
  createTaskSchema,
  updateIncidentSchema,
  updateMemberSchema,
  updateOrgSchema,
  updatePreferencesSchema,
  updateProfileSchema,
  updateProjectSchema,
  updateTaskSchema,
} from './src/domain/schemas.ts';
import type { IncidentStatus } from './src/domain/types.ts';

dotenv.config();

export const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Security headers (iframe-compatible: no X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Strict CORS allowlist (never wildcard on authenticated routes)
const allowedOrigins = buildAllowedOrigins(process.env.APP_URL);
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');
  }
  if (req.method === 'OPTIONS') {
    if (origin && !allowedOrigins.has(origin)) {
      res.status(403).json({ error: 'Origin not allowed' });
      return;
    }
    res.status(204).end();
    return;
  }
  next();
});

// Sliding-window rate limiter on /api/v1 (health excluded from strict burst caps)
const apiRateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 180 });
app.use('/api/v1', (req, res, next) => {
  if (req.path === '/health') {
    next();
    return;
  }
  apiRateLimiter(req, res, next);
});

export const server = http.createServer(app);

// WebSocket server for real-time organization-scoped updates
const wss = new WebSocketServer({ noServer: true });
const wsOrgRooms = new Map<WebSocket, string>();
const realtimeChannel = 'opspilot:workspace-events';
const realtimeInstanceId = randomUUID();
const redisUrl = process.env.REDIS_URL;

if (process.env.VERCEL && !redisUrl) {
  throw new Error('REDIS_URL is required for Vercel realtime fan-out.');
}

const realtimePublisher = redisUrl ? new Redis(redisUrl) : null;
const realtimeSubscriber = redisUrl ? new Redis(redisUrl) : null;
const realtimeSubscriptionReady = realtimeSubscriber
  ? realtimeSubscriber.subscribe(realtimeChannel)
  : Promise.resolve(1);

for (const client of [realtimePublisher, realtimeSubscriber]) {
  client?.on('error', (error) => {
    console.error('Realtime Redis connection error:', error);
  });
}

if (realtimeSubscriber) {
  realtimeSubscriber.on('message', (channel, rawMessage) => {
    if (channel !== realtimeChannel) return;

    let envelope: { instanceId?: string; event?: WorkspaceEvent };
    try {
      envelope = JSON.parse(rawMessage) as { instanceId?: string; event?: WorkspaceEvent };
    } catch (error) {
      console.error('Unable to decode realtime Redis event:', error);
      return;
    }

    if (envelope.instanceId !== realtimeInstanceId && envelope.event) {
      sendWorkspaceEventToLocalSockets(envelope.event);
    }
  });

  void realtimeSubscriptionReady.catch((error: unknown) => {
    console.error('Unable to subscribe to realtime Redis events:', error);
  });
}

type WorkspaceEvent = {
  type: 'workspace:updated';
  orgId: string;
  entity: string;
  action: string;
  timestamp: string;
};

server.on('upgrade', (request, socket, head) => {
  const requestPath = new URL(request.url ?? '/', 'http://localhost').pathname;
  if (requestPath !== '/ws' && requestPath !== '/api/ws') {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (webSocket) => {
    wss.emit('connection', webSocket, request);
  });
});

wss.on('connection', (socket) => {
  socket.on('message', async (raw) => {
    try {
      const payload = JSON.parse(String(raw)) as {
        type?: string;
        token?: string;
        orgId?: string;
      };
      if (payload.type !== 'subscribe' || !payload.token || !payload.orgId) {
        return;
      }

      try {
        await realtimeSubscriptionReady;
      } catch (error) {
        console.error('Realtime subscription is unavailable:', error);
        socket.send(JSON.stringify({ type: 'error', message: 'Realtime service unavailable' }));
        socket.close(1013, 'Realtime service unavailable');
        return;
      }

      const authorized = await isAuthorizedWebSocketSubscription(
        payload.token,
        payload.orgId,
        verifyFirebaseIdToken,
        getMemberForOrg
      );
      if (!authorized) {
        socket.send(JSON.stringify({ type: 'error', message: 'Forbidden' }));
        return;
      }
      wsOrgRooms.set(socket, payload.orgId);
      socket.send(
        JSON.stringify({
          type: 'subscribed',
          orgId: payload.orgId,
          timestamp: new Date().toISOString(),
        })
      );
    } catch {
      socket.send(JSON.stringify({ type: 'error', message: 'Unauthorized' }));
    }
  });

  socket.on('close', () => {
    wsOrgRooms.delete(socket);
  });
});

function broadcastOrgEvent(orgId: string, entity: string, action: string) {
  const event: WorkspaceEvent = {
    type: 'workspace:updated',
    orgId,
    entity,
    action,
    timestamp: new Date().toISOString(),
  };
  sendWorkspaceEventToLocalSockets(event);

  if (realtimePublisher) {
    void realtimePublisher
      .publish(realtimeChannel, JSON.stringify({ instanceId: realtimeInstanceId, event }))
      .catch((error: unknown) => {
        console.error('Unable to publish realtime Redis event:', error);
      });
  }
}

function sendWorkspaceEventToLocalSockets(event: WorkspaceEvent) {
  const message = JSON.stringify(event);
  for (const [client, roomOrgId] of wsOrgRooms.entries()) {
    if (roomOrgId === event.orgId && client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
}

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

// Public health check
app.get('/api/v1/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'opspilot-enterprise',
    timestamp: new Date().toISOString(),
  });
});

// Auth sync & bootstrap
app.post('/api/v1/auth/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = req.user!.name ?? email.split('@')[0] ?? 'OpsPilot User';
    const avatarUrl = req.user!.picture ?? '';
    const synced = await syncUserAndEnsureWorkspace(uid, email, name, avatarUrl);
    const pendingInvitations = await getPendingInvitationsForEmail(email);
    const preferences = await getUserPreferences(synced.user.id);
    res.json({ ...synced, pendingInvitations, preferences });
  } catch (error) {
    console.error('Auth sync error:', error);
    res.status(500).json({ error: 'Unable to synchronize workspace account.' });
  }
});

// Current user profile & preferences
app.get('/api/v1/me/preferences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getUserByUid(req.user!.uid);
    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    const preferences = await getUserPreferences(user.id);
    res.json(preferences);
  } catch (error) {
    console.error('Load preferences error:', error);
    res.status(500).json({ error: 'Failed to load preferences.' });
  }
});

app.patch('/api/v1/me/preferences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getUserByUid(req.user!.uid);
    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    const parsed = updatePreferencesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid preferences' });
      return;
    }
    const updated = await saveUserPreferences(user.id, parsed.data);
    res.json(updated);
  } catch (error) {
    console.error('Save preferences error:', error);
    res.status(500).json({ error: 'Failed to save preferences.' });
  }
});

app.patch('/api/v1/me/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile data' });
      return;
    }
    const updated = await updateUserProfile(req.user!.uid, parsed.data.name, parsed.data.title);
    if (!updated) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    res.json({ name: updated.name, email: updated.email, avatarUrl: updated.avatarUrl });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// Create additional isolated organization
app.post('/api/v1/organizations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createOrgSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid organization data' });
      return;
    }
    const org = await createOrganizationForUser(req.user!.uid, parsed.data.name, parsed.data.industry);
    res.status(201).json({ organization: org });
  } catch (error) {
    console.error('Create organization error:', error);
    res.status(500).json({ error: 'Failed to create organization.' });
  }
});

// User pending invitations & acceptance
app.get('/api/v1/invitations/mine', requireAuth, async (req: AuthRequest, res) => {
  try {
    const email = req.user!.email ?? '';
    const list = await getPendingInvitationsForEmail(email);
    res.json({ invitations: list });
  } catch (error) {
    console.error('List invitations error:', error);
    res.status(500).json({ error: 'Failed to load invitations.' });
  }
});

app.post('/api/v1/invitations/:id/accept', requireAuth, async (req: AuthRequest, res) => {
  try {
    const email = req.user!.email ?? '';
    const result = await acceptInvitationForUser(req.params.id, req.user!.uid, email);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    if (result.organization) {
      broadcastOrgEvent(result.organization.id, 'team', 'joined');
    }
    res.json({ ok: true, organization: result.organization });
  } catch (error) {
    console.error('Accept invitation error:', error);
    res.status(500).json({ error: 'Failed to accept invitation.' });
  }
});

// Load isolated workspace
app.get('/api/v1/orgs/:orgId/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orgId = req.params.orgId;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member) {
      res.status(403).json({ error: 'Forbidden: Not a member of this organization.' });
      return;
    }
    const workspace = await loadWorkspace(orgId);
    res.json({ workspace, currentMember: member });
  } catch (error) {
    console.error('Workspace load error:', error);
    res.status(500).json({ error: 'Failed to load workspace.' });
  }
});

// Server-side aggregated operational reports
app.get('/api/v1/orgs/:orgId/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orgId = req.params.orgId;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const rangeParam = String(req.query.range || '30D');
    const days = rangeParam === '7D' ? 7 : rangeParam === '90D' ? 90 : rangeParam === '1Y' ? 365 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;

    const ws = await loadWorkspace(orgId);
    const recentIncidents = ws.incidents.filter((i) => new Date(i.createdAt).getTime() >= cutoff);
    const recentTasks = ws.tasks.filter((t) => new Date(t.createdAt).getTime() >= cutoff);

    const projectHealth = {
      onTrack: ws.projects.filter((p) => p.health === 'ON_TRACK').length,
      atRisk: ws.projects.filter((p) => p.health === 'AT_RISK').length,
      delayed: ws.projects.filter((p) => p.health === 'DELAYED').length,
    };
    const taskCounts = {
      todo: recentTasks.filter((t) => t.status === 'TODO').length,
      inProgress: recentTasks.filter((t) => t.status === 'IN_PROGRESS').length,
      inReview: recentTasks.filter((t) => t.status === 'IN_REVIEW').length,
      done: recentTasks.filter((t) => t.status === 'DONE').length,
    };
    const incidentCounts = {
      open: recentIncidents.filter((i) => !['RESOLVED', 'CLOSED'].includes(i.status)).length,
      resolved: recentIncidents.filter((i) => ['RESOLVED', 'CLOSED'].includes(i.status)).length,
      critical: recentIncidents.filter((i) => i.severity === 'CRITICAL').length,
    };

    const avgResolutionHours = (() => {
      const resolved = ws.incidents.filter((i) => i.resolvedAt);
      if (resolved.length === 0) return null;
      const totalMs = resolved.reduce(
        (acc, i) => acc + Math.max(0, new Date(i.resolvedAt!).getTime() - new Date(i.createdAt).getTime()),
        0
      );
      return Number((totalMs / resolved.length / (1000 * 60 * 60)).toFixed(1));
    })();

    res.json({
      range: rangeParam,
      totals: {
        projects: ws.projects.length,
        tasks: ws.tasks.length,
        incidents: ws.incidents.length,
        activeMembers: ws.members.filter((m) => m.active).length,
      },
      projectHealth,
      taskCounts,
      incidentCounts,
      avgResolutionHours,
    });
  } catch (error) {
    console.error('Reports error:', error);
    res.status(500).json({ error: 'Failed to generate operational report.' });
  }
});

// Update organization settings
app.patch('/api/v1/orgs/:orgId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orgId = req.params.orgId;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || !hasPermission(member.role, 'org:manage')) {
      res.status(403).json({ error: 'Forbidden: Insufficient permissions.' });
      return;
    }
    const parsed = updateOrgSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid payload' });
      return;
    }
    const updated = await db
      .update(organizations)
      .set({ name: parsed.data.name, industry: parsed.data.industry })
      .where(eq(organizations.id, orgId))
      .returning({ id: organizations.id });
    if (updated.length === 0) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }
    await logOrgActivity(
      orgId,
      member.name,
      member.avatarUrl,
      'project',
      `updated organization settings for ${parsed.data.name}`,
      'organization',
      orgId
    );
    broadcastOrgEvent(orgId, 'organization', 'updated');
    res.json({ ok: true });
  } catch (error) {
    console.error('Update org error:', error);
    res.status(500).json({ error: 'Failed to update organization.' });
  }
});

// Departments CRUD
app.post('/api/v1/orgs/:orgId/departments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orgId = req.params.orgId;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || !hasPermission(member.role, 'team:manage_roles')) {
      res.status(403).json({ error: 'Forbidden: Only admins can manage departments.' });
      return;
    }
    const parsed = createDepartmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid department data' });
      return;
    }
    const id = genId('dep');
    await db.insert(departments).values({
      id,
      organizationId: orgId,
      name: parsed.data.name,
      description: parsed.data.description,
    });
    await logOrgActivity(orgId, member.name, member.avatarUrl, 'team', `created department "${parsed.data.name}"`, 'team', id);
    broadcastOrgEvent(orgId, 'team', 'department_created');
    res.status(201).json({ id });
  } catch (error) {
    console.error('Create department error:', error);
    res.status(500).json({ error: 'Failed to create department.' });
  }
});

app.delete('/api/v1/orgs/:orgId/departments/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { orgId, id } = req.params;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || !hasPermission(member.role, 'team:manage_roles')) {
      res.status(403).json({ error: 'Forbidden: Only admins can delete departments.' });
      return;
    }
    const deleted = await db
      .delete(departments)
      .where(and(eq(departments.id, id), eq(departments.organizationId, orgId)))
      .returning({ id: departments.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Department not found.' });
      return;
    }
    broadcastOrgEvent(orgId, 'team', 'department_deleted');
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete department error:', error);
    res.status(500).json({ error: 'Failed to delete department.' });
  }
});

// Projects CRUD
app.post('/api/v1/orgs/:orgId/projects', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orgId = req.params.orgId;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || !hasPermission(member.role, 'project:create')) {
      res.status(403).json({ error: 'Forbidden: Insufficient permissions to create projects.' });
      return;
    }
    const parsed = createProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid project data' });
      return;
    }
    const id = genId('prj');
    await db.insert(projects).values({
      id,
      organizationId: orgId,
      name: parsed.data.name,
      description: parsed.data.description,
      status: parsed.data.status,
      health: parsed.data.health,
      priority: parsed.data.priority,
      progress: parsed.data.progress,
      ownerId: parsed.data.ownerId,
      memberIds: [parsed.data.ownerId],
      dueDate: parsed.data.dueDate,
      iconKey: parsed.data.iconKey,
      accent: parsed.data.accent,
      archived: false,
    });
    await logOrgActivity(orgId, member.name, member.avatarUrl, 'project', `created project "${parsed.data.name}"`, 'project', id);
    await createOrgNotification(orgId, 'PROJECT', 'New project created', `${member.name} created ${parsed.data.name}.`, 'projects', id);
    broadcastOrgEvent(orgId, 'project', 'created');
    res.status(201).json({ id });
  } catch (error) {
    console.error('Create project error:', error);
    res.status(500).json({ error: 'Failed to create project.' });
  }
});

app.patch('/api/v1/orgs/:orgId/projects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { orgId, id } = req.params;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || !hasPermission(member.role, 'project:edit')) {
      res.status(403).json({ error: 'Forbidden: Insufficient permissions to edit projects.' });
      return;
    }
    const parsed = updateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update data' });
      return;
    }
    const updated = await db
      .update(projects)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(projects.id, id), eq(projects.organizationId, orgId)))
      .returning({ id: projects.id, name: projects.name });
    if (updated.length === 0) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    await logOrgActivity(orgId, member.name, member.avatarUrl, 'project', `updated project "${updated[0].name}"`, 'project', id);
    broadcastOrgEvent(orgId, 'project', 'updated');
    res.json({ ok: true });
  } catch (error) {
    console.error('Update project error:', error);
    res.status(500).json({ error: 'Failed to update project.' });
  }
});

app.delete('/api/v1/orgs/:orgId/projects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { orgId, id } = req.params;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || !hasPermission(member.role, 'project:delete')) {
      res.status(403).json({ error: 'Forbidden: Only admins can delete projects.' });
      return;
    }
    const deleted = await db
      .delete(projects)
      .where(and(eq(projects.id, id), eq(projects.organizationId, orgId)))
      .returning({ id: projects.id, name: projects.name });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    await logOrgActivity(orgId, member.name, member.avatarUrl, 'project', `deleted project "${deleted[0].name}"`, 'project', id);
    broadcastOrgEvent(orgId, 'project', 'deleted');
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete project error:', error);
    res.status(500).json({ error: 'Failed to delete project.' });
  }
});

// Tasks CRUD, Comments, Attachments & History
app.post('/api/v1/orgs/:orgId/tasks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orgId = req.params.orgId;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || !hasPermission(member.role, 'task:create')) {
      res.status(403).json({ error: 'Forbidden: Insufficient permissions to create tasks.' });
      return;
    }
    const parsed = createTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid task data' });
      return;
    }
    const validProject = await verifyProjectInOrg(orgId, parsed.data.projectId);
    if (!validProject) {
      res.status(400).json({ error: 'Selected project does not belong to this organization.' });
      return;
    }
    const id = genId('tsk');
    await db.insert(tasks).values({
      id,
      organizationId: orgId,
      projectId: parsed.data.projectId,
      title: parsed.data.title,
      description: parsed.data.description,
      status: parsed.data.status,
      priority: parsed.data.priority,
      assigneeId: parsed.data.assigneeId,
      dueDate: parsed.data.dueDate,
      sortOrder: 0,
    });
    await recordTaskHistory(orgId, id, member.name, 'created', '-', parsed.data.status);
    await logOrgActivity(orgId, member.name, member.avatarUrl, 'task', `created task "${parsed.data.title}"`, 'task', id);
    await createOrgNotification(orgId, 'TASK', 'New task assigned', `${parsed.data.title} was added to the board.`, 'tasks', id);
    broadcastOrgEvent(orgId, 'task', 'created');
    res.status(201).json({ id });
  } catch (error) {
    console.error('Create task error:', error);
    res.status(500).json({ error: 'Failed to create task.' });
  }
});

app.patch('/api/v1/orgs/:orgId/tasks/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { orgId, id } = req.params;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const [existing] = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.organizationId, orgId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    const isAssignee = existing.assigneeId === member.memberId;
    if (!canEditTask(member.role, isAssignee)) {
      res.status(403).json({ error: 'Forbidden: You can only update tasks assigned to you.' });
      return;
    }
    const parsed = updateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid task update' });
      return;
    }
    if (parsed.data.projectId && parsed.data.projectId !== existing.projectId) {
      const validProject = await verifyProjectInOrg(orgId, parsed.data.projectId);
      if (!validProject) {
        res.status(400).json({ error: 'Selected project does not belong to this organization.' });
        return;
      }
    }
    await db
      .update(tasks)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(tasks.id, id), eq(tasks.organizationId, orgId)));

    // Record field-level history for key workflow changes
    if (parsed.data.status && parsed.data.status !== existing.status) {
      await recordTaskHistory(orgId, id, member.name, 'status', existing.status, parsed.data.status);
    }
    if (parsed.data.priority && parsed.data.priority !== existing.priority) {
      await recordTaskHistory(orgId, id, member.name, 'priority', existing.priority, parsed.data.priority);
    }
    if (parsed.data.assigneeId && parsed.data.assigneeId !== existing.assigneeId) {
      await recordTaskHistory(orgId, id, member.name, 'assignee', existing.assigneeId, parsed.data.assigneeId);
    }

    await logOrgActivity(orgId, member.name, member.avatarUrl, 'task', `updated task "${existing.title}"`, 'task', id);
    broadcastOrgEvent(orgId, 'task', 'updated');
    res.json({ ok: true });
  } catch (error) {
    console.error('Update task error:', error);
    res.status(500).json({ error: 'Failed to update task.' });
  }
});

app.delete('/api/v1/orgs/:orgId/tasks/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { orgId, id } = req.params;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || !hasPermission(member.role, 'task:delete')) {
      res.status(403).json({ error: 'Forbidden: Insufficient permissions.' });
      return;
    }
    const deleted = await db
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.organizationId, orgId)))
      .returning({ id: tasks.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    broadcastOrgEvent(orgId, 'task', 'deleted');
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete task error:', error);
    res.status(500).json({ error: 'Failed to delete task.' });
  }
});

app.post('/api/v1/orgs/:orgId/tasks/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { orgId, id } = req.params;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || member.role === 'VIEWER') {
      res.status(403).json({ error: 'Forbidden: Read-only role.' });
      return;
    }
    const exists = await verifyTaskInOrg(orgId, id);
    if (!exists) {
      res.status(404).json({ error: 'Task not found in this organization.' });
      return;
    }
    const parsed = createCommentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid comment' });
      return;
    }
    await db.insert(taskComments).values({
      id: genId('tc'),
      organizationId: orgId,
      taskId: id,
      authorId: member.memberId,
      authorName: member.name,
      body: parsed.data.body,
    });
    broadcastOrgEvent(orgId, 'task', 'commented');
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Task comment error:', error);
    res.status(500).json({ error: 'Failed to post comment.' });
  }
});

app.post('/api/v1/orgs/:orgId/tasks/:id/attachments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { orgId, id } = req.params;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || member.role === 'VIEWER') {
      res.status(403).json({ error: 'Forbidden: Read-only role.' });
      return;
    }
    const exists = await verifyTaskInOrg(orgId, id);
    if (!exists) {
      res.status(404).json({ error: 'Task not found in this organization.' });
      return;
    }
    const parsed = createAttachmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid attachment metadata' });
      return;
    }
    if (!isAllowedAttachmentMime(parsed.data.mimeType)) {
      res.status(400).json({ error: 'Attachment file type is not permitted.' });
      return;
    }
    if (!isSafeHttpUrl(parsed.data.url)) {
      res.status(400).json({ error: 'Attachment URL scheme is not allowed.' });
      return;
    }
    const safeName = sanitizeFileName(parsed.data.fileName);
    const attachmentId = genId('att');
    await db.insert(taskAttachments).values({
      id: attachmentId,
      organizationId: orgId,
      taskId: id,
      fileName: safeName,
      mimeType: parsed.data.mimeType,
      sizeBytes: parsed.data.sizeBytes,
      url: parsed.data.url,
      uploadedBy: member.name,
    });
    await recordTaskHistory(orgId, id, member.name, 'attachment', '-', safeName);
    broadcastOrgEvent(orgId, 'task', 'attachment_added');
    res.status(201).json({ id: attachmentId, fileName: safeName });
  } catch (error) {
    console.error('Task attachment error:', error);
    res.status(500).json({ error: 'Failed to attach file metadata.' });
  }
});

app.delete(
  '/api/v1/orgs/:orgId/tasks/:id/attachments/:attachmentId',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const { orgId, id, attachmentId } = req.params;
      const member = await getMemberForOrg(req.user!.uid, orgId);
      if (!member || member.role === 'VIEWER') {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      const deleted = await db
        .delete(taskAttachments)
        .where(
          and(
            eq(taskAttachments.id, attachmentId),
            eq(taskAttachments.taskId, id),
            eq(taskAttachments.organizationId, orgId)
          )
        )
        .returning({ id: taskAttachments.id, fileName: taskAttachments.fileName });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Attachment not found.' });
        return;
      }
      broadcastOrgEvent(orgId, 'task', 'attachment_deleted');
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete attachment error:', error);
      res.status(500).json({ error: 'Failed to remove attachment.' });
    }
  }
);
// Incidents & Lifecycle
app.post('/api/v1/orgs/:orgId/incidents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orgId = req.params.orgId;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || !hasPermission(member.role, 'incident:create')) {
      res.status(403).json({ error: 'Forbidden: Insufficient permissions to report incidents.' });
      return;
    }
    const parsed = createIncidentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid incident data' });
      return;
    }
    const validProject = await verifyProjectInOrg(orgId, parsed.data.projectId);
    if (!validProject) {
      res.status(400).json({ error: 'Affected project does not belong to this organization.' });
      return;
    }
    const id = genId('inc');
    const code = `INC-${Math.floor(1100 + Math.random() * 8800)}`;
    await db.insert(incidents).values({
      id,
      organizationId: orgId,
      code,
      title: parsed.data.title,
      description: parsed.data.description,
      category: parsed.data.category,
      severity: parsed.data.severity,
      status: 'OPEN',
      projectId: parsed.data.projectId,
      assigneeId: parsed.data.assigneeId,
      reporterId: member.memberId,
      resolutionNotes: '',
    });
    await db.insert(incidentHistory).values({
      id: genId('ih'),
      organizationId: orgId,
      incidentId: id,
      actorName: member.name,
      fromStatus: null,
      toStatus: 'OPEN',
      note: 'Incident reported and logged.',
    });
    await logOrgActivity(orgId, member.name, member.avatarUrl, 'incident', `reported incident #${code} (${parsed.data.title})`, 'incident', id);
    await createOrgNotification(orgId, 'INCIDENT', `${parsed.data.severity} incident #${code}`, parsed.data.title, 'incidents', id);
    broadcastOrgEvent(orgId, 'incident', 'created');
    res.status(201).json({ id, code });
  } catch (error) {
    console.error('Create incident error:', error);
    res.status(500).json({ error: 'Failed to report incident.' });
  }
});

app.patch('/api/v1/orgs/:orgId/incidents/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { orgId, id } = req.params;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || member.role === 'VIEWER') {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const [existing] = await db
      .select()
      .from(incidents)
      .where(and(eq(incidents.id, id), eq(incidents.organizationId, orgId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Incident not found' });
      return;
    }
    const parsed = updateIncidentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update' });
      return;
    }
    if (parsed.data.status && parsed.data.status !== existing.status) {
      const check = canTransitionIncident(
        existing.status as IncidentStatus,
        parsed.data.status,
        member.role
      );
      if (!check.allowed) {
        res.status(403).json({ error: check.reason ?? 'Transition not allowed' });
        return;
      }
      await db.insert(incidentHistory).values({
        id: genId('ih'),
        organizationId: orgId,
        incidentId: id,
        actorName: member.name,
        fromStatus: existing.status,
        toStatus: parsed.data.status,
        note: parsed.data.note || parsed.data.resolutionNotes || `Status updated to ${parsed.data.status}`,
      });
    }
    await db
      .update(incidents)
      .set({
        status: parsed.data.status ?? existing.status,
        severity: parsed.data.severity ?? existing.severity,
        assigneeId: parsed.data.assigneeId ?? existing.assigneeId,
        resolutionNotes: parsed.data.resolutionNotes ?? existing.resolutionNotes,
        resolvedAt: parsed.data.status === 'RESOLVED' ? new Date() : existing.resolvedAt,
        updatedAt: new Date(),
      })
      .where(and(eq(incidents.id, id), eq(incidents.organizationId, orgId)));
    await logOrgActivity(orgId, member.name, member.avatarUrl, 'incident', `updated #${existing.code} to ${parsed.data.status ?? existing.status}`, 'incident', id);
    broadcastOrgEvent(orgId, 'incident', 'updated');
    res.json({ ok: true });
  } catch (error) {
    console.error('Update incident error:', error);
    res.status(500).json({ error: 'Failed to update incident.' });
  }
});

app.post('/api/v1/orgs/:orgId/incidents/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { orgId, id } = req.params;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || member.role === 'VIEWER') {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const exists = await verifyIncidentInOrg(orgId, id);
    if (!exists) {
      res.status(404).json({ error: 'Incident not found in this organization.' });
      return;
    }
    const parsed = createCommentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid comment' });
      return;
    }
    await db.insert(incidentComments).values({
      id: genId('ic'),
      organizationId: orgId,
      incidentId: id,
      authorId: member.memberId,
      authorName: member.name,
      body: parsed.data.body,
    });
    broadcastOrgEvent(orgId, 'incident', 'commented');
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Incident comment error:', error);
    res.status(500).json({ error: 'Failed to add comment.' });
  }
});

// Team invitations & member management
app.post('/api/v1/orgs/:orgId/invitations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orgId = req.params.orgId;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || !hasPermission(member.role, 'team:invite')) {
      res.status(403).json({ error: 'Forbidden: Only admins can invite members.' });
      return;
    }
    const parsed = createInvitationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid invitation' });
      return;
    }
    const id = genId('inv');
    await db.insert(invitations).values({
      id,
      organizationId: orgId,
      email: parsed.data.email.toLowerCase(),
      role: parsed.data.role,
      departmentId: parsed.data.departmentId,
      status: 'PENDING',
      invitedBy: member.name,
    });
    await logOrgActivity(orgId, member.name, member.avatarUrl, 'team', `invited ${parsed.data.email} as ${parsed.data.role}`, 'team', id);
    broadcastOrgEvent(orgId, 'team', 'invited');
    res.status(201).json({ id });
  } catch (error) {
    console.error('Invitation error:', error);
    res.status(500).json({ error: 'Failed to send invitation.' });
  }
});

app.delete('/api/v1/orgs/:orgId/invitations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { orgId, id } = req.params;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || !hasPermission(member.role, 'team:invite')) {
      res.status(403).json({ error: 'Forbidden: Only admins can revoke invitations.' });
      return;
    }
    const deleted = await db
      .delete(invitations)
      .where(and(eq(invitations.id, id), eq(invitations.organizationId, orgId)))
      .returning({ id: invitations.id, email: invitations.email });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Invitation not found.' });
      return;
    }
    await logOrgActivity(orgId, member.name, member.avatarUrl, 'team', `revoked invitation for ${deleted[0].email}`, 'team', id);
    broadcastOrgEvent(orgId, 'team', 'invitation_revoked');
    res.json({ ok: true });
  } catch (error) {
    console.error('Revoke invitation error:', error);
    res.status(500).json({ error: 'Failed to revoke invitation.' });
  }
});

app.patch('/api/v1/orgs/:orgId/members/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { orgId, id } = req.params;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member || !hasPermission(member.role, 'team:manage_roles')) {
      res.status(403).json({ error: 'Forbidden: Only admins can manage team members.' });
      return;
    }
    const parsed = updateMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid member update' });
      return;
    }
    const updated = await db
      .update(organizationMembers)
      .set(parsed.data)
      .where(and(eq(organizationMembers.id, id), eq(organizationMembers.organizationId, orgId)))
      .returning({ id: organizationMembers.id });
    if (updated.length === 0) {
      res.status(404).json({ error: 'Team member not found.' });
      return;
    }
    broadcastOrgEvent(orgId, 'team', 'updated');
    res.json({ ok: true });
  } catch (error) {
    console.error('Member update error:', error);
    res.status(500).json({ error: 'Failed to update member.' });
  }
});

// Notifications
app.patch('/api/v1/orgs/:orgId/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { orgId, id } = req.params;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const updated = await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.id, id), eq(notifications.organizationId, orgId)))
      .returning({ id: notifications.id });
    if (updated.length === 0) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    broadcastOrgEvent(orgId, 'notification', 'read');
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ error: 'Failed to mark notification read.' });
  }
});

app.post('/api/v1/orgs/:orgId/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orgId = req.params.orgId;
    const member = await getMemberForOrg(req.user!.uid, orgId);
    if (!member) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.organizationId, orgId));
    broadcastOrgEvent(orgId, 'notification', 'read-all');
    res.json({ ok: true });
  } catch (error) {
    console.error('Read all notifications error:', error);
    res.status(500).json({ error: 'Failed to update notifications.' });
  }
});

// Return JSON 404 for unknown /api/* paths so SPA catch-all never masks API errors
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Centralized error handler (never expose stack traces to clients)
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error('Unhandled API error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'An unexpected server error occurred.' });
    }
  }
);
