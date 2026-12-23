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

function DepartmentTask({task,onUpdate}){
  const [open,setOpen]=useState(false);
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
  const last=task.departmentUpdates?.at(-1);
  const replacesDemo=task.status==='Awaiting verification'&&task.evidence?.demo===true;
  return <article className="card panel department-task">
    <div className="panel-head"><div><h2>{task.title}</h2><small>{task.caseTitle} · {task.caseReference}</small></div>
      <div className="inline-actions"><span className="officer-priority">{task.priority} priority</span><Status value={replacesDemo?'Assigned':task.status}/></div>
    </div>
    {task.escalations?.length>0&&<details className="inactivity-alert" open>
      <summary>Messages from the grievance officer ({task.escalations.length})</summary>
      {[...task.escalations].reverse().map(message=><div key={message.since}>
        <small>{date(message.at)}</small><p className="preserve">{message.message}</p>
      </div>)}
    </details>}
    {replacesDemo&&<p>Record an actual work update to replace the sample evidence.</p>}
    {last&&<p className="preserve"><strong>Latest update</strong> · {last.note} <small>{date(last.at)}</small></p>}
    {task.returnReason&&<p className="auth-note">Returned for correction · {task.returnReason}</p>}
    {notice&&<p className="success" role="status">{notice}</p>}
    {task.caseStatus==='In Progress'&&(replacesDemo||editable.includes(task.status))&&<>
      <button type="button" className="btn outline" disabled={busy} aria-expanded={open}
        onClick={()=>setOpen(value=>!value)}>{open?'Cancel':'Update task'}</button>
      {open&&<form onSubmit={submit}>
        <label>Action<select name="action"><option value="progress">Record progress</option><option value="submit">Submit completion note</option></select></label>
        <label>Work note<textarea name="note" required minLength={8} maxLength={600} rows={3}
          placeholder="Describe what you checked or completed."/></label>
        <ErrorNote message={error}/>
        <button className="btn primary" disabled={busy}>{busy?'Saving…':'Save update'}</button>
      </form>}
    </>}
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
    {['High','Normal'].map(priority=><section className="department-task-list department-work-group" key={priority}>
      <h2>{priority} priority</h2>
      {active.some(task=>task.priority===priority)?active.filter(task=>task.priority===priority).sort(oldestFirst).map(renderTask):
        <p>No active tasks at this priority.</p>}
    </section>)}
    {tasks.some(task=>!needsWork(task))&&<details className="department-work-group">
      <summary>Submitted and completed tasks</summary>
      <div className="department-task-list">{tasks.filter(task=>!needsWork(task)).map(renderTask)}</div>
    </details>}
  </Portal>;
}