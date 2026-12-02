import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type Database from "better-sqlite3";
import { ConnectionPoolConfig, createDatabase } from "../database/connection-pool-config.js";
import type {
  GroupEntity,
  StudentEntity,
  UserEntity
} from "../database/entities.js";
import {
  EducatorRepository,
  EnrollmentRepository,
  GroupRepository,
  OutboxEmailRepository,
  ProgramRepository,
  StudentRepository,
  UserRepository
} from "../repositories/entities-repositories.js";
import { StudentRegistrationError } from "./enrollment-errors.js";
import { EnrollmentService } from "./enrollment-service.js";
import { SqliteStudentRegistrationStore } from "./student-registration-store.js";
import {
  StudentService,
  type StudentCredentialNotifier
} from "../students/student-service.js";
import { NotificationRetryQueue } from "../notifications/notification-retry-queue.js";
import { NotificationRetryWorker } from "../notifications/notification-retry-worker.js";
import { NotificationService } from "../notifications/notification-service.js";
import { createApp } from "../app.js";
import { AuthService } from "../auth/auth-service.js";
import { JwtTokenProvider } from "../auth/jwt-token-provider.js";
import { AuditEventQueue } from "../audit/audit-event-queue.js";
import { AuditService } from "../audit/audit-service.js";
import { AuditQueryService } from "../audit/audit-query-service.js";
import { AuditLogRepository } from "../repositories/entities-repositories.js";

describe("student registration and enrollment", () => {
  let database: Database.Database;
  let users: UserRepository;
  let students: StudentRepository;
  let enrollments: EnrollmentRepository;
  let outbox: OutboxEmailRepository;
  let queue: NotificationRetryQueue;

  beforeEach(() => {
    database = createDatabase(new ConnectionPoolConfig(":memory:", 5_000));
    users = new UserRepository(database);
    students = new StudentRepository(database);
    enrollments = new EnrollmentRepository(database);
    outbox = new OutboxEmailRepository(database);
    queue = new NotificationRetryQueue();

    new ProgramRepository(database).save({
      id: "program-test",
      name: "Programa de prueba",
      description: "Programa usado en pruebas",
      active: true
    });
    users.save(makeUser("educator-user", "educator@example.test", "educator.test", "EDUCADOR"));
    new EducatorRepository(database).save({
      id: "educator-test",
      userId: "educator-user",
      fullName: "Educador de prueba",
      documentId: "EDU-TEST-1",
      phone: "3005551234",
      email: "educator@example.test"
    });
    new GroupRepository(database).save(makeGroup(1));
  });

  afterEach(() => {
    database.close();
  });

  it("allows only one concurrent enrollment for the final seat", async () => {
    users.save(makeUser("student-user-1", "one@example.test", "student.one", "ESTUDIANTE"));
    users.save(makeUser("student-user-2", "two@example.test", "student.two", "ESTUDIANTE"));
    students.save(makeStudent("student-1", "student-user-1", "DOC-TEST-1"));
    students.save(makeStudent("student-2", "student-user-2", "DOC-TEST-2"));
    const service = new EnrollmentService(enrollments);

    const results = await Promise.allSettled([
      Promise.resolve().then(() => service.enroll("student-1", "group-test")),
      Promise.resolve().then(() => service.enroll("student-2", "group-test"))
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected?.status).toBe("rejected");
    if (rejected?.status === "rejected") {
      expect(rejected.reason).toMatchObject({
        message: "El grupo no tiene cupos disponibles.",
        statusCode: 409
      });
    }
    expect(enrollments.findActiveByGroupId("group-test")).toHaveLength(1);
  });

  it("preserves withdrawal periods when an enrollment is reactivated", () => {
    users.save(makeUser("student-user-history", "history@example.test", "student.history", "ESTUDIANTE"));
    students.save(makeStudent("student-history", "student-user-history", "DOC-HISTORY"));
    enrollments.save({
      id: "enrollment-history",
      studentId: "student-history",
      groupId: "group-test",
      status: "ACTIVA",
      enrolledAt: "2026-09-01T10:00:00.000Z"
    });
    enrollments.save({
      id: "enrollment-history",
      studentId: "student-history",
      groupId: "group-test",
      status: "ACTIVA",
      enrolledAt: "2026-09-01T10:00:00.000Z"
    });
    const timestamps = [
      "2026-10-15T12:00:00.000Z",
      "2026-11-01T12:00:00.000Z"
    ];
    const periodRepository = new EnrollmentRepository(database, () => timestamps.shift() ?? "");

    expect(periodRepository.withdraw("enrollment-history").withdrawnAt)
      .toBe("2026-10-15T12:00:00.000Z");
    const reactivated = periodRepository.assignGroupWithCapacity("student-history", "group-test");
    expect(reactivated).toMatchObject({
      id: "enrollment-history",
      status: "ACTIVA",
      enrolledAt: "2026-11-01T12:00:00.000Z",
      withdrawnAt: null
    });
    expect(
      database
        .prepare<[], { enrolled_at: string; withdrawn_at: string | null }>(
          "SELECT enrolled_at, withdrawn_at FROM enrollment_periods " +
            "WHERE enrollment_id = 'enrollment-history' ORDER BY enrolled_at"
        )
        .all()
    ).toEqual([
      { enrolled_at: "2026-09-01T10:00:00.000Z", withdrawn_at: "2026-10-15T12:00:00.000Z" },
      { enrolled_at: "2026-11-01T12:00:00.000Z", withdrawn_at: null }
    ]);
  });

  it("requires a guardian and consent before registering a minor", async () => {
    const studentService = createStudentService(async () => ({
      emailId: "mail-test",
      status: "SENT"
    }));

    await expect(
      studentService.registerNewStudent(makeRegistration({ birthDate: "2010-05-04" }))
    ).rejects.toBeInstanceOf(StudentRegistrationError);
    expect(users.findByIdentifier("new-student@example.test")).toBeUndefined();
    expect(students.findByDocumentId("NEW-DOC-1")).toBeUndefined();
  });

  it("keeps the registration when email fails and retries the pending message", async () => {
    let deliveryAttempts = 0;
    const provider = {
      send: vi.fn(async () => {
        deliveryAttempts += 1;
        if (deliveryAttempts === 1) throw new Error("transport failure");
      })
    };
    const scheduler = { schedule: vi.fn() };
    const notificationService = new NotificationService(
      outbox,
      provider,
      queue,
      scheduler,
      () => "mail-test",
      () => "2026-01-01T12:00:00.000Z",
      vi.fn()
    );
    const studentService = createStudentService(notificationService, "new-user", "new-student");

    const result = await studentService.registerNewStudent(
      makeRegistration({ birthDate: "2010-05-04", guardianName: "Acudiente de prueba" })
    );

    expect(result).toMatchObject({
      studentId: "new-student",
      enrollmentId: expect.any(String),
      notificationStatus: "PENDING"
    });
    expect(users.findByIdentifier("new-student@example.test")?.mustChangePassword).toBe(true);
    expect(students.findByDocumentId("NEW-DOC-1")?.guardianName).toBe("Acudiente de prueba");
    expect(enrollments.findById(result.enrollmentId)?.status).toBe("ACTIVA");
    expect(outbox.findById("mail-test")).toMatchObject({
      status: "PENDING",
      attempts: 1,
      body: expect.stringContaining("TemporaryLucy2026!")
    });
    expect(queue.pendingCount).toBe(1);
    expect(scheduler.schedule).toHaveBeenCalledOnce();

    const worker = new NotificationRetryWorker(queue, outbox, provider);
    await expect(worker.processPending()).resolves.toBe(1);
    expect(outbox.findById("mail-test")).toMatchObject({ status: "SENT", attempts: 2 });
    expect(queue.pendingCount).toBe(0);
  });

  it("exposes registration and the development outbox only to administrators", async () => {
    users.save(makeUser("admin-user", "admin@example.test", "admin.test", "ADMINISTRATIVO"));
    const hasher = { hash: async (value: string) => `hash:${value}`, verify: async () => true };
    const tokenProvider = new JwtTokenProvider("integration-secret-at-least-32-characters");
    const auditService = new AuditService(new AuditEventQueue(), { schedule: () => undefined });
    const notificationService = new NotificationService(
      outbox,
      { send: async () => undefined },
      queue,
      { schedule: () => undefined },
      () => "integration-mail"
    );
    const studentService = createStudentService(notificationService, "route-user", "route-student");
    const app = createApp(
      database,
      new AuthService(users, hasher, tokenProvider, 5),
      tokenProvider,
      auditService,
      new AuditQueryService(new AuditLogRepository(database)),
      {
        studentService,
        enrollmentService: new EnrollmentService(enrollments),
        outbox,
        groups: new GroupRepository(database)
      },
      { NODE_ENV: "development" }
    );
    const adminToken = tokenProvider.issue({
      id: "admin-user",
      role: "ADMINISTRATIVO",
      mustChangePassword: false
    });
    const educatorToken = tokenProvider.issue({
      id: "educator-user",
      role: "EDUCADOR",
      mustChangePassword: false
    });

    expect((await request(app).get("/dev/outbox")).status).toBe(401);
    expect(
      (await request(app).get("/dev/outbox").set("Authorization", `Bearer ${educatorToken}`)).status
    ).toBe(403);
    const groups = await request(app)
      .get("/api/groups")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(groups.status).toBe(200);
    expect(groups.body.items[0]).toMatchObject({
      id: "group-test",
      availableSeats: 1
    });

    const registration = await request(app)
      .post("/api/students")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(makeRegistration());
    expect(registration.status).toBe(201);
    expect(registration.body.notificationStatus).toBe("SENT");
    const mailbox = await request(app)
      .get("/dev/outbox")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(mailbox.status).toBe(200);
    expect(mailbox.body.items[0].body).toContain("TemporaryLucy2026!");

    const productionApp = createApp(
      database,
      new AuthService(users, hasher, tokenProvider, 5),
      tokenProvider,
      auditService,
      new AuditQueryService(new AuditLogRepository(database)),
      {
        studentService,
        enrollmentService: new EnrollmentService(enrollments),
        outbox,
        groups: new GroupRepository(database)
      },
      { NODE_ENV: "production" }
    );
    expect(
      (await request(productionApp).get("/dev/outbox").set("Authorization", `Bearer ${adminToken}`))
        .status
    ).toBe(404);
  });

  function createStudentService(
    notifications: StudentCredentialNotifier,
    userId = "new-user",
    studentId = "new-student"
  ): StudentService {
    const ids = [userId, studentId];
    return new StudentService(
      new SqliteStudentRegistrationStore(database),
      { hash: async (password) => `hash:${password}`, verify: async () => true },
      notifications,
      () => new Date("2026-01-01T12:00:00.000Z"),
      () => ids.shift() ?? "unexpected-id",
      () => "TemporaryLucy2026!"
    );
  }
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
    passwordHash: "hash",
    role,
    mustChangePassword: false,
    failedAttempts: 0,
    locked: false,
    createdAt: "2026-01-01T00:00:00.000Z"
  };
}

function makeStudent(id: string, userId: string, documentId: string): StudentEntity {
  return {
    id,
    userId,
    documentId,
    fullName: "Estudiante de prueba",
    birthDate: "2000-05-04",
    phone: "3005551234",
    email: `${id}@example.test`,
    address: "Calle de prueba 1",
    neighborhood: "Centro",
    cityOfOrigin: "Pereira",
    gender: "No especifica",
    guardianName: null,
    privacyConsentAt: "2026-01-01T00:00:00.000Z"
  };
}

function makeGroup(capacity: number): GroupEntity {
  return {
    id: "group-test",
    programId: "program-test",
    educatorId: "educator-test",
    name: "Grupo de prueba",
    classroom: "Aula 1",
    scheduleDays: ["MONDAY"],
    scheduleStart: "09:00",
    scheduleEnd: "10:00",
    capacity,
    version: 1,
    active: true
  };
}

function makeRegistration(overrides: Partial<Parameters<StudentService["registerNewStudent"]>[0]> = {}) {
  return {
    groupId: "group-test",
    documentId: "NEW-DOC-1",
    fullName: "Estudiante Nueva",
    birthDate: "2000-05-04",
    phone: "3005551234",
    email: "new-student@example.test",
    address: "Calle nueva 5",
    neighborhood: "Centro",
    cityOfOrigin: "Pereira",
    gender: "No especifica",
    privacyConsent: true,
    ...overrides
  };
}
