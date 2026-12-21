import React, {useEffect,useState} from 'react';
import {Link,NavLink,useLocation} from 'react-router-dom';
import {Landmark,LayoutDashboard,FilePlus2,ClipboardList,Bell,Menu,LogOut,Inbox,ArrowRight,ShieldCheck} from 'lucide-react';

const Brand=()=> <Link className="brand" to="/"><span><Landmark size={20}/></span>CIVIX<span className="word-ai">AI</span></Link>;
const Status=({value})=><span className={'status '+(value==='Resolved'?'resolved':value==='Submitted'?'submitted':'')}><i/>{value}</span>;
const ErrorNote=({message})=>message && <p className="error" role="alert">{message}</p>;


const navItems=[['/citizen','Overview',LayoutDashboard],['/citizen/report','Report an issue',FilePlus2],['/citizen/complaints','My complaints',ClipboardList],['/citizen/notifications','Notifications',Bell],['/citizen/security','Account security',ShieldCheck]];
function Portal({user,logout,children}) {
  const [open,setOpen]=useState(false);
  const location=useLocation();
  useEffect(()=>setOpen(false),[location.pathname]);
  return <div className="portal">
    <button className="btn outline mobile-toggle" onClick={()=>setOpen(!open)} aria-expanded={open}><Menu size={18}/> Citizen menu</button>
    <aside className={open?'sidebar expanded':'sidebar'}>
      <div className="sidebar-title">Citizen workspace</div>
      <nav aria-label="Citizen navigation">{navItems.map(([url,name,Icon])=><NavLink end={url==='/citizen'} to={url} key={url}><Icon size={19}/>{name}</NavLink>)}</nav>
      <div className="profile"><span>{user.name.slice(0,1).toUpperCase()}</span><div><strong>{user.name}</strong><small>Citizen account</small></div><button type="button" onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={18}/></button></div>
    </aside>
    <main className="workspace">{children}</main>
  </div>;
}

function Heading({title,subtitle,action}){return <div className="page-head"><div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>;}
function ReportList({rows}) {
  if(!rows.length) return <div className="empty"><Inbox size={32}/><h3>No complaints to display</h3><p>Submitted reports will appear here.</p></div>;
  return <div className="report-list">{rows.map(row=><Link to={'/citizen/complaints/'+row.reference} className="report-row" key={row.reference}>
      <span className="icon"><ClipboardList size={20}/></span><div><strong>{row.title}</strong><small>{row.reference} · {row.location}</small></div><Status value={row.status}/><ArrowRight className="row-arrow" size={17}/>
    </Link>)}</div>;
}

export { Brand, Status, ErrorNote, Portal, Heading, ReportList };