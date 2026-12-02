import Database from "better-sqlite3";
import type {
  AttendanceMetrics,
  DashboardCatalog,
  DashboardFilters,
  DropoutPeriodMetrics,
  EnrollmentMetrics,
  EvaluationMetrics,
  GeographyMetrics,
  ProgramMetrics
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

interface GeographySummaryRow extends Record<string, unknown> {
  student_count: number;
}

interface GeographyRow extends Record<string, unknown> {
  name: string;
  student_count: number;
}

interface EvaluationCountRow extends Record<string, unknown> {
  evaluation_count: number;
}

interface EvaluationLevelRow extends Record<string, unknown> {
  id: string;
  name: string;
  level_order: number;
  evaluation_count: number;
}

interface EvaluationIndicatorRow extends Record<string, unknown> {
  id: string;
  name: string;
  evaluation_count: number;
}

interface ProgramSummaryRow extends Record<string, unknown> {
  program_count: number;
  group_count: number;
  enrollment_count: number;
  capacity: number;
  occupancy_rate: number;
}

interface ProgramMetricRow extends Record<string, unknown> {
  id: string;
  name: string;
  group_count: number;
  enrollment_count: number;
  capacity: number;
  available_seats: number;
  occupancy_rate: number;
}

interface GroupProgramMetricRow extends Record<string, unknown> {
  id: string;
  name: string;
  program_name: string;
  enrollment_count: number;
  capacity: number;
  available_seats: number;
  occupancy_rate: number;
}

interface DropoutSummaryRow extends Record<string, unknown> {
  dropout_count: number;
  evaluable_count: number;
  insufficient_count: number;
  confirmed_dropout_count: number;
  attendance_dropout_count: number;
  dropout_rate: number | null;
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

  findGeographyMetrics(filters: DashboardFilters): GeographyMetrics {
    const filter = this.buildEnrollmentFilters(filters);
    const summary = this.database
      .prepare<unknown[], GeographySummaryRow>(
        "SELECT COUNT(DISTINCT students.id) AS student_count " +
          `${activeEnrollmentFrom} ${filter.where}`
      )
      .get(...filter.values);
    const byNeighborhood = this.database
      .prepare<unknown[], GeographyRow>(
        "SELECT students.neighborhood AS name, COUNT(DISTINCT students.id) AS student_count " +
          `${activeEnrollmentFrom} ${filter.where} AND TRIM(students.neighborhood) <> '' ` +
          "GROUP BY students.neighborhood ORDER BY student_count DESC, name"
      )
      .all(...filter.values)
      .map((row) => ({ name: row.name, studentCount: row.student_count }));
    const byCity = this.database
      .prepare<unknown[], GeographyRow>(
        "SELECT students.city_of_origin AS name, COUNT(DISTINCT students.id) AS student_count " +
          `${activeEnrollmentFrom} ${filter.where} AND TRIM(students.city_of_origin) <> '' ` +
          "GROUP BY students.city_of_origin ORDER BY student_count DESC, name"
      )
      .all(...filter.values)
      .map((row) => ({ name: row.name, studentCount: row.student_count }));
    return {
      studentCount: summary?.student_count ?? 0,
      byNeighborhood,
      byCity
    };
  }

  findEvaluationMetrics(filters: DashboardFilters): EvaluationMetrics {
    const filter = this.buildEvaluationFilters(filters);
    const from =
      "FROM evaluations " +
      "JOIN enrollments ON enrollments.id = evaluations.enrollment_id " +
      "JOIN groups ON groups.id = enrollments.group_id " +
      "JOIN programs ON programs.id = groups.program_id " +
      "JOIN educators ON educators.id = groups.educator_id " +
      "JOIN evaluation_levels ON evaluation_levels.id = evaluations.level_id " +
      "JOIN indicators ON indicators.id = evaluations.indicator_id";
    const summary = this.database
      .prepare<unknown[], EvaluationCountRow>(
        `SELECT COUNT(*) AS evaluation_count ${from} ${filter.where}`
      )
      .get(...filter.values);
    const byLevel = this.database
      .prepare<unknown[], EvaluationLevelRow>(
        "SELECT evaluation_levels.id, evaluation_levels.name, " +
          'evaluation_levels."order" AS level_order, COUNT(*) AS evaluation_count ' +
          `${from} ${filter.where} ` +
          'GROUP BY evaluation_levels.id ORDER BY evaluation_levels."order"'
      )
      .all(...filter.values)
      .map((row) => ({
        id: row.id,
        name: row.name,
        levelOrder: row.level_order,
        evaluationCount: row.evaluation_count
      }));
    const byIndicator = this.database
      .prepare<unknown[], EvaluationIndicatorRow>(
        "SELECT indicators.id, indicators.name, COUNT(*) AS evaluation_count " +
          `${from} ${filter.where} ` +
          "GROUP BY indicators.id ORDER BY evaluation_count DESC, indicators.name"
      )
      .all(...filter.values)
      .map((row) => ({
        id: row.id,
        name: row.name,
        evaluationCount: row.evaluation_count
      }));
    return {
      evaluationCount: summary?.evaluation_count ?? 0,
      byLevel,
      byIndicator
    };
  }

  findProgramMetrics(filters: DashboardFilters): ProgramMetrics {
    const filter = this.buildProgramFilters(filters);
    const groupMetrics =
      "WITH group_metrics AS (" +
      "SELECT groups.id, groups.name, groups.program_id, programs.name AS program_name, " +
      "groups.capacity, COUNT(enrollments.id) AS enrollment_count " +
      "FROM groups JOIN programs ON programs.id = groups.program_id " +
      "LEFT JOIN enrollments ON enrollments.group_id = groups.id AND enrollments.status = 'ACTIVA' " +
      `${filter.where} GROUP BY groups.id) `;
    const summary = this.database
      .prepare<unknown[], ProgramSummaryRow>(
        `${groupMetrics}SELECT COUNT(DISTINCT program_id) AS program_count, COUNT(*) AS group_count, ` +
          "COALESCE(SUM(enrollment_count), 0) AS enrollment_count, " +
          "COALESCE(SUM(capacity), 0) AS capacity, " +
          "COALESCE(CAST(ROUND(100.0 * SUM(enrollment_count) / NULLIF(SUM(capacity), 0)) AS INTEGER), 0) " +
          "AS occupancy_rate FROM group_metrics"
      )
      .get(...filter.values);
    const byProgram = this.database
      .prepare<unknown[], ProgramMetricRow>(
        `${groupMetrics}SELECT program_id AS id, program_name AS name, COUNT(*) AS group_count, ` +
          "SUM(enrollment_count) AS enrollment_count, SUM(capacity) AS capacity, " +
          "SUM(capacity - enrollment_count) AS available_seats, " +
          "COALESCE(CAST(ROUND(100.0 * SUM(enrollment_count) / NULLIF(SUM(capacity), 0)) AS INTEGER), 0) " +
          "AS occupancy_rate FROM group_metrics GROUP BY program_id ORDER BY program_name"
      )
      .all(...filter.values)
      .map((row) => ({
        id: row.id,
        name: row.name,
        groupCount: row.group_count,
        enrollmentCount: row.enrollment_count,
        capacity: row.capacity,
        availableSeats: row.available_seats,
        occupancyRate: row.occupancy_rate
      }));
    const byGroup = this.database
      .prepare<unknown[], GroupProgramMetricRow>(
        `${groupMetrics}SELECT id, name, program_name, enrollment_count, capacity, ` +
          "capacity - enrollment_count AS available_seats, " +
          "COALESCE(CAST(ROUND(100.0 * enrollment_count / NULLIF(capacity, 0)) AS INTEGER), 0) " +
          "AS occupancy_rate FROM group_metrics ORDER BY program_name, name"
      )
      .all(...filter.values)
      .map((row) => ({
        id: row.id,
        name: row.name,
        programName: row.program_name,
        enrollmentCount: row.enrollment_count,
        capacity: row.capacity,
        availableSeats: row.available_seats,
        occupancyRate: row.occupancy_rate
      }));
    return {
      summary: {
        programCount: summary?.program_count ?? 0,
        groupCount: summary?.group_count ?? 0,
        enrollmentCount: summary?.enrollment_count ?? 0,
        capacity: summary?.capacity ?? 0,
        occupancyRate: summary?.occupancy_rate ?? 0
      },
      byProgram,
      byGroup
    };
  }

  findDropoutMetrics(
    filters: DashboardFilters,
    from: string,
    to: string,
    thresholdPercent: number,
    minimumSessions: number
  ): DropoutPeriodMetrics {
    const scope = this.buildDropoutFilters(filters);
    const summary = this.database
      .prepare<unknown[], DropoutSummaryRow>(
        "WITH period AS (SELECT ? AS range_from, ? AS range_to), " +
          "eligible_enrollments AS (" +
          "SELECT enrollment_periods.id AS enrollment_period_id, enrollment_periods.enrollment_id, " +
          "groups.id AS group_id, " +
          "enrollment_periods.enrolled_at, enrollment_periods.withdrawn_at, " +
          "CASE WHEN enrollment_periods.withdrawn_at IS NOT NULL " +
          "AND substr(enrollment_periods.withdrawn_at, 1, 10) BETWEEN period.range_from AND period.range_to " +
          "THEN 1 ELSE 0 END AS confirmed_dropout " +
          "FROM period JOIN enrollment_periods " +
          "JOIN enrollments ON enrollments.id = enrollment_periods.enrollment_id " +
          "JOIN groups ON groups.id = enrollments.group_id " +
          "JOIN programs ON programs.id = groups.program_id " +
          "JOIN educators ON educators.id = groups.educator_id " +
          "WHERE substr(enrollment_periods.enrolled_at, 1, 10) <= period.range_to " +
          "AND (enrollment_periods.withdrawn_at IS NULL OR " +
          "substr(enrollment_periods.withdrawn_at, 1, 10) >= period.range_from) " +
          `${scope.where}), ` +
          "per_enrollment AS (" +
          "SELECT eligible_enrollments.enrollment_period_id, " +
          "MAX(eligible_enrollments.confirmed_dropout) AS confirmed_dropout, " +
          "COUNT(DISTINCT CASE WHEN attendance_records.id IS NOT NULL THEN class_sessions.id END) AS session_count, " +
          "COALESCE(SUM(CASE WHEN attendance_records.status = 'PRESENTE' THEN 1 ELSE 0 END), 0) AS present_count, " +
          "COALESCE(SUM(CASE WHEN attendance_records.status = 'AUSENTE' THEN 1 ELSE 0 END), 0) AS absent_count " +
          "FROM eligible_enrollments CROSS JOIN period " +
          "LEFT JOIN class_sessions ON class_sessions.group_id = eligible_enrollments.group_id " +
          "AND class_sessions.date BETWEEN period.range_from AND period.range_to " +
          "AND class_sessions.date >= substr(eligible_enrollments.enrolled_at, 1, 10) " +
          "AND (eligible_enrollments.withdrawn_at IS NULL OR " +
          "class_sessions.date <= substr(eligible_enrollments.withdrawn_at, 1, 10)) " +
          "LEFT JOIN attendance_records ON attendance_records.session_id = class_sessions.id " +
          "AND attendance_records.enrollment_id = eligible_enrollments.enrollment_id " +
          "GROUP BY eligible_enrollments.enrollment_period_id), " +
          "classified AS (" +
          "SELECT *, CASE WHEN confirmed_dropout = 1 OR " +
          "(session_count >= ? AND present_count + absent_count > 0) THEN 1 ELSE 0 END AS evaluable, " +
          "CASE WHEN confirmed_dropout = 1 OR (session_count >= ? AND present_count + absent_count > 0 " +
          "AND 100.0 * present_count / (present_count + absent_count) < ?) THEN 1 ELSE 0 END AS dropout, " +
          "CASE WHEN confirmed_dropout = 0 AND session_count >= ? AND present_count + absent_count > 0 " +
          "AND 100.0 * present_count / (present_count + absent_count) < ? THEN 1 ELSE 0 END " +
          "AS attendance_dropout, " +
          "CASE WHEN confirmed_dropout = 0 AND (session_count < ? OR present_count + absent_count = 0) " +
          "THEN 1 ELSE 0 END AS insufficient " +
          "FROM per_enrollment) " +
          "SELECT COALESCE(SUM(dropout), 0) AS dropout_count, " +
          "COALESCE(SUM(evaluable), 0) AS evaluable_count, " +
          "COALESCE(SUM(insufficient), 0) AS insufficient_count, " +
          "COALESCE(SUM(confirmed_dropout), 0) AS confirmed_dropout_count, " +
          "COALESCE(SUM(attendance_dropout), 0) AS attendance_dropout_count, " +
          "CASE WHEN SUM(evaluable) = 0 THEN NULL ELSE " +
          "CAST(ROUND(100.0 * SUM(dropout) / SUM(evaluable)) AS INTEGER) END AS dropout_rate " +
          "FROM classified"
      )
      .get(from, to, ...scope.values, minimumSessions, minimumSessions, thresholdPercent,
        minimumSessions, thresholdPercent, minimumSessions);
    return {
      from,
      to,
      dropoutCount: summary?.dropout_count ?? 0,
      evaluableCount: summary?.evaluable_count ?? 0,
      insufficientCount: summary?.insufficient_count ?? 0,
      confirmedDropoutCount: summary?.confirmed_dropout_count ?? 0,
      attendanceDropoutCount: summary?.attendance_dropout_count ?? 0,
      dropoutRate: summary?.dropout_rate ?? null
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

  private buildEvaluationFilters(filters: DashboardFilters): DashboardFiltersSql {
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
    if (filters.from !== undefined) {
      conditions.push("substr(evaluations.created_at, 1, 10) >= ?");
      values.push(filters.from);
    }
    if (filters.to !== undefined) {
      conditions.push("substr(evaluations.created_at, 1, 10) <= ?");
      values.push(filters.to);
    }
    return { where: `WHERE ${conditions.join(" AND ")}`, values };
  }

  private buildProgramFilters(filters: DashboardFilters): DashboardFiltersSql {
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
      conditions.push("groups.educator_id = ?");
      values.push(filters.educatorId);
    }
    return { where: `WHERE ${conditions.join(" AND ")}`, values };
  }

  private buildDropoutFilters(filters: DashboardFilters): DashboardFiltersSql {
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
    if (filters.educatorId !== undefined) {
      conditions.push("educators.id = ?");
      values.push(filters.educatorId);
    }
    return {
      where: conditions.length === 0 ? "" : `AND ${conditions.join(" AND ")}`,
      values
    };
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
