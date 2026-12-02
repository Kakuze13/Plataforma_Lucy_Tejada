# Supuestos

## Fase 0

- Se usa el stack predeterminado del documento rector: React, Vite, TypeScript y Tailwind CSS para la SPA; Node.js, Express y TypeScript para la API.
- El monorepo usa npm workspaces. La SPA se sirve en `http://localhost:5173` y la API en `http://localhost:3001` durante el desarrollo.
- La configuración local se lee desde `.env`; `.env.example` documenta los valores iniciales y no contiene secretos válidos.
- Se usa SQLite local mediante `better-sqlite3`; la ruta de la base se configura en `.env`.
- El formulario público de preinscripción no se habilita en esta fase; la matrícula administrativa sigue siendo el flujo previsto.
- La carga de datos semilla se habilita junto con el esquema en la Fase 1.

## Fase 1

- Se usa `better-sqlite3` con una conexión local por proceso. SQLite no ofrece un pool de conexiones equivalente al de un servidor cliente; `ConnectionPoolConfig` centraliza la ruta y el tiempo de espera/bloqueo, sin simular un pool.
- Los datos semilla representan información ficticia. Los correos usan el dominio reservado `example.test`, los documentos tienen prefijo `DEMO` y los usuarios no tienen clave configurada (`password_hash` es nulo) hasta implementar autenticación en la Fase 2.
- Las clases se generan para septiembre, octubre y noviembre de 2026 como un conjunto estable y repetible para demostraciones.
