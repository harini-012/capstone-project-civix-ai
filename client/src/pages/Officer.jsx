import React, {useEffect,useState} from 'react';
import {Link,Routes,Route,Navigate,useParams,useNavigate,useLocation,useSearchParams} from 'react-router-dom';
import {ClipboardList,FolderOpen,LayoutDashboard,ShieldCheck} from 'lucide-react';
import {api,date} from '../api';
import {ErrorNote,Heading,Portal,Status} from '../components';
import ClarificationHistory from '../ClarificationHistory';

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
  return <><Heading title="Grievance workspace" subtitle="Review reports, track active cases, and verify submitted work."/>
    <Content result={result}>{data=><><div className="officer-stage-grid">
      {[
        [data.newReports,'Review incoming reports','Read the complaint and confirm its suggested next action.','complaints','Open reports'],
        [data.open,'Track assigned work','Check case tasks and see which departments still need to submit evidence.','cases','Open cases'],
        [data.waiting,'Verify submitted work','Review evidence before you close a case.','verification','Open verification']
      ].map(([value,label,detail,path,action],index)=><article className="card panel officer-stage" key={path}>
        <p className="officer-stage-count">{value}</p><h2>{index+1}. {label}</h2><p>{detail}</p>
        <Link className={index===0?'btn primary':'btn outline'} to={'/officer/'+path}>{action}</Link>
      </article>)}
    </div>
    <section className="card panel officer-clarification-queue">
      <h2>Clarification follow-up</h2>
      <p>Check which reports need a citizen reply or are ready to route after a reply.</p>
      <div className="inline-actions">
        <Link className="btn outline" to="/officer/complaints?status=clarification-waiting">Waiting for reply ({data.clarificationWaiting??0})</Link>
        <Link className="btn outline" to="/officer/complaints?status=clarification-replied">Replies to review ({data.clarificationReplied??0})</Link>
      </div>
    </section></>}</Content>
  </>;
}

function Listing({type}){
  const result=useOfficerData('/'+type);
  const [query,setQuery]=useState('');
  const [params,setParams]=useSearchParams();
  const status=params.get('status')??(type==='complaints'?'Submitted':'');
  const [priority,setPriority]=useState('');
  const complaints=type==='complaints';
  return <><Heading title={complaints?'Incoming complaints':'Case list'}
    subtitle={complaints?'Review new reports and link related complaints.':'Open a case to assign work or review progress.'}/>
    <section className="card panel">
      <div className="officer-filters">
        <label>Search<input value={query} onChange={event=>setQuery(event.target.value)}
          placeholder={complaints?'Reference, title, location or date':'Case reference or title'}/></label>
        <label>Status<select value={status} onChange={event=>setParams({status:event.target.value},{replace:true})}>
          <option value="">All statuses</option>{complaints&&<>
            <option value="review">Citizen review requests</option>
            <option value="clarification-waiting">Waiting for citizen reply</option>
            <option value="clarification-replied">Clarification replies to review</option>
          </>}{(complaints?['Submitted','In Progress','Resolved']:['In Progress','Resolved']).map(value=><option key={value}>{value}</option>)}
        </select></label>
        {!complaints&&<label>Priority<select value={priority} onChange={event=>setPriority(event.target.value)}>
          <option value="">All priorities</option><option>High</option><option>Normal</option>
        </select></label>}
      </div>
      <Content result={result}>{rows=>{
        const filtered=rows.filter(row=>{
          const clarification=row.caseReference?null:row.clarifications?.at(-1)?.status;
          const matchesStatus=!status
            || (status==='review'&&row.needsReview)
            || (status==='clarification-waiting'&&clarification==='Waiting')
            || (status==='clarification-replied'&&clarification==='Replied')
            || (row.status===status&&(status!=='Submitted'||!clarification));
          return matchesStatus
          && (!priority||(row.priority||'Normal')===priority)
          && [row.reference,row.title,row.location,date(row.createdAt)].join(' ').toLowerCase().includes(query.trim().toLowerCase());
        });
        return filtered.length ? <div className="report-list">{filtered.map(row=><Link className="report-row" key={row.reference}
          to={'/officer'+endpoint(type,row.reference)}>
          <div><strong>{row.title}</strong><small>{row.reference} · {row.location||date(row.createdAt)}</small></div>
          <div className="officer-row-status">
            {!complaints&&row.priority==='High'&&<span className="officer-priority">High priority</span>}
            <Status value={row.needsReview?'Review requested':
              !row.caseReference&&row.clarifications?.at(-1)?.status==='Waiting'?'Waiting for citizen':
              !row.caseReference&&row.clarifications?.at(-1)?.status==='Replied'?'Citizen replied':row.status}/>
          </div>
        </Link>)}</div> : <p>No matching records.</p>;
      }}</Content>
    </section>
  </>;
}

function ComplaintReview({account}){
  const {ref}=useParams();
  const [reportRevision,setReportRevision]=useState(0);
  const result=useOfficerData(endpoint('complaints',ref),reportRevision);
  const [asking,setAsking]=useState(false);
  const available=useOfficerData('/cases');
  const [suggestion,setSuggestion]=useState(null);
  const [suggestionLoading,setSuggestionLoading]=useState(true);
  const [suggestionUnavailable,setSuggestionUnavailable]=useState(false);
  const [choice,setChoice]=useState(null);
  const [mode,setMode]=useState(null);
  const [editing,setEditing]=useState(false);
  const [targetCase,setTargetCase]=useState(null);
  const [taskTitle,setTaskTitle]=useState(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState('');
  const navigate=useNavigate();

  useEffect(()=>{
    const report=result.data;
    if(!report||report.caseReference||report.status==='Resolved'||report.clarifications?.at(-1)?.status==='Waiting')return;
    setSuggestionLoading(true);setSuggestionUnavailable(false);
    let active=true;
    request(endpoint('complaints',ref)+'/suggest',{})
      .then(data=>{if(active)setSuggestion(data);})
      .catch(()=>{if(active)setSuggestionUnavailable(true);})
      .finally(()=>{if(active)setSuggestionLoading(false);});
    return ()=>{active=false;};
  },[ref,result.data]);

  async function act(action,fields={}){
    setError('');setBusy(action);
    try {
      if(action==='clarify'){
        await request(endpoint('complaints',ref)+'/clarifications',fields);
        setAsking(false);
        setReportRevision(value=>value+1);
      }else if(action==='follow'){
        await request(endpoint('cases',fields.case)+'/follow-up',{complaint:ref,title:fields.title,department:fields.department});
        navigate('/officer'+endpoint('cases',fields.case));
      }else if(action==='create'){
        const item=await request('/cases',{complaint:ref,task:{title:fields.title,department:fields.department}});
        navigate('/officer'+endpoint('cases',item.reference));
      }else{
        await request(endpoint('cases',fields.case)+'/link',{complaint:ref});
        navigate('/officer'+endpoint('cases',fields.case));
      }
    }catch(err){setError(err.message);}
    finally{setBusy('');}
  }

  return <Content result={result}>{report=>{
    const recommended=suggestion?.department||report.suggestedDepartment||'';
    const department=choice??recommended;
    const source=suggestion?.department?suggestion.source:recommended?'rule':null;
    const entry=suggestion?.candidates?.find(row=>row.caseReference===suggestion.suggestedCase&&row.possibleSameIncident);
    const suggestedCase=entry?.caseReference||'';
    const selectedMode=mode??(suggestedCase?'link':'create');
    const selectedCase=targetCase??suggestedCase;
    const title=taskTitle??suggestion?.taskTitle??'Inspect and address the reported issue';
    const existing=report.caseReference;
    const clarifications=report.clarifications||[];
    const waiting=clarifications.at(-1)?.status==='Waiting';
    const unlocked=editing||(!suggestionLoading&&!recommended&&!suggestedCase);
    const departmentOptions=account.departments.map(name=><option key={name}>{name}</option>);
    return <>
      <Link className="back" to="/officer/complaints">← Incoming complaints</Link>
      <Heading title={report.title} subtitle={report.reference+' · '+date(report.createdAt)} action={<Status value={report.status}/>}/>
      <div className="officer-guided-grid">
        <section className="card panel">
          <h2>Complaint details</h2>
          <p className="preserve">{report.description.replace(/\*\*([^*]+)\*\*/g,'$1')}</p>
          <p><strong>Location</strong> · {report.location}</p>
          {report.hasPhoto&&<details className="officer-photo">
            <summary>View submitted photo</summary>
            <img className="evidence" src={'/api/officer'+endpoint('complaints',ref)+'/photo'} alt="Photo supplied with complaint"/>
          </details>}
          {clarifications.length>0&&<section className="clarification-panel">
            <h3>Clarification history</h3>
            <ClarificationHistory items={clarifications}/>
          </section>}
        </section>

        <section className="card panel">
          <h2>Next action</h2>
          <ErrorNote message={error}/>
          {existing ? <>
            <p>This report is linked to <strong>{existing}</strong>.</p>
            {report.needsReview&&<form onSubmit={event=>{
              event.preventDefault();act('follow',{...Object.fromEntries(new FormData(event.currentTarget)),case:existing});
            }}>
              <h3>Citizen requested a review</h3><p className="preserve">{report.review.reason}</p>
              <label>Department<select name="department" required defaultValue={recommended}>
                <option value="">Select a department</option>{departmentOptions}
              </select></label>
              <label>Follow-up task<input name="title" minLength={3} maxLength={140} required/></label>
              <button className="btn primary" disabled={Boolean(busy)}>Assign follow-up</button>
            </form>}
            <Link className="btn primary" to={'/officer'+endpoint('cases',existing)} state={{department:recommended}}>Open case</Link>
          </> : report.status==='Resolved' ? <p>This complaint is already resolved.</p> : waiting ? <>
            <p className="auth-note">Waiting for the citizen to answer your question. Review their reply before assigning the work.</p>
            <button type="button" className="btn outline" onClick={()=>setReportRevision(value=>value+1)}>Check for reply</button>
          </> : <>
            {clarifications.length<10&&<div className="clarification-panel">
              <button type="button" className="btn outline" disabled={Boolean(busy)} aria-expanded={asking}
                onClick={()=>setAsking(value=>!value)}>{asking?'Cancel question':'Request more information'}</button>
              {asking&&<form onSubmit={event=>{
                event.preventDefault();act('clarify',Object.fromEntries(new FormData(event.currentTarget)));
              }}>
                <label>Question for the citizen<textarea name="question" rows={3} required minLength={10} maxLength={400}
                  placeholder="Which school gate or street landmark is closest to the blocked drain?"/></label>
                <button className="btn primary" disabled={Boolean(busy)}>Send question</button>
              </form>}
            </div>}
            {suggestionLoading&&!editing&&<p role="status">Checking the department and related reports…</p>}
            {suggestionUnavailable&&<p className="auth-note">The suggestion service is unavailable. You can review the proposal or choose the next action.</p>}
            {(!suggestionLoading||editing)&&<>
              {!unlocked&&<>
                <div className="officer-proposal">
                  <h3>{suggestedCase?'Proposed link to '+suggestedCase:'Proposed new case'}</h3>
                  {suggestedCase ? <p>{entry.title} · {entry.location}. Confirm it is the same incident before linking.</p> :
                    <><p><strong>{department}</strong></p><p>{title}</p></>}
                  {source&&<small>{source==='ml'?'ML suggestion':'Issue-type rule'} · Officer confirmation required</small>}
                </div>
                <div className="inline-actions officer-confirm">
                  <button type="button" className="btn primary" disabled={Boolean(busy)} onClick={()=>
                    suggestedCase?act('link',{case:suggestedCase}):act('create',{department,title})}>
                    {busy?'Saving…':suggestedCase?'Confirm and link':'Confirm and assign'}
                  </button>
                  <button type="button" className="btn outline" disabled={Boolean(busy)} onClick={()=>setEditing(true)}>Change decision</button>
                </div>
              </>}
              {unlocked&&<form className="officer-edit" onSubmit={event=>{
                event.preventDefault();
                act(selectedMode,selectedMode==='link'?{case:selectedCase}:{department,title});
              }}>
                {!recommended&&!suggestedCase&&<p>Choose a department or an existing case after reviewing this report.</p>}
                <label>Decision<select value={selectedMode} onChange={event=>setMode(event.target.value)}>
                  <option value="create">Create case and assign task</option><option value="link">Link to an open case</option>
                </select></label>
                {selectedMode==='create'?<>
                  <label>Department<select required value={department} onChange={event=>setChoice(event.target.value)}>
                    <option value="">Select a department</option>{departmentOptions}
                  </select></label>
                  <label>First task<input required minLength={3} maxLength={140} value={title}
                    onChange={event=>setTaskTitle(event.target.value)}/></label>
                </>:<label>Open case<select required value={selectedCase} onChange={event=>setTargetCase(event.target.value)}>
                  <option value="">Select a case</option>
                  {(available.data||[]).filter(row=>row.status==='In Progress').map(row=>
                    <option key={row.reference} value={row.reference}>{row.reference} · {row.title}</option>)}
                </select></label>}
                <ErrorNote message={selectedMode==='link'?available.error:''}/>
                <button className="btn primary" disabled={Boolean(busy)}>{busy?'Saving…':selectedMode==='link'?'Confirm and link':'Confirm and assign'}</button>
              </form>}
              {suggestion&&<details className="officer-related">
                <summary>Related reports ({suggestion.candidates.length})</summary>
                {suggestion.candidates.length?<ul>{suggestion.candidates.map(row=><li key={row.reference}>
                  <Link to={'/officer'+endpoint('complaints',row.reference)}>{row.title} · {row.reference}</Link>
                  <small>{row.location} · {row.reason}</small>
                  {row.caseReference&&<button type="button" className="btn outline" disabled={Boolean(busy)}
                    onClick={()=>{setMode('link');setTargetCase(row.caseReference);setEditing(true);}}>
                    Review link to {row.caseReference}
                  </button>}
                </li>)}</ul>:<p>No related reports were found in the recent search.</p>}
              </details>}
            </>}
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
  const [addTask,setAddTask]=useState(false);
  const [reassign,setReassign]=useState('');
  const [notice,setNotice]=useState('');
  async function act(suffix,data,message){
    setBusy(true);setError('');setNotice('');
    try{
      await request(path+suffix,data);
      setRevision(value=>value+1);
      if(suffix==='/tasks')setAddTask(false);
      if(suffix.endsWith('/reassign'))setReassign('');
      setNotice(message||'Case updated.');
    }
    catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <Content result={result}>{item=><>
    <Heading title={item.title} subtitle={item.reference} action={<Status value={item.status}/>}/>
    <ErrorNote message={error}/>
    {notice&&<p className="success" role="status">{notice}</p>}
    <section className="card panel officer-priority-panel">
      <div><h2>Case priority</h2><p>{item.priority||'Normal'} priority</p></div>
      {item.status==='In Progress'&&<form onSubmit={event=>{
        event.preventDefault();
        act('/priority',Object.fromEntries(new FormData(event.currentTarget)),'Case priority updated.');
      }}>
        <label>Priority<select key={item.priority||'Normal'} name="priority" defaultValue={item.priority||'Normal'}>
          <option>Normal</option><option>High</option>
        </select></label>
        <button className="btn outline" disabled={busy}>Save priority</button>
      </form>}
    </section>
    <section className="card panel">
      <h2>Linked complaints</h2>
      <ul>{item.reports.map(report=><li key={report.reference}><Link to={'/officer'+endpoint('complaints',report.reference)}>{report.reference} · {report.title}</Link></li>)}</ul>
    </section>
    <section className="card panel">
      <div className="panel-head">
        <h2>Departmental tasks ({item.tasks.length})</h2>
        {item.status==='In Progress'&&item.tasks.length>0&&<button type="button" className="btn outline"
          disabled={busy} aria-expanded={addTask} onClick={()=>setAddTask(value=>!value)}>
          {addTask?'Cancel additional task':'+ Add another task'}
        </button>}
      </div>
      {item.tasks.length===0&&<p>Assign the first task to start work on this case.</p>}
      {item.tasks.map(task=><article key={task.id} id={'task-'+task.id} className="officer-task">
        <div className="panel-head"><h3>{task.title}</h3><Status value={task.status}/></div>
        <p>{task.department}</p>
        {['Assigned','Returned','In Progress'].includes(task.status)&&<p>Waiting for the department to submit completion evidence.</p>}
        {task.evidence&&<p><strong>{task.evidence.demo?'Sample evidence':'Completion evidence'}</strong> · {task.evidence.note}</p>}
        {task.status==='Returned'&&<p><strong>Reason for return</strong> · {task.returnReason}</p>}
        {task.lastReassignment&&<p className="officer-reassignment-note">
          <strong>Reassigned from {task.lastReassignment.from}</strong> · {task.lastReassignment.reason}
        </p>}
        {item.status==='In Progress'&&['Assigned','Returned'].includes(task.status)&&
          <button type="button" className="btn outline" disabled={busy}
            aria-expanded={reassign===task.id} onClick={()=>setReassign(reassign===task.id?'':task.id)}>
            {reassign===task.id?'Cancel department change':'Change department'}
          </button>}
        {reassign===task.id&&['Assigned','Returned'].includes(task.status)&&<form onSubmit={event=>{
          event.preventDefault();
          act('/tasks/'+task.id+'/reassign',Object.fromEntries(new FormData(event.currentTarget)),
            'The existing task was reassigned.');
        }}>
          <label>New department<select name="department" required defaultValue="">
            <option value="">Select a different department</option>
            {account.departments.filter(name=>name!==task.department).map(name=><option key={name}>{name}</option>)}
          </select></label>
          <label>Reason for changing department<input name="reason" minLength={5} maxLength={300} required/></label>
          <button className="btn primary" disabled={busy}>Save reassignment</button>
        </form>}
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
      {item.status==='In Progress'&&(addTask||item.tasks.length===0)&&<form className="officer-next" onSubmit={event=>{
        event.preventDefault();act('/tasks',Object.fromEntries(new FormData(event.currentTarget)),'Task assigned.');
      }}>
        <h3>{item.tasks.length?'Assign another task':'Assign the first task'}</h3>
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
  return <><Heading title="Verification queue" subtitle="Review submitted evidence or check which tasks are still waiting for it."/>
    <Content result={result}>{rows=>{
      const ready=rows.filter(row=>row.status==='Awaiting verification');
      const waiting=rows.filter(row=>row.status!=='Awaiting verification');
      const links=items=><div className="report-list">{items.map(row=><Link key={row.id} className="report-row"
        to={'/officer'+endpoint('cases',row.caseReference)}>
        <div><strong>{row.title}</strong><small>{row.caseTitle} · {row.department}{row.evidence?.demo?' · Sample evidence':''}</small></div>
        <Status value={row.status}/>
      </Link>)}</div>;
      return <div className="officer-queue">
        <section className="card panel"><h2>Ready to verify ({ready.length})</h2>
          {ready.length?links(ready):<p>Departments haven’t submitted completion evidence for any open task yet.</p>}
        </section>
        <section className="card panel"><h2>Waiting for evidence ({waiting.length})</h2>
          {waiting.length?links(waiting):<p>No assigned work is waiting for evidence.</p>}
        </section>
      </div>;
    }}</Content>
  </>;
}

const officerNavigation=[
  ['/officer','Overview',LayoutDashboard],
  ['/officer/complaints','Incoming complaints',ClipboardList],
  ['/officer/cases','Cases',FolderOpen],
  ['/officer/verification','Verification queue',ShieldCheck],
];

export default function Officer({account,logout}){
  const [error,setError]=useState('');
  async function signOut(){
    setError('');
    try{await logout();}
    catch(err){setError(err.message);}
  }
  return <Portal user={account} logout={signOut} workspace="Grievance officer workspace"
    accountLabel="Grievance officer" root="/officer" navigation={officerNavigation}
    navigationLabel="Officer navigation">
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
  </Portal>;
}

function KeyedReview({account}){
  const {ref}=useParams();
  return <ComplaintReview key={ref} account={account}/>;
}

function KeyedWorkspace({account}){
  const {ref}=useParams();
  return <Workspace key={ref} account={account}/>;
}