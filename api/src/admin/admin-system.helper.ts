import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { diffChangedFields } from '../audit-logs/audit-log.sanitizer.js';
import type { AuditLogService } from '../audit-logs/audit-log.service.js';
import {
  AUDIT_ACTIONS,
  AUDIT_MODULES,
  type AuditRequestContext,
} from '../audit-logs/audit-log.types.js';
import type { AuthUser } from '../auth/auth-user.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const SYSTEM_ROLES = new Set(['SUPERADMIN', 'ADMIN', 'STUDENT']);

const DEFAULT_SYSTEM_SETTINGS = {
  id: 'default',
  institutionName: 'I-SHARP Academy',
  tagline: 'Premier NEET & Medical Entrance Coaching Centre',
  supportEmail: 'support@isharpacademy.in',
  supportPhone: '+91 94440 12345',
  currentAcademicYear: '2026-2027',
  defaultTestDurationMinutes: 180,
  defaultPositiveMarks: 4,
  defaultNegativeMarks: 1,
  passingScorePercentage: 50,
  autoSubmitOnTimeout: true,
  resultReleasePolicy: 'SCHEDULED' as const,
  bilingualDefault: true,
  allowStudentReviewAfterRelease: true,
};

const DEFAULT_ROLE_TITLES: Record<string, string> = {
  SUPERADMIN: 'Super Administrator',
  ADMIN: 'Academic Administrator',
  STUDENT: 'Student',
  QUESTION_MANAGER: 'Question Bank Manager',
};

const SCREEN_MODULES = [
  { id: 'overview', label: 'Overview & Dashboard' },
  { id: 'students', label: 'Students & Enrollment' },
  { id: 'courses', label: 'Courses & Curriculum' },
  { id: 'questions', label: 'Question Bank' },
  { id: 'test-series', label: 'Test Series & Exams' },
  { id: 'results', label: 'Results & Analytics' },
  { id: 'roles', label: 'Roles & Permissions' },
  { id: 'settings', label: 'Settings & Audit Logs' },
];

function buildDefaultPermissionsForRole(roleName: string) {
  const isSuper = roleName === 'SUPERADMIN';
  const isAdmin = roleName === 'ADMIN';
  const isQm = roleName === 'QUESTION_MANAGER';
  return SCREEN_MODULES.map((s) => ({
    screenId: s.id,
    module: s.label,
    canRead: isSuper || isAdmin || (isQm && s.id === 'questions'),
    canCreate: isSuper || (isAdmin && s.id !== 'roles' && s.id !== 'settings') || (isQm && s.id === 'questions'),
    canEdit: isSuper || (isAdmin && s.id !== 'roles' && s.id !== 'settings') || (isQm && s.id === 'questions'),
    canDelete: isSuper || (isAdmin && (s.id === 'students' || s.id === 'questions' || s.id === 'test-series')),
  }));
}

export async function getSystemSettingsRecord(prisma: PrismaService) {
  const existing = await prisma.systemSetting.findUnique({
    where: { id: 'default' },
  });
  return existing ?? { ...DEFAULT_SYSTEM_SETTINGS, updatedAt: new Date() };
}

export async function updateSystemSettingsRecord(
  prisma: PrismaService,
  actor: AuthUser,
  body: unknown,
  context?: AuditRequestContext,
  auditLogService?: AuditLogService,
) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException('Settings payload must be an object');
  }
  const input = body as Record<string, unknown>;
  const data: Record<string, unknown> = {};

  const strField = (key: string, maxLen: number) => {
    if (input[key] !== undefined) {
      if (typeof input[key] !== 'string' || !input[key].trim()) {
        throw new BadRequestException(`${key} must be a non-empty string`);
      }
      data[key] = input[key].trim().slice(0, maxLen);
    }
  };
  const intField = (key: string, min: number, max: number) => {
    if (input[key] !== undefined) {
      const val = Number(input[key]);
      if (!Number.isInteger(val) || val < min || val > max) {
        throw new BadRequestException(`${key} must be an integer between ${min} and ${max}`);
      }
      data[key] = val;
    }
  };
  const boolField = (key: string) => {
    if (input[key] !== undefined) {
      if (typeof input[key] !== 'boolean') {
        throw new BadRequestException(`${key} must be a boolean`);
      }
      data[key] = input[key];
    }
  };

  strField('institutionName', 200);
  strField('tagline', 300);
  strField('supportEmail', 320);
  strField('supportPhone', 32);
  strField('currentAcademicYear', 32);
  intField('defaultTestDurationMinutes', 5, 360);
  intField('defaultPositiveMarks', 1, 20);
  intField('defaultNegativeMarks', 0, 20);
  intField('passingScorePercentage', 1, 100);
  boolField('autoSubmitOnTimeout');
  boolField('bilingualDefault');
  boolField('allowStudentReviewAfterRelease');

  if (input.resultReleasePolicy !== undefined) {
    if (
      input.resultReleasePolicy !== 'IMMEDIATE' &&
      input.resultReleasePolicy !== 'SCHEDULED' &&
      input.resultReleasePolicy !== 'MANUAL'
    ) {
      throw new BadRequestException('Invalid resultReleasePolicy');
    }
    data.resultReleasePolicy = input.resultReleasePolicy;
  }

  const previous = await prisma.systemSetting?.findUnique?.({
    where: { id: 'default' },
  });

  type TxClient = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];
  const execute = async (tx: TxClient) => {
    const record = await tx.systemSetting.upsert({
      where: { id: 'default' },
      create: {
        ...DEFAULT_SYSTEM_SETTINGS,
        ...data,
        updatedById: actor.profileId,
      },
      update: {
        ...data,
        updatedById: actor.profileId,
      },
    });

    const changedKeys = Object.keys(data);
    const { previousValues, newValues } = diffChangedFields(
      (previous ?? DEFAULT_SYSTEM_SETTINGS) as Record<string, unknown>,
      record as Record<string, unknown>,
      changedKeys,
    );

    if (auditLogService) {
      await auditLogService.record(
        {
          actor,
          action: AUDIT_ACTIONS.CONFIGURATION_CHANGE,
          module: AUDIT_MODULES.SETTINGS,
          targetEntityType: 'SystemSettings',
          targetEntityId: 'default',
          targetEntityName: record.institutionName,
          details: `Updated system settings (${changedKeys.join(', ') || 'no-op'}).`,
          previousValues,
          newValues,
          context,
        },
        tx,
      );
    }

    return record;
  };

  const updated =
    typeof prisma.$transaction === 'function'
      ? await prisma.$transaction(execute)
      : await execute(prisma as unknown as TxClient);

  return updated;
}

export async function listAdminRolesRecord(prisma: PrismaService) {
  const roles = await prisma.role.findMany({
    orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    include: { _count: { select: { userRoles: true } } },
  });

  return {
    roles: roles.map((r) => ({
      id: r.id,
      name: r.name,
      title: r.title || DEFAULT_ROLE_TITLES[r.name] || r.name,
      description: r.description || '',
      isSystem: r.isSystem || SYSTEM_ROLES.has(r.name),
      usersCount: r._count?.userRoles ?? 0,
      permissions:
        Array.isArray(r.permissions) && r.permissions.length > 0
          ? r.permissions
          : buildDefaultPermissionsForRole(r.name),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    })),
    screens: SCREEN_MODULES,
  };
}

export async function createAdminRoleRecord(
  prisma: PrismaService,
  actor: AuthUser,
  body: unknown,
  context?: AuditRequestContext,
  auditLogService?: AuditLogService,
) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException('Role payload must be an object');
  }
  const input = body as Record<string, unknown>;
  const rawName = typeof input.name === 'string' ? input.name.trim().toUpperCase() : '';
  if (!rawName || !/^[A-Z0-9_]{2,50}$/.test(rawName)) {
    throw new BadRequestException(
      'Role name must be 2-50 uppercase letters, digits, or underscores',
    );
  }
  const existing = await prisma.role.findUnique({ where: { name: rawName } });
  if (existing) {
    throw new ConflictException(`Role "${rawName}" already exists`);
  }
  const title =
    typeof input.title === 'string' && input.title.trim()
      ? input.title.trim().slice(0, 100)
      : rawName;
  const description =
    typeof input.description === 'string'
      ? input.description.trim().slice(0, 255)
      : null;
  const permissions = Array.isArray(input.permissions)
    ? (input.permissions as Prisma.InputJsonValue)
    : [];

  const created = await prisma.$transaction(async (tx) => {
    const role = await tx.role.create({
      data: {
        name: rawName,
        title,
        description,
        permissions,
        isSystem: false,
      },
    });

    if (auditLogService) {
      await auditLogService.record(
        {
          actor,
          action: AUDIT_ACTIONS.CREATE,
          module: AUDIT_MODULES.ROLES,
          targetEntityType: 'Role',
          targetEntityId: role.id,
          targetEntityName: role.name,
          details: `Created role ${title} (${role.name}).`,
          newValues: { name: role.name, title: role.title, description: role.description },
          context,
        },
        tx,
      );
    }

    return role;
  });

  return {
    id: created.id,
    name: created.name,
    title: created.title || created.name,
    description: created.description || '',
    isSystem: created.isSystem,
    usersCount: 0,
    permissions: Array.isArray(created.permissions) ? created.permissions : [],
  };
}

export async function updateAdminRoleRecord(
  prisma: PrismaService,
  actor: AuthUser,
  roleId: string,
  body: unknown,
  context?: AuditRequestContext,
  auditLogService?: AuditLogService,
) {
  const existing = await prisma.role.findUnique({
    where: { id: roleId },
    include: { _count: { select: { userRoles: true } } },
  });
  if (!existing) {
    throw new NotFoundException('Role not found');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException('Role payload must be an object');
  }
  const input = body as Record<string, unknown>;
  if (
    (existing.isSystem || SYSTEM_ROLES.has(existing.name)) &&
    typeof input.name === 'string' &&
    input.name.trim().toUpperCase() !== existing.name
  ) {
    throw new ForbiddenException('System role names cannot be modified');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const role = await tx.role.update({
      where: { id: roleId },
      data: {
        ...(typeof input.title === 'string' && input.title.trim()
          ? { title: input.title.trim().slice(0, 100) }
          : {}),
        ...(typeof input.description === 'string'
          ? { description: input.description.trim().slice(0, 255) }
          : {}),
        ...(Array.isArray(input.permissions)
          ? { permissions: input.permissions as Prisma.InputJsonValue }
          : {}),
      },
      include: { _count: { select: { userRoles: true } } },
    });

    const { previousValues, newValues } = diffChangedFields(
      {
        title: existing.title,
        description: existing.description,
        permissionsUpdated: false,
      },
      {
        title: role.title,
        description: role.description,
        permissionsUpdated: Array.isArray(input.permissions),
      },
    );

    if (auditLogService) {
      await auditLogService.record(
        {
          actor,
          action: Array.isArray(input.permissions)
            ? AUDIT_ACTIONS.PERMISSION_CHANGE
            : AUDIT_ACTIONS.UPDATE,
          module: AUDIT_MODULES.ROLES,
          targetEntityType: 'Role',
          targetEntityId: role.id,
          targetEntityName: role.name,
          details: `Updated permissions and metadata for ${role.title || role.name}.`,
          previousValues,
          newValues,
          context,
        },
        tx,
      );
    }

    return role;
  });

  return {
    id: updated.id,
    name: updated.name,
    title: updated.title || updated.name,
    description: updated.description || '',
    isSystem: updated.isSystem || SYSTEM_ROLES.has(updated.name),
    usersCount: updated._count?.userRoles ?? 0,
    permissions: Array.isArray(updated.permissions) ? updated.permissions : [],
  };
}

export async function deleteAdminRoleRecord(
  prisma: PrismaService,
  actor: AuthUser,
  roleId: string,
  context?: AuditRequestContext,
  auditLogService?: AuditLogService,
) {
  const existing = await prisma.role.findUnique({
    where: { id: roleId },
    include: { _count: { select: { userRoles: true } } },
  });
  if (!existing) {
    throw new NotFoundException('Role not found');
  }
  if (existing.isSystem || SYSTEM_ROLES.has(existing.name)) {
    throw new ForbiddenException('System-critical roles cannot be deleted');
  }
  if ((existing._count?.userRoles ?? 0) > 0) {
    throw new ConflictException(
      'Cannot delete a role that is still assigned to users',
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.role.delete({ where: { id: roleId } });

    if (auditLogService) {
      await auditLogService.record(
        {
          actor,
          action: AUDIT_ACTIONS.DELETE,
          module: AUDIT_MODULES.ROLES,
          targetEntityType: 'Role',
          targetEntityId: existing.id,
          targetEntityName: existing.name,
          details: `Deleted custom role ${existing.title || existing.name} (${existing.name}).`,
          previousValues: {
            name: existing.name,
            title: existing.title,
            description: existing.description,
          },
          context,
        },
        tx,
      );
    }
  });

  return { deleted: true, id: existing.id };
}

export async function getAdminResultsOverview(
  prisma: PrismaService,
  pagination?: { page: number; limit: number },
) {
  const page = Math.max(1, pagination?.page ?? 1);
  const limit = Math.min(100, Math.max(1, pagination?.limit ?? 100));
  const skip = (page - 1) * limit;

  const canAggregate = typeof prisma.testResult?.aggregate === 'function';
  const [agg, passCount, results] = await Promise.all([
    canAggregate
      ? prisma.testResult.aggregate({
          _count: { _all: true },
          _avg: {
            totalMarksScored: true,
            maxMarks: true,
            accuracyPercentage: true,
            physicsScore: true,
            chemistryScore: true,
            biologyScore: true,
          },
          _max: { totalMarksScored: true },
        })
      : Promise.resolve(null),
    typeof prisma.testResult?.count === 'function'
      ? prisma.testResult.count({ where: { percentage: { gte: 50 } } })
      : Promise.resolve(0),
    prisma.testResult.findMany({
      orderBy: [
        { totalMarksScored: 'desc' },
        { calculatedAt: 'desc' },
        { id: 'asc' },
      ],
      skip,
      take: limit,
      include: {
        assessmentTest: {
          select: { title: true, totalMarks: true },
        },
        studentProfile: {
          select: {
            displayName: true,
            institutionMembership: {
              select: { studentId: true, studentCategory: true },
            },
          },
        },
        attempt: {
          select: { submittedAt: true },
        },
      },
    }),
  ]);

  const totalAttempts = agg?._count?._all ?? results.length;
  if (totalAttempts === 0) {
    return {
      totalAttempts: 0,
      averageMarks: 0,
      highestMarks: 0,
      totalMarks: 720,
      passPercentage: 0,
      overallAccuracy: 0,
      subjectPerformance: {
        physics: { averageScore: 0, maxScore: 180, accuracy: 0 },
        chemistry: { averageScore: 0, maxScore: 180, accuracy: 0 },
        biology: { averageScore: 0, maxScore: 360, accuracy: 0 },
      },
      leaderboard: [],
      chapterInsights: [],
      pagination: { page, limit, total: 0, totalPages: 1 },
    };
  }

  const avgMarks = agg
    ? Math.round(agg._avg.totalMarksScored ?? 0)
    : Math.round(
        results.reduce((sum, r) => sum + r.totalMarksScored, 0) / results.length,
      );
  const highestMarks = agg
    ? (agg._max.totalMarksScored ?? 0)
    : Math.max(...results.map((r) => r.totalMarksScored));
  const maxMarksRef = results[0]?.maxMarks || Math.round(agg?._avg.maxMarks ?? 720) || 720;
  const effectivePassCount = agg
    ? passCount
    : results.filter((r) => r.percentage >= 50).length;
  const overallAccuracy = agg
    ? Math.round(agg._avg.accuracyPercentage ?? 0)
    : Math.round(
        results.reduce((sum, r) => sum + r.accuracyPercentage, 0) / results.length,
      );

  const avgPhy = agg
    ? Math.round(agg._avg.physicsScore ?? 0)
    : Math.round(
        results.reduce((sum, r) => sum + r.physicsScore, 0) / results.length,
      );
  const avgChe = agg
    ? Math.round(agg._avg.chemistryScore ?? 0)
    : Math.round(
        results.reduce((sum, r) => sum + r.chemistryScore, 0) / results.length,
      );
  const avgBio = agg
    ? Math.round(agg._avg.biologyScore ?? 0)
    : Math.round(
        results.reduce((sum, r) => sum + r.biologyScore, 0) / results.length,
      );

  const leaderboard = results.map((r, index) => {
    const globalRank = skip + index + 1;
    return {
      rank: globalRank,
      studentId: r.studentProfile.institutionMembership?.studentId ?? 'N/A',
      studentName: r.studentProfile.displayName,
      category:
        r.studentProfile.institutionMembership?.studentCategory ?? 'EXTERNAL',
      testName: r.assessmentTest.title,
      score: r.totalMarksScored,
      totalMarks: r.maxMarks,
      percentage: Math.round(r.percentage * 10) / 10,
      accuracy: Math.round(r.accuracyPercentage * 10) / 10,
      correctCount: r.correctCount,
      incorrectCount: r.incorrectCount,
      unattemptedCount: r.unansweredCount,
      percentile:
        r.percentile ??
        Math.round(((totalAttempts - (globalRank - 1)) / totalAttempts) * 1000) /
          10,
      submittedAt: (r.attempt.submittedAt ?? r.calculatedAt).toISOString(),
      physicsScore: r.physicsScore,
      chemistryScore: r.chemistryScore,
      biologyScore: r.biologyScore,
    };
  });

  return {
    totalAttempts,
    averageMarks: avgMarks,
    highestMarks,
    totalMarks: maxMarksRef,
    passPercentage: Math.round((effectivePassCount / totalAttempts) * 100),
    overallAccuracy,
    subjectPerformance: {
      physics: { averageScore: avgPhy, maxScore: 180, accuracy: overallAccuracy },
      chemistry: { averageScore: avgChe, maxScore: 180, accuracy: overallAccuracy },
      biology: { averageScore: avgBio, maxScore: 360, accuracy: overallAccuracy },
    },
    leaderboard,
    chapterInsights: [],
    pagination: {
      page,
      limit,
      total: totalAttempts,
      totalPages: Math.max(1, Math.ceil(totalAttempts / limit)),
    },
  };
}
