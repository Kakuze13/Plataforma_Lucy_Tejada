import { ArrowUpRight, Palette, Theater, Music2 } from "lucide-react";
import { Link } from "react-router-dom";

const programs = [
  { name: "Artes visuales", icon: Palette, iconClass: "bg-terracotta/10 text-terracotta" },
  { name: "Danza", icon: Music2, iconClass: "bg-teal/10 text-teal" },
  { name: "Teatro", icon: Theater, iconClass: "bg-amber/10 text-amber" }
];

export default function App() {
  return (
    <main className="min-h-screen bg-cream text-ink">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
        <Link className="flex items-center gap-3" to="/" aria-label="Centro Cultural Lucy Tejada, inicio">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo text-lg font-bold text-white">
            LT
          </span>
          <span className="text-sm font-semibold leading-tight">
            Centro Cultural
            <br />
            Lucy Tejada
          </span>
        </Link>
        <Link
          className="inline-flex items-center gap-2 rounded-full bg-indigo px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo"
          to="/login"
        >
          Ingresar <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>

      <section className="mx-auto grid max-w-7xl gap-12 px-6 pb-20 pt-12 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:px-10 lg:pb-28 lg:pt-20">
        <div>
          <p className="mb-5 text-sm font-bold uppercase tracking-[0.18em] text-terracotta">
            Cultura que nos conecta · Pereira
          </p>
          <h1 className="max-w-3xl font-display text-5xl font-semibold leading-[1.08] tracking-tight text-indigo sm:text-6xl lg:text-7xl">
            Un espacio para descubrir lo que puedes crear.
          </h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-ink/75">
            Explora tu talento, aprende en comunidad y haz parte de la vida cultural de nuestra ciudad.
          </p>
          <a
            id="acceso"
            className="mt-9 inline-flex items-center gap-3 rounded-full bg-terracotta px-6 py-4 font-semibold text-white transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-terracotta"
            href="#programas"
          >
            Conoce nuestros programas <ArrowUpRight size={18} aria-hidden="true" />
          </a>
        </div>

        <div className="relative rounded-[2rem] bg-indigo p-7 text-white shadow-xl shadow-indigo/15 sm:p-10">
          <div className="absolute -right-4 -top-4 h-20 w-20 rounded-full bg-amber" aria-hidden="true" />
          <p className="relative text-sm font-semibold uppercase tracking-[0.16em] text-white/70">
            Aprende · comparte · crece
          </p>
          <h2 className="relative mt-5 max-w-sm font-display text-3xl font-semibold leading-tight sm:text-4xl">
            El arte también es una forma de encontrarnos.
          </h2>
          <div className="relative mt-10 grid grid-cols-2 gap-3">
            <div className="h-28 rounded-2xl bg-teal sm:h-36" />
            <div className="mt-8 h-28 rounded-2xl bg-terracotta sm:h-36" />
            <div className="-mt-8 h-28 rounded-2xl bg-amber sm:h-36" />
            <div className="h-28 rounded-2xl border border-white/30 bg-white/10 sm:h-36" />
          </div>
        </div>
      </section>

      <section id="programas" className="bg-white px-6 py-16 lg:px-10 lg:py-20">
        <div className="mx-auto max-w-7xl">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-terracotta">Encuentra tu escenario</p>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
            <h2 className="font-display text-3xl font-semibold text-indigo sm:text-4xl">Un lugar para cada expresión.</h2>
            <p className="max-w-md leading-7 text-ink/70">
              Formación artística para explorar nuevas ideas y compartirlas con Pereira.
            </p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {programs.map(({ name, icon: Icon, iconClass }) => (
              <article key={name} className="rounded-3xl border border-ink/10 p-6">
                <span className={`inline-flex rounded-2xl p-3 ${iconClass}`}>
                  <Icon size={22} aria-hidden="true" />
                </span>
                <h3 className="mt-5 text-lg font-semibold text-indigo">{name}</h3>
                <p className="mt-2 text-sm leading-6 text-ink/70">Conoce, practica y desarrolla tu expresión artística.</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-8 text-sm text-ink/65 sm:flex-row sm:justify-between lg:px-10">
        <span>Centro Cultural Lucy Tejada · Pereira, Colombia</span>
        <span>Una plataforma para aprender y crear en comunidad.</span>
      </footer>
    </main>
  );
}
