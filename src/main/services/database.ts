import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createRequire } from 'node:module';
import initSqlJs, { Database, SqlJsStatic } from 'sql.js';

type QueryParams = unknown[] | Record<string, unknown>;

const require = createRequire(import.meta.url);

const CREATE_SCHEMA = `
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    priority TEXT NOT NULL,
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS focus_sessions (
    id TEXT PRIMARY KEY,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    status TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS attention_samples (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    captured_at TEXT NOT NULL,
    app_name TEXT NOT NULL,
    window_title TEXT NOT NULL,
    classifier_source TEXT NOT NULL,
    auto_task_id TEXT,
    final_task_id TEXT,
    status TEXT NOT NULL,
    confidence REAL NOT NULL,
    alert_shown INTEGER NOT NULL DEFAULT 0,
    rationale TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS learned_rules (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    app_name TEXT NOT NULL,
    window_title_pattern TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_used_at TEXT NOT NULL,
    match_count INTEGER NOT NULL DEFAULT 1
  );

  CREATE UNIQUE INDEX IF NOT EXISTS learned_rules_unique
    ON learned_rules(task_id, app_name, window_title_pattern);

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`;

export class DatabaseClient {
  private static sqlPromise: Promise<SqlJsStatic> | null = null;
  private db: Database | null = null;
  private readonly dbFilePath: string;
  private persistChain: Promise<void> = Promise.resolve();

  constructor(dbFilePath: string) {
    this.dbFilePath = dbFilePath;
  }

  async init(): Promise<void> {
    const SQL = await this.getSqlJs();
    await mkdir(dirname(this.dbFilePath), { recursive: true });

    try {
      const buffer = await readFile(this.dbFilePath);
      this.db = new SQL.Database(buffer);
    } catch {
      this.db = new SQL.Database();
    }

    this.db.exec(CREATE_SCHEMA);
    await this.persist();
  }

  async run(sql: string, params: QueryParams = []): Promise<void> {
    const db = this.ensureDb();
    db.run(sql, params as never);
    await this.persist();
  }

  async get<T>(sql: string, params: QueryParams = []): Promise<T | null> {
    const rows = await this.all<T>(sql, params);
    return rows[0] ?? null;
  }

  async all<T>(sql: string, params: QueryParams = []): Promise<T[]> {
    const db = this.ensureDb();
    const statement = db.prepare(sql, params as never);
    const rows: T[] = [];

    try {
      while (statement.step()) {
        rows.push(statement.getAsObject() as T);
      }
    } finally {
      statement.free();
    }

    return rows;
  }

  async close(): Promise<void> {
    await this.persist();
    this.db?.close();
    this.db = null;
  }

  private async persist(): Promise<void> {
    const db = this.ensureDb();
    const data = Buffer.from(db.export());

    this.persistChain = this.persistChain.then(async () => {
      await writeFile(this.dbFilePath, data);
    });

    await this.persistChain;
  }

  private ensureDb(): Database {
    if (!this.db) {
      throw new Error('Database has not been initialized.');
    }

    return this.db;
  }

  private getSqlJs(): Promise<SqlJsStatic> {
    if (!DatabaseClient.sqlPromise) {
      DatabaseClient.sqlPromise = initSqlJs({
        locateFile: (file: string) => {
          if (file === 'sql-wasm.wasm') {
            return require.resolve('sql.js/dist/sql-wasm.wasm');
          }

          return file;
        }
      });
    }

    if (!DatabaseClient.sqlPromise) {
      throw new Error('Unable to initialize sql.js.');
    }

    return DatabaseClient.sqlPromise;
  }
}
