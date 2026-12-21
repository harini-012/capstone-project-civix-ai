import React, {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {Bell,ArrowRight} from 'lucide-react';
import {date} from '../api';
import {Heading,ErrorNote} from '../components';
import useReports from '../useReports';

function Notifications(){
  const {rows,error,busy}=useReports();
  const events=rows.flatMap(row=>row.timeline.map(event=>({...event,reference:row.reference,title:row.title}))).sort((a,b)=>new Date(b.at)-new Date(a.at));
  return <><Heading title="Notifications" subtitle="Recent updates about your complaints."/><section className="card panel">
    <ErrorNote message={error}/>{busy?<p role="status">Loading updates…</p>:!error&&(events.length?<div className="report-list">{events.map((item,index)=><Link className="report-row" to={'/citizen/complaints/'+item.reference} key={index}><span className="icon"><Bell size={18}/></span><div><strong>{item.label}</strong><small>{item.title} · {date(item.at)}</small></div><ArrowRight className="row-arrow" size={17}/></Link>)}</div>:<div className="empty"><Bell size={30}/><h3>No updates yet</h3><p>Updates appear after you submit a complaint.</p></div>)}</section></>;
}

export default Notifications;