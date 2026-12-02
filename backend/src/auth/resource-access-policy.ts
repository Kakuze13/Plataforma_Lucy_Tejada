import type { AuthenticatedUser } from "./jwt-token-provider.js";

export interface ResourceAccessEvaluator {
  canAccessStudent(actor: AuthenticatedUser, studentUserId: string): boolean;
  canAccessGroup(actor: AuthenticatedUser, assignedEducatorUserId: string): boolean;
  canAccessEnrollment(
    actor: AuthenticatedUser,
    studentUserId: string,
    assignedEducatorUserId: string
  ): boolean;
}

export class ResourceAccessPolicy implements ResourceAccessEvaluator {
  canAccessStudent(actor: AuthenticatedUser, studentUserId: string): boolean {
    return actor.role === "ADMINISTRATIVO" ||
      (actor.role === "ESTUDIANTE" && actor.userId === studentUserId);
  }

  canAccessGroup(actor: AuthenticatedUser, assignedEducatorUserId: string): boolean {
    return actor.role === "ADMINISTRATIVO" ||
      (actor.role === "EDUCADOR" && actor.userId === assignedEducatorUserId);
  }

  canAccessEnrollment(
    actor: AuthenticatedUser,
    studentUserId: string,
    assignedEducatorUserId: string
  ): boolean {
    return actor.role === "ADMINISTRATIVO" ||
      (actor.role === "ESTUDIANTE" && actor.userId === studentUserId) ||
      (actor.role === "EDUCADOR" && actor.userId === assignedEducatorUserId);
  }
}
