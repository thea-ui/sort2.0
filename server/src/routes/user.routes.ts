import { Router, Request, Response } from 'express';

import { ReportStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { authenticate, optionalAuthenticate, requireAdmin, AuthenticatedRequest } from '../middleware/auth.js';
import { getActiveSchoolYearId } from '../services/rollover.service.js';
import { generateCertificatePDF, CertificatePdfBusyError } from '../services/certificate-pdf.service.js';
import {
  clampDeduction,
  clampSuspensionHours,
  loadOffensePolicy,
  tierForOffenseCount,
} from '../services/offense-policy.service.js';

const router = Router();

async function withSerializableRetry<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error: any) {
      lastError = error;
      if (error?.code !== 'P2034' || attempt === attempts - 1) throw error;
    }
  }
  throw lastError;
}

// GET /api/users
// Privacy: anonymous callers get a minimised projection (no email, employee ID,
// account status). Only staff roles receive the full record (RA 10173 data minimisation).
router.get('/', optionalAuthenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const role = (req as AuthenticatedRequest).userRole;
    const isStaff = role === 'ADMIN' || role === 'TEACHER' || role === 'MRF';

    // Bounded list: tenants can hold thousands of synced users, and the old
    // unbounded response materialised every row on each 20s poll.
    const rawLimit = Number.parseInt(String(req.query.limit ?? ''), 10);
    const rawOffset = Number.parseInt(String(req.query.offset ?? ''), 10);
    const take = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 500) : 500;
    const skip = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;

    const users = await prisma.user.findMany({
      where: {
        syncSource: 'ENROLLPRO',
      },
      orderBy: { name: 'asc' },
      take,
      skip,
      select: isStaff
        ? {
            id: true,
            name: true,
            email: true,
            employeeId: true,
            role: true,
            points: true,
            warningsCount: true,
            classroomSection: true,
            certificates: true,
            syncSource: true,
            gradeLevel: true,
            sectionName: true,
            createdAt: true,
            accountStatus: true,
            suspendedUntil: true,
            archivedAt: true,
            enrollmentStatus: true,
          }
        : {
            id: true,
            name: true,
            role: true,
            points: true,
            classroomSection: true,
            certificates: true,
            gradeLevel: true,
            sectionName: true,
          },
    });

    const formatted = users.map((u) => ({
      ...u,
      certificatesEarned: u.certificates,
    }));

    return res.json(formatted);
  } catch (error) {
    console.error('Fetch users error:', error);
    return res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// GET /api/users/leaderboard - Top students by points (EnrollPro-synced only)
router.get('/leaderboard', async (_req: Request, res: Response): Promise<any> => {
  try {
    const leaderboard = await prisma.user.findMany({
      where: {
        role: 'STUDENT',
        syncSource: 'ENROLLPRO',
        // Graduated/archived learners cannot sign in, so they must never be ranked.
        archivedAt: null,
      },
      orderBy: { points: 'desc' },
      take: 20,
      select: {
        id: true,
        name: true,
        points: true,
        gradeLevel: true,
        sectionName: true,
        classroomSection: true,
        certificates: true,
      },
    });

    return res.json(leaderboard);
  } catch (error) {
    console.error('Fetch leaderboard error:', error);
    return res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

// GET /api/users/me/offenses - the signed-in user's own offense history.
// Legacy rows predate the stored sanction columns, so their level and
// consequence are derived from the active offense ladder.
router.get('/me/offenses', authenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = (req as AuthenticatedRequest).userId;
    const [offenses, policy, dismissedReports] = await Promise.all([
      prisma.offense.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      }),
      loadOffensePolicy(),
      prisma.report.findMany({
        where: { reporterId: userId, status: ReportStatus.DISMISSED },
        select: { id: true, updatedAt: true },
        orderBy: { updatedAt: 'asc' },
      }),
    ]);

    // Legacy offenses predate the report_id column. A dismissal issues the
    // offense and then flips the report to DISMISSED milliseconds later, so the
    // nearest still-unclaimed dismissed report is a safe reconstruction.
    const LEGACY_LINK_WINDOW_MS = 5 * 60 * 1000;
    const claimedReports = new Set(
      offenses.map((offense) => offense.reportId).filter((id): id is string => Boolean(id))
    );
    const availableReports = dismissedReports.filter((report) => !claimedReports.has(report.id));
    const usedReportIds = new Set<string>();
    const inferredReportIds = new Map<string, string>();
    for (const offense of offenses) {
      if (offense.reportId) continue;
      let best: { id: string; delta: number } | null = null;
      for (const report of availableReports) {
        if (usedReportIds.has(report.id)) continue;
        const delta = report.updatedAt.getTime() - offense.createdAt.getTime();
        if (delta < 0 || delta > LEGACY_LINK_WINDOW_MS) continue;
        if (!best || delta < best.delta) best = { id: report.id, delta };
      }
      if (!best) continue;
      usedReportIds.add(best.id);
      inferredReportIds.set(offense.id, best.id);
    }

    const payload = offenses.map((offense, index) => {
      const level = offense.offenseLevel ?? index + 1;
      const { tier } = tierForOffenseCount(policy, level - 1);
      const storedPoints = offense.pointsDeducted ?? 0;
      const pointsDeducted =
        offense.severity === 'DEDUCT'
          ? storedPoints > 0
            ? storedPoints
            : tier.points
          : 0;
      const expiryHours =
        offense.expiresAt && offense.createdAt
          ? Math.max(
              1,
              Math.round(
                (offense.expiresAt.getTime() - offense.createdAt.getTime()) / (60 * 60 * 1000)
              )
            )
          : null;
      const suspensionHours =
        offense.severity === 'SUSPENSION'
          ? offense.suspensionHours ?? expiryHours ?? tier.hours
          : null;

      return {
        id: offense.id,
        userId: offense.userId,
        description: offense.description,
        severity: offense.severity,
        timestamp: offense.createdAt.toISOString().replace('T', ' ').substring(0, 16),
        createdAt: offense.createdAt.toISOString(),
        expiresAt: offense.expiresAt?.toISOString() ?? null,
        reportId: offense.reportId ?? inferredReportIds.get(offense.id) ?? null,
        level,
        pointsDeducted,
        suspensionHours,
      };
    });

    return res.json(payload);
  } catch (error) {
    console.error('Fetch my offenses error:', error);
    return res.status(500).json({ error: 'Failed to fetch offenses' });
  }
});

// POST /api/users/:id/warn - Issue an offense by severity type (admin only)
router.post('/:id/warn', requireAdmin, async (req: Request, res: Response): Promise<any> => {
  try {
    const { id } = req.params;
    const { description, reportId } = req.body ?? {};
    const targetId = Array.isArray(id) ? id[0] : id;

    if (description !== undefined && typeof description !== 'string') {
      return res.status(400).json({ error: 'description must be a string', code: 'INVALID_DESCRIPTION' });
    }
    if (reportId !== undefined && reportId !== null && typeof reportId !== 'string') {
      return res.status(400).json({ error: 'reportId must be a string', code: 'INVALID_REPORT_ID' });
    }

    const activeSchoolYearId = await getActiveSchoolYearId();
    const actor = req as AuthenticatedRequest;
    const offenseDescription =
      (typeof description === 'string' ? description.trim() : '') || 'Violation of waste management rules';
    const linkedReportId = typeof reportId === 'string' && reportId.trim() ? reportId.trim() : null;
    const offensePolicy = await loadOffensePolicy();

    const result = await withSerializableRetry(() =>
      prisma.$transaction(
        async (tx) => {
          const user = await tx.user.findUnique({ where: { id: targetId } });
          if (!user) {
            throw Object.assign(new Error('User not found'), { status: 404, code: 'USER_NOT_FOUND' });
          }

          // The offense ladder deducts student points and suspends accounts.
          // Faculty reports (waste or asset) are dismissed without a sanction.
          if (user.role !== Role.STUDENT) {
            throw Object.assign(
              new Error(
                'Offenses apply only to student accounts. Dismiss this faculty report without a sanction.'
              ),
              { status: 409, code: 'TARGET_NOT_STUDENT' }
            );
          }

          const settings = await tx.systemSetting.findUnique({ where: { id: 'default_setting' } });
          const { level: offenseLevel, tier } = tierForOffenseCount(offensePolicy, user.warningsCount);
          const effectiveSeverity = tier.action;

          let updatedUser = user;
          let pointsDeducted = 0;
          let appliedSuspensionHours: number | null = null;
          let suspendedUntil: Date | null = null;

          if (effectiveSeverity === 'WARNING') {
            updatedUser = await tx.user.update({
              where: { id: targetId },
              data: { warningsCount: { increment: 1 } },
            });
          } else if (effectiveSeverity === 'DEDUCT') {
            pointsDeducted = clampDeduction(
              tier.points,
              user.points,
              settings?.warningAutoDeductAmount ?? 10
            );

            updatedUser = await tx.user.update({
              where: { id: targetId },
              data: {
                warningsCount: { increment: 1 },
                ...(pointsDeducted > 0 ? { points: { decrement: pointsDeducted } } : {}),
              },
            });

            if (pointsDeducted > 0) {
              await tx.pointHistory.create({
                data: {
                  userId: targetId,
                  amount: -pointsDeducted,
                  reason: `Offense penalty: ${offenseDescription}`,
                  schoolYearId: activeSchoolYearId,
                },
              });
            }
          } else {
            appliedSuspensionHours = clampSuspensionHours(
              tier.hours,
              settings?.suspensionDurationHours ?? 24
            );
            suspendedUntil = new Date(Date.now() + appliedSuspensionHours * 60 * 60 * 1000);

            updatedUser = await tx.user.update({
              where: { id: targetId },
              data: {
                warningsCount: { increment: 1 },
                accountStatus: 'SUSPENDED',
                suspendedUntil,
              },
            });

            await tx.userSession.deleteMany({ where: { userId: targetId } });
          }

          const offense = await tx.offense.create({
            data: {
              userId: targetId,
              description: offenseDescription,
              severity: effectiveSeverity as any,
              schoolYearId: activeSchoolYearId,
              reportId: linkedReportId,
              offenseLevel,
              pointsDeducted,
              suspensionHours: appliedSuspensionHours,
              ...(suspendedUntil ? { expiresAt: suspendedUntil } : {}),
            },
          });

          await tx.auditLog.create({
            data: {
              actorName: actor.userName || 'Admin',
              actorRole: actor.userRole || 'ADMIN',
              actionType: 'OFFENSE_ISSUED',
              details:
                `target=${user.name}; offense=${offenseLevel}; severity=${effectiveSeverity}; ` +
                `points=${pointsDeducted}; hours=${appliedSuspensionHours ?? 0}; ` +
                `report=${linkedReportId ?? 'none'}; ${offenseDescription}`,
              schoolYearId: activeSchoolYearId,
            },
          });

          return {
            offense,
            updatedUser,
            effectiveSeverity,
            offenseLevel,
            pointsDeducted,
            appliedSuspensionHours,
          };
        },
        { isolationLevel: 'Serializable' }
      )
    );

    const {
      offense,
      updatedUser,
      effectiveSeverity,
      offenseLevel,
      pointsDeducted,
      appliedSuspensionHours,
    } = result;
    const warningsCount = updatedUser.warningsCount;

    return res.json({
      message:
        effectiveSeverity === 'SUSPENSION'
          ? `Account suspended for ${appliedSuspensionHours} hours`
          : effectiveSeverity === 'DEDUCT'
            ? pointsDeducted > 0
              ? `${pointsDeducted} points deducted`
              : 'Offense recorded (no points deducted)'
            : 'Warning issued',
      offense: {
        ...offense,
        level: offenseLevel,
        pointsDeducted,
        suspensionHours: appliedSuspensionHours,
        issuedByName: actor.userName || 'Admin',
        reportId: linkedReportId,
      },
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        points: updatedUser.points,
        warningsCount: updatedUser.warningsCount,
        accountStatus: updatedUser.accountStatus,
        suspendedUntil: updatedUser.suspendedUntil,
      },
      warningsCount,
      offenseLevel,
      pointsDeducted,
      suspensionHours: appliedSuspensionHours,
    });
  } catch (error: any) {
    if (error?.status) {
      return res.status(error.status).json({ error: error.message, code: error.code });
    }
    console.error('Warn user error:', error);
    return res.status(500).json({ error: 'Failed to issue warning' });
  }
});

// POST /api/users/:id/deduct-points - Deduct points directly (admin only)
router.post('/:id/deduct-points', requireAdmin, async (req: Request, res: Response): Promise<any> => {
  try {
    const { id } = req.params;
    const { amount, reason } = req.body;

    const targetId = Array.isArray(id) ? id[0] : id;
    const user = await prisma.user.findUnique({ where: { id: targetId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const deductAmount = Math.abs(parseInt(amount) || 0);
    if (deductAmount <= 0) {
      return res.status(400).json({ error: 'Invalid deduction amount' });
    }

    // Prevent points from going below 0
    const actualDeduction = Math.min(deductAmount, user.points);

    if (actualDeduction <= 0) {
      return res.json({ message: 'No points to deduct', points: 0 });
    }

    // The ledger and the balance must move together, and the ledger must record
    // the amount ACTUALLY deducted (not the requested amount) or the history
    // stops reconciling with users.points.
    const activeSchoolYearId = await getActiveSchoolYearId();
    const updatedUser = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: targetId },
        data: { points: { decrement: actualDeduction } },
      });

      await tx.pointHistory.create({
        data: {
          userId: targetId,
          amount: -actualDeduction,
          reason: reason || 'Admin point deduction',
          schoolYearId: activeSchoolYearId,
        },
      });

      return updated;
    });

    return res.json({
      message: `${actualDeduction} points deducted`,
      points: updatedUser.points,
      requestedAmount: deductAmount,
    });
  } catch (error) {
    console.error('Deduct points error:', error);
    return res.status(500).json({ error: 'Failed to deduct points' });
  }
});

// POST /api/users/:id/claim-certificate — claim a certificate (authenticated user or admin)
router.post('/:id/claim-certificate', authenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const { id } = req.params;
    const { certificateName } = req.body;
    const targetId = Array.isArray(id) ? id[0] : id;
    const reqUser = req as AuthenticatedRequest;

    // Only the user themselves or an admin can claim
    if (reqUser.userId !== targetId && reqUser.userRole !== 'ADMIN') {
      return res.status(403).json({ error: 'Can only claim your own certificate', code: 'FORBIDDEN' });
    }

    if (!certificateName || typeof certificateName !== 'string' || certificateName.trim().length === 0) {
      return res.status(400).json({ error: 'certificateName is required' });
    }

    const user = await prisma.user.findUnique({ where: { id: targetId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.role !== 'STUDENT') {
      return res.status(400).json({ error: 'Only students can claim certificates' });
    }

    // Check threshold
    const settings = await prisma.systemSetting.findUnique({ where: { id: 'default_setting' } });
    const threshold = settings?.certificatePointThreshold ?? 500;

    if (user.points < threshold) {
      return res.status(400).json({
        error: `Insufficient points. Need ${threshold}, have ${user.points}`,
        code: 'INSUFFICIENT_POINTS',
        required: threshold,
        current: user.points,
      });
    }

    // Check if already claimed
    const existingCerts = user.certificates || [];
    if (existingCerts.includes(certificateName.trim())) {
      return res.status(409).json({
        error: 'Certificate already claimed',
        code: 'ALREADY_CLAIMED',
      });
    }

    // Award certificate
    const updated = await prisma.user.update({
      where: { id: targetId },
      data: {
        certificates: { push: certificateName.trim() },
      },
      select: { id: true, name: true, points: true, certificates: true },
    });

    console.log(`[Certificate] ${user.name} claimed "${certificateName.trim()}" (${user.points} pts)`);
    return res.json({
      message: 'Certificate claimed successfully',
      user: { ...updated, certificatesEarned: updated.certificates },
    });
  } catch (error) {
    console.error('Claim certificate error:', error);
    return res.status(500).json({ error: 'Failed to claim certificate' });
  }
});

// POST /api/users/claim-certificates-batch — auto-claim for all qualified students (admin only)
router.post('/claim-certificates-batch', requireAdmin, async (req: Request, res: Response): Promise<any> => {
  try {
    const { certificateName } = req.body;

    if (!certificateName || typeof certificateName !== 'string' || certificateName.trim().length === 0) {
      return res.status(400).json({ error: 'certificateName is required' });
    }

    const settings = await prisma.systemSetting.findUnique({ where: { id: 'default_setting' } });
    const threshold = settings?.certificatePointThreshold ?? 500;

    // Find all students who meet threshold and haven't claimed this cert yet
    const qualifiedStudents = await prisma.user.findMany({
      where: {
        role: 'STUDENT',
        syncSource: 'ENROLLPRO',
        points: { gte: threshold },
      },
      select: { id: true, name: true, points: true, certificates: true },
    });

    const certName = certificateName.trim();
    const newlyAwarded: { id: string; name: string; points: number }[] = [];
    const alreadyHad: { id: string; name: string }[] = [];

    for (const student of qualifiedStudents) {
      const existingCerts = student.certificates || [];
      if (existingCerts.includes(certName)) {
        alreadyHad.push({ id: student.id, name: student.name });
        continue;
      }

      await prisma.user.update({
        where: { id: student.id },
        data: { certificates: { push: certName } },
      });

      newlyAwarded.push({ id: student.id, name: student.name, points: student.points });
    }

    console.log(`[Certificate Batch] "${certName}" awarded to ${newlyAwarded.length} students (${alreadyHad.length} already had it)`);

    return res.json({
      message: `Certificate "${certName}" awarded to ${newlyAwarded.length} students`,
      certificateName: certName,
      threshold,
      awarded: newlyAwarded,
      alreadyHad,
      summary: {
        totalQualified: qualifiedStudents.length,
        newlyAwarded: newlyAwarded.length,
        alreadyClaimed: alreadyHad.length,
      },
    });
  } catch (error) {
    console.error('Batch certificate error:', error);
    return res.status(500).json({ error: 'Failed to award certificates' });
  }
});

// GET /api/users/:id/certificate/:certName/download — download certificate PDF
router.get('/:id/certificate/:certName/download', authenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const { id } = req.params;
    const certName = String(req.params.certName);
    const targetId = Array.isArray(id) ? id[0] : id;
    const reqUser = req as AuthenticatedRequest;

    // Only the user themselves or an admin can download
    if (reqUser.userId !== targetId && reqUser.userRole !== 'ADMIN') {
      return res.status(403).json({ error: 'Can only download your own certificate', code: 'FORBIDDEN' });
    }

    const user = await prisma.user.findUnique({ where: { id: targetId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const decodedCertName = decodeURIComponent(certName);
    const certificates = user.certificates || [];

    if (!certificates.includes(decodedCertName)) {
      return res.status(404).json({ error: 'Certificate not earned yet', code: 'NOT_EARNED' });
    }

    // Get active school year for the certificate
    const activeSY = await prisma.schoolYear.findFirst({ where: { isActive: true } });
    const schoolYearLabel = activeSY?.label || 'Current';

    // Get leaderboard rank for this user
    // Rank without materialising the whole leaderboard: count the students
    // ahead of this user's points (ties share the rank).
    const studentsAhead = await prisma.user.count({
      where: {
        role: 'STUDENT',
        syncSource: 'ENROLLPRO',
        archivedAt: null,
        enrollmentStatus: { notIn: ['NOT_ENROLLED', 'ALUMNI'] },
        points: { gt: user.points },
      },
    });
    const rank = studentsAhead + 1;

    const pdfBuffer = await generateCertificatePDF({
      studentName: user.name,
      certificateName: decodedCertName,
      schoolYear: schoolYearLabel,
      points: user.points,
      rank: rank || 1,
      gradeLevel: user.gradeLevel || undefined,
      sectionName: user.sectionName || undefined,
      lrn: user.enrollproLrn || undefined,
      dateAwarded: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    });

    const safeFileName = decodedCertName.replace(/[^a-zA-Z0-9]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}_${user.name.replace(/[^a-zA-Z0-9]/g, '_')}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length.toString());

    return res.send(pdfBuffer);
  } catch (error) {
    if (error instanceof CertificatePdfBusyError) {
      res.setHeader('Retry-After', '5');
      return res.status(429).json({ error: error.message, code: error.code });
    }
    console.error('Download certificate error:', error);
    return res.status(500).json({ error: 'Failed to generate certificate PDF' });
  }
});

// GET /api/users/:id/certificate/:certName/view — view certificate PDF in browser
router.get('/:id/certificate/:certName/view', authenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const { id } = req.params;
    const certName = String(req.params.certName);
    const targetId = Array.isArray(id) ? id[0] : id;
    const reqUser = req as AuthenticatedRequest;

    if (reqUser.userId !== targetId && reqUser.userRole !== 'ADMIN') {
      return res.status(403).json({ error: 'Can only view your own certificate', code: 'FORBIDDEN' });
    }

    const user = await prisma.user.findUnique({ where: { id: targetId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const decodedCertName = decodeURIComponent(certName);
    const certificates = user.certificates || [];

    if (!certificates.includes(decodedCertName)) {
      return res.status(404).json({ error: 'Certificate not earned yet', code: 'NOT_EARNED' });
    }

    const activeSY = await prisma.schoolYear.findFirst({ where: { isActive: true } });
    const schoolYearLabel = activeSY?.label || 'Current';

    // Rank without materialising the whole leaderboard: count the students
    // ahead of this user's points (ties share the rank).
    const studentsAhead = await prisma.user.count({
      where: {
        role: 'STUDENT',
        syncSource: 'ENROLLPRO',
        archivedAt: null,
        enrollmentStatus: { notIn: ['NOT_ENROLLED', 'ALUMNI'] },
        points: { gt: user.points },
      },
    });
    const rank = studentsAhead + 1;

    const pdfBuffer = await generateCertificatePDF({
      studentName: user.name,
      certificateName: decodedCertName,
      schoolYear: schoolYearLabel,
      points: user.points,
      rank: rank || 1,
      gradeLevel: user.gradeLevel || undefined,
      sectionName: user.sectionName || undefined,
      lrn: user.enrollproLrn || undefined,
      dateAwarded: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${decodedCertName}_${user.name}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length.toString());

    return res.send(pdfBuffer);
  } catch (error) {
    if (error instanceof CertificatePdfBusyError) {
      res.setHeader('Retry-After', '5');
      return res.status(429).json({ error: error.message, code: error.code });
    }
    console.error('View certificate error:', error);
    return res.status(500).json({ error: 'Failed to generate certificate PDF' });
  }
});

export default router;
