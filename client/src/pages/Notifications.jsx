import {WorkDialog} from '../CaseActivity';
import {date} from '../api';
import React, {useState} from 'react';
import {Link} from 'react-router-dom';
import {ChevronRight,Bell} from 'lucide-react';
import {Heading,ErrorNote,Status} from '../components';
import useReports from '../useReports';
import {caseUpdates,readTime,writeReadTime} from '../updateStatus';

export default function Notifications({user}){
  const {rows,error,busy}=useReports();
  const groups=caseUpdates(rows);
  const [selected,setSelected]=useState(null);
  const detail=groups.find(group=>group.reference===selected);
  const [seen,setSeen]=useState(()=>readTime(user.email));
  const events=groups.flatMap(group=>group.events);
  const unread=events.filter(item=>+new Date(item.at)>seen).length;
  function markRead(){
    const latest=Math.max(seen,...events.map(event=>+new Date(event.at)));
    writeReadTime(user.email,latest);
    setSeen(latest);
  }
  return <>
    <Heading title="Case updates" subtitle={unread ? unread+' unread updates' : 'Open a case to see its progress.'}
      action={unread>0&&<button className="btn outline" onClick={markRead}>Mark all as read</button>}/>
    <ErrorNote message={error}/>
    {busy?<p role="status">Loading updates…</p>:!error&&(
      groups.length?<div className="title-card-list">{groups.map(group=>{
        const report=group.reports.find(row=>row.clarifications?.some(item=>item.status==='Waiting'))||group.reports[0];
        const pending=report.clarifications?.some(item=>item.status==='Waiting');
        return <button type="button" className="card title-card notification-row" key={group.reference}
          onClick={()=>setSelected(group.reference)}>
          <Bell size={18} aria-hidden="true"/><span><strong>{report.title}</strong>
            <small>{pending?'Your reply is needed':group.events[0]?.label||'Complaint received'}</small></span>
          <ChevronRight size={18} aria-hidden="true"/>
        </button>;
      })}</div>:<section className="card panel"><p>Updates appear after you submit a complaint.</p></section>
    )}
    {detail&&<WorkDialog title="Complaint updates" subtitle={detail.reference} onClose={()=>setSelected(null)}>
      <Status value={detail.status}/>
      {detail.reports.map(report=>{
        const question=report.clarifications?.find(item=>item.status==='Waiting');
        return <section className="notification-summary" key={report.reference}>
          <h3>{report.title}</h3>
          {question&&<><strong>Officer question · Reply needed</strong><p className="preserve">{question.question}</p>
            <Link className="btn primary" to={'/citizen/complaints/'+encodeURIComponent(report.reference)+'#officer-question'}>View case and reply</Link></>}
        </section>;
      })}
      <h3>Progress timeline</h3>
      {detail.events.length?<ol className="timeline">{detail.events.map(entry=><li key={entry.key}>
        <strong>{entry.label}</strong><small>{date(entry.at)}</small>
      </li>)}</ol>:<p>No updates yet.</p>}
    </WorkDialog>}
  </>;
}