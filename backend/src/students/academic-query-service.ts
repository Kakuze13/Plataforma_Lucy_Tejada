import { z } from "zod";
import type { AcademicEnrollmentRecord } from "../repositories/entities-repositories.js";
import {
  AcademicQueryRepository,
  StudentRepository
} from "../repositories/entities-repositories.js";
import { StudentProfileError } from "./student-profile-errors.js";

const contactSchema = z.object({
  phone: z.string().trim().min(7).max(30),
  email: z.email().trim().toLowerCase().max(254),
  address: z.string().trim().min(3).max(200),
  neighborhood: z.string().trim().min(2).max(100)
});

export interface StudentContactInput {
  phone: string;
  email: string;
  address: string;
  neighborhood: string;
}

export interface StudentAcademicProgress {
  student: {
    id: string;
    fullName: string;
    documentId: string;
    birthDate: string;
    phone: string;
    email: string;
    address: string;
    neighborhood: string;
    cityOfOrigin: string;
    guardianName: string | null;
  };
  enrollments: AcademicEnrollmentRecord[];
}

export class AcademicQueryService {
  constructor(
    private readonly students: StudentRepository,
    private readonly academicQueries: AcademicQueryRepository
  ) {}

  getConsolidatedProgress(studentUserId: string): StudentAcademicProgress {
    const student = this.students.findByUserId(studentUserId);
    if (student === undefined) {
      throw new StudentProfileError("No se encontró el perfil académico de esta cuenta.", 404);
    }

    return {
      student: {
        id: student.id,
        fullName: student.fullName,
        documentId: student.documentId,
        birthDate: student.birthDate,
        phone: student.phone,
        email: student.email,
        address: student.address,
        neighborhood: student.neighborhood,
        cityOfOrigin: student.cityOfOrigin,
        guardianName: student.guardianName
      },
      enrollments: this.academicQueries.findConsolidatedProgress(studentUserId)
    };
  }

  updateContactInfo(studentUserId: string, input: StudentContactInput): StudentAcademicProgress["student"] {
    const parsed = contactSchema.safeParse(input);
    if (!parsed.success) {
      throw new StudentProfileError("Revisa el teléfono, correo y dirección ingresados.", 400);
    }
    const updated = this.students.updateContact(studentUserId, parsed.data);
    if (updated === undefined) {
      throw new StudentProfileError("No se encontró el perfil académico de esta cuenta.", 404);
    }
    return {
      id: updated.id,
      fullName: updated.fullName,
      documentId: updated.documentId,
      birthDate: updated.birthDate,
      phone: updated.phone,
      email: updated.email,
      address: updated.address,
      neighborhood: updated.neighborhood,
      cityOfOrigin: updated.cityOfOrigin,
      guardianName: updated.guardianName
    };
  }
}
