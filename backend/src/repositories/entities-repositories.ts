import Database from "better-sqlite3";
import {
  type AttendanceRecordEntity,
  type AuditLogEntity,
  type ClassSessionEntity,
  type EducatorEntity,
  type EnrollmentEntity,
  type EvaluationEntity,
  type EvaluationLevelEntity,
  type GroupEntity,
  type IndicatorEntity,
  type OutboxEmailEntity,
  type ProgramEntity,
  type StudentEntity,
  type UserEntity
} from "../database/entities.js";
import {
  BaseRepository,
  booleanValue,
  nullableStringValue,
  numberValue,
  stringArrayValue,
  stringValue,
  type RepositoryRecord,
  type RepositoryRow
} from "./base-repository.js";

const userRoles = ["ESTUDIANTE", "EDUCADOR", "ADMINISTRATIVO"] as const;
const enrollmentStatuses = ["ACTIVA", "RETIRADA"] as const;
const attendanceStatuses = ["PRESENTE", "AUSENTE", "EXCUSADO"] as const;
const emailStatuses = ["PENDING", "SENT", "FAILED"] as const;

function enumValue<T extends string>(row: RepositoryRow, field: string, values: readonly T[]): T {
  const value = stringValue(row, field);
  if (!values.includes(value as T)) {
    throw new TypeError(`El campo ${field} tiene un valor no reconocido.`);
  }
  return value as T;
}

function userFromRow(row: RepositoryRow): UserEntity {
  return {
    id: stringValue(row, "id"),
    email: stringValue(row, "email"),
    username: stringValue(row, "username"),
    passwordHash: nullableStringValue(row, "password_hash"),
    role: enumValue(row, "role", userRoles),
    mustChangePassword: booleanValue(row, "must_change_password"),
    failedAttempts: numberValue(row, "failed_attempts"),
    locked: booleanValue(row, "locked"),
    createdAt: stringValue(row, "created_at")
  };
}

function userToRow(entity: UserEntity): RepositoryRecord {
  return {
    id: entity.id,
    email: entity.email,
    username: entity.username,
    password_hash: entity.passwordHash,
    role: entity.role,
    must_change_password: Number(entity.mustChangePassword),
    failed_attempts: entity.failedAttempts,
    locked: Number(entity.locked),
    created_at: entity.createdAt
  };
}

export class UserRepository extends BaseRepository<UserEntity> {
  constructor(database: Database.Database) {
    super(database, "users", userFromRow, userToRow);
  }

  findByIdentifier(identifier: string): UserEntity | undefined {
    const row = this.database
      .prepare<[string, string], RepositoryRow>(
        "SELECT * FROM users WHERE email = ? COLLATE NOCASE OR username = ? COLLATE NOCASE"
      )
      .get(identifier, identifier);
    return row === undefined ? undefined : this.mapRow(row);
  }

  recordFailedAttempt(userId: string, maximumAttempts: number): void {
    this.database
      .prepare<[number, string]>(
        "UPDATE users SET failed_attempts = failed_attempts + 1, " +
          "locked = CASE WHEN failed_attempts + 1 >= ? THEN 1 ELSE locked END " +
          "WHERE id = ? AND locked = 0"
      )
      .run(maximumAttempts, userId);
  }

  clearFailedAttempts(userId: string): void {
    this.database
      .prepare<[string]>("UPDATE users SET failed_attempts = 0, locked = 0 WHERE id = ?")
      .run(userId);
  }

  updatePassword(userId: string, passwordHash: string): void {
    const result = this.database
      .prepare<[string, string]>(
        "UPDATE users SET password_hash = ?, must_change_password = 0, " +
          "failed_attempts = 0, locked = 0 WHERE id = ?"
      )
      .run(passwordHash, userId);
    if (result.changes !== 1) {
      throw new Error("No fue posible actualizar la contraseña de la cuenta.");
    }
  }
}

function studentFromRow(row: RepositoryRow): StudentEntity {
  return {
    id: stringValue(row, "id"),
    userId: stringValue(row, "user_id"),
    documentId: stringValue(row, "document_id"),
    fullName: stringValue(row, "full_name"),
    birthDate: stringValue(row, "birth_date"),
    phone: stringValue(row, "phone"),
    email: stringValue(row, "email"),
    address: stringValue(row, "address"),
    neighborhood: stringValue(row, "neighborhood"),
    cityOfOrigin: stringValue(row, "city_of_origin"),
    gender: stringValue(row, "gender"),
    guardianName: nullableStringValue(row, "guardian_name"),
    privacyConsentAt: nullableStringValue(row, "privacy_consent_at")
  };
}

function studentToRow(entity: StudentEntity): RepositoryRecord {
  return {
    id: entity.id,
    user_id: entity.userId,
    document_id: entity.documentId,
    full_name: entity.fullName,
    birth_date: entity.birthDate,
    phone: entity.phone,
    email: entity.email,
    address: entity.address,
    neighborhood: entity.neighborhood,
    city_of_origin: entity.cityOfOrigin,
    gender: entity.gender,
    guardian_name: entity.guardianName,
    privacy_consent_at: entity.privacyConsentAt
  };
}

export class StudentRepository extends BaseRepository<StudentEntity> {
  constructor(database: Database.Database) {
    super(database, "students", studentFromRow, studentToRow);
  }

  findByDocumentId(documentId: string): StudentEntity | undefined {
    const row = this.database
      .prepare<[string], RepositoryRow>("SELECT * FROM students WHERE document_id = ?")
      .get(documentId);
    return row === undefined ? undefined : this.mapRow(row);
  }
}

function educatorFromRow(row: RepositoryRow): EducatorEntity {
  return {
    id: stringValue(row, "id"),
    userId: stringValue(row, "user_id"),
    fullName: stringValue(row, "full_name"),
    documentId: stringValue(row, "document_id"),
    phone: stringValue(row, "phone"),
    email: stringValue(row, "email")
  };
}

function educatorToRow(entity: EducatorEntity): RepositoryRecord {
  return {
    id: entity.id,
    user_id: entity.userId,
    full_name: entity.fullName,
    document_id: entity.documentId,
    phone: entity.phone,
    email: entity.email
  };
}

export class EducatorRepository extends BaseRepository<EducatorEntity> {
  constructor(database: Database.Database) {
    super(database, "educators", educatorFromRow, educatorToRow);
  }
}

function programFromRow(row: RepositoryRow): ProgramEntity {
  return {
    id: stringValue(row, "id"),
    name: stringValue(row, "name"),
    description: stringValue(row, "description"),
    active: booleanValue(row, "active")
  };
}

function programToRow(entity: ProgramEntity): RepositoryRecord {
  return {
    id: entity.id,
    name: entity.name,
    description: entity.description,
    active: Number(entity.active)
  };
}

export class ProgramRepository extends BaseRepository<ProgramEntity> {
  constructor(database: Database.Database) {
    super(database, "programs", programFromRow, programToRow);
  }
}

function groupFromRow(row: RepositoryRow): GroupEntity {
  return {
    id: stringValue(row, "id"),
    programId: stringValue(row, "program_id"),
    educatorId: stringValue(row, "educator_id"),
    name: stringValue(row, "name"),
    classroom: stringValue(row, "classroom"),
    scheduleDays: stringArrayValue(row, "schedule_days"),
    scheduleStart: stringValue(row, "schedule_start"),
    scheduleEnd: stringValue(row, "schedule_end"),
    capacity: numberValue(row, "capacity"),
    version: numberValue(row, "version"),
    active: booleanValue(row, "active")
  };
}

function groupToRow(entity: GroupEntity): RepositoryRecord {
  return {
    id: entity.id,
    program_id: entity.programId,
    educator_id: entity.educatorId,
    name: entity.name,
    classroom: entity.classroom,
    schedule_days: JSON.stringify(entity.scheduleDays),
    schedule_start: entity.scheduleStart,
    schedule_end: entity.scheduleEnd,
    capacity: entity.capacity,
    version: entity.version,
    active: Number(entity.active)
  };
}

export class GroupRepository extends BaseRepository<GroupEntity> {
  constructor(database: Database.Database) {
    super(database, "groups", groupFromRow, groupToRow);
  }

  findAssignedEducatorUserId(groupId: string): string | undefined {
    const row = this.database
      .prepare<[string], RepositoryRow>(
        "SELECT educators.user_id AS educator_user_id FROM groups " +
          "JOIN educators ON educators.id = groups.educator_id WHERE groups.id = ?"
      )
      .get(groupId);
    if (row === undefined) {
      return undefined;
    }
    return stringValue(row, "educator_user_id");
  }

  findByProgramId(programId: string, limit = 50, offset = 0): GroupEntity[] {
    this.validatePagination(limit, offset);
    return this.database
      .prepare<[string, number, number], RepositoryRow>(
        "SELECT * FROM groups WHERE program_id = ? ORDER BY id ASC LIMIT ? OFFSET ?"
      )
      .all(programId, limit, offset)
      .map((row) => this.mapRow(row));
  }
}

function enrollmentFromRow(row: RepositoryRow): EnrollmentEntity {
  return {
    id: stringValue(row, "id"),
    studentId: stringValue(row, "student_id"),
    groupId: stringValue(row, "group_id"),
    status: enumValue(row, "status", enrollmentStatuses),
    enrolledAt: stringValue(row, "enrolled_at")
  };
}

function enrollmentToRow(entity: EnrollmentEntity): RepositoryRecord {
  return {
    id: entity.id,
    student_id: entity.studentId,
    group_id: entity.groupId,
    status: entity.status,
    enrolled_at: entity.enrolledAt
  };
}

export class EnrollmentRepository extends BaseRepository<EnrollmentEntity> {
  constructor(database: Database.Database) {
    super(database, "enrollments", enrollmentFromRow, enrollmentToRow);
  }

  findActiveByGroupId(groupId: string, limit = 50, offset = 0): EnrollmentEntity[] {
    this.validatePagination(limit, offset);
    return this.database
      .prepare<[string, number, number], RepositoryRow>(
        "SELECT * FROM enrollments WHERE group_id = ? AND status = 'ACTIVA' " +
          "ORDER BY id ASC LIMIT ? OFFSET ?"
      )
      .all(groupId, limit, offset)
      .map((row) => this.mapRow(row));
  }
}

function classSessionFromRow(row: RepositoryRow): ClassSessionEntity {
  return {
    id: stringValue(row, "id"),
    groupId: stringValue(row, "group_id"),
    date: stringValue(row, "date")
  };
}

function classSessionToRow(entity: ClassSessionEntity): RepositoryRecord {
  return { id: entity.id, group_id: entity.groupId, date: entity.date };
}

export class ClassSessionRepository extends BaseRepository<ClassSessionEntity> {
  constructor(database: Database.Database) {
    super(database, "class_sessions", classSessionFromRow, classSessionToRow);
  }

  findByGroupAndDateRange(groupId: string, from: string, to: string): ClassSessionEntity[] {
    if (from > to) {
      throw new RangeError("La fecha inicial debe ser anterior o igual a la fecha final.");
    }
    return this.database
      .prepare<[string, string, string], RepositoryRow>(
        "SELECT * FROM class_sessions WHERE group_id = ? AND date >= ? AND date <= ? ORDER BY date ASC"
      )
      .all(groupId, from, to)
      .map((row) => this.mapRow(row));
  }
}

function attendanceFromRow(row: RepositoryRow): AttendanceRecordEntity {
  return {
    id: stringValue(row, "id"),
    sessionId: stringValue(row, "session_id"),
    enrollmentId: stringValue(row, "enrollment_id"),
    status: enumValue(row, "status", attendanceStatuses),
    updatedAt: stringValue(row, "updated_at")
  };
}

function attendanceToRow(entity: AttendanceRecordEntity): RepositoryRecord {
  return {
    id: entity.id,
    session_id: entity.sessionId,
    enrollment_id: entity.enrollmentId,
    status: entity.status,
    updated_at: entity.updatedAt
  };
}

export class AttendanceRecordRepository extends BaseRepository<AttendanceRecordEntity> {
  constructor(database: Database.Database) {
    super(database, "attendance_records", attendanceFromRow, attendanceToRow);
  }

  findBySessionId(sessionId: string, limit = 50, offset = 0): AttendanceRecordEntity[] {
    this.validatePagination(limit, offset);
    return this.database
      .prepare<[string, number, number], RepositoryRow>(
        "SELECT * FROM attendance_records WHERE session_id = ? ORDER BY id ASC LIMIT ? OFFSET ?"
      )
      .all(sessionId, limit, offset)
      .map((row) => this.mapRow(row));
  }
}

function indicatorFromRow(row: RepositoryRow): IndicatorEntity {
  return {
    id: stringValue(row, "id"),
    programId: nullableStringValue(row, "program_id"),
    name: stringValue(row, "name"),
    description: stringValue(row, "description")
  };
}

function indicatorToRow(entity: IndicatorEntity): RepositoryRecord {
  return {
    id: entity.id,
    program_id: entity.programId,
    name: entity.name,
    description: entity.description
  };
}

export class IndicatorRepository extends BaseRepository<IndicatorEntity> {
  constructor(database: Database.Database) {
    super(database, "indicators", indicatorFromRow, indicatorToRow);
  }
}

function evaluationLevelFromRow(row: RepositoryRow): EvaluationLevelEntity {
  return {
    id: stringValue(row, "id"),
    name: stringValue(row, "name"),
    order: numberValue(row, "order")
  };
}

function evaluationLevelToRow(entity: EvaluationLevelEntity): RepositoryRecord {
  return { id: entity.id, name: entity.name, order: entity.order };
}

export class EvaluationLevelRepository extends BaseRepository<EvaluationLevelEntity> {
  constructor(database: Database.Database) {
    super(database, "evaluation_levels", evaluationLevelFromRow, evaluationLevelToRow);
  }
}

function evaluationFromRow(row: RepositoryRow): EvaluationEntity {
  return {
    id: stringValue(row, "id"),
    enrollmentId: stringValue(row, "enrollment_id"),
    indicatorId: stringValue(row, "indicator_id"),
    levelId: stringValue(row, "level_id"),
    comment: stringValue(row, "comment"),
    educatorId: stringValue(row, "educator_id"),
    createdAt: stringValue(row, "created_at")
  };
}

function evaluationToRow(entity: EvaluationEntity): RepositoryRecord {
  return {
    id: entity.id,
    enrollment_id: entity.enrollmentId,
    indicator_id: entity.indicatorId,
    level_id: entity.levelId,
    comment: entity.comment,
    educator_id: entity.educatorId,
    created_at: entity.createdAt
  };
}

export class EvaluationRepository extends BaseRepository<EvaluationEntity> {
  constructor(database: Database.Database) {
    super(database, "evaluations", evaluationFromRow, evaluationToRow);
  }
}

function auditLogFromRow(row: RepositoryRow): AuditLogEntity {
  return {
    id: stringValue(row, "id"),
    userId: nullableStringValue(row, "user_id"),
    eventType: stringValue(row, "event_type"),
    entity: stringValue(row, "entity"),
    entityId: nullableStringValue(row, "entity_id"),
    ip: nullableStringValue(row, "ip"),
    timestamp: stringValue(row, "timestamp"),
    details: nullableStringValue(row, "details")
  };
}

function auditLogToRow(entity: AuditLogEntity): RepositoryRecord {
  return {
    id: entity.id,
    user_id: entity.userId,
    event_type: entity.eventType,
    entity: entity.entity,
    entity_id: entity.entityId,
    ip: entity.ip,
    timestamp: entity.timestamp,
    details: entity.details
  };
}

export class AuditLogRepository extends BaseRepository<AuditLogEntity> {
  constructor(database: Database.Database) {
    super(database, "audit_logs", auditLogFromRow, auditLogToRow);
  }

  saveMany(events: readonly AuditLogEntity[]): void {
    const saveBatch = this.database.transaction((batch: readonly AuditLogEntity[]) => {
      batch.forEach((event) => this.save(event));
    });
    saveBatch(events);
  }

  findFiltered(filters: {
    eventType?: string;
    entity?: string;
    userId?: string;
    from?: string;
    to?: string;
    page: number;
    pageSize: number;
  }): { items: AuditLogEntity[]; total: number } {
    const conditions: string[] = [];
    const values: (string | number)[] = [];
    if (filters.eventType !== undefined) {
      conditions.push("event_type = ?");
      values.push(filters.eventType);
    }
    if (filters.entity !== undefined) {
      conditions.push("entity = ?");
      values.push(filters.entity);
    }
    if (filters.userId !== undefined) {
      conditions.push("user_id = ?");
      values.push(filters.userId);
    }
    if (filters.from !== undefined) {
      conditions.push("timestamp >= ?");
      values.push(filters.from);
    }
    if (filters.to !== undefined) {
      conditions.push("timestamp <= ?");
      values.push(filters.to);
    }

    const where = conditions.length === 0 ? "" : `WHERE ${conditions.join(" AND ")}`;
    const total = this.database
      .prepare<unknown[], { total: number }>(`SELECT COUNT(*) AS total FROM audit_logs ${where}`)
      .get(...values)?.total ?? 0;
    const offset = (filters.page - 1) * filters.pageSize;
    const items = this.database
      .prepare<unknown[], RepositoryRow>(
        `SELECT * FROM audit_logs ${where} ORDER BY timestamp DESC, id DESC LIMIT ? OFFSET ?`
      )
      .all(...values, filters.pageSize, offset)
      .map((row) => this.mapRow(row));

    return { items, total };
  }
}

function outboxEmailFromRow(row: RepositoryRow): OutboxEmailEntity {
  return {
    id: stringValue(row, "id"),
    to: stringValue(row, "to"),
    subject: stringValue(row, "subject"),
    body: stringValue(row, "body"),
    status: enumValue(row, "status", emailStatuses),
    attempts: numberValue(row, "attempts"),
    createdAt: stringValue(row, "created_at")
  };
}

function outboxEmailToRow(entity: OutboxEmailEntity): RepositoryRecord {
  return {
    id: entity.id,
    to: entity.to,
    subject: entity.subject,
    body: entity.body,
    status: entity.status,
    attempts: entity.attempts,
    created_at: entity.createdAt
  };
}

export class OutboxEmailRepository extends BaseRepository<OutboxEmailEntity> {
  constructor(database: Database.Database) {
    super(database, "outbox_emails", outboxEmailFromRow, outboxEmailToRow);
  }
}
