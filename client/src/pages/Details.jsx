import React, {useEffect,useState} from 'react';
import {Link,useLocation,useParams} from 'react-router-dom';
import {ArrowLeft,CheckCircle2,MapPin} from 'lucide-react';
import {api,date} from '../api';
import {Heading,Status,ErrorNote} from '../components';
import ClarificationHistory from '../ClarificationHistory';

function Details(){
  const {reference}=useParams();
  const location=useLocation();
  const [report,setReport]=useState(null);
  const [error,setError]=useState('');
  const [reviewError,setReviewError]=useState('');
  const [busy,setBusy]=useState(false);
  const [replyError,setReplyError]=useState('');
  const [replying,setReplying]=useState(false);
  const clarifications=report?.clarifications||[];
  const pendingClarification=clarifications.find(item=>item.status==='Waiting');

  async function replyToOfficer(event){
    event.preventDefault();
    const reply=new FormData(event.currentTarget).get('reply');
    setReplying(true);setReplyError('');
    try{
      setReport(await api('/complaints/'+encodeURIComponent(reference)+'/clarifications/'
        +encodeURIComponent(pendingClarification.id)+'/reply',{reply}));
    }catch(err){setReplyError(err.message);}
    finally{setReplying(false);}
  }
  useEffect(()=>{
    let active=true;
    setReport(null);setError('');
    let pending=false;
    async function load(){
      if(pending || document.hidden)return;
      pending=true;
      try{
        const row=await api('/complaints/'+encodeURIComponent(reference));
        if(active){setReport(row);setError('');}
      }catch(err){
        if(active)setError(err.message);
      }finally{pending=false;}
    }
    load();
    const timer=setInterval(load,15000);
    document.addEventListener('visibilitychange',load);
    return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',load);};
  },[reference]);
  async function requestReview(event){
    event.preventDefault();setBusy(true);setReviewError('');
    try{setReport(await api('/complaints/'+encodeURIComponent(reference)+'/review',{reason:new FormData(event.currentTarget).get('reason')}));}
    catch(err){setReviewError(err.message);}finally{setBusy(false);}
  }
  useEffect(()=>{
    if(location.hash==='#officer-question'&&report?.reference===reference){
      document.getElementById('officer-question')?.scrollIntoView({block:'start'});
    }
  },[location.hash,report?.reference,reference]);
  return <><Link className="back" to="/citizen/complaints"><ArrowLeft size={17}/> My complaints</Link>
    <ErrorNote message={error}/>{!report&&!error&&<p role="status">Loading complaint…</p>}
    {report&&<><Heading title={report.title} subtitle={report.reference+' · '+date(report.createdAt)} action={<Status value={report.status}/>}/>
      {location.state?.submitted&&<p className="success" role="status"><CheckCircle2 size={18}/> Complaint submitted. Your tracking reference is {report.reference}.</p>}
      {report.caseReference&&<p className="auth-note">Shared case {report.caseReference}. Use your own complaint reference to track this report.</p>}
      {clarifications.length>0&&<section id="officer-question" className="card panel clarification-panel">
        <h2>{pendingClarification?'The officer needs more information':'Clarification history'}</h2>
        <ClarificationHistory items={clarifications}/>
        {pendingClarification&&<form key={pendingClarification.id} onSubmit={replyToOfficer}>
          <label>Your reply<textarea name="reply" rows={3} required minLength={5} maxLength={800}
            placeholder="Include details such as the nearest landmark or when the issue began."/></label>
          <ErrorNote message={replyError}/>
          <button className="btn primary" disabled={replying}>{replying?'Sending…':'Send reply to officer'}</button>
        </form>}
      </section>}
      <div className="detail-grid"><section className="card panel"><h2>Your report</h2><p className="preserve">{report.description}</p><p className="with-icon"><MapPin size={18}/>{report.location}</p>
      {report.pin&&<p>Location pin · {report.pin.lat}, {report.pin.lng}</p>}
      {report.hasPhoto&&<img className="evidence" src={'/api/complaints/'+encodeURIComponent(reference)+'/photo'} alt="Photo submitted with this complaint"/>}
      {report.tasks?.length>0&&<div className="detail-tasks"><h2>Departmental actions</h2><p>The case stays open until all required work has been verified.</p>{report.tasks.map(task=><div className="case-line" key={task.title}><div><strong>{task.title}</strong><small>{task.department}</small>{task.officialReply&&<p className="preserve">
        <strong>{task.outcome==='reasoned-rejection'?'Decision':'Official response'}:</strong> {task.officialReply}
      </p>}</div><Status value={task.status}/></div>)}</div>}</section>
      <section className="card panel"><h2>Progress</h2>
        {pendingClarification&&<p className="auth-note"><a href="#officer-question">Officer question awaiting your reply</a></p>}
        <ol className="tracker">{['Submitted','Assigned','In Progress','Awaiting verification','Resolved'].map((step,i)=>{
          const stage=report.status==='Resolved'?4:report.tasks?.some(task=>task.status==='Awaiting verification')?3:report.status==='In Progress'?2:report.tasks?.length?1:0;
          return <li key={step} className={i<=stage?'done':'pending'} aria-current={i===stage?'step':undefined}><span aria-hidden="true">{i<=stage?'✓':i+1}</span>{step}<small className="sr-only">{i<=stage?' completed':' not completed'}</small></li>;
        })}</ol>
        <details><summary>Update history</summary><ol className="timeline">{[...report.timeline].reverse().map((item,index)=><li key={index}><strong>{item.label}</strong><small>{date(item.at)}</small></li>)}</ol></details>
      </section></div>
      {report.status==='Resolved'&&<section className="card panel review"><h2>Request a review</h2>{report.review?<p>Review requested on {date(report.review.at)}.</p>:<form onSubmit={requestReview}><label>What still needs attention?<textarea name="reason" minLength={10} maxLength={500} rows={3} required/></label><ErrorNote message={reviewError}/><button className="btn primary" disabled={busy}>{busy?'Sending…':'Send review request'}</button></form>}</section>}
    </>}
  </>;
}

export default Details;