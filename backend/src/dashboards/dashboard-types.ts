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

export interface DashboardOverview {
  enrollment: EnrollmentMetrics;
  attendance: AttendanceMetrics;
}
