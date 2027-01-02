import {escalationAwaitingReply} from '../../../shared/escalation-reply.js';
import {departmentStage,workflowLabels} from '../../../shared/department-workflow.js';
import {DepartmentQuestions} from '../DepartmentQuestions';
import {priorities} from '../../../shared/priority.js';
import {Activity,WorkDialog} from '../CaseActivity';
import React,{useEffect,useState} from 'react';
import {Navigate,useLocation,useNavigate} from 'react-router-dom';
import {ClipboardList,LayoutDashboard,Bell,ShieldCheck,MapPin,Sparkles,CheckCircle2} from 'lucide-react';
import {api,date} from '../api';
import {ErrorNote,Heading,Portal,Status,staffName} from '../components';
import {KpiCard,DonutChart,BarChart,StackedBars,palette,priorityColors} from '../staff-charts';

const navigation=[
  ['/department','Overview',LayoutDashboard],
  ['/department/intake','Nodal inbox',ClipboardList],
  ['/department/field','Field work',MapPin],
  ['/department/review','ATR review',ShieldCheck],
  ['/department/verified','Verified cases',CheckCircle2],
  ['/department/escalations','Escalations',Bell],
];
const oldestFirst=(a,b)=>(a.since??'').localeCompare(b.since??'')
  || a.caseReference.localeCompare(b.caseReference) || a.id.localeCompare(b.id);
const updatesPath=task=>'/department/cases/'+encodeURIComponent(task.caseReference)
  +'/tasks/'+encodeURIComponent(task.id)+'/progress';

async function encodeEvidence(file){
  if(file.size>1000000||!['image/jpeg','image/png','image/webp'].includes(file.type))
    throw new Error('Choose a JPEG, PNG or WebP photo up to 1 MB.');
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error('Unable to read the attachment.'));
    reader.readAsDataURL(file);
  });
}

function CitizenContact({task}){
  const [contacts,setContacts]=useState(null);
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    api(updatesPath(task).replace(/progress$/,'context/contact'))
      .then(rows=>{if(active)setContacts(rows);})
      .catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[task.caseReference,task.id]);
  return <section className="dialog-section">
    <h3>Contact the citizen</h3>
    <ErrorNote message={error}/>
    {!contacts&&!error&&<p role="status">Checking contact preferences…</p>}
    {contacts?.length===0&&<p>No WhatsApp consent is on file. Use the portal clarification option.</p>}
    {contacts?.map(entry=><VisitNotice key={entry.reference} task={task} entry={entry}/>)}
  </section>;
}

function VisitNotice({task,entry}){
  const [result,setResult]=useState(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(event){
    event.preventDefault();
    setBusy(true);setError('');setResult(null);
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    try{
      setResult(await api(updatesPath(task).replace(/progress$/,'context/visit'),
        {...fields,complaint:entry.reference}));
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <form className="work-form" onSubmit={submit} onChange={()=>setResult(null)}>
    <h4>{entry.reference} · WhatsApp visit notice</h4>
    <p>Consented WhatsApp number · {entry.phone}</p>
    <div className="work-form-row">
      <label>Visit date (IST)<input type="date" name="day" required/></label>
      <label>Visit time (IST)<input type="time" name="time" required/></label>
    </div>
    <label>Case summary for the citizen
      <textarea name="summary" defaultValue={task.caseTitle} rows={3} minLength={10} maxLength={400} required/>
    </label>
    <ErrorNote message={error}/>
    <button className="btn primary" disabled={busy||Boolean(result)}>
      {busy?'Saving…':'Schedule and prepare WhatsApp notice'}
    </button>
    {result?.url&&<div>
      <p role="status">Visit scheduled. Open WhatsApp and send the prepared notice.</p>
      <a className="btn outline" href={result.url} target="_blank" rel="noopener noreferrer">Open WhatsApp notice</a>
    </div>}
  </form>;
}

function TaskContext({task}){
  const [context,setContext]=useState(null);
  const [error,setError]=useState('');
  const [summary,setSummary]=useState('');
  const [busy,setBusy]=useState(false);
  const path=updatesPath(task).replace(/progress$/,'context');
  async function summarise(){
    setBusy(true);setError('');
    try{setSummary((await api(path+'/summary',{})).summary);}
    catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  useEffect(()=>{
    let active=true;
    api(path).then(value=>{if(active)setContext(value);})
      .catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[path]);
  return <section className="dialog-section">
    <h3>Case brief</h3>
    <p><strong>Work instructions:</strong> {task.title}</p>
    <ErrorNote message={error}/>
    {!context&&!error&&<p role="status">Loading case context…</p>}
    {context?.reports.length>0&&<div className="ai-row">
      <button type="button" className="btn ai-btn" disabled={busy} onClick={summarise}>
        <Sparkles size={16} aria-hidden="true"/>{busy?'Preparing summary…':'Generate AI summary'}
      </button>
      <small>Summarises the citizen reports and updates for this case.</small>
    </div>}
    {summary&&<p className="auth-note preserve" aria-live="polite">{summary}</p>}
    {context?.reports.length===0&&<p>No linked report details are available.</p>}
    {context?.reports.map(report=><details key={report.reference}>
      <summary>{report.title} · {report.reference}</summary>
      <p>{report.location}</p><p className="preserve">{report.description}</p>
      {report.hasPhoto&&<a className="btn outline" href={'/api'+path+'/reports/'+encodeURIComponent(report.reference)+'/photo'}
        target="_blank" rel="noreferrer">View citizen photo</a>}
      {report.clarifications?.map(entry=><div key={entry.id} className="auth-note">
        <strong>{entry.kind==='feedback'?'Citizen feedback request':'Citizen clarification'}</strong>
        <p>{entry.question}</p><p>{entry.reply||'Waiting for citizen response'}</p>
      </div>)}
    </details>)}
    {context?.updates.length>0&&<details><summary>Recent case updates</summary>
      <ul>{context.updates.map((entry,index)=><li key={index}>{entry.label} · {date(entry.at)}</li>)}</ul>
    </details>}
  </section>;
}

function AtrSummary({task}){
  const evidence=task.evidence;
  if(!evidence)return null;
  return <section className="dialog-section atr-summary">
    <h3>Action taken report</h3>
    <dl className="work-facts">
      <div><dt>Field outcome</dt><dd>{evidence.outcome==='reasoned-rejection'?'Reasoned rejection':'Corrective action completed'}</dd></div>
      {evidence.location&&<div><dt>Work location</dt><dd>{evidence.location}</dd></div>}
      {evidence.workDate&&<div><dt>Work date</dt><dd>{evidence.workDate}</dd></div>}
      {evidence.proofReference&&<div><dt>Proof reference</dt><dd>{evidence.proofReference}</dd></div>}
    </dl>
    {evidence.note&&<p className="preserve"><strong>Action completed:</strong> {evidence.note}</p>}
    {(evidence.internalReport||evidence.draftReply)&&<p className="preserve"><strong>Internal report:</strong> {evidence.internalReport||evidence.draftReply}</p>}
    {evidence.nextStep&&<p className="preserve"><strong>Next step or blocker:</strong> {evidence.nextStep}</p>}
    {evidence.proofUrl?.startsWith('https://')&&<p><a href={evidence.proofUrl} target="_blank" rel="noreferrer">Open evidence link</a></p>}
    {evidence.attachmentId&&<a className="btn outline" target="_blank" rel="noreferrer"
      href={'/api/department/evidence/'+encodeURIComponent(evidence.attachmentId)}>View completion photo</a>}
  </section>;
}

function WorkflowControls({task,duty,onUpdate,onAssigned}){
  const stage=departmentStage(task);
  const [action,setAction]=useState(stage==='accepted'?'assign':'');
  const [options,setOptions]=useState([]);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const field=duty==='field';
  const choices=field?{
    field:[['inspect','Record inspection'],['clarify','Ask citizen for details']],
    inspected:[['clarify','Ask citizen for details'],['feedback','Request citizen feedback']],
  }:{
    intake:[['accept','Accept jurisdiction'],['reroute','Return for rerouting']],
    accepted:[['assign','Assign field officer'],['reroute','Return for rerouting']],
    atr:[['approve','Approve ATR and send to Grievance Officer'],['return-atr','Return ATR for correction']],
  };
  useEffect(()=>{
    let active=true;
    const endpoint=action==='assign'?'/department/workers':
      ['clarify','feedback'].includes(action)?updatesPath(task).replace(/progress$/,'context'):null;
    if(!endpoint)return;
    setOptions([]);setError('');
    api(endpoint).then(value=>{if(active)setOptions(Array.isArray(value)?value:value.reports);})
      .catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[action,task.caseReference,task.id]);
  async function run(action,data={}){
    setBusy(true);setError('');setNotice('');
    try{
      const result=await api(updatesPath(task).replace(/progress$/,'workflow'),{action,...data});
      if(action==='assign')onAssigned(result);
      if(result.id)onUpdate({...result,location:task.location});
      setNotice(result.id?'Workflow updated.':'Request sent. Reopen the case to check the reply.');
      setAction('');
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  if(task.caseStatus!=='In Progress'||task.status==='Verified')return null;
  const available=choices[stage]??[];
  return <section className="dialog-section">
    <h3>{stage==='accepted'?'Jurisdiction accepted. Assign the field officer next.':'Next action'}</h3>
    <p>{{
      intake:'Confirm this issue belongs to your department to unlock field assignment.',
      field:'Record the site or records inspection before posting work progress.',
      inspected:'Record progress, then prepare the action completed report.',
      atr:'Review the field officer’s report above, then approve it or return it for correction.',
      reroute:'Waiting for the Grievance Officer to reroute the case.',
      verification:'Waiting for final grievance verification.',
    }[stage]}</p>
    {available.length>0&&<div className="inline-actions">
      {available.map(([value,label])=><button key={value} type="button" className="btn primary"
        disabled={busy||(value==='reroute'&&(action==='assign'||Boolean(task.workflow?.workerId)))} onClick={()=>{setError('');setNotice('');if(value==='accept')run(value);else setAction(value);}}>
        {label}
      </button>)}
    </div>}
    {action&&<form className="work-form" onSubmit={event=>{
      event.preventDefault();run(action,Object.fromEntries(new FormData(event.currentTarget)));
    }}>
      {action==='assign'&&<label>Available field officer<select name="worker" required defaultValue="">
        <option value="">Choose a field officer</option>{options.map(row=><option key={row.id} value={row.id}>{staffName(row.name)}{row.unit?' · '+row.unit:''}</option>)}
      </select>{!options.length&&<small>No available workers are listed. Ask the administrator to provision a field officer.</small>}</label>}
      {['clarify','feedback'].includes(action)&&<label>Linked citizen report<select name="complaint" required defaultValue="">
        <option value="">Choose the report</option>{options.map(row=><option key={row.reference} value={row.reference}>{row.reference} · {row.title}</option>)}
      </select></label>}
      {action==='approve'&&<label>Approved response for the citizen<textarea name="citizenReply" rows={3} minLength={10} maxLength={700}
        defaultValue={task.evidence?.citizenReply||task.evidence?.draftReply||''} required/></label>}
      {!['accept','assign'].includes(action)&&<label>{['clarify','feedback'].includes(action)?'Question for the citizen':action==='return-atr'?'Reason for returning the ATR':'Action notes'}
        <textarea name="note" rows={3} minLength={['clarify','feedback'].includes(action)?10:8}
          maxLength={['clarify','feedback'].includes(action)?400:700} required/>
      </label>}
      <div className="inline-actions">
        <button className="btn primary" disabled={busy}>{busy?'Saving…':action==='assign'?'Confirm assignment':'Save and continue'}</button>
        <button type="button" className="btn outline" disabled={busy} onClick={()=>setAction('')}>Cancel</button>
      </div>
    </form>}
    <ErrorNote message={error}/>{notice&&<p role="status">{notice}</p>}
  </section>;
}

function EscalationPanel({task,onUpdate}){
  const [openReply,setOpenReply]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const active=task.caseStatus==='In Progress'&&task.status!=='Verified';
  const items=(task.escalations??[]).slice().reverse();
  async function reply(event,entry){
    event.preventDefault();
    setBusy(true);setError('');setNotice('');
    try{
      const message=new FormData(event.currentTarget).get('message');
      const updated=await api(updatesPath(task).replace(/progress$/,'escalation-reply'),{message,since:entry.since});
      onUpdate({...updated,location:task.location});
      setOpenReply(null);
      setNotice('Reply sent to the grievance officer.');
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  if(!items.length)return <p>No escalations on this task.</p>;
  return <section className="escalation-list">
    <ErrorNote message={error}/>
    {notice&&<p className="success" role="status">{notice}</p>}
    {items.map((entry,index)=>{
      const key=entry.since||entry.at||String(index);
      const mayReply=active&&escalationAwaitingReply(entry);
      const replying=mayReply&&openReply===key;
      return <article key={key} className="escalation-item">
        <header>
          <strong>{entry.subject||'Officer escalation'}</strong>
          <small>{date(entry.at)}</small>
        </header>
        {entry.reason&&<p><b>Reason:</b> {entry.reason}</p>}
        {entry.requestedAction&&<p><b>Requested action:</b> {entry.requestedAction}</p>}
        {entry.dueDate&&<p><b>Respond by:</b> {entry.dueDate}</p>}
        <p className="preserve">{entry.message}</p>
        {entry.replies?.map((item,i)=><div key={i} className="question-answer">
          <strong>{item.authorName} · Department reply</strong>
          <small>{date(item.at)}</small>
          <p className="preserve">{item.message}</p>
        </div>)}
        {entry.followUp&&<p className="preserve"><strong>Follow-up request</strong> · {entry.followUp.message}</p>}
        {mayReply&&!replying&&<button type="button" className="btn primary escalation-reply-btn"
          onClick={()=>{setOpenReply(key);setError('');setNotice('');}}>Reply</button>}
        {active&&replying&&<form className="work-form" onSubmit={event=>reply(event,entry)}>
          <label>Your reply to the grievance officer
            <textarea name="message" rows={4} minLength={8} maxLength={700} required/>
          </label>
          <div className="inline-actions">
            <button className="btn primary" disabled={busy}>{busy?'Sending…':'Send reply'}</button>
            <button type="button" className="btn outline" disabled={busy} onClick={()=>setOpenReply(null)}>Cancel</button>
          </div>
        </form>}
      </article>;
    })}
  </section>;
}

function DepartmentTask({task,duty,showEscalations,onUpdate,onAssigned}){
  const [view,setView]=useState(null);
  const [action,setAction]=useState('progress');
  const [findings,setFindings]=useState('');
  const [report,setReport]=useState('');
  const [aiBusy,setAiBusy]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const field=duty==='field';
  const isSubmit=action==='submit';
  const stage=departmentStage(task);
  const replacesDemo=task.status==='Awaiting verification'&&task.evidence?.demo===true;
  const slaHoursLeft=task.slaDueAt?Math.ceil((+new Date(task.slaDueAt)-Date.now())/3600000):null;
  const actionable=canActOn(task,duty);
  const canEdit=field&&task.caseStatus==='In Progress'&&stage==='inspected';
  const submittedForReview=field&&(stage==='atr'||stage==='verification'||task.status==='Verified');
  const reviewing=!field&&stage==='atr';
  const escalationCount=task.escalations?.length??0;

  async function draftATR(){
    setAiBusy(true);setError('');
    try{
      const result=await api(updatesPath(task).replace(/progress$/,'atr-draft'),{note:findings});
      setReport(result.draft);
    }catch(err){setError(err.message);}
    finally{setAiBusy(false);}
  }
  async function submit(event){
    event.preventDefault();
    const form=event.currentTarget;
    setBusy(true);setError('');setNotice('');
    try{
      const {photo,...fields}=Object.fromEntries(new FormData(form));
      const attachment=photo?.size?await encodeEvidence(photo):undefined;
      const updated=await api(updatesPath(task),{...fields,attachment});
      onUpdate({...updated,location:task.location});
      form.reset();setFindings('');setReport('');
      setNotice(departmentStage(updated)==='atr'?'ATR sent to the nodal officer.':'Progress saved.');
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }

  const actionLabel=reviewing?'Review ATR':stage==='intake'?'Review jurisdiction':stage==='accepted'?'Assign field officer':stage==='field'?'Record inspection':'Update field work';
  const activeView=view==='form'&&!(actionable||submittedForReview)?null:view;
  const dialogTitle=activeView==='escalation'?'Escalations':activeView==='form'?actionLabel:'Case details';

  const detailsBody=<>
    <TaskContext task={task}/>
    {field&&task.caseStatus==='In Progress'&&['field','inspected'].includes(stage)&&<CitizenContact task={task}/>}
    {task.workflow?.inspection&&<p className="auth-note"><strong>Inspection:</strong> {task.workflow.inspection.note}</p>}
    {!field&&task.workflow?.history?.length>0&&<details><summary>Department decisions</summary>
      <ul>{task.workflow.history.map((event,index)=><li key={index}>{event.label} · {staffName(event.by)}{event.note?' · '+event.note:''}</li>)}</ul>
    </details>}
    <DepartmentQuestions task={task} reference={task.caseReference} role="department" open={false}
      onChange={questions=>onUpdate({...task,questions})}/>
    <Activity task={task}/>
    {actionable&&<div className="task-actions"><button type="button" className="btn primary" onClick={()=>setView('form')}>Take action</button></div>}
  </>;

  const formBody=<>
    {submittedForReview&&<section className="submitted-panel" role="status">
      <h3>{stage==='verification'||task.status==='Verified'?'Verified by the grievance officer':'Submitted for nodal review'}</h3>
      <p>{stage==='verification'||task.status==='Verified'
        ?'This task is complete. No further action is needed from you.'
        :'Your action completed report was sent to the nodal officer. You cannot edit it while it is under review.'}</p>
    </section>}
    {(submittedForReview||reviewing)&&<AtrSummary task={task}/>}
    {!submittedForReview&&task.questions?.length>0&&<DepartmentQuestions task={task} reference={task.caseReference} role="department" open={task.caseStatus==='In Progress'}
      onChange={questions=>onUpdate({...task,questions})}/>}
    {!submittedForReview&&<WorkflowControls key={stage} task={task} duty={duty} onUpdate={onUpdate} onAssigned={result=>{setView(null);onAssigned(result);}}/>}
    {canEdit&&<form className="work-form" onSubmit={submit}>
      <h3>Post an update</h3>
      <div className="action-switch">
        <button type="button" className={'btn '+(isSubmit?'outline':'primary')} onClick={()=>setAction('progress')}>Record progress</button>
        <button type="button" className={'btn '+(isSubmit?'primary':'outline')} onClick={()=>setAction('submit')}>Action completed</button>
      </div>
      <input type="hidden" name="action" value={action}/>
      <div className="work-form-row">
        <label>Work location<input name="location" defaultValue={task.location??''} maxLength={160} required placeholder="Street, ward or site"/></label>
        <label>Date work took place<input name="workDate" type="date" required/></label>
      </div>
      <label>{isSubmit?'Action completed description':'Work done so far'}
        <textarea name="note" value={findings} onChange={event=>setFindings(event.target.value)} rows={4} minLength={8} maxLength={600} required
          placeholder={isSubmit?'Describe what was done on site and who did it':'Describe the progress so far'}/>
      </label>
      {isSubmit&&<label>Internal ATR for the nodal officer
        <textarea name="internalReport" value={report} onChange={event=>setReport(event.target.value)} rows={5} minLength={10} maxLength={700} required/>
      </label>}
      {isSubmit&&<div className="ai-row">
        <button type="button" className="btn ai-btn" disabled={aiBusy||findings.trim().length<8} onClick={draftATR}>
          <Sparkles size={16} aria-hidden="true"/>{aiBusy?'Writing with AI…':'Write ATR with AI'}
        </button>
        <small>AI turns your description into a formal report. Review it before you send.</small>
      </div>}
      <label>Next step or blocker<textarea name="nextStep" rows={2} maxLength={400} required={!isSubmit}/></label>
      <fieldset><legend>{isSubmit?'Completion proof':'Supporting evidence (optional)'}</legend>
        {isSubmit&&<>
          <label>Field outcome<select name="outcome" required defaultValue=""><option value="">Select outcome</option>
            <option value="resolved">Corrective action completed</option>
            <option value="reasoned-rejection">Reasoned rejection</option>
          </select></label>
          <label>Completion photo (up to 1 MB)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"/></label>
        </>}
        <div className="work-form-row">
          <label>Photo, report or inspection reference<input name="proofReference" maxLength={160} placeholder="Inspection report number"/></label>
          <label>HTTPS link to proof<input type="url" name="proofUrl" maxLength={1500} placeholder="https://"/></label>
        </div>
      </fieldset>
      <ErrorNote message={error}/>
      <button type="submit" className="btn primary" disabled={busy}>{busy?'Saving…':isSubmit?'Send for nodal review':'Post progress'}</button>
    </form>}
  </>;

  return <article className="card panel department-task work-task" data-priority={task.priority}>
    <small>{task.caseReference} · {task.caseTitle}</small>
    <h2>{task.title}</h2>
    <div className="inline-actions"><span className="work-priority department-stage">{workflowLabels[stage]}</span>
      <Status value={stage==='intake'?'Awaiting acceptance':stage==='accepted'?'Unassigned':replacesDemo?'Unassigned':task.status}/></div>
    {task.workflow?.workerName&&<p><strong>Field officer:</strong> {staffName(task.workflow.workerName)} · {task.workflow.unit}</p>}
    {task.status==='Verified'&&<p>{task.caseStatus==='Resolved'?'Case closed':'Task verified · Case open'}</p>}
    {task.slaDueAt&&task.status!=='Verified'&&<p><strong>Department SLA target:</strong> {date(task.slaDueAt)}
      {task.caseStatus==='In Progress'&&task.status!=='Verified'&&
        (slaHoursLeft>0?' · '+slaHoursLeft+' hours remaining':' · Overdue')}
    </p>}
    <div className="work-facts">
      <div><strong>Reported location</strong><p>{task.location||'Location not recorded'}</p></div>
      <div><strong>Last activity</strong><p>{task.since?date(task.since):'No activity recorded'}</p></div>
    </div>
    {actionable&&task.questions?.some(question=>!question.reply)&&<p className="inactivity-alert">Grievance Officer requested more information</p>}
    {showEscalations&&escalationCount>0&&<div className="escalation-banner">
      <p><strong>Grievance officer escalation</strong> · {escalationCount} {escalationCount===1?'message':'messages'}</p>
      <button type="button" className="btn primary" onClick={()=>setView('escalation')}>View escalations</button>
    </div>}
    {task.returnReason&&<p className="inactivity-alert">{stage==='reroute'?'Returned for rerouting':'Returned for correction'} · {task.returnReason}</p>}
    {notice&&<p className="success" role="status">{notice}</p>}
    <div className="task-actions">
      <button type="button" className="btn primary" onClick={()=>setView('details')}>{task.status==='Verified'?'View verified record':'View open case'}</button>
    </div>
    {activeView&&<WorkDialog title={dialogTitle} subtitle={task.caseReference+' · '+task.title}
      onClose={()=>setView(null)}>
      {activeView==='details'&&detailsBody}
      {activeView==='escalation'&&<EscalationPanel task={task} onUpdate={onUpdate}/>}
      {activeView==='form'&&formBody}
    </WorkDialog>}
  </article>;
}

function WorkloadCharts({tasks,duty}){
  const field=duty==='field';
  const verified=tasks.filter(task=>task.status==='Verified');
  const open=tasks.filter(task=>task.status!=='Verified');
  const overdue=open.filter(task=>task.caseStatus==='In Progress'&&task.slaDueAt&&+new Date(task.slaDueAt)<Date.now());
  const escalated=open.filter(task=>task.escalations?.length>0);
  const groups=field?[
    ['To inspect',palette.yellow,task=>departmentStage(task)==='field'],
    ['Corrective action',palette.slate,task=>departmentStage(task)==='inspected'],
    ['Submitted for review',palette.ink,task=>departmentStage(task)==='atr'],
    ['Verified',palette.green,task=>task.status==='Verified'],
  ]:[
    ['Nodal inbox',palette.yellow,task=>['intake','accepted','reroute'].includes(departmentStage(task))],
    ['Field work',palette.slate,task=>['field','inspected'].includes(departmentStage(task))],
    ['ATR review',palette.ink,task=>departmentStage(task)==='atr'],
    ['Verified',palette.green,task=>task.status==='Verified'],
  ];
  return <div className="staff-overview">
    <div className="kpi-grid">
      <KpiCard label={field?'My assigned tasks':'Department tasks'} value={tasks.length} hint={open.length+' still open'} tone="neutral"/>
      <KpiCard label="Verified" value={verified.length} hint="Accepted by the grievance officer" tone="sage"/>
      <KpiCard label="Escalations" value={escalated.length} hint="Open tasks with officer escalations" tone="accent"/>
      <KpiCard label="Overdue" value={overdue.length} hint="Past the department SLA target" tone="danger"/>
    </div>
    <div className="chart-grid">
      <DonutChart title={field?'My work by stage':'Work by queue'} subtitle="Where each task sits right now"
        centerValue={open.length} centerLabel="open" emptyText="No tasks assigned yet."
        segments={groups.map(([label,color,match])=>({label,color,value:tasks.filter(match).length}))}/>
      <BarChart title="Priority breakdown" subtitle="All assigned tasks by priority" emptyText="No tasks assigned yet."
        items={priorities.map(value=>({label:value,color:priorityColors[value]??palette.slate,value:tasks.filter(task=>task.priority===value).length}))}/>
    </div>
    <StackedBars title="Priority by stage" subtitle="How urgent the work is at each stage" emptyText="No tasks assigned yet."
      legend={priorities.map(value=>({label:value,color:priorityColors[value]??palette.slate}))}
      rows={groups.map(([label,,match])=>({label,segments:priorities.map(value=>({label:value,color:priorityColors[value]??palette.slate,
        value:tasks.filter(task=>match(task)&&task.priority===value).length}))}))}/>
    <section className="chart-card">
      <header className="chart-head"><h2>Needs attention</h2><p>Open tasks past their department target date</p></header>
      {overdue.length?<ul className="attention-list">{overdue.slice(0,6).map(task=><li key={task.caseReference+task.id} data-priority={task.priority}>
        <div><strong>{task.title}</strong><small>{task.caseReference} · {task.caseTitle}</small></div>
        <span className="overdue-chip">Due {date(task.slaDueAt)}</span>
      </li>)}</ul>:<p className="chart-empty">No overdue tasks. Everything is on schedule.</p>}
    </section>
  </div>;
}

function canActOn(task,duty){
  if(task.caseStatus!=='In Progress'||task.status==='Verified')return false;
  return (duty==='field'?['field','inspected']:['intake','accepted','atr']).includes(departmentStage(task));
}

export default function DepartmentWorkspace(){
  const [account,setAccount]=useState(null);
  const [tasks,setTasks]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const navigate=useNavigate();
  const section=useLocation().pathname.split('/')[2]||'overview';
  const [revision,setRevision]=useState(0);
  const [assignment,setAssignment]=useState(null);
  const [status,setStatus]=useState('');
  const [priority,setPriority]=useState('');
  const [query,setQuery]=useState('');

  useEffect(()=>{
    let active=true;
    let pending=false;
    async function load(){
      if(pending)return;
      pending=true;
      try{
        const user=await api('/department/session');
        const rows=await api('/department/tasks');
        if(active){setAccount(user);setTasks(rows);setError('');}
      }catch(err){
        if(active){
          if(err.status===401)setAccount(null);
          else setError(err.message);
        }
      }finally{
        pending=false;
        if(active)setLoading(false);
      }
    }
    load();
    const timer=setInterval(()=>{if(!document.hidden)load();},20000);
    return ()=>{active=false;clearInterval(timer);};
  },[revision]);

  async function logout(){
    try{await api('/department/logout',{});navigate('/login?role=department',{replace:true});}
    catch(err){setError(err.message);}
  }
  if(loading)return <main className="waiting" role="status">Opening department workspace…</main>;
  if(!account)return error?<main className="waiting"><ErrorNote message={error}/></main>:
    <Navigate to="/login?role=department" replace/>;

  const states=['Assigned','In Progress','Returned','Awaiting verification','Verified'];
  const statusOf=task=>task.evidence?.demo&&task.status==='Awaiting verification'?'Assigned':task.status;
  const sectionTasks=tasks.filter(task=>{
    const stage=departmentStage(task);
    if(section==='verified')return task.status==='Verified';
    if(task.status==='Verified')return false;
    if(section==='intake')return ['intake','accepted','reroute'].includes(stage);
    if(section==='field')return ['field','inspected'].includes(stage);
    if(section==='review')return ['atr','verification'].includes(stage);
    if(section==='escalations')return task.escalations?.length>0;
    return true;
  });
  if(section==='actions')return <Navigate to={account.duty==='field'?'/department/field':'/department/intake'} replace/>;
  if(account.duty==='field'&&section==='escalations')return <Navigate to="/department" replace/>;
  const filtered=sectionTasks.filter(task=>(!status||statusOf(task)===status)&&(!priority||task.priority===priority)
    &&[task.title,task.caseReference,task.location].some(value=>value?.toLowerCase().includes(query.trim().toLowerCase())));
  const ordered=[...filtered].sort((a,b)=>priorities.indexOf(a.priority)-priorities.indexOf(b.priority)||oldestFirst(a,b));
  const renderTask=task=><DepartmentTask key={task.caseReference+task.id} task={task} duty={account.duty} showEscalations={section==='escalations'} onAssigned={setAssignment}
    onUpdate={updated=>setTasks(rows=>rows.map(row=>row.id===updated.id&&row.caseReference===updated.caseReference?updated:row))}/>;

  return <Portal user={account} logout={logout} workspace={account.department} accountLabel="Department officer"
    root="/department" navigation={account.duty==='field'?navigation.filter(([path])=>!['/department/intake','/department/escalations'].includes(path)):navigation} navigationLabel="Department navigation">
    <Heading title={navigation.find(([path])=>path==='/department'+(section==='overview'?'':'/'+section))?.[1]||'Department workspace'}
      subtitle={account.duty==='field'?'Field officer workspace':'Departmental nodal desk'}
      action={<button type="button" className="btn outline" onClick={()=>setRevision(value=>value+1)}>Refresh tasks and messages</button>}/>
    <ErrorNote message={error}/>
    {assignment&&<WorkDialog title="Assignment sent" subtitle={assignment.caseReference} onClose={()=>setAssignment(null)}>
      <div className="assignment-confirmation">
        <CheckCircle2 size={52} aria-hidden="true"/>
        <p><strong>{staffName(assignment.workflow?.workerName,'Field officer')}</strong> can now open this task in Field work.</p>
        <button className="btn primary" type="button" onClick={()=>setAssignment(null)}>Done</button>
      </div>
    </WorkDialog>}
    {section==='overview'?<WorkloadCharts tasks={tasks} duty={account.duty}/>:<>
      <section className="card panel department-queue-filters" aria-label="Filter assigned work">
        <label>Search tasks<input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Case, location or task"/></label>
        <label>Status<select value={status} onChange={event=>setStatus(event.target.value)}>
          <option value="">All statuses</option>{states.map(value=><option key={value}>{value}</option>)}
        </select></label>
        <label>Priority<select value={priority} onChange={event=>setPriority(event.target.value)}>
          <option value="">All priorities</option>{priorities.map(value=><option key={value}>{value}</option>)}
        </select></label>
      </section>
      <section className="department-queue" aria-label="Department tasks">
        {ordered.length?ordered.map(renderTask):<p>{sectionTasks.length?'No tasks match these filters.':'No tasks in this section now.'}</p>}
      </section>
    </>}
  </Portal>;
}