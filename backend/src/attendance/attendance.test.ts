import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { performance } from "node:perf_hooks";
import type Database from "better-sqlite3";
import { createApp } from "../app.js";
import { AuditEventQueue } from "../audit/audit-event-queue.js";
import { AuditQueryService } from "../audit/audit-query-service.js";
import { AuditService } from "../audit/audit-service.js";
import { AuthService } from "../auth/auth-service.js";
import { JwtTokenProvider } from "../auth/jwt-token-provider.js";
import { ResourceAccessMiddleware } from "../auth/resource-access-middleware.js";
import { ResourceAccessPolicy } from "../auth/resource-access-policy.js";
import { ConnectionPoolConfig, createDatabase } from "../database/connection-pool-config.js";
import type {
  EducatorEntity,
  EnrollmentEntity,
  GroupEntity,
  StudentEntity,
  UserEntity
} from "../database/entities.js";
import { EvaluationService } from "../evaluations/evaluation-service.js";
import { AttendanceService } from "./attendance-service.js";
import {
  AttendanceRecordRepository,
  AuditLogRepository,
  ClassSessionRepository,
  EducatorRepository,
  EnrollmentRepository,
  EvaluationLevelRepository,
  EvaluationRepository,
  GroupRepository,
  IndicatorRepository,
  ProgramRepository,
  StudentRepository,
  UserRepository
} from "../repositories/entities-repositories.js";

describe("educator attendance and resource access", () => {
  let database: Database.Database;
  let users: UserRepository;
  let educators: EducatorRepository;
  let enrollments: EnrollmentRepository;
  let groups: GroupRepository;
  let sessions: ClassSessionRepository;
  let attendance: AttendanceRecordRepository;
  let indicators: IndicatorRepository;
  let levels: EvaluationLevelRepository;
  let evaluations: EvaluationRepository;
  let attendanceService: AttendanceService;
  let evaluationService: EvaluationService;
  let educatorOneStudentEnrollment: EnrollmentEntity;

  beforeEach(() => {
    database = createDatabase(new ConnectionPoolConfig(":memory:", 5_000));
    users = new UserRepository(database);
    educators = new EducatorRepository(database);
    enrollments = new EnrollmentRepository(database);
    groups = new GroupRepository(database);
    sessions = new ClassSessionRepository(database);
    attendance = new AttendanceRecordRepository(database);
    indicators = new IndicatorRepository(database);
    levels = new EvaluationLevelRepository(database);
    evaluations = new EvaluationRepository(database);

    new ProgramRepository(database).save({
      id: "program-one",
      name: "Programa uno",
      description: "Programa de pruebas",
      active: true
    });
    new ProgramRepository(database).save({
      id: "program-two",
      name: "Programa dos",
      description: "Segundo programa de pruebas",
      active: true
    });
    users.save(makeUser("educator-user-one", "one@example.test", "educator.one"));
    users.save(makeUser("educator-user-two", "two@example.test", "educator.two"));
    educators.save(makeEducator("educator-one", "educator-user-one", "Una Educadora"));
    educators.save(makeEducator("educator-two", "educator-user-two", "Otro Educador"));
    groups.save(makeGroup("group-one", "program-one", "educator-one"));
    groups.save(makeGroup("group-two", "program-one", "educator-two"));

    users.save(makeUser("student-user-one", "student.one@example.test", "student.one", "ESTUDIANTE"));
    users.save(makeUser("student-user-two", "student.two@example.test", "student.two", "ESTUDIANTE"));
    users.save(makeUser("student-user-three", "student.three@example.test", "student.three", "ESTUDIANTE"));
    new StudentRepository(database).save(makeStudent("student-one", "student-user-one"));
    new StudentRepository(database).save(makeStudent("student-two", "student-user-two"));
    new StudentRepository(database).save(makeStudent("student-three", "student-user-three"));
    educatorOneStudentEnrollment = makeEnrollment("enrollment-one", "student-one", "group-one");
    enrollments.save(educatorOneStudentEnrollment);
    enrollments.save(makeEnrollment("enrollment-two", "student-two", "group-one"));
    enrollments.save(makeEnrollment("enrollment-three", "student-three", "group-two"));

    indicators.save({
      id: "indicator-one",
      programId: "program-one",
      name: "Creatividad",
      description: "Explora distintas ideas."
    });
    indicators.save({
      id: "indicator-two",
      programId: "program-two",
      name: "Técnica",
      description: "Indicador de otro programa."
    });
    levels.save({ id: "level-one", name: "En proceso", order: 1 });
    levels.save({ id: "level-two", name: "Destacado", order: 2 });
    attendanceService = new AttendanceService(
      groups,
      enrollments,
      sessions,
      attendance,
      () => "2026-12-01T12:00:00.000Z"
    );
    evaluationService = new EvaluationService(
      groups,
      enrollments,
      indicators,
      levels,
      evaluations,
      () => "2026-12-01T12:00:00.000Z",
      () => "evaluation-new"
    );
  });

  afterEach(() => {
    database.close();
  });

  it("defaults the whole roster to present, supports corrections, and summarizes attendance", () => {
    const firstSession = attendanceService.createSession("group-one", "2026-12-01");
    expect(attendanceService.getSessionAttendance("group-one", firstSession.id)).toMatchObject([
      { enrollmentId: "enrollment-one", status: "PRESENTE" },
      { enrollmentId: "enrollment-two", status: "PRESENTE" }
    ]);

    const exceptions = [
      { enrollmentId: "enrollment-one", status: "AUSENTE" as const },
      { enrollmentId: "enrollment-two", status: "EXCUSADO" as const }
    ];
    expect(
      attendanceService.saveBulkAttendance("group-one", firstSession.id, exceptions)
        .map(({ status }) => status)
    ).toEqual(["AUSENTE", "EXCUSADO"]);

    const secondSession = attendanceService.createSession("group-one", "2026-12-08");
    attendanceService.saveBulkAttendance("group-one", secondSession.id, []);
    expect(attendanceService.calculatePercentage("enrollment-one")).toBe(50);
    expect(attendanceService.generateGroupSummary("group-one", "2026-12-01", "2026-12-31"))
      .toMatchObject({
        totalSessions: 2,
        present: 2,
        absent: 1,
        excused: 1,
        attendancePercentage: 67
      });

    attendanceService.saveBulkAttendance("group-one", firstSession.id, []);
    expect(attendanceService.calculatePercentage("enrollment-one")).toBe(100);
    expect(attendanceService.generateGroupSummary("group-one", "2026-12-01", "2026-12-31"))
      .toMatchObject({ attendancePercentage: 100, absent: 0, excused: 0 });
    expect(() =>
      attendanceService.saveBulkAttendance("group-one", firstSession.id, [
        { enrollmentId: "enrollment-three", status: "AUSENTE" }
      ])
    ).toThrow(/no pertenece a esta sesión/i);
  });

  it("returns only assigned groups and rejects access to another educator's group", async () => {
    const rosterStudents = new StudentRepository(database);
    for (let index = 4; index <= 21; index += 1) {
      const studentId = `student-${index}`;
      const userId = `student-user-${index}`;
      users.save(makeUser(userId, `${studentId}@example.test`, studentId, "ESTUDIANTE"));
      rosterStudents.save(makeStudent(studentId, userId));
      enrollments.save(makeEnrollment(`enrollment-${index}`, studentId, "group-one"));
    }

    const tokenProvider = new JwtTokenProvider("phase-five-test-secret-at-least-32-characters");
    const authService = new AuthService(
      users,
      { hash: async (value) => value, verify: async () => true },
      tokenProvider,
      5
    );
    const auditService = new AuditService(new AuditEventQueue(), { schedule: () => undefined });
    const app = createApp(
      database,
      authService,
      tokenProvider,
      auditService,
      new AuditQueryService(new AuditLogRepository(database)),
      undefined,
      { NODE_ENV: "test" },
      {
        attendanceService,
        evaluationService,
        resourceAccess: new ResourceAccessMiddleware(new ResourceAccessPolicy(), groups)
      }
    );
    const educatorOneToken = tokenProvider.issue({
      id: "educator-user-one",
      role: "EDUCADOR",
      mustChangePassword: false
    });

    const ownGroups = await request(app)
      .get("/api/educator/groups")
      .set("Authorization", `Bearer ${educatorOneToken}`);
    expect(ownGroups.status).toBe(200);
    expect(ownGroups.body.items.map((group: { id: string }) => group.id)).toEqual(["group-one"]);

    const operationStartedAt = performance.now();
    const newSession = await request(app)
      .post("/api/educator/groups/group-one/sessions")
      .set("Authorization", `Bearer ${educatorOneToken}`)
      .send({ date: "2026-12-01" });
    expect(newSession.status).toBe(200);
    expect(newSession.body.date).toBe("2026-12-01");
    const initialAttendance = await request(app)
      .get(`/api/educator/groups/group-one/sessions/${newSession.body.id}/attendance`)
      .set("Authorization", `Bearer ${educatorOneToken}`);
    expect(initialAttendance.body.items).toHaveLength(20);
    expect(initialAttendance.body.items.every((item: { status: string }) => item.status === "PRESENTE"))
      .toBe(true);

    const savedAttendance = await request(app)
      .put(`/api/educator/groups/group-one/sessions/${newSession.body.id}/attendance`)
      .set("Authorization", `Bearer ${educatorOneToken}`)
      .send({ exceptions: [{ enrollmentId: "enrollment-one", status: "AUSENTE" }] });
    expect(savedAttendance.status).toBe(200);
    expect(savedAttendance.body.items).toHaveLength(20);
    expect(
      savedAttendance.body.items.find((item: { enrollmentId: string }) => item.enrollmentId === "enrollment-one")
        ?.status
    ).toBe("AUSENTE");
    expect(
      savedAttendance.body.items.every(
        (item: { enrollmentId: string; status: string }) =>
          item.enrollmentId === "enrollment-one" || item.status === "PRESENTE"
      )
    ).toBe(true);
    expect(performance.now() - operationStartedAt).toBeLessThan(60_000);
    const evaluation = await request(app)
      .post("/api/educator/groups/group-one/evaluations")
      .set("Authorization", `Bearer ${educatorOneToken}`)
      .send({
        enrollmentId: "enrollment-one",
        indicatorId: "indicator-one",
        levelId: "level-one",
        comment: "Buen proceso."
      });
    expect(evaluation.status).toBe(201);

    const otherGroup = await request(app)
      .get("/api/educator/groups/group-two/students")
      .set("Authorization", `Bearer ${educatorOneToken}`);
    expect(otherGroup.status).toBe(403);
  });

  it("records and updates qualitative evaluations only for the matching group and program", () => {
    const input = {
      enrollmentId: educatorOneStudentEnrollment.id,
      indicatorId: "indicator-one",
      levelId: "level-one",
      comment: "Participa con curiosidad."
    };
    const first = evaluationService.recordEvaluation("group-one", input);
    const updated = evaluationService.recordEvaluation("group-one", {
      ...input,
      levelId: "level-two",
      comment: "Demuestra avances constantes."
    });

    expect(updated).toMatchObject({
      id: first.id,
      levelId: "level-two",
      comment: "Demuestra avances constantes."
    });
    expect(evaluations.findByGroup("group-one")).toHaveLength(1);
    expect(() =>
      evaluationService.recordEvaluation("group-one", {
        ...input,
        enrollmentId: "enrollment-three"
      })
    ).toThrow(/no pertenece/i);
    expect(() =>
      evaluationService.recordEvaluation("group-one", {
        ...input,
        indicatorId: "indicator-two"
      })
    ).toThrow(/no corresponde/i);
  });
});

function makeUser(
  id: string,
  email: string,
  username: string,
  role: UserEntity["role"] = "EDUCADOR"
): UserEntity {
  return {
    id,
    email,
    username,
    passwordHash: "test-hash",
    role,
    mustChangePassword: false,
    failedAttempts: 0,
    locked: false,
    createdAt: "2026-12-01T00:00:00.000Z"
  };
}

function makeEducator(id: string, userId: string, fullName: string): EducatorEntity {
  return {
    id,
    userId,
    fullName,
    documentId: `${id}-document`,
    phone: "3005551234",
    email: `${id}@example.test`
  };
}

function makeGroup(id: string, programId: string, educatorId: string): GroupEntity {
  return {
    id,
    programId,
    educatorId,
    name: id,
    classroom: "Aula de prueba",
    scheduleDays: ["MONDAY"],
    scheduleStart: "09:00",
    scheduleEnd: "10:00",
    capacity: 20,
    version: 1,
    active: true
  };
}

function makeStudent(id: string, userId: string): StudentEntity {
  return {
    id,
    userId,
    documentId: `${id}-document`,
    fullName: `Estudiante ${id}`,
    birthDate: "2000-01-01",
    phone: "3005551234",
    email: `${id}@example.test`,
    address: "Calle de prueba",
    neighborhood: "Centro",
    cityOfOrigin: "Pereira",
    gender: "No especifica",
    guardianName: null,
    privacyConsentAt: "2026-12-01T00:00:00.000Z"
  };
}

function makeEnrollment(id: string, studentId: string, groupId: string): EnrollmentEntity {
  return {
    id,
    studentId,
    groupId,
    status: "ACTIVA",
    enrolledAt: "2026-12-01T00:00:00.000Z"
  };
}
