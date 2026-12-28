import React,{useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {EscalationDetails,Priority,WorkDialog} from '../CaseActivity';
import {ErrorNote,Heading} from '../components';
import {api,date} from '../api';

export function escalationLink(department,row){
  return '/officer/escalations?'+new URLSearchParams({
    department,case:row.caseReference,escalate:row.id
  });
}

export default function Escalations(){
  const [params,setParams]=useSearchParams();
  const [rows,setRows]=useState(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [revision,setRevision]=useState(0);
  const selectedDepartment=params.get('department');
  const selectedTask=params.get('escalate');
  const selectedCase=params.get('case');
  useEffect(()=>{
    let active=true;
    setError('');
    async function load(){
      try{
        const departments=await api('/officer/departments');
        const relevant=departments.filter(row=>row.inactive>0||row.name===selectedDepartment);
        const results=await Promise.all(relevant.map(async ({name})=>{
          const records=await api('/officer/departments/'+encodeURIComponent(name));
          return records.filter(row=>row.inactive).map(row=>({...row,department:name}));
        }));
        if(active)setRows(results.flat());
      }catch(err){if(active)setError(err.message);}
    }
    load();
    return ()=>{active=false;};
  },[revision,selectedDepartment]);

  function close(){
    setParams(new URLSearchParams(),{replace:true});
  }
  const selected=rows?.find(row=>row.department===selectedDepartment&&row.caseReference===selectedCase&&row.id===selectedTask);
  return <>
    <Heading title="Escalations" subtitle="Follow up on overdue department tasks."
      action={<button type="button" className="btn outline" onClick={()=>setRevision(value=>value+1)}>Refresh</button>}/>
    <ErrorNote message={error}/>
    {notice&&<p className="success" role="status">{notice}</p>}
    {!rows&&!error&&<p role="status">Loading overdue tasks…</p>}
    {rows?.length===0&&<p>No department tasks are overdue.</p>}
    {rows?.length>0&&<div className="department-task-list">{rows.map(row=>
      <article className="card panel department-task work-task" key={row.caseReference+':'+row.id}>
        <div className="panel-head">
          <div><small>{row.caseReference} · {row.caseTitle}</small><h2>{row.title}</h2></div>
          <Priority value={row.priority}/>
        </div>
        <p>{row.department} · Last recorded activity {date(row.since)}</p>
        {row.escalation?<details>
          <summary>Escalation sent · {date(row.escalation.at)}</summary>
          {row.escalation.subject&&<h3>{row.escalation.subject}</h3>}
          <EscalationDetails entry={row.escalation}/>
        </details>:<Link className="btn primary" to={escalationLink(row.department,row)}>Escalate</Link>}
      </article>
    )}</div>}
    {selectedTask&&rows&&(selected&&!selected.escalation
      ? <Escalation key={selected.caseReference+':'+selected.id} row={selected} department={selected.department} onClose={close}
          onSent={()=>{
            setNotice('Escalation sent to '+selected.department+'.');
            setRevision(value=>value+1);
            close();
            window.dispatchEvent(new Event('civix-escalation-sent'));
          }}/>
      : <WorkDialog title="Escalation unavailable" subtitle={selectedCase} onClose={close}>
          <p>The task has already been escalated or no longer has an overdue update.</p>
        </WorkDialog>)}
  </>;
}

function Escalation({row,department,onClose,onSent}){
  const [draft,setDraft]=useState(null);
  const [fields,setFields]=useState({subject:'Progress update requested',reason:'Overdue progress update',
    dueDate:'',requestedAction:'Record current progress, any blockers and the next scheduled action.'});
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const field=name=>({value:fields[name],onChange:event=>setFields({...fields,[name]:event.target.value})});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const path='/officer/cases/'+encodeURIComponent(row.caseReference)+'/tasks/'
    +encodeURIComponent(row.id)+'/escalation/';
  async function run(action){
    setBusy(true);setError('');
    try{
      if(action==='draft')setDraft(await api(path+'draft',{}));
      else{
        await api(path+'send',{...fields,since:draft.since,message:draft.message});
        onSent();
      }
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  useEffect(()=>{
    let active=true;
    setBusy(true);
    api(path+'draft',{}).then(value=>{if(active)setDraft(value);})
      .catch(err=>{if(active)setError(err.message);})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[path]);
  return <WorkDialog title="Department escalation" subtitle={row.caseTitle+' · '+row.caseReference} onClose={onClose}>
      <dl className="work-facts escalation-context">
        <div><dt>Assigned task</dt><dd>{row.title}</dd>
          <Link to={'/officer/tasks/'+encodeURIComponent(row.caseReference)}>Open task assignment</Link>
        </div>
        <div><dt>Recipient</dt><dd>{department}</dd></div>
        <div><dt>Case priority</dt><dd>{row.priority}</dd></div>
        <div><dt>Last recorded activity</dt><dd>{date(row.since)}</dd></div>
      </dl>
      <ErrorNote message={error}/>
      {!draft&&(busy?<p role="status">Preparing draft…</p>:<button type="button" className="btn outline" onClick={()=>run('draft')}>Retry draft</button>)}
      {draft&&<form className="work-form escalation-form" onSubmit={event=>{event.preventDefault();run('send');}}>
        <label>Subject<input {...field('subject')} minLength={5} maxLength={120} required/></label>
        <div className="work-form-row">
          <label>Reason<select {...field('reason')}>
            {['Overdue progress update','Work blocked','Evidence needed','Other'].map(reason=><option key={reason}>{reason}</option>)}
          </select></label>
          <label>Respond by (IST)<input {...field('dueDate')} type="date" min={today} required/></label>
        </div>
        <label>Requested action<textarea {...field('requestedAction')} rows={2} minLength={10} maxLength={400} required/></label>
        <label>{draft.source==='ai'?'AI-assisted message':'Escalation message'}
          <textarea value={draft.message} rows={5} minLength={10} maxLength={1200} required
            onChange={event=>setDraft({...draft,message:event.target.value})}/>
        </label>
        <button className="btn primary" disabled={busy}>{busy?'Sending…':'Send to department'}</button>
      </form>}
    </WorkDialog>;
}