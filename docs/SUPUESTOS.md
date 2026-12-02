# Supuestos

## Fase 0

- Se usa el stack predeterminado del documento rector: React, Vite, TypeScript y Tailwind CSS para la SPA; Node.js, Express y TypeScript para la API.
- El monorepo usa npm workspaces. La SPA se sirve en `http://localhost:5173` y la API en `http://localhost:3001` durante el desarrollo.
- La configuración local se lee desde `.env`; `.env.example` documenta los valores iniciales y no contiene secretos válidos.
- La selección y configuración concreta de SQLite se realizará en la Fase 1.
- El formulario público de preinscripción no se habilita en esta fase; la matrícula administrativa sigue siendo el flujo previsto.
- La carga de datos semilla queda pendiente de la Fase 1, cuando exista el esquema de base de datos.
