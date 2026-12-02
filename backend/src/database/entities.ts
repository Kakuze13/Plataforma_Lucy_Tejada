export type UserRole = "ESTUDIANTE" | "EDUCADOR" | "ADMINISTRATIVO";
export type EnrollmentStatus = "ACTIVA" | "RETIRADA";
export type AttendanceStatus = "PRESENTE" | "AUSENTE" | "EXCUSADO";
export type OutboxEmailStatus = "PENDING" | "SENT" | "FAILED";

export interface UserEntity {
  id: string;
  email: string;
  username: string;
  passwordHash: string | null;
  role: UserRole;
  mustChangePassword: boolean;
  failedAttempts: number;
  locked: boolean;
  createdAt: string;
}

export interface StudentEntity {
  id: string;
  userId: string;
  documentId: string;
  fullName: string;
  birthDate: string;
  phone: string;
  email: string;
  address: string;
  neighborhood: string;
  cityOfOrigin: string;
  gender: string;
  guardianName: string | null;
  privacyConsentAt: string | null;
}

export interface EducatorEntity {
  id: string;
  userId: string;
  fullName: string;
  documentId: string;
  phone: string;
  email: string;
}

export interface ProgramEntity {
  id: string;
  name: string;
  description: string;
  active: boolean;
}

export interface GroupEntity {
  id: string;
  programId: string;
  educatorId: string;
  name: string;
  classroom: string;
  scheduleDays: string[];
  scheduleStart: string;
  scheduleEnd: string;
  capacity: number;
  version: number;
  active: boolean;
}

export interface EnrollmentEntity {
  id: string;
  studentId: string;
  groupId: string;
  status: EnrollmentStatus;
  enrolledAt: string;
  withdrawnAt?: string | null;
}

export interface ClassSessionEntity {
  id: string;
  groupId: string;
  date: string;
}

export interface AttendanceRecordEntity {
  id: string;
  sessionId: string;
  enrollmentId: string;
  status: AttendanceStatus;
  updatedAt: string;
}

export interface IndicatorEntity {
  id: string;
  programId: string | null;
  name: string;
  description: string;
}

export interface EvaluationLevelEntity {
  id: string;
  name: string;
  order: number;
}

export interface EvaluationEntity {
  id: string;
  enrollmentId: string;
  indicatorId: string;
  levelId: string;
  comment: string;
  educatorId: string;
  createdAt: string;
}

export interface AuditLogEntity {
  id: string;
  userId: string | null;
  eventType: string;
  entity: string;
  entityId: string | null;
  ip: string | null;
  timestamp: string;
  details: string | null;
}

export interface OutboxEmailEntity {
  id: string;
  to: string;
  subject: string;
  body: string;
  status: OutboxEmailStatus;
  attempts: number;
  createdAt: string;
}
