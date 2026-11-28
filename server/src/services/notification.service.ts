import { NotificationType, Role } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export interface NotificationDraft {
  type: NotificationType;
  title: string;
  message: string;
  reportId?: string | null;
  claimId?: string | null;
  campusNewsId?: string | null;
  schoolYearId?: string | null;
}

export interface NotificationRow {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  reportId: string | null;
  claimId: string | null;
  campusNewsId: string | null;
  readAt: Date | null;
  createdAt: Date;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

function clampLimit(value: unknown): number {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_LIMIT;
  return Math.min(parsed, MAX_LIMIT);
}

/**
 * Deduplicates recipient ids so one event can never create two identical rows
 * for the same user (e.g. a stream with two reports by the same reporter).
 */
export function uniqueUserIds(userIds: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const userId of userIds) {
    if (!userId || seen.has(userId)) continue;
    seen.add(userId);
    unique.push(userId);
  }
  return unique;
}

/**
 * Best-effort per-user alert. Never throws: a notification failure must never
 * fail the business action that produced it.
 */
export async function notifyUser(userId: string | null | undefined, draft: NotificationDraft): Promise<void> {
  if (!userId) return;
  try {
    await prisma.notification.create({
      data: {
        userId,
        type: draft.type,
        title: draft.title,
        message: draft.message,
        reportId: draft.reportId ?? null,
        claimId: draft.claimId ?? null,
        campusNewsId: draft.campusNewsId ?? null,
        schoolYearId: draft.schoolYearId ?? null,
      },
    });
  } catch (error: any) {
    console.warn('[Notification] Failed to create alert:', error?.message || error);
  }
}

/** Best-effort fan-out to several exact users on a single event. */
export async function notifyUsers(
  userIds: Array<string | null | undefined>,
  draft: NotificationDraft
): Promise<void> {
  const unique = uniqueUserIds(userIds);
  if (unique.length === 0) return;
  try {
    await prisma.notification.createMany({
      data: unique.map((userId) => ({
        userId,
        type: draft.type,
        title: draft.title,
        message: draft.message,
        reportId: draft.reportId ?? null,
        claimId: draft.claimId ?? null,
        campusNewsId: draft.campusNewsId ?? null,
        schoolYearId: draft.schoolYearId ?? null,
      })),
    });
  } catch (error: any) {
    console.warn('[Notification] Failed to fan out alerts:', error?.message || error);
  }
}

/**
 * Resolves a role to the users holding it right now. Role-wide alerts are
 * fanned out per user so read state stays uniform and no role-name matching is
 * needed at read time.
 */
export async function notifyRole(role: Role, draft: NotificationDraft): Promise<void> {
  try {
    const users = await prisma.user.findMany({ where: { role }, select: { id: true } });
    await notifyUsers(users.map((user) => user.id), draft);
  } catch (error: any) {
    console.warn('[Notification] Failed to resolve role recipients:', error?.message || error);
  }
}

export async function notifyRoles(roles: Role[], draft: NotificationDraft): Promise<void> {
  try {
    const users = await prisma.user.findMany({
      where: { role: { in: roles } },
      select: { id: true },
    });
    await notifyUsers(users.map((user) => user.id), draft);
  } catch (error: any) {
    console.warn('[Notification] Failed to resolve role recipients:', error?.message || error);
  }
}

/** Returns the authenticated user's feed and their current unread count. */
export async function listForUser(
  userId: string,
  options: { limit?: unknown; unreadOnly?: boolean } = {}
): Promise<{ notifications: NotificationRow[]; unreadCount: number }> {
  const take = clampLimit(options.limit);
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId, ...(options.unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: 'desc' },
      take,
      select: {
        id: true,
        type: true,
        title: true,
        message: true,
        reportId: true,
        claimId: true,
        campusNewsId: true,
        readAt: true,
        createdAt: true,
      },
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { notifications, unreadCount };
}

/** Marks one of the caller's own rows as read. Returns false when not owned. */
export async function markRead(userId: string, notificationId: string): Promise<boolean> {
  const result = await prisma.notification.updateMany({
    where: { id: notificationId, userId },
    data: { readAt: new Date() },
  });
  return result.count > 0;
}

/** Marks every unread row for the caller as read. Returns the updated count. */
export async function markAllRead(userId: string): Promise<number> {
  const result = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return result.count;
}

/** Deletes one of the caller's own rows. Returns false when not owned. */
export async function deleteNotification(userId: string, notificationId: string): Promise<boolean> {
  const result = await prisma.notification.deleteMany({
    where: { id: notificationId, userId },
  });
  return result.count > 0;
}
