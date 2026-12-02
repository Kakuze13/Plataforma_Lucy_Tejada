import { createContext, useContext, useState, type ReactNode } from "react";
import type { UserRole } from "./auth-types";

export interface AuthSession {
  accessToken: string;
  user: {
    id: string;
    username: string;
    role: UserRole;
    mustChangePassword: boolean;
  };
}

interface AuthContextValue {
  session: AuthSession | null;
  login(identifier: string, password: string): Promise<AuthSession>;
  changePassword(currentPassword: string, newPassword: string): Promise<AuthSession>;
  logout(): void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isAuthSession(value: unknown): value is AuthSession {
  if (!isRecord(value) || typeof value.accessToken !== "string" || !isRecord(value.user)) {
    return false;
  }
  const user = value.user;
  return (
    typeof user.id === "string" &&
    typeof user.username === "string" &&
    (user.role === "ESTUDIANTE" || user.role === "EDUCADOR" || user.role === "ADMINISTRATIVO") &&
    typeof user.mustChangePassword === "boolean"
  );
}

async function requestSession(
  endpoint: "login" | "change-password",
  body: Record<string, string>,
  accessToken?: string
): Promise<AuthSession> {
  let response: Response;
  try {
    response = await fetch(`/api/auth/${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken === undefined ? {} : { Authorization: `Bearer ${accessToken}` })
      },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error("No fue posible conectarse con la plataforma. Intenta de nuevo.");
  }
  const payload: unknown = await response.json();

  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === "string"
      ? payload.error
      : "No fue posible completar la solicitud.";
    throw new Error(message);
  }
  if (!isAuthSession(payload)) {
    throw new Error("El servidor devolvió una respuesta de autenticación no válida.");
  }
  return payload;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);

  async function login(identifier: string, password: string): Promise<AuthSession> {
    const nextSession = await requestSession("login", { identifier, password });
    setSession(nextSession);
    return nextSession;
  }

  async function changePassword(currentPassword: string, newPassword: string): Promise<AuthSession> {
    if (session === null) {
      throw new Error("Debes iniciar sesión para cambiar la clave.");
    }
    const nextSession = await requestSession(
      "change-password",
      { currentPassword, newPassword },
      session.accessToken
    );
    setSession(nextSession);
    return nextSession;
  }

  function logout(): void {
    setSession(null);
  }

  return (
    <AuthContext.Provider value={{ session, login, changePassword, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth debe usarse dentro de AuthProvider.");
  }
  return context;
}
