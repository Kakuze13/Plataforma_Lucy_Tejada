import type { UserEntity, UserRole } from "../database/entities.js";
import { AuthenticationError, PasswordPolicyError } from "./auth-errors.js";
import type { PasswordHasher } from "./password-hasher.js";
import type { AccessTokenIssuer } from "./jwt-token-provider.js";

export interface AuthUserRepository {
  findById(id: string): UserEntity | undefined;
  findByIdentifier(identifier: string): UserEntity | undefined;
  recordFailedAttempt(userId: string, maximumAttempts: number): void;
  clearFailedAttempts(userId: string): void;
  updatePassword(userId: string, passwordHash: string): void;
}

export interface AuthSession {
  accessToken: string;
  user: {
    id: string;
    username: string;
    role: UserRole;
    mustChangePassword: boolean;
  };
}

export interface AuthOperations {
  authenticate(identifier: string, password: string): Promise<AuthSession>;
  changePassword(userId: string, currentPassword: string, newPassword: string): Promise<AuthSession>;
}

export function isPasswordStrong(password: string): boolean {
  return password.length >= 10 &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password);
}

export class AuthService implements AuthOperations {
  constructor(
    private readonly users: AuthUserRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenProvider: AccessTokenIssuer,
    private readonly maximumFailedAttempts: number
  ) {
    if (!Number.isSafeInteger(maximumFailedAttempts) || maximumFailedAttempts < 1) {
      throw new RangeError("El máximo de intentos fallidos debe ser un entero positivo.");
    }
  }

  async authenticate(identifier: string, password: string): Promise<AuthSession> {
    const user = this.users.findByIdentifier(identifier.trim());
    if (user === undefined || user.locked || user.passwordHash === null) {
      if (user !== undefined && !user.locked) {
        this.users.recordFailedAttempt(user.id, this.maximumFailedAttempts);
      }
      throw new AuthenticationError(user?.id);
    }

    if (!(await this.passwordHasher.verify(user.passwordHash, password))) {
      this.users.recordFailedAttempt(user.id, this.maximumFailedAttempts);
      throw new AuthenticationError(user.id);
    }

    this.users.clearFailedAttempts(user.id);
    return this.createSession({ ...user, failedAttempts: 0, locked: false });
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<AuthSession> {
    const user = this.users.findById(userId);
    if (user === undefined || user.locked || user.passwordHash === null) {
      throw new AuthenticationError();
    }
    if (!isPasswordStrong(newPassword)) {
      throw new PasswordPolicyError();
    }
    if (newPassword === currentPassword) {
      throw new PasswordPolicyError("La nueva clave debe ser diferente a la clave actual.");
    }
    if (!(await this.passwordHasher.verify(user.passwordHash, currentPassword))) {
      this.users.recordFailedAttempt(user.id, this.maximumFailedAttempts);
      throw new AuthenticationError(user.id);
    }

    const passwordHash = await this.passwordHasher.hash(newPassword);
    this.users.updatePassword(user.id, passwordHash);
    const updatedUser = this.users.findById(user.id);
    if (updatedUser === undefined) {
      throw new Error("No fue posible recuperar la cuenta después de actualizar la clave.");
    }
    return this.createSession(updatedUser);
  }

  private createSession(user: UserEntity): AuthSession {
    return {
      accessToken: this.tokenProvider.issue(user),
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        mustChangePassword: user.mustChangePassword
      }
    };
  }
}
