import type { ReactNode } from "react";
import { Link } from "react-router-dom";

function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-display text-xl font-semibold text-indigo">{title}</h2>
      <div className="mt-3 space-y-3 leading-7 text-ink/75">{children}</div>
    </section>
  );
}

function LegalPage({
  title,
  introduction,
  children
}: {
  title: string;
  introduction: string;
  children: ReactNode;
}) {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-cream px-5 py-8 text-ink sm:px-8 lg:px-10">
      <article className="mx-auto max-w-4xl rounded-3xl bg-white p-6 shadow-sm sm:p-10">
        <Link className="inline-flex rounded-sm font-semibold text-indigo underline-offset-4 hover:underline" to="/">
          Volver al inicio
        </Link>
        <header className="mt-7">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-terracotta">
            Centro Cultural Lucy Tejada
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-indigo sm:text-4xl">{title}</h1>
          <p className="mt-4 leading-7 text-ink/75">{introduction}</p>
        </header>
        {children}
        <p className="mt-8 border-t border-ink/10 pt-5 text-sm leading-6 text-ink/70">
          Este contenido informativo no reemplaza la política institucional completa. Antes de operar con datos reales,
          la entidad responsable debe confirmar su razón social, datos de contacto y procedimientos oficiales.
        </p>
      </article>
    </main>
  );
}

export function PrivacyNoticePage() {
  return (
    <LegalPage
      title="Aviso de privacidad"
      introduction="Esta plataforma apoya la gestión académica y administrativa del Centro Cultural Lucy Tejada en Pereira, Colombia. La denominación legal de la entidad responsable y su canal oficial para solicitudes deben ser confirmados por la institución antes de usar datos reales."
    >
      <LegalSection title="Datos y finalidades">
        <p>
          Podemos tratar datos de identificación y contacto, fecha de nacimiento, dirección, barrio, ciudad de origen,
          género y, cuando corresponda, el nombre del acudiente. También se gestionan matrículas, asistencia,
          evaluaciones, credenciales de acceso y registros de auditoría.
        </p>
        <p>
          Estos datos se utilizan para registrar matrículas y cupos, crear y proteger cuentas, coordinar actividades
          educativas, enviar comunicaciones relacionadas con la cuenta y consultar el progreso académico. El acceso
          se limita según el rol asignado en la plataforma.
        </p>
      </LegalSection>

      <LegalSection title="Autorización y datos de menores de edad">
        <p>
          La matrícula requiere autorización previa e informada para las finalidades descritas. Para una persona menor
          de edad, debe obtenerse la autorización de su padre, madre o representante legal, atendiendo al interés
          superior del menor. El personal que registra la matrícula confirma que obtuvo esa autorización.
        </p>
        <p>
          Si no se proporcionan los datos necesarios o la autorización requerida, no será posible completar la
          matrícula en la plataforma.
        </p>
      </LegalSection>

      <LegalSection title="Derechos y solicitudes">
        <p>
          La persona titular, o quien la represente legalmente, puede solicitar consulta, actualización o corrección de
          sus datos, pedir información sobre su uso y solicitar prueba de la autorización. También puede presentar
          reclamos, pedir la revocatoria de la autorización o la supresión cuando proceda conforme a la ley.
        </p>
        <p>
          Para ejercer estos derechos, contacta al personal administrativo del Centro Cultural Lucy Tejada por sus
          canales institucionales. La institución debe publicar aquí el canal oficial y el procedimiento para tramitar
          consultas y reclamos antes del uso real de la plataforma.
        </p>
      </LegalSection>

      <LegalSection title="Conservación y seguridad">
        <p>
          Este MVP no configura un calendario automático de conservación o eliminación. La entidad responsable debe
          definir y publicar los plazos aplicables, junto con las medidas técnicas y organizativas correspondientes.
          La plataforma aplica permisos de acceso según el rol asignado.
        </p>
      </LegalSection>

      <LegalSection title="Normativa de referencia">
        <p>
          Este aviso se orienta por la{" "}
          <a
            className="font-semibold text-indigo underline underline-offset-4"
            href="https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981"
          >
            Ley Estatutaria 1581 de 2012
          </a>{" "}
          y el{" "}
          <a
            className="font-semibold text-indigo underline underline-offset-4"
            href="https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=53646"
          >
            Decreto 1377 de 2013
          </a>
          . La institución debe validar y completar su política de tratamiento de datos personales.
        </p>
      </LegalSection>
    </LegalPage>
  );
}

export function TermsOfUsePage() {
  return (
    <LegalPage
      title="Términos de uso"
      introduction="El acceso a la plataforma está destinado a estudiantes, educadores y personal administrativo autorizados del Centro Cultural Lucy Tejada."
    >
      <LegalSection title="Uso de la cuenta">
        <p>
          Cada cuenta es personal. Mantén tus credenciales en privado, cambia las claves temporales al primer ingreso y
          avisa al personal administrativo si sospechas que otra persona accedió a tu cuenta.
        </p>
        <p>
          Las funciones disponibles dependen del rol asignado. Consulta únicamente la información necesaria para tus
          responsabilidades y no compartas ni descargues datos personales fuera de los fines autorizados.
        </p>
      </LegalSection>

      <LegalSection title="Uso responsable de la información">
        <p>
          No intentes acceder a cuentas, grupos o información que no te corresponden. Registra información exacta y
          utiliza las herramientas académicas y administrativas únicamente para las actividades del Centro Cultural.
        </p>
        <p>
          El tratamiento de datos personales se rige por el{" "}
          <Link className="font-semibold text-indigo underline underline-offset-4" to="/privacidad">
            Aviso de privacidad
          </Link>
          . Si detectas un error o un uso inadecuado, comunícalo al personal administrativo por los canales
          institucionales.
        </p>
      </LegalSection>

      <LegalSection title="Disponibilidad">
        <p>
          La plataforma puede requerir mantenimiento o presentar interrupciones. Para asuntos urgentes de matrícula,
          asistencia o atención académica, utiliza los canales de atención del Centro Cultural.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
