import Database from "better-sqlite3";

export type RepositoryRow = Record<string, unknown>;
export type RepositoryValue = string | number | null;
export type RepositoryRecord = Record<string, RepositoryValue>;

export interface IdentifiedEntity {
  id: string;
}

export abstract class BaseRepository<T extends IdentifiedEntity> {
  private upsertStatement?: Database.Statement<unknown[]>;

  protected constructor(
    protected readonly database: Database.Database,
    private readonly tableName: string,
    private readonly hydrate: (row: RepositoryRow) => T,
    private readonly serialize: (entity: T) => RepositoryRecord
  ) {
    if (!/^[a-z_]+$/.test(tableName)) {
      throw new Error("Nombre de tabla no válido para el repositorio.");
    }
  }

  findById(id: string): T | undefined {
    const row = this.database
      .prepare<[string], RepositoryRow>(`SELECT * FROM ${this.tableName} WHERE id = ?`)
      .get(id);
    return row === undefined ? undefined : this.hydrate(row);
  }

  findAll(limit = 50, offset = 0): T[] {
    this.validatePagination(limit, offset);

    const rows = this.database
      .prepare<[number, number], RepositoryRow>(
        `SELECT * FROM ${this.tableName} ORDER BY id ASC LIMIT ? OFFSET ?`
      )
      .all(limit, offset);
    return rows.map((row) => this.mapRow(row));
  }

  save(entity: T): T {
    const record = this.serialize(entity);
    const fields = Object.keys(record);
    if (typeof record.id !== "string" || fields.length < 2) {
      throw new TypeError("El registro debe tener un identificador y al menos un campo.");
    }

    if (this.upsertStatement === undefined) {
      if (fields.some((field) => !/^[a-z_]+$/.test(field))) {
        throw new Error("El registro contiene un nombre de columna no válido.");
      }
      const columns = fields.map((field) => `"${field}"`).join(", ");
      const placeholders = fields.map(() => "?").join(", ");
      const updates = fields
        .filter((field) => field !== "id")
        .map((field) => `"${field}" = excluded."${field}"`)
        .join(", ");
      this.upsertStatement = this.database.prepare<unknown[]>(
        `INSERT INTO ${this.tableName} (${columns}) VALUES (${placeholders}) ` +
          `ON CONFLICT(id) DO UPDATE SET ${updates}`
      );
    }

    this.upsertStatement.run(...fields.map((field) => record[field]));
    return entity;
  }

  delete(id: string): boolean {
    const result = this.database.prepare<[string]>(`DELETE FROM ${this.tableName} WHERE id = ?`).run(id);
    return result.changes > 0;
  }

  protected mapRow(row: RepositoryRow): T {
    return this.hydrate(row);
  }

  protected validatePagination(limit: number, offset: number): void {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError("El tamaño de página debe estar entre 1 y 100.");
    }
    if (!Number.isSafeInteger(offset) || offset < 0) {
      throw new RangeError("El desplazamiento de página no puede ser negativo.");
    }
  }
}

export function stringValue(row: RepositoryRow, field: string): string {
  const value = row[field];
  if (typeof value !== "string") {
    throw new TypeError(`El campo ${field} no contiene texto.`);
  }
  return value;
}

export function numberValue(row: RepositoryRow, field: string): number {
  const value = row[field];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`El campo ${field} no contiene un número válido.`);
  }
  return value;
}

export function booleanValue(row: RepositoryRow, field: string): boolean {
  const value = numberValue(row, field);
  if (value !== 0 && value !== 1) {
    throw new TypeError(`El campo ${field} no contiene un booleano válido.`);
  }
  return value === 1;
}

export function nullableStringValue(row: RepositoryRow, field: string): string | null {
  const value = row[field];
  if (value === null) {
    return null;
  }
  if (typeof value !== "string") {
    throw new TypeError(`El campo ${field} no contiene texto ni un valor nulo.`);
  }
  return value;
}

export function stringArrayValue(row: RepositoryRow, field: string): string[] {
  const value = JSON.parse(stringValue(row, field)) as unknown;
  if (!Array.isArray(value) || !value.every((item: unknown) => typeof item === "string")) {
    throw new TypeError(`El campo ${field} no contiene una lista de textos válida.`);
  }
  return value;
}
