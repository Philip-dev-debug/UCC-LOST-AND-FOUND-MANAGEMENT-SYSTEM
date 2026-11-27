import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { closeDatabase, getDatabase, initializeDatabase } from './db.js';
import { hashPassword } from './auth.js';
import { normalizeEmail } from './validation.js';

const email = normalizeEmail(process.env.ADMIN_EMAIL);
const password = process.env.ADMIN_PASSWORD;

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length < 12) {
  console.error('Set a valid ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters in .env.');
  process.exitCode = 1;
} else {
  try {
    const database = getDatabase();
    initializeDatabase();
    const passwordHash = await hashPassword(password);
    database.exec('BEGIN IMMEDIATE');
    try {
      const admin = database.prepare(
        `INSERT INTO users (id, full_name, email, password_hash, role)
         VALUES (?, 'Campus Administrator', ?, ?, 'admin')
         ON CONFLICT (email) DO UPDATE SET password_hash = excluded.password_hash, role = 'admin'
         RETURNING id`
      ).get(randomUUID(), email, passwordHash);
      database.prepare('DELETE FROM sessions WHERE user_id = ?').run(admin.id);
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
    console.log(`Administrator account is ready for ${email}.`);
  } catch (error) {
    console.error('Could not create the administrator account:', error.message);
    process.exitCode = 1;
  } finally {
    closeDatabase();
  }
}
