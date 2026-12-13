import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  escapeCsvCell,
  normalizeIpAddress,
  sanitizeAuditRecordPayload,
} from './audit-log.sanitizer.js';
import {
  AUDIT_ACTIONS,
  AUDIT_MODULES,
  type AuditActor,
  type AuditLogQueryFilters,
  type AuditRequestContext,
  type RecordAuditLogInput,
} from './audit-log.types.js';

type AuditPrismaDelegate = {
  adminAuditLog: PrismaService['adminAuditLog'];
};

const ALLOWED_PAGE_SIZES = new Set([10, 25, 50, 100]);
const EXPORT_BATCH_SIZE = 500;
const EXPORT_MAX_ROWS = 5000;

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(private readonly prisma: PrismaService) {}

  private resolveActorSnapshot(input: RecordAuditLogInput) {
    const roles = input.actor?.roles ?? [];
    const actorRole =
      input.actorRoleOverride ??
      (roles.includes('SUPERADMIN') ? 'SUPERADMIN' : roles[0] || 'SYSTEM');
    const actorEmail =
      input.actorEmailOverride ??
      input.actor?.email ??
      'system@isharpacademy.in';
    const actorName =
      input.actorNameOverride ??
      input.actor?.displayName ??
      (actorEmail.includes('@') ? actorEmail.split('@')[0] : actorEmail);

    return {
      actorUserId: input.actor?.profileId ?? null,
      actorName: actorName.slice(0, 150),
      actorEmail: actorEmail.slice(0, 320),
      actorRole: actorRole.slice(0, 50),
    };
  }

  private buildCreateData(input: RecordAuditLogInput): Prisma.AdminAuditLogCreateInput {
    const actor = this.resolveActorSnapshot(input);
    const previousValues = sanitizeAuditRecordPayload(input.previousValues);
    const newValues = sanitizeAuditRecordPayload(input.newValues);
    const metadata = sanitizeAuditRecordPayload(input.metadata);

    return {
      actorUserId: actor.actorUserId,
      actorName: actor.actorName,
      actorEmail: actor.actorEmail,
      actorRole: actor.actorRole,
      action: input.action.slice(0, 80),
      module: input.module.slice(0, 50),
      targetEntityType: input.targetEntityType?.slice(0, 80) ?? null,
      targetEntityId: input.targetEntityId?.slice(0, 64) ?? null,
      targetEntityName: input.targetEntityName?.slice(0, 200) ?? null,
      details: input.details.slice(0, 2000),
      status: input.status ?? 'SUCCESS',
      previousValues: previousValues
        ? (previousValues as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      newValues: newValues
        ? (newValues as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      metadata: metadata ? (metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
      ipAddress: normalizeIpAddress(input.context?.ipAddress),
      requestId: input.context?.requestId?.slice(0, 64) ?? null,
    };
  }

  async record(input: RecordAuditLogInput, tx?: AuditPrismaDelegate) {
    const delegate = tx?.adminAuditLog ?? this.prisma.adminAuditLog;
    if (!delegate?.create) {
      throw new Error('AdminAuditLog Prisma delegate is unavailable');
    }
    return delegate.create({
      data: this.buildCreateData(input),
    });
  }

  async recordSecurityEvent(input: RecordAuditLogInput): Promise<void> {
    try {
      await this.record(input);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to persist security audit log: ${msg}`);
    }
  }

  private buildWhereClause(filters: AuditLogQueryFilters): Prisma.AdminAuditLogWhereInput {
    const where: Prisma.AdminAuditLogWhereInput = {};

    const moduleVal = filters.module?.trim().toUpperCase();
    if (moduleVal && moduleVal !== 'ALL') {
      where.module = moduleVal;
    }

    const actionVal = filters.action?.trim().toUpperCase();
    if (actionVal && actionVal !== 'ALL') {
      where.action = actionVal;
    }

    const statusVal = filters.status?.trim().toUpperCase();
    if (statusVal === 'SUCCESS' || statusVal === 'FAILED') {
      where.status = statusVal;
    }

    if (filters.startDate || filters.endDate) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (filters.startDate) {
        const start = new Date(filters.startDate);
        if (Number.isNaN(start.getTime())) {
          throw new BadRequestException('Invalid startDate parameter');
        }
        createdAt.gte = start;
      }
      if (filters.endDate) {
        const end = new Date(filters.endDate);
        if (Number.isNaN(end.getTime())) {
          throw new BadRequestException('Invalid endDate parameter');
        }
        createdAt.lte = end;
      }
      where.createdAt = createdAt;
    }

    const search = filters.search?.trim();
    if (search) {
      where.OR = [
        { details: { contains: search, mode: 'insensitive' } },
        { actorEmail: { contains: search, mode: 'insensitive' } },
        { actorName: { contains: search, mode: 'insensitive' } },
        { targetEntityName: { contains: search, mode: 'insensitive' } },
        { targetEntityId: { contains: search, mode: 'insensitive' } },
        { action: { contains: search, mode: 'insensitive' } },
        { module: { contains: search, mode: 'insensitive' } },
      ];
    }

    return where;
  }

  private mapListRecord(log: {
    id: string;
    createdAt: Date;
    actorUserId: string | null;
    actorName: string | null;
    actorEmail: string;
    actorRole: string;
    action: string;
    module: string;
    targetEntityType: string | null;
    targetEntityId: string | null;
    targetEntityName: string | null;
    details: string;
    status: string;
    ipAddress: string | null;
    requestId: string | null;
  }) {
    return {
      id: log.id,
      timestamp: log.createdAt.toISOString(),
      actorUserId: log.actorUserId,
      actorName: log.actorName || log.actorEmail.split('@')[0] || log.actorEmail,
      actorEmail: log.actorEmail,
      actorRole: log.actorRole,
      action: log.action,
      module: log.module,
      targetEntityType: log.targetEntityType,
      targetEntityId: log.targetEntityId,
      targetEntityName: log.targetEntityName,
      details: log.details,
      status: log.status,
      ipAddress: log.ipAddress,
      requestId: log.requestId,
    };
  }

  async list(filters: AuditLogQueryFilters) {
    const page = Math.max(1, Number.isFinite(filters.page) ? Number(filters.page) : 1);
    const rawLimit = Number.isFinite(filters.limit) ? Number(filters.limit) : 10;
    const limit = ALLOWED_PAGE_SIZES.has(rawLimit) ? rawLimit : 10;
    const skip = (page - 1) * limit;

    const where = this.buildWhereClause(filters);
    const orderBy = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

    const [total, rows] = await Promise.all([
      this.prisma.adminAuditLog.count({ where }),
      this.prisma.adminAuditLog.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        select: {
          id: true,
          createdAt: true,
          actorUserId: true,
          actorName: true,
          actorEmail: true,
          actorRole: true,
          action: true,
          module: true,
          targetEntityType: true,
          targetEntityId: true,
          targetEntityName: true,
          details: true,
          status: true,
          ipAddress: true,
          requestId: true,
        },
      }),
    ]);

    return {
      items: rows.map((row) => this.mapListRecord(row)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async findById(id: string) {
    const row = await this.prisma.adminAuditLog.findUnique({
      where: { id },
    });
    if (!row) {
      throw new NotFoundException('Audit log record not found');
    }
    return {
      ...this.mapListRecord(row),
      previousValues: row.previousValues ?? null,
      newValues: row.newValues ?? null,
      metadata: row.metadata ?? null,
    };
  }

  async exportCsv(
    filters: AuditLogQueryFilters,
    actor: AuditActor,
    context?: AuditRequestContext,
  ): Promise<{ csv: string; count: number }> {
    const where = this.buildWhereClause(filters);
    const orderBy = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

    const headers = [
      'Date & Time (IST)',
      'Actor Name',
      'Actor Email',
      'Role',
      'Module',
      'Action',
      'Activity',
      'Status',
      'Target Entity',
      'Target ID',
      'IP Address',
    ];

    const lines: string[] = [headers.map(escapeCsvCell).join(',')];
    let exportedCount = 0;
    let cursorId: string | undefined;

    while (exportedCount < EXPORT_MAX_ROWS) {
      const take = Math.min(EXPORT_BATCH_SIZE, EXPORT_MAX_ROWS - exportedCount);
      const batch = await this.prisma.adminAuditLog.findMany({
        where,
        orderBy,
        take,
        ...(cursorId ? { skip: 1, cursor: { id: cursorId } } : {}),
        select: {
          id: true,
          createdAt: true,
          actorName: true,
          actorEmail: true,
          actorRole: true,
          module: true,
          action: true,
          details: true,
          status: true,
          targetEntityType: true,
          targetEntityName: true,
          targetEntityId: true,
          ipAddress: true,
        },
      });

      if (batch.length === 0) break;

      for (const row of batch) {
        const istTime = new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          dateStyle: 'medium',
          timeStyle: 'medium',
        }).format(row.createdAt);

        const targetLabel = [row.targetEntityType, row.targetEntityName]
          .filter(Boolean)
          .join(': ');

        lines.push(
          [
            istTime,
            row.actorName || row.actorEmail.split('@')[0] || row.actorEmail,
            row.actorEmail,
            row.actorRole,
            row.module,
            row.action,
            row.details,
            row.status,
            targetLabel,
            row.targetEntityId ?? '',
            row.ipAddress ?? '',
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      }

      exportedCount += batch.length;
      cursorId = batch[batch.length - 1].id;
      if (batch.length < take) break;
    }

    await this.record({
      actor,
      action: AUDIT_ACTIONS.EXPORT,
      module: AUDIT_MODULES.AUDIT_LOGS,
      targetEntityType: 'AuditLogExport',
      details: `Exported ${exportedCount} audit log record(s) to CSV.`,
      metadata: {
        exportedCount,
        moduleFilter: filters.module || 'ALL',
        actionFilter: filters.action || 'ALL',
        hasSearch: Boolean(filters.search?.trim()),
      },
      context,
    });

    return { csv: lines.join('\r\n'), count: exportedCount };
  }
}
