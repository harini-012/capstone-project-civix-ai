import React, {useState} from 'react';
import {Link} from 'react-router-dom';
import {date} from '../api';
import {Heading,ErrorNote,Status} from '../components';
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
    <Heading title="Case updates" subtitle={unread ? unread+' unread updates' : 'Follow the progress of each report.'}
      action={unread>0&&<button className="btn outline" onClick={markRead}>Mark all as read</button>}/>
    <ErrorNote message={error}/>
    {busy?<p role="status">Loading updates…</p>:!error&&(
      groups.length?<div className="case-update-list">{groups.map(group=>{
        const report=group.reports[0];
        const latest=group.events[0];
        const newCount=group.events.filter(item=>+new Date(item.at)>seen).length;
        const verified=group.tasks.filter(task=>task.status==='Verified').length;
        return <section className="card panel case-update" key={group.reference}>
          <div className="panel-head">
            <div>
              <h2>{report.title}</h2>
              <small>{group.reference}{newCount>0?' · '+newCount+' new':''}</small>
            </div>
            <Status value={group.status}/>
          </div>
          {latest&&<p className="case-update-latest"><strong>Latest update</strong> · {latest.label} · {date(latest.at)}</p>}
          {group.tasks.length>0&&<div className="case-update-tasks">
            <h3>Department progress</h3>
            <p>{verified} of {group.tasks.length} tasks verified</p>
            <ul>{group.tasks.map((task,index)=><li key={task.id||index}>
              <span>{task.title}<small>{task.department}</small></span><Status value={task.status}/>
            </li>)}</ul>
          </div>}
          {group.events.length>1&&<details>
            <summary>View activity timeline</summary>
            <ol className="timeline">{group.events.map(item=><li key={item.key}>
              <strong>{item.label}</strong><small>{date(item.at)}</small>
            </li>)}</ol>
          </details>}
          <div className="case-update-actions">
            {group.reports.map(item=><Link className="btn outline" key={item.reference}
              to={'/citizen/complaints/'+encodeURIComponent(item.reference)}>
              {group.reports.length>1?'View '+item.reference:'Open report'}
            </Link>)}
          </div>
        </section>;
      })}</div>:<section className="card panel"><p>Updates appear after you submit a complaint.</p></section>
    )}
  </>;
}