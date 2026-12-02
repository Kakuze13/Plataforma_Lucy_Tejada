import { Router } from "express";
import { z } from "zod";
import type { AuditLogger } from "../audit/audit-service.js";
import type { AuthenticatedRequest } from "../auth/jwt-auth-middleware.js";
import type { ResourceAccessMiddleware } from "../auth/resource-access-middleware.js";
import type { AttendanceService } from "./attendance-service.js";
import type { EvaluationService } from "../evaluations/evaluation-service.js";

const classDateSchema = z.iso.date();
const attendanceExceptionSchema = z.object({
  enrollmentId: z.string().trim().min(1).max(100),
  status: z.enum(["AUSENTE", "EXCUSADO"])
});
const attendanceBatchSchema = z.object({
  exceptions: z.array(attendanceExceptionSchema).max(500)
});
const evaluationSchema = z.object({
  enrollmentId: z.string().trim().min(1).max(100),
  indicatorId: z.string().trim().min(1).max(100),
  levelId: z.string().trim().min(1).max(100),
  comment: z.string().trim().max(1_000)
});

export function createEducatorRouter(
  attendanceService: AttendanceService,
  evaluationService: EvaluationService,
  resourceAccess: ResourceAccessMiddleware,
  auditService: AuditLogger
): Router {
  const router = Router();

  router.get("/groups", (request, response) => {
    const actor = (request as AuthenticatedRequest).authenticatedUser;
    if (actor === undefined) {
      response.status(401).json({ error: "Debes iniciar sesión para continuar." });
      return;
    }
    response.status(200).json({ items: attendanceService.listGroupsForEducator(actor.userId) });
  });

  router.use("/groups/:groupId", resourceAccess.authorizeGroup);

  router.get("/groups/:groupId/students", (request, response) => {
    response.status(200).json({ items: attendanceService.listStudents(request.params.groupId) });
  });

  router.get("/groups/:groupId/sessions", (request, response) => {
    response.status(200).json({ items: attendanceService.listSessions(request.params.groupId) });
  });

  router.post("/groups/:groupId/sessions", (request, response) => {
    const parsed = z.object({ date: classDateSchema }).safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Indica una fecha válida para la sesión." });
      return;
    }
    const session = attendanceService.createSession(request.params.groupId, parsed.data.date);
    const actor = (request as AuthenticatedRequest).authenticatedUser;
    auditService.logDataChange(
      actor?.userId ?? null,
      "CLASS_SESSION_CREATED",
      "class_sessions",
      session.id,
      request.ip ?? null,
      JSON.stringify({ groupId: session.groupId, date: session.date })
    );
    response.status(200).json(session);
  });

  router.get("/groups/:groupId/sessions/:sessionId/attendance", (request, response) => {
    response.status(200).json({
      items: attendanceService.getSessionAttendance(
        request.params.groupId,
        request.params.sessionId
      )
    });
  });

  router.put("/groups/:groupId/sessions/:sessionId/attendance", (request, response) => {
    const parsed = attendanceBatchSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Revisa las excepciones de asistencia enviadas." });
      return;
    }
    const attendance = attendanceService.saveBulkAttendance(
      request.params.groupId,
      request.params.sessionId,
      parsed.data.exceptions
    );
    const actor = (request as AuthenticatedRequest).authenticatedUser;
    auditService.logDataChange(
      actor?.userId ?? null,
      "ATTENDANCE_SAVED",
      "class_sessions",
      request.params.sessionId,
      request.ip ?? null,
      JSON.stringify({
        groupId: request.params.groupId,
        students: attendance.length,
        exceptions: parsed.data.exceptions.length
      })
    );
    response.status(200).json({ items: attendance });
  });

  router.get("/groups/:groupId/summary", (request, response) => {
    const parsed = z
      .object({ from: classDateSchema, to: classDateSchema })
      .safeParse({ from: request.query.from, to: request.query.to });
    if (!parsed.success) {
      response.status(400).json({ error: "Indica el rango de fechas del resumen." });
      return;
    }
    response.status(200).json(
      attendanceService.generateGroupSummary(
        request.params.groupId,
        parsed.data.from,
        parsed.data.to
      )
    );
  });

  router.get("/groups/:groupId/evaluation-catalog", (request, response) => {
    response.status(200).json(evaluationService.getCatalog(request.params.groupId));
  });

  router.get("/groups/:groupId/evaluations", (request, response) => {
    response.status(200).json({ items: evaluationService.listForGroup(request.params.groupId) });
  });

  router.post("/groups/:groupId/evaluations", (request, response) => {
    const parsed = evaluationSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Revisa los datos de la evaluación." });
      return;
    }
    const evaluation = evaluationService.recordEvaluation(
      request.params.groupId,
      parsed.data
    );
    const actor = (request as AuthenticatedRequest).authenticatedUser;
    auditService.logDataChange(
      actor?.userId ?? null,
      "EVALUATION_RECORDED",
      "evaluations",
      evaluation.id,
      request.ip ?? null,
      JSON.stringify({
        enrollmentId: evaluation.enrollmentId,
        indicatorId: evaluation.indicatorId,
        levelId: evaluation.levelId
      })
    );
    response.status(201).json(evaluation);
  });

  return router;
}
