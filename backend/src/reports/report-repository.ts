import Database from "better-sqlite3";
import { ReportError } from "./report-errors.js";

export interface ReportFilters {
  programId?: string;
  groupId?: string;
  neighborhood?: string;
  cityOfOrigin?: string;
  gender?: string;
}

export interface StudentReportRecord {
  studentId: string;
  fullName: string;
  documentId: string;
  email: string;
  phone: string;
  neighborhood: string;
  cityOfOrigin: string;
  gender: string;
  programName: string;
  groupName: string;
  enrollmentStatus: "ACTIVA" | "RETIRADA";
  enrolledAt: string;
}

export interface ReportPage {
  items: StudentReportRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ReportCatalog {
  programs: Array<{ id: string; name: string }>;
  groups: Array<{ id: string; name: string; programId: string; programName: string }>;
  neighborhoods: string[];
  cities: string[];
  genders: string[];
}

interface ReportRow extends Record<string, unknown> {
  student_id: string;
  full_name: string;
  document_id: string;
  email: string;
  phone: string;
  neighborhood: string;
  city_of_origin: string;
  gender: string;
  program_name: string;
  group_name: string;
  enrollment_status: "ACTIVA" | "RETIRADA";
  enrolled_at: string;
}

const reportSelect =
  "SELECT students.id AS student_id, students.full_name, students.document_id, " +
  "students.email, students.phone, students.neighborhood, students.city_of_origin, " +
  "students.gender, programs.name AS program_name, groups.name AS group_name, " +
  "enrollments.status AS enrollment_status, enrollments.enrolled_at " +
  "FROM students JOIN enrollments ON enrollments.student_id = students.id " +
  "JOIN groups ON groups.id = enrollments.group_id " +
  "JOIN programs ON programs.id = groups.program_id";

export class ReportRepository {
  constructor(private readonly database: Database.Database) {}

  findCatalog(programId?: string): ReportCatalog {
    const programs = this.database
      .prepare<[], { id: string; name: string }>(
        "SELECT id, name FROM programs WHERE active = 1 ORDER BY name"
      )
      .all();
    const groups = programId === undefined
      ? this.database
        .prepare<[], { id: string; name: string; program_id: string; program_name: string }>(
          "SELECT groups.id, groups.name, groups.program_id, programs.name AS program_name " +
            "FROM groups JOIN programs ON programs.id = groups.program_id " +
            "WHERE groups.active = 1 AND programs.active = 1 ORDER BY programs.name, groups.name"
        )
        .all()
      : this.database
        .prepare<[string], { id: string; name: string; program_id: string; program_name: string }>(
          "SELECT groups.id, groups.name, groups.program_id, programs.name AS program_name " +
            "FROM groups JOIN programs ON programs.id = groups.program_id " +
            "WHERE groups.active = 1 AND programs.active = 1 AND groups.program_id = ? " +
            "ORDER BY programs.name, groups.name"
        )
        .all(programId);
    const neighborhoods = this.database
      .prepare<[], { value: string }>(
        "SELECT DISTINCT neighborhood AS value FROM students WHERE TRIM(neighborhood) <> '' ORDER BY value"
      )
      .all()
      .map(({ value }) => value);
    const cities = this.database
      .prepare<[], { value: string }>(
        "SELECT DISTINCT city_of_origin AS value FROM students WHERE TRIM(city_of_origin) <> '' ORDER BY value"
      )
      .all()
      .map(({ value }) => value);
    const genders = this.database
      .prepare<[], { value: string }>(
        "SELECT DISTINCT gender AS value FROM students WHERE TRIM(gender) <> '' ORDER BY value"
      )
      .all()
      .map(({ value }) => value);

    return {
      programs,
      groups: groups.map((group) => ({
        id: group.id,
        name: group.name,
        programId: group.program_id,
        programName: group.program_name
      })),
      neighborhoods,
      cities,
      genders
    };
  }

  findFiltered(filters: ReportFilters, page: number, pageSize: number): ReportPage {
    this.validatePagination(page, pageSize);
    const { where, values } = this.buildWhere(filters);
    const total = this.database
      .prepare<unknown[], { total: number }>(
        `SELECT COUNT(*) AS total FROM students JOIN enrollments ` +
          `ON enrollments.student_id = students.id JOIN groups ON groups.id = enrollments.group_id ` +
          `JOIN programs ON programs.id = groups.program_id ${where}`
      )
      .get(...values)?.total ?? 0;
    const items = this.database
      .prepare<unknown[], ReportRow>(
        `${reportSelect} ${where} ORDER BY students.full_name, students.id, enrollments.enrolled_at DESC ` +
          "LIMIT ? OFFSET ?"
      )
      .all(...values, pageSize, (page - 1) * pageSize)
      .map(mapReportRow);
    return { items, total, page, pageSize };
  }

  findAllFiltered(filters: ReportFilters, maximumRows: number): StudentReportRecord[] {
    const { where, values } = this.buildWhere(filters);
    const total = this.database
      .prepare<unknown[], { total: number }>(
        `SELECT COUNT(*) AS total FROM students JOIN enrollments ` +
          `ON enrollments.student_id = students.id JOIN groups ON groups.id = enrollments.group_id ` +
          `JOIN programs ON programs.id = groups.program_id ${where}`
      )
      .get(...values)?.total ?? 0;
    if (total > maximumRows) {
      throw new ReportError(
        `El filtro devuelve ${total} registros; reduce el resultado a un máximo de ${maximumRows}.`,
        413
      );
    }
    return this.database
      .prepare<unknown[], ReportRow>(
        `${reportSelect} ${where} ORDER BY students.full_name, students.id, enrollments.enrolled_at DESC ` +
          "LIMIT ?"
      )
      .all(...values, maximumRows)
      .map(mapReportRow);
  }

  private buildWhere(filters: ReportFilters): { where: string; values: string[] } {
    const conditions: string[] = [];
    const values: string[] = [];
    if (filters.programId !== undefined) {
      conditions.push("programs.id = ?");
      values.push(filters.programId);
    }
    if (filters.groupId !== undefined) {
      conditions.push("groups.id = ?");
      values.push(filters.groupId);
    }
    if (filters.neighborhood !== undefined) {
      conditions.push("students.neighborhood = ?");
      values.push(filters.neighborhood);
    }
    if (filters.cityOfOrigin !== undefined) {
      conditions.push("students.city_of_origin = ?");
      values.push(filters.cityOfOrigin);
    }
    if (filters.gender !== undefined) {
      conditions.push("students.gender = ?");
      values.push(filters.gender);
    }
    return {
      where: conditions.length === 0 ? "" : `WHERE ${conditions.join(" AND ")}`,
      values
    };
  }

  private validatePagination(page: number, pageSize: number): void {
    if (!Number.isSafeInteger(page) || page < 1) {
      throw new RangeError("El número de página debe ser un entero positivo.");
    }
    if (!Number.isSafeInteger(pageSize) || pageSize !== 20) {
      throw new RangeError("El tamaño de página del reporte es fijo y debe ser 20.");
    }
  }
}

function mapReportRow(row: ReportRow): StudentReportRecord {
  return {
    studentId: row.student_id,
    fullName: row.full_name,
    documentId: row.document_id,
    email: row.email,
    phone: row.phone,
    neighborhood: row.neighborhood,
    cityOfOrigin: row.city_of_origin,
    gender: row.gender,
    programName: row.program_name,
    groupName: row.group_name,
    enrollmentStatus: row.enrollment_status,
    enrolledAt: row.enrolled_at
  };
}
