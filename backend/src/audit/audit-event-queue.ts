import type { AuditLogEntity } from "../database/entities.js";

export interface AuditQueue {
  enqueue(event: AuditLogEntity): void;
}

export class AuditEventQueue implements AuditQueue {
  private readonly events: AuditLogEntity[] = [];

  get pendingCount(): number {
    return this.events.length;
  }

  enqueue(event: AuditLogEntity): void {
    this.events.push(event);
  }

  peekBatch(limit = 100): AuditLogEntity[] {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1_000) {
      throw new RangeError("El tamaño del lote de auditoría debe estar entre 1 y 1.000.");
    }
    return this.events.slice(0, limit);
  }

  acknowledge(eventIds: readonly string[]): void {
    const acknowledgedIds = new Set(eventIds);
    for (let index = this.events.length - 1; index >= 0; index -= 1) {
      if (acknowledgedIds.has(this.events[index].id)) {
        this.events.splice(index, 1);
      }
    }
  }
}
