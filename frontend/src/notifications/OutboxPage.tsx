import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

interface OutboxMessage {
  id: string;
  to: string;
  subject: string;
  body: string;
  status: "PENDING" | "SENT" | "FAILED";
  attempts: number;
  createdAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isOutboxMessage(value: unknown): value is OutboxMessage {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.to === "string" &&
    typeof value.subject === "string" &&
    typeof value.body === "string" &&
    (value.status === "PENDING" || value.status === "SENT" || value.status === "FAILED") &&
    typeof value.attempts === "number" &&
    typeof value.createdAt === "string"
  );
}

export function OutboxPage() {
  const { session } = useAuth();
  const [messages, setMessages] = useState<OutboxMessage[]>([]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (session === null) return;
    let active = true;
    async function loadOutbox() {
      try {
        const response = await fetch("/dev/outbox", {
          headers: { Authorization: `Bearer ${session?.accessToken}` }
        });
        const payload: unknown = await response.json();
        if (!response.ok) {
          const message = isRecord(payload) && typeof payload.error === "string"
            ? payload.error
            : "No fue posible consultar la bandeja.";
          throw new Error(message);
        }
        if (!isRecord(payload) || !Array.isArray(payload.items) || !payload.items.every(isOutboxMessage)) {
          throw new Error("El servidor devolvió mensajes con un formato no válido.");
        }
        if (active) setMessages(payload.items);
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "No fue posible consultar la bandeja.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void loadOutbox();
    return () => { active = false; };
  }, [session]);

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-cream px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-indigo/75 hover:text-indigo" to="/inicio">
          <ArrowLeft size={16} aria-hidden="true" /> Volver al inicio
        </Link>
        <header className="mt-7">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-terracotta">Solo desarrollo</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-indigo sm:text-4xl">Bandeja de correos</h1>
          <p className="mt-3 leading-7 text-ink/70">
            Esta bandeja contiene credenciales temporales. No está disponible en producción; limita su acceso a personal administrativo.
          </p>
        </header>
        <section aria-label="Correos de credenciales" className="mt-8 space-y-4">
          {isLoading ? (
            <p aria-live="polite" className="rounded-2xl bg-white p-6 text-sm text-ink/70" role="status">
              Cargando mensajes...
            </p>
          ) : error !== "" ? (
            <p className="rounded-2xl bg-white p-6 text-sm text-red-800" role="alert">{error}</p>
          ) : messages.length === 0 ? (
            <p aria-live="polite" className="rounded-2xl bg-white p-6 text-sm text-ink/70" role="status">
              Aún no hay mensajes en la bandeja.
            </p>
          ) : messages.map((message) => (
            <article className="rounded-2xl bg-white p-6 shadow-sm" key={message.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-indigo">{message.subject}</h2>
                  <p className="mt-1 break-all text-sm text-ink/70">Para: {message.to}</p>
                </div>
                <span className="rounded-full bg-indigo/5 px-3 py-1 text-xs font-semibold">{message.status} · {message.attempts} intento(s)</span>
              </div>
              <pre className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-cream p-4 font-sans text-sm leading-6">{message.body}</pre>
              <p className="mt-3 text-xs text-ink/70">{new Date(message.createdAt).toLocaleString("es-CO")}</p>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
