import { MongoClient } from 'mongodb';

export async function connect() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 12000 });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || 'civix_demo');
  await Promise.all([
    db.collection('users').createIndex({email:1}, {unique:true}),
    db.collection('complaints').createIndex({reference:1}, {unique:true}),
    db.collection('complaints').createIndex({owner:1, createdAt:-1})
  ]);
  return { client, db };
}