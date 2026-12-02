# Plataforma de Gestión del Centro Cultural Lucy Tejada

MVP para centralizar la gestión académica y administrativa del Centro Cultural Lucy Tejada, en Pereira, Colombia. La implementación avanza por fases según [Prompt_Maestro_Plataforma_Lucy_Tejada.md](./Prompt_Maestro_Plataforma_Lucy_Tejada.md).

## Requisitos

- Node.js 20 o superior
- npm 10 o superior

## Inicio rápido

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

La aplicación web estará en `http://localhost:5173` y la API en `http://localhost:3001`. Verifica la API en `http://localhost:3001/health`, que debe responder `{"status":"ok"}`.

## Comandos

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Inicia frontend y backend en modo desarrollo. |
| `npm run build` | Compila los espacios de trabajo. |
| `npm run lint` | Ejecuta ESLint. |
| `npm test` | Ejecuta las pruebas disponibles. |
| `npm run seed` | Carga los datos de demostración; se habilita en la Fase 1. |

## Estado

Fase 1 completada: esquema SQLite relacional, repositorios tipados y datos ficticios repetibles (7 programas, 15 grupos, 8 educadores, 120 estudiantes, 390 sesiones, 3.120 registros de asistencia y 240 evaluaciones). Las cuentas de demostración aún no tienen contraseñas; la autenticación y sus credenciales se implementan en la Fase 2.

Consulta los [supuestos actuales](./docs/SUPUESTOS.md) y las [tácticas pendientes](./docs/TACTICAS_PENDIENTES.md).
