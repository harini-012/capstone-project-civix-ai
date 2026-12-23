import {DepartmentQuestions} from '../DepartmentQuestions';
import {priorities} from '../../../shared/priority.js';
import {Activity,Priority,WorkDialog} from '../CaseActivity';
import React,{useEffect,useState} from 'react';
import {Navigate,useNavigate} from 'react-router-dom';
import {ClipboardList} from 'lucide-react';
import {api} from '../api';
import {ErrorNote,Heading,Portal,Status} from '../components';

const navigation=[['/department','Assigned tasks',ClipboardList]];
const oldestFirst=(a,b)=>(a.since??'').localeCompare(b.since??'')
  || a.caseReference.localeCompare(b.caseReference) || a.id.localeCompare(b.id);
const editable=['Assigned','In Progress','Returned'];
const updatesPath=task=>'/department/cases/'+encodeURIComponent(task.caseReference)
  +'/tasks/'+encodeURIComponent(task.id)+'/progress';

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
      const updated=await api(updatesPath(task),Object.fromEntries(new FormData(form)));
      onUpdate(updated);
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
    <div className="panel-head"><div><h2>{task.title}</h2><small>{task.caseTitle} · {task.caseReference}</small></div>
      <div className="inline-actions"><Priority value={task.priority}/><Status value={replacesDemo?'Assigned':task.status}/></div>
    </div>
    {task.questions?.some(question=>!question.reply)&&<p className="inactivity-alert">Grievance Officer requested more information</p>}
    {pending&&<p className="inactivity-alert">Follow-up requested by the Grievance Officer</p>}
    {task.returnReason&&<p className="inactivity-alert">Returned for correction by the Grievance Officer</p>}
    {notice&&<p className="success" role="status">{notice}</p>}
    <div className="inline-actions">
      <button type="button" className="btn outline" onClick={()=>setOpen(true)}>{canEdit?'Open work record':'View work record'}</button>
    </div>
    {open&&<WorkDialog title={task.title} subtitle={task.caseReference} onClose={()=>{setOpen(false);setError('');}}>
      {canEdit&&<form className="work-form" onSubmit={submit}>
        <h3>Post a department update</h3>
        <label>Update type<select name="action" value={action} onChange={event=>setAction(event.target.value)}>
          <option value="progress">Record progress</option><option value="submit">Submit completion for verification</option>
        </select></label>
        <div className="work-form-row">
          <label>Work location<input name="location" maxLength={160} required placeholder="Street, ward or site"/></label>
          <label>Date work took place<input name="workDate" type="date" required/></label>
        </div>
        <label>{action==='submit'?'Work completed':'Work done so far'}<textarea name="note" rows={3} minLength={8} maxLength={600} required/></label>
        <label>Next step or blocker<textarea name="nextStep" rows={2} maxLength={400} required={action==='progress'}/></label>
        <fieldset><legend>{action==='submit'?'Completion proof':'Supporting evidence (optional)'}</legend>
          {action==='submit'&&<p>Provide at least one proof reference or HTTPS link.</p>}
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
  const needsWork=task=>task.caseStatus==='In Progress'
    &&(editable.includes(task.status)||(task.status==='Awaiting verification'&&task.evidence?.demo===true));
  const active=tasks.filter(needsWork);
  const renderTask=task=><DepartmentTask key={task.caseReference+task.id} task={task}
    onUpdate={updated=>setTasks(rows=>rows.map(row=>row.id===updated.id&&row.caseReference===updated.caseReference?updated:row))}/>;
  return <Portal user={account} logout={logout} workspace={account.department} accountLabel="Department officer"
    root="/department" navigation={navigation} navigationLabel="Department navigation">
    <Heading title="Assigned tasks" subtitle="Work through high-priority cases first. Within each priority, the longest-waiting tasks appear first."
      action={<button type="button" className="btn outline" onClick={()=>setRevision(value=>value+1)}>Refresh tasks and messages</button>}/>
    <ErrorNote message={error}/>
    {priorities.map(priority=><section className="department-task-list department-work-group" key={priority}>
      <h2><Priority value={priority}/></h2>
      {active.some(task=>task.priority===priority)?active.filter(task=>task.priority===priority).sort(oldestFirst).map(renderTask):
        <p>No active tasks at this priority.</p>}
    </section>)}
    {tasks.some(task=>!needsWork(task))&&<details className="department-work-group">
      <summary>Submitted and completed tasks</summary>
      <div className="department-task-list">{tasks.filter(task=>!needsWork(task)).map(renderTask)}</div>
    </details>}
  </Portal>;
}