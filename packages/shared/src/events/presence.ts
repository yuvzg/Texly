import { z } from 'zod';
import {
  DocumentIdSchema,
  ProjectIdSchema,
  UserIdSchema,
  WorkspaceIdSchema,
} from '../ids/index.js';
import { ProjectRoleSchema, WorkspaceRoleSchema } from '../enums/roles.js';

export const PresenceStatusSchema = z.enum(['online', 'idle']);
export type PresenceStatus = z.infer<typeof PresenceStatusSchema>;

export const PresenceActivitySchema = z.enum(['viewing', 'editing']);
export type PresenceActivity = z.infer<typeof PresenceActivitySchema>;

export const PresenceUserSchema = z
  .object({
    userId: UserIdSchema,
    displayName: z.string().min(1).max(120),
    avatarUrl: z.string().url().nullable().optional(),
    workspaceId: WorkspaceIdSchema.optional(),
    projectId: ProjectIdSchema.optional(),
    documentId: DocumentIdSchema.nullable().optional(),
    status: PresenceStatusSchema,
    activity: PresenceActivitySchema,
    lastActiveAt: z.string().datetime(),
  })
  .strict();
export type PresenceUser = z.infer<typeof PresenceUserSchema>;

export const PresenceHeartbeatRequestSchema = z
  .object({
    projectId: ProjectIdSchema.optional(),
    documentId: DocumentIdSchema.nullable().optional(),
    activity: PresenceActivitySchema.default('viewing'),
  })
  .strict();
export type PresenceHeartbeatRequest = z.infer<typeof PresenceHeartbeatRequestSchema>;

export const PresenceJoinedEventSchema = z
  .object({
    eventId: z.string(),
    type: z.literal('presence:joined'),
    projectId: ProjectIdSchema,
    user: PresenceUserSchema,
    timestamp: z.string().datetime(),
  })
  .strict();
export type PresenceJoinedEvent = z.infer<typeof PresenceJoinedEventSchema>;

export const PresenceLeftEventSchema = z
  .object({
    eventId: z.string(),
    type: z.literal('presence:left'),
    projectId: ProjectIdSchema,
    userId: UserIdSchema,
    timestamp: z.string().datetime(),
  })
  .strict();
export type PresenceLeftEvent = z.infer<typeof PresenceLeftEventSchema>;

export const PresenceUpdatedEventSchema = z
  .object({
    eventId: z.string(),
    type: z.literal('presence:updated'),
    projectId: ProjectIdSchema,
    user: PresenceUserSchema,
    timestamp: z.string().datetime(),
  })
  .strict();
export type PresenceUpdatedEvent = z.infer<typeof PresenceUpdatedEventSchema>;

export const PresenceStateEventSchema = z
  .object({
    eventId: z.string(),
    type: z.literal('presence:state'),
    projectId: ProjectIdSchema,
    users: z.array(PresenceUserSchema),
    timestamp: z.string().datetime(),
  })
  .strict();
export type PresenceStateEvent = z.infer<typeof PresenceStateEventSchema>;

export const DocumentPresenceUpdateSchema = z
  .object({
    projectId: ProjectIdSchema,
    documentId: DocumentIdSchema,
    activity: PresenceActivitySchema.default('viewing'),
  })
  .strict();
export type DocumentPresenceUpdate = z.infer<typeof DocumentPresenceUpdateSchema>;

export const WorkspaceJoinEventSchema = z
  .object({
    workspaceId: WorkspaceIdSchema,
  })
  .strict();
export type WorkspaceJoinEvent = z.infer<typeof WorkspaceJoinEventSchema>;

export const CollaborationMemberUpdatedEventSchema = z
  .object({
    eventId: z.string(),
    type: z.enum(['workspace:member_updated', 'workspace:member_removed']),
    workspaceId: WorkspaceIdSchema.optional(),
    projectId: ProjectIdSchema.optional(),
    userId: UserIdSchema,
    role: z.union([ProjectRoleSchema, WorkspaceRoleSchema]).optional(),
    timestamp: z.string().datetime(),
  })
  .strict();
export type CollaborationMemberUpdatedEvent = z.infer<
  typeof CollaborationMemberUpdatedEventSchema
>;
