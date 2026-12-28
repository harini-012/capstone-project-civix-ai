import {randomBytes,scryptSync} from 'node:crypto';
import {connect} from './db.js';
import {departments} from './departments.js';

const [emailArg,department,name='Department Officer',duty='nodal',unit='']=process.argv.slice(2);
const email=emailArg?.trim().toLowerCase();
if(!email||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!departments.includes(department)||!['nodal','field'].includes(duty)){
  throw new Error('Provide a unique email and an exact department name. Options: '+departments.join(' | '));
}
const password=randomBytes(18).toString('base64url');
const salt=randomBytes(16).toString('hex');
const {client,db}=await connect();
try{
  await db.collection('users').insertOne({
    email,name,department,departmentDuty:duty,unit:unit.slice(0,100),role:'department-officer',salt,
    password:scryptSync(password,salt,64).toString('hex'),createdAt:new Date()
  });
  console.log('Department officer created. Save the generated password privately:',password);
}finally{await client.close();}