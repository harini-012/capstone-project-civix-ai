import React, {useEffect,useState} from 'react';
import {Link,NavLink,Routes,Route,Navigate,useParams,useNavigate,useLocation} from 'react-router-dom';
import {api,date} from '../api';
import {Brand,ErrorNote,Heading,Status} from '../components';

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

function Overview(){
  const result=useOfficerData('/dashboard');
  return <><Heading title="Grievance dashboard" subtitle="Start with incoming complaints. Use Cases to track assigned work and Verification queue to review evidence."/>
    <Content result={result}>{data=><div className="metrics">
      {[[data.newReports,'New reports to review','complaints'],[data.open,'Open cases','cases'],[data.waiting,'Tasks to verify','verification']]
        .map(([value,label,path])=><Link key={path} className="card metric" to={'/officer/'+path}><span><strong>{value}</strong>{label}</span></Link>)}
    </div>}</Content>
  </>;
}

function Listing({type}){
  const result=useOfficerData('/'+type);
  const [query,setQuery]=useState('');
  const [status,setStatus]=useState(type==='complaints'?'Submitted':'');
  const complaints=type==='complaints';
  return <><Heading title={complaints?'Incoming complaints':'Case list'}
    subtitle={complaints?'Review new reports and link related complaints.':'Open a case to assign work or review progress.'}/>
    <section className="card panel">
      <div className="officer-filters">
        <label>Search<input value={query} onChange={event=>setQuery(event.target.value)}
          placeholder={complaints?'Reference, title, location or date':'Case reference or title'}/></label>
        <label>Status<select value={status} onChange={event=>setStatus(event.target.value)}>
          <option value="">All statuses</option>{complaints&&<option value="review">Citizen review requests</option>}{(complaints?['Submitted','In Progress','Resolved']:['In Progress','Resolved']).map(value=><option key={value}>{value}</option>)}
        </select></label>
      </div>
      <Content result={result}>{rows=>{
        const filtered=rows.filter(row=>(!status||(status==='review'?row.needsReview:row.status===status))
          && [row.reference,row.title,row.location,date(row.createdAt)].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
        return filtered.length ? <div className="report-list">{filtered.map(row=><Link className="report-row" key={row.reference}
          to={'/officer'+endpoint(type,row.reference)}>
          <div><strong>{row.title}</strong><small>{row.reference} · {row.location||date(row.createdAt)}</small></div>
          <Status value={row.needsReview?'Review requested':row.status}/>
        </Link>)}</div> : <p>No matching records.</p>;
      }}</Content>
    </section>
  </>;
}

function ComplaintReview({account}){
  const {ref}=useParams();
  const result=useOfficerData(endpoint('complaints',ref));
  const available=useOfficerData('/cases');
  const [suggestion,setSuggestion]=useState(null);
  const [choice,setChoice]=useState(null);
  const [mode,setMode]=useState('create');
  const [targetCase,setTargetCase]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState('');
  const navigate=useNavigate();

  async function act(action,fields={}){
    setError('');setBusy(action);
    try {
      if(action==='suggest'){
        setSuggestion(await request(endpoint('complaints',ref)+'/suggest',{}));
        return;
      }
      if(action==='follow'){
        await request(endpoint('cases',fields.case)+'/follow-up',{complaint:ref,title:fields.title,department:fields.department});
        navigate('/officer'+endpoint('cases',fields.case));
        return;
      }
      if(action==='create'){
        const item=await request('/cases',{complaint:ref,task:{title:fields.title,department:fields.department}});
        navigate('/officer'+endpoint('cases',item.reference));
        return;
      }
      await request(endpoint('cases',fields.case)+'/link',{complaint:ref});
      navigate('/officer'+endpoint('cases',fields.case));
    }catch(err){setError(err.message);}
    finally{setBusy('');}
  }

  return <Content result={result}>{report=>{
    const recommended=suggestion?.department||report.suggestedDepartment||'';
    const source=suggestion?.department?suggestion.source:report.suggestedDepartment?'rule':null;
    const department=choice??recommended;
    const existing=report.caseReference;
    const resolved=report.status==='Resolved';
    return <>
      <Link className="back" to="/officer/complaints">← Incoming complaints</Link>
      <Heading title={report.title} subtitle={report.reference+' · '+date(report.createdAt)}
        action={<Status value={report.status}/>}/>
      <div className="officer-guided-grid">
        <section className="card panel">
          <h2>1. Review the complaint</h2>
          <p className="preserve">{report.description.replace(/\*\*([^*]+)\*\*/g,'$1')}</p>
          <p><strong>Location</strong> · {report.location}</p>
          {report.hasPhoto&&<img className="evidence" src={'/api/officer'+endpoint('complaints',ref)+'/photo'}
            alt="Photo supplied with complaint"/>}
        </section>

        <section className="card panel">
          <h2>2. Review and route</h2>
          <ErrorNote message={error}/>
          {existing ? <>
            <p>This report is linked to <strong>{existing}</strong>. Open the case to manage its tasks or review evidence.</p>
            {report.needsReview&&<form onSubmit={event=>{
              event.preventDefault();act('follow',{...Object.fromEntries(new FormData(event.currentTarget)),case:existing});
            }}>
              <h3>Citizen requested a review</h3>
              <p className="preserve">{report.review.reason}</p>
              <label>Department<select name="department" required defaultValue={recommended}>
                <option value="">Select a department</option>
                {account.departments.map(name=><option key={name}>{name}</option>)}
              </select></label>
              <label>Follow-up task<input name="title" minLength={3} maxLength={140} required/></label>
              <button className="btn primary" disabled={Boolean(busy)}>Assign follow-up</button>
            </form>}
            <Link className="btn primary" to={'/officer'+endpoint('cases',existing)}
              state={{department:recommended}}>Open case workspace</Link>
          </> : resolved ? <p>This complaint is already resolved.</p> : <>
            <section className="officer-check">
              <h3>Check for related reports</h3>
              <p>Use suggestions to review the department or look for another report about the same incident.</p>
              <button className="btn outline" type="button" disabled={Boolean(busy)}
                onClick={()=>act('suggest')}>{busy==='suggest'?'Checking…':'Check suggestions'}</button>
              {suggestion&&<div aria-live="polite">
                <p><strong>Department</strong> · {recommended||'Choose a department manually.'}</p>
                {suggestion.candidates.length?<ul>{suggestion.candidates.map(row=><li key={row.reference}>
                  <Link to={'/officer'+endpoint('complaints',row.reference)}>{row.reference} · {row.title}</Link>
                  <small>{row.reason}</small>
                  {row.caseReference&&available.data?.some(item=>item.reference===row.caseReference&&item.status==='In Progress')&&
                    <button type="button" className="btn outline" disabled={Boolean(busy)} onClick={()=>{setMode('link');setTargetCase(row.caseReference);}}>Choose {row.caseReference}</button>}
                </li>)}</ul>:<p>No matching reports in the recent sample.</p>}
              </div>}
            </section>
            <fieldset className="officer-choice">
              <legend>How should this complaint be handled?</legend>
              <label><input type="radio" name="case-mode" checked={mode==='create'}
                onChange={()=>{setMode('create');setError('');}}/> Create a case and assign its first task</label>
              <label><input type="radio" name="case-mode" checked={mode==='link'}
                onChange={()=>{setMode('link');setError('');}}/> Link to an existing case for the same incident</label>
            </fieldset>
            {mode==='create'?
              <form onSubmit={event=>{
                event.preventDefault();act('create',Object.fromEntries(new FormData(event.currentTarget)));
              }}>
                <label>Department<select name="department" required value={department}
                  onChange={event=>setChoice(event.target.value)}>
                  <option value="">Select a department</option>
                  {account.departments.map(name=><option key={name}>{name}</option>)}
                </select></label>
                {recommended&&<small>Suggested: {recommended} · {source==='ai'?'AI recommendation':source==='ml'?'Prototype ML suggestion':'Based on issue type'}. Review before assigning.</small>}
                <label className="officer-task-input">First task<input name="title" minLength={3}
                  maxLength={140} required placeholder="Inspect and repair the streetlight"/></label>
                <button className="btn primary" disabled={Boolean(busy)}>{busy==='create'?'Saving…':'Create case and assign task'}</button>
              </form>:
              <form onSubmit={event=>{
                event.preventDefault();act('link',Object.fromEntries(new FormData(event.currentTarget)));
              }}>
                <label>Existing case<select name="case" required value={targetCase} onChange={event=>setTargetCase(event.target.value)}>
                  <option value="">Select an open case</option>
                  {(available.data||[]).filter(row=>row.status==='In Progress').map(row=>
                    <option key={row.reference} value={row.reference}>{row.reference} · {row.title}</option>)}
                </select></label>
                <ErrorNote message={available.error}/>
                <button className="btn primary" disabled={Boolean(busy)}>{busy==='link'?'Linking…':'Link complaint'}</button>
              </form>}

          </>}
        </section>
      </div>
    </>;
  }}</Content>;
}

function Workspace({account}){
  const {ref}=useParams();
  const {state}=useLocation();
  const suggested=account.departments.includes(state?.department)?state.department:'';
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
        <label>Department<select name="department" defaultValue={suggested} required><option value="">Select a department</option>
          {account.departments.map(name=><option key={name}>{name}</option>)}</select></label>
        <button className="btn primary" disabled={busy}>Assign task</button>
      </form>}
    </section>
    <section className="card panel">
      <h2>Case timeline</h2><ol className="timeline">{item.timeline.map((entry,index)=><li key={index}>
        <strong>{entry.label}</strong><small>{date(entry.at)}</small>
      </li>)}</ol>
      {item.status==='In Progress'&&<div className="officer-next">
        <p>{item.tasks.filter(task=>task.status==='Verified').length} of {item.tasks.length} tasks verified. Verify all assigned tasks before closing the case.</p>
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

export default function Officer({account,logout}){
  const [error,setError]=useState('');
  async function signOut(){
    setError('');
    try{await logout();}
    catch(err){setError(err.message);}
  }
  return <div className="portal officer-workspace">
    <header className="subnav">
      <div className="subnav-top">
        <div className="subnav-left"><Brand to="/officer"/><span className="workspace-label">Grievance officer workspace</span></div>
        <div className="profile"><div><strong>{account.name}</strong><small>Grievance officer</small></div>
          <button type="button" className="btn outline" onClick={signOut}>Sign out</button>
        </div>
      </div>
      <nav className="tabs" aria-label="Officer navigation">
        <NavLink end to="/officer">Overview</NavLink>
        <NavLink to="/officer/complaints">Incoming complaints</NavLink>
        <NavLink to="/officer/cases">Cases</NavLink>
        <NavLink to="/officer/verification">Verification queue</NavLink>
      </nav>
    </header>
    <main className="workspace">
      <ErrorNote message={error}/>
      <Routes>
        <Route index element={<Overview/>}/>
        <Route path="complaints" element={<Listing key="complaints" type="complaints"/>}/>
        <Route path="complaints/:ref" element={<KeyedReview account={account}/>}/>
        <Route path="cases" element={<Listing key="cases" type="cases"/>}/>
        <Route path="cases/:ref" element={<KeyedWorkspace account={account}/>}/>
        <Route path="verification" element={<Verification/>}/>
        <Route path="*" element={<Navigate to="/officer" replace/>}/>
      </Routes>
    </main>
  </div>;
}

function KeyedReview({account}){
  const {ref}=useParams();
  return <ComplaintReview key={ref} account={account}/>;
}

function KeyedWorkspace({account}){
  const {ref}=useParams();
  return <Workspace key={ref} account={account}/>;
}