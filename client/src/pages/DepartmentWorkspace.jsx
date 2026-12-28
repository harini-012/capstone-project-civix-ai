import {departmentStage,workflowLabels} from '../../../shared/department-workflow.js';
import {DepartmentQuestions} from '../DepartmentQuestions';
import {priorities} from '../../../shared/priority.js';
import {Activity,EscalationDetails,WorkDialog} from '../CaseActivity';
import React,{useEffect,useState} from 'react';
import {Link,Navigate,useLocation,useNavigate} from 'react-router-dom';
import {ClipboardList,LayoutDashboard,Bell,ShieldCheck,MapPin} from 'lucide-react';
import {api,date} from '../api';
import {ErrorNote,Heading,Portal,Status} from '../components';

const navigation=[
  ['/department','Overview',LayoutDashboard],
  ['/department/intake','Nodal inbox',ClipboardList],
  ['/department/field','Field work',MapPin],
  ['/department/review','ATR review',ShieldCheck],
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
  return <section className="department-case-context">
    <h3>Case brief</h3>
    <p><strong>Work instructions:</strong> {task.title}</p>
    <ErrorNote message={error}/>
    {!context&&!error&&<p role="status">Loading case context…</p>}
    {context?.reports.length>0&&<button type="button" className="btn outline" disabled={busy} onClick={summarise}>
      {busy?'Preparing summary…':'Generate AI summary'}
    </button>}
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

function WorkflowControls({task,duty,onUpdate}){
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
      if(result.id)onUpdate({...result,location:task.location});
      setNotice(result.id?'Workflow updated.':'Request sent. Reopen the work record to check the reply.');
      setAction('');
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  if(task.caseStatus!=='In Progress'||task.status==='Verified')return null;
  const available=choices[stage]??[];
  return <section className="department-workflow-controls">
    <h3>{stage==='accepted'?'Jurisdiction accepted. Assign the field officer next.':'Next action'}</h3>
    <p>{{
      intake:'Confirm this issue belongs to your department to unlock field assignment.',
      field:'Record the site or records inspection before posting work progress.',
      inspected:'Record progress or prepare the Action Taken Report below.',
      atr:'Review the submitted proof and draft reply, then approve or return the ATR.',
      reroute:'Waiting for the Grievance Officer to reroute the case.',
      verification:'Waiting for final grievance verification.',
    }[stage]}</p>
    <div className="inline-actions">
      {available.map(([value,label],index)=><button key={value} type="button" className={'btn '+(index===0?'primary':'outline')}
        disabled={busy} aria-expanded={value==='accept'?undefined:action===value}
        onClick={()=>{setError('');setNotice('');if(value==='accept')run(value);else setAction(value);}}>
        {label}
      </button>)}
    </div>
    {action&&<form className="work-form department-action-form" onSubmit={event=>{
      event.preventDefault();run(action,Object.fromEntries(new FormData(event.currentTarget)));
    }}>
      {action==='assign'&&<label>Available field officer<select name="worker" required defaultValue="">
        <option value="">Choose a field officer</option>{options.map(row=><option key={row.id} value={row.id}>{row.name}{row.unit?' · '+row.unit:''}</option>)}
      </select>{!options.length&&<small>No available workers are listed. Ask the administrator to provision a field officer.</small>}</label>}
      {['clarify','feedback'].includes(action)&&<label>Linked citizen report<select name="complaint" required defaultValue="">
        <option value="">Choose the report</option>{options.map(row=><option key={row.reference} value={row.reference}>{row.reference} · {row.title}</option>)}
      </select></label>}
      {!['accept','assign'].includes(action)&&<label>{['clarify','feedback'].includes(action)?'Question for the citizen':'Action notes'}
        <textarea name="note" rows={3} minLength={['clarify','feedback'].includes(action)?10:8}
          maxLength={['clarify','feedback'].includes(action)?400:700} required/>
      </label>}
      <button className="btn primary" disabled={busy}>{busy?'Saving…':action==='assign'?'Confirm assignment':'Save and continue'}</button>
      <button type="button" className="btn outline" disabled={busy} onClick={()=>setAction('')}>Cancel</button>
    </form>}
    <ErrorNote message={error}/>{notice&&<p role="status">{notice}</p>}
  </section>;
}

function DepartmentTask({task,duty,showEscalations,onUpdate}){
  const [open,setOpen]=useState(false);
  const [action,setAction]=useState('progress');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [replyTo,setReplyTo]=useState(null);
  async function replyToEscalation(event,entry){
    event.preventDefault();setBusy(true);setError('');
    try{
      const message=new FormData(event.currentTarget).get('message');
      const updated=await api(updatesPath(task).replace(/progress$/,'escalation-reply'),{message,since:entry.since});
      onUpdate({...updated,location:task.location});setReplyTo(null);setNotice('Reply sent to the grievance officer.');
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  async function submit(event){
    event.preventDefault();
    const form=event.currentTarget;
    setBusy(true);setError('');setNotice('');
    try {
      const {photo,...fields}=Object.fromEntries(new FormData(form));
      const attachment=photo?.size?await encodeEvidence(photo):undefined;
      const updated=await api(updatesPath(task),{...fields,attachment});
      onUpdate({...updated,location:task.location});
      setNotice(departmentStage(updated)==='atr'?'ATR sent to the nodal officer.':'Progress saved.');
      form.reset();
      setOpen(false);
    } catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  const replacesDemo=task.status==='Awaiting verification'&&task.evidence?.demo===true;
  const pending=(task.escalations??[]).some(entry=>!task.departmentUpdates?.at(-1)?.at
    || new Date(entry.at)>new Date(task.departmentUpdates.at(-1).at));
  const stage=departmentStage(task);
  const slaHoursLeft=task.slaDueAt?Math.ceil((+new Date(task.slaDueAt)-Date.now())/3600000):null;
  const canEdit=duty==='field'&&task.caseStatus==='In Progress'&&stage==='inspected';
  return <article className="card panel department-task work-task" data-priority={task.priority}>
    <small>{task.caseReference} · {task.caseTitle}</small>
    <h2>{task.title}</h2>
    <div className="inline-actions"><span className="work-priority">{workflowLabels[stage]}</span><Status value={stage==='intake'?'Awaiting acceptance':stage==='accepted'?'Unassigned':replacesDemo?'Unassigned':task.status}/></div>
    {task.workflow?.workerName&&<p><strong>Field officer:</strong> {task.workflow.workerName} · {task.workflow.unit}</p>}
    {task.slaDueAt&&<p><strong>Department SLA target:</strong> {date(task.slaDueAt)}
      {task.caseStatus==='In Progress'&&task.status!=='Verified'&&
        (slaHoursLeft>0?' · '+slaHoursLeft+' hours remaining':' · Overdue')}
    </p>}
    <div className="work-facts">
      <div><strong>Reported location</strong><p>{task.location||'Location not recorded'}</p></div>
      <div><strong>Last activity</strong><p>{task.since?date(task.since):'No activity recorded'}</p></div>
    </div>
    {task.questions?.some(question=>!question.reply)&&<p className="inactivity-alert">Grievance Officer requested more information</p>}
    {!showEscalations&&pending&&<p className="inactivity-alert">Follow-up requested by the Grievance Officer</p>}
    {showEscalations&&task.escalations?.slice().reverse().map((entry,index)=><details key={index}>
      <summary>{entry.subject||'Officer escalation'} · {date(entry.at)}</summary>
      <EscalationDetails entry={entry}/>
      {task.caseStatus==='In Progress'&&task.status!=='Verified'&&<div className="inline-actions">
        <button type="button" className="btn primary" onClick={()=>{setReplyTo(entry.since);setError('');}}>Reply to escalation</button>
        {canEdit&&<button type="button" className="btn outline" onClick={()=>{setAction('progress');setOpen(true);}}>Post work progress</button>}
      </div>}
      {replyTo===entry.since&&<form className="work-form department-action-form" onSubmit={event=>replyToEscalation(event,entry)}>
        <label>Reply to grievance officer<textarea name="message" rows={3} minLength={8} maxLength={700} required/></label>
        <ErrorNote message={error}/>
        <button className="btn primary" disabled={busy}>Send reply</button>
        <button type="button" className="btn outline" onClick={()=>setReplyTo(null)}>Cancel</button>
      </form>}
    </details>)}
    {task.returnReason&&<p className="inactivity-alert">{stage==='reroute'?'Returned for rerouting':'Returned for correction'} · {task.returnReason}</p>}
    {notice&&<p className="success" role="status">{notice}</p>}
    {!showEscalations&&<div className="inline-actions">
      <button type="button" className="btn primary" onClick={()=>setOpen(true)}>
        {stage==='intake'?'Review jurisdiction':stage==='accepted'?'Assign field officer':stage==='atr'?'Review ATR':canEdit?'Update work record':'Open work record'}
      </button>
    </div>}
    {open&&<WorkDialog title={task.title} subtitle={task.caseReference} onClose={()=>{setOpen(false);setError('');}}>
      <WorkflowControls key={stage} task={task} duty={duty} onUpdate={onUpdate}/>
      <TaskContext task={task}/>
      {task.workflow?.inspection&&<p className="auth-note"><strong>Inspection:</strong> {task.workflow.inspection.note}</p>}
      {task.workflow?.history?.length>0&&<details><summary>Department decisions</summary>
        <ul>{task.workflow.history.map((event,index)=><li key={index}>{event.label} · {event.by}{event.note?' · '+event.note:''}</li>)}</ul>
      </details>}
      {task.evidence?.draftReply&&<section className="auth-note"><strong>Draft reply:</strong> {task.evidence.draftReply}
        <p><strong>Outcome:</strong> {task.evidence.outcome==='reasoned-rejection'?'Reasoned rejection':'Corrective action completed'}</p>
        <p><strong>Action taken:</strong> {task.evidence.note}</p>
        {task.evidence.proofReference&&<p><strong>Proof reference:</strong> {task.evidence.proofReference}</p>}
        {task.evidence.proofUrl&&<a href={task.evidence.proofUrl} rel="noreferrer" target="_blank">Open evidence link</a>}
      </section>}
      {task.evidence?.attachmentId&&<a className="btn outline" target="_blank" rel="noreferrer"
        href={'/api/department/evidence/'+encodeURIComponent(task.evidence.attachmentId)}>View completion photo</a>}
      {canEdit&&<form className="work-form" onSubmit={submit}>
        <h3>Post a department update</h3>
        <div className="inline-actions">
          <button type="button" className={'btn '+(action==='progress'?'primary':'outline')} onClick={()=>setAction('progress')}>Record progress</button>
          <button type="button" className={'btn '+(action==='submit'?'primary':'outline')} onClick={()=>setAction('submit')}>Prepare ATR</button>
        </div>
        <input type="hidden" name="action" value={action}/>
        <div className="work-form-row">
          <label>Work location<input name="location" defaultValue={task.location??''} maxLength={160} required placeholder="Street, ward or site"/></label>
          <label>Date work took place<input name="workDate" type="date" required/></label>
        </div>
        <label>{action==='submit'?'Work completed':'Work done so far'}<textarea name="note" rows={3} minLength={8} maxLength={600} required/></label>
        <label>Next step or blocker<textarea name="nextStep" rows={2} maxLength={400} required={action==='progress'}/></label>
        <fieldset><legend>{action==='submit'?'Completion proof':'Supporting evidence (optional)'}</legend>
          {action==='submit'&&<>
            <label>Field outcome<select name="outcome" required><option value="">Select outcome</option>
              <option value="resolved">Corrective action completed</option>
              <option value="reasoned-rejection">Reasoned rejection</option>
            </select></label>
            <label>Draft reply for citizen<textarea name="draftReply" rows={3} minLength={10} maxLength={700} required/></label>
            <p>Attach a photo or supply a proof reference or HTTPS link.</p>
            <label>Completion photo (up to 1 MB)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"/></label>
          </>}
          <div className="work-form-row">
            <label>Photo, report or inspection reference<input name="proofReference" maxLength={160} placeholder="Inspection report number"/></label>
            <label>HTTPS link to proof<input type="url" name="proofUrl" maxLength={1500} placeholder="https://"/></label>
          </div>
        </fieldset>
        <ErrorNote message={error}/>
        <button type="submit" className="btn primary" disabled={busy}>{busy?'Saving…':action==='submit'?'Send ATR for nodal review':'Post progress'}</button>
      </form>}
      <DepartmentQuestions task={task} reference={task.caseReference} role="department" open={task.caseStatus==='In Progress'}
        onChange={questions=>onUpdate({...task,questions})}/>
      <Activity task={task}/>
    </WorkDialog>}
  </article>;

}

export default function DepartmentWorkspace(){
  const [account,setAccount]=useState(null);
  const [tasks,setTasks]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const navigate=useNavigate();
  const section=useLocation().pathname.split('/')[2]||'overview';
  const [revision,setRevision]=useState(0);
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
    if(section==='intake')return ['intake','accepted','reroute'].includes(stage);
    if(section==='field')return ['field','inspected'].includes(stage);
    if(section==='review')return ['atr','verification'].includes(stage);
    if(section==='escalations')return task.escalations?.length>0;
    return true;
  });
  const filtered=sectionTasks.filter(task=>(!status||statusOf(task)===status)&&(!priority||task.priority===priority)
    &&[task.title,task.caseReference,task.location].some(value=>value?.toLowerCase().includes(query.trim().toLowerCase())));
  const ordered=[...filtered].sort((a,b)=>priorities.indexOf(a.priority)-priorities.indexOf(b.priority)||oldestFirst(a,b));
  const renderTask=task=><DepartmentTask key={task.caseReference+task.id} task={task} duty={account.duty} showEscalations={section==='escalations'}
    onUpdate={updated=>setTasks(rows=>rows.map(row=>row.id===updated.id&&row.caseReference===updated.caseReference?updated:row))}/>;
  return <Portal user={account} logout={logout} workspace={account.department} accountLabel="Department officer"
    root="/department" navigation={account.duty==='field'?navigation.filter(([path])=>path!=='/department/intake'):navigation} navigationLabel="Department navigation">
    <Heading title={navigation.find(([path])=>path==='/department'+(section==='overview'?'':'/'+section))?.[1]||'Department workspace'}
      subtitle={account.duty==='field'?'Field officer workspace':'Departmental nodal desk'}
      action={<button type="button" className="btn outline" onClick={()=>setRevision(value=>value+1)}>Refresh tasks and messages</button>}/>
    <ErrorNote message={error}/>
    {section==='overview'?<section className="department-overview">
      <div className="card panel department-overview-heading">
        <h2>Work at a glance</h2>
        <p>{account.duty==='field'?'Open Field work to inspect an assignment or prepare an ATR.':
          'Start in the Nodal inbox. Review jurisdiction, then assign an available field officer.'}</p>
      </div>
      <div className="department-overview-grid">
        {navigation.filter(([path])=>path!=='/department'&&(account.duty!=='field'||path!=='/department/intake')).map(([path,label,Icon])=>{
          const key=path.split('/').at(-1);
          const count=tasks.filter(task=>{
            const stage=departmentStage(task);
            if(key==='intake')return ['intake','accepted','reroute'].includes(stage);
            if(key==='field')return ['field','inspected'].includes(stage);
            if(key==='review')return stage==='atr';
            return task.escalations?.length>0;
          }).length;
          const description={intake:'Review jurisdiction and assign a worker',field:'Inspect the issue and record progress',
            review:'Review proof and submit for final verification',escalations:'Read and reply to officer follow-ups'}[key];
          return <article className="card panel" key={path}>
            <div><Icon size={18} aria-hidden="true"/><h3>{label}</h3><strong>{count}</strong></div>
            <p>{description}</p><Link className="btn outline" to={path}>Open {label.toLowerCase()}</Link>
          </article>;
        })}
      </div>
    </section>:<>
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
    </section></>}
  </Portal>;
}