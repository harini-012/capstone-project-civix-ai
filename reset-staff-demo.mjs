import { randomBytes, scryptSync } from 'node:crypto';
import { setServers } from 'node:dns/promises';
import { connect } from './server/db.js';

setServers(['8.8.8.8', '8.8.4.4']);

const passwords = {
  public_grievance: 'GrievanceDesk@2027',
  education: 'EducationDesk@2027',
  healthcare: 'HealthDesk@2027',
  government_schemes_finance: 'FinanceDesk@2027',
  transport_infrastructure: 'TransportDesk@2027',
  agriculture: 'AgricultureDesk@2027',
  disaster_emergency_management: 'EmergencyDesk@2027',
  employment_skill_development: 'EmploymentDesk@2027',
  land_property_administration: 'PropertyDesk@2027',
  environmental_monitoring: 'EnvironmentDesk@2027',
  grievance_officer: 'OfficerDesk@2027',
};

const accounts = Object.entries(passwords).map(([name, password]) => ({
  email: `${name}@example.com`,
  role: name === 'grievance_officer' ? 'grievance-officer' : 'department-officer',
  password,
}));

const { client, db } = await connect();

try {
  const users = db.collection('users');

  for (const { email, role } of accounts) {
    const account = await users.findOne({ email, role }, { projection: { _id: 1 } });
    if (!account) throw new Error(`Staff account missing: ${email}`);
  }

  const updates = accounts.map(({ email, role, password }) => {
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, 64).toString('hex');

    return {
      updateOne: {
        filter: { email, role },
        update: {
          $set: { salt, password: hash },
          $inc: { sessionVersion: 1 },
        },
      },
    };
  });

  const result = await users.bulkWrite(updates);
  console.log(`Updated ${result.modifiedCount} of ${accounts.length} staff accounts.`);
} finally {
  await client.close();
}