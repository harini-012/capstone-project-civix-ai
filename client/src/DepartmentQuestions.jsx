import {staffName} from './components';
import React,{useState} from 'react';
import {api,date} from './api';
import {ErrorNote} from './components';

export function DepartmentQuestions({task,reference,role,open=true,onChange}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const path='/'+role+'/cases/'+encodeURIComponent(reference)+'/tasks/'
    +encodeURIComponent(task.id)+'/questions';
  const questions=task.questions??[];
  const canRequest=open&&task.status!=='Verified'&&task.caseStatus!=='Resolved';
  async function submit(event,questionId){
    event.preventDefault();
    const form=event.currentTarget;
    setBusy(true);setError('');
    try{
      const entry=await api(path+(questionId?'/'+encodeURIComponent(questionId):''),Object.fromEntries(new FormData(form)));
      form.reset();
      onChange(questionId?questions.map(row=>row.id===questionId?entry:row):[...questions,entry]);
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  if(!canRequest&&!questions.length)return null;
  return <section className="department-questions">
    <h3>Requests for information</h3>
    {questions.length===0&&<p>No requests have been sent for this task.</p>}
    {questions.map(entry=><article className="question-record" key={entry.id}>
      <div className="activity-meta"><strong>Grievance Officer · {staffName(entry.askedBy)}</strong>
        <time dateTime={entry.askedAt}>{date(entry.askedAt)}</time></div>
      <p className="preserve">{entry.question}</p>
      {entry.reply?<div className="question-answer">
        <div className="activity-meta"><strong>{entry.department} · {staffName(entry.repliedBy)}</strong>
          <time dateTime={entry.repliedAt}>{date(entry.repliedAt)}</time></div>
        <p className="preserve">{entry.reply}</p>
      </div>:<><p><strong>Awaiting department reply</strong></p>
        {canRequest&&role==='department'&&<form onSubmit={event=>submit(event,entry.id)}>
          <label>Department reply<textarea name="reply" rows={3} required minLength={8} maxLength={700}/></label>
          <button className="btn primary" disabled={busy}>Send reply</button>
        </form>}
      </>}
    </article>)}
    {canRequest&&role==='officer'&&<form onSubmit={event=>submit(event)}>
      <label>What do you need from {task.department}?<textarea name="question" rows={3} required minLength={10} maxLength={700}
        placeholder="For example, confirm the inspection location and explain what remains blocked."/></label>
      <button className="btn primary" disabled={busy}>Request more information</button>
    </form>}
    <ErrorNote message={error}/>
  </section>;
}