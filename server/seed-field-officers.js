import {randomBytes,scryptSync} from 'node:crypto';
import {connect} from './db.js';
import {departments} from '../shared/departments.js';

const credentials={
  'Public Grievance':['field.public_grievance','GrievanceField@2027'],
  'Education':['field.education','EducationField@2027'],
  'Healthcare':['field.healthcare','HealthcareField@2027'],
  'Government Schemes & Finance':['field.government_schemes_finance','FinanceField@2027'],
  'Transport & Infrastructure':['field.transport_infrastructure','TransportField@2027'],
  'Agriculture':['field.agriculture','AgricultureField@2027'],
  'Disaster & Emergency Management':['field.disaster_emergency_management','EmergencyField@2027'],
  'Employment & Skill Development':['field.employment_skill_development','EmploymentField@2027'],
  'Land & Property Administration':['field.land_property_administration','PropertyField@2027'],
  'Environmental Monitoring':['field.environmental_monitoring','EnvironmentField@2027'],
};

if(!process.argv.includes('--demo')){
  throw new Error('Use --demo to seed the published demonstration accounts in your demo database.');
}
if(departments.some(department=>!credentials[department])){
  throw new Error('Field officer seed accounts do not cover the department list.');
}

const {client,db}=await connect();
try{
  const users=db.collection('users');
  for(const department of departments){
    const [username,password]=credentials[department];
    const email=username+'@example.com';
    const salt=randomBytes(16).toString('hex');
    const result=await users.updateOne({email},{$setOnInsert:{
      email,salt,password:scryptSync(password,salt,64).toString('hex'),
      name:department+' Field Officer',department,role:'department-officer',
      departmentDuty:'field',unit:'Zone 1',availableForAssignment:true,createdAt:new Date()
    }},{upsert:true});
    console.log(email+' · '+(result.upsertedCount?'created':'already exists; unchanged'));
  }
}finally{await client.close();}