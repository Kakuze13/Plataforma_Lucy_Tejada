export interface EmailMessage {
  to: string;
  subject: string;
  body: string;
}

export interface MailSender {
  send(message: EmailMessage): Promise<void>;
}

export interface SmtpTransport {
  sendMail(message: EmailMessage): Promise<void>;
}

export class ConsoleMailSender implements MailSender {
  constructor(private readonly writeLog: (message: string) => void = (message) => console.log(message)) {}

  async send(message: EmailMessage): Promise<void> {
    this.writeLog(
      JSON.stringify({
        proveedor: "simulado",
        asunto: message.subject,
        contenido: "[contenido y destinatario omitidos por seguridad]"
      })
    );
  }
}

export class SmtpMailSender implements MailSender {
  constructor(private readonly transport: SmtpTransport) {}

  send(message: EmailMessage): Promise<void> {
    return this.transport.sendMail(message);
  }
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<void>;
}

export class EmailProviderAdapter implements EmailProvider {
  constructor(private readonly sender: MailSender) {}

  send(message: EmailMessage): Promise<void> {
    return this.sender.send(message);
  }
}
