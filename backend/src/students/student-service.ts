import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import type { EnrollmentEntity, StudentEntity, UserEntity } from "../database/entities.js";
import { StudentRegistrationError } from "../enrollment/enrollment-errors.js";
import type { StudentRegistrationStore } from "../enrollment/student-registration-store.js";
import type { PasswordHasher } from "../auth/password-hasher.js";
import type { NotificationDeliveryResult } from "../notifications/notification-service.js";

export const studentRegistrationSchema = z.object({
  groupId: z.string().trim().min(1).max(100),
  documentId: z.string().trim().min(4).max(32),
  fullName: z.string().trim().min(3).max(150),
  birthDate: z.iso.date(),
  phone: z.string().trim().min(7).max(30),
  email: z.email().trim().toLowerCase().max(254),
  address: z.string().trim().min(3).max(200),
  neighborhood: z.string().trim().min(2).max(100),
  cityOfOrigin: z.string().trim().min(2).max(100),
  gender: z.string().trim().min(1).max(50),
  guardianName: z.string().trim().min(3).max(150).optional(),
  privacyConsent: z.boolean()
});

export interface StudentRegistrationInput {
  groupId: string;
  documentId: string;
  fullName: string;
  birthDate: string;
  phone: string;
  email: string;
  address: string;
  neighborhood: string;
  cityOfOrigin: string;
  gender: string;
  guardianName?: string;
  privacyConsent: boolean;
}

export interface StudentCredentialNotifier {
  sendTemporaryCredentials(
    recipient: string,
    username: string,
    temporaryPassword: string
  ): Promise<NotificationDeliveryResult>;
}

export interface StudentRegistrationResult {
  studentId: string;
  enrollmentId: string;
  notificationStatus: "SENT" | "PENDING";
}

export class StudentService {
  constructor(
    private readonly registrationStore: StudentRegistrationStore,
    private readonly passwordHasher: PasswordHasher,
    private readonly notifications: StudentCredentialNotifier,
    private readonly now: () => Date = () => new Date(),
    private readonly createId: () => string = randomUUID,
    private readonly createTemporaryPassword: () => string = () =>
      `L${randomBytes(24).toString("base64url")}7!`
  ) {}

  async registerNewStudent(input: StudentRegistrationInput): Promise<StudentRegistrationResult> {
    const parsed = studentRegistrationSchema.safeParse(input);
    if (!parsed.success) {
      throw new StudentRegistrationError("Revisa los datos obligatorios de la matrícula.");
    }

    const currentDate = this.now();
    const age = this.calculateAge(parsed.data.birthDate, currentDate);
    if (age < 0) {
      throw new StudentRegistrationError("La fecha de nacimiento no puede ser futura.");
    }
    if (!parsed.data.privacyConsent) {
      throw new StudentRegistrationError("Se requiere la autorización para el tratamiento de datos personales.");
    }
    if (age < 18 && parsed.data.guardianName === undefined) {
      throw new StudentRegistrationError("Para menores de edad, registra el nombre del acudiente que autoriza la matrícula.");
    }

    const userId = this.createId();
    const studentId = this.createId();
    const temporaryPassword = this.createTemporaryPassword();
    const username = `estudiante.${userId.slice(0, 8)}`;
    const passwordHash = await this.passwordHasher.hash(temporaryPassword);
    const createdAt = currentDate.toISOString();

    const user: UserEntity = {
      id: userId,
      email: parsed.data.email,
      username,
      passwordHash,
      role: "ESTUDIANTE",
      mustChangePassword: true,
      failedAttempts: 0,
      locked: false,
      createdAt
    };
    const student: StudentEntity = {
      id: studentId,
      userId,
      documentId: parsed.data.documentId,
      fullName: parsed.data.fullName,
      birthDate: parsed.data.birthDate,
      phone: parsed.data.phone,
      email: parsed.data.email,
      address: parsed.data.address,
      neighborhood: parsed.data.neighborhood,
      cityOfOrigin: parsed.data.cityOfOrigin,
      gender: parsed.data.gender,
      guardianName: parsed.data.guardianName ?? null,
      privacyConsentAt: createdAt
    };

    const enrollment: EnrollmentEntity = this.registrationStore.registerWithEnrollment(
      user,
      student,
      parsed.data.groupId
    );
    const notification = await this.notifications.sendTemporaryCredentials(
      student.email,
      user.username,
      temporaryPassword
    );

    return {
      studentId,
      enrollmentId: enrollment.id,
      notificationStatus: notification.status
    };
  }

  private calculateAge(birthDate: string, currentDate: Date): number {
    const [year, month, day] = birthDate.split("-").map(Number);
    let age = currentDate.getUTCFullYear() - year;
    const currentMonth = currentDate.getUTCMonth() + 1;
    if (currentMonth < month || (currentMonth === month && currentDate.getUTCDate() < day)) {
      age -= 1;
    }
    return age;
  }
}
