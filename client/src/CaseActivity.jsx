import {staffName} from './components';
import React,{useEffect,useRef} from 'react';
import {date} from './api';
import {normalizePriority} from '../../shared/priority.js';

export function Priority({value}){
  const priority=normalizePriority(value);
  return <span className={'work-priority priority-'+priority.toLowerCase()}>{priority} priority</span>;
}

export function WorkDialog({title,subtitle,onClose,children}){
  const dialog=useRef(null);
  useEffect(()=>{dialog.current.showModal();},[]);
  return <dialog ref={dialog} className="work-dialog" aria-label={title} onClose={onClose}>
    <div className="work-dialog-header">
      <div><p>{subtitle}</p><h2>{title}</h2></div>
      <button type="button" className="btn outline" onClick={()=>dialog.current.close()}>Close</button>
    </div>
    <div className="work-dialog-body">{children}</div>
  </dialog>;
}

export function WorkDetails({entry}){
  if(!entry)return null;
  return <>
    {entry.note&&<p className="preserve">{entry.note}</p>}
    {(entry.location||entry.workDate||entry.nextStep||entry.proofReference||entry.proofUrl)&&<dl className="work-facts">
      {entry.location&&<div><dt>Work location</dt><dd>{entry.location}</dd></div>}
      {entry.workDate&&<div><dt>Work date</dt><dd>{entry.workDate}</dd></div>}
      {entry.nextStep&&<div><dt>Next step or blocker</dt><dd>{entry.nextStep}</dd></div>}
      {entry.proofReference&&<div><dt>Proof reference</dt><dd>{entry.proofReference}</dd></div>}
      {entry.proofUrl?.startsWith('https://')&&<div><dt>Proof link</dt><dd><a href={entry.proofUrl} target="_blank" rel="noopener noreferrer">Open proof (new tab)</a></dd></div>}
    </dl>}
  </>;
}

export function EscalationDetails({entry}){
  return <>
    {(entry.reason||entry.requestedAction||entry.dueDate)&&<dl className="work-facts">
      {entry.reason&&<div><dt>Reason</dt><dd>{entry.reason}</dd></div>}
      {entry.dueDate&&<div><dt>Respond by</dt><dd><time dateTime={entry.dueDate}>{entry.dueDate}</time></dd></div>}
      {entry.requestedAction&&<div><dt>Requested action</dt><dd>{entry.requestedAction}</dd></div>}
    </dl>}
    <p className="preserve">{entry.message}</p>
    {entry.replies?.map((reply,index)=><div className="question-answer" key={index}>
      <strong>{staffName(reply.authorName)} · Department reply</strong><small> {date(reply.at)}</small>
      <p className="preserve">{reply.message}</p>
    </div>)}
  </>;
}

export function Activity({task}){
  const entries=[
    ...(task.departmentUpdates??[]).map(update=>({
      ...update,source:update.yours?'Your department update':(update.department||task.department||'Department')+' update',
      kind:'department',title:update.status==='Awaiting verification'?'Completion submitted':'Progress recorded'
    })),
    ...(task.escalations??(task.escalation?[task.escalation]:[])).map(entry=>({
      ...entry,source:'Grievance Officer · Escalation',kind:'officer',title:entry.subject||'Follow-up requested',escalation:true
    })),
    ...(task.reviews?.length?task.reviews:task.returnReason?[{at:task.returnedAt,note:task.returnReason,action:'return'}]:[]).map(entry=>({
      ...entry,source:'Grievance Officer · Verification',kind:'officer',title:entry.action==='return'?'Returned for correction':'Work verified'
    })),
  ].sort((a,b)=>new Date(b.at??0)-new Date(a.at??0));
  return <section className="work-activity">
    <h3>Activity history</h3>
    {entries.length?<ol>{entries.map((entry,index)=><li key={index} className={'activity-'+entry.kind}>
      <div className="activity-meta"><strong>{entry.source}{entry.authorName&&!entry.yours?' · '+staffName(entry.authorName):''}</strong>
        {entry.at&&<time dateTime={entry.at}>{date(entry.at)}</time>}</div>
      <h4>{entry.title}</h4>{entry.escalation?<EscalationDetails entry={entry}/>:<WorkDetails entry={entry}/>}
    </li>)}</ol>:<p>No work updates or officer messages yet.</p>}
  </section>;
}