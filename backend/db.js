import 'dotenv/config';
import { mkdirSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';

const sqliteSchemaPath = fileURLToPath(new URL('./schema.sql', import.meta.url));
const postgresSchemaPath = fileURLToPath(new URL('./schema.postgres.sql', import.meta.url));

export function createDatabase(path = process.env.DATABASE_PATH || './data/ucc-lost-found.sqlite') {
  const resolvedPath = path === ':memory:' ? path : resolve(path);
  if (resolvedPath !== ':memory:') mkdirSync(dirname(resolvedPath), { recursive: true });

  const database = new DatabaseSync(resolvedPath);
  database.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return database;
}

function postgresPlaceholders(sql) {
  let parameterIndex = 0;
  return sql.replace(/\?/g, () => `$${++parameterIndex}`);
}

class PostgresDatabase {
  constructor(queryable, pool = null) {
    this.queryable = queryable;
    this.pool = pool;
  }

  prepare(sql) {
    const query = postgresPlaceholders(sql);
    return {
      get: async (...parameters) => (await this.queryable.query(query, parameters)).rows[0],
      all: async (...parameters) => (await this.queryable.query(query, parameters)).rows,
      run: async (...parameters) => {
        const result = await this.queryable.query(query, parameters);
        return { changes: result.rowCount };
      }
    };
  }

  exec(sql) {
    return this.queryable.query(sql);
  }

  async transaction(callback) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(new PostgresDatabase(client));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async close() {
    if (this.pool) await this.pool.end();
  }
}

class SqliteDatabase {
  constructor(database) {
    this.database = database;
    this.transactionTail = Promise.resolve();
    this.transactionActive = false;
    this.transactionFinished = Promise.resolve();
  }

  runWhenAvailable(operation) {
    if (!this.transactionActive) return operation();
    return this.transactionFinished.then(() => this.runWhenAvailable(operation));
  }

  prepare(sql) {
    return {
      get: (...parameters) => this.runWhenAvailable(() => this.database.prepare(sql).get(...parameters)),
      all: (...parameters) => this.runWhenAvailable(() => this.database.prepare(sql).all(...parameters)),
      run: (...parameters) => this.runWhenAvailable(() => this.database.prepare(sql).run(...parameters))
    };
  }

  exec(sql) {
    return this.runWhenAvailable(() => this.database.exec(sql));
  }

  async transaction(callback) {
    const previousTransaction = this.transactionTail;
    let releaseTransaction;
    this.transactionTail = new Promise((resolve) => { releaseTransaction = resolve; });
    await previousTransaction;

    let finishTransaction;
    this.transactionFinished = new Promise((resolve) => { finishTransaction = resolve; });
    this.transactionActive = true;
    let began = false;
    try {
      this.database.exec('BEGIN IMMEDIATE');
      began = true;
      const result = await callback(new SqliteTransactionDatabase(this.database));
      this.database.exec('COMMIT');
      began = false;
      return result;
    } catch (error) {
      if (began) this.database.exec('ROLLBACK');
      throw error;
    } finally {
      this.transactionActive = false;
      finishTransaction();
      releaseTransaction();
    }
  }

  async close() {
    await this.transactionTail;
    this.database.close();
  }
}

class SqliteTransactionDatabase {
  constructor(database) {
    this.database = database;
  }

  prepare(sql) {
    const statement = this.database.prepare(sql);
    return {
      get: (...parameters) => statement.get(...parameters),
      all: (...parameters) => statement.all(...parameters),
      run: (...parameters) => statement.run(...parameters)
    };
  }

  exec(sql) {
    return this.database.exec(sql);
  }
}

let sharedDatabase;

export function createPostgresDatabase(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL is required for PostgreSQL.');
  const pool = new pg.Pool({ connectionString, max: 5 });
  return new PostgresDatabase(pool, pool);
}

export function getDatabase() {
  if (!sharedDatabase) {
    sharedDatabase = process.env.DATABASE_URL
      ? createPostgresDatabase()
      : new SqliteDatabase(createDatabase());
  }
  return sharedDatabase;
}

export async function initializeDatabase(target = getDatabase()) {
  const schemaPath = target instanceof PostgresDatabase ? postgresSchemaPath : sqliteSchemaPath;
  const schema = readFileSync(schemaPath, 'utf8');
  if (target instanceof PostgresDatabase) await target.exec(schema);
  else target.exec(schema);
}

export async function withTransaction(target, callback) {
  if (target instanceof PostgresDatabase || target instanceof SqliteDatabase) {
    return target.transaction(callback);
  }
  target.exec('BEGIN IMMEDIATE');
  try {
    const result = await callback(target);
    target.exec('COMMIT');
    return result;
  } catch (error) {
    target.exec('ROLLBACK');
    throw error;
  }
}

export async function closeDatabase(target = getDatabase()) {
  await target.close();
}
