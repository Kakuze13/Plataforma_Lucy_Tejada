import { useState, type FormEvent } from "react";
import { ArrowLeft, KeyRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const session = await login(identifier, password);
      navigate(session.user.mustChangePassword ? "/cambiar-clave" : "/inicio", { replace: true });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No fue posible iniciar sesión.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-screen items-center justify-center bg-cream px-5 py-10 text-ink">
      <section className="w-full max-w-md rounded-3xl bg-white p-7 shadow-xl shadow-indigo/10 sm:p-9">
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-indigo/75 hover:text-indigo" to="/">
          <ArrowLeft size={16} aria-hidden="true" /> Volver al inicio
        </Link>
        <div className="mt-8 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo text-white">
          <KeyRound size={22} aria-hidden="true" />
        </div>
        <p className="mt-6 text-sm font-bold uppercase tracking-[0.16em] text-terracotta">Tu espacio cultural</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-indigo">Ingresar a la plataforma</h1>
        <p className="mt-3 text-sm leading-6 text-ink/70">
          Usa tu usuario o correo y la clave asignada por el Centro Cultural.
        </p>

        <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="identifier">Usuario o correo</label>
            <input
              autoComplete="username"
              className="w-full rounded-xl border border-ink/20 px-4 py-3 outline-none transition focus:border-indigo focus:ring-2 focus:ring-indigo/20"
              id="identifier"
              onChange={(event) => setIdentifier(event.target.value)}
              required
              value={identifier}
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="password">Clave</label>
            <input
              autoComplete="current-password"
              className="w-full rounded-xl border border-ink/20 px-4 py-3 outline-none transition focus:border-indigo focus:ring-2 focus:ring-indigo/20"
              id="password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </div>
          {error !== "" && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
              {error}
            </p>
          )}
          <button
            className="w-full rounded-full bg-indigo px-5 py-3.5 font-semibold text-white transition hover:bg-indigo/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? "Ingresando..." : "Ingresar"}
          </button>
        </form>
      </section>
    </main>
  );
}
