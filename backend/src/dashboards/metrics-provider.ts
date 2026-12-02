import type { DashboardFilters } from "./dashboard-types.js";

export interface MetricsProvider<T> {
  getMetrics(filters: DashboardFilters): T;
}
