import React, {useState} from 'react';
import {Link} from 'react-router-dom';
import {ChevronRight} from 'lucide-react';
import {Heading,ErrorNote} from '../components';
import useReports from '../useReports';
import {caseUpdates,readTime,writeReadTime} from '../updateStatus';

export default function Notifications({user}){
  const {rows,error,busy}=useReports();
  const groups=caseUpdates(rows);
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
        return <Link className="card title-card" key={group.reference}
          to={'/citizen/complaints/'+encodeURIComponent(report.reference)}>
          <span>{report.title}</span><ChevronRight size={18} aria-hidden="true"/>
        </Link>;
      })}</div>:<section className="card panel"><p>Updates appear after you submit a complaint.</p></section>
    )}
  </>;
}