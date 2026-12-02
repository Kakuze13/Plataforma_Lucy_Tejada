import type { AuditLogEntity } from "../database/entities.js";
import type { AuditEventQueue } from "./audit-event-queue.js";

export interface AuditBatchRepository {
  saveMany(events: readonly AuditLogEntity[]): void;
}

export interface AuditEventScheduler {
  schedule(): void;
}

export class AuditWorker implements AuditEventScheduler {
  private interval: NodeJS.Timeout | undefined;
  private processing = false;
  private scheduled = false;

  constructor(
    private readonly queue: AuditEventQueue,
    private readonly repository: AuditBatchRepository,
    private readonly retryIntervalMs = 1_000,
    private readonly logError: (message: string, error: unknown) => void = (message, error) => {
      const errorMessage = error instanceof Error ? error.message : "Error desconocido.";
      console.error(message, errorMessage);
    }
  ) {
    if (!Number.isSafeInteger(retryIntervalMs) || retryIntervalMs < 100) {
      throw new RangeError("El intervalo de reintento de auditoría debe ser de al menos 100 ms.");
    }
  }

  start(): void {
    if (this.interval !== undefined) {
      return;
    }
    this.interval = setInterval(() => {
      void this.processPending();
    }, this.retryIntervalMs);
    this.schedule();
  }

  stop(): void {
    if (this.interval !== undefined) {
      clearInterval(this.interval);
      this.interval = undefined;
    }
  }

  schedule(): void {
    if (this.scheduled) {
      return;
    }
    this.scheduled = true;
    setImmediate(() => {
      this.scheduled = false;
      void this.processPending();
    });
  }

  async processPending(): Promise<number> {
    if (this.processing) {
      return 0;
    }
    const batch = this.queue.peekBatch();
    if (batch.length === 0) {
      return 0;
    }

    this.processing = true;
    try {
      this.repository.saveMany(batch);
      this.queue.acknowledge(batch.map((event) => event.id));
      return batch.length;
    } catch (error) {
      this.logError("No fue posible guardar los eventos de auditoría; se reintentará.", error);
      return 0;
    } finally {
      this.processing = false;
    }
  }
}
