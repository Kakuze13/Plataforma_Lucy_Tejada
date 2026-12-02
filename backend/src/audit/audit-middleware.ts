import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { AuthenticatedRequest } from "../auth/jwt-auth-middleware.js";
import type { AuditLogger } from "./audit-service.js";

const writeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export class AuditMiddleware {
  constructor(private readonly auditService: AuditLogger) {}

  readonly handle: RequestHandler = (
    request: Request,
    response: Response,
    next: NextFunction
  ): void => {
    if (
      !writeMethods.has(request.method) ||
      request.path === "/api/auth/login" ||
      request.path === "/api/auth/change-password"
    ) {
      next();
      return;
    }

    response.once("finish", () => {
      if (response.statusCode >= 400) {
        return;
      }
      const actor = (request as AuthenticatedRequest).authenticatedUser;
      const details = JSON.stringify({
        method: request.method,
        statusCode: response.statusCode
      });
      this.auditService.logDataChange(
        actor?.userId ?? null,
        "DATA_CHANGE",
        "api_request",
        null,
        request.ip ?? null,
        details
      );
    });
    next();
  };
}
