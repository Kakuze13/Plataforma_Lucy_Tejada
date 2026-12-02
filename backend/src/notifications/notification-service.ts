import { randomUUID } from "node:crypto";
import type { OutboxEmailEntity } from "../database/entities.js";
import type { EmailMessage, EmailProvider } from "./email-provider-adapter.js";
import type { NotificationRetryQueue } from "./notification-retry-queue.js";

export interface OutboxStore {
  findById(id: string): OutboxEmailEntity | undefined;
  save(email: OutboxEmailEntity): OutboxEmailEntity;
}

export interface NotificationRetryScheduler {
  schedule(): void;
}

export interface NotificationDeliveryResult {
  emailId: string;
  status: "SENT" | "PENDING";
}

export class NotificationService {
  constructor(
    private readonly outbox: OutboxStore,
    private readonly emailProvider: EmailProvider,
    private readonly retryQueue: NotificationRetryQueue,
    private readonly retryScheduler: NotificationRetryScheduler,
    private readonly createId: () => string = randomUUID,
    private readonly now: () => string = () => new Date().toISOString(),
    private readonly logFailure: (message: string) => void = (message) => console.error(message)
  ) {}

  async sendTemporaryCredentials(
    recipient: string,
    username: string,
    temporaryPassword: string
  ): Promise<NotificationDeliveryResult> {
    const message: EmailMessage = {
      to: recipient,
      subject: "Credenciales temporales del Centro Cultural Lucy Tejada",
      body: [
        "Tu matrícula fue registrada.",
        `Usuario: ${username}`,
        `Clave temporal: ${temporaryPassword}`,
        "En tu primer ingreso deberás crear una clave personal."
      ].join("\n")
    };
    const email: OutboxEmailEntity = {
      id: this.createId(),
      to: message.to,
      subject: message.subject,
      body: message.body,
      status: "PENDING",
      attempts: 0,
      createdAt: this.now()
    };
    this.outbox.save(email);

    try {
      await this.emailProvider.send(message);
      this.outbox.save({ ...email, status: "SENT", attempts: 1 });
      return { emailId: email.id, status: "SENT" };
    } catch {
      this.outbox.save({ ...email, attempts: 1 });
      this.retryQueue.enqueue(email.id);
      this.retryScheduler.schedule();
      this.logFailure("No fue posible enviar el correo de credenciales; quedó pendiente para reintento.");
      return { emailId: email.id, status: "PENDING" };
    }
  }
}
