import { BadRequestException, ConflictException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { AdminService } from './admin.service.js';

const adminActor: AuthUser = {
  authUserId: 'auth-admin-1',
  profileId: '00000000-0000-4000-8000-000000000001',
  email: 'admin@example.com',
  roles: ['ADMIN'],
};

describe('AdminService curriculum persistence (TDD)', () => {
  it('reuses an existing global Subject when linking to another course without overwriting its global name', async () => {
    const existingSubject = {
      id: '11111111-1111-4111-8111-111111111111',
      code: 'PHYSICS',
      name: 'Physics',
      description: 'Global Physics',
      isActive: true,
    };
    const courseSubjectCreate = vi.fn().mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      courseId: '33333333-3333-4333-8333-333333333333',
      subjectId: existingSubject.id,
      position: 2,
      isActive: true,
      subject: existingSubject,
      chapters: [],
      _count: { chapters: 0 },
    });
    const subjectCreate = vi.fn();
    const tx = {
      course: {
        findUnique: vi.fn().mockResolvedValue({
          id: '33333333-3333-4333-8333-333333333333',
          code: 'JEE',
          title: 'JEE',
        }),
      },
      subject: {
        findFirst: vi.fn().mockResolvedValue(existingSubject),
        create: subjectCreate,
      },
      courseSubject: {
        findUnique: vi.fn().mockResolvedValue(null),
        aggregate: vi.fn().mockResolvedValue({ _max: { position: 1 } }),
        create: courseSubjectCreate,
      },
    };
    const service = new AdminService({
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    } as never);

    const result = await (service as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)
      .createCourseSubject(
        adminActor,
        '33333333-3333-4333-8333-333333333333',
        { code: 'physics', name: 'Overwritten Physics Name' },
      );

    expect(subjectCreate).not.toHaveBeenCalled();
    expect(courseSubjectCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          courseId: '33333333-3333-4333-8333-333333333333',
          subjectId: existingSubject.id,
          position: 2,
        }),
      }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        id: '22222222-2222-4222-8222-222222222222',
        subject: existingSubject,
      }),
    );
  });

  it('rejects global subject fields on course-subject PATCH to protect shared subjects', async () => {
    const service = new AdminService({} as never);
    await expect(
      (service as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)
        .updateCourseSubject(adminActor, '22222222-2222-4222-8222-222222222222', {
          name: 'Renamed Globally',
        }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects unlinking a CourseSubject when chapters or questions reference it', async () => {
    const tx = {
      courseSubject: {
        findUnique: vi.fn().mockResolvedValue({
          id: '22222222-2222-4222-8222-222222222222',
          subject: { code: 'PHYSICS', name: 'Physics' },
          _count: { chapters: 1, questions: 0 },
        }),
        delete: vi.fn(),
      },
    };
    const service = new AdminService({
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    } as never);

    await expect(
      (service as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)
        .deleteCourseSubject(adminActor, '22222222-2222-4222-8222-222222222222'),
    ).rejects.toThrow(ConflictException);
    expect(tx.courseSubject.delete).not.toHaveBeenCalled();
  });

  it('rejects deleting a Chapter referenced by questions or test blueprints', async () => {
    const tx = {
      chapter: {
        findUnique: vi.fn().mockResolvedValue({
          id: '44444444-4444-4444-8444-444444444444',
          title: 'Laws of Motion',
          _count: { questions: 3, testBlueprints: 0 },
        }),
        delete: vi.fn(),
      },
    };
    const service = new AdminService({
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    } as never);

    await expect(
      (service as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)
        .deleteChapter(adminActor, '44444444-4444-4444-8444-444444444444'),
    ).rejects.toThrow(ConflictException);
    expect(tx.chapter.delete).not.toHaveBeenCalled();
  });

  it('rejects duplicate chapter title within the same CourseSubject', async () => {
    const tx = {
      courseSubject: {
        findUnique: vi.fn().mockResolvedValue({
          id: '22222222-2222-4222-8222-222222222222',
        }),
      },
      chapter: {
        findFirst: vi.fn().mockResolvedValue({
          id: '44444444-4444-4444-8444-444444444444',
          title: 'Kinematics',
        }),
        create: vi.fn(),
      },
    };
    const service = new AdminService({
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    } as never);

    await expect(
      (service as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)
        .createChapter(adminActor, '22222222-2222-4222-8222-222222222222', {
          title: 'kinematics',
        }),
    ).rejects.toThrow(ConflictException);
    expect(tx.chapter.create).not.toHaveBeenCalled();
  });

  it('reorders chapters using two-phase negative positions to avoid unique constraint collisions', async () => {
    const ch1 = '44444444-4444-4444-8444-444444444441';
    const ch2 = '44444444-4444-4444-8444-444444444442';
    const chapterUpdate = vi.fn().mockResolvedValue({});
    const tx = {
      courseSubject: {
        findUnique: vi.fn().mockResolvedValue({
          id: '22222222-2222-4222-8222-222222222222',
          chapters: [{ id: ch1 }, { id: ch2 }],
        }),
      },
      chapter: {
        update: chapterUpdate,
      },
    };
    const service = new AdminService({
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    } as never);

    await (service as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)
      .reorderChapters(adminActor, '22222222-2222-4222-8222-222222222222', {
        orderedIds: [ch2, ch1],
      });

    expect(chapterUpdate).toHaveBeenCalledTimes(4);
    expect(chapterUpdate).toHaveBeenNthCalledWith(1, {
      where: { id: ch2 },
      data: { position: -1 },
    });
    expect(chapterUpdate).toHaveBeenNthCalledWith(2, {
      where: { id: ch1 },
      data: { position: -2 },
    });
    expect(chapterUpdate).toHaveBeenNthCalledWith(3, {
      where: { id: ch2 },
      data: { position: 1 },
    });
    expect(chapterUpdate).toHaveBeenNthCalledWith(4, {
      where: { id: ch1 },
      data: { position: 2 },
    });
  });

  it('creates a topic with auto-incremented position and records an audit event', async () => {
    const chapterId = '44444444-4444-4444-8444-444444444444';
    const createdTopic = {
      id: '55555555-5555-4555-8555-555555555551',
      chapterId,
      title: 'Carnot Engine',
      position: 3,
      isCovered: true,
    };
    const topicCreate = vi.fn().mockResolvedValue(createdTopic);
    const auditRecord = vi.fn().mockResolvedValue(undefined);
    const tx = {
      chapter: {
        findUnique: vi.fn().mockResolvedValue({ id: chapterId, title: 'Thermodynamics' }),
      },
      chapterTopic: {
        findFirst: vi.fn().mockResolvedValue(null),
        aggregate: vi.fn().mockResolvedValue({ _max: { position: 2 } }),
        create: topicCreate,
      },
    };
    const service = new AdminService(
      {
        $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
      } as never,
      { record: auditRecord } as never,
    );

    const result = await service.createTopic(adminActor, chapterId, {
      title: '  Carnot Engine  ',
      isCovered: true,
    });

    expect(topicCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          chapterId,
          title: 'Carnot Engine',
          position: 3,
          isCovered: true,
        },
      }),
    );
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        targetEntityType: 'ChapterTopic',
        targetEntityId: createdTopic.id,
      }),
      tx,
    );
    expect(result).toEqual(createdTopic);
  });

  it('rejects duplicate topic titles case-insensitively within the same chapter', async () => {
    const chapterId = '44444444-4444-4444-8444-444444444444';
    const tx = {
      chapter: {
        findUnique: vi.fn().mockResolvedValue({ id: chapterId, title: 'Thermodynamics' }),
      },
      chapterTopic: {
        findFirst: vi.fn().mockResolvedValue({ id: '55555555-5555-4555-8555-555555555551' }),
        create: vi.fn(),
      },
    };
    const service = new AdminService({
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    } as never);

    await expect(
      service.createTopic(adminActor, chapterId, { title: 'carnot engine' }),
    ).rejects.toThrow(ConflictException);
    expect(tx.chapterTopic.create).not.toHaveBeenCalled();
  });

  it('updates topic title and coverage status', async () => {
    const topicId = '55555555-5555-4555-8555-555555555551';
    const chapterId = '44444444-4444-4444-8444-444444444444';
    const updatedTopic = {
      id: topicId,
      chapterId,
      title: 'Carnot Cycle',
      position: 1,
      isCovered: false,
    };
    const topicUpdate = vi.fn().mockResolvedValue(updatedTopic);
    const tx = {
      chapterTopic: {
        findUnique: vi.fn().mockResolvedValue({
          id: topicId,
          chapterId,
          title: 'Carnot Engine',
          position: 1,
          isCovered: true,
        }),
        findFirst: vi.fn().mockResolvedValue(null),
        update: topicUpdate,
      },
    };
    const service = new AdminService({
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    } as never);

    const result = await service.updateTopic(adminActor, topicId, {
      title: 'Carnot Cycle',
      isCovered: false,
    });

    expect(topicUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: topicId },
        data: { title: 'Carnot Cycle', isCovered: false },
      }),
    );
    expect(result).toEqual(updatedTopic);
  });

  it('reorders topics using two-phase negative positions and rejects cross-chapter IDs', async () => {
    const chapterId = '44444444-4444-4444-8444-444444444444';
    const t1 = '55555555-5555-4555-8555-555555555551';
    const t2 = '55555555-5555-4555-8555-555555555552';
    const otherTopic = '55555555-5555-4555-8555-555555555559';
    const topicUpdate = vi.fn().mockResolvedValue({});
    const tx = {
      chapter: {
        findUnique: vi.fn().mockResolvedValue({
          id: chapterId,
          topics: [{ id: t1 }, { id: t2 }],
        }),
      },
      chapterTopic: {
        update: topicUpdate,
      },
    };
    const service = new AdminService({
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    } as never);

    await expect(
      service.reorderTopics(adminActor, chapterId, { orderedIds: [t1, otherTopic] }),
    ).rejects.toThrow(BadRequestException);

    await service.reorderTopics(adminActor, chapterId, { orderedIds: [t2, t1] });
    expect(topicUpdate).toHaveBeenCalledTimes(4);
    expect(topicUpdate).toHaveBeenNthCalledWith(1, { where: { id: t2 }, data: { position: -1 } });
    expect(topicUpdate).toHaveBeenNthCalledWith(2, { where: { id: t1 }, data: { position: -2 } });
    expect(topicUpdate).toHaveBeenNthCalledWith(3, { where: { id: t2 }, data: { position: 1 } });
    expect(topicUpdate).toHaveBeenNthCalledWith(4, { where: { id: t1 }, data: { position: 2 } });
  });

  it('deletes a topic and records an audit event', async () => {
    const topicId = '55555555-5555-4555-8555-555555555551';
    const topicDelete = vi.fn().mockResolvedValue({ id: topicId });
    const auditRecord = vi.fn().mockResolvedValue(undefined);
    const tx = {
      chapterTopic: {
        findUnique: vi.fn().mockResolvedValue({
          id: topicId,
          chapterId: '44444444-4444-4444-8444-444444444444',
          title: 'Carnot Engine',
          position: 1,
        }),
        delete: topicDelete,
      },
    };
    const service = new AdminService(
      {
        $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
      } as never,
      { record: auditRecord } as never,
    );

    const result = await service.deleteTopic(adminActor, topicId);
    expect(topicDelete).toHaveBeenCalledWith({ where: { id: topicId } });
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        targetEntityType: 'ChapterTopic',
        targetEntityId: topicId,
      }),
      tx,
    );
    expect(result).toEqual({ deleted: true, id: topicId });
  });
});
