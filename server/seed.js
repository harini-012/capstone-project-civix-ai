import { randomBytes } from 'node:crypto';
import { connect } from './db.js';
const email=process.argv[2]?.trim().toLowerCase();
if(!email) throw new Error('Usage: npm run seed:demo -- citizen@example.com');
const {client,db}=await connect();
try {
  const user=await db.collection('users').findOne({email,role:'citizen'});
  if(!user) throw new Error('Register the citizen on the live site before seeding.');
  const at=new Date();
  for(const status of ['In Progress','Resolved']){
    const report={
      owner:user._id,reference:'CIV-'+randomBytes(5).toString('hex').toUpperCase(),
      title:'Waterlogging near a school entrance',
      description:'Rainwater collects near the school entrance and makes it hard to walk.',
      location:'School entrance, Main Street',createdAt:at,status,photo:null,pin:null,
      tasks:[
        {title:'Drain clearance',department:'Transport & Infrastructure',status:'Verified'},
        {title:'School entrance access',department:'Education',status:status==='Resolved'?'Verified':'Awaiting verification'}
      ],
      timeline:[{label:'Complaint received',at},{label:'Drain clearance verified',at}]
    };
    if(status==='Resolved') report.timeline.push({label:'School entrance access verified',at},{label:'Case resolved',at});
    const {title,description,location,...rest}=report;
    await db.collection('complaints').updateOne({owner:user._id,demoCase:status},{$set:{title,description,location},$setOnInsert:{...rest,demoCase:status}},{upsert:true});
  }
  console.log('Complaints are available in My complaints.');
} finally { await client.close(); }