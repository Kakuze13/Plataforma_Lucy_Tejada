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

Fase 0: estructura inicial del monorepo, configuración de desarrollo y endpoint de salud. La base de datos, autenticación y flujos funcionales se implementarán en sus fases correspondientes. El comando `npm run seed` informa que aún no está disponible hasta implementar el esquema en la Fase 1.

Consulta los [supuestos actuales](./docs/SUPUESTOS.md) y las [tácticas pendientes](./docs/TACTICAS_PENDIENTES.md).
