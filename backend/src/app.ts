import express, { type ErrorRequestHandler } from "express";
import type Database from "better-sqlite3";
import type { AuthService } from "./auth/auth-service.js";
import { createAuthRouter } from "./auth/auth-routes.js";
import { AuthenticationError, PasswordPolicyError } from "./auth/auth-errors.js";
import { JwtAuthMiddleware } from "./auth/jwt-auth-middleware.js";
import { JwtTokenProvider } from "./auth/jwt-token-provider.js";

export function createApp(
  database: Database.Database,
  authService: AuthService,
  tokenProvider: JwtTokenProvider
): express.Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "16kb" }));

  app.get("/health", (_request, response) => {
    database.prepare("SELECT 1").get();
    response.status(200).json({ status: "ok" });
  });

  app.use(
    "/api/auth",
    createAuthRouter(authService, new JwtAuthMiddleware(tokenProvider))
  );

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    void _next;
    if (error instanceof AuthenticationError || error instanceof PasswordPolicyError) {
      response.status(error.statusCode).json({ error: error.message });
      return;
    }

    console.error(
      "Error interno de la API.",
      error instanceof Error ? error.message : "Error desconocido."
    );
    response.status(500).json({ error: "Ocurrió un error interno. Inténtalo de nuevo." });
  };
  app.use(errorHandler);

  return app;
}
