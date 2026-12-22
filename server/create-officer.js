import { randomBytes, scryptSync } from 'node:crypto';
import { connect } from './db.js';

const email = process.argv[2]?.trim().toLowerCase();
const name = process.argv[3]?.trim() || 'Grievance Officer';

if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error('Pass a valid officer email as the first argument.');
}

const password = randomBytes(18).toString('base64url');
const salt = randomBytes(16).toString('hex');
const { client, db } = await connect();

try {
  await db.collection('users').insertOne({
    email,
    name,
    role: 'grievance-officer',
    salt,
    password: scryptSync(password, salt, 64).toString('hex'),
    createdAt: new Date(),
  });

  console.log('Officer account created. Save this password privately:', password);
} finally {
  await client.close();
}