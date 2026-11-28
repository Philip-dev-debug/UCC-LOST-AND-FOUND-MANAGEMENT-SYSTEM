import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isClaimReviewStatus,
  isItemStatus,
  isUuid,
  validateClaim,
  validateLogin,
  validateRegistration,
  validateReport
} from './validation.js';
import { hashPassword, hashSessionToken, verifyPassword } from './auth.js';
import { closeDatabase, createDatabase, initializeDatabase } from './db.js';
import { deleteResolvedItem, parseItemImage, publicItem } from './items.js';
import { seedSampleItems } from './sample-data.js';

test('registration normalizes email and rejects short passwords', () => {
  assert.equal(validateRegistration({
    fullName: 'Ama Boateng',
    email: ' AMA@UCC.EDU.GH ',
    password: 'a-secure-password'
  }).value.email, 'ama@ucc.edu.gh');
  assert.ok(validateRegistration({ fullName: 'Ama', email: 'ama@example.com', password: 'short' }).error);
});

test('login rejects missing credentials', () => {
  assert.ok(validateLogin({ email: '', password: '' }).error);
});

test('report validation accepts valid reports and rejects invalid categories', () => {
  const report = {
    type: 'found',
    title: 'Blue notebook',
    category: 'Books',
    location: 'Library',
    description: 'Found near the front desk.'
  };
  assert.equal(validateReport(report).value.title, 'Blue notebook');
  assert.ok(validateReport({ ...report, category: 'Anything' }).error);
});

test('report validation accepts photos up to 5 MB and rejects larger payloads', () => {
  const report = {
    type: 'found',
    title: 'Blue notebook',
    category: 'Books',
    location: 'Library',
    description: 'Found near the front desk.'
  };
  const fiveMegabyteImage = `data:image/jpeg;base64,${Buffer.alloc(5 * 1024 * 1024).toString('base64')}`;
  const oversizedImage = `data:image/jpeg;base64,${Buffer.alloc(5 * 1024 * 1024 + 8 * 1024).toString('base64')}`;

  assert.equal(validateReport({ ...report, imageUri: fiveMegabyteImage }).error, undefined);
  assert.ok(validateReport({ ...report, imageUri: oversizedImage }).error);
});

test('public report responses return stored photos through a separate image URL', () => {
  const id = 'a2b3c4d5-e6f7-4890-ab12-cd34ef567890';
  const body = Buffer.from('small test image');
  const dataUrl = `data:image/jpeg;base64,${body.toString('base64')}`;
  const item = publicItem({
    id,
    owner_id: 'owner-id',
    type: 'found',
    title: 'Blue notebook',
    category: 'Books',
    location: 'Library',
    reported_at: '2026-11-28',
    status: 'open',
    description: 'Found near the front desk.',
    owner_name: 'Test User',
    image_uri: dataUrl,
    reward: null
  });

  assert.equal(item.imageUri, `/api/items/${id}/image`);
  assert.deepEqual(parseItemImage(dataUrl), { contentType: 'image/jpeg', body });
  assert.equal(parseItemImage('https://example.com/image.jpg'), null);
});

test('claim messages and moderator statuses are constrained', () => {
  assert.ok(validateClaim({ message: 'Too short' }).error);
  assert.equal(validateClaim({ message: 'A sufficiently detailed claim.' }).value.message.length > 0, true);
  assert.equal(isClaimReviewStatus('approved'), true);
  assert.equal(isClaimReviewStatus('pending'), false);
  assert.equal(isItemStatus('resolved'), true);
  assert.equal(isItemStatus('admin'), false);
  assert.equal(isUuid('a2b3c4d5-e6f7-4890-ab12-cd34ef567890'), true);
  assert.equal(isUuid('not-a-uuid'), false);
});

test('passwords are stored as verifiable hashes and session tokens are hashed', async () => {
  const hash = await hashPassword('a-long-local-password');
  assert.notEqual(hash, 'a-long-local-password');
  assert.equal(await verifyPassword('a-long-local-password', hash), true);
  assert.equal(await verifyPassword('another-password', hash), false);
  assert.notEqual(hashSessionToken('session-token'), 'session-token');
});

test('SQLite schema creates relational tables and enforces data constraints', async () => {
  const database = createDatabase(':memory:');
  try {
    await initializeDatabase(database);
    const ownerId = 'a2b3c4d5-e6f7-4890-ab12-cd34ef567890';
    database.prepare(
      'INSERT INTO users (id, full_name, email, password_hash) VALUES (?, ?, ?, ?)'
    ).run(ownerId, 'Test User', 'test@example.com', 'test-hash');

    assert.throws(() => database.prepare(
      'INSERT INTO users (id, full_name, email, password_hash) VALUES (?, ?, ?, ?)'
    ).run('b2b3c4d5-e6f7-4890-ab12-cd34ef567890', 'Another User', 'test@example.com', 'test-hash'));
    assert.throws(() => database.prepare(
      'INSERT INTO items (id, owner_id, type, title, category, location, description) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run('c2b3c4d5-e6f7-4890-ab12-cd34ef567890', ownerId, 'missing', 'Test', 'Other', 'Library', 'Details'));
  } finally {
    await closeDatabase(database);
  }
});

test('starter reports appear in an empty database without overwriting existing reports', async () => {
  const database = createDatabase(':memory:');
  try {
    await initializeDatabase(database);
    assert.equal(await seedSampleItems(database), 6);
    assert.equal(database.prepare('SELECT count(*) AS total FROM items').get().total, 6);
    assert.equal(await seedSampleItems(database), 0);
    assert.equal(database.prepare('SELECT count(*) AS total FROM items').get().total, 6);
  } finally {
    await closeDatabase(database);
  }
});

test('only resolved reports can be deleted and associated claims are removed', async () => {
  const database = createDatabase(':memory:');
  try {
    await initializeDatabase(database);
    await seedSampleItems(database);
    const resolvedId = '00000000-0000-4000-8000-000000000104';
    const openId = '00000000-0000-4000-8000-000000000102';
    const claimantId = 'a2b3c4d5-e6f7-4890-ab12-cd34ef567890';
    database.prepare(
      'INSERT INTO users (id, full_name, email, password_hash) VALUES (?, ?, ?, ?)'
    ).run(claimantId, 'Test Claimant', 'claimant@example.com', 'test-hash');
    database.prepare(
      'INSERT INTO claims (id, item_id, claimant_id, message) VALUES (?, ?, ?, ?)'
    ).run('b2b3c4d5-e6f7-4890-ab12-cd34ef567890', resolvedId, claimantId, 'This is a sufficiently detailed test claim.');

    assert.equal(await deleteResolvedItem(database, 'c2b3c4d5-e6f7-4890-ab12-cd34ef567890'), 'not-found');
    assert.equal(await deleteResolvedItem(database, openId), 'not-resolved');
    assert.equal(await deleteResolvedItem(database, resolvedId), 'deleted');
    assert.equal(database.prepare('SELECT 1 FROM items WHERE id = ?').get(resolvedId), undefined);
    assert.equal(database.prepare('SELECT 1 FROM claims WHERE item_id = ?').get(resolvedId), undefined);
  } finally {
    await closeDatabase(database);
  }
});
