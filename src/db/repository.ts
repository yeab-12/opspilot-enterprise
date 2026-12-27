import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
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
  taskHistory,
  tasks,
  userPreferences,
  users,
} from './schema.ts';
import type {
  IncidentStatus,
  NotificationPrefs,
  Organization,
  PendingUserInvitation,
  Role,
  UserPreferences,
  WorkspacePayload,
} from '../domain/types.ts';

const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  incidentAlerts: true,
  taskAssignments: true,
  projectDeadlines: true,
  teamUpdates: true,
};

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function wrapDbError(context: string, error: unknown): never {
  console.error(`Database error [${context}]:`, error);
  throw new Error('Database operation failed. Please try again later.', {
    cause: error,
  });
}

export async function syncUserAndEnsureWorkspace(
  uid: string,
  email: string,
  displayName: string,
  avatarUrl: string
): Promise<{
  user: { id: number; uid: string; email: string; name: string; avatarUrl: string };
  organizations: Array<Organization & { role: Role }>;
}> {
  try {
    const [upsertedUser] = await db
      .insert(users)
      .values({
        uid,
        email,
        name: displayName || email.split('@')[0] || 'OpsPilot User',
        avatarUrl,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          name: displayName || email.split('@')[0] || 'OpsPilot User',
          avatarUrl,
        },
      })
      .returning();

    const memberships = await db
      .select({
        organizationId: organizationMembers.organizationId,
        role: organizationMembers.role,
      })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.userId, upsertedUser.id),
          eq(organizationMembers.active, true)
        )
      );

    if (memberships.length === 0) {
      // Bootstrap an isolated workspace for the new authenticated user
      const orgId = `org-${uid.slice(0, 10).toLowerCase()}-${Date.now().toString(36)}`;
      const orgName = `${upsertedUser.name.split(' ')[0]}'s Workspace`;
      const slug = orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-');

      await db.insert(organizations).values({
        id: orgId,
        name: orgName,
        slug,
        industry: 'Technology Operations',
        plan: 'Pro',
      });

      const depOpsId = genId('dep');
      const depEngId = genId('dep');
      await db.insert(departments).values([
        {
          id: depOpsId,
          organizationId: orgId,
          name: 'Operations',
          description: 'Core delivery, reliability, and incidents',
        },
        {
          id: depEngId,
          organizationId: orgId,
          name: 'Engineering',
          description: 'Platform services and application engineering',
        },
      ]);

      const memberId = genId('mem');
      await db.insert(organizationMembers).values({
        id: memberId,
        organizationId: orgId,
        userId: upsertedUser.id,
        name: upsertedUser.name,
        email: upsertedUser.email,
        title: 'Organization Owner',
        role: 'ORG_ADMIN',
        departmentId: depOpsId,
        avatarUrl: upsertedUser.avatarUrl,
        active: true,
      });

      const prjId = genId('prj');
      await db.insert(projects).values({
        id: prjId,
        organizationId: orgId,
        name: 'OpsPilot Rollout',
        description: 'Initial operational workspace setup and team onboarding',
        status: 'ACTIVE',
        health: 'ON_TRACK',
        priority: 'HIGH',
        progress: 35,
        ownerId: memberId,
        memberIds: [memberId],
        dueDate: '2027-01-15',
        iconKey: 'rocket',
        accent: 'purple',
        archived: false,
      });

      await db.insert(tasks).values({
        id: genId('tsk'),
        organizationId: orgId,
        projectId: prjId,
        title: 'Invite your operations team',
        description: 'Add managers and engineers under Teams to assign tasks.',
        status: 'TODO',
        priority: 'MEDIUM',
        assigneeId: memberId,
        dueDate: '2027-01-05',
        sortOrder: 0,
      });

      await db.insert(activityLogs).values({
        id: genId('act'),
        organizationId: orgId,
        actorName: upsertedUser.name,
        actorAvatar: upsertedUser.avatarUrl,
        kind: 'project',
        summary: 'initialized the OpsPilot Enterprise workspace',
      });

      await db.insert(notifications).values({
        id: genId('ntf'),
        organizationId: orgId,
        type: 'SYSTEM',
        title: 'Welcome to OpsPilot Live Workspace',
        message: 'Your organization is connected to Cloud SQL PostgreSQL with real-time updates.',
        read: false,
        route: 'dashboard',
      });

      return {
        user: {
          id: upsertedUser.id,
          uid: upsertedUser.uid,
          email: upsertedUser.email,
          name: upsertedUser.name,
          avatarUrl: upsertedUser.avatarUrl,
        },
        organizations: [
          {
            id: orgId,
            name: orgName,
            slug,
            industry: 'Technology Operations',
            plan: 'Pro',
            createdAt: new Date().toISOString(),
            role: 'ORG_ADMIN',
          },
        ],
      };
    }

    const orgIds = memberships.map((m) => m.organizationId);
    const orgRows = await db
      .select()
      .from(organizations)
      .where(inArray(organizations.id, orgIds));

    const roleByOrg = new Map(
      memberships.map((m) => [m.organizationId, m.role as Role])
    );

    return {
      user: {
        id: upsertedUser.id,
        uid: upsertedUser.uid,
        email: upsertedUser.email,
        name: upsertedUser.name,
        avatarUrl: upsertedUser.avatarUrl,
      },
      organizations: orgRows.map((org) => ({
        id: org.id,
        name: org.name,
        slug: org.slug,
        industry: org.industry,
        plan: (org.plan as Organization['plan']) || 'Pro',
        createdAt: org.createdAt.toISOString(),
        role: roleByOrg.get(org.id) ?? 'VIEWER',
      })),
    };
  } catch (error) {
    wrapDbError('syncUserAndEnsureWorkspace', error);
  }
}

export async function getMemberForOrg(uid: string, orgId: string) {
  try {
    const rows = await db
      .select({
        memberId: organizationMembers.id,
        role: organizationMembers.role,
        name: organizationMembers.name,
        avatarUrl: organizationMembers.avatarUrl,
        active: organizationMembers.active,
      })
      .from(organizationMembers)
      .innerJoin(users, eq(organizationMembers.userId, users.id))
      .where(
        and(
          eq(users.uid, uid),
          eq(organizationMembers.organizationId, orgId),
          eq(organizationMembers.active, true)
        )
      )
      .limit(1);
    if (!rows[0]) return null;
    return {
      ...rows[0],
      role: rows[0].role as Role,
    };
  } catch (error) {
    wrapDbError('getMemberForOrg', error);
  }
}

export async function loadWorkspace(orgId: string): Promise<WorkspacePayload> {
  try {
    const [orgRow] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);
    if (!orgRow) {
      throw new Error('Organization not found');
    }

    const [
      deptRows,
      memberRows,
      inviteRows,
      projectRows,
      taskRows,
      taskCommentRows,
      taskAttachmentRows,
      taskHistoryRows,
      incidentRows,
      incidentCommentRows,
      incidentHistoryRows,
      notificationRows,
      activityRows,
    ] = await Promise.all([
      db.select().from(departments).where(eq(departments.organizationId, orgId)),
      db.select().from(organizationMembers).where(eq(organizationMembers.organizationId, orgId)),
      db.select().from(invitations).where(eq(invitations.organizationId, orgId)).orderBy(desc(invitations.createdAt)),
      db.select().from(projects).where(eq(projects.organizationId, orgId)).orderBy(desc(projects.updatedAt)),
      db.select().from(tasks).where(eq(tasks.organizationId, orgId)).orderBy(tasks.sortOrder),
      db.select().from(taskComments).where(eq(taskComments.organizationId, orgId)),
      db.select().from(taskAttachments).where(eq(taskAttachments.organizationId, orgId)).orderBy(desc(taskAttachments.createdAt)),
      db.select().from(taskHistory).where(eq(taskHistory.organizationId, orgId)).orderBy(desc(taskHistory.createdAt)),
      db.select().from(incidents).where(eq(incidents.organizationId, orgId)).orderBy(desc(incidents.updatedAt)),
      db.select().from(incidentComments).where(eq(incidentComments.organizationId, orgId)),
      db.select().from(incidentHistory).where(eq(incidentHistory.organizationId, orgId)).orderBy(incidentHistory.createdAt),
      db.select().from(notifications).where(eq(notifications.organizationId, orgId)).orderBy(desc(notifications.createdAt)),
      db.select().from(activityLogs).where(eq(activityLogs.organizationId, orgId)).orderBy(desc(activityLogs.createdAt)).limit(50),
    ]);

    const tCommentsByTask = new Map<string, typeof taskCommentRows>();
    for (const c of taskCommentRows) {
      const list = tCommentsByTask.get(c.taskId) ?? [];
      list.push(c);
      tCommentsByTask.set(c.taskId, list);
    }

    const tAttachmentsByTask = new Map<string, typeof taskAttachmentRows>();
    for (const a of taskAttachmentRows) {
      const list = tAttachmentsByTask.get(a.taskId) ?? [];
      list.push(a);
      tAttachmentsByTask.set(a.taskId, list);
    }

    const tHistoryByTask = new Map<string, typeof taskHistoryRows>();
    for (const h of taskHistoryRows) {
      const list = tHistoryByTask.get(h.taskId) ?? [];
      list.push(h);
      tHistoryByTask.set(h.taskId, list);
    }

    const iCommentsByInc = new Map<string, typeof incidentCommentRows>();
    for (const c of incidentCommentRows) {
      const list = iCommentsByInc.get(c.incidentId) ?? [];
      list.push(c);
      iCommentsByInc.set(c.incidentId, list);
    }

    const iHistoryByInc = new Map<string, typeof incidentHistoryRows>();
    for (const h of incidentHistoryRows) {
      const list = iHistoryByInc.get(h.incidentId) ?? [];
      list.push(h);
      iHistoryByInc.set(h.incidentId, list);
    }

    return {
      organization: {
        id: orgRow.id,
        name: orgRow.name,
        slug: orgRow.slug,
        industry: orgRow.industry,
        plan: (orgRow.plan as Organization['plan']) || 'Pro',
        createdAt: orgRow.createdAt.toISOString(),
      },
      departments: deptRows,
      members: memberRows.map((m) => ({
        id: m.id,
        organizationId: m.organizationId,
        userId: m.userId ?? undefined,
        name: m.name,
        email: m.email,
        title: m.title,
        role: m.role as Role,
        departmentId: m.departmentId,
        avatarUrl: m.avatarUrl,
        active: m.active,
        joinedAt: m.joinedAt.toISOString(),
      })),
      invitations: inviteRows.map((inv) => ({
        id: inv.id,
        organizationId: inv.organizationId,
        email: inv.email,
        role: inv.role as Role,
        departmentId: inv.departmentId,
        status: inv.status as 'PENDING' | 'ACCEPTED' | 'EXPIRED',
        invitedBy: inv.invitedBy,
        createdAt: inv.createdAt.toISOString(),
      })),
      projects: projectRows.map((p) => ({
        id: p.id,
        organizationId: p.organizationId,
        name: p.name,
        description: p.description,
        status: p.status as WorkspacePayload['projects'][number]['status'],
        health: p.health as WorkspacePayload['projects'][number]['health'],
        priority: p.priority as WorkspacePayload['projects'][number]['priority'],
        progress: p.progress,
        ownerId: p.ownerId,
        memberIds: Array.isArray(p.memberIds) ? p.memberIds : [],
        dueDate: p.dueDate,
        iconKey: p.iconKey as WorkspacePayload['projects'][number]['iconKey'],
        accent: p.accent as WorkspacePayload['projects'][number]['accent'],
        archived: p.archived,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      })),
      tasks: taskRows.map((t) => ({
        id: t.id,
        organizationId: t.organizationId,
        projectId: t.projectId,
        title: t.title,
        description: t.description,
        status: t.status as WorkspacePayload['tasks'][number]['status'],
        priority: t.priority as WorkspacePayload['tasks'][number]['priority'],
        assigneeId: t.assigneeId,
        dueDate: t.dueDate,
        sortOrder: t.sortOrder,
        comments: (tCommentsByTask.get(t.id) ?? []).map((c) => ({
          id: c.id,
          taskId: c.taskId,
          authorId: c.authorId,
          authorName: c.authorName,
          body: c.body,
          createdAt: c.createdAt.toISOString(),
        })),
        attachments: (tAttachmentsByTask.get(t.id) ?? []).map((a) => ({
          id: a.id,
          taskId: a.taskId,
          fileName: a.fileName,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
          url: a.url,
          uploadedBy: a.uploadedBy,
          createdAt: a.createdAt.toISOString(),
        })),
        history: (tHistoryByTask.get(t.id) ?? []).map((h) => ({
          id: h.id,
          taskId: h.taskId,
          actorName: h.actorName,
          field: h.field,
          fromValue: h.fromValue,
          toValue: h.toValue,
          createdAt: h.createdAt.toISOString(),
        })),
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
      incidents: incidentRows.map((i) => ({
        id: i.id,
        organizationId: i.organizationId,
        code: i.code,
        title: i.title,
        description: i.description,
        category: i.category,
        severity: i.severity as WorkspacePayload['incidents'][number]['severity'],
        status: i.status as IncidentStatus,
        projectId: i.projectId,
        assigneeId: i.assigneeId,
        reporterId: i.reporterId,
        resolutionNotes: i.resolutionNotes,
        resolvedAt: i.resolvedAt ? i.resolvedAt.toISOString() : null,
        comments: (iCommentsByInc.get(i.id) ?? []).map((c) => ({
          id: c.id,
          incidentId: c.incidentId,
          authorId: c.authorId,
          authorName: c.authorName,
          body: c.body,
          createdAt: c.createdAt.toISOString(),
        })),
        history: (iHistoryByInc.get(i.id) ?? []).map((h) => ({
          id: h.id,
          incidentId: h.incidentId,
          actorName: h.actorName,
          fromStatus: (h.fromStatus as IncidentStatus | null) ?? null,
          toStatus: h.toStatus as IncidentStatus,
          note: h.note,
          createdAt: h.createdAt.toISOString(),
        })),
        createdAt: i.createdAt.toISOString(),
        updatedAt: i.updatedAt.toISOString(),
      })),
      notifications: notificationRows.map((n) => ({
        id: n.id,
        organizationId: n.organizationId,
        type: n.type as WorkspacePayload['notifications'][number]['type'],
        title: n.title,
        message: n.message,
        read: n.read,
        route: n.route as WorkspacePayload['notifications'][number]['route'],
        resourceId: n.resourceId ?? undefined,
        createdAt: n.createdAt.toISOString(),
      })),
      activityLogs: activityRows.map((a) => ({
        id: a.id,
        organizationId: a.organizationId,
        actorName: a.actorName,
        actorAvatar: a.actorAvatar,
        kind: a.kind as WorkspacePayload['activityLogs'][number]['kind'],
        summary: a.summary,
        entityType: a.entityType ?? null,
        entityId: a.entityId ?? null,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    wrapDbError('loadWorkspace', error);
  }
}

export async function verifyProjectInOrg(orgId: string, projectId: string): Promise<boolean> {
  const rows = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.organizationId, orgId)))
    .limit(1);
  return rows.length > 0;
}

export async function verifyTaskInOrg(orgId: string, taskId: string): Promise<boolean> {
  const rows = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.id, taskId), eq(tasks.organizationId, orgId)))
    .limit(1);
  return rows.length > 0;
}

export async function verifyIncidentInOrg(orgId: string, incidentId: string): Promise<boolean> {
  const rows = await db
    .select({ id: incidents.id })
    .from(incidents)
    .where(and(eq(incidents.id, incidentId), eq(incidents.organizationId, orgId)))
    .limit(1);
  return rows.length > 0;
}

export async function recordTaskHistory(
  orgId: string,
  taskId: string,
  actorName: string,
  field: string,
  fromValue: string,
  toValue: string
) {
  try {
    await db.insert(taskHistory).values({
      id: genId('th'),
      organizationId: orgId,
      taskId,
      actorName,
      field,
      fromValue,
      toValue,
    });
  } catch (error) {
    console.error('Failed to record task history:', error);
  }
}

export async function getUserByUid(uid: string) {
  const [row] = await db
    .select()
    .from(users)
    .where(eq(users.uid, uid))
    .limit(1);
  return row ?? null;
}

export async function getUserPreferences(userId: number): Promise<UserPreferences> {
  const [row] = await db
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);
  if (!row) {
    return { theme: 'light', notificationPrefs: DEFAULT_NOTIFICATION_PREFS };
  }
  return {
    theme: row.theme === 'dark' ? 'dark' : 'light',
    notificationPrefs: {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...(row.notificationPrefs ?? {}),
    },
  };
}

export async function saveUserPreferences(
  userId: number,
  patch: { theme?: 'light' | 'dark'; notificationPrefs?: Partial<NotificationPrefs> }
): Promise<UserPreferences> {
  const current = await getUserPreferences(userId);
  const next: UserPreferences = {
    theme: patch.theme ?? current.theme,
    notificationPrefs: {
      ...current.notificationPrefs,
      ...(patch.notificationPrefs ?? {}),
    },
  };
  await db
    .insert(userPreferences)
    .values({
      userId,
      theme: next.theme,
      notificationPrefs: next.notificationPrefs,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        theme: next.theme,
        notificationPrefs: next.notificationPrefs,
        updatedAt: new Date(),
      },
    });
  return next;
}

export async function updateUserProfile(
  uid: string,
  name: string,
  title?: string
) {
  const [updated] = await db
    .update(users)
    .set({ name })
    .where(eq(users.uid, uid))
    .returning();
  if (!updated) return null;
  await db
    .update(organizationMembers)
    .set(title ? { name, title } : { name })
    .where(eq(organizationMembers.userId, updated.id));
  return updated;
}

export async function createOrganizationForUser(
  uid: string,
  name: string,
  industry: string
): Promise<Organization & { role: Role }> {
  const user = await getUserByUid(uid);
  if (!user) throw new Error('User record not found');
  const orgId = `org-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || orgId;

  const [created] = await db
    .insert(organizations)
    .values({
      id: orgId,
      name,
      slug,
      industry,
      plan: 'Pro',
    })
    .returning();

  const depOpsId = genId('dep');
  await db.insert(departments).values({
    id: depOpsId,
    organizationId: orgId,
    name: 'Operations',
    description: 'Core operational management and reliability',
  });

  await db.insert(organizationMembers).values({
    id: genId('mem'),
    organizationId: orgId,
    userId: user.id,
    name: user.name,
    email: user.email,
    title: 'Organization Owner',
    role: 'ORG_ADMIN',
    departmentId: depOpsId,
    avatarUrl: user.avatarUrl,
    active: true,
  });

  await logOrgActivity(
    orgId,
    user.name,
    user.avatarUrl,
    'project',
    `created organization "${name}"`,
    'organization',
    orgId
  );

  return {
    id: created.id,
    name: created.name,
    slug: created.slug,
    industry: created.industry,
    plan: (created.plan as Organization['plan']) || 'Pro',
    createdAt: created.createdAt.toISOString(),
    role: 'ORG_ADMIN',
  };
}

export async function getPendingInvitationsForEmail(
  email: string
): Promise<PendingUserInvitation[]> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [];
  const rows = await db
    .select({
      id: invitations.id,
      organizationId: invitations.organizationId,
      organizationName: organizations.name,
      email: invitations.email,
      role: invitations.role,
      invitedBy: invitations.invitedBy,
      createdAt: invitations.createdAt,
    })
    .from(invitations)
    .innerJoin(organizations, eq(invitations.organizationId, organizations.id))
    .where(
      and(
        eq(invitations.status, 'PENDING'),
        sql`lower(${invitations.email}) = ${normalized}`
      )
    )
    .orderBy(desc(invitations.createdAt));

  return rows.map((r) => ({
    id: r.id,
    organizationId: r.organizationId,
    organizationName: r.organizationName,
    email: r.email,
    role: r.role as Role,
    invitedBy: r.invitedBy,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function acceptInvitationForUser(
  invitationId: string,
  uid: string,
  verifiedEmail: string
): Promise<{ ok: boolean; status: number; error?: string; organization?: Organization & { role: Role } }> {
  const user = await getUserByUid(uid);
  if (!user) return { ok: false, status: 404, error: 'User profile not found' };

  const [inv] = await db
    .select()
    .from(invitations)
    .where(eq(invitations.id, invitationId))
    .limit(1);

  if (!inv) return { ok: false, status: 404, error: 'Invitation not found' };
  if (inv.status !== 'PENDING') {
    return { ok: false, status: 409, error: 'Invitation is no longer pending' };
  }
  if (inv.email.trim().toLowerCase() !== verifiedEmail.trim().toLowerCase()) {
    return { ok: false, status: 403, error: 'Invitation email does not match your account' };
  }

  const existingMember = await db
    .select({ id: organizationMembers.id })
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.organizationId, inv.organizationId),
        eq(organizationMembers.userId, user.id)
      )
    )
    .limit(1);

  if (existingMember.length === 0) {
    await db.insert(organizationMembers).values({
      id: genId('mem'),
      organizationId: inv.organizationId,
      userId: user.id,
      name: user.name,
      email: user.email,
      title: 'Team Member',
      role: inv.role,
      departmentId: inv.departmentId,
      avatarUrl: user.avatarUrl,
      active: true,
    });
  } else {
    await db
      .update(organizationMembers)
      .set({ active: true })
      .where(eq(organizationMembers.id, existingMember[0].id));
  }

  await db
    .update(invitations)
    .set({ status: 'ACCEPTED' })
    .where(eq(invitations.id, invitationId));

  const [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, inv.organizationId))
    .limit(1);

  await logOrgActivity(
    inv.organizationId,
    user.name,
    user.avatarUrl,
    'team',
    `accepted invitation and joined as ${inv.role}`,
    'team',
    inv.organizationId
  );

  return {
    ok: true,
    status: 200,
    organization: org
      ? {
          id: org.id,
          name: org.name,
          slug: org.slug,
          industry: org.industry,
          plan: (org.plan as Organization['plan']) || 'Pro',
          createdAt: org.createdAt.toISOString(),
          role: inv.role as Role,
        }
      : undefined,
  };
}

export async function logOrgActivity(
  orgId: string,
  actorName: string,
  actorAvatar: string,
  kind: 'project' | 'task' | 'incident' | 'team' | 'comment',
  summary: string,
  entityType?: string,
  entityId?: string
) {
  try {
    await db.insert(activityLogs).values({
      id: genId('act'),
      organizationId: orgId,
      actorName,
      actorAvatar,
      kind,
      summary,
      entityType: entityType ?? null,
      entityId: entityId ?? null,
    });
  } catch (error) {
    console.error('Failed to log activity:', error);
  }
}

export async function createOrgNotification(
  orgId: string,
  type: 'INCIDENT' | 'TASK' | 'PROJECT' | 'TEAM' | 'SYSTEM',
  title: string,
  message: string,
  route: string,
  resourceId?: string
) {
  try {
    await db.insert(notifications).values({
      id: genId('ntf'),
      organizationId: orgId,
      type,
      title,
      message,
      read: false,
      route,
      resourceId,
    });
  } catch (error) {
    console.error('Failed to create notification:', error);
  }
}
