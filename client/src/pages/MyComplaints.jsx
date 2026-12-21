import React, {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowRight,Search} from 'lucide-react';
import {date} from '../api';
import {Heading,ErrorNote,ReportList} from '../components';
import useReports from '../useReports';

function MyComplaints(){
  const {rows,error,busy}=useReports();
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('');
  const filtered=rows.filter(row=>(!status||row.status===status)&&[row.title,row.reference,row.location,date(row.createdAt)].some(value=>value.toLowerCase().includes(search.trim().toLowerCase())));
  return <><Heading title="My complaints" subtitle="Find a complaint by reference, location, title, or date." action={<Link className="btn primary" to="/citizen/report">New complaint <ArrowRight size={17}/></Link>}/>
    <section className="card panel"><div className="filters"><label><Search size={19}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search complaints" aria-label="Search complaints"/></label><select aria-label="Filter by status" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{[...new Set(rows.map(row=>row.status))].map(item=><option key={item}>{item}</option>)}</select></div>
    <ErrorNote message={error}/>{busy?<p role="status">Loading complaints…</p>:!error&&<ReportList rows={filtered}/>}</section>
  </>;
}

export default MyComplaints;