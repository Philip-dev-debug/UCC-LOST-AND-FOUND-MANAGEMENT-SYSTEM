import 'dotenv/config';
import { mkdirSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const schemaPath = fileURLToPath(new URL('./schema.sql', import.meta.url));

export function createDatabase(path = process.env.DATABASE_PATH || './data/ucc-lost-found.sqlite') {
  const resolvedPath = path === ':memory:' ? path : resolve(path);
  if (resolvedPath !== ':memory:') mkdirSync(dirname(resolvedPath), { recursive: true });

  const database = new DatabaseSync(resolvedPath);
  database.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return database;
}

let sharedDatabase;

export function getDatabase() {
  if (!sharedDatabase) sharedDatabase = createDatabase();
  return sharedDatabase;
}

export function initializeDatabase(target = getDatabase()) {
  target.exec(readFileSync(schemaPath, 'utf8'));
}

export function closeDatabase(target = getDatabase()) {
  target.close();
}
