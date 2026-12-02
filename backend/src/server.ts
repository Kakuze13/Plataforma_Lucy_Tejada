import { createDatabase } from "./database/connection-pool-config.js";
import { createApp } from "./app.js";
import { createAuthDependencies } from "./auth/auth-config.js";
import { AuditEventQueue } from "./audit/audit-event-queue.js";
import { AuditService } from "./audit/audit-service.js";
import { AuditWorker } from "./audit/audit-worker.js";
import { AuditQueryService } from "./audit/audit-query-service.js";
import {
  AuditLogRepository,
  AttendanceRecordRepository,
  ClassSessionRepository,
  EnrollmentRepository,
  EvaluationLevelRepository,
  EvaluationRepository,
  GroupRepository,
  IndicatorRepository,
  OutboxEmailRepository,
  StudentRepository,
  AcademicQueryRepository
} from "./repositories/entities-repositories.js";
import { EnrollmentService } from "./enrollment/enrollment-service.js";
import { SqliteStudentRegistrationStore } from "./enrollment/student-registration-store.js";
import { Argon2PasswordHasher } from "./auth/password-hasher.js";
import { ConsoleMailSender, EmailProviderAdapter } from "./notifications/email-provider-adapter.js";
import { NotificationRetryQueue } from "./notifications/notification-retry-queue.js";
import { NotificationRetryWorker } from "./notifications/notification-retry-worker.js";
import { NotificationService } from "./notifications/notification-service.js";
import { StudentService } from "./students/student-service.js";
import { AttendanceService } from "./attendance/attendance-service.js";
import { EvaluationService } from "./evaluations/evaluation-service.js";
import { ResourceAccessPolicy } from "./auth/resource-access-policy.js";
import { ResourceAccessMiddleware } from "./auth/resource-access-middleware.js";
import { AcademicQueryService } from "./students/academic-query-service.js";
import { ReportRepository } from "./reports/report-repository.js";
import { CsvExporter, ExcelExporter, PdfExporter } from "./reports/report-exporters.js";
import { ReportService } from "./reports/report-service.js";
import { AnalyticsRepository } from "./dashboards/analytics-repository.js";
import {
  AttendanceMetricsProvider,
  DashboardService,
  DropoutMetricsProvider,
  EnrollmentMetricsProvider,
  EvaluationMetricsProvider,
  GeographyMetricsProvider,
  ProgramMetricsProvider
} from "./dashboards/dashboard-service.js";
import { getDropoutConfig } from "./dashboards/dropout-config.js";

const port = Number(process.env.PORT ?? 3001);
const database = createDatabase();
const { authService, tokenProvider } = createAuthDependencies(database);
const auditQueue = new AuditEventQueue();
const auditRepository = new AuditLogRepository(database);
const auditWorker = new AuditWorker(auditQueue, auditRepository);
const auditService = new AuditService(auditQueue, auditWorker);
const auditQueryService = new AuditQueryService(auditRepository);
const enrollmentRepository = new EnrollmentRepository(database);
const groupRepository = new GroupRepository(database);
const classSessionRepository = new ClassSessionRepository(database);
const attendanceRepository = new AttendanceRecordRepository(database);
const indicatorRepository = new IndicatorRepository(database);
const evaluationLevelRepository = new EvaluationLevelRepository(database);
const evaluationRepository = new EvaluationRepository(database);
const outboxRepository = new OutboxEmailRepository(database);
const notificationRetryQueue = new NotificationRetryQueue();
for (let offset = 0; ; offset += 1_000) {
  const pendingIds = outboxRepository.findPendingIds(1_000, offset);
  notificationRetryQueue.enqueueMany(pendingIds);
  if (pendingIds.length < 1_000) {
    break;
  }
}
const emailProvider = new EmailProviderAdapter(new ConsoleMailSender());
const notificationRetryWorker = new NotificationRetryWorker(
  notificationRetryQueue,
  outboxRepository,
  emailProvider
);
const notificationService = new NotificationService(
  outboxRepository,
  emailProvider,
  notificationRetryQueue,
  notificationRetryWorker
);
const studentService = new StudentService(
  new SqliteStudentRegistrationStore(database),
  new Argon2PasswordHasher(),
  notificationService
);
const enrollmentService = new EnrollmentService(enrollmentRepository);
const attendanceService = new AttendanceService(
  groupRepository,
  enrollmentRepository,
  classSessionRepository,
  attendanceRepository
);
const evaluationService = new EvaluationService(
  groupRepository,
  enrollmentRepository,
  indicatorRepository,
  evaluationLevelRepository,
  evaluationRepository
);
const resourceAccess = new ResourceAccessMiddleware(new ResourceAccessPolicy(), groupRepository);
const academicQueryService = new AcademicQueryService(
  new StudentRepository(database),
  new AcademicQueryRepository(database)
);
const reportService = new ReportService(
  new ReportRepository(database),
  [new CsvExporter(), new ExcelExporter(), new PdfExporter()]
);
const analyticsRepository = new AnalyticsRepository(database);
const dashboardService = new DashboardService(
  analyticsRepository,
  new EnrollmentMetricsProvider(analyticsRepository),
  new AttendanceMetricsProvider(analyticsRepository),
  new GeographyMetricsProvider(analyticsRepository),
  new EvaluationMetricsProvider(analyticsRepository),
  new ProgramMetricsProvider(analyticsRepository),
  new DropoutMetricsProvider(analyticsRepository, getDropoutConfig())
);
auditWorker.start();
notificationRetryWorker.start();
const app = createApp(
  database,
  authService,
  tokenProvider,
  auditService,
  auditQueryService,
  {
    studentService,
    enrollmentService,
    outbox: outboxRepository,
    groups: groupRepository
  },
  process.env,
  { attendanceService, evaluationService, resourceAccess },
  { academicQueryService },
  { reportService },
  { dashboardService }
);

app.listen(port, () => {
  console.log(`API disponible en http://localhost:${port}`);
});
