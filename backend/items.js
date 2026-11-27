export function deleteResolvedItem(database, itemId) {
  database.exec('BEGIN IMMEDIATE');
  try {
    const item = database.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
    if (!item) {
      database.exec('COMMIT');
      return 'not-found';
    }
    if (item.status !== 'resolved') {
      database.exec('COMMIT');
      return 'not-resolved';
    }

    const result = database.prepare(
      "DELETE FROM items WHERE id = ? AND status = 'resolved'"
    ).run(itemId);
    database.exec('COMMIT');
    return result.changes === 1 ? 'deleted' : 'not-resolved';
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}
