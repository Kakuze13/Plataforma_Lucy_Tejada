export interface DashboardFilters {
  programId?: string;
  groupId?: string;
  educatorId?: string;
  from?: string;
  to?: string;
}

export interface DashboardCatalog {
  programs: Array<{ id: string; name: string }>;
  groups: Array<{
    id: string;
    name: string;
    programId: string;
    programName: string;
    educatorId: string;
    educatorName: string;
  }>;
  educators: Array<{ id: string; name: string }>;
}

export interface EnrollmentMetrics {
  summary: {
    enrollmentCount: number;
    studentCount: number;
    programCount: number;
    groupCount: number;
  };
  byProgram: Array<{ id: string; name: string; enrollmentCount: number }>;
  byGroup: Array<{
    id: string;
    name: string;
    programName: string;
    enrollmentCount: number;
  }>;
  byGender: Array<{ gender: string; studentCount: number }>;
}

export interface AttendanceMetrics {
  summary: {
    attendanceRate: number;
    sessionCount: number;
    presentCount: number;
    absentCount: number;
    excusedCount: number;
  };
  byProgram: Array<{
    id: string;
    name: string;
    attendanceRate: number;
    presentCount: number;
    absentCount: number;
  }>;
  byGroup: Array<{
    id: string;
    name: string;
    programName: string;
    attendanceRate: number;
    presentCount: number;
    absentCount: number;
  }>;
  byEducator: Array<{
    id: string;
    name: string;
    attendanceRate: number;
    presentCount: number;
    absentCount: number;
  }>;
  byMonth: Array<{
    month: string;
    attendanceRate: number;
    presentCount: number;
    absentCount: number;
  }>;
}

export interface GeographyMetrics {
  studentCount: number;
  byNeighborhood: Array<{ name: string; studentCount: number }>;
  byCity: Array<{ name: string; studentCount: number }>;
}

export interface EvaluationMetrics {
  evaluationCount: number;
  byLevel: Array<{ id: string; name: string; levelOrder: number; evaluationCount: number }>;
  byIndicator: Array<{ id: string; name: string; evaluationCount: number }>;
}

export interface ProgramMetrics {
  summary: {
    programCount: number;
    groupCount: number;
    enrollmentCount: number;
    capacity: number;
    occupancyRate: number;
  };
  byProgram: Array<{
    id: string;
    name: string;
    groupCount: number;
    enrollmentCount: number;
    capacity: number;
    availableSeats: number;
    occupancyRate: number;
  }>;
  byGroup: Array<{
    id: string;
    name: string;
    programName: string;
    enrollmentCount: number;
    capacity: number;
    availableSeats: number;
    occupancyRate: number;
  }>;
}

export interface DropoutPeriodMetrics {
  from: string;
  to: string;
  dropoutCount: number;
  evaluableCount: number;
  insufficientCount: number;
  confirmedDropoutCount: number;
  attendanceDropoutCount: number;
  dropoutRate: number | null;
}

export interface DropoutMetrics {
  thresholdPercent: number;
  minimumSessions: number;
  current: DropoutPeriodMetrics | null;
  previous: DropoutPeriodMetrics | null;
}

export interface DashboardOverview {
  enrollment: EnrollmentMetrics;
  attendance: AttendanceMetrics;
  geography: GeographyMetrics;
  evaluation: EvaluationMetrics;
  program: ProgramMetrics;
  dropout: DropoutMetrics;
}
