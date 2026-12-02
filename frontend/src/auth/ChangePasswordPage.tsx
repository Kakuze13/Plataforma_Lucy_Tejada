import { useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { useAuth } from "./AuthContext";

export function ChangePasswordPage({ onPasswordChanged }: { onPasswordChanged: () => void }) {
  const { changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (newPassword !== confirmation) {
      setError("Las claves nuevas no coinciden.");
      return;
    }

    setIsSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      onPasswordChanged();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No fue posible cambiar la clave.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-screen items-center justify-center bg-cream px-5 py-10 text-ink">
      <section className="w-full max-w-md rounded-3xl bg-white p-7 shadow-xl shadow-indigo/10 sm:p-9">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber/20 text-indigo">
          <KeyRound size={22} aria-hidden="true" />
        </div>
        <p className="mt-6 text-sm font-bold uppercase tracking-[0.16em] text-terracotta">Primer ingreso</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-indigo">Crea tu clave personal</h1>
        <p className="mt-3 text-sm leading-6 text-ink/70">
          Por seguridad, debes reemplazar la clave temporal antes de continuar.
        </p>

        <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="current-password">Clave actual</label>
            <input
              autoComplete="current-password"
              className="w-full rounded-xl border border-ink/20 px-4 py-3 outline-none transition focus:border-indigo focus:ring-2 focus:ring-indigo/20"
              id="current-password"
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
              type="password"
              value={currentPassword}
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="new-password">Clave nueva</label>
            <input
              autoComplete="new-password"
              aria-describedby="new-password-guidance"
              className="w-full rounded-xl border border-ink/20 px-4 py-3 outline-none transition focus:border-indigo focus:ring-2 focus:ring-indigo/20"
              id="new-password"
              onChange={(event) => setNewPassword(event.target.value)}
              required
              type="password"
              value={newPassword}
            />
            <p className="mt-2 text-xs leading-5 text-ink/65" id="new-password-guidance">
              Mínimo 10 caracteres, con una mayúscula, un número y un carácter especial.
            </p>
          </div>
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="confirmation">Confirmar clave nueva</label>
            <input
              autoComplete="new-password"
              className="w-full rounded-xl border border-ink/20 px-4 py-3 outline-none transition focus:border-indigo focus:ring-2 focus:ring-indigo/20"
              id="confirmation"
              onChange={(event) => setConfirmation(event.target.value)}
              required
              type="password"
              value={confirmation}
            />
          </div>
          {error !== "" && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
              {error}
            </p>
          )}
          <button
            className="w-full rounded-full bg-terracotta px-5 py-3.5 font-semibold text-white transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-terracotta disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? "Actualizando..." : "Guardar clave"}
          </button>
        </form>
      </section>
    </main>
  );
}
