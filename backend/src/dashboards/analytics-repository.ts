import Database from "better-sqlite3";
import type {
  AttendanceMetrics,
  DashboardCatalog,
  DashboardFilters,
  EnrollmentMetrics
} from "./dashboard-types.js";

interface EnrollmentSummaryRow extends Record<string, unknown> {
  enrollment_count: number;
  student_count: number;
  program_count: number;
  group_count: number;
}

interface AttendanceSummaryRow extends Record<string, unknown> {
  session_count: number;
  present_count: number;
  absent_count: number;
  excused_count: number;
  attendance_rate: number;
}

interface EnrollmentProgramRow extends Record<string, unknown> {
  id: string;
  name: string;
  enrollment_count: number;
}

interface EnrollmentGroupRow extends Record<string, unknown> {
  id: string;
  name: string;
  program_name: string;
  enrollment_count: number;
}

interface GenderRow extends Record<string, unknown> {
  gender: string;
  student_count: number;
}

interface AttendanceProgramRow extends Record<string, unknown> {
  id: string;
  name: string;
  present_count: number;
  absent_count: number;
  attendance_rate: number;
}

interface AttendanceGroupRow extends AttendanceProgramRow {
  program_name: string;
}

type AttendanceEducatorRow = AttendanceProgramRow;

interface AttendanceMonthRow extends Record<string, unknown> {
  month: string;
  present_count: number;
  absent_count: number;
  attendance_rate: number;
}

interface DashboardFiltersSql {
  where: string;
  values: string[];
}

interface AttendanceSql {
  from: string;
  values: string[];
}

const activeEnrollmentFrom =
  "FROM enrollments " +
  "JOIN students ON students.id = enrollments.student_id " +
  "JOIN groups ON groups.id = enrollments.group_id " +
  "JOIN programs ON programs.id = groups.program_id";

export class AnalyticsRepository {
  constructor(private readonly database: Database.Database) {}

  findCatalog(): DashboardCatalog {
    const programs = this.database
      .prepare<[], { id: string; name: string }>(
        "SELECT id, name FROM programs WHERE active = 1 ORDER BY name"
      )
      .all();
    const groups = this.database
      .prepare<
        [],
        {
          id: string;
          name: string;
          program_id: string;
          program_name: string;
          educator_id: string;
          educator_name: string;
        }
      >(
        "SELECT groups.id, groups.name, groups.program_id, programs.name AS program_name, " +
          "educators.id AS educator_id, educators.full_name AS educator_name " +
          "FROM groups JOIN programs ON programs.id = groups.program_id " +
          "JOIN educators ON educators.id = groups.educator_id " +
          "WHERE groups.active = 1 AND programs.active = 1 ORDER BY programs.name, groups.name"
      )
      .all()
      .map((group) => ({
        id: group.id,
        name: group.name,
        programId: group.program_id,
        programName: group.program_name,
        educatorId: group.educator_id,
        educatorName: group.educator_name
      }));
    const educators = this.database
      .prepare<[], { id: string; name: string }>(
        "SELECT DISTINCT educators.id, educators.full_name AS name " +
          "FROM educators JOIN groups ON groups.educator_id = educators.id " +
          "JOIN programs ON programs.id = groups.program_id " +
          "WHERE groups.active = 1 AND programs.active = 1 ORDER BY educators.full_name"
      )
      .all();
    return { programs, groups, educators };
  }

  findEnrollmentMetrics(filters: DashboardFilters): EnrollmentMetrics {
    const filter = this.buildEnrollmentFilters(filters);
    const summary = this.database
      .prepare<unknown[], EnrollmentSummaryRow>(
        "SELECT COUNT(*) AS enrollment_count, COUNT(DISTINCT students.id) AS student_count, " +
          "COUNT(DISTINCT programs.id) AS program_count, COUNT(DISTINCT groups.id) AS group_count " +
          `${activeEnrollmentFrom} ${filter.where}`
      )
      .get(...filter.values);
    const byProgram = this.database
      .prepare<unknown[], EnrollmentProgramRow>(
        "SELECT programs.id, programs.name, COUNT(*) AS enrollment_count " +
          `${activeEnrollmentFrom} ${filter.where} ` +
          "GROUP BY programs.id ORDER BY programs.name"
      )
      .all(...filter.values)
      .map((row) => ({
        id: row.id,
        name: row.name,
        enrollmentCount: row.enrollment_count
      }));
    const byGroup = this.database
      .prepare<unknown[], EnrollmentGroupRow>(
        "SELECT groups.id, groups.name, programs.name AS program_name, " +
          "COUNT(*) AS enrollment_count " +
          `${activeEnrollmentFrom} ${filter.where} ` +
          "GROUP BY groups.id ORDER BY programs.name, groups.name"
      )
      .all(...filter.values)
      .map((row) => ({
        id: row.id,
        name: row.name,
        programName: row.program_name,
        enrollmentCount: row.enrollment_count
      }));
    const byGender = this.database
      .prepare<unknown[], GenderRow>(
        "SELECT students.gender, COUNT(DISTINCT students.id) AS student_count " +
          `${activeEnrollmentFrom} ${filter.where} ` +
          "GROUP BY students.gender ORDER BY students.gender"
      )
      .all(...filter.values)
      .map((row) => ({ gender: row.gender, studentCount: row.student_count }));

    return {
      summary: {
        enrollmentCount: summary?.enrollment_count ?? 0,
        studentCount: summary?.student_count ?? 0,
        programCount: summary?.program_count ?? 0,
        groupCount: summary?.group_count ?? 0
      },
      byProgram,
      byGroup,
      byGender
    };
  }

  findAttendanceMetrics(filters: DashboardFilters): AttendanceMetrics {
    const sql = this.buildAttendanceSql(filters, false);
    const selectCounts =
      "COUNT(DISTINCT class_sessions.id) AS session_count, " +
      "COALESCE(SUM(CASE WHEN attendance_records.status = 'PRESENTE' THEN 1 ELSE 0 END), 0) AS present_count, " +
      "COALESCE(SUM(CASE WHEN attendance_records.status = 'AUSENTE' THEN 1 ELSE 0 END), 0) AS absent_count, " +
      "COALESCE(SUM(CASE WHEN attendance_records.status = 'EXCUSADO' THEN 1 ELSE 0 END), 0) AS excused_count, " +
      attendanceRateExpression;
    const summary = this.database
      .prepare<unknown[], AttendanceSummaryRow>(`SELECT ${selectCounts} ${sql.from}`)
      .get(...sql.values);
    const byProgram = this.database
      .prepare<unknown[], AttendanceProgramRow>(
        `SELECT programs.id, programs.name, ${attendanceCountColumns} ${sql.from} ` +
          "GROUP BY programs.id ORDER BY programs.name"
      )
      .all(...sql.values)
      .map((row) => ({
        id: row.id,
        name: row.name,
        attendanceRate: row.attendance_rate,
        presentCount: row.present_count,
        absentCount: row.absent_count
      }));
    const byGroup = this.database
      .prepare<unknown[], AttendanceGroupRow>(
        `SELECT groups.id, groups.name, programs.name AS program_name, ${attendanceCountColumns} ` +
          `${sql.from} GROUP BY groups.id ORDER BY programs.name, groups.name`
      )
      .all(...sql.values)
      .map((row) => ({
        id: row.id,
        name: row.name,
        programName: row.program_name,
        attendanceRate: row.attendance_rate,
        presentCount: row.present_count,
        absentCount: row.absent_count
      }));
    const byEducator = this.database
      .prepare<unknown[], AttendanceEducatorRow>(
        `SELECT educators.id, educators.full_name AS name, ${attendanceCountColumns} ` +
          `${sql.from} GROUP BY educators.id ORDER BY educators.full_name`
      )
      .all(...sql.values)
      .map((row) => ({
        id: row.id,
        name: row.name,
        attendanceRate: row.attendance_rate,
        presentCount: row.present_count,
        absentCount: row.absent_count
      }));

    const monthlySql = this.buildAttendanceSql(filters, true);
    const byMonth = this.database
      .prepare<unknown[], AttendanceMonthRow>(
        `SELECT substr(class_sessions.date, 1, 7) AS month, ${attendanceCountColumns} ` +
          `${monthlySql.from} GROUP BY month ORDER BY month`
      )
      .all(...monthlySql.values)
      .map((row) => ({
        month: row.month,
        attendanceRate: row.attendance_rate,
        presentCount: row.present_count,
        absentCount: row.absent_count
      }));

    return {
      summary: {
        attendanceRate: summary?.attendance_rate ?? 0,
        sessionCount: summary?.session_count ?? 0,
        presentCount: summary?.present_count ?? 0,
        absentCount: summary?.absent_count ?? 0,
        excusedCount: summary?.excused_count ?? 0
      },
      byProgram,
      byGroup,
      byEducator,
      byMonth
    };
  }

  private buildEnrollmentFilters(filters: DashboardFilters): DashboardFiltersSql {
    const conditions = [
      "enrollments.status = 'ACTIVA'",
      "groups.active = 1",
      "programs.active = 1"
    ];
    const values: string[] = [];
    if (filters.programId !== undefined) {
      conditions.push("programs.id = ?");
      values.push(filters.programId);
    }
    if (filters.groupId !== undefined) {
      conditions.push("groups.id = ?");
      values.push(filters.groupId);
    }
    if (filters.educatorId !== undefined) {
      conditions.push("groups.educator_id = ?");
      values.push(filters.educatorId);
    }
    if (filters.from !== undefined) {
      conditions.push("substr(enrollments.enrolled_at, 1, 10) >= ?");
      values.push(filters.from);
    }
    if (filters.to !== undefined) {
      conditions.push("substr(enrollments.enrolled_at, 1, 10) <= ?");
      values.push(filters.to);
    }
    return { where: `WHERE ${conditions.join(" AND ")}`, values };
  }

  private buildAttendanceSql(filters: DashboardFilters, requireSession: boolean): AttendanceSql {
    const sessionJoin = requireSession ? "JOIN" : "LEFT JOIN";
    const sessionConditions: string[] = [];
    const sessionValues: string[] = [];
    if (filters.from !== undefined) {
      sessionConditions.push("class_sessions.date >= ?");
      sessionValues.push(filters.from);
    }
    if (filters.to !== undefined) {
      sessionConditions.push("class_sessions.date <= ?");
      sessionValues.push(filters.to);
    }
    const sessionDateCondition = sessionConditions.length === 0
      ? ""
      : ` AND ${sessionConditions.join(" AND ")}`;
    const conditions = ["groups.active = 1", "programs.active = 1"];
    const values: string[] = [];
    if (filters.programId !== undefined) {
      conditions.push("programs.id = ?");
      values.push(filters.programId);
    }
    if (filters.groupId !== undefined) {
      conditions.push("groups.id = ?");
      values.push(filters.groupId);
    }
    if (filters.educatorId !== undefined) {
      conditions.push("educators.id = ?");
      values.push(filters.educatorId);
    }
    return {
      from:
        "FROM groups " +
        "JOIN programs ON programs.id = groups.program_id " +
        "JOIN educators ON educators.id = groups.educator_id " +
        `${sessionJoin} class_sessions ON class_sessions.group_id = groups.id${sessionDateCondition} ` +
        "LEFT JOIN attendance_records ON attendance_records.session_id = class_sessions.id " +
        `WHERE ${conditions.join(" AND ")}`,
      values: [...sessionValues, ...values]
    };
  }
}

const attendanceRateExpression =
  "COALESCE(CAST(ROUND(100.0 * " +
  "SUM(CASE WHEN attendance_records.status = 'PRESENTE' THEN 1 ELSE 0 END) / " +
  "NULLIF(SUM(CASE WHEN attendance_records.status IN ('PRESENTE', 'AUSENTE') THEN 1 ELSE 0 END), 0)" +
  ") AS INTEGER), 0) AS attendance_rate";

const attendanceCountColumns =
  "COALESCE(SUM(CASE WHEN attendance_records.status = 'PRESENTE' THEN 1 ELSE 0 END), 0) AS present_count, " +
  "COALESCE(SUM(CASE WHEN attendance_records.status = 'AUSENTE' THEN 1 ELSE 0 END), 0) AS absent_count, " +
  attendanceRateExpression;
