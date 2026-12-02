import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type Database from "better-sqlite3";
import { createApp } from "../app.js";
import { AuditEventQueue } from "../audit/audit-event-queue.js";
import { AuditQueryService } from "../audit/audit-query-service.js";
import { AuditService } from "../audit/audit-service.js";
import { AuthService } from "../auth/auth-service.js";
import { JwtTokenProvider } from "../auth/jwt-token-provider.js";
import {
  AttendanceRecordRepository,
  AuditLogRepository,
  ClassSessionRepository,
  EducatorRepository,
  EnrollmentRepository,
  GroupRepository,
  ProgramRepository,
  StudentRepository,
  UserRepository
} from "../repositories/entities-repositories.js";
import { ConnectionPoolConfig, createDatabase } from "../database/connection-pool-config.js";
import type {
  AttendanceRecordEntity,
  EducatorEntity,
  EnrollmentEntity,
  GroupEntity,
  StudentEntity,
  UserEntity
} from "../database/entities.js";
import { AnalyticsRepository } from "./analytics-repository.js";
import {
  AttendanceMetricsProvider,
  DashboardService,
  EnrollmentMetricsProvider
} from "./dashboard-service.js";

describe("administrative dashboards", () => {
  let database: Database.Database;
  let dashboardService: DashboardService;
  let tokenProvider: JwtTokenProvider;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    database = createDatabase(new ConnectionPoolConfig(":memory:", 5_000));
    const users = new UserRepository(database);
    const educators = new EducatorRepository(database);
    const programs = new ProgramRepository(database);
    const groups = new GroupRepository(database);
    const students = new StudentRepository(database);
    const enrollments = new EnrollmentRepository(database);
    const sessions = new ClassSessionRepository(database);
    const attendance = new AttendanceRecordRepository(database);

    users.save(makeUser("admin-user", "admin@example.test", "admin.demo", "ADMINISTRATIVO"));
    users.save(makeUser("educator-user", "educator@example.test", "educator.demo", "EDUCADOR"));
    users.save(makeUser("educator.user.one", "one@example.test", "educator.one", "EDUCADOR"));
    users.save(makeUser("educator.user.two", "two@example.test", "educator.two", "EDUCADOR"));
    users.save(makeUser("user-student-one", "student.one@example.test", "student.one", "ESTUDIANTE"));
    users.save(makeUser("user-student-two", "student.two@example.test", "student.two", "ESTUDIANTE"));
    educators.save(makeEducator("educator-one", "educator.user.one", "Educadora Uno"));
    educators.save(makeEducator("educator-two", "educator.user.two", "Educador Dos"));
    programs.save(makeProgram("program-one", "Teatro"));
    programs.save(makeProgram("program-two", "Danza"));
    groups.save(makeGroup("group-one", "program-one", "educator-one", "Grupo 1"));
    groups.save(makeGroup("group-two", "program-two", "educator-two", "Grupo 2"));
    students.save(makeStudent("student-one", "Femenino"));
    students.save(makeStudent("student-two", "Masculino"));
    enrollments.save(makeEnrollment("enrollment-one", "student-one", "group-one", "2026-09-10"));
    enrollments.save(makeEnrollment("enrollment-two", "student-two", "group-one", "2026-10-01"));
    enrollments.save(makeEnrollment("enrollment-three", "student-one", "group-two", "2026-10-01"));

    const sessionOne = makeSession("session-one", "group-one", "2026-09-01");
    const sessionTwo = makeSession("session-two", "group-one", "2026-10-01");
    const sessionThree = makeSession("session-three", "group-two", "2026-09-15");
    sessions.save(sessionOne);
    sessions.save(sessionTwo);
    sessions.save(sessionThree);
    [
      makeAttendance("attendance-one", sessionOne.id, "enrollment-one", "PRESENTE"),
      makeAttendance("attendance-two", sessionOne.id, "enrollment-two", "AUSENTE"),
      makeAttendance("attendance-three", sessionTwo.id, "enrollment-one", "PRESENTE"),
      makeAttendance("attendance-four", sessionTwo.id, "enrollment-two", "EXCUSADO"),
      makeAttendance("attendance-five", sessionThree.id, "enrollment-three", "AUSENTE")
    ].forEach((record) => attendance.save(record));

    const analyticsRepository = new AnalyticsRepository(database);
    dashboardService = new DashboardService(
      analyticsRepository,
      new EnrollmentMetricsProvider(analyticsRepository),
      new AttendanceMetricsProvider(analyticsRepository)
    );
    tokenProvider = new JwtTokenProvider("dashboard-test-secret-at-least-32-characters");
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
      undefined,
      undefined,
      { dashboardService }
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    database.close();
  });

  it("calculates enrollment and attendance aggregates in SQL and applies dynamic filters", async () => {
    const token = tokenProvider.issue({
      id: "admin-user",
      role: "ADMINISTRATIVO",
      mustChangePassword: false
    });
    const catalog = await request(app)
      .get("/api/dashboards/catalog")
      .set("Authorization", `Bearer ${token}`);
    expect(catalog.status).toBe(200);
    expect(catalog.body.groups).toHaveLength(2);
    expect(catalog.body.educators).toHaveLength(2);

    const overview = await request(app)
      .get("/api/dashboards/overview?from=2026-09-01&to=2026-10-31")
      .set("Authorization", `Bearer ${token}`);
    expect(overview.status).toBe(200);
    expect(overview.body.enrollment.summary).toEqual({
      enrollmentCount: 3,
      studentCount: 2,
      programCount: 2,
      groupCount: 2
    });
    expect(overview.body.enrollment.byGender).toEqual([
      { gender: "Femenino", studentCount: 1 },
      { gender: "Masculino", studentCount: 1 }
    ]);
    expect(overview.body.attendance.summary).toMatchObject({
      attendanceRate: 50,
      sessionCount: 3,
      presentCount: 2,
      absentCount: 2,
      excusedCount: 1
    });
    expect(overview.body.attendance.byGroup).toEqual([
      {
        id: "group-two",
        name: "Grupo 2",
        programName: "Danza",
        attendanceRate: 0,
        presentCount: 0,
        absentCount: 1
      },
      {
        id: "group-one",
        name: "Grupo 1",
        programName: "Teatro",
        attendanceRate: 67,
        presentCount: 2,
        absentCount: 1
      }
    ]);
    expect(overview.body.attendance.byMonth).toEqual([
      { month: "2026-09", attendanceRate: 33, presentCount: 1, absentCount: 2 },
      { month: "2026-10", attendanceRate: 100, presentCount: 1, absentCount: 0 }
    ]);

    const filtered = await request(app)
      .get("/api/dashboards/overview?programId=program-one&groupId=group-one&from=2026-10-01&to=2026-10-31")
      .set("Authorization", `Bearer ${token}`);
    expect(filtered.body.enrollment.summary).toMatchObject({
      enrollmentCount: 1,
      studentCount: 1,
      programCount: 1,
      groupCount: 1
    });
    expect(filtered.body.attendance.summary).toMatchObject({
      attendanceRate: 100,
      sessionCount: 1,
      presentCount: 1,
      absentCount: 0
    });
  });

  it("restricts dashboards to administrators and rejects invalid date ranges", async () => {
    const educatorToken = tokenProvider.issue({
      id: "educator-user",
      role: "EDUCADOR",
      mustChangePassword: false
    });
    const forbidden = await request(app)
      .get("/api/dashboards/overview")
      .set("Authorization", `Bearer ${educatorToken}`);
    expect(forbidden.status).toBe(403);

    const adminToken = tokenProvider.issue({
      id: "admin-user",
      role: "ADMINISTRATIVO",
      mustChangePassword: false
    });
    const invalid = await request(app)
      .get("/api/dashboards/overview?from=2026-10-01&to=2026-09-01")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(invalid.status).toBe(400);
  });

  it("isolates dashboard failures from the rest of the application", async () => {
    const token = tokenProvider.issue({
      id: "admin-user",
      role: "ADMINISTRATIVO",
      mustChangePassword: false
    });
    const logError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(dashboardService, "getOverview").mockImplementation(() => {
      throw new Error("Analytics storage unavailable");
    });
    const unavailable = await request(app)
      .get("/api/dashboards/overview")
      .set("Authorization", `Bearer ${token}`);
    const health = await request(app).get("/health");
    expect(unavailable.status).toBe(503);
    expect(unavailable.body.error).toMatch(/indicadores no están disponibles/i);
    expect(logError).toHaveBeenCalledOnce();
    expect(health.status).toBe(200);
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
    createdAt: "2026-09-01T00:00:00.000Z"
  };
}

function makeEducator(id: string, userId: string, fullName: string): EducatorEntity {
  return {
    id,
    userId,
    fullName,
    documentId: `DOC-${id}`,
    phone: "3005551234",
    email: `${id}@example.test`
  };
}

function makeProgram(id: string, name: string) {
  return { id, name, description: `${name} para pruebas`, active: true };
}

function makeGroup(
  id: string,
  programId: string,
  educatorId: string,
  name: string
): GroupEntity {
  return {
    id,
    programId,
    educatorId,
    name,
    classroom: "Aula de prueba",
    scheduleDays: ["MONDAY"],
    scheduleStart: "16:00",
    scheduleEnd: "18:00",
    capacity: 20,
    version: 1,
    active: true
  };
}

function makeStudent(id: string, gender: string): StudentEntity {
  return {
    id,
    userId: `user-${id}`,
    documentId: `DOC-${id}`,
    fullName: `Estudiante ${id}`,
    birthDate: "2008-05-04",
    phone: "3005551234",
    email: `${id}@example.test`,
    address: "Calle de prueba",
    neighborhood: "Centro",
    cityOfOrigin: "Pereira",
    gender,
    guardianName: "Acudiente",
    privacyConsentAt: "2026-09-01T00:00:00.000Z"
  };
}

function makeEnrollment(
  id: string,
  studentId: string,
  groupId: string,
  enrolledAt: string
): EnrollmentEntity {
  return { id, studentId, groupId, status: "ACTIVA", enrolledAt: `${enrolledAt}T10:00:00.000Z` };
}

function makeSession(id: string, groupId: string, date: string) {
  return { id, groupId, date };
}

function makeAttendance(
  id: string,
  sessionId: string,
  enrollmentId: string,
  status: AttendanceRecordEntity["status"]
): AttendanceRecordEntity {
  return { id, sessionId, enrollmentId, status, updatedAt: "2026-10-01T18:00:00.000Z" };
}
