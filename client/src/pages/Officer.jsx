import Escalations from './Escalations';
import {OfficerEscalationReminder} from '../WorkspaceReminder';
import {DepartmentQuestions} from '../DepartmentQuestions';
import {priorities,normalizePriority} from '../../../shared/priority.js';
import {Activity,Priority,WorkDetails,WorkDialog} from '../CaseActivity';
import React, {useEffect,useState} from 'react';
import {Link,Routes,Route,Navigate,useParams,useNavigate,useLocation,useSearchParams} from 'react-router-dom';
import {Building2,ChevronRight,ClipboardList,FilePlus2,FolderOpen,LayoutDashboard,ShieldCheck,Bell,CheckCircle2} from 'lucide-react';
import {api,date} from '../api';
import {ErrorNote,Heading,Portal,Status} from '../components';
import ClarificationHistory from '../ClarificationHistory';
import {DepartmentBoard,DepartmentDetail} from './DepartmentMonitor';
import {KpiCard,DonutChart,BarChart,StackedBars,palette,priorityColors} from '../staff-charts';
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
  const cases=useOfficerData('/workload');
  const departments=useOfficerData('/departments');
  const departmentStatuses=[
    {label:'Assigned',key:'Assigned',color:palette.yellow},
    {label:'In progress',key:'In Progress',color:palette.ink},
    {label:'Returned',key:'Returned',color:palette.red},
    {label:'To verify',key:'Awaiting verification',color:palette.sky},
    {label:'Verified',key:'Verified',color:palette.green},
  ];
  return <>
    <Heading title="Grievance workspace" subtitle="Review incoming reports, oversee department work, and verify completed cases."/>
    <Content result={result}>{data=><div className="staff-overview">
      <div className="kpi-grid">
        <KpiCard label="Active cases" value={data.open} hint="Cases in progress" to="/officer/cases"/>
        <KpiCard label="Incoming reports" value={data.newReports} hint="Waiting for your review" tone="accent" to="/officer/complaints"/>
        <KpiCard label="Evidence to verify" value={data.waiting} hint="Completed work to check" tone="sage" to="/officer/verification"/>
        <KpiCard label="Waiting for citizen" value={data.clarificationWaiting??0}
          hint={(data.clarificationReplied??0)+' replies to review'} tone="danger" to="/officer/complaints?status=clarification-waiting"/>
      </div>
      <div className="chart-grid">
        <BarChart title="Work pipeline" subtitle="What needs action now" emptyText="Nothing is waiting for you."
          items={[
            {label:'Incoming reports',value:data.newReports??0,color:palette.yellow},
            {label:'Evidence to verify',value:data.waiting??0,color:palette.green},
            {label:'Waiting for citizen reply',value:data.clarificationWaiting??0,color:palette.slate},
            {label:'Citizen replies to review',value:data.clarificationReplied??0,color:palette.ink},
          ]}/>
        <Content result={cases}>{rows=><DonutChart title="Open cases by priority" subtitle="Department work by urgency"
          centerValue={rows.length} centerLabel="open cases" emptyText="No open cases."
          segments={priorities.map(value=>({label:value,color:priorityColors[value]??palette.slate,
            value:rows.filter(row=>normalizePriority(row.priority)===value).length}))}/>}</Content>
      </div>
      <Content result={departments}>{rows=><StackedBars title="Department workload" subtitle="Tasks by status for each department"
        emptyText="No department assignments yet."
        legend={departmentStatuses.map(({label,color})=>({label,color}))}
        rows={rows.map(row=>({label:row.name,segments:departmentStatuses.map(({label,key,color})=>({label,color,value:row.counts?.[key]??0}))}))}/>}</Content>
    </div>}</Content>
  </>;
}
function Listing({type}){
  const internal=type==='internal';
  const result=useOfficerData(internal?'/complaints?scope=internal':'/'+type);
  const [query,setQuery]=useState('');
  const [params,setParams]=useSearchParams();
  const status=params.get('status')??(type!=='cases'?'Submitted':'');
  const [priority,setPriority]=useState('');
  const complaints=type!=='cases';
  return <><Heading title={internal?'Unresolved internal issues':complaints?'Incoming complaints':'Case list'}
    subtitle={complaints?'Review new reports and link related complaints.':'Find linked complaints and review department work.'}/>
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
          <option value="">All priorities</option>{priorities.map(value=><option key={value}>{value}</option>)}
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
          && (!priority||normalizePriority(row.priority)===priority)
          && [row.reference,row.title,row.location,date(row.createdAt)].join(' ').toLowerCase().includes(query.trim().toLowerCase());
        });
        if(!complaints)return filtered.length
          ? <div className="title-card-list">{filtered.map(row=><Link className="card title-card case-list-row" key={row.reference}
            to={'/officer'+endpoint('cases',row.reference)}><span><strong>{row.title}</strong><small>{row.reference} · {row.status}</small></span><Priority value={row.priority}/><ChevronRight size={18} aria-hidden="true"/></Link>)}</div>
          : <p>No matching cases.</p>;
        return filtered.length ? <div className="report-list">{filtered.map(row=><Link className="report-row" key={row.reference}
          to={'/officer'+endpoint(complaints?'complaints':type,row.reference)}>
          <div><strong>{row.title}</strong><small>{row.reference} · {row.location||date(row.createdAt)}</small><small>Reporter: {row.reporter?.name||'Account unavailable'}</small></div>
          <div className="officer-row-status">
            <Status value={row.needsReview?'Review requested':
              !row.caseReference&&row.clarifications?.at(-1)?.status==='Waiting'?'Waiting for citizen':
              !row.caseReference&&row.clarifications?.at(-1)?.status==='Replied'?'Citizen replied':row.status}/>
          </div>
        </Link>)}</div> : <p>{!query.trim()&&status==='Submitted'?(internal?'No unresolved internal complaints now.':'No incoming complaints now.'):'No complaints match these filters.'}</p>;
      }}</Content>
    </section>
  </>;
}

function ComplaintReview({account}){
  const {ref}=useParams();
  const [reportRevision,setReportRevision]=useState(0);
  const result=useOfficerData(endpoint('complaints',ref),reportRevision);
  const [asking,setAsking]=useState(false);
  const [followAssignment,setFollowAssignment]=useState(null);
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
    setSuggestion(null);setTargetCase(null);setSuggestionLoading(true);setSuggestionUnavailable(false);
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
        setFollowAssignment({reference:fields.case,department:fields.department});
      }else if(action==='create'){
        const item=await request('/cases',{complaint:ref});
        navigate('/officer/tasks/'+encodeURIComponent(item.reference),{state:{department:fields.department,taskTitle:fields.title}});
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
    const matches=[...new Map((suggestion?.candidates??[]).filter(row=>row.possibleSameIncident).map(row=>[row.caseReference,row])).values()];
    const selectedCase=targetCase??suggestedCase;
    const eligibleLink=!suggestionLoading&&matches.some(row=>row.caseReference===selectedCase);
    const title=taskTitle??suggestion?.taskTitle??'Inspect and address the reported issue';
    const existing=report.caseReference;
    const clarifications=report.clarifications||[];
    const waiting=clarifications.at(-1)?.status==='Waiting';
    const unlocked=editing||(!suggestionLoading&&!recommended&&!suggestedCase);
    const departmentOptions=account.departments.map(name=><option key={name}>{name}</option>);
    return <>
      <Link className="back" to={report.scope==='internal'?'/officer/internal':'/officer/complaints'}>← {report.scope==='internal'?'Unresolved internal issues':'Incoming complaints'}</Link>
      <Heading title={report.title} subtitle={report.reference+' · '+date(report.createdAt)} action={<Status value={report.status}/>}/>
      {followAssignment&&<WorkDialog title="Assignment sent" subtitle={followAssignment.reference}
        onClose={()=>navigate('/officer'+endpoint('cases',followAssignment.reference))}>
        <div className="assignment-confirmation"><CheckCircle2 size={52} aria-hidden="true"/>
          <p>Follow-up assigned to <strong>{followAssignment.department}</strong>.</p>
          <Link className="btn primary" to={'/officer'+endpoint('cases',followAssignment.reference)}>Open case record</Link>
        </div>
      </WorkDialog>}
      <div className="officer-guided-grid">
        <section className="card panel">
          <h2>Complaint details</h2>
          <dl className="work-facts">
            <div><dt>Reporter</dt><dd>{report.reporter?.name||'Account unavailable'}</dd></div>
            <div><dt>Account check</dt><dd>{report.reporter?.accountOnFile?'Citizen account on file':'Citizen account unavailable'}</dd></div>
            {report.reporter?.registeredAt&&<div><dt>Registered</dt><dd>{date(report.reporter.registeredAt)}</dd></div>}
          </dl>
          <p className="preserve">{report.description.replace(/\*\*([^*]+)\*\*/g,'$1')}</p>
          <p><strong>Location</strong> · {report.location}</p>
          {report.internal&&<section className="auth-note">
            <h3>Prior internal report</h3>
            <dl className="work-facts">
              <div><dt>Organisation</dt><dd>{report.internal.organisation}</dd></div>
              <div><dt>Reported to</dt><dd>{report.internal.channel}</dd></div>
              <div><dt>Reported on</dt><dd>{report.internal.reportedOn}</dd></div>
              <div><dt>Internal reference</dt><dd>{report.internal.reference||'Not supplied'}</dd></div>
            </dl>
            <p><strong>Internal outcome:</strong> {report.internal.response||'No response reported'}</p>
            <p><strong>Still unresolved:</strong> {report.internal.remaining}</p>
          </section>}
          {report.hasPhoto&&<details className="officer-photo">
            <summary>View submitted photo</summary>
            <img className="evidence" src={'/api/officer'+endpoint('complaints',ref)+'/photo'} alt="Photo supplied with complaint"/>
          </details>}
          {clarifications.length>0&&<section className="clarification-panel">
            <div className="panel-head"><h3>Clarification history</h3>
              {waiting&&<button type="button" className="btn outline" onClick={()=>setReportRevision(value=>value+1)}>Check for reply</button>}
            </div>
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
            {!asking&&<div className="officer-routing">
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
                  <button type="button" className="btn primary" disabled={Boolean(busy)||(suggestedCase&&!eligibleLink)} onClick={()=>
                    suggestedCase?act('link',{case:suggestedCase}):act('create',{department,title})}>
                    {busy?'Saving…':suggestedCase?'Confirm and link':'Create case and open Task Assignment'}
                  </button>
                  <button type="button" className="btn outline" disabled={Boolean(busy)} onClick={()=>setEditing(true)}>Change decision</button>
                </div>
              </>}
              {unlocked&&<form className="officer-edit" onSubmit={event=>{
                event.preventDefault();
                if(selectedMode==='link'&&!eligibleLink)return;
                act(selectedMode,selectedMode==='link'?{case:selectedCase}:{department,title});
              }}>
                {!recommended&&!suggestedCase&&<p>Choose a department or an existing case after reviewing this report.</p>}
                <label>Decision<select value={selectedMode} onChange={event=>setMode(event.target.value)}>
                  <option value="create">Create a case</option><option value="link">Link to an open case</option>
                </select></label>
                {selectedMode==='create'?<>
                  <label>Department<select required value={department} onChange={event=>setChoice(event.target.value)}>
                    <option value="">Select a department</option>{departmentOptions}
                  </select></label>
                  <label>Suggested task text<input required minLength={3} maxLength={140} value={title}
                    onChange={event=>setTaskTitle(event.target.value)}/></label>
                </>:matches.length?<label>Suggested matching case<select required value={selectedCase} onChange={event=>setTargetCase(event.target.value)}>
                  <option value="">Select a matching case</option>
                  {matches.map(row=><option key={row.caseReference} value={row.caseReference}>{row.caseReference} · {row.title}</option>)}
                </select></label>:<p className="auth-note">{suggestionLoading?'Checking for matching cases…':'No matching open cases found. Choose Create a case to continue.'}</p>}
                <button className="btn primary" disabled={Boolean(busy)||(selectedMode==='link'&&!eligibleLink)}>{busy?'Saving…':selectedMode==='link'?'Confirm and link':'Create case and open Task Assignment'}</button>
              </form>}
              {suggestion&&<details className="officer-related">
                <summary>Related reports ({suggestion.candidates.length})</summary>
                {suggestion.candidates.length?<ul>{suggestion.candidates.map(row=><li key={row.reference}>
                  <Link to={'/officer'+endpoint('complaints',row.reference)}>{row.title} · {row.reference}</Link>
                  <small>{row.location} · {row.reason}</small>
                  {row.possibleSameIncident&&<button type="button" className="btn outline" disabled={Boolean(busy)}
                    onClick={()=>{setMode('link');setTargetCase(row.caseReference);setEditing(true);}}>
                    Review link to {row.caseReference}
                  </button>}
                </li>)}</ul>:<p>No related reports were found in the recent search.</p>}
              </details>}
            </>}
            </div>}
          </>}
        </section>
      </div>
    </>;
  }}</Content>;
}

function Workspace(){
  const {ref}=useParams();
  const path=endpoint('cases',ref);
  const [revision,setRevision]=useState(0);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [showPriority,setShowPriority]=useState(false);
  const [taskPreview,setTaskPreview]=useState(null);
  const [questionUpdates,setQuestionUpdates]=useState({});
  const result=useOfficerData(path,revision);
  async function act(suffix,data,message){
    setBusy(true);setError('');setNotice('');
    try{
      await request(path+suffix,data);
      setRevision(value=>value+1);
      setShowPriority(false);
      setNotice(message);
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <Content result={result}>{item=>{
    const verified=item.tasks.filter(row=>row.status==='Verified').length;
    return <>
      <Link className="back" to="/officer/cases">← Cases</Link>
      <Heading title={item.title} subtitle={item.reference} action={<Status value={item.status}/>}/>
      <ErrorNote message={error}/>
      {notice&&<p className="success" role="status">{notice}</p>}
      <section className="card panel case-intake">
        <h2>Original complaints</h2>
        {!item.reports.length&&<p>No complaint records are available for this case.</p>}
        {item.reports.map(report=><article className="intake-record" key={report.reference}>
          <div className="panel-head"><h3>{report.title}</h3><Link className="btn outline"
            to={'/officer'+endpoint('complaints',report.reference)}>Open complaint</Link></div>
          <dl className="work-facts">
            <div><dt>Reported by</dt><dd>{report.reporter?.name||'Reporter record unavailable'}</dd></div>
            <div><dt>Complaint reference</dt><dd>{report.reference}</dd></div>
            {report.createdAt&&<div><dt>Submitted</dt><dd>{date(report.createdAt)}</dd></div>}
            <div><dt>Reported location</dt><dd>{report.location||'Location unavailable'}</dd></div>
          </dl>
          <p className="preserve">{report.description}</p>
          {report.hasPhoto&&<img className="intake-photo" loading="lazy" alt="Photo submitted with this complaint"
            src={'/api/officer'+endpoint('complaints',report.reference)+'/photo'}/>}
        </article>)}
      </section>
      <section className="card panel case-summary">
        <div><h2>Case progress</h2><p>{verified} of {item.tasks.length} tasks verified</p></div>
        <div className="inline-actions"><Priority value={item.priority}/>
          {item.status==='In Progress'&&<button type="button" className="btn outline" aria-expanded={showPriority}
            onClick={()=>setShowPriority(value=>!value)}>{showPriority?'Cancel':'Change priority'}</button>}
        </div>
        {showPriority&&<form className="case-priority-form" onSubmit={event=>{
          event.preventDefault();act('/priority',Object.fromEntries(new FormData(event.currentTarget)),'Case priority saved.');
        }}>
          <label>Priority<select name="priority" defaultValue={normalizePriority(item.priority)}>
            {priorities.map(value=><option key={value}>{value}</option>)}
          </select></label>
          <button className="btn primary" disabled={busy}>Save priority</button>
        </form>}
      </section>
      <section className="card panel">
        <div className="panel-head"><h2>Department work</h2></div>
        {item.tasks.length?<div className="work-tile-grid">{item.tasks.map(row=>
          <button type="button" className="work-tile" data-priority={normalizePriority(item.priority)} key={row.id} onClick={()=>setTaskPreview(row.id)}>
            <Status value={row.status}/><strong>{row.title}</strong><small>{row.department}</small>
            <span>View activity <ChevronRight size={16}/></span>
          </button>)}</div>:<div className="auth-note"><strong>Department not assigned</strong><p>No department work has been created for this case.</p>
          {item.status==='In Progress'&&<Link className="btn outline" to={'/officer/tasks/'+encodeURIComponent(item.reference)}>Assign department</Link>}
        </div>}
        {item.tasks.filter(row=>row.id===taskPreview).map(row=><WorkDialog key={row.id} title={row.title}
          subtitle={row.department+' · '+item.reference} onClose={()=>setTaskPreview(null)}>
          <div className="inline-actions"><Priority value={item.priority}/><Status value={row.status}/></div>
          <DepartmentQuestions task={{...row,questions:questionUpdates[row.id]??row.questions}}
            reference={item.reference} role="officer" open={item.status==='In Progress'&&row.status!=='Verified'}
            onChange={questions=>setQuestionUpdates(previous=>({...previous,[row.id]:questions}))}/>
          <Activity task={row}/>
        </WorkDialog>)}
      </section>
      <section className="card panel">
        <details><summary>Case timeline</summary><ol className="timeline">
          {item.timeline.map((entry,index)=><li key={index}><strong>{entry.label}</strong><small>{date(entry.at)}</small></li>)}
        </ol></details>

      </section>
    </>;
  }}</Content>;
}

function TaskAssignment(){
  const result=useOfficerData('/cases');
  return <><Heading title="Task Assignment" subtitle="Choose an open case to assign work or change its assigned department."/>
    <Content result={result}>{rows=>{
      const open=rows.filter(row=>row.status==='In Progress');
      return open.length?<div className="title-card-list">{open.map(row=><Link className="card title-card" key={row.reference}
        to={'/officer/tasks/'+encodeURIComponent(row.reference)}><span>{row.title}</span><Priority value={row.priority}/><ChevronRight size={18} aria-hidden="true"/></Link>)}</div>
        :<p>No open cases. Review a new report from Incoming complaints to create one.</p>;
    }}</Content>
  </>;
}

function TaskWorkspace({account}){
  const {ref}=useParams();
  const {state}=useLocation();
  const suggested=account.departments.includes(state?.department)?state.department:'';
  const [revision,setRevision]=useState(0);
  const path=endpoint('cases',ref);
  const result=useOfficerData(path,revision);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [reassign,setReassign]=useState('');
  const [correct,setCorrect]=useState('');
  const [assignment,setAssignment]=useState('');
  const [notice,setNotice]=useState('');
  async function act(suffix,data,message){
    setBusy(true);setError('');setNotice('');
    try{
      await request(path+suffix,data);
      setRevision(value=>value+1);
      if(suffix.endsWith('/reassign'))setReassign('');
      if(suffix.endsWith('/title'))setCorrect('');
      if(suffix==='/tasks'||suffix.endsWith('/reassign'))setAssignment(data.department);
      else setNotice(message||'Case updated.');
    }
    catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <Content result={result}>{item=><>
    <Link className="back" to="/officer/tasks">← Task assignment</Link>
    <Heading title={item.title} subtitle={item.reference+' · Task assignment'} action={<Status value={item.status}/>}/>
    <ErrorNote message={error}/>
    {notice&&<p className="success" role="status">{notice}</p>}
    {assignment&&<WorkDialog title="Assignment sent" subtitle={item.reference} onClose={()=>setAssignment('')}>
      <div className="assignment-confirmation"><CheckCircle2 size={52} aria-hidden="true"/><p>Assigned to <strong>{assignment}</strong>.</p>
        <button type="button" className="btn primary" onClick={()=>setAssignment('')}>Done</button></div>
    </WorkDialog>}
    <section className="card panel">
      <div className="panel-head">
        <h2>Departmental tasks ({item.tasks.length})</h2>
        {item.status==='In Progress'&&item.tasks.length>0&&<Link className="btn outline"
          to="/officer/departments">Open departments</Link>}
      </div>
      {item.tasks.length===0&&<p>Assign the first task to start work on this case.</p>}
      {item.tasks.map(task=><article key={task.id} id={'task-'+task.id} className="officer-task">
        <div className="panel-head"><h3>{task.title}</h3><Status value={task.status}/></div>
        <p>{task.department}</p>
        {task.workflow?.stage==='reroute'?<p className="auth-note">Department requested rerouting. Use Change department to assign the correct team.</p>:
          ['Assigned','Returned','In Progress'].includes(task.status)&&<p>Department review and field work are pending or underway.</p>}
        {item.status==='In Progress'&&task.status==='Assigned'&&!task.departmentUpdates?.length&&!task.evidence&&<>
          <button type="button" className="btn outline" onClick={()=>setCorrect(correct===task.id?'':task.id)}>
            {correct===task.id?'Cancel correction':'Correct task description'}
          </button>
          {correct===task.id&&<form onSubmit={event=>{
            event.preventDefault();
            act('/tasks/'+encodeURIComponent(task.id)+'/title',Object.fromEntries(new FormData(event.currentTarget)),'Task description corrected.');
          }}>
            <label>Task description<input name="title" defaultValue={task.title} minLength={3} maxLength={140} required/></label>
            <button className="btn primary" disabled={busy}>Save correction</button>
          </form>}
        </>}
        {task.evidence&&!task.evidence.demo&&<p><strong>Completion evidence</strong> · {task.evidence.note}</p>}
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
        {task.status==='Awaiting verification'&&task.evidence?.note?.trim()&&!task.evidence.demo&&<Link className="btn outline"
          to={'/officer/verification/'+encodeURIComponent(item.reference)+'/'+encodeURIComponent(task.id)}>Review submitted evidence</Link>}
      </article>)}
      {item.status==='In Progress'&&item.tasks.length===0&&<form className="officer-next" onSubmit={event=>{
        event.preventDefault();act('/tasks',Object.fromEntries(new FormData(event.currentTarget)),'Task assigned.');
      }}>
        <h3>Assign the first task</h3>
        <label>Task description<input name="title" minLength={3} maxLength={140} required defaultValue={item.tasks.length===0?state?.taskTitle||'':''}/></label>
        <label>Department<select name="department" defaultValue={suggested} required><option value="">Select a department</option>
          {account.departments.map(name=><option key={name}>{name}</option>)}</select></label>
        <button className="btn primary" disabled={busy}>Assign task</button>
      </form>}
    </section>
  </>}</Content>;
}

function Verification(){
  const result=useOfficerData('/verification');
  const [revision,setRevision]=useState(0);
  const ready=useOfficerData('/verification/ready-to-close',revision);
  const {state}=useLocation();
  const navigate=useNavigate();
  const [selected,setSelected]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const candidate=selected??state?.closeCandidate;
  function dismiss(){
    setSelected(null);
    setError('');
    if(state?.closeCandidate)navigate('/officer/verification',{replace:true,state:{result:state.result}});
  }
  async function closeCase(){
    if(busy)return;
    setBusy(true);setError('');
    try{
      await request(endpoint('cases',candidate.reference)+'/close',{});
      setSelected(null);
      setRevision(value=>value+1);
      navigate('/officer/verification',{replace:true,state:{result:'Case closed. The citizen can now see the closure.'}});
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <><Heading title="Verification queue" subtitle="Review completed work and close fully verified cases."/>
    {state?.result&&<p className="success" role="status">{state.result}</p>}
    {candidate&&<WorkDialog title="Do you want to close this case?"
      subtitle={candidate.title+' · '+candidate.reference} onClose={dismiss}>
      <p>All department tasks have been verified. The citizen will see Case closed after you confirm.</p>
      <ErrorNote message={error}/>
      <div className="inline-actions">
        <button type="button" className="btn primary" disabled={busy} onClick={closeCase}>{busy?'Closing…':'Yes, close case'}</button>
        <button type="button" className="btn outline" disabled={busy} onClick={dismiss}>Keep open</button>
      </div>
    </WorkDialog>}
    <Content result={ready}>{rows=>rows.length>0&&<section className="card panel">
      <h2>Ready to close ({rows.length})</h2>
      <div className="report-list">{rows.map(row=><div key={row.reference} className="report-row">
        <div><strong>{row.title}</strong><small>{row.reference} · All tasks verified</small></div>
        <button type="button" className="btn outline" onClick={()=>setSelected(row)}>Close case</button>
      </div>)}</div>
    </section>}</Content>
    <Content result={result}>{rows=><section className="card panel">
      <h2>Ready to verify ({rows.length})</h2>
      {rows.length?<div className="report-list">{rows.map(row=><Link key={row.caseReference+row.id} className="report-row"
        to={'/officer/verification/'+encodeURIComponent(row.caseReference)+'/'+encodeURIComponent(row.id)}>
        <div><strong>{row.title}</strong><small>{row.caseTitle} · {row.department}</small></div>
        <Status value={row.status}/>
      </Link>)}</div>:<><p>Completed tasks appear here after a department submits evidence.</p>
        <Link className="btn outline" to="/officer/departments">Track department work</Link></>}
    </section>}</Content>
  </>;
}

function VerifyTask(){
  const {ref,taskId}=useParams();
  const navigate=useNavigate();
  const path=endpoint('cases',ref);
  const result=useOfficerData(path);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [returning,setReturning]=useState(false);
  async function submit(action,note){
    if(busy)return;
    setBusy(true);setError('');
    try{
      const response=await request(path+'/tasks/'+encodeURIComponent(taskId),{action,note});
      navigate('/officer/verification',{replace:true,state:{
        result:action==='verify'?(response.readyForClosure?'All tasks verified.':'Evidence verified. Other tasks remain open.'):'Task returned to the department.',
        closeCandidate:response.readyForClosure?{reference:ref,title:result.data.title}:null
      }});
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <Content result={result}>{item=>{
    const task=item.tasks.find(row=>row.id===taskId);
    return <>
      <Link className="back" to="/officer/verification">← Verification queue</Link>
      <Heading title={task?.title||'Task unavailable'} subtitle={item.title+' · '+item.reference}/>
      <ErrorNote message={error}/>
      {item.status==='In Progress'&&task?.status==='Awaiting verification'&&task.evidence?.note?.trim()&&!task.evidence.demo?<section className="card panel evidence-review">
        <h2>Completion evidence</h2>
        <p><strong>Department</strong> · {task.department}</p>
        <WorkDetails entry={task.evidence}/>
        {(task.evidence.citizenReply||task.evidence.draftReply)&&<section className="auth-note">
          <h3>Department decision and proposed citizen reply</h3>
          <p>{task.evidence.outcome==='reasoned-rejection'?'Reasoned rejection':'Corrective action completed'}</p>
          <p className="preserve">{task.evidence.citizenReply||task.evidence.draftReply}</p>
          {task.workflow?.approval&&<p><strong>Nodal approval:</strong> {task.workflow.approval.note}</p>}
        </section>}
        {task.evidence.attachmentId&&<a className="btn outline" target="_blank" rel="noreferrer"
          href={'/api/officer/evidence/'+encodeURIComponent(task.evidence.attachmentId)}>Open completion photo</a>}
        <div className="inline-actions">
          <button type="button" className="btn primary" disabled={busy||!task.evidence?.note}
            onClick={()=>submit('verify')}>Verify evidence</button>
          <button type="button" className="btn outline" disabled={busy} aria-expanded={returning}
            onClick={()=>setReturning(value=>!value)}>{returning?'Cancel return':'Return for correction'}</button>
        </div>
        {returning&&<form onSubmit={event=>{
          event.preventDefault();submit('return',new FormData(event.currentTarget).get('note'));
        }}>
          <label>Reason for return<textarea name="note" rows={3} minLength={5} maxLength={500} required/></label>
          <button className="btn primary" disabled={busy||!task.evidence?.note}>Return task</button>
        </form>}
      </section>:<p>This task is no longer awaiting verification.</p>}
    </>;
  }}</Content>;
}

const officerNavigation=[
  ['/officer','Overview',LayoutDashboard],
  ['/officer/complaints','Incoming complaints',ClipboardList],
  ['/officer/internal','Internal issues',ClipboardList],
  ['/officer/cases','Cases',FolderOpen],
  ['/officer/tasks','Task Assignment',FilePlus2],
  ['/officer/departments','Departments',Building2],
  ['/officer/escalations','Escalations',Bell],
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
        <Route path="internal" element={<Listing key="internal" type="internal"/>}/>
        <Route path="complaints" element={<Listing key="complaints" type="complaints"/>}/>
        <Route path="complaints/:ref" element={<KeyedReview account={account}/>}/>
        <Route path="cases" element={<Listing key="cases" type="cases"/>}/>
        <Route path="cases/:ref" element={<KeyedWorkspace/>}/>
        <Route path="tasks" element={<TaskAssignment/>}/>
        <Route path="escalations" element={<Escalations/>}/>
        <Route path="departments" element={<DepartmentBoard/>}/>
        <Route path="departments/:name" element={<DepartmentDetail/>}/>
        <Route path="tasks/:ref" element={<KeyedTaskWorkspace account={account}/>}/>
        <Route path="verification/:ref/:taskId" element={<VerifyTask/>}/>
        <Route path="verification" element={<Verification/>}/>
        <Route path="*" element={<Navigate to="/officer" replace/>}/>
      </Routes>
      <OfficerEscalationReminder/>
  </Portal>;
}

function KeyedReview({account}){
  const {ref}=useParams();
  return <ComplaintReview key={ref} account={account}/>;
}

function KeyedWorkspace(){
  const {ref}=useParams();
  return <Workspace key={ref}/>;
}

function KeyedTaskWorkspace({account}){
  const {ref}=useParams();
  return <TaskWorkspace key={ref} account={account}/>;
}