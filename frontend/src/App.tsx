import { lazy, Suspense } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { ChangePasswordPage } from "./auth/ChangePasswordPage";
import { LoginPage } from "./auth/LoginPage";
import type { UserRole } from "./auth/auth-types";
import { AuditLogPage } from "./audit/AuditLogPage";
import { StudentRegistrationPage } from "./enrollment/StudentRegistrationPage";
import { OutboxPage } from "./notifications/OutboxPage";
import { EducatorWorkspacePage } from "./attendance/EducatorWorkspacePage";
import { StudentPortalPage } from "./academic/StudentPortalPage";
import { StudentReportsPage } from "./reports/StudentReportsPage";
import LandingPage from "./pages/LandingPage";

const DashboardPage = lazy(() =>
  import("./dashboards/DashboardPage").then((module) => ({ default: module.DashboardPage }))
);

function SessionHome() {
  const { session, logout } = useAuth();

  if (session === null) {
    return <Navigate to="/login" replace />;
  }
  if (session.user.mustChangePassword) {
    return <Navigate to="/cambiar-clave" replace />;
  }

  const roleLabels: Record<UserRole, string> = {
    ESTUDIANTE: "Estudiante",
    EDUCADOR: "Educador",
    ADMINISTRATIVO: "Administrativo"
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-cream px-6 text-ink">
      <section className="w-full max-w-xl rounded-3xl bg-white p-8 shadow-lg shadow-indigo/10 sm:p-10">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-terracotta">
          Centro Cultural Lucy Tejada
        </p>
        <h1 className="mt-4 font-display text-3xl font-semibold text-indigo">
          Sesión iniciada
        </h1>
        <p className="mt-3 text-ink/75">
          Hola, {session.user.username}. Tu perfil es {roleLabels[session.user.role]}.
        </p>
        {session.user.role === "EDUCADOR" && (
          <Link className="mt-5 inline-flex font-semibold text-indigo underline-offset-4 hover:underline" to="/educador">
            Abrir mis grupos
          </Link>
        )}
        {session.user.role === "ESTUDIANTE" && (
          <Link className="mt-5 inline-flex font-semibold text-indigo underline-offset-4 hover:underline" to="/estudiante">
            Consultar mi progreso
          </Link>
        )}
        {session.user.role === "ADMINISTRATIVO" && (
          <nav aria-label="Herramientas administrativas" className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
            <Link className="font-semibold text-indigo underline-offset-4 hover:underline" to="/matriculas">
              Registrar matrícula
            </Link>
            <Link className="font-semibold text-indigo underline-offset-4 hover:underline" to="/reportes">
              Listado de estudiantes
            </Link>
            <Link className="font-semibold text-indigo underline-offset-4 hover:underline" to="/dashboards">
              Dashboards
            </Link>
            <Link className="font-semibold text-indigo underline-offset-4 hover:underline" to="/auditoria">
              Consultar auditoría
            </Link>
            {import.meta.env.DEV && (
              <Link className="font-semibold text-indigo underline-offset-4 hover:underline" to="/bandeja-desarrollo">
                Bandeja de correos (desarrollo)
              </Link>
            )}
          </nav>
        )}
        <button
          className="mt-7 rounded-full border border-indigo/20 px-5 py-3 font-semibold text-indigo transition hover:bg-indigo/5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo"
          onClick={logout}
          type="button"
        >
          Cerrar sesión
        </button>
      </section>
    </main>
  );
}

function AppRoutes() {
  const { session } = useAuth();
  const navigate = useNavigate();

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route
        path="/login"
        element={
          session === null ? (
            <LoginPage />
          ) : (
            <Navigate to={session.user.mustChangePassword ? "/cambiar-clave" : "/inicio"} replace />
          )
        }
      />
      <Route
        path="/cambiar-clave"
        element={
          session === null ? (
            <Navigate to="/login" replace />
          ) : session.user.mustChangePassword ? (
            <ChangePasswordPage onPasswordChanged={() => navigate("/inicio", { replace: true })} />
          ) : (
            <Navigate to="/inicio" replace />
          )
        }
      />
      <Route path="/inicio" element={<SessionHome />} />
      <Route
        path="/educador"
        element={
          session === null ? (
            <Navigate to="/login" replace />
          ) : session.user.mustChangePassword ? (
            <Navigate to="/cambiar-clave" replace />
          ) : session.user.role === "EDUCADOR" ? (
            <EducatorWorkspacePage />
          ) : (
            <Navigate to="/inicio" replace />
          )
        }
      />
      <Route
        path="/estudiante"
        element={
          session === null ? (
            <Navigate to="/login" replace />
          ) : session.user.mustChangePassword ? (
            <Navigate to="/cambiar-clave" replace />
          ) : session.user.role === "ESTUDIANTE" ? (
            <StudentPortalPage />
          ) : (
            <Navigate to="/inicio" replace />
          )
        }
      />
      <Route
        path="/matriculas"
        element={
          session === null ? (
            <Navigate to="/login" replace />
          ) : session.user.mustChangePassword ? (
            <Navigate to="/cambiar-clave" replace />
          ) : session.user.role === "ADMINISTRATIVO" ? (
            <StudentRegistrationPage />
          ) : (
            <Navigate to="/inicio" replace />
          )
        }
      />
      <Route
        path="/reportes"
        element={
          session === null ? (
            <Navigate to="/login" replace />
          ) : session.user.mustChangePassword ? (
            <Navigate to="/cambiar-clave" replace />
          ) : session.user.role === "ADMINISTRATIVO" ? (
            <StudentReportsPage />
          ) : (
            <Navigate to="/inicio" replace />
          )
        }
      />
      <Route
        path="/dashboards"
        element={
          session === null ? (
            <Navigate to="/login" replace />
          ) : session.user.mustChangePassword ? (
            <Navigate to="/cambiar-clave" replace />
          ) : session.user.role === "ADMINISTRATIVO" ? (
            <Suspense fallback={<p className="p-8 text-sm text-ink/65">Cargando dashboards...</p>}>
              <DashboardPage />
            </Suspense>
          ) : (
            <Navigate to="/inicio" replace />
          )
        }
      />
      <Route
        path="/bandeja-desarrollo"
        element={
          import.meta.env.DEV && session?.user.role === "ADMINISTRATIVO" && !session.user.mustChangePassword ? (
            <OutboxPage />
          ) : session === null ? (
            <Navigate to="/login" replace />
          ) : (
            <Navigate to="/inicio" replace />
          )
        }
      />
      <Route
        path="/auditoria"
        element={
          session === null ? (
            <Navigate to="/login" replace />
          ) : session.user.mustChangePassword ? (
            <Navigate to="/cambiar-clave" replace />
          ) : session.user.role === "ADMINISTRATIVO" ? (
            <AuditLogPage />
          ) : (
            <Navigate to="/inicio" replace />
          )
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
