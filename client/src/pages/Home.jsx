import React, {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowRight,MapPin,CheckCircle2,Clock3,ShieldCheck,FilePlus2,Layers3} from 'lucide-react';
import {Status} from '../components';

function Home({user}) {
  const destination=user?'/citizen':'/register';
  return <main>
    <section className="hero">
      <div className="hero-inner">
        <div><div className="eyebrow"><span/> CIVIC SERVICE DEMONSTRATION</div>
          <h1>Report a local issue.<br/><em>See what happens next.</em></h1>
          <p>Tell civic teams what needs attention, follow each department’s progress, and see when the work has been verified.</p>
          <div className="hero-actions"><Link className="btn primary" to={user?'/citizen/report':destination}>Report an issue <ArrowRight size={18}/></Link><Link className="btn ghost" to={user?'/citizen/complaints':'/login'}>Track my reports</Link></div>
        </div>
        <div className="preview">
          <div className="preview-top"><span className="icon"><MapPin size={23}/></span><span><small>EXAMPLE CASE</small><strong>Waterlogging near a school</strong></span><Status value="In Progress"/></div>
          <div className="preview-reference">CIV-DEMO01 <span>·</span> Shared departmental case</div>
          <div className="case-line"><CheckCircle2 size={21}/><div><strong>Drain clearance</strong><small>Transport &amp; Infrastructure</small></div><Status value="Verified"/></div>
          <div className="case-line"><Clock3 size={21}/><div><strong>School entrance access</strong><small>Education</small></div><Status value="Pending"/></div>
          <div className="preview-foot"><ShieldCheck size={17}/> The case closes after all required work is verified.</div>
        </div>
      </div>
    </section>
    <section className="home-content"><div className="section-head"><h2>How it works</h2><p>From the first report to verified resolution.</p></div>
      <div className="features">{[[FilePlus2,'Tell us what happened','Describe the issue and where it occurred. Add a photo or use the AI writing assistant if it helps.'],[Layers3,'Follow the work','Use your tracking reference to see which departmental actions are complete and which are still pending.'],[ShieldCheck,'Check the resolution','View the verified result and request a review if the issue persists.']].map(([Icon,title,body])=><article className="card feature" key={title}><span className="icon"><Icon size={23}/></span><h3>{title}</h3><p>{body}</p></article>)}</div>
    </section>
  </main>;
}

export default Home;