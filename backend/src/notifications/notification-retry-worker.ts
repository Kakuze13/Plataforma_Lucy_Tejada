import type { EmailProvider } from "./email-provider-adapter.js";
import type { OutboxEmailEntity } from "../database/entities.js";
import type { NotificationRetryQueue } from "./notification-retry-queue.js";
import type { NotificationRetryScheduler, OutboxStore } from "./notification-service.js";

export class NotificationRetryWorker implements NotificationRetryScheduler {
  private interval: NodeJS.Timeout | undefined;
  private scheduled = false;
  private processing = false;

  constructor(
    private readonly queue: NotificationRetryQueue,
    private readonly outbox: OutboxStore,
    private readonly emailProvider: EmailProvider,
    private readonly retryIntervalMs = 1_000,
    private readonly logFailure: (message: string) => void = (message) => console.error(message)
  ) {
    if (!Number.isSafeInteger(retryIntervalMs) || retryIntervalMs < 100) {
      throw new RangeError("El intervalo de reintento de correo debe ser de al menos 100 ms.");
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
    this.processing = true;
    let delivered = 0;
    try {
      for (const id of this.queue.peekBatch()) {
        let email: OutboxEmailEntity | undefined;
        try {
          email = this.outbox.findById(id);
        } catch {
          this.logFailure("No fue posible consultar el buzón; el mensaje permanece en la cola.");
          continue;
        }
        if (email === undefined) {
          this.logFailure("No se encontró un mensaje pendiente del buzón; seguirá en la cola.");
          continue;
        }

        try {
          await this.emailProvider.send({ to: email.to, subject: email.subject, body: email.body });
          this.outbox.save({ ...email, status: "SENT", attempts: email.attempts + 1 });
          this.queue.acknowledge([id]);
          delivered += 1;
        } catch {
          try {
            this.outbox.save({ ...email, status: "PENDING", attempts: email.attempts + 1 });
          } catch {
            this.logFailure("No fue posible actualizar el buzón; el mensaje permanece en la cola.");
          }
          this.logFailure("Falló el reintento de correo; el mensaje permanece en la cola.");
        }
      }
      return delivered;
    } finally {
      this.processing = false;
    }
  }
}
