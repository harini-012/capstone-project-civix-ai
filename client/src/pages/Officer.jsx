import React, {useEffect,useState} from 'react';
import {Link,NavLink,Routes,Route,Navigate,useParams,useNavigate} from 'react-router-dom';
import {api,date} from '../api';
import {ErrorNote,Heading,Status} from '../components';

const request=(path,data)=>api('/officer'+path,data);
const endpoint=(type,ref)=>'/'+type+'/'+encodeURIComponent(ref);

function useOfficerData(path,revision=0){
  const [state,setState]=useState({data:null,error:''});
  useEffect(()=>{
    let current=true;
    setState({data:null,error:''});
    request(path).then(data=>{if(current)setState({data,error:''});})
      .catch(err=>{if(current)setState({data:null,error:err.message});});
    return ()=>{current=false;};
  },[path,revision]);
  return state;
}

function Content({result,children}){
  if(result.error)return <ErrorNote message={result.error}/>;
  return result.data ? children(result.data) : <p role="status">Loading…</p>;
}

function OfficerLogin({onLogin}){
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(event){
    event.preventDefault();setBusy(true);setError('');
    try {
      await request('/login',Object.fromEntries(new FormData(event.currentTarget)));
      onLogin(await request('/session'));
    } catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <main className="auth-wrap"><section className="card auth">
    <h1>Grievance officer sign-in</h1><p>Use the account issued for the officer workspace.</p>
    <form onSubmit={submit}>
      <label>Officer email<input name="email" type="email" autoComplete="email" required/></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={128}/></label>
      <ErrorNote message={error}/>
      <button className="btn primary wide" disabled={busy}>{busy?'Signing in…':'Sign in'}</button>
    </form>
  </section></main>;
}

function Overview(){
  const result=useOfficerData('/dashboard');
  return <><Heading title="Grievance dashboard" subtitle="Review incoming reports and track work awaiting verification."/>
    <Content result={result}>{data=><div className="metrics">
      {[[data.newReports,'Unlinked reports','complaints'],[data.open,'Open cases','cases'],[data.waiting,'Tasks to verify','verification']]
        .map(([value,label,path])=><Link key={path} className="card metric" to={'/officer/'+path}><span><strong>{value}</strong>{label}</span></Link>)}
    </div>}</Content>
  </>;
}

function Listing({type}){
  const result=useOfficerData('/'+type);
  const [query,setQuery]=useState('');
  const [status,setStatus]=useState('');
  const complaints=type==='complaints';
  return <><Heading title={complaints?'Incoming complaints':'Case list'}
    subtitle={complaints?'Review new reports and link related complaints.':'Open a case to assign work or review progress.'}/>
    <section className="card panel">
      <div className="officer-filters">
        <label>Search<input value={query} onChange={event=>setQuery(event.target.value)}
          placeholder={complaints?'Reference, title, location or date':'Case reference or title'}/></label>
        <label>Status<select value={status} onChange={event=>setStatus(event.target.value)}>
          <option value="">All statuses</option>{(complaints?['Submitted','In Progress','Resolved']:['In Progress','Resolved']).map(value=><option key={value}>{value}</option>)}
        </select></label>
      </div>
      <Content result={result}>{rows=>{
        const filtered=rows.filter(row=>(!status||row.status===status)
          && [row.reference,row.title,row.location,date(row.createdAt)].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
        return filtered.length ? <div className="report-list">{filtered.map(row=><Link className="report-row" key={row.reference}
          to={'/officer'+endpoint(type,row.reference)}>
          <div><strong>{row.title}</strong><small>{row.reference} · {row.location||date(row.createdAt)}</small></div>
          <Status value={row.status}/>
        </Link>)}</div> : <p>No matching records.</p>;
      }}</Content>
    </section>
  </>;
}

function ComplaintReview(){
  const {ref}=useParams();
  const result=useOfficerData(endpoint('complaints',ref));
  const available=useOfficerData('/cases');
  const [suggestion,setSuggestion]=useState(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState('');
  const navigate=useNavigate();
  async function act(action,caseRef){
    setError('');setBusy(action);
    try {
      if(action==='suggest')setSuggestion(await request(endpoint('complaints',ref)+'/suggest',{}));
      if(action==='create'){
        const item=await request('/cases',{complaint:ref});
        navigate('/officer'+endpoint('cases',item.reference));
      }
      if(action==='link'){
        await request(endpoint('cases',caseRef)+'/link',{complaint:ref});
        navigate('/officer'+endpoint('cases',caseRef));
      }
    }catch(err){setError(err.message);}
    finally{setBusy('');}
  }
  return <Content result={result}>{report=><>
    <Heading title={report.title} subtitle={report.reference+' · '+date(report.createdAt)} action={<Status value={report.status}/>}/>
    <div className="detail-grid">
      <section className="card panel">
        <h2>Complaint details</h2><p className="preserve">{report.description}</p><p>{report.location}</p>
        {report.hasPhoto&&<img className="evidence" src={'/api/officer'+endpoint('complaints',ref)+'/photo'} alt="Photo supplied with complaint"/>}
      </section>
      <section className="card panel">
        <h2>Department and related reports</h2>
        <p>Suggestions support your review. Confirm the department and whether reports relate to the same incident.</p>
        <button className="btn outline" disabled={Boolean(busy)} onClick={()=>act('suggest')}>{busy==='suggest'?'Checking…':'Get suggestions'}</button>
        {suggestion&&<div className="officer-suggestions">
          <p><strong>Suggested department</strong> {suggestion.department||'Manual review needed'}</p>
          <h3>Likely related reports</h3>
          {suggestion.candidates.length?<ul>{suggestion.candidates.map(row=><li key={row.reference}>
            <Link to={'/officer'+endpoint('complaints',row.reference)}>{row.reference} · {row.title}</Link> <small>{row.location}</small>
          </li>)}</ul>:<p>No similar reports found in the recent sample.</p>}
        </div>}
      </section>
    </div>
    <section className="card panel officer-next">
      <h2>Case action</h2><ErrorNote message={error}/>
      {report.caseReference ? <Link className="btn primary" to={'/officer'+endpoint('cases',report.caseReference)}>Open linked case</Link> :
        report.status==='Resolved'?<p>This complaint is already resolved.</p>:<>
        <button className="btn primary" disabled={Boolean(busy)} onClick={()=>act('create')}>Create a case</button>
        <form onSubmit={event=>{
          event.preventDefault();act('link',new FormData(event.currentTarget).get('case'));
        }}>
          <label>Link to an existing case<select name="case" required>
            <option value="">Select an open case</option>
            {(available.data||[]).filter(row=>row.status==='In Progress').map(row=><option key={row.reference} value={row.reference}>{row.reference} · {row.title}</option>)}
          </select></label>
          <ErrorNote message={available.error}/>
          <button className="btn outline" disabled={Boolean(busy)}>Link complaint</button>
        </form></>}
    </section>
  </>}</Content>;
}

function Workspace({account}){
  const {ref}=useParams();
  const [revision,setRevision]=useState(0);
  const path=endpoint('cases',ref);
  const result=useOfficerData(path,revision);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function act(suffix,data){
    setBusy(true);setError('');
    try{await request(path+suffix,data);setRevision(value=>value+1);}
    catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <Content result={result}>{item=><>
    <Heading title={item.title} subtitle={item.reference} action={<Status value={item.status}/>}/>
    <ErrorNote message={error}/>
    <section className="card panel">
      <h2>Linked complaints</h2>
      <ul>{item.reports.map(report=><li key={report.reference}><Link to={'/officer'+endpoint('complaints',report.reference)}>{report.reference} · {report.title}</Link></li>)}</ul>
    </section>
    <section className="card panel">
      <h2>Departmental tasks</h2>
      {item.tasks.length===0&&<p>No departments assigned yet.</p>}
      {item.tasks.map(task=><article key={task.id} className="officer-task">
        <div className="panel-head"><h3>{task.title}</h3><Status value={task.status}/></div>
        <p>{task.department}</p>
        {task.evidence&&<p><strong>{task.evidence.demo?'Sample evidence':'Completion evidence'}</strong> · {task.evidence.note}</p>}
        {task.status==='Returned'&&<p><strong>Reason for return</strong> · {task.returnReason}</p>}
        {account.demo&&['Assigned','Returned'].includes(task.status)&&item.status==='In Progress'&&
          <button className="btn outline" disabled={busy} onClick={()=>act('/tasks/'+task.id,{action:'demo-evidence'})}>Add sample evidence</button>}
        {task.status==='Awaiting verification'&&<div className="officer-next">
          <button className="btn primary" disabled={busy} onClick={()=>act('/tasks/'+task.id,{action:'verify'})}>Verify evidence</button>
          <form onSubmit={event=>{event.preventDefault();act('/tasks/'+task.id,{
            action:'return',note:new FormData(event.currentTarget).get('note')
          });}}>
            <label>Reason for returning this task<input name="note" minLength={5} maxLength={500} required/></label>
            <button className="btn outline" disabled={busy}>Return task</button>
          </form>
        </div>}
      </article>)}
      {item.status==='In Progress'&&<form className="officer-next" onSubmit={event=>{
        event.preventDefault();act('/tasks',Object.fromEntries(new FormData(event.currentTarget)));
      }}>
        <h3>Assign a department</h3>
        <label>Task description<input name="title" minLength={3} maxLength={140} required/></label>
        <label>Department<select name="department" required><option value="">Select a department</option>
          {account.departments.map(name=><option key={name}>{name}</option>)}</select></label>
        <button className="btn primary" disabled={busy}>Assign task</button>
      </form>}
    </section>
    <section className="card panel">
      <h2>Case timeline</h2><ol className="timeline">{item.timeline.map((entry,index)=><li key={index}>
        <strong>{entry.label}</strong><small>{date(entry.at)}</small>
      </li>)}</ol>
      {item.status==='In Progress'&&<div className="officer-next">
        <p>Every assigned task must be verified before closing the case.</p>
        <button className="btn primary" disabled={busy||!item.tasks.length||item.tasks.some(task=>task.status!=='Verified')} onClick={()=>act('/close',{})}>Close case</button>
      </div>}
    </section>
  </>}</Content>;
}

function Verification(){
  const result=useOfficerData('/verification');
  return <><Heading title="Verification queue" subtitle="Open a case to inspect evidence, verify it, or return the task."/>
    <section className="card panel"><Content result={result}>{rows=>rows.length?
      <div className="report-list">{rows.map(row=><Link key={row.id} className="report-row" to={'/officer'+endpoint('cases',row.caseReference)}>
        <div><strong>{row.title}</strong><small>{row.caseReference} · {row.department}{row.evidence?.demo?' · Sample evidence':''}</small></div>
      </Link>)}</div>:<p>No tasks awaiting verification.</p>
    }</Content></section></>;
}

export default function Officer(){
  const [account,setAccount]=useState(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const navigate=useNavigate();
  useEffect(()=>{
    let current=true;
    request('/session').then(data=>{if(current)setAccount(data);})
      .catch(err=>{if(current&&err.status!==401)setError(err.message);})
      .finally(()=>{if(current)setLoading(false);});
    return ()=>{current=false;};
  },[]);
  async function logout(){
    try{await request('/logout',{});setAccount(null);navigate('/officer',{replace:true});}
    catch(err){setError(err.message);}
  }
  if(loading)return <main className="waiting" role="status">Opening officer workspace…</main>;
  if(!account)return <><ErrorNote message={error}/><OfficerLogin onLogin={data=>{
    setAccount(data);setError('');navigate('/officer',{replace:true});
  }}/></>;
  return <div className="portal officer-portal">
    <aside className="sidebar officer-sidebar">
      <span className="sidebar-title">Grievance officer</span>
      <nav aria-label="Officer navigation">
        <NavLink end to="/officer">Overview</NavLink>
        <NavLink to="/officer/complaints">Incoming complaints</NavLink>
        <NavLink to="/officer/cases">Cases</NavLink>
        <NavLink to="/officer/verification">Verification queue</NavLink>
      </nav>
      <button className="btn outline" onClick={logout}>Sign out</button>
    </aside>
    <main className="workspace">
      <ErrorNote message={error}/>
      <Routes>
        <Route index element={<Overview/>}/>
        <Route path="complaints" element={<Listing key="complaints" type="complaints"/>}/>
        <Route path="complaints/:ref" element={<KeyedReview/>}/>
        <Route path="cases" element={<Listing key="cases" type="cases"/>}/>
        <Route path="cases/:ref" element={<KeyedWorkspace account={account}/>}/>
        <Route path="verification" element={<Verification/>}/>
        <Route path="*" element={<Navigate to="/officer" replace/>}/>
      </Routes>
    </main>
  </div>;
}

function KeyedReview(){
  const {ref}=useParams();
  return <ComplaintReview key={ref}/>;
}

function KeyedWorkspace({account}){
  const {ref}=useParams();
  return <Workspace key={ref} account={account}/>;
}