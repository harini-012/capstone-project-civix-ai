import React, {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {FilePlus2,ClipboardList,Clock3,CheckCircle2,ArrowRight} from 'lucide-react';
import {Heading,ErrorNote,ReportList} from '../components';
import useReports from '../useReports';
import {updatesFor,readTime} from '../updateStatus';

function Dashboard({user}) {
  const {rows,error,busy}=useReports();
  const unread=updatesFor(rows).filter(item=>+new Date(item.at)>readTime(user.email)).length;
  const resolved=rows.filter(row=>row.status==='Resolved').length;
  return <><Heading title={'Welcome, '+user.name.split(' ')[0]} subtitle="Submit civic reports and follow their progress." action={<Link className="btn primary" to="/citizen/report"><FilePlus2 size={18}/> New complaint</Link>}/>
    <ErrorNote message={error}/>{busy&&<p role="status">Loading complaints…</p>}
    {!busy&&!error&&<><div className="metrics">{[[ClipboardList,'Total reports',rows.length],[Clock3,'Open reports',rows.length-resolved],[CheckCircle2,'Resolved',resolved]].map(([Icon,label,value])=><div className="card metric" key={label}><span className="icon"><Icon size={21}/></span><span>{label}<strong>{value}</strong></span></div>)}</div>
    {unread>0&&<p className="auth-note"><Link to="/citizen/notifications">View {unread} unread {unread===1?"update":"updates"}</Link></p>}
    <section className="card panel"><div className="panel-head"><h2>Recent complaints</h2><Link to="/citizen/complaints">View all <ArrowRight size={16}/></Link></div><ReportList rows={rows.slice(0,5)}/></section></>}
  </>;
}

export default Dashboard;