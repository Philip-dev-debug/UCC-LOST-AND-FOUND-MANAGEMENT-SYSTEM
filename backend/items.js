import { withTransaction } from './db.js';

export function publicItem(row) {
  const imageUri = row.image_uri || undefined;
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
    imageUri: imageUri?.startsWith('data:image/')
      ? `/api/items/${encodeURIComponent(row.id)}/image`
      : imageUri,
    reward: row.reward || undefined
  };
}

export function parseItemImage(imageUri) {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(imageUri || '');
  if (!match) return null;
  return { contentType: match[1], body: Buffer.from(match[2], 'base64') };
}

export function deleteResolvedItem(database, itemId) {
  return withTransaction(database, async (transaction) => {
    const item = await transaction.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
    if (!item) {
      return 'not-found';
    }
    if (item.status !== 'resolved') {
      return 'not-resolved';
    }

    const result = await transaction.prepare(
      "DELETE FROM items WHERE id = ? AND status = 'resolved'"
    ).run(itemId);
    return result.changes === 1 ? 'deleted' : 'not-resolved';
  });
}
