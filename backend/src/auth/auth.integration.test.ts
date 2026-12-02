import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import express from "express";
import type Database from "better-sqlite3";
import { createApp } from "../app.js";
import { AuthService } from "./auth-service.js";
import { Argon2PasswordHasher } from "./password-hasher.js";
import { JwtTokenProvider } from "./jwt-token-provider.js";
import { ResourceAccessPolicy } from "./resource-access-policy.js";
import { ResourceAccessMiddleware } from "./resource-access-middleware.js";
import { JwtAuthMiddleware } from "./jwt-auth-middleware.js";
import { RoleAuthorizationMiddleware } from "./role-authorization-middleware.js";
import { AuditEventQueue } from "../audit/audit-event-queue.js";
import { AuditService } from "../audit/audit-service.js";
import { AuditQueryService } from "../audit/audit-query-service.js";
import { AuditLogRepository } from "../repositories/entities-repositories.js";
import { ConnectionPoolConfig, createDatabase } from "../database/connection-pool-config.js";
import { UserRepository } from "../repositories/entities-repositories.js";
import { seedDemoData } from "../scripts/seed.js";

const temporaryPassword = "TempLucy2026!";
const replacementPassword = "NuevaClaveSegura2026!";
const tokenSecret = "test-secret-for-jwt-signing-at-least-32-chars";

describe("authentication", () => {
  let database: Database.Database;
  let users: UserRepository;
  let tokenProvider: JwtTokenProvider;
  let auditQueue: AuditEventQueue;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    database = createDatabase(new ConnectionPoolConfig(":memory:", 5_000));
    users = new UserRepository(database);
    tokenProvider = new JwtTokenProvider(tokenSecret);
    auditQueue = new AuditEventQueue();
    const hasher = new Argon2PasswordHasher();
    users.save({
      id: "user-admin-test",
      email: "admin@example.test",
      username: "auth.admin.test",
      passwordHash: await hasher.hash(temporaryPassword),
      role: "ADMINISTRATIVO",
      mustChangePassword: true,
      failedAttempts: 0,
      locked: false,
      createdAt: "2026-08-15T12:00:00.000Z"
    });
    const authService = new AuthService(users, hasher, tokenProvider, 5);
    const auditService = new AuditService(auditQueue, { schedule: () => undefined });
    app = createApp(
      database,
      authService,
      tokenProvider,
      auditService,
      new AuditQueryService(new AuditLogRepository(database))
    );
  });

  afterEach(() => {
    database.close();
  });

  it("hashes passwords with Argon2id and requires the first password change", async () => {
    const login = await request(app)
      .post("/api/auth/login")
      .send({ identifier: "AUTH.ADMIN.TEST", password: temporaryPassword });

    expect(login.status).toBe(200);
    expect(login.body.user.mustChangePassword).toBe(true);
    expect(login.body.user.passwordHash).toBeUndefined();
    expect(login.body.accessToken).not.toContain(temporaryPassword);
    expect(users.findById("user-admin-test")?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(auditQueue.peekBatch().map((event) => event.eventType)).toEqual(["LOGIN_SUCCESS"]);

    const change = await request(app)
      .post("/api/auth/change-password")
      .set("Authorization", `Bearer ${login.body.accessToken as string}`)
      .send({ currentPassword: temporaryPassword, newPassword: replacementPassword });

    expect(change.status).toBe(200);
    expect(change.body.user.mustChangePassword).toBe(false);
    expect(tokenProvider.verify(change.body.accessToken as string).mustChangePassword).toBe(false);
    expect(auditQueue.peekBatch().map((event) => event.eventType)).toEqual([
      "LOGIN_SUCCESS",
      "PASSWORD_CHANGED"
    ]);

    const oldPasswordLogin = await request(app)
      .post("/api/auth/login")
      .send({ identifier: "admin@example.test", password: temporaryPassword });
    const newPasswordLogin = await request(app)
      .post("/api/auth/login")
      .send({ identifier: "admin@example.test", password: replacementPassword });
    expect(oldPasswordLogin.status).toBe(401);
    expect(newPasswordLogin.status).toBe(200);
  });

  it("locks the account after the configured number of failed attempts", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await request(app)
        .post("/api/auth/login")
        .send({ identifier: "auth.admin.test", password: "ClaveIncorrecta2026!" });
      expect(response.status).toBe(401);
    }

    const lockedUser = users.findById("user-admin-test");
    expect(lockedUser?.failedAttempts).toBe(5);
    expect(lockedUser?.locked).toBe(true);
    expect(auditQueue.peekBatch().map((event) => event.eventType)).toEqual([
      "LOGIN_FAILED",
      "LOGIN_FAILED",
      "LOGIN_FAILED",
      "LOGIN_FAILED",
      "LOGIN_FAILED"
    ]);

    const response = await request(app)
      .post("/api/auth/login")
      .send({ identifier: "auth.admin.test", password: temporaryPassword });
    expect(response.status).toBe(401);
    expect(users.findById("user-admin-test")?.failedAttempts).toBe(5);
  });

  it("creates a demo account with a hashed temporary password", async () => {
    await seedDemoData(database);
    const response = await request(app)
      .post("/api/auth/login")
      .send({ identifier: "admin.demo", password: "LucyAdminDemo2026!" });

    expect(response.status).toBe(200);
    expect(response.body.user.mustChangePassword).toBe(true);
    expect(users.findByIdentifier("admin.demo")?.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it("rejects weak replacement passwords and requests without valid credentials", async () => {
    const login = await request(app)
      .post("/api/auth/login")
      .send({ identifier: "auth.admin.test", password: temporaryPassword });
    const weakChange = await request(app)
      .post("/api/auth/change-password")
      .set("Authorization", `Bearer ${login.body.accessToken as string}`)
      .send({ currentPassword: temporaryPassword, newPassword: "weak" });
    const missingToken = await request(app)
      .post("/api/auth/change-password")
      .send({ currentPassword: temporaryPassword, newPassword: replacementPassword });
    const malformedLogin = await request(app)
      .post("/api/auth/login")
      .send({ identifier: "", password: "" });

    expect(weakChange.status).toBe(400);
    expect(weakChange.body.error).toContain("10 caracteres");
    expect(missingToken.status).toBe(401);
    expect(malformedLogin.status).toBe(400);
  });

  it("restricts filtered audit queries to administrative accounts", async () => {
    const auditRepository = new AuditLogRepository(database);
    auditRepository.save({
      id: "audit-login-failed",
      userId: "user-admin-test",
      eventType: "LOGIN_FAILED",
      entity: "users",
      entityId: "user-admin-test",
      ip: "127.0.0.1",
      timestamp: "2026-12-01T10:00:00.000Z",
      details: JSON.stringify({ successful: false })
    });
    auditRepository.save({
      id: "audit-login-success",
      userId: "user-admin-test",
      eventType: "LOGIN_SUCCESS",
      entity: "users",
      entityId: "user-admin-test",
      ip: "127.0.0.1",
      timestamp: "2026-12-01T11:00:00.000Z",
      details: JSON.stringify({ successful: true })
    });
    const administratorToken = tokenProvider.issue({
      id: "user-admin-test",
      role: "ADMINISTRATIVO",
      mustChangePassword: false
    });
    const educatorToken = tokenProvider.issue({
      id: "educator-user",
      role: "EDUCADOR",
      mustChangePassword: false
    });

    const results = await request(app)
      .get("/api/audit?eventType=LOGIN_FAILED&from=2026-12-01&to=2026-12-01")
      .set("Authorization", `Bearer ${administratorToken}`);
    const denied = await request(app)
      .get("/api/audit")
      .set("Authorization", `Bearer ${educatorToken}`);
    const invalidFilter = await request(app)
      .get("/api/audit?from=2026-12-02&to=2026-12-01")
      .set("Authorization", `Bearer ${administratorToken}`);

    expect(results.status).toBe(200);
    expect(results.body.total).toBe(1);
    expect(results.body.items[0].eventType).toBe("LOGIN_FAILED");
    expect(results.body.pageSize).toBe(20);
    expect(denied.status).toBe(403);
    expect(invalidFilter.status).toBe(400);
  });
});

describe("resource access policy", () => {
  const policy = new ResourceAccessPolicy();

  it("limits students and educators to their own resources while allowing administration", () => {
    const student = {
      userId: "student-user-1",
      role: "ESTUDIANTE" as const,
      mustChangePassword: false
    };
    const educator = {
      userId: "educator-user-1",
      role: "EDUCADOR" as const,
      mustChangePassword: false
    };
    const administrator = {
      userId: "admin-user",
      role: "ADMINISTRATIVO" as const,
      mustChangePassword: false
    };

    expect(policy.canAccessStudent(student, "student-user-1")).toBe(true);
    expect(policy.canAccessStudent(student, "student-user-2")).toBe(false);
    expect(policy.canAccessGroup(educator, "educator-user-1")).toBe(true);
    expect(policy.canAccessGroup(educator, "educator-user-2")).toBe(false);
    expect(policy.canAccessEnrollment(educator, "student-user-1", "educator-user-1")).toBe(true);
    expect(policy.canAccessEnrollment(administrator, "student-user-2", "educator-user-2")).toBe(true);
  });

  it("returns 403 when an educator requests a group assigned to someone else", async () => {
    const tokenProvider = new JwtTokenProvider(tokenSecret);
    const accessMiddleware = new ResourceAccessMiddleware(policy, {
      findAssignedEducatorUserId: (groupId) =>
        groupId === "group-owned" ? "educator-user-1" : "educator-user-2"
    });
    const api = express();
    api.get(
      "/groups/:groupId",
      new JwtAuthMiddleware(tokenProvider).handle,
      new RoleAuthorizationMiddleware().authorize("EDUCADOR"),
      accessMiddleware.authorizeGroup,
      (_request, response) => response.sendStatus(204)
    );
    const token = tokenProvider.issue({
      id: "educator-user-1",
      role: "EDUCADOR",
      mustChangePassword: false
    });

    const ownGroup = await request(api)
      .get("/groups/group-owned")
      .set("Authorization", `Bearer ${token}`);
    const otherGroup = await request(api)
      .get("/groups/group-owned-by-another")
      .set("Authorization", `Bearer ${token}`);

    expect(ownGroup.status).toBe(204);
    expect(otherGroup.status).toBe(403);
  });
});
