import { afterEach, describe, expect, it } from "vitest";
import type Database from "better-sqlite3";
import { createAuthDependencies } from "./auth-config.js";
import { ConnectionPoolConfig, createDatabase } from "../database/connection-pool-config.js";

describe("authentication configuration", () => {
  let database: Database.Database | undefined;

  afterEach(() => {
    database?.close();
    database = undefined;
  });

  it("rejects the example JWT secret and accepts a configured secret", () => {
    const testDatabase = createDatabase(new ConnectionPoolConfig(":memory:", 5_000));
    database = testDatabase;
    expect(() =>
      createAuthDependencies(testDatabase, { JWT_SECRET: "replace-this-with-a-long-random-secret" })
    ).toThrow("Debes reemplazar el valor de ejemplo");
    expect(() =>
      createAuthDependencies(testDatabase, { JWT_SECRET: "generated-test-secret-with-32-characters" })
    ).not.toThrow();
  });
});
