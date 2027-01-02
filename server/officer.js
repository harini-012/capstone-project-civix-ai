import {escalationAwaitingReply} from '../shared/escalation-reply.js';
import {priorities, normalizePriority} from '../shared/priority.js';
import {taskActivity,taskPriority,taskOrder} from './task-progress.js';
import {randomBytes, scrypt, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import jwt from 'jsonwebtoken';
import {ObjectId} from 'mongodb';
import {rateLimit} from 'express-rate-limit';
import {departments} from './departments.js';

const deriveKey = promisify(scrypt);
const role = 'grievance-officer';
const sessionName = 'civix_officer';
function normalizeIssue(text){
  return (text||'').toLowerCase()
    .replace(/\bwatt?er[\s-]*log(?:g?ing|ged)?\b/g,'waterlogging')
    .replace(/\bstreet[\s-]*lights?\b/g,'streetlight');
}
function issueType(text){
  const issue=normalizeIssue(text);
  if(/waterlogging|stagnant water|standing water|blocked drains?|drainage|stormwater/.test(issue))return 'drainage';
  if(/streetlight|street lighting|street lamps?/.test(issue))return 'lighting';
  if(/potholes?|footpaths?|road signs?/.test(issue))return 'road';
  if(/uncollected (?:garbage|waste)|illegal dumping|solid waste/.test(issue))return 'sanitation';
  return null;
}
function ruleDepartment(text){
  const type=issueType(text);
  if(type==='sanitation')return 'Environmental Monitoring';
  if(type)return 'Transport & Infrastructure';
  return null;
}
const readyForVerification = task => task?.status === 'Awaiting verification'
  && task.evidence?.demo !== true && typeof task.evidence?.note === 'string'
  && task.evidence.note.trim().length > 0;
const clean = value => typeof value === 'string' ? value.trim() : '';
const error = (res, status, message) => res.status(status).json({error:message});
const reference = () => 'CASE-' + randomBytes(6).toString('hex').toUpperCase();
const summary = {photo:0, owner:0, fieldContact:0};
const event = label => ({label, at:new Date()});
const limit = rateLimit({windowMs:15*60_000,limit:20,
  handler:(_req,res)=>error(res,429,'Too many attempts. Try again later.')});

export async function installOfficer(app, db, cookie) {
  const users = db.collection('users');
  const complaints = db.collection('complaints');
  const cases = db.collection('cases');
  await cases.createIndex({reference:1},{unique:true});
  await cases.createIndex({complaints:1},{unique:true});
  const secret = process.env.SESSION_SECRET;

  async function officer(req,res,next) {
    const token = req.headers.cookie?.split(';').map(item=>item.trim())
      .find(item=>item.startsWith(sessionName+'='))?.slice(sessionName.length+1);
    let claims;
    try {
      claims = jwt.verify(token,secret,{algorithms:['HS256'],audience:role});
      if (!ObjectId.isValid(claims.sub)) throw new Error('Invalid session');
    } catch {return error(res,401,'Sign in to the officer workspace.');}
    const account = await users.findOne({_id:new ObjectId(claims.sub),role},
      {projection:{name:1,email:1,sessionVersion:1}});
    if (!account || (account.sessionVersion??0)!==(claims.version??0)) {
      return error(res,401,'Sign in to the officer workspace.');
    }
    req.officer=account;
    next();
  }

  app.post('/api/officer/login',limit,async(req,res)=>{
    const email=clean(req.body?.email).toLowerCase();
    const password=req.body?.password;
    if(email.length>254 || typeof password!=='string' || password.length>128) {
      return error(res,401,'Officer email or password is incorrect.');
    }
    const account=await users.findOne({email,role});
    const actual=await deriveKey(password,account?.salt||'civix-officer-placeholder',64);
    const saved=Buffer.from(account?.password||'','hex');
    if(saved.length!==actual.length || !timingSafeEqual(saved,actual)) {
      return error(res,401,'Officer email or password is incorrect.');
    }
    const token=jwt.sign({version:account.sessionVersion??0},secret,{
      subject:String(account._id),audience:role,algorithm:'HS256',expiresIn:'8h'
    });
    res.cookie(sessionName,token,{...cookie,maxAge:8*60*60_000})
      .json({name:account.name,email:account.email});
  });
  app.post('/api/officer/logout',(_req,res)=>res.clearCookie(sessionName,cookie).json({ok:true}));
  app.get('/api/officer/session',officer,(req,res)=>res.json({
    name:req.officer.name,departments
  }));
  app.get('/api/officer/dashboard',officer,async(_req,res)=>{
    const [open,waiting,counts]=await Promise.all([
      cases.countDocuments({status:'In Progress'}),
      cases.find({status:'In Progress','tasks.status':'Awaiting verification'},
        {projection:{tasks:1}}).toArray(),
      complaints.aggregate([
        {$match:{status:'Submitted',scope:{$ne:'internal'}}},
        {$lookup:{from:'cases',localField:'reference',foreignField:'complaints',as:'linkedCase'}},
        {$match:{'linkedCase.0':{$exists:false}}},
        {$project:{latest:{$arrayElemAt:['$clarifications',-1]}}},
        {$group:{_id:{$ifNull:['$latest.status','New']},total:{$sum:1}}}
      ]).toArray()
    ]);
    const totals=Object.fromEntries(counts.map(row=>[row._id,row.total]));
    res.json({newReports:totals.New??0,open,
      waiting:waiting.reduce((total,item)=>total+item.tasks.filter(readyForVerification).length,0),
      clarificationWaiting:totals.Waiting??0,clarificationReplied:totals.Replied??0});
  });
  async function reporterProfiles(rows){
    const ids=[...new Map(rows.filter(row=>row.owner).map(row=>[String(row.owner),row.owner])).values()];
    const records=ids.length?await users.find({_id:{$in:ids},role:'citizen'},
      {projection:{name:1,createdAt:1}}).toArray():[];
    return new Map(records.map(row=>[String(row._id),{
      name:clean(row.name).split(/\s+/)[0]||'Citizen',accountOnFile:true,registeredAt:row.createdAt
    }]));
  }
  app.get('/api/officer/complaints',officer,async(_req,res)=>{
    const rows=await complaints.find(_req.query.scope==='internal'?{scope:'internal'}:{scope:{$ne:'internal'}}, {projection:{photo:0,fieldContact:0}}).sort({createdAt:-1}).limit(200).toArray();
    const linked=await cases.find({complaints:{$in:rows.map(row=>row.reference)}},
      {projection:{reference:1,complaints:1,status:1,reviewedComplaints:1}}).toArray();
    const membership=new Map(linked.flatMap(item=>item.complaints.map(ref=>[ref,item])));
    const profiles=await reporterProfiles(rows);
    res.json(rows.map(({owner,...row})=>({...row,reporter:profiles.get(String(owner))??null,caseReference:membership.get(row.reference)?.reference,
      status:membership.get(row.reference)?.status??row.status,needsReview:Boolean(row.review&&!membership.get(row.reference)?.reviewedComplaints?.includes(row.reference))})));
  });
  app.get('/api/officer/complaints/:ref',officer,async(req,res)=>{
    const record=await complaints.findOne({reference:req.params.ref},{projection:{'photo.data':0,fieldContact:0}});
    if(!record)return error(res,404,'Complaint not found.');
    const {owner,...report}=record;
    const reporter=(await reporterProfiles([record])).get(String(owner))??null;
    const linked=await cases.findOne({complaints:report.reference},{projection:{reference:1,status:1,reviewedComplaints:1}});
    res.json({...report,reporter,caseReference:linked?.reference,status:linked?.status??report.status,suggestedDepartment:ruleDepartment(report.title||'')||ruleDepartment(report.description||''),hasPhoto:Boolean(report.photo),needsReview:Boolean(report.review&&!linked?.reviewedComplaints?.includes(report.reference))});
  });
  app.post('/api/officer/complaints/:ref/clarifications',officer,async(req,res)=>{
    const reference=req.params.ref;
    const question=clean(req.body?.question);
    if(question.length<10||question.length>400){
      return error(res,400,'Enter a question of 10–400 characters.');
    }
    if(await cases.findOne({complaints:reference},{projection:{_id:1}})){
      return error(res,409,'This complaint has already been routed to a case.');
    }
    const at=new Date();
    const clarification={id:randomBytes(12).toString('hex'),question,askedAt:at,status:'Waiting'};
    const result=await complaints.updateOne({
      reference,status:'Submitted','clarifications.9':{$exists:false},
      clarifications:{$not:{$elemMatch:{status:'Waiting'}}}
    },{$push:{clarifications:clarification,timeline:{label:'Officer requested more information',at}}});
    if(!result.modifiedCount){
      return error(res,409,'This complaint is unavailable, already waiting for a reply, or has reached the request limit.');
    }
    res.status(201).json({clarification});
  });
  app.get('/api/officer/complaints/:ref/photo',officer,async(req,res)=>{
    const report=await complaints.findOne({reference:req.params.ref},{projection:{photo:1}});
    if(!report?.photo)return error(res,404,'Photo not found.');
    res.type(report.photo.type).send(Buffer.from(report.photo.data.buffer));
  });
  async function suggestReport(report){
    const recent=await complaints.find({
      reference:{$ne:report.reference},
      scope:report.scope==='internal'?'internal':{$ne:'internal'},
      createdAt:{$gte:new Date(+new Date(report.createdAt)-7*86400_000),$lte:new Date(+new Date(report.createdAt)+7*86400_000)}
    },{projection:{reference:1,title:1,location:1,description:1,internal:1}}).sort({createdAt:-1}).limit(60).toArray();
    const text=item=>normalizeIssue([item.title,item.description].filter(Boolean).join(' ')).slice(0,1650);
    const batch=recent.slice(0,30);
    const words=value=>new Set(value.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]);
    const locationKey=value=>clean(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    const baseWords=words(text(report));
    const kind=issueType(report.title)||issueType(report.description);
    let department=ruleDepartment(report.title||'');
    let source=department?'rule':null;
    let scores=null;
    const {AI_SERVICE_URL,AI_SERVICE_TOKEN}=process.env;
    if(AI_SERVICE_URL && AI_SERVICE_TOKEN){
      try {
        const response=await fetch(new URL('/triage',AI_SERVICE_URL),{
          method:'POST',signal:AbortSignal.timeout(9000),
          headers:{'Content-Type':'application/json',Authorization:'Bearer '+AI_SERVICE_TOKEN},
          body:JSON.stringify({text:text(report),candidates:batch.map(text)})
        });
        if(response.ok){
          const result=await response.json();
          if(!department && departments.includes(result.department)){department=result.department;source='ml';}
          if(Array.isArray(result.scores)&&result.scores.length===batch.length&&
            result.scores.every(score=>Number.isFinite(score)&&score>=0&&score<=1.000001)){
            scores=result.scores;
          }
        }else console.warn('Officer triage upstream status:',response.status);
      }catch(err){console.warn('Officer triage request failed:',err.name);}
    }
    if(!department){
      department=ruleDepartment(report.description||'');
      if(department)source='rule';
    }
    const openCases=await cases.find({status:'In Progress',complaints:{$in:batch.map(item=>item.reference)}},
      {projection:{reference:1,complaints:1}}).toArray();
    const caseByReport=new Map(openCases.flatMap(item=>item.complaints.map(ref=>[ref,item.reference])));
    const candidates=batch.map((item,index)=>{
      const terms=words(text(item));
      const overlap=[...terms].filter(word=>baseWords.has(word)).length;
      const similarity=scores?.[index]??(overlap/Math.max(1,baseWords.size+terms.size-overlap));
      const location=locationKey(report.location);
      const sameLocation=Boolean(location&&location===locationKey(item.location));
      const sameType=Boolean(kind&&kind===(issueType(item.title)||issueType(item.description)));
      const locationIsSpecific=/\b(?:street|road|lane|avenue|gate|entrance|junction|bridge|stop)\b|\d/.test(location);
      const caseReference=caseByReport.get(item.reference);
      const possibleSameIncident=Boolean(caseReference&&sameLocation&&locationIsSpecific&&(kind?sameType:similarity>=.55)&&
        (report.scope!=='internal'||locationKey(report.internal?.organisation)===locationKey(item.internal?.organisation)));
      const reason=possibleSameIncident?'Same specific location and related issue':
        sameType?'Same issue type. Check the location before linking':
        sameLocation?'Same location and similar text':'Similar wording. Check the location before linking';
      return {reference:item.reference,title:item.title,location:item.location,caseReference,reason,
        possibleSameIncident,score:similarity+(sameLocation?.20:0)+(sameType?.25:0),
        valid:sameType||similarity>=(sameLocation?.20:.40)};
    }).filter(item=>item.valid).sort((a,b)=>Number(b.possibleSameIncident)-Number(a.possibleSameIncident)||b.score-a.score).slice(0,5);
    const suggestedCase=candidates.find(item=>item.possibleSameIncident)?.caseReference??null;
    const taskTitle={drainage:'Inspect the affected location and clear any blocked drainage',
      lighting:'Inspect and restore the affected streetlight',road:'Inspect and address the reported road issue',
      sanitation:'Inspect the location and arrange waste removal'}[kind]||'Inspect and address the reported issue';
    return {department,source,candidates,suggestedCase,taskTitle};
  }
  app.post('/api/officer/complaints/:ref/suggest',officer,limit,async(req,res)=>{
    const report=await complaints.findOne({reference:req.params.ref},{projection:summary});
    if(!report)return error(res,404,'Complaint not found.');
    res.json(await suggestReport(report));
  });
  app.get('/api/officer/workload',officer,async(_req,res)=>{
    const items=await cases.find({status:'In Progress'},
      {projection:{reference:1,title:1,priority:1,'tasks.status':1}}).sort({createdAt:-1}).toArray();
    res.json(items.map(({reference,title,priority,tasks=[]})=>({
      reference,title,priority,total:tasks.length,
      verified:tasks.filter(task=>task.status==='Verified').length
    })));
  });
  app.get('/api/officer/cases',officer,async(_req,res)=>{
    res.json(await cases.find({},{projection:{timeline:0}}).sort({createdAt:-1}).limit(200).toArray());
  });
  const trackingProjection={reference:1,title:1,status:1,priority:1,createdAt:1,timeline:1,tasks:1};
  const taskStatus=task=>task.status==='Awaiting verification'&&task.evidence?.demo===true
    ? 'Assigned' : task.status;
  const currentEscalation=(task,since)=>task.escalations?.find(row=>row.since===since&&row.department===task.department);
  app.get('/api/officer/departments',officer,async(_req,res)=>{
    const board=Object.fromEntries(departments.map(name=>[name,{name,counts:{},inactive:0,needsEscalation:0}]));
    for await(const item of cases.find({}, {projection:trackingProjection})){
      for(const task of item.tasks??[]){
        const card=board[task.department];
        if(!card)continue;
        const status=taskStatus(task);
        card.counts[status]=(card.counts[status]??0)+1;
        const {inactive,since}=taskActivity(item,task);
        if(inactive){
          card.inactive++;
          if(!currentEscalation(task,since))card.needsEscalation++;
        }
      }
    }
    res.json(departments.map(name=>board[name]));
  });
  app.get('/api/officer/departments/:name',officer,async(req,res)=>{
    const name=req.params.name;
    if(!departments.includes(name))return error(res,404,'Department not found.');
    const rows=await cases.find({'tasks.department':name},{projection:trackingProjection}).toArray();
    res.json(rows.flatMap(item=>item.tasks.filter(task=>task.department===name).map(task=>{
      const activity=taskActivity(item,task);
      return {id:task.id,title:task.title,status:taskStatus(task),caseReference:item.reference,caseTitle:item.title,
        caseStatus:item.status,priority:taskPriority(item),departmentUpdates:task.departmentUpdates||[],
        evidence:task.evidence,returnReason:task.returnReason,returnedAt:task.returnedAt,reviews:task.reviews,
        escalations:task.escalations??[],...activity,escalation:currentEscalation(task,activity.since)??null};
    })).sort(taskOrder));
  });
  app.post('/api/officer/cases/:ref/tasks/:id/escalation/:action',officer,limit,async(req,res)=>{
    const {ref,id,action}=req.params;
    if(!['draft','send','follow-up'].includes(action))return error(res,404,'Escalation action not found.');
    const item=await cases.findOne({reference:ref,status:'In Progress'});
    const task=item?.tasks.find(row=>row.id===id);
    if(!task||task.status==='Verified')return error(res,404,'Open task not found.');
    if(action==='follow-up'){
      const entry=currentEscalation(task,clean(req.body?.since));
      const message=clean(req.body?.message);
      if(!entry||escalationAwaitingReply(entry))return error(res,409,'Wait for the current request to be answered.');
      if(message.length<8||message.length>700)return error(res,400,'Enter a follow-up of 8–700 characters.');
      const followUp={message,at:new Date(),afterReplies:entry.replies.length};
      const tasks=item.tasks.map(row=>row.id===id?{...row,escalations:row.escalations.map(
        escalation=>escalation===entry?{...escalation,followUp}:escalation)}:row);
      const result=await cases.updateOne({_id:item._id,status:'In Progress',revision:item.revision},
        {$set:{tasks},$inc:{revision:1},$push:{timeline:event('Grievance officer requested a further escalation reply')}});
      if(!result.modifiedCount)return error(res,409,'The case changed. Refresh and retry.');
      return res.json({ok:true});
    }
    const {since,inactive}=taskActivity(item,task);
    if(!inactive||currentEscalation(task,since))return error(res,409,'This task no longer needs a new escalation. Refresh the department page.');
    if(action==='draft'){
      const {AI_SERVICE_URL,AI_SERVICE_TOKEN}=process.env;
      if(AI_SERVICE_URL&&AI_SERVICE_TOKEN){
        try{
          const result=await fetch(new URL('/escalation-draft',AI_SERVICE_URL),{
            method:'POST',signal:AbortSignal.timeout(18_000),
            headers:{'Content-Type':'application/json',Authorization:'Bearer '+AI_SERVICE_TOKEN},
            body:JSON.stringify({priority:taskPriority(item)})
          });
          if(result.ok){
            const {message}=await result.json();
            if(typeof message==='string'&&message.trim().length>=10&&message.length<=1200){
              return res.json({message:message.trim(),source:'ai',since});
            }
          }
        }catch{ /* Use the standard escalation template when drafting is unavailable. */ }
      }
      return res.json({since,source:'template',message:
        'There has been no department update on this task for at least 48 hours. Please record the current progress, any blocker, and the expected next step.'});
    }
    if(req.body?.since!==since)return error(res,409,'Task activity changed. Refresh and review the new status.');
    const message=clean(req.body?.message);
    if(message.length<10||message.length>1200)return error(res,400,'Enter an escalation message of 10–1,200 characters.');
    const subject=clean(req.body?.subject);
    const reason=clean(req.body?.reason);
    const requestedAction=clean(req.body?.requestedAction);
    const dueDate=clean(req.body?.dueDate);
    const parsedDueDate=new Date(dueDate+'T00:00:00Z');
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    if(subject.length<5||subject.length>120||!['Overdue progress update','Work blocked','Evidence needed','Other'].includes(reason)||
      requestedAction.length<10||requestedAction.length>400||!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)||
      !Number.isFinite(+parsedDueDate)||parsedDueDate.toISOString().slice(0,10)!==dueDate||dueDate<today){
      return error(res,400,'Enter a subject, reason, requested action and a response date of today or later.');
    }
    const escalation={department:task.department,since,message,subject,reason,requestedAction,dueDate,
      at:new Date(),authorName:req.officer.name};
    const result=await cases.updateOne({_id:item._id,revision:item.revision,status:'In Progress'},{
      $push:{'tasks.$[task].escalations':{$each:[escalation],$slice:-30}},
      $inc:{revision:1}
    },{arrayFilters:[{'task.id':id,'task.department':task.department}]});
    if(!result.modifiedCount)return error(res,409,'This case changed. Refresh and retry.');
    res.status(201).json({escalation});
  });
  app.get('/api/officer/evidence/:id',officer,async(req,res)=>{
    if(!ObjectId.isValid(req.params.id))return error(res,404,'Attachment not found.');
    const file=await db.collection('departmentEvidence').findOne({_id:new ObjectId(req.params.id)});
    const item=file&&await cases.findOne({reference:file.caseReference,tasks:{$elemMatch:{id:file.taskId,
      $or:[{'evidence.attachmentId':req.params.id},{'departmentUpdates.attachmentId':req.params.id}]}}});
    if(!item)return error(res,404,'Attachment not found.');
    res.set('Cache-Control','private, no-store').type(file.type).send(Buffer.from(file.data.buffer));
  });
  const readyToClose={
    status:'In Progress','tasks.0':{$exists:true},
    tasks:{$not:{$elemMatch:{status:{$ne:'Verified'}}}}
  };
  app.get('/api/officer/verification/ready-to-close',officer,async(_req,res)=>{
    const rows=await cases.find(readyToClose,{projection:{_id:0,reference:1,title:1}})
      .sort({createdAt:-1}).limit(200).toArray();
    res.json(rows);
  });
  app.get('/api/officer/verification',officer,async(_req,res)=>{
    const rows=await cases.find({status:'In Progress','tasks.status':'Awaiting verification'},
      {projection:{reference:1,title:1,tasks:1}}).toArray();
    res.json(rows.flatMap(item=>item.tasks.filter(readyForVerification)
      .map(task=>({id:task.id,title:task.title,department:task.department,status:task.status,
        caseReference:item.reference,caseTitle:item.title}))));
  });
  app.get('/api/officer/cases/:ref',officer,async(req,res)=>{
    const item=await cases.findOne({reference:req.params.ref});
    if(!item)return error(res,404,'Case not found.');
    const reports=await complaints.find({reference:{$in:item.complaints}},
      {projection:{reference:1,title:1,location:1,owner:1,createdAt:1}}).toArray();
    const profiles=await reporterProfiles(reports);
    res.json({...item,reports:reports.map(({owner,...report})=>({
      ...report,reporter:profiles.get(String(owner))??null
    }))});
  });
  app.post('/api/officer/cases',officer,async(req,res)=>{
    const complaint=clean(req.body?.complaint);
    const report=await complaints.findOne({reference:complaint},{projection:{title:1,status:1,clarifications:1}});
    if(!report)return error(res,404,'Complaint not found.');
    if(report.status==='Resolved')return error(res,409,'This complaint is already resolved.');
    if(report.clarifications?.some(row=>row.status==='Waiting'))return error(res,409,'Wait for the citizen’s reply before creating a case.');
    const tasks=[];
    const timeline=[event('Case opened')];
    if(req.body?.task!==undefined){
      const department=clean(req.body.task?.department);
      const title=clean(req.body.task?.title);
      if(!departments.includes(department)||title.length<3||title.length>140){
        return error(res,400,'Select a department and enter a task of 3–140 characters.');
      }
      tasks.push({id:randomBytes(10).toString('hex'),title,department,status:'Assigned',assignedAt:new Date()});
      timeline.push(event('Task assigned to '+department));
    }
    const item={reference:reference(),title:report.title,complaints:[complaint],status:'In Progress',
      tasks,createdAt:new Date(),timeline,revision:0};
    try{await cases.insertOne(item);}catch(err){
      if(err.code===11000)return error(res,409,'This complaint is already linked. Refresh the page.');
      throw err;
    }
    res.status(201).json({reference:item.reference});
  });
  app.post('/api/officer/cases/:ref/link',officer,async(req,res)=>{
    const complaint=clean(req.body?.complaint);
    const report=await complaints.findOne({reference:complaint},{projection:summary});
    if(!report)return error(res,404,'Complaint not found.');
    if(report.status==='Resolved')return error(res,409,'This complaint is already resolved.');
    if(report.clarifications?.some(row=>row.status==='Waiting'))return error(res,409,'Wait for the citizen’s reply before linking.');
    const {candidates}=await suggestReport(report);
    if(!candidates.some(row=>row.possibleSameIncident&&row.caseReference===req.params.ref))
      return error(res,409,'This case is not a confirmed match for the complaint.');
    try {
      const result=await cases.updateOne({reference:req.params.ref,status:'In Progress',complaints:{$ne:complaint}},
        {$addToSet:{complaints:complaint},$push:{timeline:event('Related complaint linked')},$inc:{revision:1}});
      if(!result.modifiedCount)return error(res,409,'Choose an open case that does not already contain this complaint.');
    } catch(err){
      if(err.code===11000)return error(res,409,'This complaint belongs to another case.');
      throw err;
    }
    res.json({ok:true});
  });
  app.post('/api/officer/cases/:ref/tasks',officer,async(req,res)=>{
    const department=clean(req.body?.department);
    const title=clean(req.body?.title);
    if(!departments.includes(department)||title.length<3||title.length>140) {
      return error(res,400,'Select a department and enter a task of 3–140 characters.');
    }
    const item=await cases.findOne({reference:req.params.ref,status:'In Progress'});
    if(!item)return error(res,409,'This case is closed or unavailable.');
    if(item.tasks.length>=40)return error(res,409,'This case has reached its task limit.');
    if(item.tasks.some(row=>row.department===department&&row.title.trim().toLowerCase()===title.toLowerCase())){
      return error(res,409,'That task is already assigned to this department.');
    }
    const task={id:randomBytes(10).toString('hex'),title,department,status:'Assigned',assignedAt:new Date()};
    const result=await cases.updateOne({_id:item._id,status:'In Progress',revision:item.revision},
      {$push:{tasks:task,timeline:event('Task assigned to '+department)},$inc:{revision:1}});
    if(!result.modifiedCount)return error(res,409,'Another officer updated this case. Refresh and retry.');
    res.status(201).json({ok:true});
  });
  app.post('/api/officer/cases/:ref/priority',officer,async(req,res)=>{
    const selected=clean(req.body?.priority);
    if(![...priorities,'Normal'].includes(selected))return error(res,400,'Choose High, Medium, or Low priority.');
    const priority=normalizePriority(selected);
    const result=await cases.updateOne({reference:req.params.ref,status:'In Progress'},
      {$set:{priority,priorityAt:new Date(),priorityBy:req.officer._id},$inc:{revision:1}});
    if(!result.matchedCount)return error(res,409,'Priority can only change on an open case.');
    res.json({ok:true});
  });
  app.post('/api/officer/cases/:ref/tasks/:id/title',officer,async(req,res)=>{
    const title=clean(req.body?.title);
    if(title.length<3||title.length>140)return error(res,400,'Enter a task description of 3–140 characters.');
    const item=await cases.findOne({reference:req.params.ref,status:'In Progress'});
    const task=item?.tasks.find(row=>row.id===req.params.id);
    if(!task||task.status!=='Assigned'||task.departmentUpdates?.length||task.evidence)
      return error(res,409,'Only an assigned task with no recorded work can be corrected here.');
    if(item.tasks.some(row=>row.id!==task.id&&row.department===task.department&&row.title.trim().toLowerCase()===title.toLowerCase()))
      return error(res,409,'That task is already assigned to this department.');
    const result=await cases.updateOne({_id:item._id,revision:item.revision,status:'In Progress','tasks.id':task.id},
      {$set:{'tasks.$.title':title},$push:{timeline:event('Department task description corrected')},$inc:{revision:1}});
    if(!result.modifiedCount)return error(res,409,'This case changed. Refresh and retry.');
    res.json({ok:true});
  });
  app.post('/api/officer/cases/:ref/tasks/:id/reassign',officer,async(req,res)=>{
    const department=clean(req.body?.department);
    const reason=clean(req.body?.reason);
    if(!departments.includes(department)||reason.length<5||reason.length>300){
      return error(res,400,'Select a department and enter a reason of 5–300 characters.');
    }
    const item=await cases.findOne({reference:req.params.ref,status:'In Progress'});
    const task=item?.tasks.find(row=>row.id===req.params.id);
    if(!task||!['Assigned','Returned'].includes(task.status)){
      return error(res,409,'Only an assigned or returned task on an open case can be reassigned.');
    }
    if(department===task.department)return error(res,400,'Choose a different department.');
    if(item.tasks.some(row=>row.id!==task.id&&row.department===department&&row.title.trim().toLowerCase()===task.title.trim().toLowerCase())){
      return error(res,409,'The receiving department already has this task.');
    }
    const updated={...task,department,status:'Assigned',lastReassignment:{
      from:task.department,to:department,reason,at:new Date(),officer:req.officer._id
    }};
    delete updated.workflow;
    delete updated.evidence;
    delete updated.returnReason;
    const tasks=item.tasks.map(row=>row.id===task.id?updated:row);
    const result=await cases.updateOne({_id:item._id,status:'In Progress',revision:item.revision},
      {$set:{tasks},$push:{timeline:event(task.title+' reassigned to '+department)},$inc:{revision:1}});
    if(!result.modifiedCount)return error(res,409,'Another officer updated this case. Refresh and retry.');
    res.json({ok:true});
  });
  app.post('/api/officer/cases/:ref/tasks/:id',officer,async(req,res)=>{
    const action=clean(req.body?.action);
    const note=clean(req.body?.note);
    if(!['verify','return'].includes(action))return error(res,400,'Choose a valid action.');
    if(action==='return'&&(note.length<5||note.length>500))return error(res,400,'Enter a reason of 5–500 characters.');
    const item=await cases.findOne({reference:req.params.ref,status:'In Progress'});
    if(!item)return error(res,404,'Open case not found.');
    const task=item.tasks.find(task=>task.id===req.params.id);
    if(!readyForVerification(task))return error(res,409,'This task needs a department completion submission.');
    const status=action==='verify'?'Verified':'Returned';
    const tasks=item.tasks.map(row=>row.id===task.id?{
      ...row,status,reviews:[...(row.reviews??[]).slice(-19),{action,note,at:new Date(),authorName:req.officer.name}],
      ...(action==='return'?{returnReason:note,returnedAt:new Date(),...(row.workflow?{workflow:{...row.workflow,stage:'inspected'}}:{})}:{}),
      ...(action==='verify'?{verifiedAt:new Date(),verifiedBy:req.officer._id}:{})
    }:row);
    const readyForClosure=action==='verify'&&tasks.every(row=>row.status==='Verified');
    const result=await cases.updateOne({_id:item._id,revision:item.revision,status:'In Progress'},
      {$set:{tasks},$push:{timeline:event(task.title+' — '+status)},$inc:{revision:1}});
    if(!result.modifiedCount)return error(res,409,'Another officer updated this case. Refresh and retry.');
    res.json({ok:true,readyForClosure});
  });
  app.post('/api/officer/cases/:ref/follow-up',officer,async(req,res)=>{
    const complaint=clean(req.body?.complaint);
    const department=clean(req.body?.department);
    const title=clean(req.body?.title);
    if(!departments.includes(department)||title.length<3||title.length>140){
      return error(res,400,'Select a department and enter a follow-up task.');
    }
    const report=await complaints.findOne({reference:complaint,'review.at':{$exists:true}},{projection:{reference:1}});
    if(!report)return error(res,404,'Review request not found.');
    const task={id:randomBytes(10).toString('hex'),title,department,status:'Assigned',assignedAt:new Date()};
    const result=await cases.updateOne({reference:req.params.ref,complaints:complaint,
      reviewedComplaints:{$ne:complaint},'tasks.39':{$exists:false}},
      {$set:{status:'In Progress'},$unset:{closedAt:''},$addToSet:{reviewedComplaints:complaint},
        $push:{tasks:task,timeline:event('Review request accepted; follow-up assigned to '+department)},$inc:{revision:1}});
    if(!result.modifiedCount)return error(res,409,'The request is already handled or this case cannot accept another task.');
    res.status(201).json({ok:true});
  });
  app.post('/api/officer/cases/:ref/close',officer,async(req,res)=>{
    const closure=event('Case closed after verification');
    const result=await cases.updateOne({...readyToClose,reference:req.params.ref},
      {$set:{status:'Resolved',closedAt:closure.at},$push:{timeline:closure},$inc:{revision:1}});
    if(!result.modifiedCount)return error(res,409,'Verify every assigned task before closing this case.');
    res.json({ok:true});
  });

  return async function citizenCaseViews(reports) {
    if(!reports.length)return [];
    const found=await cases.find({complaints:{$in:reports.map(report=>report.reference)}}).toArray();
    const byReference=new Map(found.flatMap(item=>item.complaints.map(ref=>[ref,item])));
    return reports.map(report=>{
      const item=byReference.get(report.reference);
      if(!item)return report;
      const timeline=[...(report.timeline||[]),...item.timeline]
        .filter(entry=>new Date(entry.at)>=new Date(report.createdAt))
        .sort((a,b)=>new Date(a.at)-new Date(b.at));
      return {...report,caseReference:item.reference,status:item.status,timeline,
        tasks:item.tasks.map(({title,department,status,evidence})=>({title,department,status,
          ...(item.status==='Resolved'&&status==='Verified'&&(evidence?.citizenReply||evidence?.draftReply)?
            {officialReply:evidence.citizenReply||evidence.draftReply,outcome:evidence.outcome}:{})}))};
    });
  };
}