import {DepartmentQuestions} from '../DepartmentQuestions';
import {priorities} from '../../../shared/priority.js';
import {Activity,Priority,WorkDialog} from '../CaseActivity';
import React,{useEffect,useState} from 'react';
import {Navigate,useNavigate} from 'react-router-dom';
import {ClipboardList} from 'lucide-react';
import {api,date} from '../api';
import {ErrorNote,Heading,Portal,Status} from '../components';

const navigation=[['/department','Assigned tasks',ClipboardList]];
const oldestFirst=(a,b)=>(a.since??'').localeCompare(b.since??'')
  || a.caseReference.localeCompare(b.caseReference) || a.id.localeCompare(b.id);
const editable=['Assigned','In Progress','Returned'];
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
    </details>)}
    {context?.updates.length>0&&<details><summary>Recent case updates</summary>
      <ul>{context.updates.map((entry,index)=><li key={index}>{entry.label} · {date(entry.at)}</li>)}</ul>
    </details>}
  </section>;
}

function DepartmentTask({task,onUpdate}){
  const [open,setOpen]=useState(false);
  const [action,setAction]=useState('progress');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  async function submit(event){
    event.preventDefault();
    const form=event.currentTarget;
    setBusy(true);setError('');setNotice('');
    try {
      const {photo,...fields}=Object.fromEntries(new FormData(form));
      const attachment=photo?.size?await encodeEvidence(photo):undefined;
      const updated=await api(updatesPath(task),{...fields,attachment});
      onUpdate({...updated,location:task.location});
      setNotice(updated.status==='Awaiting verification'?'Completion sent for verification.':'Progress saved.');
      form.reset();
      setOpen(false);
    } catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  const replacesDemo=task.status==='Awaiting verification'&&task.evidence?.demo===true;
  const pending=(task.escalations??[]).some(entry=>!task.departmentUpdates?.at(-1)?.at
    || new Date(entry.at)>new Date(task.departmentUpdates.at(-1).at));
  const canEdit=task.caseStatus==='In Progress'&&(replacesDemo||editable.includes(task.status));
  return <article className="card panel department-task work-task" data-priority={task.priority}>
    <small>{task.caseReference} · {task.caseTitle}</small>
    <h2>{task.title}</h2>
    <div className="inline-actions"><Priority value={task.priority}/><Status value={replacesDemo?'Assigned':task.status}/></div>
    <div className="work-facts">
      <div><strong>Reported location</strong><p>{task.location||'Location not recorded'}</p></div>
      <div><strong>Last activity</strong><p>{task.since?date(task.since):'No activity recorded'}</p></div>
    </div>
    {task.questions?.some(question=>!question.reply)&&<p className="inactivity-alert">Grievance Officer requested more information</p>}
    {pending&&<p className="inactivity-alert">Follow-up requested by the Grievance Officer</p>}
    {task.returnReason&&<p className="inactivity-alert">Returned for correction by the Grievance Officer</p>}
    {notice&&<p className="success" role="status">{notice}</p>}
    <div className="inline-actions">
      <button type="button" className="btn outline" onClick={()=>setOpen(true)}>{canEdit?'Open work record':'View work record'}</button>
    </div>
    {open&&<WorkDialog title={task.title} subtitle={task.caseReference} onClose={()=>{setOpen(false);setError('');}}>
      <TaskContext task={task}/>
      {task.evidence?.attachmentId&&<a className="btn outline" target="_blank" rel="noreferrer"
        href={'/api/department/evidence/'+encodeURIComponent(task.evidence.attachmentId)}>View completion photo</a>}
      {canEdit&&<form className="work-form" onSubmit={submit}>
        <h3>Post a department update</h3>
        <label>Update type<select name="action" value={action} onChange={event=>setAction(event.target.value)}>
          <option value="progress">Record progress</option><option value="submit">Submit completion for verification</option>
        </select></label>
        <div className="work-form-row">
          <label>Work location<input name="location" defaultValue={task.location??''} maxLength={160} required placeholder="Street, ward or site"/></label>
          <label>Date work took place<input name="workDate" type="date" required/></label>
        </div>
        <label>{action==='submit'?'Work completed':'Work done so far'}<textarea name="note" rows={3} minLength={8} maxLength={600} required/></label>
        <label>Next step or blocker<textarea name="nextStep" rows={2} maxLength={400} required={action==='progress'}/></label>
        <fieldset><legend>{action==='submit'?'Completion proof':'Supporting evidence (optional)'}</legend>
          {action==='submit'&&<>
            <p>Attach a photo or supply a proof reference or HTTPS link.</p>
            <label>Completion photo (up to 1 MB)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"/></label>
          </>}
          <div className="work-form-row">
            <label>Photo, report or inspection reference<input name="proofReference" maxLength={160} placeholder="Inspection report number"/></label>
            <label>HTTPS link to proof<input type="url" name="proofUrl" maxLength={1500} placeholder="https://"/></label>
          </div>
        </fieldset>
        <ErrorNote message={error}/>
        <button type="submit" className="btn primary" disabled={busy}>{busy?'Saving…':action==='submit'?'Send for verification':'Post progress'}</button>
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
  const [revision,setRevision]=useState(0);
  const [status,setStatus]=useState('');
  const [priority,setPriority]=useState('');
  const [query,setQuery]=useState('');

  useEffect(()=>{
    let active=true;
    api('/department/session').then(async user=>{
      if(!active)return;
      setAccount(user);
      const rows=await api('/department/tasks');
      if(active)setTasks(rows);
    }).catch(err=>{if(active&&err.status!==401)setError(err.message);})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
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
  const filtered=tasks.filter(task=>(!status||statusOf(task)===status)&&(!priority||task.priority===priority)
    &&[task.title,task.caseReference,task.location].some(value=>value?.toLowerCase().includes(query.trim().toLowerCase())));
  const ordered=[...filtered].sort((a,b)=>priorities.indexOf(a.priority)-priorities.indexOf(b.priority)||oldestFirst(a,b));
  const renderTask=task=><DepartmentTask key={task.caseReference+task.id} task={task}
    onUpdate={updated=>setTasks(rows=>rows.map(row=>row.id===updated.id&&row.caseReference===updated.caseReference?updated:row))}/>;
  return <Portal user={account} logout={logout} workspace={account.department} accountLabel="Department officer"
    root="/department" navigation={navigation} navigationLabel="Department navigation">
    <Heading title="Assigned tasks" subtitle="Work through high-priority cases first. Within each priority, the longest-waiting tasks appear first."
      action={<button type="button" className="btn outline" onClick={()=>setRevision(value=>value+1)}>Refresh tasks and messages</button>}/>
    <ErrorNote message={error}/>
    <section className="metrics" aria-label="Department task totals">
      {states.map(value=><div key={value} className="card metric"><span>{value}<strong>
        {tasks.filter(task=>statusOf(task)===value).length}
      </strong></span></div>)}
    </section>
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
      {ordered.length?ordered.map(renderTask):<p>{tasks.length?'No tasks match these filters.':'No tasks are assigned to your department now.'}</p>}
    </section>
  </Portal>;
}