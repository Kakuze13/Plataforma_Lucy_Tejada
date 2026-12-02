import express from "express";
import { createDatabase } from "./database/connection-pool-config.js";

const app = express();
const port = Number(process.env.PORT ?? 3001);
const database = createDatabase();

app.disable("x-powered-by");
app.use(express.json());

app.get("/health", (_request, response) => {
  database.prepare("SELECT 1").get();
  response.status(200).json({ status: "ok" });
});

app.listen(port, () => {
  console.log(`API disponible en http://localhost:${port}`);
});
