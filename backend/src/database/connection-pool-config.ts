import { existsSync, mkdirSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import dotenv from "dotenv";
import { z } from "zod";
import { schema } from "./schema.js";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../");
const envFile = resolve(projectRoot, ".env");

if (existsSync(envFile)) {
  dotenv.config({ path: envFile });
}

const environmentSchema = z.object({
  DATABASE_PATH: z.string().min(1).default("./data/lucy-tejada.sqlite"),
  SQLITE_BUSY_TIMEOUT_MS: z.coerce.number().int().min(0).max(60_000).default(5_000)
});

export class ConnectionPoolConfig {
  readonly databasePath: string;
  readonly busyTimeoutMs: number;

  constructor(databasePath: string, busyTimeoutMs: number) {
    this.databasePath =
      databasePath === ":memory:"
        ? databasePath
        : isAbsolute(databasePath)
          ? databasePath
          : resolve(projectRoot, databasePath);
    this.busyTimeoutMs = busyTimeoutMs;
  }

  static fromEnvironment(environment: NodeJS.ProcessEnv = process.env): ConnectionPoolConfig {
    const config = environmentSchema.parse(environment);
    return new ConnectionPoolConfig(config.DATABASE_PATH, config.SQLITE_BUSY_TIMEOUT_MS);
  }
}

export function createDatabase(
  config: ConnectionPoolConfig = ConnectionPoolConfig.fromEnvironment()
): Database.Database {
  if (config.databasePath !== ":memory:") {
    mkdirSync(dirname(config.databasePath), { recursive: true });
  }

  const database = new Database(config.databasePath, { timeout: config.busyTimeoutMs });
  database.pragma("foreign_keys = ON");
  database.pragma(`busy_timeout = ${config.busyTimeoutMs}`);
  database.pragma("journal_mode = WAL");
  database.exec(schema);
  return database;
}
