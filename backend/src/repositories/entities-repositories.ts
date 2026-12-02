import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  type AttendanceRecordEntity,
  type AttendanceStatus,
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
import { EnrollmentError } from "../enrollment/enrollment-errors.js";
import { AttendanceError } from "../attendance/attendance-errors.js";
import { StudentProfileError } from "../students/student-profile-errors.js";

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

  findByUserId(userId: string): StudentEntity | undefined {
    const row = this.database
      .prepare<[string], RepositoryRow>("SELECT * FROM students WHERE user_id = ?")
      .get(userId);
    return row === undefined ? undefined : this.mapRow(row);
  }

  updateContact(
    userId: string,
    contact: Pick<StudentEntity, "phone" | "email" | "address" | "neighborhood">
  ): StudentEntity | undefined {
    const transaction = this.database.transaction(() => {
      const student = this.findByUserId(userId);
      if (student === undefined) {
        return undefined;
      }
      this.database
        .prepare<[string, string, string, string, string]>(
          "UPDATE students SET phone = ?, email = ?, address = ?, neighborhood = ? WHERE user_id = ?"
        )
        .run(contact.phone, contact.email, contact.address, contact.neighborhood, userId);
      const userUpdate = this.database
        .prepare<[string, string]>("UPDATE users SET email = ? WHERE id = ?")
        .run(contact.email, userId);
      if (userUpdate.changes !== 1) {
        throw new Error("No fue posible actualizar el correo de la cuenta.");
      }
      return { ...student, ...contact };
    });
    try {
      return transaction.immediate();
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "SQLITE_CONSTRAINT_UNIQUE"
      ) {
        throw new StudentProfileError("Ese correo ya está asociado a otra cuenta.", 409);
      }
      throw error;
    }
  }
}

export interface AcademicEvaluationRecord {
  id: string;
  indicatorName: string;
  indicatorDescription: string;
  levelName: string;
  comment: string;
  createdAt: string;
}

export interface AcademicEnrollmentRecord {
  enrollmentId: string;
  enrolledAt: string;
  programName: string;
  groupName: string;
  classroom: string;
  scheduleDays: string[];
  scheduleStart: string;
  scheduleEnd: string;
  educatorName: string;
  attendancePercentage: number;
  evaluations: AcademicEvaluationRecord[];
}

export class AcademicQueryRepository {
  constructor(private readonly database: Database.Database) {}

  findConsolidatedProgress(studentUserId: string): AcademicEnrollmentRecord[] {
    const enrollments = this.database
      .prepare<[string], RepositoryRow>(
        "SELECT enrollments.id AS enrollment_id, enrollments.enrolled_at, " +
          "programs.name AS program_name, groups.name AS group_name, groups.classroom, " +
          "groups.schedule_days, groups.schedule_start, groups.schedule_end, " +
          "educators.full_name AS educator_name, " +
          "COALESCE(attendance.present_count, 0) AS present_count, " +
          "COALESCE(attendance.absent_count, 0) AS absent_count " +
          "FROM students " +
          "JOIN enrollments ON enrollments.student_id = students.id AND enrollments.status = 'ACTIVA' " +
          "JOIN groups ON groups.id = enrollments.group_id " +
          "JOIN programs ON programs.id = groups.program_id " +
          "JOIN educators ON educators.id = groups.educator_id " +
          "LEFT JOIN (" +
          "SELECT attendance_records.enrollment_id, " +
          "SUM(CASE WHEN attendance_records.status = 'PRESENTE' THEN 1 ELSE 0 END) AS present_count, " +
          "SUM(CASE WHEN attendance_records.status = 'AUSENTE' THEN 1 ELSE 0 END) AS absent_count " +
          "FROM attendance_records GROUP BY attendance_records.enrollment_id" +
          ") attendance ON attendance.enrollment_id = enrollments.id " +
          "WHERE students.user_id = ? ORDER BY enrollments.enrolled_at DESC, enrollments.id"
      )
      .all(studentUserId)
      .map((row) => {
        const present = numberValue(row, "present_count");
        const absent = numberValue(row, "absent_count");
        const counted = present + absent;
        return {
          enrollmentId: stringValue(row, "enrollment_id"),
          enrolledAt: stringValue(row, "enrolled_at"),
          programName: stringValue(row, "program_name"),
          groupName: stringValue(row, "group_name"),
          classroom: stringValue(row, "classroom"),
          scheduleDays: stringArrayValue(row, "schedule_days"),
          scheduleStart: stringValue(row, "schedule_start"),
          scheduleEnd: stringValue(row, "schedule_end"),
          educatorName: stringValue(row, "educator_name"),
          attendancePercentage: counted === 0 ? 0 : Math.round((present / counted) * 100),
          evaluations: [] as AcademicEvaluationRecord[]
        };
      });

    if (enrollments.length === 0) {
      return enrollments;
    }

    const evaluations = this.database
      .prepare<[string], RepositoryRow>(
        "SELECT evaluations.id, evaluations.enrollment_id, indicators.name AS indicator_name, " +
          "indicators.description AS indicator_description, evaluation_levels.name AS level_name, " +
          "evaluations.comment, evaluations.created_at " +
          "FROM students " +
          "JOIN enrollments ON enrollments.student_id = students.id AND enrollments.status = 'ACTIVA' " +
          "JOIN evaluations ON evaluations.enrollment_id = enrollments.id " +
          "JOIN indicators ON indicators.id = evaluations.indicator_id " +
          "JOIN evaluation_levels ON evaluation_levels.id = evaluations.level_id " +
          "WHERE students.user_id = ? " +
          "ORDER BY evaluations.created_at DESC, indicators.name"
      )
      .all(studentUserId);
    const evaluationByEnrollment = new Map<string, AcademicEvaluationRecord[]>();
    for (const row of evaluations) {
      const enrollmentId = stringValue(row, "enrollment_id");
      const records = evaluationByEnrollment.get(enrollmentId) ?? [];
      records.push({
        id: stringValue(row, "id"),
        indicatorName: stringValue(row, "indicator_name"),
        indicatorDescription: stringValue(row, "indicator_description"),
        levelName: stringValue(row, "level_name"),
        comment: stringValue(row, "comment"),
        createdAt: stringValue(row, "created_at")
      });
      evaluationByEnrollment.set(enrollmentId, records);
    }
    return enrollments.map((enrollment) => ({
      ...enrollment,
      evaluations: evaluationByEnrollment.get(enrollment.enrollmentId) ?? []
    }));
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
          "JOIN educators ON educators.id = groups.educator_id " +
          "JOIN programs ON programs.id = groups.program_id " +
          "WHERE groups.id = ? AND groups.active = 1 AND programs.active = 1"
      )
      .get(groupId);
    if (row === undefined) {
      return undefined;
    }
    return stringValue(row, "educator_user_id");
  }

  findAssignedToEducator(userId: string): Array<GroupEntity & { programName: string }> {
    return this.database
      .prepare<[string], RepositoryRow>(
        "SELECT groups.*, programs.name AS program_name FROM groups " +
          "JOIN educators ON educators.id = groups.educator_id " +
          "JOIN programs ON programs.id = groups.program_id " +
          "WHERE educators.user_id = ? AND groups.active = 1 AND programs.active = 1 " +
          "ORDER BY programs.name, groups.name"
      )
      .all(userId)
      .map((row) => ({ ...groupFromRow(row), programName: stringValue(row, "program_name") }));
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

  findActiveForEnrollment(limit = 100): Array<{
    id: string;
    groupName: string;
    programName: string;
    availableSeats: number;
  }> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError("La consulta de grupos permite entre 1 y 100 resultados.");
    }
    return this.database
      .prepare<[number], {
        id: string;
        group_name: string;
        program_name: string;
        available_seats: number;
      }>(
        "SELECT groups.id, groups.name AS group_name, programs.name AS program_name, " +
          "groups.capacity - COUNT(enrollments.id) AS available_seats " +
          "FROM groups INNER JOIN programs ON programs.id = groups.program_id " +
          "LEFT JOIN enrollments ON enrollments.group_id = groups.id AND enrollments.status = 'ACTIVA' " +
          "WHERE groups.active = 1 AND programs.active = 1 " +
          "GROUP BY groups.id HAVING available_seats > 0 " +
          "ORDER BY programs.name, groups.name LIMIT ?"
      )
      .all(limit)
      .map((row) => ({
        id: row.id,
        groupName: row.group_name,
        programName: row.program_name,
        availableSeats: row.available_seats
      }));
  }
}

function enrollmentFromRow(row: RepositoryRow): EnrollmentEntity {
  return {
    id: stringValue(row, "id"),
    studentId: stringValue(row, "student_id"),
    groupId: stringValue(row, "group_id"),
    status: enumValue(row, "status", enrollmentStatuses),
    enrolledAt: stringValue(row, "enrolled_at"),
    withdrawnAt: nullableStringValue(row, "withdrawn_at")
  };
}

function enrollmentToRow(entity: EnrollmentEntity): RepositoryRecord {
  return {
    id: entity.id,
    student_id: entity.studentId,
    group_id: entity.groupId,
    status: entity.status,
    enrolled_at: entity.enrolledAt,
    withdrawn_at: entity.withdrawnAt ?? null
  };
}

export class EnrollmentRepository extends BaseRepository<EnrollmentEntity> {
  constructor(
    database: Database.Database,
    private readonly now: () => string = () => new Date().toISOString()
  ) {
    super(database, "enrollments", enrollmentFromRow, enrollmentToRow);
  }

  override save(entity: EnrollmentEntity): EnrollmentEntity {
    const withdrawnAt = entity.withdrawnAt;
    const persist = () => {
      const existing = this.findById(entity.id);
      if (existing === undefined) {
        super.save(entity);
      } else {
        this.database
          .prepare<[string, string, string, string, string | null, string]>(
            "UPDATE enrollments SET student_id = ?, group_id = ?, status = ?, enrolled_at = ?, " +
              "withdrawn_at = ? WHERE id = ?"
          )
          .run(
            entity.studentId,
            entity.groupId,
            entity.status,
            entity.enrolledAt,
            withdrawnAt ?? null,
            entity.id
          );
      }

      if (entity.status === "ACTIVA") {
        this.database
          .prepare<[string, string, string, string, string]>(
            "INSERT INTO enrollment_periods (id, enrollment_id, enrolled_at, withdrawn_at) " +
              "SELECT ?, ?, ?, NULL WHERE NOT EXISTS (" +
              "SELECT 1 FROM enrollment_periods WHERE enrollment_id = ? AND enrolled_at = ?)"
          )
          .run(randomUUID(), entity.id, entity.enrolledAt, entity.id, entity.enrolledAt);
        this.database
          .prepare<[string, string]>(
            "UPDATE enrollment_periods SET withdrawn_at = NULL " +
              "WHERE enrollment_id = ? AND enrolled_at = ?"
          )
          .run(entity.id, entity.enrolledAt);
      } else if (withdrawnAt != null) {
        this.database
          .prepare<[string, string, string, string, string, string]>(
            "INSERT INTO enrollment_periods (id, enrollment_id, enrolled_at, withdrawn_at) " +
              "SELECT ?, ?, ?, ? WHERE NOT EXISTS (" +
              "SELECT 1 FROM enrollment_periods WHERE enrollment_id = ? AND enrolled_at = ?)"
          )
          .run(randomUUID(), entity.id, entity.enrolledAt, withdrawnAt, entity.id, entity.enrolledAt);
        this.database
          .prepare<[string, string, string]>(
            "UPDATE enrollment_periods SET withdrawn_at = ? " +
              "WHERE enrollment_id = ? AND enrolled_at = ?"
          )
          .run(withdrawnAt, entity.id, entity.enrolledAt);
      }
      return entity;
    };
    return this.database.inTransaction
      ? persist()
      : this.database.transaction(persist).immediate();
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

  findActiveRosterByGroupId(groupId: string): Array<{
    enrollmentId: string;
    studentId: string;
    fullName: string;
  }> {
    return this.database
      .prepare<[string], RepositoryRow>(
        "SELECT enrollments.id AS enrollment_id, students.id AS student_id, " +
          "students.full_name FROM enrollments " +
          "JOIN students ON students.id = enrollments.student_id " +
          "WHERE enrollments.group_id = ? AND enrollments.status = 'ACTIVA' " +
          "ORDER BY students.full_name, students.id"
      )
      .all(groupId)
      .map((row) => ({
        enrollmentId: stringValue(row, "enrollment_id"),
        studentId: stringValue(row, "student_id"),
        fullName: stringValue(row, "full_name")
      }));
  }

  assignGroupWithCapacity(studentId: string, groupId: string): EnrollmentEntity {
    const transaction = this.database.transaction(() =>
      this.assignGroupWithCapacityWithinTransaction(studentId, groupId)
    );
    return transaction.immediate();
  }

  assignGroupWithCapacityWithinTransaction(studentId: string, groupId: string): EnrollmentEntity {
    if (!this.database.inTransaction) {
      throw new Error("La asignación de grupo requiere una transacción activa.");
    }

    const student = this.database
      .prepare<[string]>("SELECT id FROM students WHERE id = ?")
      .get(studentId);
    if (student === undefined) {
      throw new EnrollmentError("No se encontró el estudiante solicitado.", 404);
    }

    const group = this.database
      .prepare<[string], RepositoryRow>("SELECT id, capacity, version, active FROM groups WHERE id = ?")
      .get(groupId);
    if (group === undefined) {
      throw new EnrollmentError("No se encontró el grupo solicitado.", 404);
    }
    if (!booleanValue(group, "active")) {
      throw new EnrollmentError("El grupo no está disponible para matrícula.", 409);
    }

    const existingRow = this.database
      .prepare<[string, string], RepositoryRow>(
        "SELECT * FROM enrollments WHERE student_id = ? AND group_id = ?"
      )
      .get(studentId, groupId);
    const existingEnrollment = existingRow === undefined ? undefined : this.mapRow(existingRow);
    if (existingEnrollment?.status === "ACTIVA") {
      throw new EnrollmentError("El estudiante ya está matriculado en este grupo.", 409);
    }

    const activeCount = this.database
      .prepare<[string], { count: number }>(
        "SELECT COUNT(*) AS count FROM enrollments WHERE group_id = ? AND status = 'ACTIVA'"
      )
      .get(groupId)?.count ?? 0;
    const capacity = numberValue(group, "capacity");
    if (activeCount >= capacity) {
      throw new EnrollmentError("El grupo no tiene cupos disponibles.", 409);
    }

    const reserveResult = this.database
      .prepare<[string, number, string]>(
        "UPDATE groups SET version = version + 1 " +
          "WHERE id = ? AND version = ? AND active = 1 " +
          "AND (SELECT COUNT(*) FROM enrollments " +
          "WHERE group_id = ? AND status = 'ACTIVA') < capacity"
      )
      .run(groupId, numberValue(group, "version"), groupId);
    if (reserveResult.changes !== 1) {
      const currentGroup = this.database
        .prepare<[string], RepositoryRow>("SELECT id, capacity, active FROM groups WHERE id = ?")
        .get(groupId);
      if (currentGroup === undefined) {
        throw new EnrollmentError("No se encontró el grupo solicitado.", 404);
      }
      if (!booleanValue(currentGroup, "active")) {
        throw new EnrollmentError("El grupo no está disponible para matrícula.", 409);
      }
      const currentCount = this.database
        .prepare<[string], { count: number }>(
          "SELECT COUNT(*) AS count FROM enrollments WHERE group_id = ? AND status = 'ACTIVA'"
        )
        .get(groupId)?.count ?? 0;
      if (currentCount >= numberValue(currentGroup, "capacity")) {
        throw new EnrollmentError("El grupo no tiene cupos disponibles.", 409);
      }
      throw new EnrollmentError("El grupo cambió durante la matrícula. Intenta de nuevo.", 409);
    }

    const enrolledAt = this.now();
    if (existingEnrollment !== undefined) {
      this.database
        .prepare<[string, string]>(
          "UPDATE enrollments SET status = 'ACTIVA', enrolled_at = ?, withdrawn_at = NULL WHERE id = ?"
        )
        .run(enrolledAt, existingEnrollment.id);
      const reactivated = {
        ...existingEnrollment,
        status: "ACTIVA" as const,
        enrolledAt,
        withdrawnAt: null
      };
      this.save(reactivated);
      return reactivated;
    }

    const enrollment: EnrollmentEntity = {
      id: randomUUID(),
      studentId,
      groupId,
      status: "ACTIVA",
      enrolledAt,
      withdrawnAt: null
    };
    this.save(enrollment);
    return enrollment;
  }

  withdraw(enrollmentId: string): EnrollmentEntity {
    const transaction = this.database.transaction(() => {
      const enrollment = this.findById(enrollmentId);
      if (enrollment === undefined) {
        throw new EnrollmentError("No se encontró la matrícula solicitada.", 404);
      }
      if (enrollment.status === "RETIRADA") {
        return enrollment;
      }
      const withdrawnAt = this.now();
      this.database
        .prepare<[string]>("UPDATE groups SET version = version + 1 WHERE id = ?")
        .run(enrollment.groupId);
      this.database
        .prepare<[string, string]>(
          "UPDATE enrollments SET status = 'RETIRADA', withdrawn_at = ? WHERE id = ?"
        )
        .run(withdrawnAt, enrollment.id);
      this.database
        .prepare<[string, string]>(
          "UPDATE enrollment_periods SET withdrawn_at = ? " +
            "WHERE enrollment_id = ? AND withdrawn_at IS NULL"
        )
        .run(withdrawnAt, enrollment.id);
      const withdrawn = { ...enrollment, status: "RETIRADA" as const, withdrawnAt };
      return withdrawn;
    });
    return transaction.immediate();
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

  findByGroupId(groupId: string, limit = 100): ClassSessionEntity[] {
    this.validatePagination(limit, 0);
    return this.database
      .prepare<[string, number], RepositoryRow>(
        "SELECT * FROM class_sessions WHERE group_id = ? ORDER BY date DESC LIMIT ?"
      )
      .all(groupId, limit)
      .map((row) => this.mapRow(row));
  }

  findByGroupAndDate(groupId: string, date: string): ClassSessionEntity | undefined {
    const row = this.database
      .prepare<[string, string], RepositoryRow>(
        "SELECT * FROM class_sessions WHERE group_id = ? AND date = ?"
      )
      .get(groupId, date);
    return row === undefined ? undefined : this.mapRow(row);
  }

  createForGroup(groupId: string, date: string): ClassSessionEntity {
    const transaction = this.database.transaction(() => {
      this.database
        .prepare<[string, string, string]>(
          "INSERT INTO class_sessions (id, group_id, date) VALUES (?, ?, ?) " +
            "ON CONFLICT(group_id, date) DO NOTHING"
        )
        .run(randomUUID(), groupId, date);
      const session = this.findByGroupAndDate(groupId, date);
      if (session === undefined) {
        throw new Error("No fue posible crear la sesión de clase.");
      }
      return session;
    });
    return transaction.immediate();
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

  findRosterForSession(sessionId: string): Array<{
    enrollmentId: string;
    studentId: string;
    fullName: string;
    status: AttendanceStatus;
  }> {
    return this.database
      .prepare<[string], RepositoryRow>(
        "SELECT enrollments.id AS enrollment_id, students.id AS student_id, students.full_name, " +
          "COALESCE(attendance_records.status, 'PRESENTE') AS attendance_status " +
          "FROM class_sessions " +
          "JOIN enrollments ON enrollments.group_id = class_sessions.group_id " +
          "AND enrollments.status = 'ACTIVA' " +
          "JOIN students ON students.id = enrollments.student_id " +
          "LEFT JOIN attendance_records ON attendance_records.session_id = class_sessions.id " +
          "AND attendance_records.enrollment_id = enrollments.id " +
          "WHERE class_sessions.id = ? ORDER BY students.full_name, students.id"
      )
      .all(sessionId)
      .map((row) => ({
        enrollmentId: stringValue(row, "enrollment_id"),
        studentId: stringValue(row, "student_id"),
        fullName: stringValue(row, "full_name"),
        status: enumValue(row, "attendance_status", attendanceStatuses)
      }));
  }

  saveBulkForSession(
    sessionId: string,
    exceptions: ReadonlyMap<string, AttendanceStatus>,
    updatedAt: string
  ): Array<{
    enrollmentId: string;
    studentId: string;
    fullName: string;
    status: AttendanceStatus;
  }> {
    const transaction = this.database.transaction(() => {
      const session = this.database
        .prepare<[string], { id: string }>("SELECT id FROM class_sessions WHERE id = ?")
        .get(sessionId);
      if (session === undefined) {
        throw new AttendanceError("No se encontró la sesión de clase.", 404);
      }

      const roster = this.findRosterForSession(sessionId);
      const activeEnrollmentIds = new Set(roster.map((student) => student.enrollmentId));
      for (const enrollmentId of exceptions.keys()) {
        if (!activeEnrollmentIds.has(enrollmentId)) {
          throw new AttendanceError("La lista incluye un estudiante que no pertenece a esta sesión.", 409);
        }
      }

      const saveAttendance = this.database.prepare<
        [string, string, string, AttendanceStatus, string]
      >(
        "INSERT INTO attendance_records (id, session_id, enrollment_id, status, updated_at) " +
          "VALUES (?, ?, ?, ?, ?) ON CONFLICT(session_id, enrollment_id) DO UPDATE SET " +
          "status = excluded.status, updated_at = excluded.updated_at"
      );
      for (const student of roster) {
        saveAttendance.run(
          randomUUID(),
          sessionId,
          student.enrollmentId,
          exceptions.get(student.enrollmentId) ?? "PRESENTE",
          updatedAt
        );
      }
      return this.findRosterForSession(sessionId);
    });
    return transaction.immediate();
  }

  calculatePercentage(enrollmentId: string): number {
    const counts = this.database
      .prepare<[string], { present: number; absent: number }>(
        "SELECT " +
          "SUM(CASE WHEN status = 'PRESENTE' THEN 1 ELSE 0 END) AS present, " +
          "SUM(CASE WHEN status = 'AUSENTE' THEN 1 ELSE 0 END) AS absent " +
          "FROM attendance_records WHERE enrollment_id = ?"
      )
      .get(enrollmentId);
    const present = counts?.present ?? 0;
    const absent = counts?.absent ?? 0;
    const countedSessions = present + absent;
    return countedSessions === 0 ? 0 : Math.round((present / countedSessions) * 100);
  }

  generateGroupSummary(
    groupId: string,
    from: string,
    to: string
  ): {
    groupId: string;
    from: string;
    to: string;
    totalSessions: number;
    present: number;
    absent: number;
    excused: number;
    attendancePercentage: number;
  } {
    if (from > to) {
      throw new RangeError("La fecha inicial debe ser anterior o igual a la fecha final.");
    }
    const summary = this.database
      .prepare<[string, string, string], {
        total_sessions: number;
        present: number | null;
        absent: number | null;
        excused: number | null;
      }>(
        "SELECT COUNT(DISTINCT class_sessions.id) AS total_sessions, " +
          "SUM(CASE WHEN attendance_records.status = 'PRESENTE' THEN 1 ELSE 0 END) AS present, " +
          "SUM(CASE WHEN attendance_records.status = 'AUSENTE' THEN 1 ELSE 0 END) AS absent, " +
          "SUM(CASE WHEN attendance_records.status = 'EXCUSADO' THEN 1 ELSE 0 END) AS excused " +
          "FROM class_sessions LEFT JOIN attendance_records " +
          "ON attendance_records.session_id = class_sessions.id " +
          "WHERE class_sessions.group_id = ? AND class_sessions.date >= ? AND class_sessions.date <= ?"
      )
      .get(groupId, from, to);
    const present = summary?.present ?? 0;
    const absent = summary?.absent ?? 0;
    const countedSessions = present + absent;
    return {
      groupId,
      from,
      to,
      totalSessions: summary?.total_sessions ?? 0,
      present,
      absent,
      excused: summary?.excused ?? 0,
      attendancePercentage:
        countedSessions === 0 ? 0 : Math.round((present / countedSessions) * 100)
    };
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

  findForProgram(programId: string): IndicatorEntity[] {
    return this.database
      .prepare<[string], RepositoryRow>(
        "SELECT * FROM indicators WHERE program_id IS NULL OR program_id = ? ORDER BY name"
      )
      .all(programId)
      .map((row) => this.mapRow(row));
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

  findOrdered(): EvaluationLevelEntity[] {
    return this.database
      .prepare<[], RepositoryRow>('SELECT * FROM evaluation_levels ORDER BY "order", id')
      .all()
      .map((row) => this.mapRow(row));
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

  findByGroup(groupId: string): Array<EvaluationEntity & {
    studentName: string;
    indicatorName: string;
    levelName: string;
  }> {
    return this.database
      .prepare<[string], RepositoryRow>(
        "SELECT evaluations.*, students.full_name AS student_name, indicators.name AS indicator_name, " +
          "evaluation_levels.name AS level_name FROM evaluations " +
          "JOIN enrollments ON enrollments.id = evaluations.enrollment_id " +
          "JOIN students ON students.id = enrollments.student_id " +
          "JOIN indicators ON indicators.id = evaluations.indicator_id " +
          "JOIN evaluation_levels ON evaluation_levels.id = evaluations.level_id " +
          "WHERE enrollments.group_id = ? AND enrollments.status = 'ACTIVA' " +
          "ORDER BY students.full_name, indicators.name"
      )
      .all(groupId)
      .map((row) => ({
        ...evaluationFromRow(row),
        studentName: stringValue(row, "student_name"),
        indicatorName: stringValue(row, "indicator_name"),
        levelName: stringValue(row, "level_name")
      }));
  }

  saveForEnrollmentAndIndicator(evaluation: EvaluationEntity): EvaluationEntity {
    const transaction = this.database.transaction(() => {
      const existing = this.database
        .prepare<[string, string], RepositoryRow>(
          "SELECT id, created_at FROM evaluations WHERE enrollment_id = ? AND indicator_id = ?"
        )
        .get(evaluation.enrollmentId, evaluation.indicatorId);
      if (existing === undefined) {
        this.save(evaluation);
        return evaluation;
      }
      const updated = {
        ...evaluation,
        id: stringValue(existing, "id"),
        createdAt: stringValue(existing, "created_at")
      };
      this.save(updated);
      return updated;
    });
    return transaction.immediate();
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

  findRecent(limit = 100): OutboxEmailEntity[] {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError("El buzón permite consultar entre 1 y 100 mensajes.");
    }
    return this.database
      .prepare<[number], RepositoryRow>(
        'SELECT * FROM outbox_emails ORDER BY created_at DESC, id DESC LIMIT ?'
      )
      .all(limit)
      .map((row) => this.mapRow(row));
  }

  findPendingIds(limit = 1_000, offset = 0): string[] {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1_000) {
      throw new RangeError("La consulta de mensajes pendientes excede el límite permitido.");
    }
    if (!Number.isSafeInteger(offset) || offset < 0) {
      throw new RangeError("El desplazamiento de mensajes pendientes no puede ser negativo.");
    }
    return this.database
      .prepare<[number, number], { id: string }>(
        "SELECT id FROM outbox_emails WHERE status = 'PENDING' " +
          "ORDER BY created_at ASC, id ASC LIMIT ? OFFSET ?"
      )
      .all(limit, offset)
      .map(({ id }) => id);
  }
}
