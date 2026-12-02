import type { AnalyticsRepository } from "./analytics-repository.js";
import type { MetricsProvider } from "./metrics-provider.js";
import type {
  AttendanceMetrics,
  DashboardCatalog,
  DashboardFilters,
  DashboardOverview,
  DropoutMetrics,
  EnrollmentMetrics,
  EvaluationMetrics,
  GeographyMetrics,
  ProgramMetrics
} from "./dashboard-types.js";
import type { DropoutConfig } from "./dropout-config.js";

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

export class GeographyMetricsProvider implements MetricsProvider<GeographyMetrics> {
  constructor(private readonly repository: AnalyticsRepository) {}

  getMetrics(filters: DashboardFilters): GeographyMetrics {
    return this.repository.findGeographyMetrics(filters);
  }
}

export class EvaluationMetricsProvider implements MetricsProvider<EvaluationMetrics> {
  constructor(private readonly repository: AnalyticsRepository) {}

  getMetrics(filters: DashboardFilters): EvaluationMetrics {
    return this.repository.findEvaluationMetrics(filters);
  }
}

export class ProgramMetricsProvider implements MetricsProvider<ProgramMetrics> {
  constructor(private readonly repository: AnalyticsRepository) {}

  getMetrics(filters: DashboardFilters): ProgramMetrics {
    return this.repository.findProgramMetrics(filters);
  }
}

export class DropoutMetricsProvider implements MetricsProvider<DropoutMetrics> {
  constructor(
    private readonly repository: AnalyticsRepository,
    private readonly config: DropoutConfig
  ) {}

  getMetrics(filters: DashboardFilters): DropoutMetrics {
    if (filters.from === undefined || filters.to === undefined) {
      return {
        thresholdPercent: this.config.thresholdPercent,
        minimumSessions: this.config.minimumSessions,
        current: null,
        previous: null
      };
    }
    const previous = getPreviousPeriod(filters.from, filters.to);
    return {
      thresholdPercent: this.config.thresholdPercent,
      minimumSessions: this.config.minimumSessions,
      current: this.repository.findDropoutMetrics(
        filters,
        filters.from,
        filters.to,
        this.config.thresholdPercent,
        this.config.minimumSessions
      ),
      previous: this.repository.findDropoutMetrics(
        filters,
        previous.from,
        previous.to,
        this.config.thresholdPercent,
        this.config.minimumSessions
      )
    };
  }
}

export class DashboardService {
  constructor(
    private readonly repository: AnalyticsRepository,
    private readonly enrollmentMetrics: MetricsProvider<EnrollmentMetrics>,
    private readonly attendanceMetrics: MetricsProvider<AttendanceMetrics>,
    private readonly geographyMetrics: MetricsProvider<GeographyMetrics>,
    private readonly evaluationMetrics: MetricsProvider<EvaluationMetrics>,
    private readonly programMetrics: MetricsProvider<ProgramMetrics>,
    private readonly dropoutMetrics: MetricsProvider<DropoutMetrics>
  ) {}

  getCatalog(): DashboardCatalog {
    return this.repository.findCatalog();
  }

  getOverview(filters: DashboardFilters): DashboardOverview {
    return {
      enrollment: this.enrollmentMetrics.getMetrics(filters),
      attendance: this.attendanceMetrics.getMetrics(filters),
      geography: this.geographyMetrics.getMetrics(filters),
      evaluation: this.evaluationMetrics.getMetrics(filters),
      program: this.programMetrics.getMetrics(filters),
      dropout: this.dropoutMetrics.getMetrics(filters)
    };
  }
}

function getPreviousPeriod(from: string, to: string): { from: string; to: string } {
  const fromTime = Date.parse(`${from}T00:00:00.000Z`);
  const toTime = Date.parse(`${to}T00:00:00.000Z`);
  const dayMilliseconds = 24 * 60 * 60 * 1_000;
  const periodDays = Math.floor((toTime - fromTime) / dayMilliseconds) + 1;
  const previousTo = fromTime - dayMilliseconds;
  const previousFrom = previousTo - (periodDays - 1) * dayMilliseconds;
  return {
    from: new Date(previousFrom).toISOString().slice(0, 10),
    to: new Date(previousTo).toISOString().slice(0, 10)
  };
}
