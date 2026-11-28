import { BadRequestException } from '@nestjs/common';
import {
  assertRecord,
  assertString,
  assertUuid,
  optionalEnum,
  optionalString,
} from '../../common/utils/request-validation.util.js';
import {
  AttendanceStatus,
  OfflineSessionStatus,
} from '../../generated/prisma/client.js';
import type {
  CreateOfflineSessionDto,
  EnterOfflineAnswersDto,
  RecordAttendanceDto,
  UpdateOfflineSessionDto,
} from './offline-examination.dto.js';

const SESSION_STATUSES = Object.values(OfflineSessionStatus);
const ATTENDANCE_STATUSES = Object.values(AttendanceStatus);

export function parseCreateOfflineSessionDto(
  body: unknown,
): CreateOfflineSessionDto {
  const input = assertRecord(body);
  return {
    assessmentTestId: assertUuid(input.assessmentTestId, 'assessmentTestId'),
    sessionName: assertString(input.sessionName, 'sessionName', 150),
    centerName: optionalString(input.centerName, 'centerName', 150),
    roomNumber: optionalString(input.roomNumber, 'roomNumber', 50),
    examDate: assertString(input.examDate, 'examDate', 32),
    startTime: assertString(input.startTime, 'startTime', 16),
    endTime: assertString(input.endTime, 'endTime', 16),
    instructions: optionalString(input.instructions, 'instructions', 5000),
  };
}

export function parseUpdateOfflineSessionDto(
  body: unknown,
): UpdateOfflineSessionDto {
  const input = assertRecord(body);
  return {
    sessionName: optionalString(input.sessionName, 'sessionName', 150),
    centerName: optionalString(input.centerName, 'centerName', 150),
    roomNumber: optionalString(input.roomNumber, 'roomNumber', 50),
    examDate: optionalString(input.examDate, 'examDate', 32),
    startTime: optionalString(input.startTime, 'startTime', 16),
    endTime: optionalString(input.endTime, 'endTime', 16),
    status: optionalEnum(input.status, SESSION_STATUSES, 'status'),
    instructions: optionalString(input.instructions, 'instructions', 5000),
  };
}

export function parseRecordAttendanceDto(body: unknown): RecordAttendanceDto {
  const input = assertRecord(body);
  if (!Array.isArray(input.attendance)) {
    throw new BadRequestException('attendance must be an array');
  }
  return {
    attendance: input.attendance.map((item, idx) => {
      const row = assertRecord(item, `attendance[${idx}]`);
      return {
        studentProfileId: assertUuid(
          row.studentProfileId,
          `attendance[${idx}].studentProfileId`,
        ),
        assignedPaperSet: optionalString(
          row.assignedPaperSet,
          `attendance[${idx}].assignedPaperSet`,
          16,
        ),
        deskNumber: optionalString(
          row.deskNumber,
          `attendance[${idx}].deskNumber`,
          32,
        ),
        status: optionalEnum(
          row.status,
          ATTENDANCE_STATUSES,
          `attendance[${idx}].status`,
        ),
        omrSheetCode: optionalString(
          row.omrSheetCode,
          `attendance[${idx}].omrSheetCode`,
          64,
        ),
      };
    }),
  };
}

export function parseEnterOfflineAnswersDto(
  body: unknown,
): EnterOfflineAnswersDto {
  const input = assertRecord(body);
  const raw = assertRecord(input.rawAnswers, 'rawAnswers');
  const rawAnswers: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== 'string') {
      throw new BadRequestException(`rawAnswers.${k} must be a string`);
    }
    rawAnswers[k] = v.trim().slice(0, 64);
  }
  return {
    studentProfileId: assertUuid(input.studentProfileId, 'studentProfileId'),
    rawAnswers,
  };
}
