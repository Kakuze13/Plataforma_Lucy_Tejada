import type { EnrollmentEntity } from "../database/entities.js";

export interface EnrollmentRepositoryPort {
  assignGroupWithCapacity(studentId: string, groupId: string): EnrollmentEntity;
  withdraw(enrollmentId: string): EnrollmentEntity;
}

export class EnrollmentService {
  constructor(private readonly enrollments: EnrollmentRepositoryPort) {}

  enroll(studentId: string, groupId: string): EnrollmentEntity {
    return this.enrollments.assignGroupWithCapacity(studentId, groupId);
  }

  assignGroupWithCapacity(studentId: string, groupId: string): EnrollmentEntity {
    return this.enrollments.assignGroupWithCapacity(studentId, groupId);
  }

  withdraw(enrollmentId: string): EnrollmentEntity {
    return this.enrollments.withdraw(enrollmentId);
  }
}
