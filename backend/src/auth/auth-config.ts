import { z } from "zod";
import type Database from "better-sqlite3";
import { UserRepository } from "../repositories/entities-repositories.js";
import { AuthService } from "./auth-service.js";
import { Argon2PasswordHasher } from "./password-hasher.js";
import { JwtTokenProvider } from "./jwt-token-provider.js";

const authEnvironmentSchema = z.object({
  JWT_SECRET: z
    .string()
    .min(32, "JWT_SECRET debe tener al menos 32 caracteres.")
    .refine((secret) => !secret.toLowerCase().startsWith("replace-"), {
      message: "Debes reemplazar el valor de ejemplo de JWT_SECRET antes de iniciar la API."
    }),
  MAX_FAILED_LOGIN_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5)
});

export function createAuthDependencies(
  database: Database.Database,
  environment: NodeJS.ProcessEnv = process.env
): { authService: AuthService; tokenProvider: JwtTokenProvider } {
  const config = authEnvironmentSchema.parse(environment);
  const tokenProvider = new JwtTokenProvider(config.JWT_SECRET);
  const authService = new AuthService(
    new UserRepository(database),
    new Argon2PasswordHasher(),
    tokenProvider,
    config.MAX_FAILED_LOGIN_ATTEMPTS
  );
  return { authService, tokenProvider };
}
