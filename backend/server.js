import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { closeDatabase, getDatabase, initializeDatabase, withTransaction } from './db.js';
import { deleteResolvedItem, parseItemImage, publicItem } from './items.js';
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
app.use(express.json({ limit: '8mb' }));
app.use(express.static(clientBuildDirectory));
app.use('/api', (_request, response, next) => {
  response.setHeader('Cache-Control', 'no-store');
  next();
});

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
         CASE
           WHEN items.image_uri LIKE 'data:image/%'
             THEN '/api/items/' || items.id || '/image'
           ELSE items.image_uri
         END AS image_uri,
         items.reward, users.full_name AS owner_name
  FROM items
  JOIN users ON users.id = items.owner_id`;

const claimSelect = `
  SELECT claims.id, claims.item_id, claims.message, claims.status,
         claims.submitted_at, users.full_name AS claimant_name,
         users.email AS claimant_email
  FROM claims
  JOIN users ON users.id = claims.claimant_id`;

async function requireAuth(request, response, next) {
  const token = readSessionCookie(request);
  if (!token) {
    response.status(401).json({ error: 'Sign in to continue.' });
    return;
  }

  const row = await database.prepare(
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
  return error.code === '23505' ||
    error.code?.startsWith('ERR_SQLITE_CONSTRAINT_UNIQUE') ||
    error.message?.includes('UNIQUE constraint failed');
}

app.get('/api/health', async (_request, response) => {
  await database.prepare('SELECT 1').get();
  response.json({ status: 'ok' });
});

app.post('/api/auth/register', authRateLimit, async (request, response) => {
  const parsed = validateRegistration(request.body);
  if (parsed.error) throw new HttpError(400, parsed.error);

  const passwordHash = await hashPassword(parsed.value.password);
  let token;
  try {
    const user = {
      id: randomUUID(),
      full_name: parsed.value.fullName,
      email: parsed.value.email,
      role: 'student'
    };
    token = await withTransaction(database, async (transaction) => {
      await transaction.prepare(
        'INSERT INTO users (id, full_name, email, password_hash) VALUES (?, ?, ?, ?)'
      ).run(user.id, user.full_name, user.email, passwordHash);
      return createSession(transaction, user.id);
    });
    response.setHeader('Set-Cookie', sessionCookie(token));
    response.status(201).json(publicUser(user));
  } catch (error) {
    if (isUniqueConstraint(error)) {
      throw new HttpError(409, 'An account with that email already exists.');
    }
    throw error;
  }
});

app.post('/api/auth/login', authRateLimit, async (request, response) => {
  const parsed = validateLogin(request.body);
  if (parsed.error) throw new HttpError(400, parsed.error);

  const row = await database.prepare(
    'SELECT id, full_name, email, role, password_hash FROM users WHERE email = ?'
  ).get(parsed.value.email);
  if (!row || !(await verifyPassword(parsed.value.password, row.password_hash))) {
    throw new HttpError(401, 'Email or password is incorrect.');
  }

  const token = await withTransaction(database, (transaction) => createSession(transaction, row.id));
  response.setHeader('Set-Cookie', sessionCookie(token));
  response.json(publicUser(row));
});

app.post('/api/auth/logout', async (request, response) => {
  const token = readSessionCookie(request);
  if (token) {
    await database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashSessionToken(token));
  }
  response.setHeader('Set-Cookie', expiredSessionCookie());
  response.status(204).end();
});

app.get('/api/auth/me', requireAuth, (request, response) => {
  response.json(request.user);
});

app.get('/api/items/:itemId/image', async (request, response) => {
  if (!isUuid(request.params.itemId)) throw new HttpError(400, 'The report ID is invalid.');
  const row = await database.prepare('SELECT image_uri FROM items WHERE id = ?').get(request.params.itemId);
  const image = row ? parseItemImage(row.image_uri) : null;
  if (!image) throw new HttpError(404, 'The report image was not found.');

  response.setHeader('Cache-Control', 'public, max-age=3600');
  response.setHeader('Content-Type', image.contentType);
  response.send(image.body);
});

app.get('/api/items', async (_request, response) => {
  const rows = await database.prepare(
    `${itemSelect} ORDER BY items.reported_at DESC, items.created_at DESC`
  ).all();
  response.json(rows.map(publicItem));
});

app.post('/api/items', requireAuth, async (request, response) => {
  const parsed = validateReport(request.body);
  if (parsed.error) throw new HttpError(400, parsed.error);
  const { type, title, category, location, description, reward, imageUri } = parsed.value;
  const id = randomUUID();
  await database.prepare(
    `INSERT INTO items (id, owner_id, type, title, category, location, description, reward, image_uri)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, request.user.id, type, title, category, location, description, reward, imageUri);
  const item = await database.prepare(`${itemSelect} WHERE items.id = ?`).get(id);
  response.status(201).json(publicItem(item));
});

app.get('/api/claims', requireAuth, async (request, response) => {
  const query = request.user.role === 'admin'
    ? `${claimSelect} ORDER BY claims.submitted_at DESC, claims.created_at DESC`
    : `${claimSelect} WHERE claims.claimant_id = ? ORDER BY claims.submitted_at DESC, claims.created_at DESC`;
  const rows = request.user.role === 'admin'
    ? await database.prepare(query).all()
    : await database.prepare(query).all(request.user.id);
  response.json(rows.map(publicClaim));
});

app.post('/api/items/:itemId/claims', requireAuth, async (request, response) => {
  if (!isUuid(request.params.itemId)) throw new HttpError(400, 'The report ID is invalid.');
  const parsed = validateClaim(request.body);
  if (parsed.error) throw new HttpError(400, parsed.error);

  try {
    const row = await withTransaction(database, async (transaction) => {
      const item = await transaction.prepare(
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
      await transaction.prepare(
        'INSERT INTO claims (id, item_id, claimant_id, message) VALUES (?, ?, ?, ?)'
      ).run(id, request.params.itemId, request.user.id, parsed.value.message);
      return transaction.prepare(`${claimSelect} WHERE claims.id = ?`).get(id);
    });
    response.status(201).json(publicClaim(row));
  } catch (error) {
    if (isUniqueConstraint(error)) {
      throw new HttpError(409, 'You have already submitted a claim for this report.');
    }
    throw error;
  }
});

app.patch('/api/admin/claims/:claimId', requireAuth, requireAdmin, async (request, response) => {
  if (!isUuid(request.params.claimId)) throw new HttpError(400, 'The claim ID is invalid.');
  const status = request.body?.status;
  if (!isClaimReviewStatus(status)) throw new HttpError(400, 'Choose approved or rejected for the claim status.');

  const updatedClaim = await withTransaction(database, async (transaction) => {
    const claim = await transaction.prepare(
      'SELECT id, item_id, status FROM claims WHERE id = ?'
    ).get(request.params.claimId);
    if (!claim) throw new HttpError(404, 'The selected claim was not found.');
    if (claim.status !== 'pending') throw new HttpError(409, 'This claim has already been reviewed.');

    if (status === 'approved') {
      const item = await transaction.prepare('SELECT status FROM items WHERE id = ?').get(claim.item_id);
      if (!item || !['open', 'in-review'].includes(item.status)) {
        throw new HttpError(409, 'This report is no longer available to claim.');
      }
    }

    await transaction.prepare('UPDATE claims SET status = ? WHERE id = ?').run(status, claim.id);
    if (status === 'approved') {
      await transaction.prepare("UPDATE items SET status = 'claimed' WHERE id = ?").run(claim.item_id);
    }
    return { id: claim.id, status, itemId: claim.item_id };
  });
  response.json(updatedClaim);
});

app.patch('/api/admin/items/:itemId/status', requireAuth, requireAdmin, async (request, response) => {
  if (!isUuid(request.params.itemId)) throw new HttpError(400, 'The report ID is invalid.');
  const status = request.body?.status;
  if (!isItemStatus(status)) throw new HttpError(400, 'Choose a valid report status.');

  const update = await database.prepare('UPDATE items SET status = ? WHERE id = ?')
    .run(status, request.params.itemId);
  if (update.changes === 0) throw new HttpError(404, 'The selected report was not found.');
  const updated = await database.prepare(`${itemSelect} WHERE items.id = ?`).get(request.params.itemId);
  response.json(publicItem(updated));
});

app.delete('/api/admin/items/:itemId', requireAuth, requireAdmin, async (request, response) => {
  if (!isUuid(request.params.itemId)) throw new HttpError(400, 'The report ID is invalid.');
  const result = await deleteResolvedItem(database, request.params.itemId);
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

  const existing = await database.prepare('SELECT role FROM users WHERE email = ?').get(email);
  if (existing) {
    if (existing.role !== 'admin') {
      throw new Error('ADMIN_EMAIL already belongs to a non-administrator account.');
    }
    return;
  }

  const passwordHash = await hashPassword(password);
  await database.prepare(
    `INSERT INTO users (id, full_name, email, password_hash, role)
     VALUES (?, 'Campus Administrator', ?, ?, 'admin')`
  ).run(randomUUID(), email, passwordHash);
}

await initializeDatabase(database);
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
  await closeDatabase(database);
}

function handleShutdownSignal() {
  void shutdown().catch((error) => {
    console.error('Could not shut down cleanly:', error);
    process.exitCode = 1;
  });
}

process.once('SIGINT', handleShutdownSignal);
process.once('SIGTERM', handleShutdownSignal);
