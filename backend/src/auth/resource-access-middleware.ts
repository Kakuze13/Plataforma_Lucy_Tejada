import type { RequestHandler } from "express";
import type { AuthenticatedRequest } from "./jwt-auth-middleware.js";
import type { ResourceAccessEvaluator } from "./resource-access-policy.js";

export interface GroupAccessRepository {
  findAssignedEducatorUserId(groupId: string): string | undefined;
}

export class ResourceAccessMiddleware {
  constructor(
    private readonly policy: ResourceAccessEvaluator,
    private readonly groups: GroupAccessRepository
  ) {}

  authorizeGroup: RequestHandler = (request, response, next) => {
    const actor = (request as AuthenticatedRequest).authenticatedUser;
    if (actor === undefined) {
      response.status(401).json({ error: "Debes iniciar sesión para continuar." });
      return;
    }

    const groupId = request.params.groupId;
    if (typeof groupId !== "string") {
      response.status(400).json({ error: "No se indicó el grupo." });
      return;
    }

    const educatorUserId = this.groups.findAssignedEducatorUserId(groupId);
    if (educatorUserId === undefined) {
      response.status(404).json({ error: "No se encontró el grupo solicitado." });
      return;
    }
    if (!this.policy.canAccessGroup(actor, educatorUserId)) {
      response.status(403).json({ error: "No tienes permiso para acceder a este grupo." });
      return;
    }
    next();
  };
}
