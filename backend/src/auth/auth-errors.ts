export class AuthenticationError extends Error {
  readonly statusCode = 401;

  constructor(readonly userId?: string) {
    super("El usuario o la contraseña no son válidos, o la cuenta está bloqueada.");
    this.name = "AuthenticationError";
  }
}

export class PasswordPolicyError extends Error {
  readonly statusCode = 400;

  constructor(message = "La clave debe tener mínimo 10 caracteres, una mayúscula, un número y un carácter especial.") {
    super(message);
    this.name = "PasswordPolicyError";
  }
}
