import {taskActivity,taskPriority,taskOrder} from './task-progress.js';
import {scrypt, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {rateLimit} from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import {ObjectId} from 'mongodb';

import {departments} from '../shared/departments.js';
export {departments};

const role='department-officer';
const sessionName='civix_department';
const deriveKey=promisify(scrypt);
const clean=value=>typeof value==='string'?value.trim():'';
const fail=(res,code,error)=>res.status(code).json({error});
const attemptLimit=rateLimit({windowMs:15*60_000,limit:20,
  handler:(_req,res)=>fail(res,429,'Too many attempts. Try again later.')});
const writeLimit=rateLimit({windowMs:60_000,limit:30,
  handler:(_req,res)=>fail(res,429,'Please wait before trying again.')});

function publicTask(item,task,viewer){
  const {id,title,department,status,departmentUpdates=[],returnReason,evidence}=task;
  return {id,title,department,status,departmentUpdates:departmentUpdates.map(({authorId,...update})=>({
    ...update,yours:authorId===String(viewer._id)
  })),returnReason,returnedAt:task.returnedAt,reviews:task.reviews,
    questions:(task.questions??[]).filter(question=>question.department===department),
    evidence,caseReference:item.reference,caseTitle:item.title,caseStatus:item.status,
    priority:taskPriority(item),since:taskActivity(item,task).since,
    escalations:(task.escalations??[]).filter(row=>row.department===department)};
}

export function registerDepartmentPortal(app,db,cookie){
  const users=db.collection('users');
  const cases=db.collection('cases');
  const secret=process.env.SESSION_SECRET;

  async function authorize(req,res,next){
    const token=req.headers.cookie?.split(';').map(value=>value.trim())
      .find(value=>value.startsWith(sessionName+'='))?.slice(sessionName.length+1);
    let claims;
    try{
      claims=jwt.verify(token,secret,{algorithms:['HS256'],audience:role});
      if(!ObjectId.isValid(claims.sub))throw new Error('Invalid session');
    }catch{return fail(res,401,'Sign in as a department officer.');}
    const user=await users.findOne({_id:new ObjectId(claims.sub),role},
      {projection:{name:1,department:1,sessionVersion:1}});
    if(!user||!departments.includes(user.department)||(user.sessionVersion??0)!==(claims.version??0)){
      return fail(res,401,'Sign in as a department officer.');
    }
    req.departmentOfficer=user;
    next();
  }

  app.post('/api/department/login',attemptLimit,async(req,res)=>{
    const email=clean(req.body?.email).toLowerCase();
    const password=req.body?.password;
    const department=clean(req.body?.department);
    if(!departments.includes(department))return fail(res,400,'Choose your department.');
    if(!email||email.length>254||typeof password!=='string'||password.length>128){
      return fail(res,401,'Department, email or password is incorrect.');
    }
    const user=await users.findOne({email,role,department});
    const actual=await deriveKey(password,user?.salt||'civix-department-account-unavailable',64);
    const expected=Buffer.from(user?.password||'','hex');
    if(!user||!departments.includes(user.department)||expected.length!==actual.length||!timingSafeEqual(expected,actual)){
      return fail(res,401,'Department, email or password is incorrect.');
    }
    const token=jwt.sign({version:user.sessionVersion??0},secret,{
      subject:String(user._id),audience:role,algorithm:'HS256',expiresIn:'8h'
    });
    res.cookie(sessionName,token,{...cookie,maxAge:8*60*60_000})
      .json({name:user.name,department:user.department});
  });

  app.post('/api/department/logout',(_req,res)=>res.clearCookie(sessionName,cookie).json({ok:true}));
  app.get('/api/department/session',authorize,(req,res)=>{
    res.json({name:req.departmentOfficer.name,department:req.departmentOfficer.department});
  });
  app.get('/api/department/tasks',authorize,async(req,res)=>{
    const {department}=req.departmentOfficer;
    const rows=await cases.find({'tasks.department':department},{projection:{reference:1,title:1,status:1,priority:1,createdAt:1,timeline:1,tasks:1}}).toArray();
    res.json(rows.flatMap(item=>item.tasks.filter(task=>task.department===department)
      .map(task=>publicTask(item,task,req.departmentOfficer))).sort(taskOrder));
  });

  app.post('/api/department/cases/:reference/tasks/:id/questions/:questionId',authorize,writeLimit,async(req,res)=>{
    const {department,name}=req.departmentOfficer;
    const reply=clean(req.body?.reply);
    if(reply.length<8||reply.length>700)return fail(res,400,'Enter a reply of 8–700 characters.');
    const item=await cases.findOne({reference:req.params.reference,status:'In Progress',
      tasks:{$elemMatch:{id:req.params.id,department}}});
    const task=item?.tasks.find(row=>row.id===req.params.id&&row.department===department);
    const question=task?.questions?.find(row=>row.id===req.params.questionId&&row.department===department);
    if(!question)return fail(res,404,'Information request not found for this department.');
    if(question.reply)return fail(res,409,'This request has already been answered.');
    const answer={...question,reply,repliedAt:new Date(),repliedBy:name};
    const result=await cases.updateOne({_id:item._id,revision:item.revision,status:'In Progress'},{
      $set:{'tasks.$[task].questions.$[question]':answer},$inc:{revision:1}
    },{arrayFilters:[{'task.id':task.id,'task.department':department},{'question.id':question.id}]});
    if(!result.modifiedCount)return fail(res,409,'The case changed. Refresh and try again.');
    res.json(answer);
  });

  app.post('/api/department/cases/:reference/tasks/:id/progress',authorize,writeLimit,async(req,res)=>{
    const {department}=req.departmentOfficer;
    const note=clean(req.body?.note);
    const action=clean(req.body?.action);
    if(!['progress','submit'].includes(action)||note.length<8||note.length>600){
      return fail(res,400,'Choose an action and enter a note of 8–600 characters.');
    }
    const fields=Object.fromEntries(
      ['location','workDate','nextStep','proofReference','proofUrl'].map(key=>[key,clean(req.body?.[key])])
    );
    const {location,workDate,nextStep,proofReference,proofUrl}=fields;
    const validDay=workDate && /^\d{4}-\d{2}-\d{2}$/.test(workDate)
      && Number.isFinite(Date.parse(workDate)) && new Date(workDate).toISOString().slice(0,10)===workDate;
    if(!location||location.length>160||!validDay||nextStep.length>400||proofReference.length>160||proofUrl.length>1500){
      return fail(res,400,'Enter a valid work date, a location, and details within the shown limits.');
    }
    if(action==='progress'&&!nextStep)return fail(res,400,'Describe the next step or blocker.');
    if(proofUrl){
      let url;
      try{url=new URL(proofUrl);}catch{}
      if(!url||url.protocol!=='https:'||url.username||url.password){
        return fail(res,400,'Use an HTTPS proof link without embedded credentials.');
      }
      fields.proofUrl=url.href;
    }
    if(action==='submit'&&!proofReference&&!proofUrl){
      return fail(res,400,'Add a proof reference or HTTPS link before submitting completion.');
    }
    const item=await cases.findOne({
      reference:req.params.reference,status:'In Progress',
      tasks:{$elemMatch:{id:req.params.id,department}}
    });
    if(!item)return fail(res,404,'This open task is unavailable in your department.');
    const task=item.tasks.find(row=>row.id===req.params.id&&row.department===department);
    const replacesDemo=task?.status==='Awaiting verification'&&task.evidence?.demo===true;
    if(!task||(!replacesDemo&&!['Assigned','In Progress','Returned'].includes(task.status))){
      return fail(res,409,'This task is waiting for review or already verified.');
    }
    const at=new Date();
    const submitted=action==='submit';
    const status=submitted?'Awaiting verification':'In Progress';
    const update={at,note,status,department,...fields,
      authorId:String(req.departmentOfficer._id),authorName:req.departmentOfficer.name};
    const latest={...task,status,departmentUpdates:[...(task.departmentUpdates||[]).slice(-19),update]};
    delete latest.returnReason;
    if(submitted)latest.evidence={note,at,demo:false,...fields,authorName:update.authorName};
    else delete latest.evidence;
    const result=await cases.updateOne({_id:item._id,status:'In Progress',revision:item.revision},{
      $set:{tasks:item.tasks.map(row=>row.id===task.id?latest:row)},
      $push:{timeline:{at,label:submitted?'Completion submitted by '+department:'Progress updated by '+department}},
      $inc:{revision:1}
    });
    if(!result.modifiedCount)return fail(res,409,'This case changed. Refresh before retrying.');
    res.json(publicTask(item,latest,req.departmentOfficer));
  });
}