import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { diffChangedFields } from '../audit-logs/audit-log.sanitizer.js';
import { AuditLogService } from '../audit-logs/audit-log.service.js';
import {
  AUDIT_ACTIONS,
  AUDIT_MODULES,
  type AuditRequestContext,
} from '../audit-logs/audit-log.types.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertObject(body: unknown, label: string): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException(`A ${label} object is required`);
  }
  return body as Record<string, unknown>;
}

function assertAllowedFields(
  input: Record<string, unknown>,
  allowed: string[],
  errorMessage: string,
) {
  if (Object.keys(input).some((key) => !allowed.includes(key))) {
    throw new BadRequestException(errorMessage);
  }
}

export function parseCourseSubjectCreatePayload(body: unknown) {
  const input = assertObject(body, 'subject');
  assertAllowedFields(
    input,
    ['code', 'name', 'description', 'isActive'],
    'Unsupported subject field',
  );
  if (
    typeof input.code !== 'string' ||
    !/^[A-Za-z0-9_-]{2,50}$/.test(input.code.trim())
  ) {
    throw new BadRequestException(
      'code must contain 2 to 50 letters, numbers, _ or -',
    );
  }
  let name: string | undefined;
  if ('name' in input && input.name !== undefined) {
    if (
      typeof input.name !== 'string' ||
      input.name.trim().length < 2 ||
      input.name.trim().length > 150
    ) {
      throw new BadRequestException('name must contain 2 to 150 characters');
    }
    name = input.name.trim();
  }
  let description: string | null | undefined;
  if ('description' in input) {
    if (input.description !== null && typeof input.description !== 'string') {
      throw new BadRequestException('description must be text or null');
    }
    description =
      typeof input.description === 'string'
        ? input.description.trim().slice(0, 4000) || null
        : null;
  }
  let isActive = true;
  if ('isActive' in input) {
    if (typeof input.isActive !== 'boolean') {
      throw new BadRequestException('isActive must be a boolean');
    }
    isActive = input.isActive;
  }
  return {
    code: input.code.trim().toUpperCase(),
    name,
    description,
    isActive,
  };
}

export function parseCourseSubjectUpdatePayload(body: unknown) {
  const input = assertObject(body, 'course-subject');
  assertAllowedFields(
    input,
    ['isActive', 'position'],
    'Global subject fields must be updated via the subject endpoint',
  );
  const data: { isActive?: boolean; position?: number } = {};
  if ('isActive' in input) {
    if (typeof input.isActive !== 'boolean') {
      throw new BadRequestException('isActive must be a boolean');
    }
    data.isActive = input.isActive;
  }
  if ('position' in input) {
    if (
      typeof input.position !== 'number' ||
      !Number.isInteger(input.position) ||
      input.position < 0 ||
      input.position > 32767
    ) {
      throw new BadRequestException('position must be an integer between 0 and 32767');
    }
    data.position = input.position;
  }
  if (Object.keys(data).length === 0) {
    throw new BadRequestException('At least one course-subject field is required');
  }
  return data;
}

export function parseGlobalSubjectUpdatePayload(body: unknown) {
  const input = assertObject(body, 'subject');
  assertAllowedFields(
    input,
    ['name', 'description', 'isActive'],
    'Unsupported global subject field',
  );
  const data: {
    name?: string;
    description?: string | null;
    isActive?: boolean;
  } = {};
  if ('name' in input) {
    if (
      typeof input.name !== 'string' ||
      input.name.trim().length < 2 ||
      input.name.trim().length > 150
    ) {
      throw new BadRequestException('name must contain 2 to 150 characters');
    }
    data.name = input.name.trim();
  }
  if ('description' in input) {
    if (input.description !== null && typeof input.description !== 'string') {
      throw new BadRequestException('description must be text or null');
    }
    data.description =
      typeof input.description === 'string'
        ? input.description.trim().slice(0, 4000) || null
        : null;
  }
  if ('isActive' in input) {
    if (typeof input.isActive !== 'boolean') {
      throw new BadRequestException('isActive must be a boolean');
    }
    data.isActive = input.isActive;
  }
  if (Object.keys(data).length === 0) {
    throw new BadRequestException('At least one subject field is required');
  }
  return data;
}

export function parseChapterPayload(body: unknown, creating: boolean) {
  const input = assertObject(body, 'chapter');
  assertAllowedFields(
    input,
    ['title', 'description', 'isActive', 'position'],
    'Unsupported chapter field',
  );
  const data: {
    title?: string;
    description?: string | null;
    isActive?: boolean;
    position?: number;
  } = {};
  if (creating || 'title' in input) {
    if (
      typeof input.title !== 'string' ||
      input.title.trim().length < 2 ||
      input.title.trim().length > 200
    ) {
      throw new BadRequestException('title must contain 2 to 200 characters');
    }
    data.title = input.title.trim();
  }
  if ('description' in input) {
    if (input.description !== null && typeof input.description !== 'string') {
      throw new BadRequestException('description must be text or null');
    }
    data.description =
      typeof input.description === 'string'
        ? input.description.trim().slice(0, 4000) || null
        : null;
  }
  if ('isActive' in input) {
    if (typeof input.isActive !== 'boolean') {
      throw new BadRequestException('isActive must be a boolean');
    }
    data.isActive = input.isActive;
  }
  if ('position' in input) {
    if (
      typeof input.position !== 'number' ||
      !Number.isInteger(input.position) ||
      input.position < 1 ||
      input.position > 32767
    ) {
      throw new BadRequestException('position must be an integer between 1 and 32767');
    }
    data.position = input.position;
  }
  if (!creating && Object.keys(data).length === 0) {
    throw new BadRequestException('At least one chapter field is required');
  }
  return data;
}

export function parseReorderIdsPayload(body: unknown): string[] {
  const input = assertObject(body, 'reorder payload');
  assertAllowedFields(input, ['orderedIds'], 'Unsupported reorder field');
  if (!Array.isArray(input.orderedIds) || input.orderedIds.length === 0) {
    throw new BadRequestException('orderedIds must be a non-empty array of UUIDs');
  }
  const seen = new Set<string>();
  const orderedIds: string[] = [];
  for (const id of input.orderedIds) {
    if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
      throw new BadRequestException('orderedIds must contain valid UUID v4 strings');
    }
    if (seen.has(id)) {
      throw new BadRequestException('orderedIds must not contain duplicates');
    }
    seen.add(id);
    orderedIds.push(id);
  }
  return orderedIds;
}

export async function createCourseSubjectRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  courseId: string,
  body: unknown,
  context?: AuditRequestContext,
) {
  const input = parseCourseSubjectCreatePayload(body);
  return prisma.$transaction(async (tx) => {
    const course = await tx.course.findUnique({
      where: { id: courseId },
      select: { id: true, code: true, title: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    let subject = await tx.subject.findFirst({
      where: { code: { equals: input.code, mode: 'insensitive' } },
      select: { id: true, code: true, name: true, description: true, isActive: true },
    });

    if (!subject) {
      if (!input.name) {
        throw new BadRequestException('name is required when creating a new subject');
      }
      subject = await tx.subject.create({
        data: {
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          isActive: true,
        },
        select: { id: true, code: true, name: true, description: true, isActive: true },
      });
    }

    const existingLink = await tx.courseSubject.findUnique({
      where: {
        courseId_subjectId: { courseId: course.id, subjectId: subject.id },
      },
      select: { id: true },
    });
    if (existingLink) {
      throw new ConflictException('Subject is already linked to this course');
    }

    const maxAgg = await tx.courseSubject.aggregate({
      where: { courseId: course.id },
      _max: { position: true },
    });
    const nextPosition = (maxAgg._max.position ?? 0) + 1;

    const created = await tx.courseSubject.create({
      data: {
        courseId: course.id,
        subjectId: subject.id,
        position: nextPosition,
        isActive: input.isActive,
      },
      select: {
        id: true,
        position: true,
        isActive: true,
        subject: {
          select: { id: true, code: true, name: true, description: true, isActive: true },
        },
        chapters: {
          orderBy: { position: 'asc' },
          select: { id: true, title: true, description: true, position: true, isActive: true },
        },
        _count: { select: { chapters: true } },
      },
    });

    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.CREATE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'CourseSubject',
        targetEntityId: created.id,
        targetEntityName: `${course.code}:${subject.code}`,
        details: `Linked subject ${subject.name} (${subject.code}) to course ${course.code}.`,
        newValues: {
          courseId: course.id,
          subjectId: subject.id,
          position: created.position,
          isActive: created.isActive,
        },
        context,
      },
      tx,
    );

    return created;
  });
}

export async function updateCourseSubjectRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  courseSubjectId: string,
  body: unknown,
  context?: AuditRequestContext,
) {
  const input = parseCourseSubjectUpdatePayload(body);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.courseSubject.findUnique({
      where: { id: courseSubjectId },
      select: {
        id: true,
        courseId: true,
        subjectId: true,
        position: true,
        isActive: true,
        course: { select: { code: true } },
        subject: { select: { code: true, name: true } },
      },
    });
    if (!existing) throw new NotFoundException('Course subject not found');

    const updated = await tx.courseSubject.update({
      where: { id: courseSubjectId },
      data: input,
      select: {
        id: true,
        position: true,
        isActive: true,
        subject: {
          select: { id: true, code: true, name: true, description: true, isActive: true },
        },
        chapters: {
          orderBy: { position: 'asc' },
          select: { id: true, title: true, description: true, position: true, isActive: true },
        },
        _count: { select: { chapters: true } },
      },
    });

    const { previousValues, newValues } = diffChangedFields(
      existing as unknown as Record<string, unknown>,
      updated as unknown as Record<string, unknown>,
      ['position', 'isActive'],
    );
    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.UPDATE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'CourseSubject',
        targetEntityId: updated.id,
        targetEntityName: `${existing.course.code}:${existing.subject.code}`,
        details: `Updated course subject ${existing.subject.name} in ${existing.course.code}.`,
        previousValues,
        newValues,
        context,
      },
      tx,
    );

    return updated;
  });
}

export async function updateGlobalSubjectRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  subjectId: string,
  body: unknown,
  context?: AuditRequestContext,
) {
  const input = parseGlobalSubjectUpdatePayload(body);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.subject.findUnique({
      where: { id: subjectId },
      select: { id: true, code: true, name: true, description: true, isActive: true },
    });
    if (!existing) throw new NotFoundException('Subject not found');

    const updated = await tx.subject.update({
      where: { id: subjectId },
      data: input,
      select: { id: true, code: true, name: true, description: true, isActive: true },
    });

    const { previousValues, newValues } = diffChangedFields(
      existing as unknown as Record<string, unknown>,
      updated as unknown as Record<string, unknown>,
      ['name', 'description', 'isActive'],
    );
    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.UPDATE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'Subject',
        targetEntityId: updated.id,
        targetEntityName: updated.name,
        details: `Updated global subject ${updated.name} (${updated.code}).`,
        previousValues,
        newValues,
        context,
      },
      tx,
    );

    return updated;
  });
}

export async function reorderCourseSubjectsRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  courseId: string,
  body: unknown,
  context?: AuditRequestContext,
) {
  const orderedIds = parseReorderIdsPayload(body);
  return prisma.$transaction(async (tx) => {
    const course = await tx.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        code: true,
        courseSubjects: { select: { id: true } },
      },
    });
    if (!course) throw new NotFoundException('Course not found');

    const existingIds = new Set(course.courseSubjects.map((cs) => cs.id));
    if (
      existingIds.size !== orderedIds.length ||
      orderedIds.some((id) => !existingIds.has(id))
    ) {
      throw new BadRequestException(
        'orderedIds must match all subjects linked to this course',
      );
    }

    for (let index = 0; index < orderedIds.length; index++) {
      await tx.courseSubject.update({
        where: { id: orderedIds[index] },
        data: { position: index + 1 },
      });
    }

    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.UPDATE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'Course',
        targetEntityId: course.id,
        targetEntityName: course.code,
        details: `Reordered ${orderedIds.length} subjects in course ${course.code}.`,
        newValues: { orderedIds },
        context,
      },
      tx,
    );

    return { courseId: course.id, orderedIds };
  });
}

export async function deleteCourseSubjectRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  courseSubjectId: string,
  context?: AuditRequestContext,
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.courseSubject.findUnique({
      where: { id: courseSubjectId },
      select: {
        id: true,
        courseId: true,
        subject: { select: { code: true, name: true } },
        _count: { select: { chapters: true, questions: true } },
      },
    });
    if (!existing) throw new NotFoundException('Course subject not found');
    if (existing._count.chapters > 0 || existing._count.questions > 0) {
      throw new ConflictException(
        'Cannot unlink subject while chapters or questions reference it',
      );
    }

    await tx.courseSubject.delete({ where: { id: courseSubjectId } });

    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.DELETE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'CourseSubject',
        targetEntityId: courseSubjectId,
        targetEntityName: existing.subject.code,
        details: `Unlinked subject ${existing.subject.name} (${existing.subject.code}) from course.`,
        context,
      },
      tx,
    );

    return { deleted: true, id: courseSubjectId };
  });
}

export async function createChapterRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  courseSubjectId: string,
  body: unknown,
  context?: AuditRequestContext,
) {
  const input = parseChapterPayload(body, true);
  return prisma.$transaction(async (tx) => {
    const courseSubject = await tx.courseSubject.findUnique({
      where: { id: courseSubjectId },
      select: { id: true },
    });
    if (!courseSubject) throw new NotFoundException('Course subject not found');

    const duplicate = await tx.chapter.findFirst({
      where: {
        courseSubjectId,
        title: { equals: input.title!, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException('Chapter title already exists in this subject');
    }

    const maxAgg = await tx.chapter.aggregate({
      where: { courseSubjectId },
      _max: { position: true },
    });
    const position = (maxAgg._max.position ?? 0) + 1;

    const created = await tx.chapter.create({
      data: {
        courseSubjectId,
        title: input.title!,
        description: input.description ?? null,
        isActive: input.isActive ?? true,
        position,
      },
      select: {
        id: true,
        courseSubjectId: true,
        title: true,
        description: true,
        position: true,
        isActive: true,
      },
    });

    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.CREATE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'Chapter',
        targetEntityId: created.id,
        targetEntityName: created.title,
        details: `Created chapter "${created.title}" at position ${created.position}.`,
        newValues: {
          courseSubjectId,
          title: created.title,
          position: created.position,
          isActive: created.isActive,
        },
        context,
      },
      tx,
    );

    return created;
  });
}

export async function updateChapterRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  chapterId: string,
  body: unknown,
  context?: AuditRequestContext,
) {
  const input = parseChapterPayload(body, false);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.chapter.findUnique({
      where: { id: chapterId },
      select: {
        id: true,
        courseSubjectId: true,
        title: true,
        description: true,
        position: true,
        isActive: true,
      },
    });
    if (!existing) throw new NotFoundException('Chapter not found');

    if (
      input.title &&
      input.title.toLowerCase() !== existing.title.toLowerCase()
    ) {
      const duplicate = await tx.chapter.findFirst({
        where: {
          courseSubjectId: existing.courseSubjectId,
          id: { not: chapterId },
          title: { equals: input.title, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException('Chapter title already exists in this subject');
      }
    }

    const updated = await tx.chapter.update({
      where: { id: chapterId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      select: {
        id: true,
        courseSubjectId: true,
        title: true,
        description: true,
        position: true,
        isActive: true,
      },
    });

    const { previousValues, newValues } = diffChangedFields(
      existing as unknown as Record<string, unknown>,
      updated as unknown as Record<string, unknown>,
      ['title', 'description', 'isActive'],
    );
    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.UPDATE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'Chapter',
        targetEntityId: updated.id,
        targetEntityName: updated.title,
        details: `Updated chapter "${updated.title}".`,
        previousValues,
        newValues,
        context,
      },
      tx,
    );

    return updated;
  });
}

export async function reorderChaptersRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  courseSubjectId: string,
  body: unknown,
  context?: AuditRequestContext,
) {
  const orderedIds = parseReorderIdsPayload(body);
  return prisma.$transaction(async (tx) => {
    const courseSubject = await tx.courseSubject.findUnique({
      where: { id: courseSubjectId },
      select: {
        id: true,
        chapters: { select: { id: true } },
      },
    });
    if (!courseSubject) throw new NotFoundException('Course subject not found');

    const existingIds = new Set(courseSubject.chapters.map((ch) => ch.id));
    if (
      existingIds.size !== orderedIds.length ||
      orderedIds.some((id) => !existingIds.has(id))
    ) {
      throw new BadRequestException(
        'orderedIds must match all chapters in this course subject',
      );
    }

    // Two-phase negative-to-positive shift avoids @@unique([courseSubjectId, position]) collisions.
    for (let index = 0; index < orderedIds.length; index++) {
      await tx.chapter.update({
        where: { id: orderedIds[index] },
        data: { position: -(index + 1) },
      });
    }
    for (let index = 0; index < orderedIds.length; index++) {
      await tx.chapter.update({
        where: { id: orderedIds[index] },
        data: { position: index + 1 },
      });
    }

    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.UPDATE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'CourseSubject',
        targetEntityId: courseSubjectId,
        targetEntityName: courseSubjectId,
        details: `Reordered ${orderedIds.length} chapters.`,
        newValues: { orderedIds },
        context,
      },
      tx,
    );

    return { courseSubjectId, orderedIds };
  });
}

export async function deleteChapterRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  chapterId: string,
  context?: AuditRequestContext,
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.chapter.findUnique({
      where: { id: chapterId },
      select: {
        id: true,
        title: true,
        _count: { select: { questions: true, testBlueprints: true } },
      },
    });
    if (!existing) throw new NotFoundException('Chapter not found');
    if (existing._count.questions > 0 || existing._count.testBlueprints > 0) {
      throw new ConflictException(
        'Cannot delete chapter referenced by questions or test blueprints',
      );
    }

    await tx.chapter.delete({ where: { id: chapterId } });

    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.DELETE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'Chapter',
        targetEntityId: chapterId,
        targetEntityName: existing.title,
        details: `Deleted chapter "${existing.title}".`,
        context,
      },
      tx,
    );

    return { deleted: true, id: chapterId };
  });
}

export function parseTopicPayload(body: unknown, creating: boolean) {
  const input = assertObject(body, 'topic');
  assertAllowedFields(
    input,
    ['title', 'isCovered'],
    'Unsupported topic field',
  );
  const data: {
    title?: string;
    isCovered?: boolean;
  } = {};
  if (creating || 'title' in input) {
    if (
      typeof input.title !== 'string' ||
      input.title.trim().length < 2 ||
      input.title.trim().length > 200
    ) {
      throw new BadRequestException('title must contain 2 to 200 characters');
    }
    data.title = input.title.trim();
  }
  if ('isCovered' in input) {
    if (typeof input.isCovered !== 'boolean') {
      throw new BadRequestException('isCovered must be a boolean');
    }
    data.isCovered = input.isCovered;
  }
  if (!creating && Object.keys(data).length === 0) {
    throw new BadRequestException('At least one topic field is required');
  }
  return data;
}

export async function listChapterTopicsRecord(
  prisma: PrismaService,
  chapterId: string,
) {
  const chapter = await prisma.chapter.findUnique({
    where: { id: chapterId },
    select: {
      id: true,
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
  });
  if (!chapter) throw new NotFoundException('Chapter not found');
  return chapter.topics;
}

export async function createTopicRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  chapterId: string,
  body: unknown,
  context?: AuditRequestContext,
) {
  const input = parseTopicPayload(body, true);
  return prisma.$transaction(async (tx) => {
    const chapter = await tx.chapter.findUnique({
      where: { id: chapterId },
      select: { id: true, title: true },
    });
    if (!chapter) throw new NotFoundException('Chapter not found');

    const duplicate = await tx.chapterTopic.findFirst({
      where: {
        chapterId,
        title: { equals: input.title!, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException('Topic title already exists in this chapter');
    }

    const maxAgg = await tx.chapterTopic.aggregate({
      where: { chapterId },
      _max: { position: true },
    });
    const position = (maxAgg._max.position ?? 0) + 1;

    const created = await tx.chapterTopic.create({
      data: {
        chapterId,
        title: input.title!,
        position,
        isCovered: input.isCovered ?? true,
      },
      select: {
        id: true,
        chapterId: true,
        title: true,
        position: true,
        isCovered: true,
      },
    });

    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.CREATE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'ChapterTopic',
        targetEntityId: created.id,
        targetEntityName: created.title,
        details: `Created topic "${created.title}" in chapter "${chapter.title}" at position ${created.position}.`,
        newValues: {
          chapterId,
          title: created.title,
          position: created.position,
          isCovered: created.isCovered,
        },
        context,
      },
      tx,
    );

    return created;
  });
}

export async function updateTopicRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  topicId: string,
  body: unknown,
  context?: AuditRequestContext,
) {
  const input = parseTopicPayload(body, false);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.chapterTopic.findUnique({
      where: { id: topicId },
      select: {
        id: true,
        chapterId: true,
        title: true,
        position: true,
        isCovered: true,
      },
    });
    if (!existing) throw new NotFoundException('Topic not found');

    if (
      input.title &&
      input.title.toLowerCase() !== existing.title.toLowerCase()
    ) {
      const duplicate = await tx.chapterTopic.findFirst({
        where: {
          chapterId: existing.chapterId,
          id: { not: topicId },
          title: { equals: input.title, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException('Topic title already exists in this chapter');
      }
    }

    const updated = await tx.chapterTopic.update({
      where: { id: topicId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.isCovered !== undefined ? { isCovered: input.isCovered } : {}),
      },
      select: {
        id: true,
        chapterId: true,
        title: true,
        position: true,
        isCovered: true,
      },
    });

    const { previousValues, newValues } = diffChangedFields(
      existing as unknown as Record<string, unknown>,
      updated as unknown as Record<string, unknown>,
      ['title', 'isCovered'],
    );
    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.UPDATE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'ChapterTopic',
        targetEntityId: updated.id,
        targetEntityName: updated.title,
        details: `Updated topic "${updated.title}".`,
        previousValues,
        newValues,
        context,
      },
      tx,
    );

    return updated;
  });
}

export async function reorderTopicsRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  chapterId: string,
  body: unknown,
  context?: AuditRequestContext,
) {
  const orderedIds = parseReorderIdsPayload(body);
  return prisma.$transaction(async (tx) => {
    const chapter = await tx.chapter.findUnique({
      where: { id: chapterId },
      select: {
        id: true,
        topics: { select: { id: true } },
      },
    });
    if (!chapter) throw new NotFoundException('Chapter not found');

    const existingIds = new Set(chapter.topics.map((topic) => topic.id));
    if (
      existingIds.size !== orderedIds.length ||
      orderedIds.some((id) => !existingIds.has(id))
    ) {
      throw new BadRequestException(
        'orderedIds must match all topics in this chapter',
      );
    }

    // Two-phase negative-to-positive shift avoids @@unique([chapterId, position]) collisions.
    for (let index = 0; index < orderedIds.length; index++) {
      await tx.chapterTopic.update({
        where: { id: orderedIds[index] },
        data: { position: -(index + 1) },
      });
    }
    for (let index = 0; index < orderedIds.length; index++) {
      await tx.chapterTopic.update({
        where: { id: orderedIds[index] },
        data: { position: index + 1 },
      });
    }

    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.UPDATE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'Chapter',
        targetEntityId: chapterId,
        targetEntityName: chapterId,
        details: `Reordered ${orderedIds.length} topics.`,
        newValues: { orderedIds },
        context,
      },
      tx,
    );

    return { chapterId, orderedIds };
  });
}

export async function deleteTopicRecord(
  prisma: PrismaService,
  auditLogService: AuditLogService | undefined,
  actor: AuthUser,
  topicId: string,
  context?: AuditRequestContext,
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.chapterTopic.findUnique({
      where: { id: topicId },
      select: {
        id: true,
        chapterId: true,
        title: true,
        position: true,
      },
    });
    if (!existing) throw new NotFoundException('Topic not found');

    await tx.chapterTopic.delete({ where: { id: topicId } });

    await auditLogService?.record(
      {
        actor,
        action: AUDIT_ACTIONS.DELETE,
        module: AUDIT_MODULES.COURSES,
        targetEntityType: 'ChapterTopic',
        targetEntityId: topicId,
        targetEntityName: existing.title,
        details: `Deleted topic "${existing.title}".`,
        context,
      },
      tx,
    );

    return { deleted: true, id: topicId };
  });
}
