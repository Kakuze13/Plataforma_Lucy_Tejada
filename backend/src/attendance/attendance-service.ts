import { z } from "zod";
import type { AttendanceStatus, ClassSessionEntity } from "../database/entities.js";
import {
  AttendanceRecordRepository,
  ClassSessionRepository,
  EnrollmentRepository,
  GroupRepository
} from "../repositories/entities-repositories.js";
import { AttendanceError } from "./attendance-errors.js";

const classDateSchema = z.iso.date();
const attendanceStatuses = ["PRESENTE", "AUSENTE", "EXCUSADO"] as const;

export interface AttendanceException {
  enrollmentId: string;
  status: AttendanceStatus;
}

export class AttendanceService {
  constructor(
    private readonly groups: GroupRepository,
    private readonly enrollments: EnrollmentRepository,
    private readonly sessions: ClassSessionRepository,
    private readonly attendance: AttendanceRecordRepository,
    private readonly now: () => string = () => new Date().toISOString()
  ) {}

  listGroupsForEducator(userId: string) {
    return this.groups.findAssignedToEducator(userId);
  }

  listStudents(groupId: string) {
    this.requireGroup(groupId);
    return this.enrollments.findActiveRosterByGroupId(groupId).map((student) => ({
      ...student,
      attendancePercentage: this.attendance.calculatePercentage(student.enrollmentId)
    }));
  }

  listSessions(groupId: string): ClassSessionEntity[] {
    this.requireGroup(groupId);
    return this.sessions.findByGroupId(groupId);
  }

  createSession(groupId: string, date: string): ClassSessionEntity {
    const parsedDate = classDateSchema.safeParse(date);
    if (!parsedDate.success) {
      throw new AttendanceError("Indica una fecha válida para la sesión.", 400);
    }
    const group = this.requireGroup(groupId);
    if (!group.active) {
      throw new AttendanceError("El grupo no está activo.", 409);
    }
    return this.sessions.createForGroup(groupId, parsedDate.data);
  }

  getSessionAttendance(groupId: string, sessionId: string) {
    this.requireSession(groupId, sessionId);
    return this.withAttendancePercentage(this.attendance.findRosterForSession(sessionId));
  }

  saveBulkAttendance(
    groupId: string,
    sessionId: string,
    exceptions: readonly AttendanceException[]
  ) {
    this.requireSession(groupId, sessionId);
    const exceptionMap = new Map<string, AttendanceStatus>();
    for (const exception of exceptions) {
      if (exceptionMap.has(exception.enrollmentId)) {
        throw new AttendanceError("No repitas estudiantes en el registro de asistencia.", 400);
      }
      if (!attendanceStatuses.includes(exception.status)) {
        throw new AttendanceError("El estado de asistencia no es válido.", 400);
      }
      if (exception.status === "PRESENTE") {
        throw new AttendanceError("Envía únicamente las excepciones; el resto se marca presente.", 400);
      }
      exceptionMap.set(exception.enrollmentId, exception.status);
    }
    return this.withAttendancePercentage(
      this.attendance.saveBulkForSession(sessionId, exceptionMap, this.now())
    );
  }

  calculatePercentage(enrollmentId: string): number {
    const enrollment = this.enrollments.findById(enrollmentId);
    if (enrollment === undefined) {
      throw new AttendanceError("No se encontró la matrícula solicitada.", 404);
    }
    return this.attendance.calculatePercentage(enrollmentId);
  }

  generateGroupSummary(groupId: string, from: string, to: string) {
    const parsedFrom = classDateSchema.safeParse(from);
    const parsedTo = classDateSchema.safeParse(to);
    if (!parsedFrom.success || !parsedTo.success) {
      throw new AttendanceError("Indica un rango de fechas válido.", 400);
    }
    this.requireGroup(groupId);
    if (parsedFrom.data > parsedTo.data) {
      throw new AttendanceError("La fecha inicial debe ser anterior o igual a la fecha final.", 400);
    }
    return this.attendance.generateGroupSummary(groupId, parsedFrom.data, parsedTo.data);
  }

  private requireGroup(groupId: string) {
    const group = this.groups.findById(groupId);
    if (group === undefined) {
      throw new AttendanceError("No se encontró el grupo solicitado.", 404);
    }
    return group;
  }

  private requireSession(groupId: string, sessionId: string): ClassSessionEntity {
    const session = this.sessions.findById(sessionId);
    if (session === undefined || session.groupId !== groupId) {
      throw new AttendanceError("No se encontró la sesión para este grupo.", 404);
    }
    return session;
  }

  private withAttendancePercentage<T extends { enrollmentId: string }>(roster: T[]) {
    return roster.map((student) => ({
      ...student,
      attendancePercentage: this.attendance.calculatePercentage(student.enrollmentId)
    }));
  }
}
