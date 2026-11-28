import { withTransaction } from './db.js';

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
