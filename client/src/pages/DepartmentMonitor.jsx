import {DepartmentQuestions} from '../DepartmentQuestions';
import {Activity,Priority,WorkDialog} from '../CaseActivity';
import React,{useEffect,useState} from 'react';
import {Link,useParams} from 'react-router-dom';
import {ArrowUpRight,Building2} from 'lucide-react';
import {api,date} from '../api';
import {ErrorNote,Heading,Status} from '../components';

function useOfficerData(path){
  const [data,setData]=useState(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(true);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;
    setBusy(true);setError('');
    async function load(){
      try{const value=await api(path);if(active){setData(value);setError('');}}
      catch(err){if(active)setError(err.message);}
      finally{if(active)setBusy(false);}
    }
    load();
    const timer=setInterval(load,60_000);
    return ()=>{active=false;clearInterval(timer);};
  },[path,revision]);
  return {data,error,busy,refresh:()=>setRevision(value=>value+1)};
}

export function DepartmentBoard(){
  const {data,error,busy,refresh}=useOfficerData('/officer/departments');
  return <>
    <Heading title="Departments" subtitle="Track assigned work across all 10 departments. Open a card to see tasks and progress updates."
      action={<button type="button" className="btn outline" disabled={busy} onClick={refresh}>Refresh</button>}/>
    <ErrorNote message={error}/>
    {busy&&<p role="status">Loading departments…</p>}
    {data&&<div className="department-board">{data.map(({name,counts,inactive,needsEscalation})=>{
      return <article key={name} className="card department-card">
        <span className="icon"><Building2 size={19} aria-hidden="true"/></span>
        <h2>{name}</h2>
        <dl><div><dt>Assigned</dt><dd>{counts.Assigned||0}</dd></div>
          <div><dt>In progress</dt><dd>{counts['In Progress']||0}</dd></div>
          <div><dt>Returned</dt><dd>{counts.Returned||0}</dd></div>
          <div><dt>To verify</dt><dd>{counts['Awaiting verification']||0}</dd></div>
          <div><dt>Verified</dt><dd>{counts.Verified||0}</dd></div></dl>
        {inactive>0&&<span className="inactivity-alert">{inactive} inactive · {needsEscalation} to escalate</span>}
        <Link className="btn primary department-card-action" to={'/officer/departments/'+encodeURIComponent(name)}>View tasks <ArrowUpRight size={16} aria-hidden="true"/></Link>
      </article>;
    })}</div>}
  </>;
}

export function DepartmentDetail(){
  const {name}=useParams();
  return <DepartmentTasks key={name} name={name}/>;
}

function AddDepartmentTask({name,onClose,onAdded}){
  const {data:cases,error:loadError,busy:loading}=useOfficerData('/officer/workload');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(event){
    event.preventDefault();
    const {reference,title}=Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);setError('');
    try{
      await api('/officer/cases/'+encodeURIComponent(reference)+'/tasks',{department:name,title});
      onAdded();
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <WorkDialog title="Add another task" subtitle={name} onClose={onClose}>
    <ErrorNote message={loadError||error}/>
    {loading&&<p role="status">Loading open cases…</p>}
    {cases?.length===0&&<p>No open cases are available for assignment.</p>}
    {cases?.length>0&&<form className="work-form" onSubmit={submit}>
      <label>Open case<select name="reference" defaultValue="" required>
        <option value="" disabled>Select a case</option>
        {cases.map(row=><option key={row.reference} value={row.reference}>{row.title} · {row.reference}</option>)}
      </select></label>
      <label>Work to assign<textarea name="title" rows={3} required minLength={3} maxLength={140}/></label>
      <button className="btn primary" disabled={busy}>{busy?'Assigning…':'Assign to '+name}</button>
    </form>}
  </WorkDialog>;
}

function DepartmentTasks({name}){
  const {data,error,busy,refresh}=useOfficerData('/officer/departments/'+encodeURIComponent(name));
  const [preview,setPreview]=useState(null);
  const [addTask,setAddTask]=useState(false);
  const [notice,setNotice]=useState('');
  return <>
    <Link className="back" to="/officer/departments">← Departments</Link>
    <Heading title={name} subtitle="Assignments, department notes, and verification status."
      action={<div className="inline-actions">
        <button type="button" className="btn outline" disabled={busy} onClick={refresh}>Refresh updates</button>
        <button type="button" className="btn primary" onClick={()=>{setNotice('');setAddTask(true);}}>Add another task</button>
      </div>}/>
    {addTask&&<AddDepartmentTask name={name} onClose={()=>setAddTask(false)}
      onAdded={()=>{setAddTask(false);setNotice('Task assigned to '+name+'.');refresh();}}/>}
    {notice&&<p className="success" role="status">{notice}</p>}
    <ErrorNote message={error}/>
    {busy&&<p role="status">Loading assignments…</p>}
    {data&&<div className="department-task-list">{data.length?data.map(row=><article className="card panel department-task work-task" data-priority={row.priority} key={row.caseReference+row.id}>
      <div className="panel-head department-work-heading"><div>
        <small>{row.caseReference} · {row.caseTitle}</small><h2>{row.title}</h2></div>
        <div className="inline-actions"><Priority value={row.priority}/><Status value={row.status}/></div></div>
      {row.inactive&&<div className="department-overdue-summary"><strong>Department update overdue</strong>
        {row.since&&<span>Last recorded activity · {date(row.since)}</span>}
      </div>}
      <div className="department-work-actions inline-actions">
        <button type="button" className="btn outline" onClick={()=>setPreview(row.caseReference+row.id)}>View case activity</button>
        {preview===row.caseReference+row.id&&<WorkDialog title={row.title} subtitle={row.caseTitle+' · '+row.caseReference}
          onClose={()=>setPreview(null)}>
          <DepartmentQuestions task={{...row,department:name}}
            role="officer" reference={row.caseReference} open={row.caseStatus==='In Progress'}
            onChange={refresh}/>
          <Activity task={row}/>
        </WorkDialog>}
        {row.status==='Awaiting verification'&&row.evidence?.note?.trim()&&!row.evidence.demo&&<Link className="btn primary"
          to={'/officer/verification/'+encodeURIComponent(row.caseReference)+'/'+encodeURIComponent(row.id)}>Review evidence</Link>}
      </div>
    </article>):<p>No assignments for this department.</p>}</div>}
  </>;
}