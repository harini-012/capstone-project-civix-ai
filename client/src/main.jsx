import React, {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Link,Route,Routes,Navigate,useNavigate} from 'react-router-dom';
import {api} from './api';
import {Brand,ErrorNote,Portal} from './components';
import Home from './pages/Home';
import Auth from './pages/Auth';
import PasswordRecovery, {AccountSecurity} from './pages/PasswordRecovery';
import Dashboard from './pages/Dashboard';
import MyComplaints from './pages/MyComplaints';
import NewReport from './pages/NewReport';
import Details from './pages/Details';
import Notifications from './pages/Notifications';
import './style.css';


function App(){
  const [user,setUser]=useState(null);
  const [loading,setLoading]=useState(true);
  const [sessionError,setSessionError]=useState('');
  const navigate=useNavigate();
  useEffect(()=>{api('/session').then(setUser).catch(err=>{if(err.status!==401)setSessionError(err.message);}).finally(()=>setLoading(false));},[]);
  async function logout(){try{await api('/logout',{});setUser(null);navigate('/');}catch(err){setSessionError(err.message);}}
  const protectedPage=content=>loading?<main className="waiting" role="status">Opening citizen workspace…</main>:user?<Portal user={user} logout={logout}>{content}</Portal>:<Navigate to="/login" replace/>;
  return <><header className="topbar"><div className="utility-bar"><div><span>CIVIX AI · Academic demonstration</span><a href="#content">Skip to main content</a></div></div><div className="top-inner"><Brand/><nav aria-label="Public navigation">
  <Link to="/">Home</Link>
  <a href="/#services">Services</a>
  <a href="/#how">How it works</a>
  {user
    ? <Link className="btn primary" to="/citizen">My dashboard</Link>
    : <><Link to="/register">Register</Link><Link className="btn primary" to="/login">Sign in</Link></>}
</nav></div></header>
    <div id="content" tabIndex={-1}><ErrorNote message={sessionError}/><Routes>
      <Route path="/" element={<Home user={user}/>}/>
      <Route path="/login" element={user?<Navigate to="/citizen" replace/>:<Auth key="login" mode="login" onLogin={setUser}/>}/>
      <Route path="/register" element={user?<Navigate to="/citizen" replace/>:<Auth key="register" mode="register" onLogin={setUser}/>}/>
      <Route path="/forgot-password" element={loading?<main className="waiting">Loading…</main>:user?<Navigate to="/citizen/security" replace/>:<PasswordRecovery onReset={()=>setUser(null)}/>}/>
      <Route path="/reset-password" element={<Navigate to="/forgot-password" replace/>}/>
      <Route path="/citizen/security" element={protectedPage(<AccountSecurity/>)}/>
      <Route path="/citizen" element={protectedPage(user&&<Dashboard user={user}/>)}/>
      <Route path="/citizen/report" element={protectedPage(<NewReport/>)}/>
      <Route path="/citizen/complaints" element={protectedPage(<MyComplaints/>)}/>
      <Route path="/citizen/complaints/:reference" element={protectedPage(<Details/>)}/>
      <Route path="/citizen/notifications" element={protectedPage(<Notifications/>)}/>
      <Route path="*" element={<main className="waiting"><h1>Page not found</h1><Link to="/">Return home</Link></main>}/>
    </Routes></div><footer id="contact"><div><Brand/><span>Civic grievance management demonstration. For emergencies, call 112.</span></div></footer></>;
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App/></BrowserRouter>);