import React,{useEffect,useState} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {api} from './api';
import {ErrorNote} from './components';
import useReports from './useReports';

function Reminder({title,children,action,label,onIgnore,busy}){
  return <aside className="card workspace-reminder" aria-label={title} aria-live="polite">
    <h2>{title}</h2>
    {children}
    <div className="inline-actions">
      <button type="button" className="btn outline" disabled={busy} onClick={onIgnore}>Ignore</button>
      <button type="button" className="btn primary" disabled={busy} onClick={action}>{label}</button>
    </div>
  </aside>;
}

export function CitizenReminder(){
  const {rows}=useReports();
  const [ignored,setIgnored]=useState(false);
  const location=useLocation();
  const navigate=useNavigate();
  const pending=rows.flatMap(report=>(report.clarifications??[])
    .filter(question=>question.status==='Waiting').map(question=>({report,question})));
  const current=pending.find(({report})=>!location.pathname.endsWith('/'+encodeURIComponent(report.reference)));
  if(ignored||!current)return null;
  return <Reminder title="Officer questions" onIgnore={()=>setIgnored(true)} label="Reply"
    action={()=>navigate('/citizen/complaints/'+encodeURIComponent(current.report.reference)+'#officer-question')}>
    <strong>{current.report.title}</strong><p>{current.question.question}</p>
    {pending.length>1&&<p>{pending.length} questions awaiting a reply</p>}
  </Reminder>;
}

export function OfficerEscalationReminder(){
  const [ignored,setIgnored]=useState(false);
  const [departments,setDepartments]=useState([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const location=useLocation();
  const navigate=useNavigate();
  useEffect(()=>{
    if(ignored)return;
    let active=true;
    let pending=false;
    async function load(){
      if(document.hidden||pending)return;
      pending=true;
      try{
        const data=await api('/officer/departments');
        if(active)setDepartments(data);
      }catch{ /* The next refresh retries this reminder. */ }
      finally{pending=false;}
    }
    load();
    const timer=setInterval(load,15000);
    document.addEventListener('visibilitychange',load);
    window.addEventListener('civix-escalation-sent',load);
    return ()=>{
      active=false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange',load);
      window.removeEventListener('civix-escalation-sent',load);
    };
  },[ignored]);
  const next=departments.find(row=>row.needsEscalation>0);
  const count=departments.reduce((sum,row)=>sum+(row.needsEscalation||0),0);
  if(ignored||!next||new URLSearchParams(location.search).has('escalate'))return null;
  async function escalate(){
    setBusy(true);setError('');
    const department=encodeURIComponent(next.name);
    try{
      const rows=await api('/officer/departments/'+department);
      const task=rows.find(row=>row.inactive&&!row.escalation);
      if(!task){
        setDepartments(previous=>previous.map(row=>row.name===next.name?{...row,needsEscalation:0}:row));
        return;
      }
      navigate('/officer/departments/'+department+'?'+new URLSearchParams({escalate:task.id,case:task.caseReference}));
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <Reminder title="Department escalation" onIgnore={()=>setIgnored(true)} action={escalate}
    label={busy?'Opening…':'Escalate'} busy={busy}>
    <strong>{next.name}</strong>
    <p>{count===1?'1 overdue task needs follow-up.':count+' overdue tasks need follow-up.'}</p>
    <ErrorNote message={error}/>
  </Reminder>;
}