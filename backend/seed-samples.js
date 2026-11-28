import { closeDatabase, getDatabase, initializeDatabase } from './db.js';
import { seedSampleItems } from './sample-data.js';

const database = getDatabase();
try {
  await initializeDatabase(database);
  const inserted = await seedSampleItems(database);
  if (inserted) {
    console.log(`Added ${inserted} starter reports.`);
  } else {
    console.log('The database already contains reports; no sample data was changed.');
  }
} catch (error) {
  console.error('Could not add starter reports:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase(database);
}
