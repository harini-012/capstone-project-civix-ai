import React from 'react';
import {Link,NavLink} from 'react-router-dom';
import {Landmark,LayoutDashboard,FilePlus2,ClipboardList,Bell,LogOut,Inbox,ArrowRight,ShieldCheck} from 'lucide-react';

const Brand=({to='/'})=> <Link className="brand" to={to}><span><Landmark size={19}/></span>CIVIX<span className="word-ai">AI</span></Link>;
const Status=({value})=><span className={'status '+(value==='Resolved'?'resolved':value==='Submitted'?'submitted':'')}><i/>{value}</span>;
const ErrorNote=({message})=>message && <p className="error" role="alert">{message}</p>;

const navItems=[['/citizen','Overview',LayoutDashboard],['/citizen/report','Report an issue',FilePlus2],['/citizen/complaints','My complaints',ClipboardList],['/citizen/notifications','Notifications',Bell],['/citizen/security','Account security',ShieldCheck]];

export function staffName(name,fallback='Officer'){
  return (name??'').replace(/\bdemo\b/gi,'').replace(/\s+/g,' ').trim()||fallback;
}

function Portal({
  user, logout, children, workspace='Citizen workspace', accountLabel='Citizen account',
  root='/citizen', navigation=navItems, navigationLabel='Citizen navigation',
}) {
  const classes=['portal'];
  if(root!=='/citizen')classes.push('staff-ui');
  if(root==='/officer')classes.push('officer-shell');
  const displayName=root==='/officer'?accountLabel:root==='/department'?staffName(user.name,accountLabel):user.name;
  return <div className={classes.join(' ')}>
    <header className="subnav">
      <div className="subnav-top">
      <div className="subnav-left">
        <Brand to={root}/>
        <span className="workspace-label">{workspace}</span>
      </div>
      <div className="profile">
        <span>{displayName.slice(0,1).toUpperCase()}</span>
        <div><strong>{displayName}</strong>{root!=='/officer'&&<small>{accountLabel}</small>}</div>
        <button type="button" onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={17}/></button>
      </div>
      </div>
      <nav className="tabs" aria-label={navigationLabel}>{navigation.map(([url,name,Icon])=><NavLink end={url===root} to={url} key={url}><Icon size={16}/><span>{name}</span></NavLink>)}</nav>
    </header>
    <main className="workspace">{children}</main>
  </div>;
}

function Heading({title,subtitle,action}){return <div className="page-head"><div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>;}
function ReportList({rows}) {
  if(!rows.length) return <div className="empty"><Inbox size={32}/><h3>No complaints to display</h3><p>Submitted reports will appear here.</p></div>;
  return <div className="report-list">{rows.map(row=><Link to={'/citizen/complaints/'+row.reference} className="report-row" key={row.reference}>
      <span className="icon"><ClipboardList size={18}/></span><div><strong>{row.title}</strong><small>{row.reference} · {row.location}</small></div><Status value={row.status}/><ArrowRight className="row-arrow" size={17}/>
    </Link>)}</div>;
}

export { Brand, Status, ErrorNote, Portal, Heading, ReportList };