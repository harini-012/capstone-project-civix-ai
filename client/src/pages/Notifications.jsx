import React, {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {Bell,ArrowRight} from 'lucide-react';
import {date} from '../api';
import {Heading,ErrorNote} from '../components';
import useReports from '../useReports';
import {updatesFor,readTime,writeReadTime} from '../updateStatus';

function Notifications({user}){
  const {rows,error,busy}=useReports();
  const events=updatesFor(rows);
  const [seen,setSeen]=useState(()=>readTime(user.email));
  const unread=events.filter(item=>+new Date(item.at)>seen).length;
  function markRead(){
    const latest=events.length?+new Date(events[0].at):seen;
    writeReadTime(user.email,latest);
    setSeen(latest);
  }
  return <><Heading title="Notifications" subtitle={unread ? unread+" unread updates" : "Recent updates about your complaints."} action={unread>0&&<button className="btn outline" onClick={markRead}>Mark all as read</button>}/><section className="card panel">
    <ErrorNote message={error}/>{busy?<p role="status">Loading updates…</p>:!error&&(events.length?<div className="report-list">{events.map((item,index)=><Link className="report-row" to={'/citizen/complaints/'+item.reference} key={index}><span className="icon"><Bell size={18}/></span><div><strong>{item.label}{+new Date(item.at)>seen?' · New':''}</strong><small>{item.title} · {date(item.at)}</small></div><ArrowRight className="row-arrow" size={17}/></Link>)}</div>:<div className="empty"><Bell size={30}/><h3>No updates yet</h3><p>Updates appear after you submit a complaint.</p></div>)}</section></>;
}

export default Notifications;