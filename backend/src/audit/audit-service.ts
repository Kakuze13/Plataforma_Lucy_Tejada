import { randomUUID } from "node:crypto";
import type { AuditLogEntity } from "../database/entities.js";
import type { AuditQueue } from "./audit-event-queue.js";
import type { AuditEventScheduler } from "./audit-worker.js";

export interface AuditLogger {
  logLogin(userId: string | null, successful: boolean, ip: string | null): void;
  logDataChange(
    userId: string | null,
    eventType: string,
    entity: string,
    entityId: string | null,
    ip: string | null,
    details?: string
  ): void;
}

export class AuditService implements AuditLogger {
  constructor(
    private readonly queue: AuditQueue,
    private readonly scheduler: AuditEventScheduler,
    private readonly createId: () => string = randomUUID,
    private readonly now: () => string = () => new Date().toISOString()
  ) {}

  logLogin(userId: string | null, successful: boolean, ip: string | null): void {
    const event: AuditLogEntity = {
      id: this.createId(),
      userId,
      eventType: successful ? "LOGIN_SUCCESS" : "LOGIN_FAILED",
      entity: "users",
      entityId: userId,
      ip,
      timestamp: this.now(),
      details: JSON.stringify({ successful })
    };
    this.enqueue(event);
  }

  logDataChange(
    userId: string | null,
    eventType: string,
    entity: string,
    entityId: string | null,
    ip: string | null,
    details?: string
  ): void {
    const event: AuditLogEntity = {
      id: this.createId(),
      userId,
      eventType,
      entity,
      entityId,
      ip,
      timestamp: this.now(),
      details: details ?? null
    };
    this.enqueue(event);
  }

  private enqueue(event: AuditLogEntity): void {
    this.queue.enqueue(event);
    this.scheduler.schedule();
  }
}
