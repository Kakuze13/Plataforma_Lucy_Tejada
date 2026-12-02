import { Router } from "express";
import { z } from "zod";
import type { AuthOperations, AuthSession } from "./auth-service.js";
import { JwtAuthMiddleware, type AuthenticatedRequest } from "./jwt-auth-middleware.js";
import { AuthenticationError } from "./auth-errors.js";
import type { AuditLogger } from "../audit/audit-service.js";

const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(256)
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(256),
  newPassword: z.string().min(1).max(256)
});

export function createAuthRouter(
  authService: AuthOperations,
  jwtAuthMiddleware: JwtAuthMiddleware,
  auditService: AuditLogger
): Router {
  const router = Router();

  router.post("/login", async (request, response) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Ingresa un usuario y una clave válidos." });
      return;
    }

    let session: AuthSession;
    try {
      session = await authService.authenticate(parsed.data.identifier, parsed.data.password);
    } catch (error) {
      if (error instanceof AuthenticationError) {
        auditService.logLogin(error.userId ?? null, false, request.ip ?? null);
      }
      throw error;
    }
    auditService.logLogin(session.user.id, true, request.ip ?? null);
    response.status(200).json(session);
  });

  router.post("/change-password", jwtAuthMiddleware.handle, async (request, response) => {
    const parsed = changePasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Completa la clave actual y la nueva clave." });
      return;
    }

    const user = (request as AuthenticatedRequest).authenticatedUser;
    if (user === undefined) {
      response.status(401).json({ error: "Debes iniciar sesión para continuar." });
      return;
    }

    const session = await authService.changePassword(
      user.userId,
      parsed.data.currentPassword,
      parsed.data.newPassword
    );
    auditService.logDataChange(
      user.userId,
      "PASSWORD_CHANGED",
      "users",
      user.userId,
      request.ip ?? null
    );
    response.status(200).json(session);
  });

  return router;
}
