import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { diffChangedFields } from '../audit-logs/audit-log.sanitizer.js';
import { AuditLogService } from '../audit-logs/audit-log.service.js';
import {
  AUDIT_ACTIONS,
  AUDIT_MODULES,
  type AuditRequestContext,
} from '../audit-logs/audit-log.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  convertExternalStudentRecord,
  listMembershipsRecords,
  setStudentAccessRecord,
  studentAccountRoleFilter,
} from './admin-access.helper.js';
import { parseCoursePayload } from './admin-course.helper.js';
import {
  createChapterRecord,
  createCourseSubjectRecord,
  createTopicRecord,
  deleteChapterRecord,
  deleteCourseSubjectRecord,
  deleteTopicRecord,
  listChapterTopicsRecord,
  reorderChaptersRecord,
  reorderCourseSubjectsRecord,
  reorderTopicsRecord,
  updateChapterRecord,
  updateCourseSubjectRecord,
  updateGlobalSubjectRecord,
  updateTopicRecord,
} from './admin-curriculum.helper.js';
import {
  createInternalStudentRecord,
  deleteInternalStudentRecord,
  updateInternalStudentRecord,
} from './admin-roster.helper.js';
import {
  createAdminRoleRecord,
  deleteAdminRoleRecord,
  getAdminResultsOverview,
  getSystemSettingsRecord,
  listAdminRolesRecord,
  updateAdminRoleRecord,
  updateSystemSettingsRecord,
} from './admin-system.helper.js';

const userSelect = {
  id: true,
  authUserId: true,
  displayName: true,
  email: true,
  phone: true,
  isActive: true,
  createdAt: true,
  userRoles: { select: { role: { select: { name: true } } } },
  institutionMembership: {
    select: {
      id: true,
      studentId: true,
      trustedRecordId: true,
      status: true,
      studentCategory: true,
      paymentStatus: true,
      paidAccessUntil: true,
      studentIdHistory: {
        orderBy: { createdAt: 'desc' as const },
        select: {
          id: true,
          studentCode: true,
          studentType: true,
          isCurrent: true,
          changeReason: true,
          createdAt: true,
        },
      },
    },
  },
} as const;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auditLogService?: AuditLogService,
  ) {}

  private overviewCache: { data: unknown; expiresAt: number } | null = null;
  private readonly OVERVIEW_CACHE_TTL_MS = 15_000;

  invalidateOverviewCache() {
    this.overviewCache = null;
  }

  async overview() {
    const now = Date.now();
    if (this.overviewCache && this.overviewCache.expiresAt > now) {
      return this.overviewCache.data as Awaited<
        ReturnType<AdminService['fetchOverviewFromDb']>
      >;
    }
    const data = await this.fetchOverviewFromDb();
    this.overviewCache = { data, expiresAt: now + this.OVERVIEW_CACHE_TTL_MS };
    return data;
  }

  private async fetchOverviewFromDb() {
    const [
      users,
      activeUsers,
      pendingVerifications,
      courses,
      subjects,
      recent,
    ] = await Promise.all([
      this.prisma.userProfile.count({
        where: { userRoles: studentAccountRoleFilter },
      }),
      this.prisma.userProfile.count({
        where: { isActive: true, userRoles: studentAccountRoleFilter },
      }),
      this.prisma.institutionMembership.count({
        where: {
          status: 'PENDING',
          studentCategory: 'INTERNAL',
          user: { userRoles: studentAccountRoleFilter },
        },
      }),
      this.prisma.course.count({
        where: { isActive: true },
      }),
      this.prisma.subject.count({
        where: { isActive: true },
      }),
      this.prisma.institutionMembership.findMany({
        where: { user: { userRoles: studentAccountRoleFilter } },
        orderBy: { updatedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          studentId: true,
          status: true,
          studentCategory: true,
          paymentStatus: true,
          updatedAt: true,
          user: { select: { id: true, displayName: true } },
        },
      }),
    ]);

    return {
      metrics: {
        users,
        activeUsers,
        pendingVerifications,
        courses,
        subjects,
      },
      recentVerifications: recent,
    };
  }

  async listUsers(
    query?: string,
    pagination?: { page: number; limit: number },
  ) {
    const normalized = query?.trim().slice(0, 100);
    const where = {
      userRoles: studentAccountRoleFilter,
      ...(normalized
        ? {
            OR: [
              { displayName: { contains: normalized, mode: 'insensitive' as const } },
              { email: { contains: normalized, mode: 'insensitive' as const } },
              { phone: { contains: normalized, mode: 'insensitive' as const } },
              {
                institutionMembership: {
                  is: {
                    studentId: { contains: normalized, mode: 'insensitive' as const },
                  },
                },
              },
              {
                institutionMembership: {
                  is: {
                    studentIdHistory: {
                      some: {
                        studentCode: {
                          contains: normalized,
                          mode: 'insensitive' as const,
                        },
                      },
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const orderBy = [{ createdAt: 'desc' as const }, { id: 'asc' as const }];

    if (pagination) {
      const page = Math.max(1, pagination.page);
      const limit = Math.min(100, Math.max(1, pagination.limit));
      const skip = (page - 1) * limit;
      const [total, users] = await Promise.all([
        this.prisma.userProfile.count({ where }),
        this.prisma.userProfile.findMany({
          where,
          orderBy,
          skip,
          take: limit,
          select: userSelect,
        }),
      ]);
      return {
        items: users.map(({ userRoles, ...user }) => ({
          ...user,
          roles: userRoles.map(({ role }) => role.name),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    }

    const users = await this.prisma.userProfile.findMany({
      where,
      orderBy,
      take: 100,
      select: userSelect,
    });

    return users.map(({ userRoles, ...user }) => ({
      ...user,
      roles: userRoles.map(({ role }) => role.name),
    }));
  }

  async listInternalStudents(options?: {
    query?: string;
    page?: number;
    limit?: number;
  }) {
    const normalized = options?.query?.trim().slice(0, 100);
    const where = normalized
      ? {
          OR: [
            { studentId: { contains: normalized, mode: 'insensitive' as const } },
            { fullName: { contains: normalized, mode: 'insensitive' as const } },
            { email: { contains: normalized, mode: 'insensitive' as const } },
          ],
        }
      : undefined;
    const select = {
      id: true,
      studentId: true,
      fullName: true,
      email: true,
      authUserId: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    };
    const orderBy = [
      { isActive: 'desc' as const },
      { fullName: 'asc' as const },
      { id: 'asc' as const },
    ];

    if (options?.page !== undefined || options?.limit !== undefined) {
      const page = Math.max(1, options.page ?? 1);
      const limit = Math.min(100, Math.max(1, options.limit ?? 50));
      const skip = (page - 1) * limit;
      const [total, items] = await Promise.all([
        this.prisma.trustedInstitutionStudent.count({ where }),
        this.prisma.trustedInstitutionStudent.findMany({
          where,
          orderBy,
          skip,
          take: limit,
          select,
        }),
      ]);
      return {
        items,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    }

    return this.prisma.trustedInstitutionStudent.findMany({
      where,
      orderBy,
      take: 200,
      select,
    });
  }

  async createInternalStudent(
    actor: AuthUser,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    const res = await createInternalStudentRecord(this.prisma, actor, body);
    await this.auditLogService?.record({
      actor,
      action: AUDIT_ACTIONS.CREATE,
      module: AUDIT_MODULES.STUDENTS,
      targetEntityType: 'Student',
      targetEntityId: res.id,
      targetEntityName: res.fullName || res.studentId,
      details: `Added internal student ${res.fullName} (${res.studentId}).`,
      newValues: {
        studentId: res.studentId,
        fullName: res.fullName,
        email: res.email,
        isActive: res.isActive,
      },
      context,
    });
    this.invalidateOverviewCache();
    return res;
  }

  async updateInternalStudent(
    actor: AuthUser,
    id: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    const before = await this.prisma.trustedInstitutionStudent?.findUnique?.({
      where: { id },
      select: { fullName: true, email: true, isActive: true, studentId: true },
    });
    const res = await updateInternalStudentRecord(this.prisma, actor, id, body);
    const { previousValues, newValues } = diffChangedFields(
      before as Record<string, unknown> | null,
      res as unknown as Record<string, unknown>,
      ['fullName', 'email', 'isActive'],
    );
    await this.auditLogService?.record({
      actor,
      action: AUDIT_ACTIONS.UPDATE,
      module: AUDIT_MODULES.STUDENTS,
      targetEntityType: 'Student',
      targetEntityId: res.id,
      targetEntityName: res.fullName || res.studentId,
      details: `Updated internal student ${res.fullName} (${res.studentId}).`,
      previousValues,
      newValues,
      context,
    });
    this.invalidateOverviewCache();
    return res;
  }

  async deleteInternalStudent(
    actor: AuthUser,
    id: string,
    context?: AuditRequestContext,
  ) {
    const before = await this.prisma.trustedInstitutionStudent?.findUnique?.({
      where: { id },
      select: { id: true, fullName: true, studentId: true, email: true },
    });
    const res = await deleteInternalStudentRecord(this.prisma, actor, id);
    await this.auditLogService?.record({
      actor,
      action: AUDIT_ACTIONS.DELETE,
      module: AUDIT_MODULES.STUDENTS,
      targetEntityType: 'Student',
      targetEntityId: id,
      targetEntityName: before?.fullName || before?.studentId || id,
      details: `Removed internal student ${before?.fullName || id}.`,
      previousValues: before
        ? { studentId: before.studentId, fullName: before.fullName, email: before.email }
        : null,
      context,
    });
    this.invalidateOverviewCache();
    return res;
  }

  async setUserStatus(
    actor: AuthUser,
    profileId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('A status update object is required');
    }
    const isActive = (body as Record<string, unknown>).isActive;
    if (typeof isActive !== 'boolean') {
      throw new BadRequestException('isActive must be a boolean');
    }
    if (actor.profileId === profileId) {
      throw new ForbiddenException('Administrators cannot disable themselves');
    }

    const target = await this.prisma.userProfile.findUnique({
      where: { id: profileId },
      select: userSelect,
    });
    if (!target) throw new NotFoundException('Profile not found');

    const targetRoles = target.userRoles.map(({ role }) => role.name);
    const actorIsSuperadmin = actor.roles.includes('SUPERADMIN');
    const actorIsAdmin = actorIsSuperadmin || actor.roles.includes('ADMIN');
    if (
      !actorIsSuperadmin &&
      targetRoles.some((role) => role === 'ADMIN' || role === 'SUPERADMIN')
    ) {
      throw new ForbiddenException(
        'Only SUPERADMIN can manage administrator accounts',
      );
    }
    if (!actorIsAdmin) {
      throw new ForbiddenException('Only ADMIN can manage user status');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.userProfile.update({
        where: { id: profileId },
        data: { isActive },
        select: userSelect,
      });

      const isAdminTarget = targetRoles.some(
        (role) => role === 'ADMIN' || role === 'SUPERADMIN',
      );
      await this.auditLogService?.record(
        {
          actor,
          action: AUDIT_ACTIONS.ACCESS_CHANGE,
          module: isAdminTarget ? AUDIT_MODULES.ROLES : AUDIT_MODULES.STUDENTS,
          targetEntityType: isAdminTarget ? 'AdminAccount' : 'StudentAccount',
          targetEntityId: user.id,
          targetEntityName: user.displayName || user.email || user.id,
          details: `${isActive ? 'Activated' : 'Deactivated'} account for ${user.displayName || user.email}.`,
          previousValues: { isActive: target.isActive },
          newValues: { isActive },
          context,
        },
        tx,
      );

      return user;
    });
    this.invalidateOverviewCache();
    return {
      ...updated,
      roles: updated.userRoles.map(({ role }) => role.name),
      userRoles: undefined,
    };
  }

  async setStudentAccess(
    actor: AuthUser,
    membershipId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    const res = await setStudentAccessRecord(
      this.prisma,
      actor,
      membershipId,
      body,
    );
    await this.auditLogService?.record({
      actor,
      action: AUDIT_ACTIONS.ACCESS_CHANGE,
      module: AUDIT_MODULES.STUDENTS,
      targetEntityType: 'StudentMembership',
      targetEntityId: membershipId,
      targetEntityName: res.studentId,
      details: `Updated student access for ${res.studentId} (${res.studentCategory}, payment: ${res.paymentStatus}).`,
      newValues: {
        studentCategory: res.studentCategory,
        paymentStatus: res.paymentStatus,
      },
      context,
    });
    this.invalidateOverviewCache();
    return res;
  }

  async convertExternalStudent(
    actor: AuthUser,
    membershipId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    const result = await convertExternalStudentRecord(
      this.prisma,
      actor,
      membershipId,
      body,
    );
    await this.auditLogService?.record({
      actor,
      action: AUDIT_ACTIONS.ACCESS_CHANGE,
      module: AUDIT_MODULES.STUDENTS,
      targetEntityType: 'StudentMembership',
      targetEntityId: membershipId,
      targetEntityName: result.studentId,
      details: `Converted external student to internal (${result.studentId}).`,
      newValues: { studentCategory: 'INTERNAL', studentId: result.studentId },
      context,
    });
    this.invalidateOverviewCache();
    return result;
  }

  listMemberships(status?: string) {
    return listMembershipsRecords(this.prisma, status);
  }

  private catalogCache: { data: unknown; expiresAt: number } | null = null;

  invalidateCatalogCache() {
    this.catalogCache = null;
  }

  async catalog() {
    return this.fetchCatalogFromDb();
  }

  private fetchCatalogFromDb() {
    return this.prisma.course.findMany({
      orderBy: [{ isActive: 'desc' }, { title: 'asc' }],
      select: {
        id: true,
        code: true,
        title: true,
        description: true,
        isActive: true,
        updatedAt: true,
        courseSubjects: {
          orderBy: [{ position: 'asc' }, { subject: { name: 'asc' } }],
          select: {
            id: true,
            position: true,
            isActive: true,
            subject: {
              select: {
                id: true,
                code: true,
                name: true,
                description: true,
                isActive: true,
              },
            },
            chapters: {
              orderBy: { position: 'asc' },
              select: {
                id: true,
                title: true,
                description: true,
                position: true,
                isActive: true,
                topics: {
                  orderBy: { position: 'asc' },
                  select: {
                    id: true,
                    chapterId: true,
                    title: true,
                    position: true,
                    isCovered: true,
                  },
                },
              },
            },
            _count: { select: { chapters: true } },
          },
        },
      },
    });
  }

  async createCourse(
    actor: AuthUser,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    const input = parseCoursePayload(body, true);
    let created;
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const course = await tx.course.create({ data: input });
        await this.auditLogService?.record(
          {
            actor,
            action: AUDIT_ACTIONS.CREATE,
            module: AUDIT_MODULES.COURSES,
            targetEntityType: 'Course',
            targetEntityId: course.id,
            targetEntityName: course.title,
            details: `Created course ${course.title} (${course.code}).`,
            newValues: { code: course.code, title: course.title, isActive: course.isActive },
            context,
          },
          tx,
        );
        return course;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException('Course code already exists');
      }
      throw error;
    }
    this.invalidateCatalogCache();
    this.invalidateOverviewCache();
    return created;
  }

  async updateCourse(
    actor: AuthUser,
    id: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    const input = parseCoursePayload(body, false);
    const existing = await this.prisma.course.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Course not found');
    let updated;
    try {
      updated = await this.prisma.$transaction(async (tx) => {
        const course = await tx.course.update({
          where: { id },
          data: input,
        });
        const { previousValues, newValues } = diffChangedFields(
          existing as unknown as Record<string, unknown>,
          course as unknown as Record<string, unknown>,
          ['code', 'title', 'description', 'isActive'],
        );
        await this.auditLogService?.record(
          {
            actor,
            action: AUDIT_ACTIONS.UPDATE,
            module: AUDIT_MODULES.COURSES,
            targetEntityType: 'Course',
            targetEntityId: course.id,
            targetEntityName: course.title,
            details: `Updated course ${course.title} (${course.code}).`,
            previousValues,
            newValues,
            context,
          },
          tx,
        );
        return course;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException('Course code already exists');
      }
      throw error;
    }
    this.invalidateCatalogCache();
    this.invalidateOverviewCache();
    return updated;
  }

  async createCourseSubject(
    actor: AuthUser,
    courseId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    const created = await createCourseSubjectRecord(
      this.prisma,
      this.auditLogService,
      actor,
      courseId,
      body,
      context,
    );
    this.invalidateOverviewCache();
    return created;
  }

  async updateCourseSubject(
    actor: AuthUser,
    courseSubjectId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    const updated = await updateCourseSubjectRecord(
      this.prisma,
      this.auditLogService,
      actor,
      courseSubjectId,
      body,
      context,
    );
    this.invalidateOverviewCache();
    return updated;
  }

  async updateGlobalSubject(
    actor: AuthUser,
    subjectId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    const updated = await updateGlobalSubjectRecord(
      this.prisma,
      this.auditLogService,
      actor,
      subjectId,
      body,
      context,
    );
    this.invalidateOverviewCache();
    return updated;
  }

  reorderCourseSubjects(
    actor: AuthUser,
    courseId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    return reorderCourseSubjectsRecord(
      this.prisma,
      this.auditLogService,
      actor,
      courseId,
      body,
      context,
    );
  }

  async deleteCourseSubject(
    actor: AuthUser,
    courseSubjectId: string,
    context?: AuditRequestContext,
  ) {
    const deleted = await deleteCourseSubjectRecord(
      this.prisma,
      this.auditLogService,
      actor,
      courseSubjectId,
      context,
    );
    this.invalidateOverviewCache();
    return deleted;
  }

  createChapter(
    actor: AuthUser,
    courseSubjectId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    return createChapterRecord(
      this.prisma,
      this.auditLogService,
      actor,
      courseSubjectId,
      body,
      context,
    );
  }

  updateChapter(
    actor: AuthUser,
    chapterId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    return updateChapterRecord(
      this.prisma,
      this.auditLogService,
      actor,
      chapterId,
      body,
      context,
    );
  }

  reorderChapters(
    actor: AuthUser,
    courseSubjectId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    return reorderChaptersRecord(
      this.prisma,
      this.auditLogService,
      actor,
      courseSubjectId,
      body,
      context,
    );
  }

  deleteChapter(
    actor: AuthUser,
    chapterId: string,
    context?: AuditRequestContext,
  ) {
    return deleteChapterRecord(
      this.prisma,
      this.auditLogService,
      actor,
      chapterId,
      context,
    );
  }

  listChapterTopics(chapterId: string) {
    return listChapterTopicsRecord(this.prisma, chapterId);
  }

  createTopic(
    actor: AuthUser,
    chapterId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    return createTopicRecord(
      this.prisma,
      this.auditLogService,
      actor,
      chapterId,
      body,
      context,
    );
  }

  updateTopic(
    actor: AuthUser,
    topicId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    return updateTopicRecord(
      this.prisma,
      this.auditLogService,
      actor,
      topicId,
      body,
      context,
    );
  }

  reorderTopics(
    actor: AuthUser,
    chapterId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    return reorderTopicsRecord(
      this.prisma,
      this.auditLogService,
      actor,
      chapterId,
      body,
      context,
    );
  }

  deleteTopic(
    actor: AuthUser,
    topicId: string,
    context?: AuditRequestContext,
  ) {
    return deleteTopicRecord(
      this.prisma,
      this.auditLogService,
      actor,
      topicId,
      context,
    );
  }

  getResultsOverview(pagination?: { page: number; limit: number }) {
    return getAdminResultsOverview(this.prisma, pagination);
  }

  getSystemSettings() {
    return getSystemSettingsRecord(this.prisma);
  }

  updateSystemSettings(
    actor: AuthUser,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    return updateSystemSettingsRecord(
      this.prisma,
      actor,
      body,
      context,
      this.auditLogService,
    );
  }

  listRoles() {
    return listAdminRolesRecord(this.prisma);
  }

  createRole(actor: AuthUser, body: unknown, context?: AuditRequestContext) {
    return createAdminRoleRecord(
      this.prisma,
      actor,
      body,
      context,
      this.auditLogService,
    );
  }

  updateRole(
    actor: AuthUser,
    roleId: string,
    body: unknown,
    context?: AuditRequestContext,
  ) {
    return updateAdminRoleRecord(
      this.prisma,
      actor,
      roleId,
      body,
      context,
      this.auditLogService,
    );
  }

  deleteRole(
    actor: AuthUser,
    roleId: string,
    context?: AuditRequestContext,
  ) {
    return deleteAdminRoleRecord(
      this.prisma,
      actor,
      roleId,
      context,
      this.auditLogService,
    );
  }
}
