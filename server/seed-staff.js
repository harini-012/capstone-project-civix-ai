import {randomBytes, scryptSync} from 'node:crypto';
import {connect} from './db.js';
import {departments} from '../shared/departments.js';

const departmentAccounts = departments.map(department => ({
  email: department.toLowerCase().replace(/ & /g, ' ').replaceAll(' ', '_') + '@example.com',
  name: department + ' Demo Officer',
  role: 'department-officer',
  department,
}));
const accounts = [...departmentAccounts, {
  email: 'grievance_officer@example.com',
  name: 'Demo Grievance Officer',
  role: 'grievance-officer',
}];

const {client, db} = await connect();
try {
  const users = db.collection('users');
  for (const account of accounts) {
    if (await users.findOne({email: account.email}, {projection: {_id: 1}})) {
      console.log(account.email + ' already exists. Its password was kept.');
      continue;
    }
    const password = randomBytes(18).toString('base64url') + '@2027';
    const salt = randomBytes(16).toString('hex');
    const result = await users.updateOne(
      {email: account.email},
      {$setOnInsert: {
        ...account,
        salt,
        password: scryptSync(password, salt, 64).toString('hex'),
        createdAt: new Date(),
      }},
      {upsert: true},
    );
    if (result.upsertedCount === 1) {
      console.log(account.email + '  |  ' + password);
    } else {
      console.log(account.email + ' already exists. Its password was kept.');
    }
  }
} finally {
  await client.close();
}