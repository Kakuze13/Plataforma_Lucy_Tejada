import { Router } from "express";
import type { JwtTokenProvider } from "../auth/jwt-token-provider.js";
import { JwtAuthMiddleware } from "../auth/jwt-auth-middleware.js";
import { RoleAuthorizationMiddleware } from "../auth/role-authorization-middleware.js";
import type { AuditReader } from "./audit-query-service.js";

export function createAuditRouter(
  auditReader: AuditReader,
  tokenProvider: JwtTokenProvider
): Router {
  const router = Router();
  const jwtAuth = new JwtAuthMiddleware(tokenProvider);
  const roleAuthorization = new RoleAuthorizationMiddleware();

  router.get(
    "/",
    jwtAuth.handle,
    roleAuthorization.authorize("ADMINISTRATIVO"),
    (request, response) => {
      response.status(200).json(auditReader.list(request.query));
    }
  );
  return router;
}
