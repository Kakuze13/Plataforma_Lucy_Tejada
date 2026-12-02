import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { AccessTokenVerifier, AuthenticatedUser } from "./jwt-token-provider.js";
import { AuthenticationError } from "./auth-errors.js";

export interface AuthenticatedRequest extends Request {
  authenticatedUser?: AuthenticatedUser;
}

export class JwtAuthMiddleware {
  constructor(private readonly tokenProvider: AccessTokenVerifier) {}

  readonly handle: RequestHandler = (
    request: Request,
    response: Response,
    next: NextFunction
  ): void => {
    const authorization = request.header("authorization");
    const match = authorization?.match(/^Bearer\s+([^\s]+)$/i);
    if (match === undefined || match === null) {
      response.status(401).json({ error: "Debes iniciar sesión para continuar." });
      return;
    }

    try {
      (request as AuthenticatedRequest).authenticatedUser = this.tokenProvider.verify(match[1]);
      next();
    } catch (error) {
      if (error instanceof AuthenticationError) {
        response.status(401).json({ error: error.message });
        return;
      }
      next(error);
    }
  };
}
