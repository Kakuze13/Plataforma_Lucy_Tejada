import { createDatabase } from "./database/connection-pool-config.js";
import { createApp } from "./app.js";
import { createAuthDependencies } from "./auth/auth-config.js";

const port = Number(process.env.PORT ?? 3001);
const database = createDatabase();
const { authService, tokenProvider } = createAuthDependencies(database);
const app = createApp(database, authService, tokenProvider);

app.listen(port, () => {
  console.log(`API disponible en http://localhost:${port}`);
});
