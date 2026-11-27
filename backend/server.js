import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { closeDatabase, getDatabase, initializeDatabase } from './db.js';
import { deleteResolvedItem } from './items.js';
import { seedSampleItems } from './sample-data.js';
import {
  createSession,
  expiredSessionCookie,
  hashPassword,
  hashSessionToken,
  readSessionCookie,
  sessionCookie,
  verifyPassword
} from './auth.js';
import {
  isClaimReviewStatus,
  isItemStatus,
  isUuid,
  normalizeEmail,
  validateClaim,
  validateLogin,
  validateRegistration,
  validateReport
} from './validation.js';

const app = express();
const port = Number(process.env.PORT || 3001);
const database = getDatabase();
const clientBuildDirectory = resolve(process.cwd(), 'dist');

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());
app.use(express.json({ limit: '2mb' }));
app.use(express.static(clientBuildDirectory));

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Try again later.' }
});

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function publicUser(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    avatar: ''
  };
}

function publicItem(row) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    type: row.type,
    title: row.title,
    category: row.category,
    location: row.location,
    reportedAt: row.reported_at,
    status: row.status,
    description: row.description,
    ownerName: row.owner_name,
    imageUri: row.image_uri || undefined,
    reward: row.reward || undefined
  };
}

function publicClaim(row) {
  return {
    id: row.id,
    itemId: row.item_id,
    claimantName: row.claimant_name,
    claimantEmail: row.claimant_email,
    message: row.message,
    status: row.status,
    submittedAt: row.submitted_at
  };
}

const itemSelect = `
  SELECT items.id, items.owner_id, items.type, items.title, items.category,
         items.location, items.reported_at, items.status, items.description,
         items.image_uri, items.reward, users.full_name AS owner_name
  FROM items
  JOIN users ON users.id = items.owner_id`;

const claimSelect = `
  SELECT claims.id, claims.item_id, claims.message, claims.status,
         claims.submitted_at, users.full_name AS claimant_name,
         users.email AS claimant_email
  FROM claims
  JOIN users ON users.id = claims.claimant_id`;

function requireAuth(request, response, next) {
  const token = readSessionCookie(request);
  if (!token) {
    response.status(401).json({ error: 'Sign in to continue.' });
    return;
  }

  const row = database.prepare(
    `SELECT users.id, users.full_name, users.email, users.role
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = ? AND sessions.expires_at > ?`
  ).get(hashSessionToken(token), Date.now());
  if (!row) {
    response.setHeader('Set-Cookie', expiredSessionCookie());
    response.status(401).json({ error: 'Your session has expired. Sign in again.' });
    return;
  }

  request.user = publicUser(row);
  next();
}

function requireAdmin(request, response, next) {
  if (request.user?.role !== 'admin') {
    response.status(403).json({ error: 'Administrator access is required.' });
    return;
  }
  next();
}

function isUniqueConstraint(error) {
  return error.code?.startsWith('ERR_SQLITE_CONSTRAINT_UNIQUE') ||
    error.message?.includes('UNIQUE constraint failed');
}

function rollbackIfNeeded(inTransaction) {
  if (inTransaction) database.exec('ROLLBACK');
}

app.get('/api/health', (_request, response) => {
  database.prepare('SELECT 1').get();
  response.json({ status: 'ok' });
});

app.post('/api/auth/register', authRateLimit, async (request, response) => {
  const parsed = validateRegistration(request.body);
  if (parsed.error) throw new HttpError(400, parsed.error);

  const passwordHash = await hashPassword(parsed.value.password);
  let inTransaction = false;
  try {
    database.exec('BEGIN IMMEDIATE');
    inTransaction = true;
    const user = {
      id: randomUUID(),
      full_name: parsed.value.fullName,
      email: parsed.value.email,
      role: 'student'
    };
    database.prepare(
      'INSERT INTO users (id, full_name, email, password_hash) VALUES (?, ?, ?, ?)'
    ).run(user.id, user.full_name, user.email, passwordHash);
    const token = createSession(database, user.id);
    database.exec('COMMIT');
    inTransaction = false;
    response.setHeader('Set-Cookie', sessionCookie(token));
    response.status(201).json(publicUser(user));
  } catch (error) {
    rollbackIfNeeded(inTransaction);
    if (isUniqueConstraint(error)) throw new HttpError(409, 'An account with that email already exists.');
    throw error;
  }
});

app.post('/api/auth/login', authRateLimit, async (request, response) => {
  const parsed = validateLogin(request.body);
  if (parsed.error) throw new HttpError(400, parsed.error);

  const row = database.prepare(
    'SELECT id, full_name, email, role, password_hash FROM users WHERE email = ?'
  ).get(parsed.value.email);
  if (!row || !(await verifyPassword(parsed.value.password, row.password_hash))) {
    throw new HttpError(401, 'Email or password is incorrect.');
  }

  let inTransaction = false;
  try {
    database.exec('BEGIN IMMEDIATE');
    inTransaction = true;
    const token = createSession(database, row.id);
    database.exec('COMMIT');
    inTransaction = false;
    response.setHeader('Set-Cookie', sessionCookie(token));
    response.json(publicUser(row));
  } catch (error) {
    rollbackIfNeeded(inTransaction);
    throw error;
  }
});

app.post('/api/auth/logout', (request, response) => {
  const token = readSessionCookie(request);
  if (token) {
    database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashSessionToken(token));
  }
  response.setHeader('Set-Cookie', expiredSessionCookie());
  response.status(204).end();
});

app.get('/api/auth/me', requireAuth, (request, response) => {
  response.json(request.user);
});

app.get('/api/items', (_request, response) => {
  const rows = database.prepare(
    `${itemSelect} ORDER BY items.reported_at DESC, items.created_at DESC`
  ).all();
  response.json(rows.map(publicItem));
});

app.post('/api/items', requireAuth, (request, response) => {
  const parsed = validateReport(request.body);
  if (parsed.error) throw new HttpError(400, parsed.error);
  const { type, title, category, location, description, reward, imageUri } = parsed.value;
  const id = randomUUID();
  database.prepare(
    `INSERT INTO items (id, owner_id, type, title, category, location, description, reward, image_uri)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, request.user.id, type, title, category, location, description, reward, imageUri);
  const item = database.prepare(`${itemSelect} WHERE items.id = ?`).get(id);
  response.status(201).json(publicItem(item));
});

app.get('/api/claims', requireAuth, (request, response) => {
  const query = request.user.role === 'admin'
    ? `${claimSelect} ORDER BY claims.submitted_at DESC, claims.created_at DESC`
    : `${claimSelect} WHERE claims.claimant_id = ? ORDER BY claims.submitted_at DESC, claims.created_at DESC`;
  const rows = request.user.role === 'admin'
    ? database.prepare(query).all()
    : database.prepare(query).all(request.user.id);
  response.json(rows.map(publicClaim));
});

app.post('/api/items/:itemId/claims', requireAuth, (request, response) => {
  if (!isUuid(request.params.itemId)) throw new HttpError(400, 'The report ID is invalid.');
  const parsed = validateClaim(request.body);
  if (parsed.error) throw new HttpError(400, parsed.error);

  let inTransaction = false;
  try {
    database.exec('BEGIN IMMEDIATE');
    inTransaction = true;
    const item = database.prepare(
      'SELECT id, owner_id, type, status FROM items WHERE id = ?'
    ).get(request.params.itemId);
    if (!item) throw new HttpError(404, 'The selected report was not found.');
    if (item.owner_id === request.user.id) {
      throw new HttpError(400, 'You cannot submit a claim on your own report.');
    }
    if (item.type !== 'found' || item.status !== 'open') {
      throw new HttpError(409, 'This report is not accepting claims.');
    }

    const id = randomUUID();
    database.prepare('INSERT INTO claims (id, item_id, claimant_id, message) VALUES (?, ?, ?, ?)')
      .run(id, request.params.itemId, request.user.id, parsed.value.message);
    const row = database.prepare(
      `${claimSelect} WHERE claims.id = ?`
    ).get(id);
    database.exec('COMMIT');
    inTransaction = false;
    response.status(201).json(publicClaim(row));
  } catch (error) {
    rollbackIfNeeded(inTransaction);
    if (isUniqueConstraint(error)) throw new HttpError(409, 'You have already submitted a claim for this report.');
    throw error;
  }
});

app.patch('/api/admin/claims/:claimId', requireAuth, requireAdmin, (request, response) => {
  if (!isUuid(request.params.claimId)) throw new HttpError(400, 'The claim ID is invalid.');
  const status = request.body?.status;
  if (!isClaimReviewStatus(status)) throw new HttpError(400, 'Choose approved or rejected for the claim status.');

  let inTransaction = false;
  try {
    database.exec('BEGIN IMMEDIATE');
    inTransaction = true;
    const claim = database.prepare(
      'SELECT id, item_id, status FROM claims WHERE id = ?'
    ).get(request.params.claimId);
    if (!claim) throw new HttpError(404, 'The selected claim was not found.');
    if (claim.status !== 'pending') throw new HttpError(409, 'This claim has already been reviewed.');

    if (status === 'approved') {
      const item = database.prepare('SELECT status FROM items WHERE id = ?').get(claim.item_id);
      if (!item || !['open', 'in-review'].includes(item.status)) {
        throw new HttpError(409, 'This report is no longer available to claim.');
      }
    }

    database.prepare('UPDATE claims SET status = ? WHERE id = ?').run(status, claim.id);
    if (status === 'approved') {
      database.prepare("UPDATE items SET status = 'claimed' WHERE id = ?").run(claim.item_id);
    }
    database.exec('COMMIT');
    inTransaction = false;
    response.json({ id: claim.id, status, itemId: claim.item_id });
  } catch (error) {
    rollbackIfNeeded(inTransaction);
    throw error;
  }
});

app.patch('/api/admin/items/:itemId/status', requireAuth, requireAdmin, (request, response) => {
  if (!isUuid(request.params.itemId)) throw new HttpError(400, 'The report ID is invalid.');
  const status = request.body?.status;
  if (!isItemStatus(status)) throw new HttpError(400, 'Choose a valid report status.');

  const update = database.prepare('UPDATE items SET status = ? WHERE id = ?')
    .run(status, request.params.itemId);
  if (update.changes === 0) throw new HttpError(404, 'The selected report was not found.');
  const updated = database.prepare(`${itemSelect} WHERE items.id = ?`).get(request.params.itemId);
  response.json(publicItem(updated));
});

app.delete('/api/admin/items/:itemId', requireAuth, requireAdmin, (request, response) => {
  if (!isUuid(request.params.itemId)) throw new HttpError(400, 'The report ID is invalid.');
  const result = deleteResolvedItem(database, request.params.itemId);
  if (result === 'not-found') throw new HttpError(404, 'The selected report was not found.');
  if (result === 'not-resolved') {
    throw new HttpError(409, 'Only resolved reports can be deleted.');
  }
  response.status(204).end();
});

app.use((request, response, next) => {
  if (request.path.startsWith('/api')) {
    next(new HttpError(404, 'API endpoint not found.'));
    return;
  }
  response.sendFile(resolve(clientBuildDirectory, 'index.html'), (error) => {
    if (error) next(error);
  });
});

app.use((error, _request, response, _next) => {
  if (response.headersSent) return;
  if (error instanceof SyntaxError && 'body' in error) {
    response.status(400).json({ error: 'Request body must be valid JSON.' });
    return;
  }
  if (error.status) {
    response.status(error.status).json({ error: error.message });
    return;
  }
  console.error('API request failed:', error);
  response.status(500).json({ error: 'The server could not complete the request.' });
});

async function ensureConfiguredAdmin() {
  const email = normalizeEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD;
  const parsed = validateRegistration({ fullName: 'Campus Administrator', email, password });
  if (parsed.error) {
    throw new Error(`Configure ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters: ${parsed.error}`);
  }

  const existing = database.prepare('SELECT role FROM users WHERE email = ?').get(email);
  if (existing) {
    if (existing.role !== 'admin') {
      throw new Error('ADMIN_EMAIL already belongs to a non-administrator account.');
    }
    return;
  }

  const passwordHash = await hashPassword(password);
  database.prepare(
    `INSERT INTO users (id, full_name, email, password_hash, role)
     VALUES (?, 'Campus Administrator', ?, ?, 'admin')`
  ).run(randomUUID(), email, passwordHash);
}

initializeDatabase();
await ensureConfiguredAdmin();
const seededItems = await seedSampleItems(database);
if (seededItems) console.log(`Added ${seededItems} starter reports to the empty database.`);
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`UCC Found listening on port ${port}`);
});

async function shutdown() {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  closeDatabase();
}

process.once('SIGINT', () => { void shutdown(); });
process.once('SIGTERM', () => { void shutdown(); });
