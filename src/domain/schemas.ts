import { z } from 'zod';

export const roleSchema = z.enum([
  'SUPER_ADMIN',
  'ORG_ADMIN',
  'MANAGER',
  'TEAM_MEMBER',
  'VIEWER',
]);

export const prioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

export const projectStatusSchema = z.enum([
  'PLANNING',
  'ACTIVE',
  'ON_HOLD',
  'COMPLETED',
  'CANCELLED',
]);

export const projectHealthSchema = z.enum(['ON_TRACK', 'AT_RISK', 'DELAYED']);

export const taskStatusSchema = z.enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']);

export const incidentStatusSchema = z.enum([
  'OPEN',
  'ACKNOWLEDGED',
  'INVESTIGATING',
  'RESOLVED',
  'CLOSED',
]);

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(100),
  description: z.string().trim().min(4, 'Provide a brief description').max(400),
  status: projectStatusSchema.default('PLANNING'),
  health: projectHealthSchema.default('ON_TRACK'),
  priority: prioritySchema.default('MEDIUM'),
  progress: z.coerce.number().int().min(0).max(100).default(0),
  ownerId: z.string().trim().min(1, 'Select a project owner'),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  iconKey: z
    .enum(['rocket', 'leaf', 'cart', 'cap', 'shield', 'layers', 'globe', 'cpu'])
    .default('layers'),
  accent: z.enum(['purple', 'green', 'orange', 'blue']).default('purple'),
});

export const updateProjectSchema = createProjectSchema.partial().extend({
  archived: z.boolean().optional(),
  memberIds: z.array(z.string().trim().min(1)).max(50).optional(),
});

export const createTaskSchema = z.object({
  projectId: z.string().trim().min(1, 'Select a project'),
  title: z.string().trim().min(2, 'Task title must be at least 2 characters').max(140),
  description: z.string().trim().max(800).default(''),
  status: taskStatusSchema.default('TODO'),
  priority: prioritySchema.default('MEDIUM'),
  assigneeId: z.string().trim().min(1, 'Assign a team member'),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
});

export const updateTaskSchema = createTaskSchema.partial().extend({
  sortOrder: z.number().int().min(0).optional(),
});

export const createAttachmentSchema = z.object({
  fileName: z.string().trim().min(1, 'File name is required').max(140),
  mimeType: z.string().trim().min(3, 'MIME type is required').max(120),
  sizeBytes: z.coerce.number().int().min(1).max(25 * 1024 * 1024),
  url: z
    .string()
    .trim()
    .min(1, 'Attachment URL is required')
    .max(500)
    .refine(
      (val) => {
        if (val.startsWith('/') && !val.startsWith('//')) return true;
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          return false;
        }
      },
      { message: 'Only safe http://, https://, or relative URLs are allowed' }
    ),
});

export const createIncidentSchema = z.object({
  title: z.string().trim().min(3, 'Incident title must be at least 3 characters').max(140),
  description: z.string().trim().min(5, 'Describe the incident impact').max(1200),
  category: z.string().trim().min(2, 'Category is required').max(60),
  severity: prioritySchema.default('MEDIUM'),
  projectId: z.string().trim().min(1, 'Select affected project'),
  assigneeId: z.string().trim().min(1, 'Assign an incident owner'),
});

export const updateIncidentSchema = z.object({
  status: incidentStatusSchema.optional(),
  severity: prioritySchema.optional(),
  assigneeId: z.string().trim().min(1).optional(),
  resolutionNotes: z.string().trim().max(2000).optional(),
  note: z.string().trim().max(400).optional(),
});

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(1000),
});

export const createInvitationSchema = z.object({
  email: z.string().trim().email('Enter a valid work email address'),
  role: roleSchema.default('TEAM_MEMBER'),
  departmentId: z.string().trim().min(1, 'Select a department'),
});

export const createOrgSchema = z.object({
  name: z.string().trim().min(2, 'Organization name must be at least 2 characters').max(80),
  industry: z.string().trim().min(2, 'Industry is required').max(80),
});

export const updateOrgSchema = z.object({
  name: z.string().trim().min(2).max(80),
  industry: z.string().trim().min(2).max(80),
});

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2, 'Department name must be at least 2 characters').max(60),
  description: z.string().trim().max(240).default(''),
});

export const updateMemberSchema = z.object({
  role: roleSchema.optional(),
  departmentId: z.string().trim().min(1).optional(),
  active: z.boolean().optional(),
  title: z.string().trim().min(2).max(80).optional(),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  title: z.string().trim().min(2).max(80).optional(),
});

export const updatePreferencesSchema = z.object({
  theme: z.enum(['light', 'dark']).optional(),
  notificationPrefs: z
    .object({
      incidentAlerts: z.boolean(),
      taskAssignments: z.boolean(),
      projectDeadlines: z.boolean(),
      teamUpdates: z.boolean(),
    })
    .partial()
    .optional(),
});
