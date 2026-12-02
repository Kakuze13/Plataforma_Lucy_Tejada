import express, { type ErrorRequestHandler } from "express";
import type Database from "better-sqlite3";
import type { AuthOperations } from "./auth/auth-service.js";
import { createAuthRouter } from "./auth/auth-routes.js";
import { AuthenticationError, PasswordPolicyError } from "./auth/auth-errors.js";
import { JwtAuthMiddleware } from "./auth/jwt-auth-middleware.js";
import { JwtTokenProvider } from "./auth/jwt-token-provider.js";
import { RoleAuthorizationMiddleware } from "./auth/role-authorization-middleware.js";
import { AuditMiddleware } from "./audit/audit-middleware.js";
import type { AuditLogger } from "./audit/audit-service.js";
import { AuditFilterError, type AuditReader } from "./audit/audit-query-service.js";
import { createAuditRouter } from "./audit/audit-routes.js";
import { EnrollmentError, StudentRegistrationError } from "./enrollment/enrollment-errors.js";
import type { EnrollmentService } from "./enrollment/enrollment-service.js";
import { createEnrollmentRouter } from "./enrollment/enrollment-routes.js";
import { createNotificationRouter, type OutboxReader } from "./notifications/notification-routes.js";
import { createStudentRouter } from "./students/student-routes.js";
import type { StudentService } from "./students/student-service.js";
import { createGroupRouter, type EnrollmentGroupReader } from "./groups/group-routes.js";

export interface Phase4Dependencies {
  studentService: StudentService;
  enrollmentService: EnrollmentService;
  outbox: OutboxReader;
  groups: EnrollmentGroupReader;
}

export function createApp(
  database: Database.Database,
  authService: AuthOperations,
  tokenProvider: JwtTokenProvider,
  auditService: AuditLogger,
  auditReader: AuditReader,
  phase4?: Phase4Dependencies,
  environment: NodeJS.ProcessEnv = process.env
): express.Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "16kb" }));

  app.get("/health", (_request, response) => {
    database.prepare("SELECT 1").get();
    response.status(200).json({ status: "ok" });
  });

  app.use(new AuditMiddleware(auditService).handle);
  app.use(
    "/api/auth",
    createAuthRouter(authService, new JwtAuthMiddleware(tokenProvider), auditService)
  );
  app.use("/api/audit", createAuditRouter(auditReader, tokenProvider));
  if (phase4 !== undefined) {
    const jwtAuth = new JwtAuthMiddleware(tokenProvider);
    const administrativeAccess = new RoleAuthorizationMiddleware().authorize("ADMINISTRATIVO");
    app.use(
      "/api/students",
      jwtAuth.handle,
      administrativeAccess,
      createStudentRouter(phase4.studentService, auditService)
    );
    app.use(
      "/api/enrollments",
      jwtAuth.handle,
      administrativeAccess,
      createEnrollmentRouter(phase4.enrollmentService, auditService)
    );
    app.use(
      "/api/groups",
      jwtAuth.handle,
      administrativeAccess,
      createGroupRouter(phase4.groups)
    );
    if (environment.NODE_ENV !== "production") {
      app.use(
        "/dev/outbox",
        jwtAuth.handle,
        administrativeAccess,
        createNotificationRouter(phase4.outbox)
      );
    }
  }

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    void _next;
    if (
      error instanceof AuthenticationError ||
      error instanceof PasswordPolicyError ||
      error instanceof AuditFilterError ||
      error instanceof EnrollmentError ||
      error instanceof StudentRegistrationError
    ) {
      response.status(error.statusCode).json({ error: error.message });
      return;
    }

    console.error(
      "Error interno de la API.",
      error instanceof Error ? error.message : "Error desconocido."
    );
    response.status(500).json({ error: "Ocurrió un error interno. Inténtalo de nuevo." });
  };
  app.use(errorHandler);

  return app;
}
