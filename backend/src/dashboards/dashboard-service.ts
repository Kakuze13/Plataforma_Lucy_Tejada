import type { AnalyticsRepository } from "./analytics-repository.js";
import type { MetricsProvider } from "./metrics-provider.js";
import type {
  AttendanceMetrics,
  DashboardCatalog,
  DashboardFilters,
  DashboardOverview,
  EnrollmentMetrics
} from "./dashboard-types.js";

export class EnrollmentMetricsProvider implements MetricsProvider<EnrollmentMetrics> {
  constructor(private readonly repository: AnalyticsRepository) {}

  getMetrics(filters: DashboardFilters): EnrollmentMetrics {
    return this.repository.findEnrollmentMetrics(filters);
  }
}

export class AttendanceMetricsProvider implements MetricsProvider<AttendanceMetrics> {
  constructor(private readonly repository: AnalyticsRepository) {}

  getMetrics(filters: DashboardFilters): AttendanceMetrics {
    return this.repository.findAttendanceMetrics(filters);
  }
}

export class DashboardService {
  constructor(
    private readonly repository: AnalyticsRepository,
    private readonly enrollmentMetrics: MetricsProvider<EnrollmentMetrics>,
    private readonly attendanceMetrics: MetricsProvider<AttendanceMetrics>
  ) {}

  getCatalog(): DashboardCatalog {
    return this.repository.findCatalog();
  }

  getOverview(filters: DashboardFilters): DashboardOverview {
    return {
      enrollment: this.enrollmentMetrics.getMetrics(filters),
      attendance: this.attendanceMetrics.getMetrics(filters)
    };
  }
}
