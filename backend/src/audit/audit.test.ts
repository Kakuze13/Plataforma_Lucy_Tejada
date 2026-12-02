import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import type Database from "better-sqlite3";
import type { AuditLogEntity } from "../database/entities.js";
import { ConnectionPoolConfig, createDatabase } from "../database/connection-pool-config.js";
import { AuditEventQueue } from "./audit-event-queue.js";
import { AuditMiddleware } from "./audit-middleware.js";
import { AuditService } from "./audit-service.js";
import { AuditWorker, type AuditBatchRepository } from "./audit-worker.js";
import { AuditLogRepository, UserRepository } from "../repositories/entities-repositories.js";

const fixedTimestamp = "2026-12-01T12:00:00.000Z";

function createEvent(id = "audit-1"): AuditLogEntity {
  return {
    id,
    userId: "user-1",
    eventType: "LOGIN_SUCCESS",
    entity: "users",
    entityId: "user-1",
    ip: "127.0.0.1",
    timestamp: fixedTimestamp,
    details: JSON.stringify({ successful: true })
  };
}

describe("audit event queue and worker", () => {
  let database: Database.Database | undefined;

  afterEach(() => {
    database?.close();
    database = undefined;
  });

  it("enqueues login results without waiting for persistence", () => {
    const queue = new AuditEventQueue();
    const schedule = vi.fn();
    const service = new AuditService(
      queue,
      { schedule },
      () => "audit-login",
      () => fixedTimestamp
    );

    service.logLogin("user-1", false, "127.0.0.1");

    expect(schedule).toHaveBeenCalledOnce();
    expect(queue.pendingCount).toBe(1);
    expect(queue.peekBatch()[0]).toMatchObject({
      userId: "user-1",
      eventType: "LOGIN_FAILED",
      ip: "127.0.0.1",
      timestamp: fixedTimestamp
    });
  });

  it("retains events after a database failure and removes them after a successful retry", async () => {
    database = createDatabase(new ConnectionPoolConfig(":memory:", 5_000));
    new UserRepository(database).save({
      id: "user-1",
      email: "audit.user@example.test",
      username: "audit.user",
      passwordHash: null,
      role: "ADMINISTRATIVO",
      mustChangePassword: true,
      failedAttempts: 0,
      locked: false,
      createdAt: fixedTimestamp
    });
    const queue = new AuditEventQueue();
    queue.enqueue(createEvent());
    let shouldFail = true;
    const persistentRepository = new AuditLogRepository(database);
    const repository: AuditBatchRepository = {
      saveMany(events) {
        if (shouldFail) {
          throw new Error("temporary database failure");
        }
        persistentRepository.saveMany(events);
      }
    };
    const logError = vi.fn();
    const worker = new AuditWorker(queue, repository, 1_000, logError);

    expect(await worker.processPending()).toBe(0);
    expect(queue.pendingCount).toBe(1);
    expect(logError).toHaveBeenCalledOnce();

    shouldFail = false;
    expect(await worker.processPending()).toBe(1);
    expect(queue.pendingCount).toBe(0);
    expect(persistentRepository.findById("audit-1")).toMatchObject({
      userId: "user-1",
      eventType: "LOGIN_SUCCESS",
      ip: "127.0.0.1",
      timestamp: fixedTimestamp
    });
  });

  it("audits successful data changes after the response completes without capturing request bodies", async () => {
    const queue = new AuditEventQueue();
    const service = new AuditService(queue, { schedule: () => undefined }, () => "audit-change", () => fixedTimestamp);
    const app = express();
    app.use(express.json());
    app.use(new AuditMiddleware(service).handle);
    app.post("/students", (_request, response) => response.status(201).json({ status: "created" }));

    const response = await request(app)
      .post("/students")
      .send({ password: "must-not-be-recorded", fullName: "Demo Student" });

    expect(response.status).toBe(201);
    expect(queue.peekBatch()[0]).toMatchObject({
      eventType: "DATA_CHANGE",
      entity: "api_request",
      details: JSON.stringify({ method: "POST", statusCode: 201 })
    });
    expect(queue.peekBatch()[0].details).not.toContain("must-not-be-recorded");
  });
});
