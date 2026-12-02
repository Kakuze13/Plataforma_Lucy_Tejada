import { Router } from "express";
import { z } from "zod";
import type { AuditLogger } from "../audit/audit-service.js";
import type { AuthenticatedRequest } from "../auth/jwt-auth-middleware.js";
import type { EnrollmentService } from "./enrollment-service.js";

const enrollmentSchema = z.object({
  studentId: z.string().trim().min(1).max(100),
  groupId: z.string().trim().min(1).max(100)
});

export function createEnrollmentRouter(
  enrollmentService: EnrollmentService,
  auditService: AuditLogger
): Router {
  const router = Router();

  router.post("/", (request, response) => {
    const parsed = enrollmentSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Selecciona un estudiante y un grupo válidos." });
      return;
    }
    const enrollment = enrollmentService.enroll(parsed.data.studentId, parsed.data.groupId);
    const actor = (request as AuthenticatedRequest).authenticatedUser;
    auditService.logDataChange(
      actor?.userId ?? null,
      "ENROLLMENT_CREATED",
      "enrollments",
      enrollment.id,
      request.ip ?? null
    );
    response.status(201).json(enrollment);
  });

  router.post("/:enrollmentId/withdraw", (request, response) => {
    const enrollment = enrollmentService.withdraw(request.params.enrollmentId);
    const actor = (request as AuthenticatedRequest).authenticatedUser;
    auditService.logDataChange(
      actor?.userId ?? null,
      "ENROLLMENT_WITHDRAWN",
      "enrollments",
      enrollment.id,
      request.ip ?? null
    );
    response.status(200).json(enrollment);
  });

  return router;
}
