import { Router } from "express";
import type { AuditLogger } from "../audit/audit-service.js";
import type { StudentService } from "./student-service.js";
import { studentRegistrationSchema } from "./student-service.js";
import type { AuthenticatedRequest } from "../auth/jwt-auth-middleware.js";

export function createStudentRouter(studentService: StudentService, auditService: AuditLogger): Router {
  const router = Router();

  router.post("/", async (request, response) => {
    const parsed = studentRegistrationSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Revisa los datos obligatorios de la matrícula." });
      return;
    }

    const result = await studentService.registerNewStudent(parsed.data);
    const actor = (request as AuthenticatedRequest).authenticatedUser;
    auditService.logDataChange(
      actor?.userId ?? null,
      "STUDENT_ENROLLED",
      "students",
      result.studentId,
      request.ip ?? null,
      JSON.stringify({ enrollmentId: result.enrollmentId })
    );
    response.status(201).json(result);
  });

  return router;
}
