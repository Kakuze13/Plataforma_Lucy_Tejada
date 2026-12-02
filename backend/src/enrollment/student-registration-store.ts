import type Database from "better-sqlite3";
import type { EnrollmentEntity, StudentEntity, UserEntity } from "../database/entities.js";
import { StudentRegistrationError } from "./enrollment-errors.js";
import {
  EnrollmentRepository,
  StudentRepository,
  UserRepository
} from "../repositories/entities-repositories.js";

export interface StudentRegistrationStore {
  registerWithEnrollment(
    user: UserEntity,
    student: StudentEntity,
    groupId: string
  ): EnrollmentEntity;
}

export class SqliteStudentRegistrationStore implements StudentRegistrationStore {
  private readonly users: UserRepository;
  private readonly students: StudentRepository;
  private readonly enrollments: EnrollmentRepository;

  constructor(private readonly database: Database.Database) {
    this.users = new UserRepository(database);
    this.students = new StudentRepository(database);
    this.enrollments = new EnrollmentRepository(database);
  }

  registerWithEnrollment(
    user: UserEntity,
    student: StudentEntity,
    groupId: string
  ): EnrollmentEntity {
    const transaction = this.database.transaction(() => {
      this.users.save(user);
      this.students.save(student);
      return this.enrollments.assignGroupWithCapacityWithinTransaction(student.id, groupId);
    });
    try {
      return transaction.immediate();
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "SQLITE_CONSTRAINT_UNIQUE"
      ) {
        throw new StudentRegistrationError("El correo o documento ya está registrado.", 409);
      }
      throw error;
    }
  }
}
