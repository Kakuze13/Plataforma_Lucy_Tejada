import jwt, { type SignOptions } from "jsonwebtoken";
import type { UserEntity, UserRole } from "../database/entities.js";
import { AuthenticationError } from "./auth-errors.js";

const userRoles: readonly UserRole[] = ["ESTUDIANTE", "EDUCADOR", "ADMINISTRATIVO"];

export interface AuthenticatedUser {
  userId: string;
  role: UserRole;
  mustChangePassword: boolean;
}

export interface AccessTokenIssuer {
  issue(user: Pick<UserEntity, "id" | "role" | "mustChangePassword">): string;
}

export interface AccessTokenVerifier {
  verify(token: string): AuthenticatedUser;
}

export class JwtTokenProvider implements AccessTokenIssuer, AccessTokenVerifier {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: SignOptions["expiresIn"] = "15m"
  ) {
    if (secret.length < 32) {
      throw new Error("JWT_SECRET debe tener al menos 32 caracteres.");
    }
  }

  issue(user: Pick<UserEntity, "id" | "role" | "mustChangePassword">): string {
    return jwt.sign(
      { role: user.role, mustChangePassword: user.mustChangePassword },
      this.secret,
      {
        algorithm: "HS256",
        expiresIn: this.expiresIn,
        issuer: "lucy-tejada",
        subject: user.id
      }
    );
  }

  verify(token: string): AuthenticatedUser {
    let decoded: string | jwt.JwtPayload;
    try {
      decoded = jwt.verify(token, this.secret, {
        algorithms: ["HS256"],
        issuer: "lucy-tejada"
      });
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new AuthenticationError();
      }
      throw error;
    }

    if (typeof decoded === "string" || typeof decoded.sub !== "string") {
      throw new AuthenticationError();
    }
    const role = decoded.role;
    const mustChangePassword = decoded.mustChangePassword;
    if (
      typeof role !== "string" ||
      !userRoles.includes(role as UserRole) ||
      typeof mustChangePassword !== "boolean"
    ) {
      throw new AuthenticationError();
    }

    return {
      userId: decoded.sub,
      role: role as UserRole,
      mustChangePassword
    };
  }
}
