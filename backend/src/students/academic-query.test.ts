import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { performance } from "node:perf_hooks";
import type Database from "better-sqlite3";
import { createApp } from "../app.js";
import { AuditEventQueue } from "../audit/audit-event-queue.js";
import { AuditLogRepository } from "../repositories/entities-repositories.js";
import { AuditQueryService } from "../audit/audit-query-service.js";
import { AuditService } from "../audit/audit-service.js";
import { AuthService } from "../auth/auth-service.js";
import { JwtTokenProvider } from "../auth/jwt-token-provider.js";
import { ConnectionPoolConfig, createDatabase } from "../database/connection-pool-config.js";
import type {
  EducatorEntity,
  EvaluationEntity,
  GroupEntity,
  StudentEntity,
  UserEntity
} from "../database/entities.js";
import {
  AcademicQueryRepository,
  AttendanceRecordRepository,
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
import { AcademicQueryService } from "./academic-query-service.js";

describe("student academic portal", () => {
  let database: Database.Database;
  let users: UserRepository;
  let students: StudentRepository;
  let academicQueryService: AcademicQueryService;
  let tokenProvider: JwtTokenProvider;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    database = createDatabase(new ConnectionPoolConfig(":memory:", 5_000));
    users = new UserRepository(database);
    students = new StudentRepository(database);
    const educators = new EducatorRepository(database);
    const programs = new ProgramRepository(database);
    const groups = new GroupRepository(database);
    const enrollments = new EnrollmentRepository(database);
    const sessions = new ClassSessionRepository(database);
    const attendance = new AttendanceRecordRepository(database);
    const indicators = new IndicatorRepository(database);
    const levels = new EvaluationLevelRepository(database);
    const evaluations = new EvaluationRepository(database);

    users.save(makeUser("student-user-one", "student.one@example.test", "student.one", "ESTUDIANTE"));
    users.save(makeUser("student-user-two", "student.two@example.test", "student.two", "ESTUDIANTE"));
    users.save(makeUser("educator-user", "educator@example.test", "educator.one", "EDUCADOR"));
    users.save(makeUser("admin-user", "admin@example.test", "admin.one", "ADMINISTRATIVO"));
    educators.save(makeEducator());
    programs.save({
      id: "program-one",
      name: "Danza",
      description: "Formación en danza",
      active: true
    });
    groups.save(makeGroup("group-one", "Grupo juvenil", "Aula 4"));
    groups.save(makeGroup("group-two", "Grupo infantil", "Aula 2"));
    students.save(makeStudent("student-one", "student-user-one", "Lucía Estudiante"));
    students.save(makeStudent("student-two", "student-user-two", "María Estudiante"));
    enrollments.save({
      id: "enrollment-one",
      studentId: "student-one",
      groupId: "group-one",
      status: "ACTIVA",
      enrolledAt: "2026-10-01T10:00:00.000Z"
    });
    enrollments.save({
      id: "enrollment-two",
      studentId: "student-two",
      groupId: "group-two",
      status: "ACTIVA",
      enrolledAt: "2026-10-02T10:00:00.000Z"
    });
    sessions.save({ id: "session-one", groupId: "group-one", date: "2026-11-01" });
    sessions.save({ id: "session-two", groupId: "group-one", date: "2026-11-08" });
    attendance.save({
      id: "attendance-one",
      sessionId: "session-one",
      enrollmentId: "enrollment-one",
      status: "PRESENTE",
      updatedAt: "2026-11-01T12:00:00.000Z"
    });
    attendance.save({
      id: "attendance-two",
      sessionId: "session-two",
      enrollmentId: "enrollment-one",
      status: "EXCUSADO",
      updatedAt: "2026-11-08T12:00:00.000Z"
    });
    indicators.save({
      id: "indicator-one",
      programId: "program-one",
      name: "Expresión corporal",
      description: "Explora el movimiento."
    });
    levels.save({ id: "level-one", name: "Destacado", order: 3 });
    const evaluation: EvaluationEntity = {
      id: "evaluation-one",
      enrollmentId: "enrollment-one",
      indicatorId: "indicator-one",
      levelId: "level-one",
      comment: "Participación constante.",
      educatorId: "educator-one",
      createdAt: "2026-11-10T12:00:00.000Z"
    };
    evaluations.save(evaluation);

    academicQueryService = new AcademicQueryService(
      students,
      new AcademicQueryRepository(database)
    );
    tokenProvider = new JwtTokenProvider("academic-query-test-secret-at-least-32-chars");
    const authService = new AuthService(
      users,
      { hash: async (value) => value, verify: async () => true },
      tokenProvider,
      5
    );
    app = createApp(
      database,
      authService,
      tokenProvider,
      new AuditService(new AuditEventQueue(), { schedule: () => undefined }),
      new AuditQueryService(new AuditLogRepository(database)),
      undefined,
      { NODE_ENV: "test" },
      undefined,
      { academicQueryService }
    );
  });

  afterEach(() => {
    database.close();
  });

  it("returns only the authenticated student's active enrollment, progress, and evaluations", async () => {
    const firstStudentToken = tokenProvider.issue({
      id: "student-user-one",
      role: "ESTUDIANTE",
      mustChangePassword: false
    });
    const secondStudentToken = tokenProvider.issue({
      id: "student-user-two",
      role: "ESTUDIANTE",
      mustChangePassword: false
    });

    const startedAt = performance.now();
    const firstProgress = await request(app)
      .get("/api/student/me/progress")
      .set("Authorization", `Bearer ${firstStudentToken}`);
    expect(firstProgress.status).toBe(200);
    expect(firstProgress.body.student.fullName).toBe("Lucía Estudiante");
    expect(firstProgress.body.enrollments).toHaveLength(1);
    expect(firstProgress.body.enrollments[0]).toMatchObject({
      enrollmentId: "enrollment-one",
      programName: "Danza",
      groupName: "Grupo juvenil",
      classroom: "Aula 4",
      scheduleDays: ["MONDAY", "WEDNESDAY"],
      scheduleStart: "16:00",
      scheduleEnd: "18:00",
      educatorName: "Educadora de prueba",
      attendancePercentage: 100,
      evaluations: [{
        indicatorName: "Expresión corporal",
        indicatorDescription: "Explora el movimiento.",
        levelName: "Destacado",
        comment: "Participación constante."
      }]
    });
    expect(firstProgress.body.student).not.toHaveProperty("userId");
    expect(performance.now() - startedAt).toBeLessThan(3_000);

    const secondProgress = await request(app)
      .get("/api/student/me/progress?studentId=student-one")
      .set("Authorization", `Bearer ${secondStudentToken}`);
    expect(secondProgress.status).toBe(200);
    expect(secondProgress.body.student.fullName).toBe("María Estudiante");
    expect(secondProgress.body.enrollments.map((enrollment: { enrollmentId: string }) =>
      enrollment.enrollmentId
    )).toEqual(["enrollment-two"]);
  });

  it("updates only the authenticated student's contact data and account email", async () => {
    const token = tokenProvider.issue({
      id: "student-user-one",
      role: "ESTUDIANTE",
      mustChangePassword: false
    });
    const update = await request(app)
      .patch("/api/student/me/contact")
      .set("Authorization", `Bearer ${token}`)
      .send({
        phone: "3001234567",
        email: "lucia.actualizada@example.test",
        address: "Carrera 10 # 20-30",
        neighborhood: "Álamos"
      });

    expect(update.status).toBe(200);
    expect(update.body.student).toMatchObject({
      id: "student-one",
      phone: "3001234567",
      email: "lucia.actualizada@example.test",
      address: "Carrera 10 # 20-30",
      neighborhood: "Álamos"
    });
    expect(students.findByUserId("student-user-one")?.email).toBe("lucia.actualizada@example.test");
    expect(users.findByIdentifier("lucia.actualizada@example.test")?.id).toBe("student-user-one");
    expect(students.findByUserId("student-user-two")).toMatchObject({
      email: "student.two@example.test",
      phone: "3005552222"
    });
    expect(
      (await request(app).patch("/api/student/me/contact").send({})).status
    ).toBe(401);
  });

  it("enforces student role and rejects invalid or duplicate contact email", async () => {
    const administratorToken = tokenProvider.issue({
      id: "admin-user",
      role: "ADMINISTRATIVO",
      mustChangePassword: false
    });
    const studentToken = tokenProvider.issue({
      id: "student-user-one",
      role: "ESTUDIANTE",
      mustChangePassword: false
    });

    expect(
      (await request(app).get("/api/student/me/progress")
        .set("Authorization", `Bearer ${administratorToken}`)).status
    ).toBe(403);

    const invalid = await request(app)
      .patch("/api/student/me/contact")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({
        phone: "1",
        email: "bad",
        address: "",
        neighborhood: ""
      });
    expect(invalid.status).toBe(400);

    const duplicateEmail = await request(app)
      .patch("/api/student/me/contact")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({
        phone: "3001234567",
        email: "student.two@example.test",
        address: "Carrera 10 # 20-30",
        neighborhood: "Álamos"
      });
    expect(duplicateEmail.status).toBe(409);
    expect(students.findByUserId("student-user-one")?.email).toBe("student.one@example.test");
  });
});

function makeUser(
  id: string,
  email: string,
  username: string,
  role: UserEntity["role"]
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
    createdAt: "2026-10-01T00:00:00.000Z"
  };
}

function makeEducator(): EducatorEntity {
  return {
    id: "educator-one",
    userId: "educator-user",
    fullName: "Educadora de prueba",
    documentId: "EDU-ONE",
    phone: "3005551000",
    email: "educator@example.test"
  };
}

function makeGroup(id: string, name: string, classroom: string): GroupEntity {
  return {
    id,
    programId: "program-one",
    educatorId: "educator-one",
    name,
    classroom,
    scheduleDays: ["MONDAY", "WEDNESDAY"],
    scheduleStart: "16:00",
    scheduleEnd: "18:00",
    capacity: 20,
    version: 1,
    active: true
  };
}

function makeStudent(id: string, userId: string, fullName: string): StudentEntity {
  return {
    id,
    userId,
    documentId: `${id}-document`,
    fullName,
    birthDate: "2008-05-04",
    phone: id === "student-one" ? "3005551111" : "3005552222",
    email: userId === "student-user-one" ? "student.one@example.test" : "student.two@example.test",
    address: "Calle de prueba 1",
    neighborhood: "Centro",
    cityOfOrigin: "Pereira",
    gender: "No especifica",
    guardianName: "Acudiente de prueba",
    privacyConsentAt: "2026-10-01T00:00:00.000Z"
  };
}
