import { randomBytes } from 'node:crypto';
import { hashPassword } from './auth.js';
import { withTransaction } from './db.js';

const sampleOwner = {
  id: '00000000-0000-4000-8000-000000000001',
  fullName: 'Campus Community',
  email: 'sample-reports@ucc.invalid'
};

const sampleItems = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    type: 'lost',
    title: 'Black iPhone 14 Pro',
    category: 'Electronics',
    location: 'Central Library',
    reportedAt: '2026-11-08',
    description: 'Lost near the library entrance. The case has a blue silicone cover and a cracked camera lens.',
    imageUri: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80',
    reward: 'GHS 200'
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    type: 'found',
    title: 'Student ID Card',
    category: 'Documents',
    location: 'Business School Atrium',
    reportedAt: '2026-11-07',
    description: 'Found a UCC student ID card with a silver lanyard attached. Please message if it is yours.',
    imageUri: 'https://images.unsplash.com/photo-1556740749-887f6717d7e4?auto=format&fit=crop&w=900&q=80'
  },
  {
    id: '00000000-0000-4000-8000-000000000103',
    type: 'lost',
    title: 'Navy Backpack',
    category: 'School Supplies',
    location: 'Science Block',
    reportedAt: '2026-11-06',
    status: 'claimed',
    description: 'Blue backpack with a yellow tassel. Contains a notebook and a set of lab tools.',
    imageUri: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80',
    reward: 'GHS 80'
  },
  {
    id: '00000000-0000-4000-8000-000000000104',
    type: 'found',
    title: 'Gold Wedding Ring',
    category: 'Jewellery',
    location: 'Hostel C',
    reportedAt: '2026-11-04',
    status: 'resolved',
    description: 'A plain gold ring found in the hostel corridor on the second floor.',
    imageUri: 'https://images.unsplash.com/photo-1602173574767-37ac01994b2a?auto=format&fit=crop&w=900&q=80'
  },
  {
    id: '00000000-0000-4000-8000-000000000105',
    type: 'lost',
    title: 'Math Notebook',
    category: 'Books',
    location: 'Lecture Hall 2',
    reportedAt: '2026-11-03',
    description: 'Green notebook with calculus notes and handwritten formulas. Sticker of a red star on the cover.',
    imageUri: 'https://images.unsplash.com/photo-1517849845537-4d257902454a?auto=format&fit=crop&w=900&q=80'
  },
  {
    id: '00000000-0000-4000-8000-000000000106',
    type: 'found',
    title: 'Silver Key Set',
    category: 'Accessories',
    location: 'Students Union Building',
    reportedAt: '2026-11-02',
    description: 'Found a set of house keys and a blue keyring with a university logo.',
    imageUri: 'https://images.unsplash.com/photo-1586953208448-b95a79798f07?auto=format&fit=crop&w=900&q=80'
  }
];

export async function seedSampleItems(database) {
  if (await database.prepare('SELECT 1 FROM items LIMIT 1').get()) return 0;

  const passwordHash = await hashPassword(randomBytes(32).toString('hex'));
  return withTransaction(database, async (transaction) => {
    let inserted = 0;
    await transaction.prepare(
      'INSERT INTO users (id, full_name, email, password_hash) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING'
    ).run(sampleOwner.id, sampleOwner.fullName, sampleOwner.email, passwordHash);
    const addItem = transaction.prepare(
      `INSERT INTO items
       (id, owner_id, type, title, category, location, reported_at, status, description, image_uri, reward)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT DO NOTHING`
    );
    for (const item of sampleItems) {
      const result = await addItem.run(
        item.id,
        sampleOwner.id,
        item.type,
        item.title,
        item.category,
        item.location,
        item.reportedAt,
        item.status ?? 'open',
        item.description,
        item.imageUri ?? null,
        item.reward ?? null
      );
      inserted += result.changes;
    }
    return inserted;
  });
}
