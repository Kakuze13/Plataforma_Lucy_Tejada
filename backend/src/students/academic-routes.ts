import { Router } from "express";
import type { AuditLogger } from "../audit/audit-service.js";
import type { AuthenticatedRequest } from "../auth/jwt-auth-middleware.js";
import type { AcademicQueryService } from "./academic-query-service.js";
import { StudentProfileError } from "./student-profile-errors.js";

export function createAcademicRouter(
  academicQueryService: AcademicQueryService,
  auditService: AuditLogger
): Router {
  const router = Router();

  router.get("/me/progress", (request, response, next) => {
    const actor = (request as AuthenticatedRequest).authenticatedUser;
    if (actor === undefined) {
      response.status(401).json({ error: "Debes iniciar sesión para continuar." });
      return;
    }
    try {
      response.status(200).json(academicQueryService.getConsolidatedProgress(actor.userId));
    } catch (error) {
      next(error);
    }
  });

  router.patch("/me/contact", (request, response, next) => {
    const actor = (request as AuthenticatedRequest).authenticatedUser;
    if (actor === undefined) {
      response.status(401).json({ error: "Debes iniciar sesión para continuar." });
      return;
    }
    try {
      const student = academicQueryService.updateContactInfo(actor.userId, request.body);
      auditService.logDataChange(
        actor.userId,
        "STUDENT_CONTACT_UPDATED",
        "students",
        student.id,
        request.ip ?? null
      );
      response.status(200).json({ student });
    } catch (error) {
      if (error instanceof StudentProfileError) {
        response.status(error.statusCode).json({ error: error.message });
        return;
      }
      next(error);
    }
  });

  return router;
}
