import type { RequestHandler } from "express";
import type { UserRole } from "../database/entities.js";
import type { AuthenticatedRequest } from "./jwt-auth-middleware.js";

export class RoleAuthorizationMiddleware {
  authorize(...allowedRoles: UserRole[]): RequestHandler {
    return (request, response, next) => {
      const user = (request as AuthenticatedRequest).authenticatedUser;
      if (user === undefined) {
        response.status(401).json({ error: "Debes iniciar sesión para continuar." });
        return;
      }
      if (user.mustChangePassword) {
        response.status(403).json({ error: "Debes cambiar tu clave antes de continuar." });
        return;
      }
      if (!allowedRoles.includes(user.role)) {
        response.status(403).json({ error: "No tienes permiso para realizar esta acción." });
        return;
      }
      next();
    };
  }
}
