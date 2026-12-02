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
  EvaluationLevelRepository,
  EvaluationRepository,
  GroupRepository,
  IndicatorRepository,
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
  DropoutMetricsProvider,
  EnrollmentMetricsProvider,
  EvaluationMetricsProvider,
  GeographyMetricsProvider,
  ProgramMetricsProvider
} from "./dashboard-service.js";
import { getDropoutConfig } from "./dropout-config.js";

describe("administrative dashboards", () => {
  let database: Database.Database;
  let dashboardService: DashboardService;
  let enrollments: EnrollmentRepository;
  let tokenProvider: JwtTokenProvider;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    database = createDatabase(new ConnectionPoolConfig(":memory:", 5_000));
    const users = new UserRepository(database);
    const educators = new EducatorRepository(database);
    const programs = new ProgramRepository(database);
    const groups = new GroupRepository(database);
    const students = new StudentRepository(database);
    enrollments = new EnrollmentRepository(
      database,
      () => "2026-10-15T12:00:00.000Z"
    );
    const sessions = new ClassSessionRepository(database);
    const attendance = new AttendanceRecordRepository(database);
    const indicators = new IndicatorRepository(database);
    const evaluationLevels = new EvaluationLevelRepository(database);
    const evaluations = new EvaluationRepository(database);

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
      description: "Desarrolla la práctica."
    });
    evaluationLevels.save({ id: "level-one", name: "En proceso", order: 1 });
    evaluationLevels.save({ id: "level-two", name: "Destacado", order: 2 });
    enrollments.save(makeEnrollment("enrollment-one", "student-one", "group-one", "2026-09-01"));
    enrollments.save(makeEnrollment("enrollment-two", "student-two", "group-one", "2026-10-01"));
    enrollments.save(makeEnrollment("enrollment-three", "student-one", "group-two", "2026-10-01"));
    evaluations.save({
      id: "evaluation-one",
      enrollmentId: "enrollment-one",
      indicatorId: "indicator-one",
      levelId: "level-two",
      comment: "Avanza con creatividad.",
      educatorId: "educator-one",
      createdAt: "2026-10-05T12:00:00.000Z"
    });
    evaluations.save({
      id: "evaluation-two",
      enrollmentId: "enrollment-three",
      indicatorId: "indicator-two",
      levelId: "level-one",
      comment: "Continúa practicando.",
      educatorId: "educator-two",
      createdAt: "2026-10-06T12:00:00.000Z"
    });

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
      new AttendanceMetricsProvider(analyticsRepository),
      new GeographyMetricsProvider(analyticsRepository),
      new EvaluationMetricsProvider(analyticsRepository),
      new ProgramMetricsProvider(analyticsRepository),
      new DropoutMetricsProvider(analyticsRepository, { thresholdPercent: 50, minimumSessions: 4 })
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
    expect(overview.body.geography).toEqual({
      studentCount: 2,
      byNeighborhood: [{ name: "Centro", studentCount: 2 }],
      byCity: [{ name: "Pereira", studentCount: 2 }]
    });
    expect(overview.body.evaluation).toMatchObject({
      evaluationCount: 2,
      byLevel: [
        { id: "level-one", name: "En proceso", levelOrder: 1, evaluationCount: 1 },
        { id: "level-two", name: "Destacado", levelOrder: 2, evaluationCount: 1 }
      ],
      byIndicator: [
        { id: "indicator-one", name: "Creatividad", evaluationCount: 1 },
        { id: "indicator-two", name: "Técnica", evaluationCount: 1 }
      ]
    });
    expect(overview.body.program.summary).toEqual({
      programCount: 2,
      groupCount: 2,
      enrollmentCount: 3,
      capacity: 40,
      occupancyRate: 8
    });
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

  it("uses validated defaults for dropout threshold and minimum sessions", () => {
    expect(getDropoutConfig({})).toEqual({ thresholdPercent: 50, minimumSessions: 4 });
    expect(getDropoutConfig({
      DROPOUT_THRESHOLD_PERCENT: "65",
      DROPOUT_MIN_SESSIONS: "6"
    })).toEqual({ thresholdPercent: 65, minimumSessions: 6 });
    expect(() => getDropoutConfig({ DROPOUT_THRESHOLD_PERCENT: "101" })).toThrow();
    expect(() => getDropoutConfig({ DROPOUT_MIN_SESSIONS: "0" })).toThrow();
    expect(() => getDropoutConfig({ DROPOUT_THRESHOLD_PERCENT: "" })).toThrow();
  });

  it("compares equal-length periods, excludes excused attendance, and respects dropout safeguards", async () => {
    database.prepare(
      "INSERT INTO class_sessions (id, group_id, date) VALUES " +
        "('session-sep-08', 'group-one', '2026-09-08'), " +
        "('session-sep-15', 'group-one', '2026-09-15'), " +
        "('session-sep-22', 'group-one', '2026-09-22'), " +
        "('session-oct-08', 'group-one', '2026-10-08'), " +
        "('session-oct-15', 'group-one', '2026-10-15'), " +
        "('session-oct-22', 'group-one', '2026-10-22'), " +
        "('session-oct-group-two-02', 'group-two', '2026-10-02'), " +
        "('session-oct-group-two-09', 'group-two', '2026-10-09'), " +
        "('session-oct-group-two-16', 'group-two', '2026-10-16'), " +
        "('session-oct-group-two-23', 'group-two', '2026-10-23')"
    ).run();
    database.prepare(
      "INSERT INTO attendance_records (id, session_id, enrollment_id, status, updated_at) VALUES " +
        "('attendance-sep-08', 'session-sep-08', 'enrollment-one', 'AUSENTE', '2026-09-08T18:00:00.000Z'), " +
        "('attendance-sep-15', 'session-sep-15', 'enrollment-one', 'EXCUSADO', '2026-09-15T18:00:00.000Z'), " +
        "('attendance-sep-22', 'session-sep-22', 'enrollment-one', 'EXCUSADO', '2026-09-22T18:00:00.000Z'), " +
        "('attendance-oct-08', 'session-oct-08', 'enrollment-one', 'AUSENTE', '2026-10-08T18:00:00.000Z'), " +
        "('attendance-oct-15', 'session-oct-15', 'enrollment-one', 'AUSENTE', '2026-10-15T18:00:00.000Z'), " +
        "('attendance-oct-22', 'session-oct-22', 'enrollment-one', 'AUSENTE', '2026-10-22T18:00:00.000Z'), " +
        "('attendance-oct-group-two-02', 'session-oct-group-two-02', 'enrollment-three', 'PRESENTE', '2026-10-02T18:00:00.000Z'), " +
        "('attendance-oct-group-two-09', 'session-oct-group-two-09', 'enrollment-three', 'PRESENTE', '2026-10-09T18:00:00.000Z'), " +
        "('attendance-oct-group-two-16', 'session-oct-group-two-16', 'enrollment-three', 'PRESENTE', '2026-10-16T18:00:00.000Z'), " +
        "('attendance-oct-group-two-23', 'session-oct-group-two-23', 'enrollment-three', 'PRESENTE', '2026-10-23T18:00:00.000Z')"
    ).run();
    enrollments.withdraw("enrollment-two");

    const token = tokenProvider.issue({
      id: "admin-user",
      role: "ADMINISTRATIVO",
      mustChangePassword: false
    });
    const response = await request(app)
      .get("/api/dashboards/overview?from=2026-10-01&to=2026-10-30")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.dropout).toMatchObject({
      thresholdPercent: 50,
      minimumSessions: 4,
      previous: {
        from: "2026-09-01",
        to: "2026-09-30",
        dropoutCount: 0,
        evaluableCount: 1,
        insufficientCount: 0,
        dropoutRate: 0
      },
      current: {
        from: "2026-10-01",
        to: "2026-10-30",
        dropoutCount: 2,
        evaluableCount: 3,
        insufficientCount: 0,
        confirmedDropoutCount: 1,
        attendanceDropoutCount: 1,
        dropoutRate: 67
      }
    });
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
    expect(health.body).toEqual({ status: "ok" });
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
